import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { Search, MapPin, UtensilsCrossed, Building2, Snowflake } from 'lucide-react'
import { search } from '../lib/dishes'

/** Search dishes, states and cities -> navigates to Dish or Explore pages. */
export default function SearchBox({ className = '', autoFocus = false, placeholder = 'Search a dish, state or city… try “litti”, “Pune”, “Kerala”' }) {
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const navigate = useNavigate()
  const box = useRef(null)
  const res = useMemo(() => search(q), [q])

  const items = useMemo(
    () => [
      ...res.dishes.map((d) => ({ key: `d-${d.slug}-${d.state}`, icon: d.winter ? Snowflake : UtensilsCrossed, label: d.name, sub: d.state, to: `/dish/${d.slug}` })),
      ...res.states.map((s) => ({ key: `s-${s.slug}`, icon: MapPin, label: s.name, sub: `${s.dishes.length} dishes`, to: `/explore/${s.slug}` })),
      ...res.cities.map((c) => ({ key: `c-${c.city}-${c.state.slug}`, icon: Building2, label: c.city, sub: c.state.name, to: `/explore/${c.state.slug}` })),
    ],
    [res],
  )

  useEffect(() => setActive(0), [q])
  useEffect(() => {
    const close = (e) => !box.current?.contains(e.target) && setOpen(false)
    document.addEventListener('pointerdown', close)
    return () => document.removeEventListener('pointerdown', close)
  }, [])

  const go = (it) => {
    if (!it) return
    setOpen(false)
    setQ('')
    navigate(it.to)
  }

  return (
    <div ref={box} className={`relative ${className}`}>
      <label className="relative block">
        <Search className="size-5 absolute left-4 top-1/2 -translate-y-1/2 text-saffron-600" />
        <input
          className="input pl-12 py-3.5 shadow-soft"
          placeholder={placeholder}
          value={q}
          autoFocus={autoFocus}
          onChange={(e) => {
            setQ(e.target.value)
            setOpen(true)
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') (e.preventDefault(), setActive((a) => Math.min(items.length - 1, a + 1)))
            if (e.key === 'ArrowUp') (e.preventDefault(), setActive((a) => Math.max(0, a - 1)))
            if (e.key === 'Enter') go(items[active])
            if (e.key === 'Escape') setOpen(false)
          }}
          role="combobox"
          aria-expanded={open && items.length > 0}
          aria-controls="search-results"
          aria-label="Search dishes, states and cities"
        />
      </label>
      {open && q.trim().length >= 2 && (
        <ul
          id="search-results"
          role="listbox"
          className="absolute z-30 mt-2 w-full overflow-hidden rounded-2xl border border-cream-300 bg-cream-50 shadow-lift animate-fade-up"
        >
          {items.length === 0 && <li className="px-4 py-4 text-sm text-ink-500">No match yet. Try a state like “Bihar” or a dish like “halwa”.</li>}
          {items.map((it, i) => {
            const Icon = it.icon
            return (
              <li key={it.key} role="option" aria-selected={i === active}>
                <button
                  type="button"
                  onMouseEnter={() => setActive(i)}
                  onClick={() => go(it)}
                  className={`w-full flex items-center gap-3 px-4 py-2.5 text-left cursor-pointer ${i === active ? 'bg-saffron-200/50' : ''}`}
                >
                  <span className="grid place-items-center size-8 rounded-full bg-cream-200 text-saffron-700 shrink-0">
                    <Icon className="size-4" />
                  </span>
                  <span className="min-w-0">
                    <span className="block font-semibold text-ink-900 truncate">{it.label}</span>
                    <span className="block text-xs text-ink-500">{it.sub}</span>
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
