import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { UserPlus, UserCheck, Loader2 } from 'lucide-react'
import { api } from '../api'
import { useAuth, useRequireLogin } from './AuthProvider'

export function FollowCounts({ profile }) {
  return (
    <p className="mt-3 flex gap-5 text-sm">
      <Link to={`/u/${profile.username}/followers`} className="hover:text-saffron-700">
        <b className="text-ink-900">{profile.follower_count}</b> <span className="text-ink-500">followers</span>
      </Link>
      <Link to={`/u/${profile.username}/following`} className="hover:text-saffron-700">
        <b className="text-ink-900">{profile.following_count}</b> <span className="text-ink-500">following</span>
      </Link>
    </p>
  )
}

export function FollowButton({ username, initial = false, size = 'md', onChange }) {
  const { user } = useAuth()
  const requireLogin = useRequireLogin()
  const [following, setFollowing] = useState(initial)
  const [busy, setBusy] = useState(false)
  const [hover, setHover] = useState(false)
  useEffect(() => setFollowing(initial), [initial])

  if (user?.username === username) return null
  const click = async () => {
    if (!requireLogin()) return
    setBusy(true)
    try {
      const r = following ? await api.unfollow(username) : await api.follow(username)
      setFollowing(r.following)
      onChange?.(r.following)
    } catch (e) {
      alert(e.message)
    } finally {
      setBusy(false)
    }
  }
  const sm = size === 'sm'
  return (
    <button
      onClick={click}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      disabled={busy}
      className={
        following
          ? `btn-ghost ${sm ? 'px-3 py-1.5 text-sm' : ''} ${hover ? 'border-chili-400 text-chili-600' : ''}`
          : `btn-primary ${sm ? 'px-3.5 py-1.5 text-sm' : 'py-2.5'}`
      }
      aria-pressed={following}
    >
      {busy ? <Loader2 className="size-4 animate-spin" /> : following ? <UserCheck className="size-4" /> : <UserPlus className="size-4" />}
      {following ? (hover ? 'Unfollow' : 'Following') : 'Follow'}
    </button>
  )
}

export function ProfileActions({ data, onChange }) {
  const v = data.viewer || {}
  return (
    <>
      {v.follows_you && <span className="chip self-center bg-cream-200 text-ink-700 text-xs">Follows you</span>}
      <FollowButton username={data.profile.username} initial={Boolean(v.is_following)} onChange={onChange} />
    </>
  )
}
