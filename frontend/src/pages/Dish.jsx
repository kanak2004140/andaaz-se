import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { MapPin, Snowflake, Mic, ChefHat, Clock, Sparkles, AlertCircle, RotateCcw, ArrowLeft, BookOpen } from 'lucide-react'
import Page from '../components/Page'
import { Rangoli, SpiceScatter } from '../components/Patterns'
import { RecipeBody, ServingsScaler, ShoppingList, TranslateBar } from '../components/RecipeParts'
import { ALL_DISHES, dishBySlug, stateByName } from '../lib/dishes'
import { useRecipeView } from '../lib/useRecipeView'
import { api } from '../api'

function WritingSkeleton() {
  return (
    <div className="card p-6 sm:p-8">
      <div className="flex items-center gap-3 text-saffron-700">
        <Sparkles className="size-5 animate-pulse" />
        <p className="font-hand text-xl">The AI chef is writing a reference recipe…</p>
      </div>
      <div className="mt-6 grid md:grid-cols-2 gap-6">
        {[0, 1].map((c) => (
          <div key={c} className="space-y-3">
            {[80, 65, 90, 55, 70].map((w, i) => (
              <div key={i} className="h-4 rounded-full bg-cream-200 relative overflow-hidden" style={{ width: `${w}%` }}>
                <div className="absolute inset-0 shimmer-bar animate-shimmer" />
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}

export default function Dish() {
  const { slug } = useParams()
  const dish = dishBySlug(slug)
  const states = ALL_DISHES.filter((d) => d.slug === slug).map((d) => d.state)
  const name = dish?.name || slug.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
  const stateName = dish?.state || ''
  const [info, setInfo] = useState(null)
  const [error, setError] = useState('')

  const load = useCallback(() => {
    setError('')
    setInfo(null)
    api
      .dishInfo(slug, name, stateName)
      .then((r) => setInfo(r.dish))
      .catch((e) => setError(e.message))
  }, [slug, name, stateName])

  useEffect(load, [load])

  const view = useRecipeView({ slug }, info?.recipe)
  const r = view.shown
  const more = stateName ? stateByName(stateName)?.dishes.filter((d) => d.slug !== slug) : []

  return (
    <Page title={name}>
      <section className="relative overflow-hidden border-b border-cream-300/70">
        <SpiceScatter className="text-saffron-500/15" />
        <Rangoli className="absolute -right-24 -top-24 size-96 text-saffron-500/10" petals={18} />
        <div className="relative max-w-5xl mx-auto px-5 sm:px-6 py-10">
          <Link to={stateName ? `/explore/${stateByName(stateName)?.slug}` : '/explore'} className="inline-flex items-center gap-1.5 text-sm font-semibold text-saffron-700 hover:gap-2.5 transition-all">
            <ArrowLeft className="size-4" /> {stateName ? `More from ${stateName}` : 'Explore India'}
          </Link>
          <div className="mt-4 flex flex-wrap gap-2">
            {states.map((s) => (
              <span key={s} className="chip bg-white/80 border border-cream-300 text-ink-700">
                <MapPin className="size-3.5 text-saffron-600" /> {s}
              </span>
            ))}
            {dish?.winter && (
              <span className="chip bg-indigo-ink/10 text-indigo-ink">
                <Snowflake className="size-3.5" /> Winter special
              </span>
            )}
          </div>
          <h1 className="mt-3 font-display text-4xl sm:text-6xl leading-tight">{name}</h1>
          {r?.title_hindi && <p className="mt-1 hindi text-2xl text-saffron-700">{r.title_hindi}</p>}
          {dish?.desc && <p className="mt-3 max-w-2xl text-lg text-ink-700">{dish.desc}</p>}

          {info?.story && (
            <div className="mt-6 max-w-3xl rounded-3xl bg-cream-50/90 border border-cream-300 p-5 shadow-paper">
              <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-saffron-700">
                <BookOpen className="size-4" /> The story
              </p>
              <p className="mt-2 font-serif text-lg leading-relaxed text-ink-700">{info.story}</p>
            </div>
          )}

          <div className="mt-7 flex flex-wrap gap-3">
            <Link to={`/record?dish=${encodeURIComponent(name)}&state=${encodeURIComponent(stateName)}`} className="btn-primary">
              <Mic className="size-5" /> Record your family's version
            </Link>
            {info && (
              <Link to={`/dish/${slug}/cook`} className="btn-ghost">
                <ChefHat className="size-5 text-saffron-600" /> Cook Mode
              </Link>
            )}
          </div>
        </div>
      </section>

      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        {!info && !error && <WritingSkeleton />}
        {error && (
          <div className="card p-6 flex flex-col sm:flex-row sm:items-center gap-4">
            <AlertCircle className="size-8 text-saffron-600 shrink-0" />
            <div className="flex-1">
              <p className="font-semibold">We couldn't fetch the reference recipe.</p>
              <p className="text-sm text-ink-500">{error}</p>
            </div>
            <button className="btn-ghost" onClick={load}>
              <RotateCcw className="size-4" /> Try again
            </button>
          </div>
        )}

        {info && r && (
          <>
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <ServingsScaler servings={view.servings} base={view.base} onChange={view.setServings} />
                {r.total_time && (
                  <span className="chip bg-white/80 border border-cream-300 text-ink-700">
                    <Clock className="size-4 text-saffron-600" /> {r.total_time}
                  </span>
                )}
              </div>
              <TranslateBar lang={view.lang} onChange={view.changeLang} loading={view.loading} />
            </div>
            {view.error && <p className="text-sm text-chili-600">{view.error}</p>}

            <article className="card overflow-hidden">
              <div className="px-5 sm:px-9 pt-6 pb-4 border-b border-cream-300/70 flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.18em] text-ink-500">AI reference recipe</p>
                  <h2 className="font-serif text-2xl font-semibold">{r.title || name}</h2>
                </div>
                <span className="chip bg-cream-200 text-ink-500 text-xs shrink-0">
                  <Sparkles className="size-3.5" /> {info.ai_engine === 'gemini' ? 'Gemini (fallback)' : 'Amazon Bedrock'}
                </span>
              </div>
              <RecipeBody recipe={r} factor={view.factor} />
            </article>

            <ShoppingList recipe={r} factor={view.factor} title={name} />

            <div className="card p-6 sm:p-8 relative overflow-hidden bg-saffron-500 text-cream-50 border-none">
              <Rangoli className="absolute -right-16 -bottom-16 size-64 text-cream-50/15" petals={14} />
              <p className="font-hand text-xl text-cream-200">But it's not your Nani's version, is it?</p>
              <h3 className="mt-1 font-display text-3xl">Record how your family makes {name}</h3>
              <Link to={`/record?dish=${encodeURIComponent(name)}&state=${encodeURIComponent(stateName)}`} className="btn mt-5 px-6 py-3.5 bg-cream-50 text-saffron-700 hover:bg-white">
                <Mic className="size-5" /> Record now
              </Link>
            </div>
          </>
        )}

        {more?.length > 0 && (
          <section>
            <h3 className="font-serif text-xl font-semibold">More from {stateName}</h3>
            <div className="mt-3 flex flex-wrap gap-2">
              {more.map((d) => (
                <Link key={d.slug} to={`/dish/${d.slug}`} className="chip bg-white/80 border border-cream-300 hover:border-saffron-500 hover:text-saffron-700 transition">
                  {d.winter && <Snowflake className="size-3.5 text-indigo-ink" />} {d.name}
                </Link>
              ))}
            </div>
          </section>
        )}
      </div>
    </Page>
  )
}
