/** 基于 Web Speech API 的语音提示队列 */
class SpeechQueue {
  private enabled = true
  private q: string[] = []
  private speaking = false
  private lastText = ''
  private lastAt = 0
  private static readonly MAX_QUEUE = 3

  setEnabled(v: boolean) {
    this.enabled = v
    if (!v) this.cancel()
  }

  say(text: string) {
    if (!this.enabled) return
    if (!text) return
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return
    const now = Date.now()
    // 同一句 2 秒内不重复
    if (text === this.lastText && now - this.lastAt < 2000) return
    this.lastText = text
    this.lastAt = now
    this.q.push(text)
    // 队列过长时丢弃最老的，避免语音滞后
    while (this.q.length > SpeechQueue.MAX_QUEUE) this.q.shift()
    this.tick()
  }

  private tick() {
    if (this.speaking || this.q.length === 0) return
    const text = this.q.shift()!
    const u = new SpeechSynthesisUtterance(text)
    u.lang = 'zh-CN'
    u.rate = 1.1
    u.pitch = 1.05
    u.volume = 1
    u.onend = () => { this.speaking = false; this.tick() }
    u.onerror = () => { this.speaking = false; this.tick() }
    this.speaking = true
    try { window.speechSynthesis.speak(u) } catch { this.speaking = false }
  }

  cancel() {
    this.q = []
    this.speaking = false
    try { window.speechSynthesis.cancel() } catch { /* ignore */ }
  }
}

export const speech = new SpeechQueue()
