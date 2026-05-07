import { POSE_EDGES } from './pose'

interface Landmark { x: number; y: number; z: number; visibility?: number }

export interface DrawOptions {
  mirror: boolean
  score: number       // 0-100，改变骨架颜色
  issueFlash: boolean
}

export function drawPose(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  landmarks: Landmark[] | null,
  opts: DrawOptions,
) {
  ctx.clearRect(0, 0, width, height)
  if (!landmarks) return

  const color = opts.issueFlash ? '#f87171' : opts.score >= 85 ? '#34d399' : opts.score >= 70 ? '#06b6d4' : '#fbbf24'
  const xMap = (lm: Landmark) => (opts.mirror ? (1 - lm.x) : lm.x) * width
  const yMap = (lm: Landmark) => lm.y * height

  // 边
  ctx.lineWidth = Math.max(3, width / 200)
  ctx.strokeStyle = color
  ctx.lineCap = 'round'
  ctx.beginPath()
  for (const [a, b] of POSE_EDGES) {
    const la = landmarks[a], lb = landmarks[b]
    if (!la || !lb) continue
    if ((la.visibility ?? 1) < 0.3 || (lb.visibility ?? 1) < 0.3) continue
    ctx.moveTo(xMap(la), yMap(la))
    ctx.lineTo(xMap(lb), yMap(lb))
  }
  ctx.stroke()

  // 关键点
  ctx.fillStyle = '#ffffff'
  const r = Math.max(4, width / 150)
  for (let i = 0; i < landmarks.length; i++) {
    const lm = landmarks[i]
    if ((lm.visibility ?? 1) < 0.3) continue
    if (i < 11) continue  // 忽略脸部细节
    ctx.beginPath()
    ctx.arc(xMap(lm), yMap(lm), r, 0, Math.PI * 2)
    ctx.fill()
  }
}
