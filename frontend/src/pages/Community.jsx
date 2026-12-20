import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { Heart, MessageCircle, MapPin, Plus, Users, ChefHat, AlertCircle, RefreshCw } from 'lucide-react'
import Page from '../components/Page'
import ShareDialog from '../components/ShareDialog'
import { Rangoli } from '../components/Patterns'
import { STATE_NAMES } from '../lib/dishes'
import { api } from '../api'
import { useAuth, useRequireLogin } from '../components/AuthProvider'

const ago = (ts) => {
  const s = (Date.now() - Number(ts)) / 1000
  if (s < 60) return 'just now'
  if (s < 3600) return `${Math.floor(s / 60)}m ago`
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`
  return `${Math.floor(s / 86400)}d ago`
}

export function TriedButton({ post, onChange, size = 'md' }) {
  const { user } = useAuth()
  const requireLogin = useRequireLogin()
  const key = `andaaz:tried:${user?.username || ''}:${post.id}`
  const [tried, setTried] = useState(false)
  useEffect(() => setTried(Boolean(user) && localStorage.getItem(key) === '1'), [key, user])
  const [count, setCount] = useState(Number(post.tried_count || 0))
  const [pop, setPop] = useState(false)
  const click = async (e) => {
    e.preventDefault()
    e.stopPropagation()
    if (!requireLogin()) return
    if (tried) return
    setTried(true)
    setCount((c) => c + 1)
    setPop(true)
    localStorage.setItem(key, '1')
    try {
      const r = await api.react(post.id)
      setCount(Number(r.tried_count))
      if (r.already) setPop(false)
      onChange?.(Number(r.tried_count))
    } catch {
      setTried(false)
      setCount((c) => c - 1)
      localStorage.removeItem(key)
    }
  }
  return (
    <button
      onClick={click}
      className={`inline-flex items-center gap-1.5 rounded-full font-semibold transition cursor-pointer ${size === 'lg' ? 'px-5 py-3' : 'px-3 py-1.5 text-sm'} ${
        tried ? 'bg-saffron-500 text-white' : 'bg-white/80 border border-cream-300 text-ink-700 hover:border-saffron-500'
      }`}
      aria-pressed={tried}
    >
      <Heart className={`size-4 ${pop ? 'animate-[pulse-ring_0.6s_ease-out]' : ''}`} fill={tried ? 'currentColor' : 'none'} />
      {tried ? 'You tried this' : 'I tried this'} · {count}
    </button>
  )
}

export function AuthorName({ p, className = '' }) {
  const navigate = useNavigate()
  if (!p.author) return <span className={className}>{p.name}</span>
  return (
    <span
      role="link"
      tabIndex={0}
      onClick={(e) => {
        e.preventDefault()
        e.stopPropagation()
        navigate(`/u/${p.author}`)
      }}
      onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), e.stopPropagation(), navigate(`/u/${p.author}`))}
      className={`hover:text-saffron-700 hover:underline cursor-pointer ${className}`}
    >
      {p.name}
    </span>
  )
}

export function PostCard({ p, i = 0 }) {
  return (
            <Link
              to={`/community/${p.id}`}
              className="group card p-5 sm:p-6 hover:shadow-lift hover:-translate-y-0.5 transition-all animate-fade-up flex flex-col"
              style={{ animationDelay: `${Math.min(i, 8) * 50}ms` }}
            >
              <div className="flex items-center gap-3">
                {p.author_avatar_url ? (
                  <img src={p.author_avatar_url} alt="" className="size-11 rounded-full object-cover shrink-0" />
                ) : (
                  <span className="grid place-items-center size-11 rounded-full bg-saffron-200/70 font-display text-lg text-saffron-700 shrink-0">{p.name?.[0]?.toUpperCase()}</span>
                )}
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-ink-900 truncate">
                    <AuthorName p={p} />
                  </p>
                  <p className="text-xs text-ink-500 flex items-center gap-1 truncate">
                    <MapPin className="size-3" /> {[p.city, p.state].filter(Boolean).join(', ')} · {ago(p.created_at)}
                  </p>
                </div>
              </div>
              <h2 className="mt-4 font-serif text-2xl font-semibold leading-snug group-hover:text-saffron-700 transition-colors">
                {p.title} {p.title_hindi && <span className="hindi text-lg font-normal text-saffron-700">· {p.title_hindi}</span>}
              </h2>
              {p.cook && (
                <p className="mt-1 text-sm text-ink-500 flex items-center gap-1">
                  <ChefHat className="size-4 text-saffron-600" /> {p.cook}'s recipe
                </p>
              )}
              {(p.note || p.story) && <p className="mt-3 font-hand text-lg text-ink-700 leading-snug line-clamp-3">“{p.note || p.story}”</p>}
              <div className="mt-auto pt-4 flex items-center gap-3">
                <TriedButton post={p} />
                <span className="flex items-center gap-1.5 text-sm text-ink-500">
                  <MessageCircle className="size-4" /> {p.comment_count || 0}
                </span>
              </div>
            </Link>
  )
}

export default function Community() {
  const [state, setState] = useState('')
  const [following, setFollowing] = useState(false)
  const { user } = useAuth()
  const [items, setItems] = useState(null)
  const [error, setError] = useState('')
  const [open, setOpen] = useState(false)
  const requireLogin = useRequireLogin()

  const load = () => {
    setItems(null)
    setError('')
    api
      .feed(state, following && Boolean(user))
      .then((r) => setItems(r.items))
      .catch((e) => setError(e.message))
  }
  useEffect(load, [state, following, user])

  return (
    <Page title="Community Kitchen" className="max-w-6xl w-full mx-auto px-4 sm:px-6 py-8">
      <div className="card relative overflow-hidden p-6 sm:p-10 bg-saffron-700 text-cream-50 border-none">
        <Rangoli className="absolute -right-16 -top-16 size-80 text-cream-50/15 animate-spin-slow" petals={16} />
        <p className="relative font-hand text-xl text-saffron-200">Ek rasoi, poora Bharat</p>
        <h1 className="relative mt-1 font-display text-4xl sm:text-5xl">Community Kitchen</h1>
        <p className="relative mt-2 max-w-xl text-cream-100">Family recipes shared by home cooks from every corner of India. Try one and tell them how it went.</p>
        <button className="relative btn mt-6 px-6 py-3.5 bg-cream-50 text-saffron-700 hover:bg-white" onClick={() => requireLogin() && setOpen(true)}>
          <Plus className="size-5" /> Share a family recipe
        </button>
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <div className="flex rounded-full bg-white/80 border border-cream-300 p-1" role="tablist" aria-label="Feed">
          {[
            [false, 'Everyone'],
            [true, 'Following'],
          ].map(([val, label]) => (
            <button
              key={label}
              role="tab"
              aria-selected={following === val}
              onClick={() => (val && !requireLogin() ? null : setFollowing(val))}
              className={`rounded-full px-4 py-1.5 text-sm font-semibold transition cursor-pointer ${
                following === val ? 'bg-saffron-500 text-white' : 'text-ink-700 hover:text-saffron-700'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <MapPin className="size-5 text-saffron-600 shrink-0" />
        <select className="input max-w-xs py-2.5" value={state} onChange={(e) => setState(e.target.value)} aria-label="Filter by state">
          <option value="">All of India</option>
          {STATE_NAMES.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        {state && (
          <button className="text-sm font-semibold text-saffron-700 cursor-pointer" onClick={() => setState('')}>
            Clear
          </button>
        )}
      </div>

      <div className="mt-6">
        {items === null && !error && (
          <div className="grid gap-4 md:grid-cols-2">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="card h-44 animate-pulse" />
            ))}
          </div>
        )}
        {error && (
          <div className="card p-6 flex items-center gap-3">
            <AlertCircle className="size-6 text-saffron-600" /> <span className="flex-1">{error}</span>
            <button className="btn-ghost" onClick={load}>
              <RefreshCw className="size-4" /> Retry
            </button>
          </div>
        )}
        {items?.length === 0 && (
          <div className="card p-10 text-center">
            <Users className="size-10 mx-auto text-saffron-500" />
            <p className="mt-3 font-serif text-xl">
              {following ? 'Nothing from cooks you follow yet.' : state ? `No recipes from ${state} yet.` : 'No posts yet.'}
            </p>
            <p className="text-ink-500">{following ? 'Follow home cooks from their profile to see their recipes here.' : 'Be the first to share one!'}</p>
          </div>
        )}
        <div className="grid gap-4 md:grid-cols-2">
          {items?.map((p, i) => (
            <PostCard key={p.id} p={p} i={i} />
          ))}
        </div>
      </div>
      <ShareDialog open={open} onClose={() => setOpen(false)} onShared={(post) => setItems((prev) => [post, ...(prev || [])])} />
    </Page>
  )
}
