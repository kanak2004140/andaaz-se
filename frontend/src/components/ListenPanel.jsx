import { useCallback, useEffect, useRef, useState } from 'react'
import { Volume2, Play, Pause, RotateCcw, Square, Loader2, AlertCircle } from 'lucide-react'
import { api } from '../api'

/** Audio-to-audio: the whole recipe read aloud in the listener's language.
 *  Hindi/English: Amazon Polly MP3 from the API. Bengali/Tamil/Marathi/Punjabi: translated
 *  lines spoken by the device's own voice (speechSynthesis), when the device has one. */
export const LISTEN_LANGS = [
  { code: 'hi', label: 'हिन्दी' },
  { code: 'en', label: 'English' },
  { code: 'bn', label: 'বাংলা' },
  { code: 'ta', label: 'தமிழ்' },
  { code: 'mr', label: 'मराठी' },
  { code: 'pa', label: 'ਪੰਜਾਬੀ' },
]
const NO_VOICE = 'Is device par ye awaaz nahi hai, Hindi mein suniye'
const LS_KEY = 'andaaz:listen-lang'

// A few samples of silent WAV, played inside the tap so mobile browsers allow the real audio later.
const SILENT = (() => {
  const b = new Uint8Array(46)
  const v = new DataView(b.buffer)
  const s = (o, str) => [...str].forEach((c, i) => (b[o + i] = c.charCodeAt(0)))
  s(0, 'RIFF'), v.setUint32(4, 38, true), s(8, 'WAVE'), s(12, 'fmt '), v.setUint32(16, 16, true)
  v.setUint16(20, 1, true), v.setUint16(22, 1, true), v.setUint32(24, 8000, true), v.setUint32(28, 16000, true)
  v.setUint16(32, 2, true), v.setUint16(34, 16, true), s(36, 'data'), v.setUint32(40, 2, true)
  return 'data:audio/wav;base64,' + btoa(String.fromCharCode(...b))
})()

function loadVoices(timeout = 1500) {
  const synth = window.speechSynthesis
  if (!synth) return Promise.resolve([])
  const now = synth.getVoices()
  if (now.length) return Promise.resolve(now)
  return new Promise((resolve) => {
    const done = () => {
      synth.removeEventListener?.('voiceschanged', done)
      resolve(synth.getVoices())
    }
    synth.addEventListener?.('voiceschanged', done)
    setTimeout(done, timeout)
  })
}

function pickVoice(voices, code) {
  const norm = (l) => (l || '').replace('_', '-').toLowerCase()
  return voices.find((v) => norm(v.lang) === `${code}-in`) || voices.find((v) => norm(v.lang) === code || norm(v.lang).startsWith(`${code}-`))
}

export function useListen(target, onPlay) {
  const [lang, setLang] = useState(() => localStorage.getItem(LS_KEY) || 'hi')
  const [status, setStatus] = useState('idle') // idle | loading | playing | paused | ended | novoice | error
  const [error, setError] = useState('')
  const [caption, setCaption] = useState('')
  const audio = useRef(null)
  const token = useRef(0) // bumps on every stop, so stale callbacks do nothing
  const mode = useRef('audio')
  const lines = useRef([])
  const idx = useRef(0)
  const voice = useRef(null)
  const utter = useRef(null) // keep the utterance referenced (Chrome drops events of collected ones)

  const halt = useCallback(() => {
    token.current++
    audio.current?.pause()
    window.speechSynthesis?.cancel()
  }, [])

  useEffect(() => halt, [halt])

  const speakLine = useCallback((i, t) => {
    if (t !== token.current) return
    if (i >= lines.current.length) {
      setStatus('ended')
      setCaption('')
      return
    }
    idx.current = i
    setCaption(lines.current[i])
    const u = new SpeechSynthesisUtterance(lines.current[i])
    u.voice = voice.current
    u.lang = voice.current.lang
    u.rate = 0.9
    u.onend = () => speakLine(i + 1, t)
    u.onerror = () => {
      if (t !== token.current) return
      setStatus('error')
      setError('Awaaz ruk gayi. Dobara suniye.')
    }
    utter.current = u
    window.speechSynthesis.speak(u)
  }, [])

  const play = useCallback(
    async (code = lang) => {
      halt()
      const t = token.current
      // Unlock audio + speech while we are still inside the tap (iOS/Safari autoplay rules).
      const el = audio.current || (audio.current = new Audio())
      el.src = SILENT
      el.play().catch(() => {})
      if (code !== 'hi' && code !== 'en' && window.speechSynthesis) window.speechSynthesis.speak(new SpeechSynthesisUtterance(''))
      setLang(code)
      localStorage.setItem(LS_KEY, code)
      setError('')
      setCaption('')
      setStatus('loading')
      onPlay?.()
      try {
        const res = await api.listen(target, code)
        if (t !== token.current) return
        mode.current = res.mode
        if (res.mode === 'audio') {
          el.pause()
          el.src = res.url
          el.onended = () => t === token.current && setStatus('ended')
          await el.play()
          if (t === token.current) setStatus('playing')
          return
        }
        const v = pickVoice(await loadVoices(), code)
        if (t !== token.current) return
        if (!v) {
          setStatus('novoice')
          return
        }
        voice.current = v
        lines.current = res.lines || []
        setStatus('playing')
        speakLine(0, t)
      } catch (e) {
        if (t !== token.current) return
        setStatus('error')
        setError(e.message || 'Awaaz nahi chal payi. Dobara suniye.')
      }
    },
    [lang, target, onPlay, halt, speakLine],
  )

  const pause = useCallback(() => {
    if (mode.current === 'audio') audio.current?.pause()
    else halt() // speechSynthesis.pause() is unreliable on Android: cancel and resume from this line
    setStatus('paused')
  }, [halt])

  const resume = useCallback(() => {
    setStatus('playing')
    if (mode.current === 'audio') audio.current?.play()
    else speakLine(idx.current, token.current)
  }, [speakLine])

  const replay = useCallback(() => {
    setStatus('playing')
    if (mode.current === 'audio') {
      audio.current.currentTime = 0
      audio.current.play()
    } else {
      halt()
      speakLine(0, token.current)
    }
  }, [halt, speakLine])

  const stop = useCallback(() => {
    halt()
    setStatus('idle')
    setCaption('')
  }, [halt])

  return { lang, status, error, caption, play, pause, resume, replay, stop }
}

export default function ListenPanel({ target, dark = false, onPlay, className = '' }) {
  const l = useListen(target, onPlay)
  const active = ['loading', 'playing', 'paused', 'ended'].includes(l.status)
  const playing = l.status === 'playing'

  const chip = (on) =>
    on
      ? dark ? 'bg-cream-50 text-ink-900 border-cream-50' : 'bg-ink-900 text-cream-50 border-ink-900'
      : dark ? 'bg-white/10 text-cream-100 border-white/15 hover:bg-white/20' : 'bg-white text-ink-700 border-cream-300 hover:border-saffron-400'
  const round = dark ? 'bg-white/10 hover:bg-white/20 text-cream-50' : 'bg-white border border-cream-300 hover:border-saffron-400 text-ink-900'

  return (
    <div className={`flex flex-col gap-4 ${className}`}>
      <div className="flex flex-wrap items-center gap-3">
        {!active && (
          <button
            onClick={() => l.play()}
            className="btn px-7 py-4 text-2xl font-bold rounded-full bg-saffron-500 hover:bg-saffron-600 text-white shadow-[0_12px_30px_-8px_rgb(232_113_26/0.7)]"
            aria-label="Suno: recipe ko sunein"
          >
            <Volume2 className="size-8" /> Suno
          </button>
        )}
        {active && (
          <div className="flex items-center gap-3" role="group" aria-label="Player">
            <button
              onClick={() => (playing ? l.pause() : l.status === 'ended' ? l.replay() : l.resume())}
              disabled={l.status === 'loading'}
              className="relative grid place-items-center size-20 rounded-full bg-saffron-500 hover:bg-saffron-600 text-white shadow-[0_12px_30px_-8px_rgb(232_113_26/0.7)] cursor-pointer disabled:cursor-wait"
              aria-label={playing ? 'Rokein (pause)' : 'Chalayein (play)'}
            >
              {playing && <span className="absolute inset-0 rounded-full bg-saffron-400/40 animate-ping" />}
              {l.status === 'loading' ? (
                <Loader2 className="size-9 animate-spin" />
              ) : playing ? (
                <Pause className="relative size-9" fill="currentColor" />
              ) : (
                <Play className="relative size-9 translate-x-0.5" fill="currentColor" />
              )}
            </button>
            <button onClick={l.replay} disabled={l.status === 'loading'} className={`grid place-items-center size-16 rounded-full cursor-pointer disabled:opacity-40 ${round}`} aria-label="Shuru se (replay)">
              <RotateCcw className="size-7" />
            </button>
            <button onClick={l.stop} className={`grid place-items-center size-16 rounded-full cursor-pointer ${round}`} aria-label="Band karein (stop)">
              <Square className="size-6" fill="currentColor" />
            </button>
          </div>
        )}
      </div>

      <div className="flex flex-wrap gap-2" role="group" aria-label="Bhasha chunein (language)">
        {LISTEN_LANGS.map((x) => (
          <button
            key={x.code}
            onClick={() => l.play(x.code)}
            lang={x.code}
            className={`min-h-12 rounded-full border px-4 text-lg font-semibold transition cursor-pointer inline-flex items-center gap-1.5 ${chip(l.lang === x.code)}`}
            aria-pressed={l.lang === x.code}
          >
            <Volume2 className="size-4 opacity-70" /> {x.label}
          </button>
        ))}
      </div>

      {l.caption && (
        <p lang={l.lang} className={`text-lg leading-snug ${dark ? 'text-cream-100' : 'text-ink-700'}`}>
          {l.caption}
        </p>
      )}

      {l.status === 'novoice' && (
        <div className={`rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center gap-3 ${dark ? 'bg-white/10' : 'bg-saffron-100/70 border border-saffron-300/60'}`}>
          <p className={`flex items-center gap-2 font-semibold ${dark ? 'text-cream-50' : 'text-ink-900'}`}>
            <AlertCircle className="size-6 shrink-0 text-saffron-500" /> {NO_VOICE}
          </p>
          <button onClick={() => l.play('hi')} className="btn px-5 py-3 text-lg rounded-full bg-saffron-500 hover:bg-saffron-600 text-white shrink-0">
            <Volume2 className="size-6" /> हिन्दी में सुनिए
          </button>
        </div>
      )}
      {l.status === 'error' && (
        <p className={`flex items-center gap-2 text-sm ${dark ? 'text-saffron-300' : 'text-chili-600'}`}>
          <AlertCircle className="size-4" /> {l.error}
        </p>
      )}
    </div>
  )
}
