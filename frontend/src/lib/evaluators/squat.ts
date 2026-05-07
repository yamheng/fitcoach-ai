import { angle, clampScore, type Landmark } from '../kinematics'
import { POSE_LM } from '../pose'
import {
  BaseEvaluator, EMA, isVerticalStance, MIN_REP_GAP_MS,
  torsoLeanDeg,
  type FrameMetrics, type Phase, type RepEvent,
} from './base'

/** 深蹲
 *  核心原则：**宽松计数，严格评分**。门槛卡得太死会漏 rep，把用户逼疯；
 *  用低分 + 提示来反映动作不标准，比直接不计数更友好。
 *
 *  门槛：
 *    - 有效 rep：最低点 knee < 130°（原 115°）+ 周期幅度 > 35°（原 45°）+ 间隔 > 600ms
 *    - 标准动作：最低点 knee < 100°（满分），>110° 开始扣分
 *  EMA 只用于 UI；phase 机完全用 raw + 迟滞带。
 */
export class SquatEvaluator extends BaseEvaluator {
  private phase: Phase = 'up'
  private kneeEMA = new EMA(0.45)
  private leanEMA = new EMA(0.4)
  private kneeMinRaw = 180
  private kneeMaxRaw = 0
  private leanMaxRaw = 0
  private sawDescent = false  // 曾下到 knee < 130°

  constructor() { super('squat', [11, 12, 23, 24, 25, 26, 27, 28]) }

  protected resetCycle(): void {
    this.phase = 'up'
    this.kneeMinRaw = 180
    this.kneeMaxRaw = 0
    this.leanMaxRaw = 0
    this.sawDescent = false
    this.kneeEMA.reset()
    this.leanEMA.reset()
  }

  update(lms: Landmark[], tsMs: number): FrameMetrics {
    const notReady = this.checkReady(lms, tsMs)
    if (notReady) return notReady
    if (!isVerticalStance(lms)) {
      this.resetCycle()
      return {
        label: '请面向镜头站立', score: 0, progress: 0, phase: '等待',
        issues: this.gateIssues(['请站立面向镜头再开始'], tsMs),
        active: false,
      }
    }

    const L = POSE_LM
    const kneeL = angle(lms[L.LEFT_HIP], lms[L.LEFT_KNEE], lms[L.LEFT_ANKLE])
    const kneeR = angle(lms[L.RIGHT_HIP], lms[L.RIGHT_KNEE], lms[L.RIGHT_ANKLE])
    const kneeRaw = (kneeL + kneeR) / 2
    const kneeSmooth = this.kneeEMA.next(kneeRaw)
    const leanRaw = torsoLeanDeg(lms)
    this.leanEMA.next(leanRaw)

    const shoulderWidth = Math.max(0.05, Math.abs(lms[L.LEFT_SHOULDER].x - lms[L.RIGHT_SHOULDER].x))
    const anklesX = Math.abs(lms[L.LEFT_ANKLE].x - lms[L.RIGHT_ANKLE].x)
    const isFeetTogether = anklesX < shoulderWidth * 1.8

    // 宽松的"下降"判定：只要 knee < 130° 且双脚并立，就认为做了一次下蹲尝试
    if (kneeRaw < 130 && isFeetTogether) this.sawDescent = true

    // 放宽的 phase 迟滞带：快速动作也能捕获
    let phase = this.phase
    if (phase === 'up' && kneeRaw < 155) phase = 'going_down'
    else if (phase === 'going_down' && kneeRaw < 130) phase = 'down'
    else if (phase === 'down' && kneeRaw > 145) phase = 'going_up'
    else if (phase === 'going_up' && kneeRaw > 155) phase = 'up'
    else if (phase === 'going_down' && kneeRaw > 165) phase = 'up'  // 没真下蹲就起来了

    this.kneeMinRaw = Math.min(this.kneeMinRaw, kneeRaw)
    this.kneeMaxRaw = Math.max(this.kneeMaxRaw, kneeRaw)
    this.leanMaxRaw = Math.max(this.leanMaxRaw, leanRaw)

    let event: RepEvent | undefined
    if (this.phase !== 'up' && phase === 'up') {
      const range = this.kneeMaxRaw - this.kneeMinRaw
      const okRep = this.sawDescent && range > 35 && tsMs - this.lastRepAt > MIN_REP_GAP_MS
      if (okRep) {
        this.reps += 1
        // 深度评分：<100° 满分；每多 1° 扣 1.5 分；到 130° 低分
        const depthScore = clampScore(100 - Math.max(0, this.kneeMinRaw - 100) * 1.5)
        // 躯干前倾评分：<30° 满分，>60° 0 分
        const leanScore = clampScore(100 - Math.max(0, this.leanMaxRaw - 30) * 3.3)
        // 幅度评分：>55° 满分，35° 0 分
        const rangeScore = clampScore((range - 35) * 5)
        const score = clampScore(depthScore * 0.5 + leanScore * 0.3 + rangeScore * 0.2)
        const issues: string[] = []
        if (this.kneeMinRaw > 115) issues.push('下蹲幅度再大一些')
        if (this.leanMaxRaw > 50) issues.push('挺胸收腹，身体别过度前倾')
        event = { rep: this.reps, score, issues, timestamp: tsMs }
        this.lastRepAt = tsMs
      }
      this.kneeMinRaw = 180
      this.kneeMaxRaw = 0
      this.leanMaxRaw = 0
      this.sawDescent = false
    }
    this.phase = phase

    const progress = Math.max(0, Math.min(1, (170 - kneeSmooth) / 70))
    const phaseTxt = phase === 'up' ? '站立' : phase === 'down' ? '最低点' : phase === 'going_down' ? '下蹲中' : '起立中'

    return {
      label: `深蹲 · ${phaseTxt}`,
      score: event ? event.score : clampScore(100 - Math.max(0, this.leanEMA.value() - 25) * 2),
      progress,
      phase: phaseTxt,
      issues: this.gateIssues([], tsMs),
      event,
      active: true,
    }
  }
}
