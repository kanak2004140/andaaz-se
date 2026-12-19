import { useState } from 'react'
import { Check, Lightbulb, Minus, Plus, Users, Languages, Loader2, Copy, ShoppingBasket, ChevronDown, ExternalLink } from 'lucide-react'
import { scaleQuantity } from '../lib/scale'
import { SHOPS, shopLink, searchTerm } from '../lib/shops'

export function WhatsAppIcon(props) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...props}>
      <path d="M17.47 14.38c-.3-.15-1.75-.86-2.02-.96-.27-.1-.47-.15-.67.15-.2.3-.77.96-.94 1.16-.17.2-.35.22-.64.07-.3-.15-1.25-.46-2.38-1.47-.88-.79-1.47-1.76-1.65-2.06-.17-.3-.02-.46.13-.6.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.61-.92-2.2-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48 0 1.46 1.07 2.88 1.21 3.08.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.7.63.71.22 1.36.19 1.87.12.57-.09 1.75-.72 2-1.41.25-.7.25-1.29.17-1.41-.07-.13-.27-.2-.57-.35M12.05 21.5h-.01a9.4 9.4 0 0 1-4.8-1.32l-.34-.2-3.57.94.95-3.48-.22-.36a9.4 9.4 0 0 1-1.45-5.03c0-5.2 4.24-9.44 9.45-9.44 2.52 0 4.9.99 6.68 2.77a9.38 9.38 0 0 1 2.76 6.68c0 5.21-4.24 9.44-9.45 9.44m8.04-17.48A11.3 11.3 0 0 0 12.05.7C5.8.7.7 5.79.7 12.06c0 2 .52 3.95 1.52 5.67L.6 23.3l5.7-1.5a11.33 11.33 0 0 0 5.74 1.47h.01c6.26 0 11.35-5.1 11.35-11.36 0-3.03-1.18-5.89-3.32-8.03" />
    </svg>
  )
}

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text)
  } catch {
    const ta = document.createElement('textarea')
    ta.value = text
    document.body.appendChild(ta)
    ta.select()
    document.execCommand('copy')
    ta.remove()
  }
}

export function recipeText(r, { cook, link, factor = 1, servings } = {}) {
  const lines = [
    `🍲 ${r.title}${r.title_hindi ? ` (${r.title_hindi})` : ''}`,
    cook ? `As cooked by ${cook}` : '',
    [servings && `Serves ${servings}`, r.total_time && `Time: ${r.total_time}`].filter(Boolean).join(' · '),
    r.story ? `\n“${r.story}”` : '',
    '\n*Ingredients*',
    ...(r.ingredients || []).map(
      (i) =>
        `• ${i.name}${i.quantity ? ` — ${scaleQuantity(i.quantity, factor)}` : ''}${i.original_phrase ? ` (“${i.original_phrase}”)` : ''}`,
    ),
    '\n*Method*',
    ...(r.steps || []).map((s, n) => `${n + 1}. ${s}`),
    ...(r.tips?.length ? ['\n*Tips*', ...r.tips.map((t) => `• ${t}`)] : []),
    link ? `\nFrom Andaaz Se: ${link}` : '',
  ]
  return lines.filter((l) => l !== '').join('\n')
}

/* ------------------------------------------------------------------ servings */
export function ServingsScaler({ servings, base, onChange }) {
  return (
    <div className="inline-flex items-center gap-1 rounded-full bg-white/80 border border-cream-300 p-1 shadow-soft">
      <span className="flex items-center gap-1.5 pl-2.5 pr-1 text-sm font-medium text-ink-700">
        <Users className="size-4 text-saffron-600" /> Serves
      </span>
      <button
        type="button"
        className="grid place-items-center size-8 rounded-full hover:bg-cream-200 disabled:opacity-40 cursor-pointer"
        onClick={() => onChange(Math.max(1, servings - 1))}
        disabled={servings <= 1}
        aria-label="Fewer servings"
      >
        <Minus className="size-4" />
      </button>
      <span className="w-7 text-center font-display text-xl text-saffron-700 tabular-nums" aria-live="polite">
        {servings}
      </span>
      <button
        type="button"
        className="grid place-items-center size-8 rounded-full hover:bg-cream-200 disabled:opacity-40 cursor-pointer"
        onClick={() => onChange(Math.min(50, servings + 1))}
        aria-label="More servings"
      >
        <Plus className="size-4" />
      </button>
      {servings !== base && (
        <button type="button" onClick={() => onChange(base)} className="text-xs text-ink-500 hover:text-saffron-700 px-2 cursor-pointer">
          reset
        </button>
      )}
    </div>
  )
}

/* ------------------------------------------------------------------ translate */
export const LANGS = [
  { code: 'en', label: 'English' },
  { code: 'hi', label: 'हिंदी' },
  { code: 'bn', label: 'বাংলা' },
  { code: 'ta', label: 'தமிழ்' },
  { code: 'mr', label: 'मराठी' },
  { code: 'pa', label: 'ਪੰਜਾਬੀ' },
]

export function TranslateBar({ lang, onChange, loading }) {
  return (
    <div className="flex items-center gap-2 overflow-x-auto no-scrollbar" role="group" aria-label="Translate recipe">
      <span className="flex items-center gap-1.5 text-sm font-medium text-ink-500 shrink-0">
        {loading ? <Loader2 className="size-4 animate-spin text-saffron-600" /> : <Languages className="size-4 text-saffron-600" />}
        Read in
      </span>
      {LANGS.map((l) => (
        <button
          key={l.code}
          type="button"
          onClick={() => onChange(l.code)}
          disabled={loading}
          className={`shrink-0 rounded-full px-3 py-1.5 text-sm font-semibold transition cursor-pointer ${
            lang === l.code ? 'bg-ink-900 text-cream-50' : 'bg-white/70 border border-cream-300 text-ink-700 hover:border-saffron-400'
          }`}
        >
          {l.label}
        </button>
      ))}
    </div>
  )
}

/* ------------------------------------------------------------------ ingredients + method */
export function RecipeBody({ recipe, factor = 1 }) {
  const [checked, setChecked] = useState(() => new Set())
  const ingredients = recipe.ingredients || []
  const toggle = (i) =>
    setChecked((prev) => {
      const next = new Set(prev)
      next.has(i) ? next.delete(i) : next.add(i)
      return next
    })

  return (
    <div className="grid lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <section className="px-5 sm:px-9 py-8 lg:border-r border-cream-300/70 bg-cream-100/50">
        <div className="flex items-baseline justify-between">
          <h3 className="font-serif text-2xl font-semibold">Ingredients</h3>
          <span className="text-sm text-ink-500 no-print">
            {checked.size}/{ingredients.length} ready
          </span>
        </div>
        <ul className="mt-4 space-y-1">
          {ingredients.map((ing, i) => {
            const on = checked.has(i)
            return (
              <li key={i}>
                <button
                  type="button"
                  onClick={() => toggle(i)}
                  className={`group w-full text-left flex gap-3 rounded-2xl px-3 py-2.5 transition cursor-pointer ${on ? 'bg-cardamom-100/80' : 'hover:bg-white/80'}`}
                  aria-pressed={on}
                >
                  <span
                    className={`mt-0.5 grid place-items-center size-5 shrink-0 rounded-md border-2 transition ${
                      on ? 'bg-cardamom-500 border-cardamom-500 text-white' : 'border-ink-300 group-hover:border-saffron-500'
                    }`}
                  >
                    {on && <Check className="size-3.5" strokeWidth={3.5} />}
                  </span>
                  <span className="min-w-0">
                    <span className={`block ${on ? 'line-through text-ink-500' : 'text-ink-900'}`}>
                      {ing.quantity && <strong className="font-semibold text-saffron-700">{scaleQuantity(ing.quantity, factor)}</strong>}
                      {ing.quantity && ' '}
                      {ing.name}
                    </span>
                    {ing.original_phrase && (
                      <span className="block font-hand text-[15px] text-ink-500 leading-snug">“{ing.original_phrase}”</span>
                    )}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      </section>

      <section className="px-5 sm:px-9 py-8">
        <h3 className="font-serif text-2xl font-semibold">Method</h3>
        <ol className="mt-5 space-y-5">
          {(recipe.steps || []).map((s, i) => (
            <li key={i} className="flex gap-4">
              <span className="grid place-items-center size-9 shrink-0 rounded-full bg-saffron-500 text-white font-display text-lg shadow-soft">
                {i + 1}
              </span>
              <p className="pt-1.5 leading-relaxed text-ink-700">{s}</p>
            </li>
          ))}
        </ol>

        {recipe.tips?.length > 0 && (
          <div className="mt-8 rounded-3xl bg-turmeric-400/15 border border-turmeric-400/40 p-5">
            <h4 className="flex items-center gap-2 font-serif text-lg font-semibold">
              <Lightbulb className="size-5 text-saffron-600" /> Secrets from the kitchen
            </h4>
            <ul className="mt-3 space-y-2">
              {recipe.tips.map((t, i) => (
                <li key={i} className="flex gap-2 text-ink-700">
                  <span className="text-saffron-600">✦</span>
                  <span>{t}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>
    </div>
  )
}

/* ------------------------------------------------------------------ shopping list */
export function ShoppingList({ recipe, factor = 1, title }) {
  const ingredients = recipe.ingredients || []
  const [have, setHave] = useState(() => new Set())
  const [open, setOpen] = useState(null)
  const [copied, setCopied] = useState(false)
  const toBuy = ingredients.filter((_, i) => !have.has(i))

  const listText = [
    `🛒 Shopping list: ${title || recipe.title}`,
    ...toBuy.map((i) => `☐ ${searchTerm(i.name) || i.name}${i.quantity ? ` (${scaleQuantity(i.quantity, factor)})` : ''}`),
    '\nvia Andaaz Se',
  ].join('\n')

  return (
    <section className="card p-5 sm:p-7 no-print">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 font-serif text-2xl font-semibold">
            <ShoppingBasket className="size-6 text-saffron-600" /> Shopping list
          </h3>
          <p className="text-sm text-ink-500 mt-0.5">Tick what you already have. Tap an item to find it on your favourite app.</p>
        </div>
        <div className="flex gap-2 shrink-0">
          <button
            type="button"
            className="btn-ghost text-sm"
            onClick={async () => {
              await copyText(listText)
              setCopied(true)
              setTimeout(() => setCopied(false), 1600)
            }}
          >
            {copied ? <Check className="size-4 text-cardamom-500" /> : <Copy className="size-4" />} {copied ? 'Copied' : 'Copy list'}
          </button>
          <a
            className="btn text-sm px-4 py-2.5 text-white bg-[#1FA855] hover:bg-[#1a9149]"
            href={`https://wa.me/?text=${encodeURIComponent(listText)}`}
            target="_blank"
            rel="noreferrer"
          >
            <WhatsAppIcon className="size-4" /> Send on WhatsApp
          </a>
        </div>
      </div>

      <ul className="mt-5 divide-y divide-cream-300/70">
        {ingredients.map((ing, i) => {
          const got = have.has(i)
          const isOpen = open === i
          return (
            <li key={i} className="py-2">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() =>
                    setHave((prev) => {
                      const n = new Set(prev)
                      n.has(i) ? n.delete(i) : n.add(i)
                      return n
                    })
                  }
                  className={`grid place-items-center size-6 shrink-0 rounded-full border-2 transition cursor-pointer ${
                    got ? 'bg-cardamom-500 border-cardamom-500 text-white' : 'border-ink-300 hover:border-saffron-500'
                  }`}
                  aria-label={got ? `Mark ${ing.name} as needed` : `I have ${ing.name}`}
                >
                  {got && <Check className="size-3.5" strokeWidth={3.5} />}
                </button>
                <button
                  type="button"
                  className={`flex-1 min-w-0 text-left flex items-center justify-between gap-3 cursor-pointer ${got ? 'opacity-50' : ''}`}
                  onClick={() => setOpen(isOpen ? null : i)}
                  aria-expanded={isOpen}
                >
                  <span className="truncate">
                    <span className={got ? 'line-through' : ''}>{ing.name}</span>
                    {ing.quantity && <span className="text-ink-500 text-sm"> · {scaleQuantity(ing.quantity, factor)}</span>}
                  </span>
                  <span className="flex items-center gap-1 text-xs font-semibold text-saffron-700 shrink-0">
                    Buy on <ChevronDown className={`size-4 transition ${isOpen ? 'rotate-180' : ''}`} />
                  </span>
                </button>
              </div>
              {isOpen && (
                <div className="mt-2.5 ml-9 flex flex-wrap gap-2 animate-fade-up">
                  {SHOPS.map((s) => (
                    <a
                      key={s.key}
                      href={shopLink(s, ing.name)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold text-white transition hover:brightness-110 hover:-translate-y-0.5"
                      style={{ background: s.color }}
                    >
                      {s.name} <ExternalLink className="size-3" />
                    </a>
                  ))}
                </div>
              )}
            </li>
          )
        })}
      </ul>
      <p className="mt-4 text-xs text-ink-300">Plain search links. Andaaz Se is not affiliated with these stores.</p>
    </section>
  )
}
