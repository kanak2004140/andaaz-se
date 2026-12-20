import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { AnimatePresence, motion } from 'framer-motion'
import { LogIn, LogOut, UserRound, Inbox, Settings, Pencil } from 'lucide-react'
import { useAuth } from './AuthProvider'

export function Avatar({ name = '', url, size = 'size-9', className = '' }) {
  if (url) return <img src={url} alt="" className={`${size} rounded-full object-cover shrink-0 ${className}`} />
  return (
    <span className={`grid place-items-center ${size} rounded-full bg-saffron-500 text-cream-50 font-display leading-none pt-0.5 shrink-0 ${className}`}>
      {(name || '?')[0].toUpperCase()}
    </span>
  )
}

export default function UserMenu() {
  const { user, ready, signOut, enabled, profile } = useAuth()
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  const navigate = useNavigate()
  const location = useLocation()

  useEffect(() => setOpen(false), [location.pathname])
  useEffect(() => {
    if (!open) return
    const close = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false)
    const esc = (e) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('pointerdown', close)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('pointerdown', close)
      document.removeEventListener('keydown', esc)
    }
  }, [open])

  if (!enabled || !ready) return null
  if (!user) {
    const onAuthPage = ['/login', '/signup', '/verify', '/forgot'].includes(location.pathname)
    return (
      <Link
        to={onAuthPage ? '/login' : `/login?next=${encodeURIComponent(location.pathname + location.search)}`}
        className="btn-ghost px-3.5 py-2 text-sm shrink-0"
      >
        <LogIn className="size-4" /> Log in
      </Link>
    )
  }

  const item = 'flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold text-ink-700 hover:bg-cream-200/80 hover:text-saffron-700 cursor-pointer'
  return (
    <div ref={ref} className="relative shrink-0">
      <button
        onClick={() => setOpen((o) => !o)}
        className="rounded-full ring-2 ring-transparent hover:ring-saffron-300 focus-visible:ring-saffron-400 transition cursor-pointer"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Account menu for ${user.username}`}
      >
        <Avatar name={profile?.display_name || user.username} url={profile?.avatar_url} />
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            role="menu"
            initial={{ opacity: 0, y: -6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.97 }}
            transition={{ duration: 0.14 }}
            className="absolute right-0 mt-2 w-56 origin-top-right card p-2 shadow-lift"
          >
            <div className="px-3 py-2 border-b border-cream-300/70 mb-1">
              <p className="font-semibold text-ink-900 truncate">{profile?.display_name || user.username}</p>
              <p className="text-xs text-ink-500 truncate">@{user.username}</p>
            </div>
            <Link role="menuitem" to={`/u/${user.username}`} className={item}>
              <UserRound className="size-4" /> Profile
            </Link>
            <Link role="menuitem" to="/settings/profile" className={item}>
              <Pencil className="size-4" /> Edit profile
            </Link>
            <MenuExtras itemClass={item} />
            <button
              role="menuitem"
              className={item}
              onClick={() => {
                signOut()
                setOpen(false)
                navigate('/')
              }}
            >
              <LogOut className="size-4" /> Logout
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

// Extra menu entries are switched on as later features ship.
export const MENU_EXTRAS = { inbox: false, settings: false }
function MenuExtras({ itemClass }) {
  return (
    <>
      {MENU_EXTRAS.inbox && (
        <Link role="menuitem" to="/inbox" className={itemClass}>
          <Inbox className="size-4" /> Inbox
        </Link>
      )}
      {MENU_EXTRAS.settings && (
        <Link role="menuitem" to="/settings" className={itemClass}>
          <Settings className="size-4" /> Settings
        </Link>
      )}
    </>
  )
}
