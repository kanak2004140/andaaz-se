import { BookHeart, ChefHat, Clock, Mic, RefreshCw, AlertCircle, Search } from 'lucide-react'
import { useMemo, useState } from 'react'

const TILE_STYLES = [
  'from-saffron-400 to-chili-500',
  'from-chili-500 to-chili-700',
  'from-turmeric-400 to-saffron-600',
  'from-cardamom-500 to-[#3f5a31]',
  'from-[#b5562b] to-[#6e2a14]',
  'from-saffron-500 to-[#b5562b]',
]
const EMOJI = ['🍲', '🥘', '🍛', '🫓', '🍮', '🥣', '🧆', '🫖']

function hash(s = '') {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0
  return Math.abs(h)
}

function Skeleton() {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {[0, 1, 2].map((i) => (
        <div key={i} className="card overflow-hidden">
          <div className="h-28 bg-cream-200 relative overflow-hidden">
            <div className="absolute inset-0 shimmer-bar animate-shimmer" />
          </div>
          <div className="p-5 space-y-3">
            <div className="h-5 w-2/3 rounded bg-cream-200" />
            <div className="h-4 w-1/2 rounded bg-cream-200" />
          </div>
        </div>
      ))}
    </div>
  )
}

export default function Cookbook({ items, loading, error, onOpen, onRefresh, onNew }) {
  const [q, setQ] = useState('')
  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase()
    if (!s) return items || []
    return (items || []).filter((r) =>
      [r.title, r.title_hindi, r.cook, r.story].some((v) => (v || '').toLowerCase().includes(s)),
    )
  }, [items, q])

  if (loading && !items) return <Skeleton />

  if (error && !items)
    return (
      <div className="card p-8 text-center animate-fade-up">
        <AlertCircle className="size-10 mx-auto text-chili-500" />
        <p className="mt-3 text-ink-700">{error}</p>
        <button className="btn-ghost mt-5" onClick={onRefresh}>
          <RefreshCw className="size-4" /> Try again
        </button>
      </div>
    )

  if (!items?.length)
    return (
      <div className="card px-6 py-14 text-center animate-fade-up">
        <div className="mx-auto grid place-items-center size-24 rounded-full bg-linear-to-br from-saffron-300/50 to-chili-500/20">
          <BookHeart className="size-11 text-chili-500" strokeWidth={1.6} />
        </div>
        <h3 className="mt-6 font-serif text-2xl sm:text-3xl font-semibold">Your cookbook is waiting</h3>
        <p className="mt-2 text-ink-500 max-w-md mx-auto">
          Every family has a dish nobody else can make quite right. Record the first one before the winter is over.
        </p>
        <button className="btn-primary mt-7" onClick={onNew}>
          <Mic className="size-5" /> Record your first recipe
        </button>
      </div>
    )

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row gap-3 sm:items-center justify-between">
        <p className="text-ink-500">
          <span className="font-serif text-2xl text-ink-900 font-semibold">{items.length}</span> recipe{items.length === 1 ? '' : 's'} saved from the family
        </p>
        <div className="flex gap-2">
          <label className="relative flex-1 sm:w-64">
            <Search className="size-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-300" />
            <input className="input py-2.5 pl-10 text-sm" placeholder="Search dishes or cooks" value={q} onChange={(e) => setQ(e.target.value)} />
          </label>
          <button className="btn-ghost px-3" onClick={onRefresh} aria-label="Refresh cookbook" disabled={loading}>
            <RefreshCw className={`size-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {filtered.length === 0 && <p className="text-center text-ink-500 py-10">No recipe matches “{q}”.</p>}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {filtered.map((r, i) => {
          const h = hash(r.id)
          return (
            <button
              key={r.id}
              onClick={() => onOpen(r.id)}
              className="card overflow-hidden text-left group hover:shadow-lift hover:-translate-y-1 transition-all duration-300 animate-fade-up focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-saffron-300/60"
              style={{ animationDelay: `${Math.min(i, 8) * 60}ms` }}
            >
              <div className={`relative h-28 bg-linear-to-br ${TILE_STYLES[h % TILE_STYLES.length]} overflow-hidden`}>
                <div className="absolute -right-6 -bottom-8 size-32 rounded-full bg-white/10" />
                <div className="absolute right-10 -top-10 size-24 rounded-full bg-white/10" />
                <span className="absolute left-5 bottom-3 text-5xl drop-shadow-md transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-6">
                  {EMOJI[h % EMOJI.length]}
                </span>
                {r.title_hindi && (
                  <span className="absolute right-4 top-3 font-hindi text-lg text-white/90 max-w-[60%] truncate">{r.title_hindi}</span>
                )}
              </div>
              <div className="p-5">
                <h3 className="font-serif text-xl font-semibold leading-snug text-ink-900 group-hover:text-chili-600 transition-colors">
                  {r.title}
                </h3>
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
                  {r.ingredient_count > 0 && <span>{r.ingredient_count} ingredients</span>}
                </div>
              </div>
            </button>
          )
        })}
      </div>
    </div>
  )
}
