// Scale free-text quantities like "1½ tsp", "3/4 cup (180 ml)", "150–200 g", "2-3 green chillies".
const FRAC = { '¼': 0.25, '½': 0.5, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3, '⅛': 0.125 }
const NUM = /(\d+(?:\.\d+)?\s*[¼½¾⅓⅔⅛]|\d+\s+\d+\/\d+|\d+\/\d+|\d+(?:\.\d+)?|[¼½¾⅓⅔⅛])/g

function parse(tok) {
  tok = tok.trim()
  const mixed = tok.match(/^(\d+)\s+(\d+)\/(\d+)$/)
  if (mixed) return +mixed[1] + mixed[2] / mixed[3]
  const frac = tok.match(/^(\d+)\/(\d+)$/)
  if (frac) return frac[1] / frac[2]
  const uni = tok.match(/^(\d+(?:\.\d+)?)?\s*([¼½¾⅓⅔⅛])$/)
  if (uni) return (uni[1] ? +uni[1] : 0) + FRAC[uni[2]]
  return parseFloat(tok)
}

function fmt(n) {
  if (n >= 20) return String(Math.round(n / 5) * 5)
  if (n >= 5) return String(Math.round(n))
  const whole = Math.floor(n)
  const rest = n - whole
  const options = [[0, ''], [0.25, '¼'], [1 / 3, '⅓'], [0.5, '½'], [2 / 3, '⅔'], [0.75, '¾'], [1, '']]
  let best = options[0]
  for (const o of options) if (Math.abs(rest - o[0]) < Math.abs(rest - best[0])) best = o
  const w = best[0] === 1 ? whole + 1 : whole
  if (!w && !best[1]) return '¼'
  return `${w || ''}${best[1]}`
}

export function scaleQuantity(q = '', factor = 1) {
  if (!q || factor === 1) return q
  // Do not scale things like "a pinch", "to taste" (no digits), or temperatures/times.
  return q.replace(NUM, (m, _g, offset, whole) => {
    const after = whole.slice(offset + m.length, offset + m.length + 8).toLowerCase()
    if (/^\s*(°|min|hour|hr|sec|whistle|inch)/.test(after)) return m
    const v = parse(m)
    return Number.isFinite(v) ? fmt(v * factor) : m
  })
}

export function baseServings(servings = '') {
  const m = String(servings).match(/\d+/)
  return m ? Math.max(1, Math.min(50, +m[0])) : 4
}
