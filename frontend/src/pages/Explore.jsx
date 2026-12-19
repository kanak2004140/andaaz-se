import { useEffect, useRef } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { AnimatePresence, motion } from 'framer-motion'
import { MapPin, Snowflake, ArrowRight, X, Building2, Landmark } from 'lucide-react'
import Page from '../components/Page'
import IndiaMap from '../components/IndiaMap'
import SearchBox from '../components/SearchBox'
import { STATES, stateBySlug, stateByName } from '../lib/dishes'
import { Rangoli } from '../components/Patterns'

export default function Explore() {
  const { stateSlug } = useParams()
  const navigate = useNavigate()
  const state = stateSlug ? stateBySlug(stateSlug) : null
  const panel = useRef(null)

  useEffect(() => {
    if (state && window.innerWidth < 1024) panel.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [state])

  const select = (name) => {
    const s = stateByName(name)
    if (s) navigate(`/explore/${s.slug}`, { replace: !!state })
  }

  return (
    <Page title={state ? `${state.name} dishes` : 'Explore India'} className="max-w-6xl w-full mx-auto px-4 sm:px-6 py-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Ek desh, hazaar swaad</p>
          <h1 className="mt-2 font-display text-4xl sm:text-5xl">Explore India</h1>
          <p className="mt-2 text-ink-500">Tap a state to see its famous dishes. Darker states have more winter specials.</p>
        </div>
        <SearchBox className="md:w-[26rem]" />
      </div>

      <div className="mt-8 grid lg:grid-cols-[1.1fr_1fr] gap-6 items-start">
        <div className="card p-3 sm:p-6 relative overflow-hidden">
          <Rangoli className="absolute -left-20 -bottom-20 size-72 text-saffron-500/10" petals={14} />
          <IndiaMap selected={state?.name} onSelect={select} className="relative max-w-xl mx-auto" />
          <div className="relative mt-2 flex items-center gap-4 text-xs text-ink-500 justify-center">
            <span className="flex items-center gap-1.5">
              <span className="size-3 rounded-sm bg-[#FBD9B5] border border-[#D9A877]" /> 2+ winter specials
            </span>
            <span className="flex items-center gap-1.5">
              <span className="size-3 rounded-full bg-saffron-500" /> Union territory
            </span>
          </div>
        </div>

        <div ref={panel} className="lg:sticky lg:top-24 scroll-mt-[calc(5rem+env(safe-area-inset-top))]">
          <AnimatePresence mode="wait">
            {state ? (
              <motion.div
                key={state.slug}
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -10 }}
                transition={{ duration: 0.25 }}
                className="card overflow-hidden"
              >
                <div className="relative bg-saffron-500 text-cream-50 px-6 py-6 overflow-hidden">
                  <Rangoli className="absolute -right-12 -top-12 size-48 text-cream-50/20" petals={12} />
                  <button
                    onClick={() => navigate('/explore')}
                    className="absolute right-4 top-4 grid place-items-center size-9 rounded-full bg-white/15 hover:bg-white/25 cursor-pointer"
                    aria-label="Close"
                  >
                    <X className="size-5" />
                  </button>
                  <p className="text-xs font-semibold uppercase tracking-[0.2em] text-cream-200">{state.type === 'ut' ? 'Union territory' : 'State'}</p>
                  <h2 className="mt-1 font-display text-3xl sm:text-4xl pr-10">{state.name}</h2>
                  <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-cream-100">
                    <span className="flex items-center gap-1">
                      <Landmark className="size-4" /> {state.capital}
                    </span>
                    <span className="flex items-center gap-1">
                      <Building2 className="size-4" /> {state.cities.slice(0, 4).join(' · ')}
                    </span>
                  </p>
                </div>
                <ul className="p-3 sm:p-4 space-y-2">
                  {state.dishes.map((d, i) => (
                    <motion.li key={d.slug} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}>
                      <Link
                        to={`/dish/${d.slug}`}
                        className="group flex items-start gap-3 rounded-2xl p-3 hover:bg-cream-200/60 transition"
                      >
                        <span className="grid place-items-center size-10 shrink-0 rounded-xl bg-cream-200 text-saffron-700 font-display text-lg group-hover:bg-saffron-500 group-hover:text-white transition">
                          {d.name[0]}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex flex-wrap items-center gap-2">
                            <span className="font-serif text-lg font-semibold text-ink-900 group-hover:text-saffron-700">{d.name}</span>
                            {d.winter && (
                              <span className="chip py-0.5 text-[11px] bg-indigo-ink/10 text-indigo-ink">
                                <Snowflake className="size-3" /> Winter special
                              </span>
                            )}
                          </span>
                          <span className="block text-sm text-ink-500 leading-snug mt-0.5">{d.desc}</span>
                        </span>
                        <ArrowRight className="size-4 mt-2 text-ink-300 group-hover:text-saffron-600 group-hover:translate-x-1 transition" />
                      </Link>
                    </motion.li>
                  ))}
                </ul>
              </motion.div>
            ) : (
              <motion.div key="empty" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="card p-6">
                <MapPin className="size-8 text-saffron-500" />
                <h2 className="mt-3 font-serif text-2xl font-semibold">Pick a state on the map</h2>
                <p className="mt-1 text-ink-500">Or jump straight to one:</p>
                <div className="mt-4 flex flex-wrap gap-2 max-h-72 overflow-y-auto">
                  {STATES.map((s) => (
                    <Link
                      key={s.slug}
                      to={`/explore/${s.slug}`}
                      className="chip bg-white/80 border border-cream-300 text-ink-700 hover:border-saffron-500 hover:text-saffron-700 transition"
                    >
                      {s.name}
                    </Link>
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </Page>
  )
}
