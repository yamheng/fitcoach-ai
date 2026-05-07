import { clampScore, type Landmark } from '../kinematics'
import { POSE_LM } from '../pose'
import {
  BaseEvaluator, requireVisible,
  type FrameMetrics, type RepEvent,
} from './base'

/** 平板支撑 —— 基于几何特征的检测，而不是简单的"三点夹角"。
 *
 *  真正的平板支撑特征：
 *   1. 身体呈**斜线**：肩到踝的 x 跨度 > y 跨度 × 0.6（明显倾斜）
 *   2. 腕/肘**显著低于**肩（真正支撑在地面上）
 *   3. 髋在肩-踝连线**附近**：距离 < 0.06 归一化单位
 *   4. 塌腰 = 髋"掉"出连线（身体一侧）；翘屁股 = 髋"鼓"出连线（另一侧）
 *
 *  该逻辑可以正确区分：趴着 / 躺着 / 坐着 / 站着 / 塌腰 / 翘屁股 / 标准平板
 */
export class PlankEvaluator extends BaseEvaluator {
  private holdMs = 0
  private lastTickMs = 0
  private inValidHold = false

  constructor() { super('plank', [11, 12, 23, 24]) }

  protected resetCycle(): void {
    this.inValidHold = false
  }

  update(lms: Landmark[], tsMs: number): FrameMetrics {
    const notReady = this.checkReady(lms, tsMs)
    if (notReady) return notReady

    const L = POSE_LM
    const leftLimbs = requireVisible(lms, [L.LEFT_ELBOW, L.LEFT_WRIST, L.LEFT_KNEE, L.LEFT_ANKLE])
    const rightLimbs = requireVisible(lms, [L.RIGHT_ELBOW, L.RIGHT_WRIST, L.RIGHT_KNEE, L.RIGHT_ANKLE])
    if (!leftLimbs.ok && !rightLimbs.ok) {
      this.resetCycle()
      return {
        label: '看不清肢体', score: 0, progress: Math.min(1, this.holdMs / 30000),
        phase: '调整位置',
        issues: this.gateIssues(['请让一侧手臂和腿完整出现在画面中'], tsMs),
        active: false,
      }
    }
    const useSide: 'L' | 'R' = leftLimbs.ok ? 'L' : 'R'
    const sIdx = useSide === 'L' ? L.LEFT_SHOULDER : L.RIGHT_SHOULDER
    const wIdx = useSide === 'L' ? L.LEFT_WRIST : L.RIGHT_WRIST
    const hIdx = useSide === 'L' ? L.LEFT_HIP : L.RIGHT_HIP
    const aIdx = useSide === 'L' ? L.LEFT_ANKLE : L.RIGHT_ANKLE

    const shoulder = lms[sIdx]
    const wrist = lms[wIdx]
    const hip = lms[hIdx]
    const ankle = lms[aIdx]

    // --- 关键几何：肩 → 踝 的向量 ---
    const spanDx = ankle.x - shoulder.x
    const spanDy = ankle.y - shoulder.y
    const spanLen = Math.hypot(spanDx, spanDy)
    if (spanLen < 0.15) {
      // 肩和踝离得太近 —— 身体蜷缩，根本不是平板
      this.inValidHold = false
      return {
        label: '请呈平板支撑姿势', score: 0,
        progress: Math.min(1, this.holdMs / 30000),
        phase: '调整',
        issues: this.gateIssues(['请伸直身体，呈平板支撑姿势'], tsMs),
        active: false,
      }
    }

    // 1. 身体必须呈斜线：x 跨度显著大于 y 跨度
    const horizontalness = Math.abs(spanDx) / spanLen  // 0 = 竖直, 1 = 水平
    const isInclined = horizontalness > 0.55  // 要求至少 33° 偏向水平
    if (!isInclined) {
      this.inValidHold = false
      return {
        label: '请呈平板支撑姿势', score: 0,
        progress: Math.min(1, this.holdMs / 30000),
        phase: '调整',
        issues: this.gateIssues(['身体应呈斜线，肩在上脚在下'], tsMs),
        active: false,
      }
    }

    // 2. 支撑点：腕必须显著在肩**下方**（y 更大），而且支撑臂要近似竖直
    //    计算肩→腕向量的竖直度
    const swDx = wrist.x - shoulder.x
    const swDy = wrist.y - shoulder.y
    const swLen = Math.hypot(swDx, swDy) || 1e-6
    const armVerticality = swDy / swLen  // 1 = 完全竖直向下, 0 = 水平, -1 = 向上
    const supportOk = armVerticality > 0.6 && swDy > spanLen * 0.15
    if (!supportOk) {
      this.inValidHold = false
      return {
        label: '请撑地', score: 0,
        progress: Math.min(1, this.holdMs / 30000),
        phase: '调整',
        issues: this.gateIssues(['双手或前臂应撑在肩正下方'], tsMs),
        active: false,
      }
    }

    // 3. 髋到"肩-踝连线"的带符号偏距：>0 塌腰，<0 翘屁股
    //    使用 2D 叉积公式：((H-S) × (A-S)) / |A-S|
    //    在 MediaPipe y 向下的坐标系下，身体斜向右下时，塌腰 = 髋向"外下方"偏 = 正值
    const cross = (hip.x - shoulder.x) * spanDy - (hip.y - shoulder.y) * spanDx
    const signedHipOffset = cross / spanLen
    // 将符号与"身体朝向"无关化：我们用绝对值评估标准度，用符号生成提示
    const hipDeviation = Math.abs(signedHipOffset)
    // 翘屁股 vs 塌腰的判断：从"内侧"（身体凹侧）看
    //   若身体从左上到右下，"上方法向"偏移为负；此时髋 y 相比连线小（更靠近肩-踝线上方）= 翘屁股
    //   为了友好提示，我们用脚踝是否比肩低作为基准取符号
    const bodyFacesDown = spanDy > 0  // 脚在下方（一般情况）
    const isSag = bodyFacesDown ? signedHipOffset > 0.02 : signedHipOffset < -0.02   // 塌腰
    const isPike = bodyFacesDown ? signedHipOffset < -0.02 : signedHipOffset > 0.02  // 翘屁股

    // 4. 是否标准：髋偏差足够小
    const isStandard = hipDeviation < 0.06

    if (isStandard) {
      if (!this.inValidHold) {
        this.inValidHold = true
        this.lastTickMs = tsMs
      }
      const dt = Math.min(Math.max(0, tsMs - this.lastTickMs), 150)
      this.holdMs += dt
      this.lastTickMs = tsMs
      const newReps = Math.floor(this.holdMs / 1000)
      const previous = this.reps
      this.reps = newReps
      // 偏差 < 0.025 满分；0.025 到 0.06 线性下降到 75
      const score = clampScore(
        hipDeviation < 0.025
          ? 100
          : 100 - ((hipDeviation - 0.025) / 0.035) * 25
      )
      const event: RepEvent | undefined = newReps > previous
        ? { rep: this.reps, score, issues: [], timestamp: tsMs }
        : undefined

      return {
        label: `平板支撑 · ${Math.floor(this.holdMs / 1000)}s`,
        score,
        progress: Math.min(1, this.holdMs / 30000),
        phase: '保持',
        issues: this.gateIssues([], tsMs),
        event,
        active: true,
      }
    } else {
      this.inValidHold = false
      // 姿势错了不累积秒数，也不给高分：从 55 开始向下降
      const score = clampScore(55 - Math.min(55, (hipDeviation - 0.06) * 500))
      const issues: string[] = []
      if (isSag) issues.push('收紧核心，不要塌腰')
      else if (isPike) issues.push('髋部放低，不要翘屁股')
      return {
        label: `调整姿势 · ${Math.floor(this.holdMs / 1000)}s`,
        score,
        progress: Math.min(1, this.holdMs / 30000),
        phase: '调整',
        issues: this.gateIssues(issues, tsMs),
        active: false,
      }
    }
  }
}
