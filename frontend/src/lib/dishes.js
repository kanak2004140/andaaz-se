import data from '../data/regional_dishes.json'

export const slugify = (s = '') =>
  s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80)

export const STATES = data.states
  .map((s) => ({ ...s, slug: slugify(s.name), dishes: s.dishes.map((d) => ({ ...d, slug: slugify(d.name) })) }))
  .sort((a, b) => a.name.localeCompare(b.name))

export const STATE_NAMES = STATES.map((s) => s.name)
export const stateByName = (name) => STATES.find((s) => s.name === name)
export const stateBySlug = (slug) => STATES.find((s) => s.slug === slug)

export const ALL_DISHES = STATES.flatMap((s) => s.dishes.map((d) => ({ ...d, state: s.name, stateSlug: s.slug })))
export const dishBySlug = (slug) => ALL_DISHES.find((d) => d.slug === slug)
export const WINTER_DISHES = ALL_DISHES.filter((d) => d.winter)

const norm = (s) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9 ]/g, '')

/** Search dishes, states and cities. Returns grouped results. */
export function search(query, limit = 8) {
  const q = norm(query.trim())
  if (q.length < 2) return { dishes: [], states: [], cities: [] }
  const score = (text) => {
    const t = norm(text)
    if (t.startsWith(q)) return 3
    if (t.split(' ').some((w) => w.startsWith(q))) return 2
    return t.includes(q) ? 1 : 0
  }
  const dishes = ALL_DISHES.map((d) => ({ d, s: score(d.name) }))
    .filter((x) => x.s)
    .sort((a, b) => b.s - a.s)
    .slice(0, limit)
    .map((x) => x.d)
  const states = STATES.filter((s) => score(s.name)).slice(0, 5)
  const cities = STATES.flatMap((s) => s.cities.filter((c) => score(c)).map((c) => ({ city: c, state: s })))
    .filter((x) => !states.includes(x.state) || x.city !== x.state.name)
    .slice(0, 5)
  return { dishes, states, cities }
}
