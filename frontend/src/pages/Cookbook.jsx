import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { BookHeart, ChefHat, Clock, Mic, PlayCircle, RefreshCw, AlertCircle, Search, Utensils } from 'lucide-react'
import Page from '../components/Page'
import { Rangoli } from '../components/Patterns'
import { api } from '../api'

const TONES = ['bg-saffron-500', 'bg-saffron-700', 'bg-[#C98B2B]', 'bg-cardamom-500', 'bg-indigo-ink', 'bg-chili-600']
const hash = (s = '') => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 0) >>> 0

export default function Cookbook() {
  const [items, setItems] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [q, setQ] = useState('')

  const load = () => {
    setLoading(true)
    setError('')
    api
      .list()
      .then((r) => setItems(r.items))
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false))
  }
  useEffect(load, [])

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase()
    return (items || []).filter((r) => !s || [r.title, r.title_hindi, r.cook, r.story].some((v) => (v || '').toLowerCase().includes(s)))
  }, [items, q])

  return (
    <Page title="My Cookbook" className="max-w-6xl w-full mx-auto px-4 sm:px-6 py-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Ghar ki rasoi ka khazana</p>
          <h1 className="mt-2 font-display text-4xl sm:text-5xl">My Cookbook</h1>
          {items?.length > 0 && <p className="mt-2 text-ink-500">{items.length} recipes saved from the family</p>}
        </div>
        {items?.length > 0 && (
          <div className="flex gap-2">
            <label className="relative flex-1 md:w-72">
              <Search className="size-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-300" />
              <input className="input py-2.5 pl-10 text-sm" placeholder="Search dishes or cooks" value={q} onChange={(e) => setQ(e.target.value)} />
            </label>
            <button className="btn-ghost px-3" onClick={load} aria-label="Refresh" disabled={loading}>
              <RefreshCw className={`size-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        )}
      </div>

      <div className="mt-8">
        {items === null && !error && (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="card h-56 animate-pulse" />
            ))}
          </div>
        )}
        {error && (
          <div className="card p-8 text-center">
            <AlertCircle className="size-10 mx-auto text-saffron-600" />
            <p className="mt-3 text-ink-700">{error}</p>
            <button className="btn-ghost mt-5" onClick={load}>
              <RefreshCw className="size-4" /> Try again
            </button>
          </div>
        )}
        {items?.length === 0 && (
          <div className="card px-6 py-14 text-center relative overflow-hidden">
            <Rangoli className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 size-[28rem] text-saffron-500/[0.07]" petals={18} />
            <div className="relative mx-auto grid place-items-center size-24 rounded-full bg-saffron-200/60">
              <BookHeart className="size-11 text-saffron-700" strokeWidth={1.6} />
            </div>
            <h2 className="relative mt-6 font-display text-3xl">Your cookbook is waiting</h2>
            <p className="relative mt-2 text-ink-500 max-w-md mx-auto">Every family has a dish nobody else can make quite right. Record the first one before the winter is over.</p>
            <Link to="/record" className="relative btn-primary mt-7">
              <Mic className="size-5" /> Record your first recipe
            </Link>
          </div>
        )}
        {items?.length > 0 && filtered.length === 0 && <p className="text-center text-ink-500 py-10">No recipe matches “{q}”.</p>}
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((r, i) => {
            const h = hash(r.id)
            return (
              <Link
                key={r.id}
                to={`/recipe/${r.id}`}
                className="group card overflow-hidden hover:-translate-y-1 hover:shadow-lift transition-all duration-300 animate-fade-up"
                style={{ animationDelay: `${Math.min(i, 8) * 60}ms` }}
              >
                {r.cover_url ? (
                  <div className="relative h-32 bg-cream-200 overflow-hidden">
                    <img src={r.cover_url} alt="" loading="lazy" className="absolute inset-0 size-full object-cover group-hover:scale-105 transition-transform duration-700" />
                    <div className="absolute inset-0 bg-linear-to-t from-black/45 via-black/0 to-transparent" />
                    {r.title_hindi && <span className="absolute right-4 bottom-3 hindi text-lg text-white max-w-[60%] truncate drop-shadow">{r.title_hindi}</span>}
                    {r.has_video && <PlayCircle className="absolute left-4 top-3 size-6 text-white drop-shadow" aria-label="Has a video" />}
                  </div>
                ) : (
                  <div className={`relative h-32 ${TONES[h % TONES.length]} overflow-hidden`}>
                    <Rangoli className="absolute -right-10 -top-12 size-52 text-white/20 group-hover:rotate-45 transition-transform duration-700" petals={12 + (h % 6)} />
                    <span className="absolute left-5 bottom-2 font-display text-6xl text-white/90 leading-none">{r.title?.[0]}</span>
                    {r.title_hindi && <span className="absolute right-4 bottom-3 hindi text-lg text-white/90 max-w-[60%] truncate">{r.title_hindi}</span>}
                    {r.has_video && <PlayCircle className="absolute left-4 top-3 size-6 text-white/90" aria-label="Has a video" />}
                  </div>
                )}
                <div className="p-5">
                  <h3 className="font-serif text-xl font-semibold leading-snug group-hover:text-saffron-700 transition-colors">{r.title}</h3>
                  {r.story && <p className="mt-1.5 text-sm italic text-ink-500 line-clamp-2">“{r.story}”</p>}
                  <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-500">
                    {r.cook && (
                      <span className="flex items-center gap-1">
                        <ChefHat className="size-3.5 text-saffron-600" /> {r.cook}
                      </span>
                    )}
                    {r.total_time && (
                      <span className="flex items-center gap-1">
                        <Clock className="size-3.5 text-saffron-600" /> {r.total_time}
                      </span>
                    )}
                    {r.ingredient_count > 0 && (
                      <span className="flex items-center gap-1">
                        <Utensils className="size-3.5 text-saffron-600" /> {r.ingredient_count} ingredients
                      </span>
                    )}
                  </div>
                </div>
              </Link>
            )
          })}
        </div>
      </div>
    </Page>
  )
}
