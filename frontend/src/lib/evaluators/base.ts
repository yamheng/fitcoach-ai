/** 所有评估器的基类、共享常量和工具函数。 */
import { angle, type Landmark } from '../kinematics'
import { POSE_LM } from '../pose'

export interface RepEvent {
  rep: number
  score: number
  issues: string[]
  timestamp: number
}

export interface FrameMetrics {
  label: string
  /** 本帧即时分，仅用于骨架着色。不等同于 rep 得分。 */
  score: number
  progress: number
  phase: string
  issues: string[]
  event?: RepEvent
  /** 本帧是否处于"有效评估"状态。false 表示在等待或重置周期。 */
  active?: boolean
}

export type Phase = 'up' | 'going_down' | 'down' | 'going_up'

/** 关键点 visibility 的最低要求 —— MediaPipe 对被遮挡/画面外的点给低值 */
export const MIN_VISIBILITY = 0.5
/** 两次 rep 之间的最短时间间隔，用于防抖 */
export const MIN_REP_GAP_MS = 600

/** 指数移动平均，用于平滑关键角度，抑制关键点抖动。 */
export class EMA {
  private v: number | null = null
  constructor(private alpha = 0.4) {}
  next(x: number): number {
    if (!Number.isFinite(x)) return this.v ?? 0
    this.v = this.v == null ? x : this.alpha * x + (1 - this.alpha) * this.v
    return this.v
  }
  value() { return this.v ?? 0 }
  reset() { this.v = null }
}

export function requireVisible(lms: Landmark[], required: number[]): { ok: boolean; missing: number[] } {
  const missing: number[] = []
  for (const i of required) {
    if ((lms[i]?.visibility ?? 0) < MIN_VISIBILITY) missing.push(i)
  }
  return { ok: missing.length === 0, missing }
}

/** "左右任一侧全可见"——给侧拍场景用。leftSide/rightSide 各是一组点索引。 */
export function requireEitherSide(
  lms: Landmark[], leftSide: number[], rightSide: number[]
): { ok: boolean; which: 'left' | 'right' | 'none' } {
  const leftOk = leftSide.every(i => (lms[i]?.visibility ?? 0) >= MIN_VISIBILITY)
  const rightOk = rightSide.every(i => (lms[i]?.visibility ?? 0) >= MIN_VISIBILITY)
  if (leftOk) return { ok: true, which: 'left' }
  if (rightOk) return { ok: true, which: 'right' }
  return { ok: false, which: 'none' }
}

export function missingHint(missing: number[]): string {
  const parts: string[] = []
  if (missing.some(i => i === 11 || i === 12)) parts.push('肩部')
  if (missing.some(i => i >= 13 && i <= 16)) parts.push('手臂')
  if (missing.some(i => i === 23 || i === 24)) parts.push('髋部')
  if (missing.some(i => i === 25 || i === 26)) parts.push('膝盖')
  if (missing.some(i => i === 27 || i === 28)) parts.push('脚踝')
  if (parts.length === 0) parts.push('身体')
  return parts.join('、')
}

/** 身体是否呈水平姿态（俯卧撑 / 平板支撑必备）：
 *  肩、髋、脚踝三者 y 差 < 0.30，且肩的 y 不应比髋/踝大太多（防止倒立或头朝下误判）。 */
export function isHorizontalBody(lms: Landmark[]): boolean {
  const L = POSE_LM
  const shoulderY = (lms[L.LEFT_SHOULDER].y + lms[L.RIGHT_SHOULDER].y) / 2
  const hipY = (lms[L.LEFT_HIP].y + lms[L.RIGHT_HIP].y) / 2
  const ankleY = (lms[L.LEFT_ANKLE].y + lms[L.RIGHT_ANKLE].y) / 2
  const maxY = Math.max(shoulderY, hipY, ankleY)
  const minY = Math.min(shoulderY, hipY, ankleY)
  return (maxY - minY) < 0.30
}

/** 身体是否竖直站立：肩应位于髋上方 0.10 归一化距离以上。 */
export function isVerticalStance(lms: Landmark[]): boolean {
  const L = POSE_LM
  const shoulderY = (lms[L.LEFT_SHOULDER].y + lms[L.RIGHT_SHOULDER].y) / 2
  const hipY = (lms[L.LEFT_HIP].y + lms[L.RIGHT_HIP].y) / 2
  return (hipY - shoulderY) > 0.10
}

export function midpoint(a: Landmark, b: Landmark): Landmark {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: ((a.z ?? 0) + (b.z ?? 0)) / 2 }
}

/** 肩-髋-脚踝 的身体线夹角，越接近 180° 说明身体越直。 */
export function bodyLineAngle(lms: Landmark[]): number {
  const L = POSE_LM
  return angle(
    midpoint(lms[L.LEFT_SHOULDER], lms[L.RIGHT_SHOULDER]),
    midpoint(lms[L.LEFT_HIP], lms[L.RIGHT_HIP]),
    midpoint(lms[L.LEFT_ANKLE], lms[L.RIGHT_ANKLE]),
  )
}

/** 上身躯干相对竖直的倾角（度）。0 = 完全竖直，数值越大越前倾/后仰。
 *  用于深蹲"驼背"/"前倾"判断 —— 比 shoulder-hip-ankle 三点角更可靠，因为深蹲
 *  时髋必然后移，三点角本身就不应接近 180°。 */
export function torsoLeanDeg(lms: Landmark[]): number {
  const L = POSE_LM
  const sh = midpoint(lms[L.LEFT_SHOULDER], lms[L.RIGHT_SHOULDER])
  const hp = midpoint(lms[L.LEFT_HIP], lms[L.RIGHT_HIP])
  // 向量 hip -> shoulder，与竖直上方 (0, -1) 的夹角
  const dx = sh.x - hp.x
  const dy = sh.y - hp.y
  const len = Math.hypot(dx, dy) || 1e-6
  // 竖直时 dy ≈ -(len)，所以 cos = -dy/len
  const cos = Math.max(-1, Math.min(1, -dy / len))
  return (Math.acos(cos) * 180) / Math.PI
}

export abstract class BaseEvaluator {
  reps = 0
  protected lastIssues: string[] = []
  protected lastSpokenAt = 0
  protected lastRepAt = 0
  protected exerciseId: string
  protected requiredKeypoints: number[]
  /** 子类重写：检测到用户暂时离开或姿态不对时，清空当前周期累积，避免拼接误计数。 */
  protected resetCycle(): void {}

  constructor(exerciseId: string, required: number[]) {
    this.exerciseId = exerciseId
    this.requiredKeypoints = required
  }

  abstract update(lms: Landmark[], tsMs: number): FrameMetrics

  /** 4 秒内不重复播报相同问题 */
  protected gateIssues(issues: string[], tsMs: number): string[] {
    if (issues.length === 0 || tsMs - this.lastSpokenAt < 4000) return []
    const prev = new Set(this.lastIssues)
    const fresh = issues.filter(i => !prev.has(i))
    if (fresh.length > 0) {
      this.lastSpokenAt = tsMs
      this.lastIssues = issues
      return fresh
    }
    return []
  }

  /** 关键点未完整进入画面时，返回一个"等待"帧并清空周期状态。 */
  protected checkReady(lms: Landmark[], tsMs: number): FrameMetrics | null {
    const { ok, missing } = requireVisible(lms, this.requiredKeypoints)
    if (!ok) {
      const hint = missingHint(missing)
      this.resetCycle()
      return {
        label: `看不清${hint}`,
        score: 0,
        progress: 0,
        phase: '调整位置',
        issues: this.gateIssues([`请让${hint}完整出现在画面中`], tsMs),
        active: false,
      }
    }
    return null
  }
}
