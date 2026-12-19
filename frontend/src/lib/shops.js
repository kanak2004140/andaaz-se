// Plain search links only; no affiliate tracking or scraping.
const clean = (name) =>
  name
    .replace(/\(.*?\)/g, '')
    .split(/,| or | for /i)[0]
    .replace(/\b(fresh|chopped|grated|finely|roughly|sliced|crushed|to taste|optional)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim()

export const SHOPS = [
  { key: 'zepto', name: 'Zepto', color: '#5B1E9F', url: (q) => `https://www.zeptonow.com/search?query=${q}` },
  { key: 'blinkit', name: 'Blinkit', color: '#0C831F', url: (q) => `https://blinkit.com/s/?q=${q}` },
  { key: 'bigbasket', name: 'BigBasket', color: '#84C225', url: (q) => `https://www.bigbasket.com/ps/?q=${q}` },
  { key: 'flipkart', name: 'Flipkart', color: '#2874F0', url: (q) => `https://www.flipkart.com/search?q=${q}&marketplace=GROCERY` },
  { key: 'amazon', name: 'Amazon Fresh', color: '#E47911', url: (q) => `https://www.amazon.in/s?k=${q}&i=nowstore` },
]

export const shopLink = (shop, ingredient) => shop.url(encodeURIComponent(clean(ingredient) || ingredient))
export const searchTerm = clean
