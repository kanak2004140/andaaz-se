import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { Loader2, AlertCircle, ArrowLeft, Users, MapPin } from 'lucide-react'
import Page from '../components/Page'
import { Avatar } from '../components/UserMenu'
import { FollowButton } from '../components/Social'
import { useAuth } from '../components/AuthProvider'
import { api } from '../api'

/** /u/:username/followers and /u/:username/following */
export default function FollowList({ kind }) {
  const { username } = useParams()
  const { user } = useAuth()
  const [items, setItems] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    setItems(null)
    setError('')
    api
      .follows(username, kind)
      .then((r) => setItems(r.users))
      .catch((e) => setError(e.message))
  }, [username, kind, user?.username])

  const title = kind === 'followers' ? 'Followers' : 'Following'
  return (
    <Page title={`${title} · @${username}`} className="max-w-2xl w-full mx-auto px-4 sm:px-6 py-8">
      <Link to={`/u/${username}`} className="inline-flex items-center gap-1.5 text-sm font-semibold text-saffron-700 hover:gap-2.5 transition-all">
        <ArrowLeft className="size-4" /> @{username}
      </Link>
      <div className="mt-4 flex gap-2">
        {['followers', 'following'].map((k) => (
          <Link
            key={k}
            to={`/u/${username}/${k}`}
            className={`chip px-4 py-2 font-semibold ${k === kind ? 'bg-saffron-500 text-white' : 'bg-white/80 border border-cream-300 text-ink-700 hover:border-saffron-500'}`}
          >
            {k === 'followers' ? 'Followers' : 'Following'}
          </Link>
        ))}
      </div>
      <div className="card mt-4 p-2 sm:p-3">
        {error && (
          <p className="p-4 flex items-center gap-2 text-chili-700">
            <AlertCircle className="size-5" /> {error}
          </p>
        )}
        {!items && !error && (
          <div className="grid place-items-center py-16">
            <Loader2 className="size-7 animate-spin text-saffron-500" />
          </div>
        )}
        {items?.length === 0 && (
          <div className="py-12 text-center">
            <Users className="size-10 mx-auto text-saffron-500" />
            <p className="mt-3 text-ink-500">{kind === 'followers' ? 'No followers yet.' : 'Not following anyone yet.'}</p>
          </div>
        )}
        <ul className="divide-y divide-cream-300/70">
          {items?.map((u) => (
            <li key={u.username} className="flex items-center gap-3 p-3">
              <Link to={`/u/${u.username}`} className="flex items-center gap-3 min-w-0 flex-1 group">
                <Avatar name={u.display_name} url={u.avatar_url} size="size-11" className="text-lg" />
                <span className="min-w-0">
                  <span className="block font-semibold truncate group-hover:text-saffron-700">{u.display_name}</span>
                  <span className="block text-xs text-ink-500 truncate">
                    @{u.username}
                    {(u.city || u.state) && (
                      <>
                        {' '}
                        · <MapPin className="inline size-3" /> {[u.city, u.state].filter(Boolean).join(', ')}
                      </>
                    )}
                  </span>
                </span>
              </Link>
              {user && user.username !== u.username && <FollowButton username={u.username} initial={u.is_following} size="sm" />}
            </li>
          ))}
        </ul>
      </div>
    </Page>
  )
}
