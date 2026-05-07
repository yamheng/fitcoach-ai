import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { api } from '../api'
import { createPoseLandmarker, type PoseLandmarkerResult } from '../lib/pose'
import { drawPose } from '../lib/draw'
import { createEvaluator, type FrameMetrics } from '../lib/evaluators'
import { speech } from '../lib/speech'
import { QualityScorer } from '../lib/quality'
import type { Exercise, RepDetail } from '../types'
import { exerciseName } from '../lib/labels'

type Status = 'init' | 'ready' | 'running' | 'ended' | 'error'

/** LSTM 质量模型只用这几个动作训练过，对其他动作不应用融合（会污染分数）。 */
const LSTM_TRAINED_EXERCISES = new Set(['squat', 'pushup', 'lunge', 'jumping_jack'])

interface WorkoutResp {
  id: number
  unlocked?: string[]
}

const LOOP_FPS = 24  // 推理节流，旧手机友好

export default function WorkoutPage() {
  const { exerciseId = 'squat' } = useParams()
  const nav = useNavigate()
  const [exercise, setExercise] = useState<Exercise | null>(null)

  const videoRef = useRef<HTMLVideoElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  const [mirror, setMirror] = useState(true)
  const [status, setStatus] = useState<Status>('init')
  const [errMsg, setErrMsg] = useState<string | null>(null)
  const [reps, setReps] = useState(0)
  const [lastScore, setLastScore] = useState(0)
  const [liveScore, setLiveScore] = useState(0)
  const [scoreFlash, setScoreFlash] = useState(false)
  const [label, setLabel] = useState('准备中…')
  const [issueFlash, setIssueFlash] = useState(false)
  const [tts, setTts] = useState(true)
  const [hasDlModel, setHasDlModel] = useState(false)

  // ---- 所有跨 rAF 帧稳定引用，避免闭包旧值 ----
  const statusRef = useRef<Status>('init')
  const hasDlRef = useRef(false)
  const mirrorStateRef = useRef(true)
  const evaluatorRef = useRef(createEvaluator(exerciseId))
  const scorerRef = useRef<QualityScorer>(new QualityScorer())
  const detailsRef = useRef<RepDetail[]>([])
  const startAtRef = useRef(0)
  const lastInferAtRef = useRef(0)
  const rafRef = useRef<number | null>(null)
  const landmarkerRef = useRef<Awaited<ReturnType<typeof createPoseLandmarker>> | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const dlScoreRef = useRef<number | null>(null)
  const dlInFlightRef = useRef(false)
  const lastDlAtRef = useRef(0)

  useEffect(() => { statusRef.current = status }, [status])
  useEffect(() => { hasDlRef.current = hasDlModel }, [hasDlModel])
  useEffect(() => { mirrorStateRef.current = mirror }, [mirror])
  useEffect(() => { speech.setEnabled(tts) }, [tts])

  // 切换动作：重置评估器 + LSTM buffer
  useEffect(() => {
    evaluatorRef.current = createEvaluator(exerciseId)
    scorerRef.current.reset()
    detailsRef.current = []
    dlScoreRef.current = null
    setReps(0)
    setLastScore(0)
    setLiveScore(0)
    setScoreFlash(false)
    api.get<Exercise>(`/api/exercises/${exerciseId}`).then(setExercise).catch(() => {})
  }, [exerciseId])

  // 初始化摄像头 + 模型
  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const [lm] = await Promise.all([
          createPoseLandmarker(),
          scorerRef.current.init().then(ok => !cancelled && setHasDlModel(ok)),
        ])
        if (cancelled) { lm.close?.(); return }
        landmarkerRef.current = lm

        const stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
        })
        if (cancelled) { stream.getTracks().forEach(t => t.stop()); return }
        streamRef.current = stream
        if (videoRef.current) {
          videoRef.current.srcObject = stream
          await videoRef.current.play()
        }
        setStatus('ready')
      } catch (e: any) {
        setErrMsg(e?.message ?? '无法启动摄像头或模型')
        setStatus('error')
      }
    })()
    return () => {
      cancelled = true
      releaseResources()
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function start() {
    if (statusRef.current !== 'ready') return
    evaluatorRef.current = createEvaluator(exerciseId)
    scorerRef.current.reset()
    detailsRef.current = []
    dlScoreRef.current = null
    setReps(0)
    setLastScore(0)
    setLiveScore(0)
    setScoreFlash(false)
    startAtRef.current = performance.now()
    lastInferAtRef.current = 0
    setStatus('running')
    speech.say(`${exerciseName(exerciseId)}，开始！`)
    rafRef.current = requestAnimationFrame(loop)
  }

  function loop() {
    if (statusRef.current !== 'running') return
    rafRef.current = requestAnimationFrame(loop)

    const now = performance.now()
    const minGap = 1000 / LOOP_FPS
    if (now - lastInferAtRef.current < minGap) return
    lastInferAtRef.current = now

    const video = videoRef.current
    const canvas = canvasRef.current
    const lm = landmarkerRef.current
    if (!video || !canvas || !lm || video.readyState < 2) return

    let result: PoseLandmarkerResult
    try {
      result = lm.detectForVideo(video, now)
    } catch {
      return
    }
    const landmarks = result.landmarks?.[0] ?? null
    scorerRef.current.push(result)

    let frame: FrameMetrics = { label: '等待', score: 0, progress: 0, phase: '', issues: [] }
    if (landmarks) frame = evaluatorRef.current.update(landmarks as any, now)

    // LSTM 推理节流到 250ms 一次，避免并发堆积
    if (hasDlRef.current && !dlInFlightRef.current && now - lastDlAtRef.current > 250) {
      dlInFlightRef.current = true
      lastDlAtRef.current = now
      scorerRef.current.quality()
        .then(q => { if (q != null) dlScoreRef.current = q })
        .catch(() => { /* model 不可用时已 cache false，不会再调用 */ })
        .finally(() => { dlInFlightRef.current = false })
    }

    const dl = dlScoreRef.current
    // 仅对 LSTM 训练过的动作做融合；其他动作（如平板）不融合以免失真
    const lstmUsable = dl != null && LSTM_TRAINED_EXERCISES.has(exerciseId)

    const cw = (canvas.width = video.videoWidth || 720)
    const ch = (canvas.height = video.videoHeight || 1280)
    const ctx = canvas.getContext('2d')!
    drawPose(ctx, cw, ch, landmarks as any, {
      mirror: mirrorStateRef.current,
      // 骨架颜色用**规则分**，与 issues 提示保持一致，避免"黄骨架但没提示"的割裂
      score: frame.score,
      issueFlash: frame.issues.length > 0,
    })

    setLabel(frame.label)
    // 实时分：反映当前姿势质量（每帧刷新）
    setLiveScore(Math.round(frame.score))

    if (frame.event) {
      const scored = lstmUsable ? frame.event.score * 0.6 + (dl as number) * 0.4 : frame.event.score
      const detail: RepDetail = { ...frame.event, score: Math.round(scored) }
      detailsRef.current.push(detail)
      setReps(detail.rep)
      setLastScore(detail.score)
      setScoreFlash(true)
      setTimeout(() => setScoreFlash(false), 1500)
      if (detail.issues.length > 0) speech.say(detail.issues[0])
      else if (detail.score >= 85) speech.say(`${detail.rep}, 很棒`)
      else speech.say(String(detail.rep))
    } else if (frame.issues.length > 0) {
      frame.issues.forEach(i => speech.say(i))
      setIssueFlash(true)
      setTimeout(() => setIssueFlash(false), 400)
    }
  }

  async function end() {
    if (statusRef.current === 'ended') return
    setStatus('ended')
    if (rafRef.current != null) cancelAnimationFrame(rafRef.current)
    rafRef.current = null
    speech.cancel()
    stopCamera()

    const duration = Math.max(1, Math.floor((performance.now() - startAtRef.current) / 1000))
    const details = detailsRef.current
    const avg = details.length ? details.reduce((s, d) => s + d.score, 0) / details.length : 0
    // 平板：reps = 评估器累积的标准姿势秒数（塌腰不计）
    // 其他：reps = 完成的 rep 数量
    const reps = evaluatorRef.current.reps
    const calories = exercise ? reps * exercise.calories_per_rep : 0

    let unlocked: string[] = []
    try {
      const r = await api.post<WorkoutResp>('/api/workouts', {
        exercise: exerciseId,
        duration_sec: duration,
        reps,
        avg_score: avg,
        calories,
        details,
      })
      unlocked = r.unlocked ?? []
    } catch (e) {
      console.warn('save failed', e)
    }

    nav('/report', {
      state: { exerciseId, reps, duration, avgScore: avg, calories, details, unlocked },
      replace: true,
    })
  }

  function stopCamera() {
    streamRef.current?.getTracks().forEach(t => t.stop())
    streamRef.current = null
    if (videoRef.current) videoRef.current.srcObject = null
  }

  function releaseResources() {
    if (rafRef.current != null) cancelAnimationFrame(rafRef.current)
    rafRef.current = null
    speech.cancel()
    stopCamera()
    landmarkerRef.current?.close?.()
    landmarkerRef.current = null
  }

  const progressBar = Math.min(1, reps / (exercise?.target_reps ?? (exercise?.is_hold ? 30 : 10)))

  return (
    <div className="relative h-screen bg-black overflow-hidden">
      <video ref={videoRef} playsInline muted
        className="absolute inset-0 w-full h-full object-cover"
        style={{ transform: mirror ? 'scaleX(-1)' : 'none' }} />
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full pointer-events-none" />

      <div className={`absolute inset-0 pointer-events-none transition-opacity duration-300 ${issueFlash ? 'opacity-100' : 'opacity-0'}`}
        style={{ background: 'radial-gradient(ellipse at center, transparent 40%, rgba(248,113,113,0.35))' }} />

      <div className="absolute top-0 inset-x-0 px-4 pt-4 safe-top flex items-start justify-between">
        <button onClick={() => { releaseResources(); nav(-1) }} className="w-10 h-10 rounded-full bg-black/50 text-white flex items-center justify-center">←</button>
        <div className="text-center text-white">
          <div className="text-xs opacity-80">{exercise?.name ?? ''}</div>
          <div className="text-base font-semibold">{label}</div>
          {hasDlModel && <div className="text-[10px] text-brand-300 mt-0.5">DL 模型已启用</div>}
        </div>
        <div className="flex gap-2">
          <button onClick={() => setTts(v => !v)} className="w-10 h-10 rounded-full bg-black/50 text-white text-lg">
            {tts ? '🔊' : '🔇'}
          </button>
          <button onClick={() => setMirror(v => !v)} className="w-10 h-10 rounded-full bg-black/50 text-white text-lg">⇄</button>
        </div>
      </div>

      <div className="absolute left-4 top-24 safe-top">
        <div className="bg-black/50 rounded-2xl px-4 py-2 text-white">
          <div className="text-xs opacity-80">{exercise?.is_hold ? '保持时长' : '次数'}</div>
          <div className="text-5xl font-black leading-none mt-1 tabular-nums">{reps}</div>
          <div className="text-xs mt-1 opacity-80">目标 {exercise?.target_reps ?? 10}{exercise?.is_hold ? 's' : ''}</div>
        </div>
      </div>

      <div className="absolute right-4 top-24 safe-top">
        <div className="bg-black/50 rounded-2xl px-4 py-2 text-white text-center">
          <div className="text-xs opacity-80">{scoreFlash ? '本次得分' : '实时得分'}</div>
          <div className={`text-3xl font-bold tabular-nums transition-colors ${scoreFlash ? 'text-amber-300' : liveScore >= 85 ? 'text-emerald-400' : liveScore >= 70 ? 'text-brand-400' : liveScore >= 50 ? 'text-amber-400' : 'text-red-400'}`}>{scoreFlash ? lastScore : liveScore}</div>
        </div>
      </div>

      <div className="absolute bottom-0 inset-x-0 px-4 pb-6 safe-bottom">
        <div className="h-2 bg-white/20 rounded-full overflow-hidden mb-3">
          <div className="h-full bg-gradient-to-r from-brand-500 to-emerald-400 transition-[width] duration-300" style={{ width: `${progressBar * 100}%` }} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          {status !== 'running' ? (
            <button onClick={start} disabled={status !== 'ready'} className="btn-primary col-span-2">
              {status === 'init' ? '加载模型…' : status === 'error' ? (errMsg ?? '出错') : status === 'ended' ? '已结束' : '开始训练'}
            </button>
          ) : (
            <>
              <button onClick={end} className="btn-secondary">结束</button>
              <button onClick={end} className="btn-primary">完成本组</button>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
