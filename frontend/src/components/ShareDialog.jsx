import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { X, Send, Loader2, AlertCircle } from 'lucide-react'
import { STATE_NAMES } from '../lib/dishes'
import { api, myName } from '../api'

/** Share a family recipe to the Community Kitchen. If recipeId is not given, lets the user pick one. */
export default function ShareDialog({ open, onClose, recipeId, onShared }) {
  const [recipes, setRecipes] = useState(null)
  const [form, setForm] = useState({ recipe_id: recipeId || '', name: myName.get(), state: '', city: '', note: '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!open) return
    setError('')
    setForm((f) => ({ ...f, recipe_id: recipeId || f.recipe_id }))
    if (!recipeId && recipes === null) api.list().then((r) => setRecipes(r.items)).catch(() => setRecipes([]))
  }, [open, recipeId, recipes])

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))

  const submit = async (e) => {
    e.preventDefault()
    setError('')
    if (!form.recipe_id) return setError('Pick a recipe to share.')
    if (!form.name.trim()) return setError('Please add your name.')
    if (!form.state) return setError('Please pick your state.')
    setBusy(true)
    try {
      myName.set(form.name.trim())
      const { post } = await api.share(form)
      onShared?.(post)
      onClose()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-50 grid place-items-end sm:place-items-center bg-ink-900/40 backdrop-blur-sm p-0 sm:p-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
          <motion.form
            onSubmit={submit}
            onClick={(e) => e.stopPropagation()}
            initial={{ y: 40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 40, opacity: 0 }}
            transition={{ type: 'spring', damping: 26, stiffness: 300 }}
            className="w-full sm:max-w-lg bg-cream-50 rounded-t-[2rem] sm:rounded-[2rem] shadow-lift p-6 sm:p-7 max-h-[92dvh] overflow-y-auto"
            role="dialog"
            aria-modal="true"
            aria-label="Share to Community Kitchen"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="eyebrow">Sabke saath baanto</p>
                <h2 className="mt-1 font-display text-2xl">Share to Community Kitchen</h2>
              </div>
              <button type="button" onClick={onClose} className="grid place-items-center size-9 rounded-full hover:bg-cream-200 cursor-pointer" aria-label="Close">
                <X className="size-5" />
              </button>
            </div>

            <div className="mt-5 space-y-4">
              {!recipeId && (
                <label className="block">
                  <span className="block text-sm font-semibold text-ink-700 mb-1.5">Recipe</span>
                  <select className="input" value={form.recipe_id} onChange={set('recipe_id')}>
                    <option value="">{recipes === null ? 'Loading your cookbook…' : recipes.length ? 'Choose a family recipe' : 'No recipes yet. Record one first.'}</option>
                    {recipes?.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.title}
                        {r.cook ? ` · by ${r.cook}` : ''}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <label className="block">
                <span className="block text-sm font-semibold text-ink-700 mb-1.5">Your name</span>
                <input className="input" value={form.name} onChange={set('name')} maxLength={60} placeholder="e.g. Priya" />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="block text-sm font-semibold text-ink-700 mb-1.5">State</span>
                  <select className="input" value={form.state} onChange={set('state')}>
                    <option value="">Select</option>
                    {STATE_NAMES.map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  <span className="block text-sm font-semibold text-ink-700 mb-1.5">City</span>
                  <input className="input" value={form.city} onChange={set('city')} maxLength={60} placeholder="e.g. Patna" />
                </label>
              </div>
              <label className="block">
                <span className="block text-sm font-semibold text-ink-700 mb-1.5">A note for the community</span>
                <textarea className="input min-h-24" value={form.note} onChange={set('note')} maxLength={500} placeholder="Why this recipe is special to your family…" />
              </label>
            </div>

            {error && (
              <p className="mt-4 flex items-center gap-2 text-sm text-chili-700">
                <AlertCircle className="size-4" /> {error}
              </p>
            )}
            <button type="submit" className="btn-primary w-full mt-6" disabled={busy}>
              {busy ? <Loader2 className="size-5 animate-spin" /> : <Send className="size-5" />} Share with everyone
            </button>
          </motion.form>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
