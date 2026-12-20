import { NavLink, Link } from 'react-router'
import { BookHeart, Compass, Mic, Users, Home } from 'lucide-react'
import { Rangoli } from './Patterns'
import UserMenu from './UserMenu'

const NAV = [
  { to: '/explore', label: 'Explore India', short: 'Explore', icon: Compass },
  { to: '/record', label: 'Record', short: 'Record', icon: Mic },
  { to: '/cookbook', label: 'My Cookbook', short: 'Cookbook', icon: BookHeart },
  { to: '/community', label: 'Community Kitchen', short: 'Community', icon: Users },
]

export function Logo({ light = false }) {
  return (
    <Link to="/" className="group flex items-center gap-2.5" aria-label="Andaaz Se home">
      <span className="relative grid place-items-center size-10 rounded-full bg-saffron-500 text-cream-50 shadow-soft transition-transform group-hover:rotate-12">
        <Rangoli className="absolute inset-0 size-10 opacity-40" petals={8} />
        <span className="relative font-display text-lg leading-none pt-0.5">अ</span>
      </span>
      <span className="leading-none">
        <span className={`block font-display text-2xl ${light ? 'text-cream-50' : 'text-ink-900'}`}>Andaaz Se</span>
        <span className={`block text-[11px] tracking-[0.18em] uppercase font-semibold ${light ? 'text-cream-200' : 'text-saffron-700'}`}>
          Bharat ka Family Cookbook
        </span>
      </span>
    </Link>
  )
}

export default function Layout({ children }) {
  return (
    <div className="min-h-dvh flex flex-col pb-20 md:pb-0">
      <header className="no-print sticky top-0 z-40 border-b border-cream-300/70 bg-cream-100/85 backdrop-blur-md pt-[env(safe-area-inset-top)]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <Logo />
          <nav className="hidden md:flex items-center gap-1 ml-auto">
            {NAV.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) =>
                  `relative flex items-center gap-2 rounded-full px-3.5 py-2 text-sm font-semibold transition ${
                    isActive ? 'text-saffron-700 bg-saffron-200/50' : 'text-ink-700 hover:text-saffron-700 hover:bg-cream-200/70'
                  }`
                }
              >
                <Icon className="size-4" /> {label}
              </NavLink>
            ))}
          </nav>
          <div className="flex items-center gap-2">
            <Link to="/record" className="md:hidden btn-primary px-4 py-2 text-sm">
              <Mic className="size-4" /> Record
            </Link>
            <UserMenu />
          </div>
        </div>
      </header>

      {children}

      <footer className="no-print relative overflow-hidden border-t border-cream-300/70 bg-cream-200/50 mt-10">
        <Rangoli className="absolute -right-16 -bottom-24 size-72 text-saffron-500/10" petals={16} />
        <div className="relative max-w-6xl mx-auto px-5 sm:px-6 py-8 grid gap-4 sm:grid-cols-[1fr_auto] items-center">
          <div>
            <Logo />
            <p className="mt-3 font-hand text-lg text-ink-500">Har ghar ki rasoi, ek kahaani. Every family kitchen has a story.</p>
          </div>
          <p className="text-sm text-ink-500 sm:text-right">
            <span className="font-semibold text-ink-700">Built on AWS</span>
            <br />
            Amplify · Lambda · S3 · Cognito · Transcribe · Bedrock · Polly · Translate · DynamoDB
            <br />
            <span className="text-xs text-ink-300">Transcribe, Translate &amp; Polly on AWS · Gemini writes recipes until Bedrock access opens</span>
          </p>
        </div>
      </footer>

      {/* Mobile bottom nav */}
      <nav className="no-print md:hidden fixed bottom-0 inset-x-0 z-40 border-t border-cream-300 bg-cream-50/95 backdrop-blur-md pb-[env(safe-area-inset-bottom)]">
        <div className="grid grid-cols-5">
          {[{ to: '/', short: 'Home', icon: Home }, ...NAV].map(({ to, short, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                `flex flex-col items-center gap-0.5 py-2.5 text-[11px] font-semibold transition ${isActive ? 'text-saffron-600' : 'text-ink-500'}`
              }
            >
              {({ isActive }) => (
                <>
                  <span className={`grid place-items-center h-7 w-12 rounded-full transition ${isActive ? 'bg-saffron-200/70' : ''}`}>
                    <Icon className="size-5" />
                  </span>
                  {short}
                </>
              )}
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  )
}
