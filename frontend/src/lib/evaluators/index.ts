import { BaseEvaluator } from './base'
import { SquatEvaluator } from './squat'
import { PushupEvaluator } from './pushup'
import { LungeEvaluator } from './lunge'
import { PlankEvaluator } from './plank'
import { JumpingJackEvaluator } from './jumping_jack'

export type { FrameMetrics, RepEvent } from './base'
export { BaseEvaluator } from './base'

export function createEvaluator(exerciseId: string): BaseEvaluator {
  switch (exerciseId) {
    case 'squat': return new SquatEvaluator()
    case 'pushup': return new PushupEvaluator()
    case 'lunge': return new LungeEvaluator()
    case 'plank': return new PlankEvaluator()
    case 'jumping_jack': return new JumpingJackEvaluator()
    default: return new SquatEvaluator()
  }
}
