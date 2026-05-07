/** 运动学工具：角度、可见性等 */
export interface Landmark { x: number; y: number; z: number; visibility?: number }

/** 3 点夹角（b 为顶点），返回角度 (0-180) */
export function angle(a: Landmark, b: Landmark, c: Landmark): number {
  const v1x = a.x - b.x, v1y = a.y - b.y
  const v2x = c.x - b.x, v2y = c.y - b.y
  const dot = v1x * v2x + v1y * v2y
  const m1 = Math.hypot(v1x, v1y), m2 = Math.hypot(v2x, v2y)
  if (m1 === 0 || m2 === 0) return 0
  let cos = dot / (m1 * m2)
  cos = Math.max(-1, Math.min(1, cos))
  return (Math.acos(cos) * 180) / Math.PI
}

/** 所给关键点列表的平均 visibility */
export function avgVis(lms: Landmark[], indices: number[]): number {
  let s = 0, n = 0
  for (const i of indices) {
    const v = lms[i]?.visibility ?? 0
    s += v
    n += 1
  }
  return n ? s / n : 0
}

/** 线性映射到 [0,100] */
export function clampScore(x: number): number {
  if (!Number.isFinite(x)) return 0
  return Math.max(0, Math.min(100, x))
}
