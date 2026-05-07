/** LSTM 质量评分模型（TensorFlow.js），输入最近 30 帧的关键点；前端加载 graph model。
 *  若模型未部署或加载失败，quality() 返回 null，上层自动回退到规则分。 */
import type { PoseLandmarkerResult } from '@mediapipe/tasks-vision'

type TF = typeof import('@tensorflow/tfjs')

const MODEL_URL = '/models/quality/model.json'
const WINDOW = 30
const LM_COUNT = 33

let tfModPromise: Promise<TF> | null = null
let modelPromise: Promise<any> | null = null
let modelAvailable: boolean | null = null

async function loadTf(): Promise<TF> {
  if (!tfModPromise) {
    tfModPromise = import(/* @vite-ignore */ '@tensorflow/tfjs').catch(() => {
      modelAvailable = false
      throw new Error('tfjs not installed')
    }) as Promise<TF>
  }
  return tfModPromise
}

async function loadModel() {
  if (modelAvailable === false) return null
  if (!modelPromise) {
    modelPromise = (async () => {
      try {
        const tf = await loadTf()
        const m = await tf.loadGraphModel(MODEL_URL)
        modelAvailable = true
        return m
      } catch {
        modelAvailable = false
        return null
      }
    })()
  }
  return modelPromise
}

export class QualityScorer {
  private buffer: number[][] = []  // 每帧一个长度 99 (33*3) 的向量
  private ready = false

  async init() {
    const m = await loadModel()
    this.ready = !!m
    return this.ready
  }

  push(result: PoseLandmarkerResult) {
    const lms = result.landmarks?.[0]
    if (!lms) return
    // 先组装原始 (33,3)
    const raw: number[][] = []
    for (let i = 0; i < LM_COUNT; i++) {
      const lm = lms[i]
      raw.push([lm?.x ?? 0, lm?.y ?? 0, lm?.z ?? 0])
    }
    // 以髋中点为原点平移
    const hipX = (raw[23][0] + raw[24][0]) / 2
    const hipY = (raw[23][1] + raw[24][1]) / 2
    const hipZ = (raw[23][2] + raw[24][2]) / 2
    // 以两肩距离为尺度
    const dx = raw[11][0] - raw[12][0]
    const dy = raw[11][1] - raw[12][1]
    const scale = Math.hypot(dx, dy) || 1e-6
    const vec: number[] = []
    for (let i = 0; i < LM_COUNT; i++) {
      vec.push(
        (raw[i][0] - hipX) / scale,
        (raw[i][1] - hipY) / scale,
        (raw[i][2] - hipZ) / scale,
      )
    }
    this.buffer.push(vec)
    if (this.buffer.length > WINDOW) this.buffer.shift()
  }

  /** 返回 0-100 的质量分或 null */
  async quality(): Promise<number | null> {
    if (!this.ready || this.buffer.length < WINDOW) return null
    try {
      const tf = await loadTf()
      const m = await loadModel()
      if (!m) return null
      const input = tf.tensor3d([this.buffer], [1, WINDOW, LM_COUNT * 3])
      const out = m.predict(input) as any
      const data = await out.data()
      input.dispose()
      out.dispose()
      const v = Math.max(0, Math.min(1, data[0]))
      return v * 100
    } catch {
      return null
    }
  }

  isAvailable() { return this.ready }
  reset() { this.buffer = [] }
}
