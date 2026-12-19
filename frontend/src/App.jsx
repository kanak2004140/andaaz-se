import { useCallback, useEffect, useMemo, useState } from 'react'
import { ArrowLeft, BookHeart, Mic, AlertCircle, Loader2 } from 'lucide-react'
import NewRecipe from './components/NewRecipe'
import Cookbook from './components/Cookbook'
import RecipeCard from './components/RecipeCard'
import { api, apiConfigured } from './api'

function Snow() {
  const flakes = useMemo(
    () =>
      Array.from({ length: 22 }, (_, i) => ({
        left: Math.random() * 100,
        size: 3 + Math.random() * 5,
        dur: 9 + Math.random() * 10,
        delay: -Math.random() * 18,
        opacity: 0.35 + Math.random() * 0.45,
        key: i,
      })),
    [],
  )
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden no-print" aria-hidden="true">
      {flakes.map((f) => (
        <span
          key={f.key}
          className="absolute top-0 rounded-full bg-white animate-fall"
          style={{
            left: `${f.left}%`,
            width: f.size,
            height: f.size,
            opacity: f.opacity,
            animationDuration: `${f.dur}s`,
            animationDelay: `${f.delay}s`,
          }}
        />
      ))}
    </div>
  )
}

function Handi() {
  return (
    <div className="relative w-40 sm:w-52 shrink-0" aria-hidden="true">
      {/* steam */}
      <div className="absolute left-1/2 -translate-x-1/2 -top-2 flex gap-4">
        {[0, 0.8, 1.6].map((d) => (
          <span key={d} className="block w-2.5 h-12 rounded-full bg-white/70 blur-[3px] animate-steam" style={{ animationDelay: `${d}s` }} />
        ))}
      </div>
      <svg viewBox="0 0 200 150" className="w-full drop-shadow-[0_18px_24px_rgba(90,20,5,0.35)]">
        <ellipse cx="100" cy="52" rx="74" ry="14" fill="#7a1f10" />
        <ellipse cx="100" cy="50" rx="66" ry="10" fill="#f9a440" />
        <ellipse cx="100" cy="50" rx="66" ry="10" fill="url(#halwa)" />
        <path d="M26 54c0 50 30 84 74 84s74-34 74-84c-10 9-40 14-74 14S36 63 26 54z" fill="url(#pot)" />
        <path d="M40 80c18 10 102 10 120 0" stroke="#f5b700" strokeWidth="3" fill="none" opacity=".8" />
        <path d="M46 96c18 9 90 9 108 0" stroke="#f5b700" strokeWidth="2" fill="none" opacity=".5" strokeDasharray="2 6" strokeLinecap="round" />
        <path d="M18 58c-12-2-12 14 4 12M182 58c12-2 12 14-4 12" stroke="#7a1f10" strokeWidth="5" fill="none" strokeLinecap="round" />
        <circle cx="80" cy="47" r="3" fill="#fffcf6" opacity=".8" />
        <circle cx="112" cy="51" r="2.5" fill="#5e7d4a" />
        <circle cx="96" cy="45" r="2" fill="#fffcf6" opacity=".7" />
        <defs>
          <linearGradient id="pot" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#c2341d" />
            <stop offset="1" stopColor="#7a1f10" />
          </linearGradient>
          <radialGradient id="halwa" cx=".5" cy=".4" r=".7">
            <stop offset="0" stopColor="#e0563d" />
            <stop offset="1" stopColor="#c2341d" stopOpacity=".3" />
          </radialGradient>
        </defs>
      </svg>
    </div>
  )
}

export default function App() {
  const [tab, setTab] = useState(() => (new URLSearchParams(window.location.search).get('r') ? 'cookbook' : 'new'))
  const [items, setItems] = useState(null)
  const [loading, setLoading] = useState(false)
  const [listError, setListError] = useState('')
  const [openId, setOpenId] = useState(() => new URLSearchParams(window.location.search).get('r'))
  const [openItem, setOpenItem] = useState(null)
  const [openError, setOpenError] = useState('')

  const refresh = useCallback(async () => {
    setLoading(true)
    setListError('')
    try {
      const { items } = await api.list()
      setItems(items)
    } catch (e) {
      setListError(e.message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (apiConfigured) refresh()
  }, [refresh])

  // Open a single recipe (also from ?r=<id> share links)
  useEffect(() => {
    const url = new URL(window.location.href)
    if (openId) url.searchParams.set('r', openId)
    else url.searchParams.delete('r')
    window.history.replaceState(null, '', url)
    if (!openId) return setOpenItem(null)
    let alive = true
    setOpenItem(null)
    setOpenError('')
    api
      .get(openId)
      .then(({ item }) => {
        if (!alive) return
        if (item.status !== 'DONE') throw new Error('This recipe is still being written. Check back in a minute.')
        setOpenItem(item)
      })
      .catch((e) => alive && setOpenError(e.message))
    return () => {
      alive = false
    }
  }, [openId])

  const go = (t) => {
    setTab(t)
    setOpenId(null)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const onSaved = (item) => {
    setItems((prev) => [
      {
        id: item.id,
        title: item.title,
        cook: item.cook,
        created_at: item.created_at,
        completed_at: item.completed_at,
        title_hindi: item.recipe?.title_hindi,
        total_time: item.recipe?.total_time,
        servings: item.recipe?.servings,
        story: item.recipe?.story,
        ingredient_count: item.recipe?.ingredients?.length || 0,
      },
      ...(prev || []).filter((x) => x.id !== item.id),
    ])
  }

  return (
    <div className="min-h-dvh flex flex-col">
      {/* Hero */}
      <header className="relative overflow-hidden no-print">
        <div className="absolute inset-0 bg-linear-to-br from-chili-600 via-chili-500 to-saffron-500" />
        <div className="absolute inset-0 opacity-[0.12] bg-[radial-gradient(circle_at_20%_120%,#fff_0,transparent_45%),radial-gradient(circle_at_90%_-20%,#f5b700_0,transparent_40%)]" />
        <Snow />
        <div className="relative max-w-5xl mx-auto px-5 sm:px-8 pt-10 pb-20 sm:pt-14 sm:pb-24 flex items-center justify-between gap-6">
          <div className="text-cream-50 animate-fade-up">
            <p className="inline-flex items-center gap-2 rounded-full bg-white/15 backdrop-blur px-3 py-1 text-xs font-semibold tracking-wide">
              ❄️ Winter kitchen · Family recipe saver
            </p>
            <h1 className="mt-4 font-serif text-5xl sm:text-7xl font-bold tracking-tight leading-none">
              Andaaz Se
              <span className="ml-3 font-hindi font-normal text-3xl sm:text-5xl text-turmeric-400 align-middle">अंदाज़ से</span>
            </h1>
            <p className="mt-4 font-serif italic text-xl sm:text-2xl text-cream-100/95">Dadi ki awaaz se, saaf recipe tak.</p>
            <p className="mt-3 max-w-lg text-sm sm:text-base text-cream-100/80 leading-relaxed">
              Record your elders explaining a dish in their own words, “thoda ghee”, “ek mutthi”, “andaaz se namak”. We turn it into a
              recipe with real quantities and keep their words beside them.
            </p>
          </div>
          <div className="hidden sm:block">
            <Handi />
          </div>
        </div>
        <svg className="absolute bottom-0 left-0 w-full h-8 sm:h-12 text-cream-100" viewBox="0 0 1440 60" preserveAspectRatio="none" aria-hidden="true">
          <path fill="currentColor" d="M0 60V30c120-20 240 20 360 10s240-35 360-25 240 35 360 30 240-30 360-20v35z" />
        </svg>
      </header>

      <main className="flex-1 relative max-w-5xl w-full mx-auto px-4 sm:px-8 -mt-8 sm:-mt-10 pb-16">
        {/* Tabs */}
        <nav className="no-print sticky top-3 z-20 mx-auto w-fit flex p-1.5 rounded-full bg-cream-50/90 backdrop-blur-md shadow-lift border border-cream-300/70 mb-7">
          {[
            ['new', 'New recipe', Mic],
            ['cookbook', 'Family Cookbook', BookHeart],
          ].map(([key, label, Icon]) => (
            <button
              key={key}
              onClick={() => go(key)}
              className={`relative flex items-center gap-2 rounded-full px-4 sm:px-6 py-2.5 text-sm sm:text-base font-semibold transition-all duration-300 ${
                tab === key ? 'bg-linear-to-br from-saffron-500 to-chili-500 text-white shadow-soft' : 'text-ink-700 hover:bg-cream-200/70'
              }`}
              aria-current={tab === key ? 'page' : undefined}
            >
              <Icon className="size-4" />
              {label}
              {key === 'cookbook' && items?.length > 0 && (
                <span className={`ml-0.5 rounded-full px-2 text-xs ${tab === key ? 'bg-white/25' : 'bg-saffron-300/40 text-chili-600'}`}>
                  {items.length}
                </span>
              )}
            </button>
          ))}
        </nav>

        {!apiConfigured && (
          <div className="card p-4 mb-6 flex gap-2 text-sm text-chili-700">
            <AlertCircle className="size-5 shrink-0" /> Backend URL missing. Set VITE_API_URL and rebuild.
          </div>
        )}

        {tab === 'new' && <NewRecipe onSaved={onSaved} />}

        {tab === 'cookbook' && !openId && (
          <Cookbook items={items} loading={loading} error={listError} onOpen={setOpenId} onRefresh={refresh} onNew={() => go('new')} />
        )}

        {tab === 'cookbook' && openId && (
          <div className="space-y-5">
            <button className="btn-ghost no-print" onClick={() => setOpenId(null)}>
              <ArrowLeft className="size-4" /> Back to cookbook
            </button>
            {openItem ? (
              <RecipeCard item={openItem} />
            ) : openError ? (
              <div className="card p-8 text-center text-ink-700">
                <AlertCircle className="size-8 mx-auto text-chili-500" />
                <p className="mt-3">{openError}</p>
              </div>
            ) : (
              <div className="card p-16 grid place-items-center text-ink-500">
                <Loader2 className="size-8 animate-spin text-saffron-500" />
                <p className="mt-3 font-serif italic">Opening the cookbook…</p>
              </div>
            )}
          </div>
        )}
      </main>

      <footer className="no-print border-t border-cream-300/70 bg-cream-200/40">
        <div className="max-w-5xl mx-auto px-5 sm:px-8 py-6 flex flex-col sm:flex-row items-center justify-between gap-2 text-sm text-ink-500">
          <p>
            <span className="font-semibold text-ink-700">Built on AWS:</span> Amplify · S3 · Transcribe · Bedrock · Lambda · DynamoDB
          </p>
          <p className="font-serif italic">Made with love for every Dadi, Nani & Mummy ❤</p>
        </div>
      </footer>
    </div>
  )
}
