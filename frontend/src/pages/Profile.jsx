import { useParams } from 'react-router'
import Page from '../components/Page'
import { Rangoli } from '../components/Patterns'
import { Avatar } from '../components/UserMenu'
import { useAuth } from '../components/AuthProvider'

export default function Profile() {
  const { username } = useParams()
  const { user } = useAuth()
  const mine = user?.username === username
  return (
    <Page title={`@${username}`} className="max-w-3xl w-full mx-auto px-4 sm:px-6 py-8">
      <div className="card relative overflow-hidden p-6 sm:p-8">
        <Rangoli className="absolute -right-16 -top-16 size-72 text-saffron-500/10" petals={16} />
        <div className="relative flex items-center gap-4">
          <Avatar name={username} size="size-20" className="text-4xl" />
          <div>
            <h1 className="font-display text-3xl">@{username}</h1>
            {mine && user.email && <p className="text-ink-500">{user.email}</p>}
          </div>
        </div>
      </div>
    </Page>
  )
}
