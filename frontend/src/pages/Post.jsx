import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { MapPin, ChefHat, ArrowLeft, ArrowRight, Send, Loader2, AlertCircle, MessageCircle, Clock, LogIn } from 'lucide-react'
import Page from '../components/Page'
import { TriedButton } from './Community'
import { Avatar } from '../components/UserMenu'
import { api } from '../api'
import { useAuth, useRequireLogin } from '../components/AuthProvider'

export default function Post() {
  const { postId } = useParams()
  const [post, setPost] = useState(null)
  const [comments, setComments] = useState([])
  const [error, setError] = useState('')
  const { user } = useAuth()
  const requireLogin = useRequireLogin()
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [formError, setFormError] = useState('')

  useEffect(() => {
    api
      .post(postId)
      .then((r) => {
        setPost(r.post)
        setComments(r.comments)
      })
      .catch((e) => setError(e.message))
  }, [postId])

  const submit = async (e) => {
    e.preventDefault()
    setFormError('')
    if (!requireLogin()) return
    if (!text.trim()) return setFormError('Please write a comment first.')
    setBusy(true)
    try {
      const { comment } = await api.comment(postId, text.trim())
      setComments((c) => [...c, comment])
      setText('')
    } catch (err) {
      setFormError(err.message)
    } finally {
      setBusy(false)
    }
  }

  if (error)
    return (
      <Page className="max-w-xl mx-auto px-5 py-24 text-center">
        <AlertCircle className="size-10 mx-auto text-saffron-600" />
        <p className="mt-3">{error}</p>
        <Link to="/community" className="btn-ghost mt-6">
          Back to Community Kitchen
        </Link>
      </Page>
    )
  if (!post)
    return (
      <Page className="grid place-items-center py-32">
        <Loader2 className="size-8 animate-spin text-saffron-500" />
      </Page>
    )

  return (
    <Page title={post.title} className="max-w-3xl w-full mx-auto px-4 sm:px-6 py-8 space-y-6">
      <Link to="/community" className="inline-flex items-center gap-1.5 text-sm font-semibold text-saffron-700 hover:gap-2.5 transition-all">
        <ArrowLeft className="size-4" /> Community Kitchen
      </Link>

      <article className="card p-6 sm:p-8">
        <div className="flex items-center gap-3">
          <Avatar name={post.name} url={post.author_avatar_url} size="size-12" className="text-xl" />
          <div>
            <p className="font-semibold">
              {post.author ? (
                <Link to={`/u/${post.author}`} className="hover:text-saffron-700 hover:underline">
                  {post.name} <span className="font-normal text-ink-500">@{post.author}</span>
                </Link>
              ) : (
                post.name
              )}
            </p>
            <p className="text-sm text-ink-500 flex items-center gap-1">
              <MapPin className="size-3.5" /> {[post.city, post.state].filter(Boolean).join(', ')}
            </p>
          </div>
        </div>
        <h1 className="mt-5 font-display text-4xl leading-tight">{post.title}</h1>
        {post.title_hindi && <p className="hindi text-2xl text-saffron-700">{post.title_hindi}</p>}
        <div className="mt-3 flex flex-wrap gap-2">
          {post.cook && (
            <span className="chip bg-white/80 border border-cream-300">
              <ChefHat className="size-4 text-saffron-600" /> {post.cook}'s recipe
            </span>
          )}
          {post.total_time && (
            <span className="chip bg-white/80 border border-cream-300">
              <Clock className="size-4 text-saffron-600" /> {post.total_time}
            </span>
          )}
        </div>
        {post.note && <p className="mt-5 font-hand text-2xl text-ink-700 leading-snug">“{post.note}”</p>}
        {post.story && <p className="mt-3 font-serif italic text-ink-500">{post.story}</p>}
        <div className="mt-6 flex flex-wrap gap-3">
          <TriedButton post={post} size="lg" />
          <Link to={`/recipe/${post.recipe_id}`} className="btn-primary">
            Open full recipe <ArrowRight className="size-4" />
          </Link>
        </div>
      </article>

      <section className="card p-6 sm:p-8">
        <h2 className="flex items-center gap-2 font-serif text-2xl font-semibold">
          <MessageCircle className="size-6 text-saffron-600" /> {comments.length} {comments.length === 1 ? 'comment' : 'comments'}
        </h2>
        <ul className="mt-5 space-y-4">
          {comments.map((c) => (
            <li key={c.sk} className="flex gap-3">
              <Avatar name={c.name} url={c.author_avatar_url} size="size-9" className="text-base" />
              <div className="rounded-2xl rounded-tl-sm bg-cream-100 border border-cream-300/70 px-4 py-2.5">
                <p className="text-sm font-semibold">
                  {c.author ? (
                    <Link to={`/u/${c.author}`} className="hover:text-saffron-700 hover:underline">
                      {c.name}
                    </Link>
                  ) : (
                    c.name
                  )}{' '}
                  <span className="font-normal text-ink-300">· {new Date(Number(c.created_at)).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</span>
                </p>
                <p className="text-ink-700">{c.text}</p>
              </div>
            </li>
          ))}
          {comments.length === 0 && <li className="text-ink-500">No comments yet. Made it? Tell them how it turned out!</li>}
        </ul>
        {!user ? (
          <button type="button" onClick={requireLogin} className="btn-ghost mt-6">
            <LogIn className="size-4" /> Log in to comment
          </button>
        ) : (
        <form onSubmit={submit} className="mt-6 grid gap-3">
          <p className="text-sm text-ink-500">
            Commenting as <span className="font-semibold text-ink-700">@{user.username}</span>
          </p>
          <textarea className="input min-h-24" placeholder="Made this today! My tip: …" value={text} onChange={(e) => setText(e.target.value)} maxLength={600} />
          {formError && <p className="text-sm text-chili-700">{formError}</p>}
          <button className="btn-primary justify-self-start" disabled={busy}>
            {busy ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />} Post comment
          </button>
        </form>
        )}
      </section>
    </Page>
  )
}
