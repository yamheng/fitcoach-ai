import { angle, clampScore, type Landmark } from '../kinematics'
import { POSE_LM } from '../pose'
import {
  BaseEvaluator, bodyLineAngle, EMA, isHorizontalBody, MIN_REP_GAP_MS,
  requireEitherSide, requireVisible,
  type FrameMetrics, type Phase, type RepEvent,
} from './base'

/** 俯卧撑 —— 侧拍友好：对侧肢体可不可见；phase 机用原始肘角 + 迟滞。 */
export class PushupEvaluator extends BaseEvaluator {
  private phase: Phase = 'up'
  private elbowEMA = new EMA(0.4)
  private elbowMinRaw = 180
  private elbowMaxRaw = 0
  private bodyLineMinRaw = 180
  private sawValidDown = false

  constructor() {
    super('pushup', [11, 12, 23, 24])
  }

  protected resetCycle(): void {
    this.phase = 'up'
    this.elbowMinRaw = 180
    this.elbowMaxRaw = 0
    this.bodyLineMinRaw = 180
    this.sawValidDown = false
    this.elbowEMA.reset()
  }

  update(lms: Landmark[], tsMs: number): FrameMetrics {
    const notReady = this.checkReady(lms, tsMs)
    if (notReady) return notReady

    const leftArm = requireVisible(lms, [13, 15])
    const rightArm = requireVisible(lms, [14, 16])
    if (!leftArm.ok && !rightArm.ok) {
      this.resetCycle()
      return {
        label: `看不清手臂`, score: 0, progress: 0, phase: '调整位置',
        issues: this.gateIssues([`请让手臂完整出现在画面中`], tsMs),
        active: false,
      }
    }
    const anklesCheck = requireEitherSide(lms, [27], [28])
    if (!anklesCheck.ok) {
      this.resetCycle()
      return {
        label: `看不清脚踝`, score: 0, progress: 0, phase: '调整位置',
        issues: this.gateIssues([`请让脚踝完整出现在画面中`], tsMs),
        active: false,
      }
    }
    const L = POSE_LM

    if (!isHorizontalBody(lms)) {
      this.resetCycle()
      return {
        label: '请呈俯卧撑姿势', score: 0, progress: 0, phase: '等待',
        issues: this.gateIssues(['请侧对镜头，身体保持水平'], tsMs),
        active: false,
      }
    }

    // 腕必须在肩下方（y 更大）
    const wristYs: number[] = []
    if (leftArm.ok) wristYs.push(lms[L.LEFT_WRIST].y)
    if (rightArm.ok) wristYs.push(lms[L.RIGHT_WRIST].y)
    const shoulderY = (lms[L.LEFT_SHOULDER].y + lms[L.RIGHT_SHOULDER].y) / 2
    const wristBelowShoulder = wristYs.some(y => y > shoulderY + 0.01)
    if (!wristBelowShoulder) {
      this.resetCycle()
      return {
        label: '请做俯卧撑撑地姿势', score: 0, progress: 0, phase: '等待',
        issues: this.gateIssues(['双手应撑在肩下方'], tsMs),
        active: false,
      }
    }

    const elbowAngles: number[] = []
    if (leftArm.ok) elbowAngles.push(angle(lms[L.LEFT_SHOULDER], lms[L.LEFT_ELBOW], lms[L.LEFT_WRIST]))
    if (rightArm.ok) elbowAngles.push(angle(lms[L.RIGHT_SHOULDER], lms[L.RIGHT_ELBOW], lms[L.RIGHT_WRIST]))
    const elbowRaw = Math.min(...elbowAngles)
    const elbowSmooth = this.elbowEMA.next(elbowRaw)

    const bodyLineRaw = bodyLineAngle(lms)

    if (elbowRaw < 105) this.sawValidDown = true

    let phase = this.phase
    if (phase === 'up' && elbowRaw < 150) phase = 'going_down'
    else if (phase === 'going_down' && elbowRaw < 100) phase = 'down'
    else if (phase === 'down' && elbowRaw > 140) phase = 'going_up'
    else if (phase === 'going_up' && elbowRaw > 158) phase = 'up'
    else if (phase === 'going_down' && elbowRaw > 168) phase = 'up'

    this.elbowMinRaw = Math.min(this.elbowMinRaw, elbowRaw)
    this.elbowMaxRaw = Math.max(this.elbowMaxRaw, elbowRaw)
    this.bodyLineMinRaw = Math.min(this.bodyLineMinRaw, bodyLineRaw)

    let event: RepEvent | undefined
    if (this.phase !== 'up' && phase === 'up') {
      const range = this.elbowMaxRaw - this.elbowMinRaw
      const okRep = this.sawValidDown && range > 45 && tsMs - this.lastRepAt > MIN_REP_GAP_MS
      if (okRep) {
        this.reps += 1
        const depthScore = clampScore(100 - Math.max(0, this.elbowMinRaw - 90) * 2)
        const bodyScore = clampScore(100 - Math.max(0, 160 - this.bodyLineMinRaw) * 2.5)
        const rangeScore = clampScore((range - 40) * 1.6)
        const score = clampScore(depthScore * 0.5 + bodyScore * 0.35 + rangeScore * 0.15)
        const issues: string[] = []
        if (this.elbowMinRaw > 100) issues.push('下放不够，肘部要到 90 度')
        if (this.bodyLineMinRaw < 150) issues.push('收紧核心，别塌腰')
        if (range < 60) issues.push('动作幅度不够')
        event = { rep: this.reps, score, issues, timestamp: tsMs }
        this.lastRepAt = tsMs
      }
      this.elbowMinRaw = 180
      this.elbowMaxRaw = 0
      this.bodyLineMinRaw = 180
      this.sawValidDown = false
    }
    this.phase = phase

    const progress = Math.max(0, Math.min(1, (170 - elbowSmooth) / 80))
    const phaseTxt = phase === 'up' ? '起' : phase === 'down' ? '下' : '过渡'
    const frameIssues: string[] = []
    if (phase === 'down' && bodyLineRaw < 150) frameIssues.push('收紧核心，别塌腰')

    return {
      label: `俯卧撑 · ${phaseTxt}`,
      score: event ? event.score : clampScore(100 - Math.max(0, 160 - bodyLineRaw) * 2.5),
      progress,
      phase,
      issues: this.gateIssues(frameIssues, tsMs),
      event,
      active: true,
    }
  }
}
