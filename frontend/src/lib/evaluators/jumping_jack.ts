import { clampScore, type Landmark } from '../kinematics'
import { POSE_LM } from '../pose'
import {
  BaseEvaluator, isVerticalStance, MIN_REP_GAP_MS,
  type FrameMetrics, type RepEvent,
} from './base'

/** 开合跳
 *  rep 严格定义：closed → fully-open → closed 的完整周期，且：
 *    1. 必须经过"完全打开"（armsUpOverShoulder && feetApart）
 *    2. 完全打开 → 合拢的持续时间在 [150 ms, 3500 ms] 内（太快是抖动，太慢是慢举不是跳）
 *    3. 打开阶段**踝的 y 有过一次上抬**（有过离地/屈膝，起码有"跳"的意图）
 *    4. 距离上一次 rep > 600 ms
 *  分数：手过头 + 脚大于 1.6×肩宽 + 有跳跃 = 100 分；缺失任一要素各扣 15-25 分
 */
export class JumpingJackEvaluator extends BaseEvaluator {
  private state: 'closed' | 'open' = 'closed'
  private openStartMs = 0
  private sawFullyOpen = false
  private sawArmsOverHead = false
  private sawFeetWellApart = false
  private sawJump = false
  private ankleYBaseline = 0  // closed 状态下的脚踝基线 y
  private ankleYMinInOpen = 1  // open 阶段的最高（y 最小）脚踝位置

  constructor() { super('jumping_jack', [11, 12, 15, 16, 23, 24, 25, 26, 27, 28]) }

  protected resetCycle(): void {
    this.state = 'closed'
    this.sawFullyOpen = false
    this.sawArmsOverHead = false
    this.sawFeetWellApart = false
    this.sawJump = false
  }

  update(lms: Landmark[], tsMs: number): FrameMetrics {
    const notReady = this.checkReady(lms, tsMs)
    if (notReady) return notReady
    if (!isVerticalStance(lms)) {
      this.resetCycle()
      return {
        label: '请面向镜头站立', score: 0, progress: 0, phase: '等待',
        issues: this.gateIssues(['请站立面向镜头'], tsMs),
        active: false,
      }
    }

    const L = POSE_LM
    const wristL = lms[L.LEFT_WRIST], wristR = lms[L.RIGHT_WRIST]
    const shoulderL = lms[L.LEFT_SHOULDER], shoulderR = lms[L.RIGHT_SHOULDER]
    const ankleL = lms[L.LEFT_ANKLE], ankleR = lms[L.RIGHT_ANKLE]

    const shoulderWidth = Math.max(0.08, Math.abs(shoulderL.x - shoulderR.x))
    const shoulderY = (shoulderL.y + shoulderR.y) / 2
    const headY = lms[L.NOSE]?.y ?? shoulderY - 0.10
    const feetDist = Math.abs(ankleL.x - ankleR.x)
    const ankleY = (ankleL.y + ankleR.y) / 2

    const armsUpOverShoulder = wristL.y < shoulderY - 0.05 && wristR.y < shoulderY - 0.05
    const armsOverHead = wristL.y < headY && wristR.y < headY
    const feetApart = feetDist > shoulderWidth * 1.3
    const feetWellApart = feetDist > shoulderWidth * 1.6
    const armsDown = wristL.y > shoulderY + 0.05 && wristR.y > shoulderY + 0.05
    const feetClosed = feetDist < shoulderWidth * 0.9

    const isFullyOpen = armsUpOverShoulder && feetApart
    const isFullyClosed = armsDown && feetClosed

    let event: RepEvent | undefined

    if (this.state === 'closed') {
      this.ankleYBaseline = ankleY
      if (isFullyOpen) {
        this.state = 'open'
        this.openStartMs = tsMs
        this.sawFullyOpen = true
        this.ankleYMinInOpen = ankleY
      }
    } else {
      // 在 open 阶段持续追踪
      this.ankleYMinInOpen = Math.min(this.ankleYMinInOpen, ankleY)
      if (armsOverHead) this.sawArmsOverHead = true
      if (feetWellApart) this.sawFeetWellApart = true
      // 跳跃判断：脚踝最高点显著高于基线（y 减少 > 0.015 归一化单位）
      if (this.ankleYBaseline - this.ankleYMinInOpen > 0.015) this.sawJump = true

      if (isFullyClosed) {
        const openDur = tsMs - this.openStartMs
        const gap = tsMs - this.lastRepAt
        const validTiming = openDur >= 150 && openDur <= 3500
        if (this.sawFullyOpen && validTiming && gap > MIN_REP_GAP_MS) {
          this.reps += 1
          const armQ = this.sawArmsOverHead ? 100 : 75
          const feetQ = this.sawFeetWellApart ? 100 : 70
          const jumpQ = this.sawJump ? 100 : 75
          const score = clampScore(armQ * 0.4 + feetQ * 0.35 + jumpQ * 0.25)
          const issues: string[] = []
          if (!this.sawArmsOverHead) issues.push('手臂再高一些，举过头顶')
          if (!this.sawFeetWellApart) issues.push('双脚再打开一些')
          if (!this.sawJump) issues.push('要有跳跃动作，不是慢慢开合')
          event = { rep: this.reps, score, issues, timestamp: tsMs }
          this.lastRepAt = tsMs
        }
        this.state = 'closed'
        this.sawFullyOpen = false
        this.sawArmsOverHead = false
        this.sawFeetWellApart = false
        this.sawJump = false
      }
    }

    const isOpen = this.state === 'open'
    return {
      label: `开合跳 · ${isOpen ? '打开' : '合拢'}`,
      score: event ? event.score : (isOpen ? 75 : 60),
      progress: isOpen ? 1 : 0,
      phase: this.state,
      issues: this.gateIssues([], tsMs),
      event,
      active: true,
    }
  }
}
