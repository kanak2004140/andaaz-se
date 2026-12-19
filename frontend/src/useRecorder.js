import { useCallback, useEffect, useRef, useState } from 'react'

const MAX_SECONDS = 10 * 60

function pickMime() {
  if (typeof MediaRecorder === 'undefined') return null
  const options = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4;codecs=mp4a.40.2', 'audio/mp4', 'audio/ogg;codecs=opus']
  return options.find((t) => MediaRecorder.isTypeSupported?.(t)) || ''
}

export function extFromMime(type = '') {
  const base = type.split(';')[0].trim().toLowerCase()
  if (base.includes('webm')) return 'webm'
  if (base.includes('mp4') || base.includes('aac')) return 'mp4'
  if (base.includes('x-m4a') || base.includes('m4a')) return 'm4a'
  if (base.includes('mpeg') || base.includes('mp3')) return 'mp3'
  if (base.includes('ogg')) return 'ogg'
  if (base.includes('wav')) return 'wav'
  if (base.includes('flac')) return 'flac'
  return 'webm'
}

/** Mic recorder with timer and live level meter (0..1 for a few bars). */
export function useRecorder() {
  const [state, setState] = useState('idle') // idle | recording
  const [seconds, setSeconds] = useState(0)
  const [levels, setLevels] = useState([0, 0, 0, 0, 0, 0, 0])
  const [error, setError] = useState('')
  const [recording, setRecording] = useState(null) // { blob, url, type, ext }

  const mediaRef = useRef(null)
  const streamRef = useRef(null)
  const chunksRef = useRef([])
  const timerRef = useRef(null)
  const rafRef = useRef(null)
  const ctxRef = useRef(null)

  const cleanup = useCallback(() => {
    clearInterval(timerRef.current)
    cancelAnimationFrame(rafRef.current)
    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null
    ctxRef.current?.close().catch(() => {})
    ctxRef.current = null
    setLevels([0, 0, 0, 0, 0, 0, 0])
  }, [])

  useEffect(() => cleanup, [cleanup])

  const stop = useCallback(() => {
    if (mediaRef.current && mediaRef.current.state !== 'inactive') mediaRef.current.stop()
  }, [])

  const start = useCallback(async () => {
    setError('')
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError("This browser can't record audio. Please upload a voice note instead.")
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
      })
      streamRef.current = stream
      const mimeType = pickMime()
      const rec = new MediaRecorder(stream, mimeType ? { mimeType } : undefined)
      chunksRef.current = []
      rec.ondataavailable = (e) => e.data.size && chunksRef.current.push(e.data)
      rec.onstop = () => {
        const type = (rec.mimeType || mimeType || 'audio/webm').split(';')[0]
        const blob = new Blob(chunksRef.current, { type })
        setRecording((old) => {
          if (old?.url) URL.revokeObjectURL(old.url)
          return { blob, url: URL.createObjectURL(blob), type, ext: extFromMime(type), name: 'Recording' }
        })
        setState('idle')
        cleanup()
      }
      mediaRef.current = rec
      rec.start(1000)
      setSeconds(0)
      setState('recording')
      const t0 = Date.now()
      timerRef.current = setInterval(() => {
        const s = Math.floor((Date.now() - t0) / 1000)
        setSeconds(s)
        if (s >= MAX_SECONDS) stop()
      }, 250)

      // Level meter
      const AC = window.AudioContext || window.webkitAudioContext
      if (AC) {
        const ctx = new AC()
        ctxRef.current = ctx
        const src = ctx.createMediaStreamSource(stream)
        const analyser = ctx.createAnalyser()
        analyser.fftSize = 64
        src.connect(analyser)
        const data = new Uint8Array(analyser.frequencyBinCount)
        const tick = () => {
          analyser.getByteFrequencyData(data)
          const bands = [1, 2, 3, 5, 7, 9, 12].map((i) => Math.min(1, (data[i] || 0) / 200))
          setLevels(bands)
          rafRef.current = requestAnimationFrame(tick)
        }
        tick()
      }
    } catch (e) {
      cleanup()
      setState('idle')
      setError(
        e?.name === 'NotAllowedError'
          ? 'Microphone permission was blocked. Allow mic access in your browser, or upload a voice note.'
          : e?.name === 'NotFoundError'
            ? 'No microphone found. Plug one in, or upload a voice note instead.'
            : "Couldn't start recording. You can upload a voice note instead.",
      )
    }
  }, [cleanup, stop])

  const setFile = useCallback((file) => {
    setRecording((old) => {
      if (old?.url) URL.revokeObjectURL(old.url)
      const fromName = file.name.split('.').pop()?.toLowerCase()
      const ext = ['webm', 'mp4', 'm4a', 'mp3', 'wav', 'ogg', 'flac', 'amr'].includes(fromName) ? fromName : extFromMime(file.type)
      return { blob: file, url: URL.createObjectURL(file), type: file.type || `audio/${ext}`, ext, name: file.name }
    })
    setError('')
  }, [])

  const clear = useCallback(() => {
    setRecording((old) => {
      if (old?.url) URL.revokeObjectURL(old.url)
      return null
    })
    setSeconds(0)
  }, [])

  return { state, seconds, levels, error, setError, recording, start, stop, setFile, clear }
}
