import { angle, clampScore, type Landmark } from '../kinematics'
import { POSE_LM } from '../pose'
import {
  BaseEvaluator, EMA, isVerticalStance, MIN_REP_GAP_MS,
  type FrameMetrics, type Phase, type RepEvent,
} from './base'

/** 弓步蹲 —— phase 机用原始膝角（带迟滞），避免 EMA 滞后导致漏 rep。 */
export class LungeEvaluator extends BaseEvaluator {
  private phase: Phase = 'up'
  private kneeEMA = new EMA(0.45)
  private kneeMinRaw = 180
  private kneeMaxRaw = 0
  private sawValidDown = false
  private sawFrontBackStance = false

  constructor() { super('lunge', [11, 12, 23, 24, 25, 26, 27, 28]) }

  protected resetCycle(): void {
    this.phase = 'up'
    this.kneeMinRaw = 180
    this.kneeMaxRaw = 0
    this.sawValidDown = false
    this.sawFrontBackStance = false
    this.kneeEMA.reset()
  }

  update(lms: Landmark[], tsMs: number): FrameMetrics {
    const notReady = this.checkReady(lms, tsMs)
    if (notReady) return notReady
    if (!isVerticalStance(lms)) {
      this.resetCycle()
      return {
        label: '请站立面向镜头', score: 0, progress: 0, phase: '等待',
        issues: this.gateIssues(['请站立面向镜头再开始'], tsMs),
        active: false,
      }
    }

    const L = POSE_LM
    const kneeL = angle(lms[L.LEFT_HIP], lms[L.LEFT_KNEE], lms[L.LEFT_ANKLE])
    const kneeR = angle(lms[L.RIGHT_HIP], lms[L.RIGHT_KNEE], lms[L.RIGHT_ANKLE])
    const frontKneeRaw = Math.min(kneeL, kneeR)
    const frontKneeSmooth = this.kneeEMA.next(frontKneeRaw)

    const shoulderWidth = Math.max(0.05, Math.abs(lms[L.LEFT_SHOULDER].x - lms[L.RIGHT_SHOULDER].x))
    const anklesX = Math.abs(lms[L.LEFT_ANKLE].x - lms[L.RIGHT_ANKLE].x)
    const isLungeStance = anklesX > shoulderWidth * 0.8

    if (isLungeStance) this.sawFrontBackStance = true
    if (frontKneeRaw < 105 && isLungeStance) this.sawValidDown = true

    let phase = this.phase
    if (phase === 'up' && frontKneeRaw < 140) phase = 'going_down'
    else if (phase === 'going_down' && frontKneeRaw < 100) phase = 'down'
    else if (phase === 'down' && frontKneeRaw > 140) phase = 'going_up'
    else if (phase === 'going_up' && frontKneeRaw > 158) phase = 'up'
    else if (phase === 'going_down' && frontKneeRaw > 168) phase = 'up'

    this.kneeMinRaw = Math.min(this.kneeMinRaw, frontKneeRaw)
    this.kneeMaxRaw = Math.max(this.kneeMaxRaw, frontKneeRaw)

    let event: RepEvent | undefined
    if (this.phase !== 'up' && phase === 'up') {
      const range = this.kneeMaxRaw - this.kneeMinRaw
      const okRep = this.sawFrontBackStance && this.sawValidDown && range > 45 &&
                    tsMs - this.lastRepAt > MIN_REP_GAP_MS
      if (okRep) {
        this.reps += 1
        const depthScore = clampScore(100 - Math.max(0, this.kneeMinRaw - 95) * 2)
        const rangeScore = clampScore((range - 40) * 1.6)
        const score = clampScore(depthScore * 0.75 + rangeScore * 0.25)
        const issues: string[] = []
        if (this.kneeMinRaw > 105) issues.push('前腿再向下一些')
        if (range < 60) issues.push('动作幅度不够')
        event = { rep: this.reps, score, issues, timestamp: tsMs }
        this.lastRepAt = tsMs
      }
      this.kneeMinRaw = 180
      this.kneeMaxRaw = 0
      this.sawValidDown = false
      this.sawFrontBackStance = false
    }
    this.phase = phase

    const progress = Math.max(0, Math.min(1, (170 - frontKneeSmooth) / 70))
    const phaseTxt = phase === 'up' ? '站立' : phase === 'down' ? '最低点' : '过渡'
    const frameIssues: string[] = []
    if (phase !== 'up' && !isLungeStance) frameIssues.push('一脚前一脚后，摆出弓步站位')

    return {
      label: `弓步 · ${phaseTxt}`,
      score: event ? event.score : clampScore(40 + progress * 40),
      progress,
      phase,
      issues: this.gateIssues(frameIssues, tsMs),
      event,
      active: true,
    }
  }
}
