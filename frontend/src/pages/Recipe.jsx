import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import { ChefHat, Clock, Copy, Printer, Quote, Volume2, Link2, Check, ChevronDown, ImagePlus, Users, Share2, AlertCircle, Loader2, PartyPopper, ArrowLeft } from 'lucide-react'
import Page from '../components/Page'
import { Rangoli } from '../components/Patterns'
import ShareDialog from '../components/ShareDialog'
import ListenPanel from '../components/ListenPanel'
import { MediaEditor, RecipeVideo } from '../components/RecipeMedia'
import { RecipeBody, ServingsScaler, ShoppingList, TranslateBar, WhatsAppIcon, copyText, recipeText } from '../components/RecipeParts'
import { useRecipeView } from '../lib/useRecipeView'
import { api } from '../api'
import { useAuth, useRequireLogin } from '../components/AuthProvider'

export default function Recipe() {
  const { id } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  const [item, setItem] = useState(location.state?.item || null)
  const [error, setError] = useState('')
  const [copied, setCopied] = useState('')
  const [shareOpen, setShareOpen] = useState(false)
  const requireLogin = useRequireLogin()
  const { user } = useAuth()
  const [shared, setShared] = useState(null)
  const fresh = location.state?.fresh

  useEffect(() => {
    if (item?.id === id) return
    api
      .get(id)
      .then(({ item }) => (item.status === 'DONE' ? setItem(item) : setError('This recipe is still being written. Check back in a minute.')))
      .catch((e) => setError(e.message))
  }, [id, item])

  const view = useRecipeView({ id }, item?.recipe)
  const listenTarget = useMemo(() => ({ id }), [id])
  const original = useRef(null)
  const r = view.shown
  const link = `${window.location.origin}/recipe/${id}`

  const copy = async (what) => {
    await copyText(what === 'link' ? link : recipeText(r, { cook: item.cook, link, factor: view.factor, servings: view.servings }))
    setCopied(what)
    setTimeout(() => setCopied(''), 1800)
  }

  if (error)
    return (
      <Page className="max-w-xl mx-auto px-5 py-24 text-center">
        <AlertCircle className="size-10 mx-auto text-saffron-600" />
        <p className="mt-3 text-ink-700">{error}</p>
        <Link to="/cookbook" className="btn-ghost mt-6">
          Back to My Cookbook
        </Link>
      </Page>
    )
  if (!item || !r)
    return (
      <Page className="grid place-items-center py-32">
        <Loader2 className="size-8 animate-spin text-saffron-500" />
        <p className="mt-3 font-hand text-xl text-ink-500">Opening the cookbook…</p>
      </Page>
    )

  const date = item.completed_at || item.created_at

  return (
    <Page title={item.title} className="max-w-5xl w-full mx-auto px-4 sm:px-6 py-6 space-y-6">
      <button onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/cookbook'))} className="no-print inline-flex items-center gap-1.5 text-sm font-semibold text-saffron-700 hover:gap-2.5 transition-all cursor-pointer">
        <ArrowLeft className="size-4" /> Back
      </button>

      {fresh && (
        <div className="no-print card p-4 flex items-center gap-3 bg-cardamom-100/80 border-cardamom-500/30 animate-fade-up">
          <PartyPopper className="size-6 text-cardamom-500" />
          <p className="text-ink-700">
            <strong>Saved to your Family Cookbook.</strong> Share it with the family, or cook along step by step.
          </p>
        </div>
      )}

      <article className="card overflow-hidden">
        {item.cover_url && (
          <div className="relative h-56 sm:h-80 bg-cream-200">
            <img src={item.cover_url} alt={r.title || item.title} className="absolute inset-0 size-full object-cover" />
            <div className="absolute inset-x-0 bottom-0 h-16 bg-linear-to-t from-black/25 to-transparent" />
          </div>
        )}
        <header className="relative px-5 sm:px-9 pt-8 pb-7 border-b border-cream-300/70 bg-linear-to-br from-saffron-200/50 via-cream-100 to-cream-50 overflow-hidden">
          <Rangoli className="absolute -right-20 -top-20 size-72 text-saffron-500/10 no-print" petals={16} />
          <p className="relative eyebrow">From the family cookbook</p>
          <h1 className="relative mt-2 font-display text-4xl sm:text-5xl leading-tight">{r.title || item.title}</h1>
          {(item.recipe?.title_hindi || r.title_hindi) && <p className="relative mt-1 hindi text-2xl sm:text-3xl text-saffron-700">{item.recipe?.title_hindi || r.title_hindi}</p>}

          <div className="relative mt-5 flex flex-wrap gap-2">
            {item.cook && (
              <span className="chip bg-white/80 text-ink-700 border border-cream-300">
                <ChefHat className="size-4 text-saffron-600" /> {item.cook}
              </span>
            )}
            {item.owner && (
              <Link to={`/u/${item.owner}`} className="chip bg-white/80 text-ink-700 border border-cream-300 hover:border-saffron-500 hover:text-saffron-700">
                Added by @{item.owner}
              </Link>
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
            {date && <span className="chip text-ink-500">Saved {new Date(Number(date)).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}</span>}
          </div>

          {r.story && (
            <blockquote className="relative mt-6 flex gap-3 max-w-2xl">
              <Quote className="size-6 shrink-0 text-saffron-500 rotate-180" fill="currentColor" />
              <p className="font-serif italic text-lg sm:text-xl text-ink-700 leading-relaxed">{r.story}</p>
            </blockquote>
          )}

          <section className="relative mt-6 no-print rounded-2xl bg-white/80 border border-cream-300 p-4 sm:p-5 max-w-2xl shadow-soft" aria-label="Recipe suniye">
            <p className="text-sm font-semibold text-ink-700 mb-3">Poori recipe suniye · Listen to the whole recipe</p>
            <ListenPanel target={listenTarget} onPlay={() => original.current?.pause()} />
          </section>

          {item.audio_url && (
            <div className="relative mt-4 no-print rounded-2xl bg-white/80 border border-cream-300 p-3 sm:p-4 max-w-2xl shadow-soft">
              <p className="flex items-center gap-2 text-sm font-semibold text-ink-700">
                <Volume2 className="size-4 text-saffron-600" /> Original awaaz · {item.cook ? `${item.cook}'s` : 'the'} own voice
              </p>
              <audio ref={original} controls preload="none" src={item.audio_url} className="mt-2 w-full h-10" />
            </div>
          )}

          {(item.video_url || item.youtube_id) && (
            <div className="relative mt-4 no-print max-w-2xl">
              <p className="text-sm font-semibold text-ink-700 mb-2">Dekhiye kaise banta hai · Watch it being made</p>
              <RecipeVideo item={item} />
            </div>
          )}

          <div className="relative mt-6 flex flex-wrap gap-2 no-print">
            <Link to={`/recipe/${id}/cook`} state={{ item }} className="btn-primary">
              <ChefHat className="size-5" /> Start Cook Mode
            </Link>
            <button className="btn-ghost" onClick={() => requireLogin() && setShareOpen(true)} disabled={!!shared}>
              {shared ? <Check className="size-4 text-cardamom-500" /> : <Share2 className="size-4 text-saffron-600" />}
              {shared ? 'Shared to community' : 'Share to Community'}
            </button>
          </div>
          <details className={`group relative mt-4 no-print max-w-2xl rounded-2xl bg-white/60 border border-cream-300 ${item.owner && item.owner !== user?.username ? 'hidden' : ''}`}>
            <summary className="cursor-pointer list-none px-4 py-3 flex items-center justify-between text-sm font-semibold text-ink-700">
              <span className="flex items-center gap-2">
                <ImagePlus className="size-4 text-saffron-600" /> {item.cover_url || item.video_url || item.youtube_id ? 'Photo & video' : 'Add a photo or video (optional)'}
              </span>
              <ChevronDown className="size-4 transition group-open:rotate-180" />
            </summary>
            <div className="px-4 pb-4">
              {(!item.owner || item.owner === user?.username) && <MediaEditor item={item} onChange={(next) => setItem((cur) => ({ ...cur, ...next, cover_url: next.cover_url, video_url: next.video_url, youtube_id: next.youtube_id }))} />}
            </div>
          </details>
          {shared && (
            <p className="relative mt-2 text-sm text-ink-500 no-print">
              It's live in the{' '}
              <Link to={`/community/${shared.id}`} className="font-semibold text-saffron-700 underline">
                Community Kitchen
              </Link>
              .
            </p>
          )}
        </header>

        <div className="no-print px-5 sm:px-9 py-4 border-b border-cream-300/70 flex flex-col md:flex-row md:items-center justify-between gap-3 bg-cream-50">
          <ServingsScaler servings={view.servings} base={view.base} onChange={view.setServings} />
          <TranslateBar lang={view.lang} onChange={view.changeLang} loading={view.loading} />
        </div>
        {view.error && <p className="px-9 pt-3 text-sm text-chili-600">{view.error}</p>}

        <RecipeBody recipe={r} factor={view.factor} />

        <footer className="no-print px-5 sm:px-9 py-5 border-t border-cream-300/70 bg-cream-100/60 flex flex-wrap gap-2">
          <a
            href={`https://wa.me/?text=${encodeURIComponent(recipeText(r, { cook: item.cook, link, factor: view.factor, servings: view.servings }))}`}
            target="_blank"
            rel="noreferrer"
            className="btn px-4 py-2.5 text-white bg-[#1FA855] hover:bg-[#1a9149] shadow-soft"
          >
            <WhatsAppIcon className="size-4" /> Share on WhatsApp
          </a>
          <button className="btn-ghost" onClick={() => copy('text')}>
            {copied === 'text' ? <Check className="size-4 text-cardamom-500" /> : <Copy className="size-4" />} {copied === 'text' ? 'Copied!' : 'Copy recipe'}
          </button>
          <button className="btn-ghost" onClick={() => copy('link')}>
            {copied === 'link' ? <Check className="size-4 text-cardamom-500" /> : <Link2 className="size-4" />} {copied === 'link' ? 'Link copied!' : 'Copy link'}
          </button>
          <button className="btn-ghost" onClick={() => window.print()}>
            <Printer className="size-4" /> Print
          </button>
        </footer>

        {item.transcript && (
          <details className="group no-print border-t border-cream-300/70">
            <summary className="cursor-pointer list-none px-5 sm:px-9 py-4 flex items-center justify-between text-sm font-medium text-ink-500 hover:text-ink-900">
              <span>What we heard{item.language ? ` · ${item.language === 'hi-IN' ? 'Hindi' : item.language === 'en-IN' ? 'English (India)' : item.language}` : ''}</span>
              <ChevronDown className="size-4 transition group-open:rotate-180" />
            </summary>
            <p className="px-5 sm:px-9 pb-6 hindi text-ink-700 leading-relaxed whitespace-pre-wrap">{item.transcript}</p>
          </details>
        )}
      </article>

      <ShoppingList recipe={r} factor={view.factor} title={r.title || item.title} />
      <ShareDialog open={shareOpen} onClose={() => setShareOpen(false)} recipeId={id} onShared={setShared} />
    </Page>
  )
}
