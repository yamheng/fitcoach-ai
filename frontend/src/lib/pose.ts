import {
  FilesetResolver,
  PoseLandmarker,
  type PoseLandmarkerResult,
} from '@mediapipe/tasks-vision'

// BlazePose 的 33 个关键点索引
export const POSE_LM = {
  NOSE: 0,
  LEFT_SHOULDER: 11, RIGHT_SHOULDER: 12,
  LEFT_ELBOW: 13, RIGHT_ELBOW: 14,
  LEFT_WRIST: 15, RIGHT_WRIST: 16,
  LEFT_HIP: 23, RIGHT_HIP: 24,
  LEFT_KNEE: 25, RIGHT_KNEE: 26,
  LEFT_ANKLE: 27, RIGHT_ANKLE: 28,
  LEFT_FOOT: 31, RIGHT_FOOT: 32,
} as const

// 骨架连接（用于渲染）
export const POSE_EDGES: [number, number][] = [
  [11, 12], [11, 13], [13, 15], [12, 14], [14, 16], // 上半身
  [11, 23], [12, 24], [23, 24],                     // 躯干
  [23, 25], [25, 27], [27, 31],                     // 左腿
  [24, 26], [26, 28], [28, 32],                     // 右腿
]

// 模型路径：
//   默认从前端同域的 /models/pose/pose_landmarker_lite.task 加载（最快，Vercel CDN）
//   未部署模型文件时自动回退到 Google 官方 CDN
// 可通过 VITE_POSE_MODEL_URL 环境变量覆盖
const SELF_HOSTED = '/models/pose/pose_landmarker_lite.task'
const FALLBACK =
  'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task'
const MODEL_URL = import.meta.env.VITE_POSE_MODEL_URL ?? SELF_HOSTED

async function probeModel(url: string): Promise<boolean> {
  try {
    const r = await fetch(url, { method: 'HEAD', cache: 'no-store' })
    return r.ok
  } catch {
    return false
  }
}

let resolverPromise: Promise<any> | null = null

async function getResolver() {
  if (!resolverPromise) {
    resolverPromise = FilesetResolver.forVisionTasks(
      'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.18/wasm'
    )
  }
  return resolverPromise
}

export async function createPoseLandmarker(): Promise<PoseLandmarker> {
  const resolver = await getResolver()
  const primaryOk = await probeModel(MODEL_URL)
  const modelPath = primaryOk ? MODEL_URL : FALLBACK
  return PoseLandmarker.createFromOptions(resolver, {
    baseOptions: {
      modelAssetPath: modelPath,
      delegate: 'GPU',
    },
    runningMode: 'VIDEO',
    numPoses: 1,
    minPoseDetectionConfidence: 0.5,
    minPosePresenceConfidence: 0.5,
    minTrackingConfidence: 0.5,
  })
}

export type { PoseLandmarkerResult }
