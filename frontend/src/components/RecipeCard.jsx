import { useMemo, useState } from 'react'
import { Check, ChevronDown, Clock, Copy, Lightbulb, Printer, Quote, Users, ChefHat, Volume2, Link2 } from 'lucide-react'

function WhatsAppIcon(props) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...props}>
      <path d="M17.47 14.38c-.3-.15-1.75-.86-2.02-.96-.27-.1-.47-.15-.67.15-.2.3-.77.96-.94 1.16-.17.2-.35.22-.64.07-.3-.15-1.25-.46-2.38-1.47-.88-.79-1.47-1.76-1.65-2.06-.17-.3-.02-.46.13-.6.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.61-.92-2.2-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48 0 1.46 1.07 2.88 1.21 3.08.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.7.63.71.22 1.36.19 1.87.12.57-.09 1.75-.72 2-1.41.25-.7.25-1.29.17-1.41-.07-.13-.27-.2-.57-.35M12.05 21.5h-.01a9.4 9.4 0 0 1-4.8-1.32l-.34-.2-3.57.94.95-3.48-.22-.36a9.4 9.4 0 0 1-1.45-5.03c0-5.2 4.24-9.44 9.45-9.44 2.52 0 4.9.99 6.68 2.77a9.38 9.38 0 0 1 2.76 6.68c0 5.21-4.24 9.44-9.45 9.44m8.04-17.48A11.3 11.3 0 0 0 12.05.7C5.8.7.7 5.79.7 12.06c0 2 .52 3.95 1.52 5.67L.6 23.3l5.7-1.5a11.33 11.33 0 0 0 5.74 1.47h.01c6.26 0 11.35-5.1 11.35-11.36 0-3.03-1.18-5.89-3.32-8.03" />
    </svg>
  )
}

export function recipeText(item, link) {
  const r = item.recipe || {}
  const lines = [
    `🍲 ${r.title || item.title}${r.title_hindi ? ` (${r.title_hindi})` : ''}`,
    item.cook ? `As cooked by ${item.cook}` : '',
    [r.servings && `Serves ${r.servings}`, r.total_time && `Time: ${r.total_time}`].filter(Boolean).join(' · '),
    r.story ? `\n“${r.story}”` : '',
    '\n*Ingredients*',
    ...(r.ingredients || []).map(
      (i) => `• ${i.name}${i.quantity ? ` — ${i.quantity}` : ''}${i.original_phrase ? ` (“${i.original_phrase}”)` : ''}`,
    ),
    '\n*Method*',
    ...(r.steps || []).map((s, n) => `${n + 1}. ${s}`),
    ...(r.tips?.length ? ['\n*Tips from the family*', ...r.tips.map((t) => `💡 ${t}`)] : []),
    link ? `\nSaved with Andaaz Se: ${link}` : '\nSaved with Andaaz Se',
  ]
  return lines.filter((l) => l !== '').join('\n')
}

export default function RecipeCard({ item }) {
  const r = item.recipe || {}
  const [checked, setChecked] = useState(() => new Set())
  const [copied, setCopied] = useState('')
  const link = useMemo(() => `${window.location.origin}${window.location.pathname}?r=${item.id}`, [item.id])

  const toggle = (i) =>
    setChecked((prev) => {
      const next = new Set(prev)
      next.has(i) ? next.delete(i) : next.add(i)
      return next
    })

  const copy = async (what) => {
    const text = what === 'link' ? link : recipeText(item, link)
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
    setCopied(what)
    setTimeout(() => setCopied(''), 1800)
  }

  const date = item.completed_at || item.created_at
  const ingredients = r.ingredients || []

  return (
    <article className="card overflow-hidden print-area animate-fade-up">
      {/* Header */}
      <header className="relative px-6 sm:px-10 pt-8 pb-7 bg-linear-to-br from-saffron-300/40 via-cream-100 to-cream-50 border-b border-cream-300/70">
        <div className="absolute right-6 top-6 size-24 rounded-full bg-chili-500/10 blur-2xl no-print" />
        <p className="text-xs uppercase tracking-[0.2em] text-chili-600 font-semibold">From the family cookbook</p>
        <h2 className="mt-2 font-serif text-3xl sm:text-5xl font-semibold leading-tight text-ink-900">{r.title || item.title}</h2>
        {r.title_hindi && <p className="mt-1 font-hindi text-2xl sm:text-3xl text-chili-600">{r.title_hindi}</p>}

        <div className="mt-5 flex flex-wrap gap-2">
          {item.cook && (
            <span className="chip bg-white/80 text-ink-700 border border-cream-300">
              <ChefHat className="size-4 text-saffron-600" /> {item.cook}
            </span>
          )}
          {r.servings && (
            <span className="chip bg-white/80 text-ink-700 border border-cream-300">
              <Users className="size-4 text-saffron-600" /> {r.servings}
            </span>
          )}
          {r.total_time && (
            <span className="chip bg-white/80 text-ink-700 border border-cream-300">
              <Clock className="size-4 text-saffron-600" /> {r.total_time}
            </span>
          )}
          {date && (
            <span className="chip text-ink-500">
              Saved {new Date(Number(date)).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}
            </span>
          )}
        </div>

        {r.story && (
          <blockquote className="mt-6 flex gap-3 max-w-2xl">
            <Quote className="size-6 shrink-0 text-saffron-500 rotate-180" fill="currentColor" />
            <p className="font-serif italic text-lg sm:text-xl text-ink-700 leading-relaxed">{r.story}</p>
          </blockquote>
        )}

        {item.audio_url && (
          <div className="mt-6 no-print flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3 rounded-2xl bg-white/70 border border-cream-300 p-3 max-w-xl">
            <span className="flex items-center gap-2 text-sm font-medium text-ink-700 shrink-0">
              <Volume2 className="size-4 text-chili-500" /> Hear the original voice
            </span>
            <audio controls preload="none" src={item.audio_url} className="w-full h-10" />
          </div>
        )}
      </header>

      <div className="grid lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] gap-0">
        {/* Ingredients */}
        <section className="px-6 sm:px-10 py-8 lg:border-r border-cream-300/70 bg-cream-100/40">
          <div className="flex items-baseline justify-between">
            <h3 className="font-serif text-2xl font-semibold">Ingredients</h3>
            <span className="text-sm text-ink-500 no-print">
              {checked.size}/{ingredients.length} ready
            </span>
          </div>
          <ul className="mt-4 space-y-1.5">
            {ingredients.map((ing, i) => {
              const on = checked.has(i)
              return (
                <li key={i}>
                  <button
                    type="button"
                    onClick={() => toggle(i)}
                    className={`group w-full text-left flex gap-3 rounded-2xl px-3 py-2.5 transition ${on ? 'bg-cardamom-100/70' : 'hover:bg-white/80'}`}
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
                        {ing.quantity && <strong className="font-semibold text-chili-600">{ing.quantity}</strong>}
                        {ing.quantity && ' '}
                        {ing.name}
                      </span>
                      {ing.original_phrase && (
                        <span className="block text-sm italic text-ink-500">“{ing.original_phrase}”</span>
                      )}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        </section>

        {/* Steps + tips */}
        <section className="px-6 sm:px-10 py-8">
          <h3 className="font-serif text-2xl font-semibold">Method</h3>
          <ol className="mt-5 space-y-5">
            {(r.steps || []).map((s, i) => (
              <li key={i} className="flex gap-4">
                <span className="grid place-items-center size-9 shrink-0 rounded-full bg-linear-to-br from-saffron-500 to-chili-500 text-white font-serif font-semibold shadow-soft">
                  {i + 1}
                </span>
                <p className="pt-1.5 leading-relaxed text-ink-700">{s}</p>
              </li>
            ))}
          </ol>

          {r.tips?.length > 0 && (
            <div className="mt-8 rounded-3xl bg-turmeric-400/12 border border-turmeric-400/40 p-5">
              <h4 className="flex items-center gap-2 font-serif text-lg font-semibold text-ink-900">
                <Lightbulb className="size-5 text-saffron-600" /> Secrets from the family
              </h4>
              <ul className="mt-3 space-y-2">
                {r.tips.map((t, i) => (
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

      {/* Actions */}
      <footer className="no-print px-6 sm:px-10 py-5 border-t border-cream-300/70 bg-cream-100/60 flex flex-wrap gap-2">
        <a
          href={`https://wa.me/?text=${encodeURIComponent(recipeText(item, link))}`}
          target="_blank"
          rel="noreferrer"
          className="btn px-4 py-2.5 text-white bg-[#1FA855] hover:bg-[#1a9149] shadow-soft"
        >
          <WhatsAppIcon className="size-4" /> Share on WhatsApp
        </a>
        <button type="button" className="btn-ghost" onClick={() => copy('text')}>
          {copied === 'text' ? <Check className="size-4 text-cardamom-500" /> : <Copy className="size-4" />}
          {copied === 'text' ? 'Copied!' : 'Copy recipe'}
        </button>
        <button type="button" className="btn-ghost" onClick={() => copy('link')}>
          {copied === 'link' ? <Check className="size-4 text-cardamom-500" /> : <Link2 className="size-4" />}
          {copied === 'link' ? 'Link copied!' : 'Copy link'}
        </button>
        <button type="button" className="btn-ghost" onClick={() => window.print()}>
          <Printer className="size-4" /> Print
        </button>
      </footer>

      {item.transcript && (
        <details className="transcript group no-print border-t border-cream-300/70">
          <summary className="cursor-pointer list-none px-6 sm:px-10 py-4 flex items-center justify-between text-sm font-medium text-ink-500 hover:text-ink-900">
            <span>
              What we heard{item.language ? ` · ${item.language === 'hi-IN' ? 'Hindi' : item.language === 'en-IN' ? 'English (India)' : item.language}` : ''}
            </span>
            <ChevronDown className="size-4 transition group-open:rotate-180" />
          </summary>
          <p className="px-6 sm:px-10 pb-6 hindi-sans text-ink-700 leading-relaxed whitespace-pre-wrap">{item.transcript}</p>
        </details>
      )}
    </article>
  )
}
