import { useEffect, useRef } from 'react'

/** Live oscilloscope-style waveform from an AnalyserNode; idle state draws a gentle line. */
export default function Waveform({ analyser, active, className = '' }) {
  const ref = useRef(null)

  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    let raf
    const data = analyser ? new Uint8Array(analyser.fftSize) : null
    const history = []

    const draw = (t) => {
      const dpr = window.devicePixelRatio || 1
      const w = canvas.clientWidth
      const h = canvas.clientHeight
      if (canvas.width !== w * dpr) {
        canvas.width = w * dpr
        canvas.height = h * dpr
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, w, h)

      // Rolling amplitude bars (recent loudness), like a voice-note scrubber
      let amp = 0
      if (active && analyser) {
        analyser.getByteTimeDomainData(data)
        let sum = 0
        for (let i = 0; i < data.length; i += 4) sum += Math.abs(data[i] - 128)
        amp = Math.min(1, (sum / (data.length / 4)) / 28)
      }
      history.push(active ? amp : 0.04 + 0.03 * Math.sin(t / 400 + history.length / 3))
      const bar = 4
      const gap = 3
      const max = Math.floor(w / (bar + gap))
      while (history.length > max) history.shift()
      const grad = ctx.createLinearGradient(0, 0, w, 0)
      grad.addColorStop(0, 'rgba(232,113,26,0.25)')
      grad.addColorStop(1, active ? '#B4441C' : 'rgba(180,68,28,0.35)')
      ctx.fillStyle = grad
      const offset = w - history.length * (bar + gap)
      history.forEach((a, i) => {
        const bh = Math.max(3, a * (h - 6))
        const x = offset + i * (bar + gap)
        const y = (h - bh) / 2
        ctx.beginPath()
        ctx.roundRect ? ctx.roundRect(x, y, bar, bh, 2) : ctx.rect(x, y, bar, bh)
        ctx.fill()
      })
      raf = requestAnimationFrame(draw)
    }
    raf = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(raf)
  }, [analyser, active])

  return <canvas ref={ref} className={`w-full h-16 ${className}`} aria-hidden="true" />
}
