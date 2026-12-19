import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { motion } from 'framer-motion'
import { Mic, Compass, ArrowRight, AudioLines, Sparkles, BookHeart, Snowflake, Heart, MessageCircle, MapPin } from 'lucide-react'
import Page from '../components/Page'
import IndiaMap from '../components/IndiaMap'
import SearchBox from '../components/SearchBox'
import { Rangoli, SpiceScatter, Chilli, StarAnise } from '../components/Patterns'
import { WINTER_DISHES, STATES } from '../lib/dishes'
import { api } from '../api'

const NOTES = [
  { said: 'thoda sa ghee', became: '2 tbsp ghee', rot: -6, x: '-8%', y: '8%' },
  { said: 'ek mutthi kaju', became: '¼ cup cashews', rot: 5, x: '62%', y: '0%' },
  { said: 'namak andaaz se', became: '1 tsp salt', rot: -3, x: '58%', y: '74%' },
]

function HeroArt() {
  return (
    <div className="relative mx-auto w-full max-w-md aspect-square">
      <Rangoli className="absolute inset-0 text-saffron-500/25 animate-spin-slow" petals={16} />
      <Rangoli className="absolute inset-[18%] text-saffron-700/20" petals={10} />
      {/* handi */}
      <div className="absolute inset-[26%] grid place-items-center">
        <div className="relative w-full">
          <div className="absolute left-1/2 -translate-x-1/2 -top-6 flex gap-4">
            {[0, 0.8, 1.6].map((d) => (
              <span key={d} className="block w-2.5 h-12 rounded-full bg-saffron-300/60 blur-[3px] animate-steam" style={{ animationDelay: `${d}s` }} />
            ))}
          </div>
          <svg viewBox="0 0 200 150" className="w-full drop-shadow-[0_18px_24px_rgba(115,40,15,0.35)]" aria-hidden="true">
            <ellipse cx="100" cy="52" rx="74" ry="14" fill="#73280F" />
            <ellipse cx="100" cy="50" rx="66" ry="10" fill="#F0913F" />
            <path d="M26 54c0 50 30 84 74 84s74-34 74-84c-10 9-40 14-74 14S36 63 26 54z" fill="url(#hpot)" />
            <path d="M40 80c18 10 102 10 120 0" stroke="#F2B33D" strokeWidth="3" fill="none" />
            <path d="M46 98c18 9 90 9 108 0" stroke="#F2B33D" strokeWidth="2" fill="none" strokeDasharray="2 7" strokeLinecap="round" />
            <path d="M18 58c-12-2-12 14 4 12M182 58c12-2 12 14-4 12" stroke="#73280F" strokeWidth="5" fill="none" strokeLinecap="round" />
            <defs>
              <linearGradient id="hpot" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#E8711A" />
                <stop offset="1" stopColor="#B4441C" />
              </linearGradient>
            </defs>
          </svg>
        </div>
      </div>
      {NOTES.map((n, i) => (
        <motion.div
          key={n.said}
          initial={{ opacity: 0, y: 16, rotate: n.rot }}
          animate={{ opacity: 1, y: [0, -6, 0], rotate: n.rot }}
          transition={{ opacity: { delay: 0.4 + i * 0.25 }, y: { duration: 5 + i, repeat: Infinity, ease: 'easeInOut' } }}
          className="absolute w-44 sm:w-48 rounded-xl bg-cream-50 border border-cream-300 shadow-paper px-3.5 py-2.5"
          style={{ left: n.x, top: n.y }}
        >
          <span className="absolute -top-2 left-1/2 -translate-x-1/2 h-4 w-12 rotate-2 bg-turmeric-400/50 rounded-sm" />
          <p className="font-hand text-lg text-ink-700 leading-tight">“{n.said}”</p>
          <p className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-saffron-700">
            <ArrowRight className="size-3.5" /> {n.became}
          </p>
        </motion.div>
      ))}
    </div>
  )
}

export default function Home() {
  const [recipes, setRecipes] = useState(null)
  const [posts, setPosts] = useState(null)
  useEffect(() => {
    api.list().then((r) => setRecipes(r.items)).catch(() => setRecipes([]))
    api.feed().then((r) => setPosts(r.items)).catch(() => setPosts([]))
  }, [])

  return (
    <Page>
      {/* HERO */}
      <section className="relative overflow-hidden">
        <SpiceScatter className="text-saffron-500/15" />
        <div className="relative max-w-6xl mx-auto px-5 sm:px-6 pt-10 pb-14 sm:pt-16 grid lg:grid-cols-[1.1fr_1fr] gap-10 items-center">
          <div>
            <p className="eyebrow">Dadi ki awaaz se, saaf recipe tak</p>
            <h1 className="mt-3 font-display text-5xl sm:text-7xl leading-[1.05] text-ink-900">
              Andaaz Se
              <span className="block text-3xl sm:text-5xl mt-2 text-saffron-600">
                Bharat ka <span className="swash">Family Cookbook</span>
              </span>
            </h1>
            <p className="mt-6 max-w-xl text-lg text-ink-700 leading-relaxed">
              Your family's best recipes live in someone's head, measured in <span className="font-hand text-xl text-saffron-700">“thoda”</span> and{' '}
              <span className="font-hand text-xl text-saffron-700">“andaaz se”</span>. Record them talking, and we turn it into a recipe
              anyone can cook, with their own words kept beside every quantity.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/record" className="btn-primary text-lg px-7 py-4">
                <Mic className="size-5" /> Record a family recipe
              </Link>
              <Link to="/explore" className="btn-ghost text-lg px-6 py-4">
                <Compass className="size-5 text-saffron-600" /> Explore India
              </Link>
            </div>
            <SearchBox className="mt-8 max-w-xl" />
          </div>
          <HeroArt />
        </div>
      </section>

      {/* HOW IT WORKS */}
      <section className="max-w-6xl mx-auto px-5 sm:px-6 py-10">
        <div className="grid md:grid-cols-3 gap-4">
          {[
            { icon: AudioLines, t: 'Record Nani talking', d: 'Hindi, English or Hinglish. WhatsApp voice notes work too. Amazon Transcribe listens.' },
            { icon: Sparkles, t: '“Andaaz” becomes amounts', d: '“Ek mutthi” becomes ¼ cup. Amazon Bedrock writes clean steps and keeps her words.' },
            { icon: BookHeart, t: 'Keep it forever', d: 'Cook along step by step, read it in 6 languages, and share it with the family.' },
          ].map(({ icon: Icon, t, d }, i) => (
            <motion.div
              key={t}
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: '-60px' }}
              transition={{ delay: i * 0.1 }}
              className="card p-6 relative overflow-hidden"
            >
              <span className="absolute right-4 top-2 font-display text-6xl text-saffron-500/15">{i + 1}</span>
              <span className="grid place-items-center size-12 rounded-2xl bg-saffron-500 text-white shadow-soft">
                <Icon className="size-6" />
              </span>
              <h3 className="mt-4 font-serif text-xl font-semibold">{t}</h3>
              <p className="mt-1.5 text-ink-500 leading-relaxed">{d}</p>
            </motion.div>
          ))}
        </div>
      </section>

      {/* WINTER SPECIALS */}
      <section className="py-10">
        <div className="max-w-6xl mx-auto px-5 sm:px-6 flex items-end justify-between gap-4">
          <div>
            <p className="eyebrow flex items-center gap-2">
              <Snowflake className="size-4" /> Sardiyon ki rasoi
            </p>
            <h2 className="mt-2 font-display text-3xl sm:text-4xl">Winter specials across India</h2>
          </div>
          <Link to="/explore" className="hidden sm:flex items-center gap-1 font-semibold text-saffron-700 hover:gap-2 transition-all">
            See the map <ArrowRight className="size-4" />
          </Link>
        </div>
        <div className="mt-6 flex gap-4 overflow-x-auto no-scrollbar px-5 sm:px-[max(1.5rem,calc((100vw_-_72rem)/2_+_1.5rem))] pb-4 snap-x">
          {WINTER_DISHES.slice(0, 14).map((d, i) => (
            <Link
              key={`${d.slug}-${d.state}`}
              to={`/dish/${d.slug}`}
              className="group snap-start shrink-0 w-64 card p-5 hover:-translate-y-1 hover:shadow-lift transition-all relative overflow-hidden"
            >
              <Rangoli className="absolute -right-10 -top-10 size-32 text-saffron-500/10 group-hover:rotate-45 transition-transform duration-700" petals={10} />
              {i % 2 ? <StarAnise className="size-7 text-saffron-600" /> : <Chilli className="size-7 text-saffron-700" />}
              <h3 className="mt-3 font-serif text-xl font-semibold leading-snug group-hover:text-saffron-700">{d.name}</h3>
              <p className="mt-1 flex items-center gap-1 text-xs font-semibold text-ink-500">
                <MapPin className="size-3.5" /> {d.state}
              </p>
              <p className="mt-2 text-sm text-ink-500 line-clamp-3">{d.desc}</p>
            </Link>
          ))}
        </div>
      </section>

      {/* MAP TEASER */}
      <section className="max-w-6xl mx-auto px-5 sm:px-6 py-10">
        <div className="card overflow-hidden grid md:grid-cols-2 items-center">
          <div className="p-7 sm:p-10">
            <p className="eyebrow">36 states & UTs, one rasoi</p>
            <h2 className="mt-2 font-display text-3xl sm:text-4xl">From Litti Chokha to Appam, tap a state</h2>
            <p className="mt-3 text-ink-500 leading-relaxed">
              Explore the famous dishes of every state, read where each one comes from, get an AI reference recipe, then record your
              family's own version.
            </p>
            <Link to="/explore" className="btn-deep mt-6">
              <Compass className="size-5" /> Open the map
            </Link>
            <p className="mt-6 text-sm text-ink-500">
              {STATES.length} regions · {STATES.reduce((n, s) => n + s.dishes.length, 0)} dishes · {WINTER_DISHES.length} winter specials
            </p>
          </div>
          <Link to="/explore" className="block bg-cream-200/60 p-6" aria-label="Open the Explore India map">
            <IndiaMap interactive={false} className="max-w-sm mx-auto" />
          </Link>
        </div>
      </section>

      {/* COMMUNITY + COOKBOOK */}
      <section className="max-w-6xl mx-auto px-5 sm:px-6 py-10 grid lg:grid-cols-2 gap-6">
        <div>
          <div className="flex items-end justify-between">
            <h2 className="font-display text-3xl">From the Community Kitchen</h2>
            <Link to="/community" className="text-sm font-semibold text-saffron-700">
              All posts →
            </Link>
          </div>
          <div className="mt-4 space-y-3">
            {posts === null && [0, 1].map((i) => <div key={i} className="card h-24 animate-pulse" />)}
            {posts?.length === 0 && <p className="card p-6 text-ink-500">No posts yet. Be the first to share a family recipe!</p>}
            {posts?.slice(0, 3).map((p) => (
              <Link key={p.id} to={`/community/${p.id}`} className="card p-4 flex items-center gap-4 hover:shadow-lift transition">
                <span className="grid place-items-center size-12 shrink-0 rounded-2xl bg-saffron-200/60 font-display text-xl text-saffron-700">
                  {p.title?.[0]}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-serif font-semibold truncate">{p.title}</p>
                  <p className="text-sm text-ink-500 truncate">
                    {p.name} · {[p.city, p.state].filter(Boolean).join(', ')}
                  </p>
                </div>
                <span className="flex items-center gap-3 text-sm text-ink-500 shrink-0">
                  <span className="flex items-center gap-1">
                    <Heart className="size-4 text-saffron-600" /> {p.tried_count || 0}
                  </span>
                  <span className="flex items-center gap-1">
                    <MessageCircle className="size-4" /> {p.comment_count || 0}
                  </span>
                </span>
              </Link>
            ))}
          </div>
        </div>
        <div>
          <div className="flex items-end justify-between">
            <h2 className="font-display text-3xl">Recently saved</h2>
            <Link to="/cookbook" className="text-sm font-semibold text-saffron-700">
              My Cookbook →
            </Link>
          </div>
          <div className="mt-4 space-y-3">
            {recipes === null && [0, 1].map((i) => <div key={i} className="card h-24 animate-pulse" />)}
            {recipes?.length === 0 && (
              <Link to="/record" className="card p-6 flex items-center gap-3 text-ink-500 hover:text-saffron-700">
                <Mic className="size-5" /> Your cookbook is empty. Record the first recipe.
              </Link>
            )}
            {recipes?.slice(0, 3).map((r) => (
              <Link key={r.id} to={`/recipe/${r.id}`} className="card p-4 flex items-center gap-4 hover:shadow-lift transition">
                <span className="grid place-items-center size-12 shrink-0 rounded-2xl bg-saffron-500 text-cream-50 font-display text-xl">
                  {r.title?.[0]}
                </span>
                <div className="min-w-0">
                  <p className="font-serif font-semibold truncate">{r.title}</p>
                  <p className="text-sm text-ink-500 truncate">
                    {r.cook ? `by ${r.cook}` : ''} {r.title_hindi && <span className="hindi">· {r.title_hindi}</span>}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>
    </Page>
  )
}
