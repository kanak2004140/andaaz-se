import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router'
import { AnimatePresence, motion } from 'framer-motion'
import { X, ChevronLeft, ChevronRight, Volume2, Square, Loader2, ListChecks, Repeat, PartyPopper } from 'lucide-react'
import { Rangoli } from '../components/Patterns'
import { dishBySlug } from '../lib/dishes'
import { api } from '../api'
import ListenPanel from '../components/ListenPanel'

export default function CookMode({ kind }) {
  const { id, slug } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  const [recipe, setRecipe] = useState(location.state?.item?.recipe || null)
  const [title, setTitle] = useState(location.state?.item?.title || '')
  const [error, setError] = useState('')
  const [step, setStep] = useState(0)
  const [dir, setDir] = useState(1)
  const [voice, setVoice] = useState('hi')
  const [speaking, setSpeaking] = useState(false)
  const [loadingVoice, setLoadingVoice] = useState(false)
  const [auto, setAuto] = useState(false)
  const [showIng, setShowIng] = useState(false)
  const [showListen, setShowListen] = useState(false)
  const listenTarget = useMemo(() => (kind === 'dish' ? { slug } : { id }), [kind, slug, id])
  const audio = useRef(null)

  useEffect(() => {
    document.title = 'Cook Mode · Andaaz Se'
    if (recipe) return
    const p =
      kind === 'dish'
        ? api.dishInfo(slug, dishBySlug(slug)?.name || slug, dishBySlug(slug)?.state || '').then((r) => {
            setRecipe(r.dish.recipe)
            setTitle(r.dish.name)
          })
        : api.get(id).then(({ item }) => {
            setRecipe(item.recipe)
            setTitle(item.title)
          })
    p.catch((e) => setError(e.message))
  }, [kind, id, slug, recipe])

  // Keep the screen awake while cooking
  useEffect(() => {
    let lock
    navigator.wakeLock?.request('screen').then((l) => (lock = l)).catch(() => {})
    return () => lock?.release?.()
  }, [])

  const steps = recipe?.steps || []
  const total = steps.length
  const done = step >= total

  const stop = useCallback(() => {
    audio.current?.pause()
    setSpeaking(false)
  }, [])

  const speak = useCallback(
    async (i = step) => {
      if (!steps[i]) return
      stop()
      setShowListen(false) // one voice at a time: closing the Suno panel stops it
      setLoadingVoice(true)
      try {
        const { audio: b64, contentType } = await api.speak(`Step ${i + 1}. ${steps[i]}`, voice)
        const el = audio.current || (audio.current = new Audio())
        el.src = `data:${contentType};base64,${b64}`
        el.onended = () => setSpeaking(false)
        await el.play()
        setSpeaking(true)
      } catch (e) {
        setError(e.message || 'Could not play audio.')
        setTimeout(() => setError(''), 3000)
      } finally {
        setLoadingVoice(false)
      }
    },
    [steps, step, voice, stop],
  )

  const go = useCallback(
    (delta) => {
      setDir(delta)
      setStep((s) => {
        const n = Math.max(0, Math.min(total, s + delta))
        if (auto && n < total) setTimeout(() => speak(n), 350)
        else stop()
        return n
      })
    },
    [total, auto, speak, stop],
  )

  useEffect(() => {
    const key = (e) => {
      if (e.key === 'ArrowRight' || e.key === ' ') (e.preventDefault(), go(1))
      if (e.key === 'ArrowLeft') go(-1)
      if (e.key === 'Escape') navigate(-1)
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [go, navigate])

  useEffect(() => () => audio.current?.pause(), [])

  const exit = () => (window.history.length > 1 ? navigate(-1) : navigate(kind === 'dish' ? `/dish/${slug}` : `/recipe/${id}`))

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-ink-900 text-cream-50 overflow-hidden">
      <Rangoli className="absolute -right-40 -bottom-40 size-[36rem] text-saffron-500/10 animate-spin-slow" petals={18} />
      <Rangoli className="absolute -left-32 -top-32 size-80 text-saffron-500/[0.07]" petals={12} />

      {/* top bar */}
      <div className="relative flex items-center justify-between gap-3 px-4 sm:px-8 pt-[max(1rem,env(safe-area-inset-top))] pb-3">
        <div className="min-w-0">
          <p className="font-hand text-saffron-300 text-lg leading-none">Cook Mode</p>
          <h1 className="font-display text-xl sm:text-2xl truncate">{title}</h1>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => (stop(), setShowListen((v) => !v))}
            className={`btn px-4 py-2.5 text-lg font-bold rounded-full ${showListen ? 'bg-cream-50 text-ink-900' : 'bg-saffron-500 hover:bg-saffron-600 text-white'}`}
            aria-pressed={showListen}
            aria-label="Suno: poori recipe sunein"
          >
            <Volume2 className="size-6" /> Suno
          </button>
          <button onClick={() => setShowIng((v) => !v)} className={`btn px-3 py-2 text-sm ${showIng ? 'bg-saffron-500 text-white' : 'bg-white/10 hover:bg-white/15'}`}>
            <ListChecks className="size-4" /> <span className="hidden sm:inline">Ingredients</span>
          </button>
          <button onClick={exit} className="grid place-items-center size-10 rounded-full bg-white/10 hover:bg-white/20 cursor-pointer" aria-label="Exit Cook Mode">
            <X className="size-5" />
          </button>
        </div>
      </div>

      {/* progress */}
      <div className="relative px-4 sm:px-8 flex gap-1.5">
        {steps.map((_, i) => (
          <button
            key={i}
            onClick={() => (setDir(i > step ? 1 : -1), setStep(i), stop())}
            className={`h-1.5 flex-1 rounded-full transition-colors cursor-pointer ${i < step ? 'bg-saffron-500' : i === step ? 'bg-saffron-300' : 'bg-white/15'}`}
            aria-label={`Go to step ${i + 1}`}
          />
        ))}
      </div>

      {/* Suno: whole recipe read aloud */}
      <AnimatePresence>
        {showListen && recipe && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="relative overflow-hidden"
          >
            <div className="mx-4 sm:mx-8 mt-3 rounded-3xl bg-white/[0.06] border border-white/10 p-4 sm:p-5">
              <p className="text-sm font-semibold text-cream-200 mb-3">Poori recipe suniye · Listen to the whole recipe</p>
              <ListenPanel target={listenTarget} dark onPlay={stop} />
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* body */}
      <div className="relative flex-1 grid place-items-center px-5 sm:px-12 overflow-hidden">
        {!recipe && !error && <Loader2 className="size-10 animate-spin text-saffron-400" />}
        {error && !recipe && <p className="text-center text-cream-200">{error}</p>}
        {recipe && (
          <AnimatePresence mode="wait" custom={dir}>
            <motion.div
              key={step}
              custom={dir}
              initial={{ opacity: 0, x: dir * 60 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: dir * -60 }}
              transition={{ duration: 0.28, ease: [0.2, 0.7, 0.2, 1] }}
              drag="x"
              dragConstraints={{ left: 0, right: 0 }}
              dragElastic={0.25}
              onDragEnd={(_, info) => (info.offset.x < -80 ? go(1) : info.offset.x > 80 ? go(-1) : null)}
              className="w-full max-w-3xl text-center select-none"
            >
              {done ? (
                <>
                  <PartyPopper className="size-14 mx-auto text-saffron-400" />
                  <p className="mt-5 font-display text-4xl sm:text-6xl">Ban gaya!</p>
                  <p className="mt-3 text-lg text-cream-200">Enjoy it warm, and don't forget to share it with the family.</p>
                  <div className="mt-8 flex justify-center gap-3">
                    <button className="btn-ghost bg-white/10 border-white/20 text-cream-50 hover:bg-white/20" onClick={() => (setDir(-1), setStep(0))}>
                      Start over
                    </button>
                    <button className="btn-primary" onClick={exit}>
                      Back to recipe
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <p className="font-display text-saffron-400 text-2xl">
                    Step {step + 1} <span className="text-cream-50/40">of {total}</span>
                  </p>
                  <p className="mt-5 font-serif text-2xl sm:text-4xl leading-snug sm:leading-tight text-cream-50">{steps[step]}</p>
                </>
              )}
            </motion.div>
          </AnimatePresence>
        )}

        {/* ingredients drawer */}
        <AnimatePresence>
          {showIng && recipe && (
            <motion.aside
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 28, stiffness: 280 }}
              className="absolute right-0 top-0 bottom-0 w-full sm:w-96 bg-cream-50 text-ink-900 p-6 overflow-y-auto shadow-lift"
            >
              <h2 className="font-serif text-2xl font-semibold">Ingredients</h2>
              <ul className="mt-4 space-y-3">
                {recipe.ingredients.map((ing, i) => (
                  <li key={i} className="border-b border-cream-300/70 pb-2">
                    <strong className="text-saffron-700">{ing.quantity}</strong> {ing.name}
                    {ing.original_phrase && <span className="block font-hand text-ink-500">“{ing.original_phrase}”</span>}
                  </li>
                ))}
              </ul>
            </motion.aside>
          )}
        </AnimatePresence>
      </div>

      {error && recipe && <p className="relative text-center text-sm text-saffron-300 pb-2">{error}</p>}

      {/* controls */}
      <div className="relative px-4 sm:px-8 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-3 flex flex-col gap-4">
        <div className="flex items-center justify-center gap-2 flex-wrap">
          <div className="inline-flex rounded-full bg-white/10 p-1" role="group" aria-label="Voice language">
            {[
              ['hi', 'हिंदी आवाज़'],
              ['en', 'English voice'],
            ].map(([code, label]) => (
              <button
                key={code}
                onClick={() => (setVoice(code), stop())}
                className={`rounded-full px-3.5 py-1.5 text-sm font-semibold transition cursor-pointer ${voice === code ? 'bg-cream-50 text-ink-900' : 'text-cream-200 hover:text-white'}`}
              >
                {label}
              </button>
            ))}
          </div>
          <button
            onClick={() => setAuto((a) => !a)}
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-sm font-semibold transition cursor-pointer ${auto ? 'bg-saffron-500 text-white' : 'bg-white/10 text-cream-200'}`}
            aria-pressed={auto}
          >
            <Repeat className="size-4" /> Auto-read
          </button>
        </div>
        <div className="flex items-center justify-between gap-3 max-w-3xl w-full mx-auto">
          <button onClick={() => go(-1)} disabled={step === 0} className="btn px-5 py-4 bg-white/10 hover:bg-white/15 text-cream-50 disabled:opacity-30" aria-label="Previous step">
            <ChevronLeft className="size-6" /> <span className="hidden sm:inline">Prev</span>
          </button>
          <button
            onClick={() => (speaking ? stop() : speak())}
            disabled={done || !recipe || loadingVoice}
            className="btn size-16 sm:size-20 bg-saffron-500 hover:bg-saffron-600 text-white shadow-[0_12px_30px_-8px_rgb(232_113_26/0.7)]"
            aria-label={speaking ? 'Stop reading' : 'Read this step aloud'}
          >
            {loadingVoice ? <Loader2 className="size-7 animate-spin" /> : speaking ? <Square className="size-6" fill="currentColor" /> : <Volume2 className="size-7" />}
          </button>
          <button onClick={() => go(1)} disabled={done || !recipe} className="btn px-5 py-4 bg-cream-50 text-ink-900 hover:bg-white disabled:opacity-30" aria-label="Next step">
            <span className="hidden sm:inline">{step === total - 1 ? 'Finish' : 'Next'}</span> <ChevronRight className="size-6" />
          </button>
        </div>
        <p className="text-center text-xs text-cream-50/40">Swipe or use ← → keys · Read aloud by Amazon Polly (Kajal)</p>
      </div>
    </div>
  )
}
