// Follow / block controls on a profile. Phase 2: counts only.

export function FollowCounts({ profile }) {
  return (
    <p className="mt-3 flex gap-5 text-sm">
      <span>
        <b className="text-ink-900">{profile.follower_count}</b> <span className="text-ink-500">followers</span>
      </span>
      <span>
        <b className="text-ink-900">{profile.following_count}</b> <span className="text-ink-500">following</span>
      </span>
    </p>
  )
}

export function ProfileActions() {
  return null
}
