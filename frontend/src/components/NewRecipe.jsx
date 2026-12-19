import { useEffect, useRef, useState } from 'react'
import { Mic, Square, Upload, Trash2, Wand2, AlertCircle, RotateCcw, Plus } from 'lucide-react'
import { useRecorder } from '../useRecorder'
import { api, uploadToS3 } from '../api'
import Progress from './Progress'
import RecipeCard from './RecipeCard'

const WINTER_DISHES = ['Gajar ka halwa', 'Sarson ka saag', 'Gond ke laddoo', 'Til ki chikki', 'Masala chai', 'Methi thepla']
const POLL_MS = 4000
const MAX_BYTES = 100 * 1024 * 1024

const fmt = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

export default function NewRecipe({ onSaved }) {
  const [title, setTitle] = useState('')
  const [cook, setCook] = useState('')
  const [stage, setStage] = useState(null) // upload | listen | write | ready
  const [uploadPct, setUploadPct] = useState(0)
  const [tick, setTick] = useState(0)
  const [error, setError] = useState('')
  const [result, setResult] = useState(null)
  const fileRef = useRef(null)
  const cancelled = useRef(false)
  const rec = useRecorder()

  useEffect(() => {
    cancelled.current = false
    return () => {
      cancelled.current = true
    }
  }, [])
  useEffect(() => {
    if (!stage || stage === 'ready') return
    const t = setInterval(() => setTick((x) => x + 1), 3200)
    return () => clearInterval(t)
  }, [stage])

  const busy = stage && stage !== 'ready'
  const canSubmit = title.trim() && rec.recording && !busy && rec.state !== 'recording'

  const onFile = (e) => {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    if (f.size > MAX_BYTES) return rec.setError('That file is over 100 MB. Please pick a shorter recording.')
    if (f.type && !f.type.startsWith('audio/') && !f.type.startsWith('video/'))
      return rec.setError('Please choose an audio file (voice note, mp3, m4a, wav…).')
    rec.setFile(f)
  }

  const submit = async () => {
    setError('')
    setResult(null)
    if (!title.trim()) return setError('Please give the dish a name first.')
    if (!rec.recording) return setError('Record or upload a voice note first.')
    try {
      setStage('upload')
      setUploadPct(0)
      const { ext, type, blob } = rec.recording
      const contentType = (type || `audio/${ext}`).split(';')[0]
      const { id, url, contentType: ct } = await api.uploadUrl(title.trim(), cook.trim(), ext, contentType)
      await uploadToS3(url, blob, ct || contentType, setUploadPct)
      await api.start(id)
      setStage('listen')

      const started = Date.now()
      while (!cancelled.current) {
        await sleep(POLL_MS)
        const s = await api.status(id)
        if (s.status === 'DONE') {
          setStage('ready')
          setResult(s.item)
          onSaved?.(s.item)
          return
        }
        if (s.status === 'FAILED') throw new Error(s.error || 'Something went wrong while making the recipe.')
        if (s.status === 'WRITING') setStage('write')
        if (Date.now() - started > 10 * 60 * 1000) throw new Error('This is taking unusually long. Please try again.')
      }
    } catch (e) {
      setStage(null)
      setError(e.message || 'Something went wrong. Please try again.')
    }
  }

  const reset = () => {
    setStage(null)
    setResult(null)
    setError('')
    setTitle('')
    setCook('')
    rec.clear()
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  if (result) {
    return (
      <div className="space-y-6">
        <Progress stage="ready" />
        <RecipeCard item={result} />
        <div className="flex justify-center no-print">
          <button className="btn-primary" onClick={reset}>
            <Plus className="size-5" /> Save another recipe
          </button>
        </div>
      </div>
    )
  }

  const recording = rec.state === 'recording'

  return (
    <div className="space-y-6">
      <section className="card p-5 sm:p-8 animate-fade-up">
        <div className="grid sm:grid-cols-2 gap-4">
          <label className="block">
            <span className="block text-sm font-semibold text-ink-700 mb-1.5">Dish name</span>
            <input
              className="input"
              placeholder="e.g. Nani's gajar ka halwa"
              value={title}
              maxLength={120}
              onChange={(e) => setTitle(e.target.value)}
              disabled={busy}
            />
          </label>
          <label className="block">
            <span className="block text-sm font-semibold text-ink-700 mb-1.5">Who's cooking?</span>
            <input
              className="input"
              placeholder="e.g. Dadi, Mummy, Bua ji"
              value={cook}
              maxLength={80}
              onChange={(e) => setCook(e.target.value)}
              disabled={busy}
            />
          </label>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="text-xs text-ink-500 mr-1">Winter favourites:</span>
          {WINTER_DISHES.map((d) => (
            <button
              key={d}
              type="button"
              disabled={busy}
              onClick={() => setTitle(d)}
              className="chip text-xs bg-cream-200/80 text-ink-700 hover:bg-saffron-300/40 transition"
            >
              {d}
            </button>
          ))}
        </div>

        {/* Recorder */}
        <div className="mt-8 flex flex-col items-center text-center">
          <div className="relative">
            {recording && (
              <>
                <span className="absolute inset-0 rounded-full bg-chili-500 animate-pulse-ring" />
                <span className="absolute inset-0 rounded-full bg-chili-500 animate-pulse-ring [animation-delay:0.9s]" />
              </>
            )}
            {!recording && !rec.recording && !busy && (
              <span className="absolute inset-0 rounded-full bg-saffron-500/40 animate-pulse-ring [animation-duration:2.6s]" />
            )}
            <button
              type="button"
              onClick={recording ? rec.stop : rec.start}
              disabled={busy}
              aria-label={recording ? 'Stop recording' : 'Start recording'}
              className={`relative grid place-items-center size-32 sm:size-36 rounded-full text-white transition-all duration-300 active:scale-95 focus-visible:outline-none focus-visible:ring-8 focus-visible:ring-saffron-300/50 disabled:opacity-50 ${
                recording
                  ? 'bg-linear-to-br from-chili-400 to-chili-600 shadow-[0_20px_50px_-12px_rgb(158_42_23/0.8)] scale-105'
                  : 'bg-linear-to-br from-saffron-400 to-chili-500 shadow-[0_20px_50px_-14px_rgb(194_52_29/0.7)] hover:scale-105'
              }`}
            >
              {recording ? <Square className="size-11" fill="currentColor" /> : <Mic className="size-14" strokeWidth={1.8} />}
            </button>
          </div>

          <div className="mt-5 h-8 flex items-end gap-1.5" aria-hidden="true">
            {rec.levels.map((l, i) => (
              <span
                key={i}
                className={`w-1.5 rounded-full transition-[height] duration-100 ${recording ? 'bg-chili-500' : 'bg-cream-300'}`}
                style={{ height: `${recording ? 6 + l * 26 : 6}px` }}
              />
            ))}
          </div>
          <div className={`mt-2 font-serif text-3xl tabular-nums ${recording ? 'text-chili-600' : 'text-ink-300'}`}>{fmt(rec.seconds)}</div>
          <p className="mt-1 text-sm text-ink-500 max-w-sm">
            {recording
              ? 'Recording… tap to stop when the recipe is done.'
              : 'Tap the mic and let them talk, the way they always do. Hindi, English or Hinglish.'}
          </p>

          <div className="mt-5 flex items-center gap-3 text-sm text-ink-500">
            <span className="h-px w-10 bg-cream-300" /> or <span className="h-px w-10 bg-cream-300" />
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="audio/*,video/mp4,.m4a,.mp3,.wav,.webm,.ogg,.flac,.amr,.mp4"
            className="hidden"
            onChange={onFile}
          />
          <button type="button" className="btn-ghost mt-3" onClick={() => fileRef.current?.click()} disabled={busy || recording}>
            <Upload className="size-4" /> Upload a voice note
          </button>
          <p className="mt-2 text-xs text-ink-300">WhatsApp voice notes, mp3, m4a, wav, webm. Up to 100 MB.</p>
        </div>

        {rec.error && (
          <div className="mt-5 flex gap-2 rounded-2xl bg-chili-500/8 border border-chili-500/25 p-3 text-sm text-chili-700">
            <AlertCircle className="size-5 shrink-0" /> {rec.error}
          </div>
        )}

        {rec.recording && !recording && (
          <div className="mt-6 rounded-2xl bg-white/80 border border-cream-300 p-3 sm:p-4 flex flex-col sm:flex-row sm:items-center gap-3 animate-fade-up">
            <div className="text-sm font-medium text-ink-700 truncate sm:w-40 shrink-0">
              {rec.recording.name === 'Recording' ? `Recording · ${fmt(rec.seconds)}` : rec.recording.name}
            </div>
            <audio controls src={rec.recording.url} className="w-full h-10" />
            <button type="button" onClick={rec.clear} disabled={busy} className="btn-ghost px-3 py-2 text-sm shrink-0" aria-label="Remove recording">
              <Trash2 className="size-4" /> <span className="sm:hidden">Remove</span>
            </button>
          </div>
        )}

        {error && (
          <div className="mt-5 flex items-start gap-2 rounded-2xl bg-chili-500/8 border border-chili-500/25 p-3 text-sm text-chili-700 animate-fade-up">
            <AlertCircle className="size-5 shrink-0" />
            <div className="flex-1">{error}</div>
            {rec.recording && title.trim() && (
              <button onClick={submit} className="flex items-center gap-1 font-semibold hover:underline shrink-0">
                <RotateCcw className="size-4" /> Retry
              </button>
            )}
          </div>
        )}

        <div className="mt-7 flex flex-col items-center gap-2">
          <button type="button" className="btn-primary text-lg px-8 py-4 w-full sm:w-auto" onClick={submit} disabled={!canSubmit}>
            <Wand2 className="size-5" /> Turn into recipe
          </button>
          {!busy && (!title.trim() || !rec.recording) && (
            <p className="text-xs text-ink-500">
              {!title.trim() ? 'Add a dish name' : ''}
              {!title.trim() && !rec.recording ? ' and ' : ''}
              {!rec.recording ? 'record or upload a voice note' : ''} to continue.
            </p>
          )}
        </div>
      </section>

      {busy && <Progress stage={stage} uploadPct={uploadPct} tick={tick} />}

      {!busy && (
        <section className="grid sm:grid-cols-3 gap-3 animate-fade-up">
          {[
            ['Ask what goes in', '“Kya kya daalte ho?” Let them list everything, even the little things.'],
            ['Ask how much', '“Kitna?” Keep their andaaz. We turn it into real measurements.'],
            ['Ask how you know', '“Kab pata chalta hai ki ban gaya?” That’s where the real secrets are.'],
          ].map(([h, p], i) => (
            <div key={h} className="rounded-3xl bg-white/50 border border-cream-300/70 p-4">
              <div className="text-saffron-600 font-serif text-lg font-semibold">
                {i + 1}. {h}
              </div>
              <p className="mt-1 text-sm text-ink-500 leading-relaxed">{p}</p>
            </div>
          ))}
        </section>
      )}
    </div>
  )
}
