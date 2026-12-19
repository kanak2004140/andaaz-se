import { useEffect, useState } from 'react'
import { api } from '../api'
import { baseServings } from './scale'

/** Shared state for a displayed recipe: translation + servings scaling. */
export function useRecipeView(ref, recipe) {
  const [lang, setLang] = useState('en')
  const [translated, setTranslated] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const base = baseServings(recipe?.servings)
  const [servings, setServings] = useState(base)

  useEffect(() => setServings(base), [base])

  const changeLang = async (code) => {
    setError('')
    if (code === 'en') {
      setLang('en')
      setTranslated(null)
      return
    }
    setLoading(true)
    try {
      const res = await api.translate(ref, code)
      setTranslated(res.recipe)
      setLang(code)
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }

  const shown = translated && lang !== 'en' ? { ...translated, ingredients: mergePhrases(translated.ingredients, recipe?.ingredients) } : recipe
  return { lang, changeLang, loading, error, shown, servings, setServings, base, factor: servings / base }
}

// Keep the family's original phrases (never translated) next to translated names.
function mergePhrases(tr = [], orig = []) {
  return tr.map((t, i) => ({ ...t, original_phrase: orig[i]?.original_phrase || t.original_phrase }))
}
