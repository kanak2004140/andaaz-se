// Renders the app icon and splash PNGs from the site logo; run: node assets/make-icons.mjs && npx capacitor-assets generate --android
import sharp from 'sharp'
import { fileURLToPath } from 'node:url'

const SAFFRON = '#E8711A', CREAM = '#FFF6EC', RUST = '#B4441C'
const bowl = `<path d="M16 33h32a16 16 0 0 1-32 0z" fill="${CREAM}"/>
<path d="M24 14c-3 4 3 6 0 10M32 12c-3 4 3 6 0 10M40 14c-3 4 3 6 0 10" stroke="${CREAM}" stroke-width="3" fill="none" stroke-linecap="round"/>
<circle cx="32" cy="38" r="3" fill="${RUST}"/>`
// Adaptive icons crop to the centre ~66%, so the logo is scaled to sit inside that zone.
const logo = (size, scale) => `<g transform="translate(${size / 2} ${size / 2}) scale(${scale}) translate(-32 -31)">${bowl}</g>`
const svg = (size, body) => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">${body}</svg>`

const files = {
  'icon-background.png': svg(1024, `<rect width="1024" height="1024" fill="${SAFFRON}"/>`),
  'icon-foreground.png': svg(1024, logo(1024, 13)),
  'icon-only.png': svg(1024, `<rect width="1024" height="1024" fill="${SAFFRON}"/>${logo(1024, 17)}`),
  'splash.png': svg(2732, `<rect width="2732" height="2732" fill="${CREAM}"/><circle cx="1366" cy="1366" r="420" fill="${SAFFRON}"/>${logo(2732, 22)}`),
  'splash-dark.png': svg(2732, `<rect width="2732" height="2732" fill="#2B1D12"/><circle cx="1366" cy="1366" r="420" fill="${SAFFRON}"/>${logo(2732, 22)}`),
}
for (const [name, s] of Object.entries(files)) await sharp(Buffer.from(s)).png().toFile(fileURLToPath(new URL(name, import.meta.url)))
