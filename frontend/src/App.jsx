import { lazy, Suspense, useEffect } from 'react'
import { Routes, Route, useLocation, useNavigate, Link } from 'react-router'
import { AnimatePresence } from 'framer-motion'
import { Loader2 } from 'lucide-react'
import Layout from './components/Layout'
import Page from './components/Page'
import Home from './pages/Home'

const Explore = lazy(() => import('./pages/Explore'))
const Dish = lazy(() => import('./pages/Dish'))
const Record = lazy(() => import('./pages/Record'))
const Recipe = lazy(() => import('./pages/Recipe'))
const CookMode = lazy(() => import('./pages/CookMode'))
const Cookbook = lazy(() => import('./pages/Cookbook'))
const Community = lazy(() => import('./pages/Community'))
const Post = lazy(() => import('./pages/Post'))
const Login = lazy(() => import('./pages/Auth').then((m) => ({ default: m.Login })))
const Signup = lazy(() => import('./pages/Auth').then((m) => ({ default: m.Signup })))
const Verify = lazy(() => import('./pages/Auth').then((m) => ({ default: m.Verify })))
const Forgot = lazy(() => import('./pages/Auth').then((m) => ({ default: m.Forgot })))
const Profile = lazy(() => import('./pages/Profile'))
const EditProfile = lazy(() => import('./pages/EditProfile'))
const FollowList = lazy(() => import('./pages/FollowList'))

function Loading() {
  return (
    <div className="flex-1 grid place-items-center py-32 text-ink-500">
      <Loader2 className="size-8 animate-spin text-saffron-500" />
    </div>
  )
}

function NotFound() {
  return (
    <Page title="Not found" className="max-w-xl mx-auto px-5 py-24 text-center">
      <p className="font-display text-6xl text-saffron-500">404</p>
      <h1 className="mt-3 font-serif text-2xl">This page isn't on the menu.</h1>
      <Link to="/" className="btn-primary mt-6">
        Back to the kitchen
      </Link>
    </Page>
  )
}

export default function App() {
  const location = useLocation()
  const navigate = useNavigate()

  // Old share links (?r=<id>) -> /recipe/<id>
  useEffect(() => {
    const r = new URLSearchParams(location.search).get('r')
    if (r && location.pathname === '/') navigate(`/recipe/${r}`, { replace: true })
  }, [location, navigate])

  useEffect(() => {
    window.scrollTo({ top: 0 })
  }, [location.pathname])

  const isCook = location.pathname.endsWith('/cook')

  const routes = (
    <Suspense fallback={<Loading />}>
      <AnimatePresence mode="wait">
        <Routes location={location} key={location.pathname}>
          <Route path="/" element={<Home />} />
          <Route path="/explore" element={<Explore />} />
          <Route path="/explore/:stateSlug" element={<Explore />} />
          <Route path="/dish/:slug" element={<Dish />} />
          <Route path="/dish/:slug/cook" element={<CookMode kind="dish" />} />
          <Route path="/record" element={<Record />} />
          <Route path="/recipe/:id" element={<Recipe />} />
          <Route path="/recipe/:id/cook" element={<CookMode kind="recipe" />} />
          <Route path="/cookbook" element={<Cookbook />} />
          <Route path="/community" element={<Community />} />
          <Route path="/community/:postId" element={<Post />} />
          <Route path="/login" element={<Login />} />
          <Route path="/signup" element={<Signup />} />
          <Route path="/verify" element={<Verify />} />
          <Route path="/forgot" element={<Forgot />} />
          <Route path="/u/:username" element={<Profile />} />
          <Route path="/u/:username/followers" element={<FollowList kind="followers" />} />
          <Route path="/u/:username/following" element={<FollowList kind="following" />} />
          <Route path="/settings/profile" element={<EditProfile />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </AnimatePresence>
    </Suspense>
  )

  return isCook ? routes : <Layout>{routes}</Layout>
}
