import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { Loader2, AlertCircle, MapPin, Pencil, Heart, MessageCircle, BookHeart, Users, CalendarDays } from 'lucide-react'
import Page from '../components/Page'
import { Rangoli } from '../components/Patterns'
import { Avatar } from '../components/UserMenu'
import { PostCard } from './Community'
import { api } from '../api'
import { useAuth } from '../components/AuthProvider'
import { ProfileActions, FollowCounts } from '../components/Social'

function Stat({ icon: Icon, value, label }) {
  return (
    <div className="rounded-2xl bg-white/70 border border-cream-300/80 px-4 py-3 text-center">
      <p className="flex items-center justify-center gap-1.5 font-display text-2xl text-ink-900">
        <Icon className="size-5 text-saffron-600" /> {value}
      </p>
      <p className="text-xs font-semibold uppercase tracking-wide text-ink-500">{label}</p>
    </div>
  )
}

export default function Profile() {
  const { username } = useParams()
  const { user } = useAuth()
  const [data, setData] = useState(null)
  const [error, setError] = useState('')

  const load = useCallback(() => {
    setError('')
    return api
      .profile(username)
      .then(setData)
      .catch((e) => setError(e.message))
  }, [username])
  useEffect(() => {
    setData(null)
    load()
  }, [load, user?.username])

  if (error)
    return (
      <Page title="Profile" className="max-w-xl mx-auto px-5 py-24 text-center">
        <AlertCircle className="size-10 mx-auto text-saffron-600" />
        <p className="mt-3">{error}</p>
        <Link to="/community" className="btn-ghost mt-6">
          Back to Community Kitchen
        </Link>
      </Page>
    )
  if (!data)
    return (
      <Page className="grid place-items-center py-32">
        <Loader2 className="size-8 animate-spin text-saffron-500" />
      </Page>
    )

  const { profile: p, posts, totals } = data
  const place = [p.city, p.state].filter(Boolean).join(', ')
  return (
    <Page title={`${p.display_name} (@${p.username})`} className="max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 space-y-6">
      <section className="card relative overflow-hidden">
        <div className="relative h-28 sm:h-36 bg-saffron-700 overflow-hidden">
          <Rangoli className="absolute -right-10 -top-20 size-80 text-cream-50/15 animate-spin-slow" petals={16} />
          <Rangoli className="absolute -left-16 -bottom-24 size-64 text-cream-50/10" petals={12} />
        </div>
        <div className="relative px-5 sm:px-8 pb-6">
          <div className="-mt-12 sm:-mt-14 flex flex-wrap items-end justify-between gap-4">
            <Avatar name={p.display_name} url={p.avatar_url} size="size-24 sm:size-28" className="text-5xl ring-4 ring-cream-50 shadow-soft" />
            <div className="flex flex-wrap gap-2">
              {data.is_me ? (
                <Link to="/settings/profile" className="btn-ghost">
                  <Pencil className="size-4" /> Edit profile
                </Link>
              ) : (
                <ProfileActions data={data} onChange={load} />
              )}
            </div>
          </div>
          <h1 className="mt-3 font-display text-3xl sm:text-4xl leading-tight">{p.display_name}</h1>
          <p className="text-ink-500 font-semibold">@{p.username}</p>
          {p.bio && <p className="mt-3 max-w-2xl font-hand text-xl text-ink-700 leading-snug whitespace-pre-line">{p.bio}</p>}
          <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-ink-500">
            {place && (
              <span className="flex items-center gap-1">
                <MapPin className="size-4 text-saffron-600" /> {place}
              </span>
            )}
            {p.created_at && (
              <span className="flex items-center gap-1">
                <CalendarDays className="size-4 text-saffron-600" /> Joined{' '}
                {new Date(Number(p.created_at)).toLocaleDateString(undefined, { month: 'short', year: 'numeric' })}
              </span>
            )}
          </div>
          <FollowCounts profile={p} />
          <div className="mt-5 grid grid-cols-3 gap-3 max-w-lg">
            <Stat icon={BookHeart} value={totals.posts} label="Recipes shared" />
            <Stat icon={Heart} value={totals.likes} label="Tried it" />
            <Stat icon={MessageCircle} value={totals.comments} label="Comments" />
          </div>
        </div>
      </section>

      <section>
        <h2 className="flex items-center gap-2 font-serif text-2xl font-semibold">
          <BookHeart className="size-6 text-saffron-600" /> Shared recipes
        </h2>
        {posts.length === 0 ? (
          <div className="card mt-4 p-10 text-center">
            <Users className="size-10 mx-auto text-saffron-500" />
            <p className="mt-3 font-serif text-xl">{data.is_me ? "You haven't shared a recipe yet." : `${p.display_name} hasn't shared a recipe yet.`}</p>
            {data.is_me && (
              <Link to="/community" className="btn-primary mt-5">
                Share a family recipe
              </Link>
            )}
          </div>
        ) : (
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {posts.map((post, i) => (
              <PostCard key={post.id} p={post} i={i} />
            ))}
          </div>
        )}
      </section>
    </Page>
  )
}
