import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import * as cognito from '../lib/auth'
import { api } from '../api'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null) // { username, email } | null (guest)
  const [ready, setReady] = useState(false)
  const [profile, setProfile] = useState(null) // public profile of the logged-in user (display name, avatar)

  const refreshProfile = useCallback(() => api.me().then((r) => setProfile(r.profile)).catch(() => {}), [])
  useEffect(() => {
    if (user) refreshProfile()
    else setProfile(null)
  }, [user, refreshProfile])

  useEffect(() => {
    cognito
      .currentSession()
      .then((s) => setUser(s ? { username: s.username, email: s.email } : null))
      .finally(() => setReady(true))
  }, [])

  const signIn = useCallback(async (login, password) => {
    const s = await cognito.signIn(login, password)
    setUser({ username: s.username, email: s.email })
    return s
  }, [])

  const signOut = useCallback(() => {
    cognito.signOut()
    setUser(null)
  }, [])

  const value = useMemo(
    () => ({ user, ready, signIn, signOut, profile, setProfile, refreshProfile, enabled: cognito.authEnabled }),
    [user, ready, signIn, signOut, profile, refreshProfile],
  )
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  return useContext(AuthContext)
}

/** Returns a function that sends guests to /login (and back here afterwards). Returns true if logged in. */
export function useRequireLogin() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  return useCallback(() => {
    if (user) return true
    navigate(`/login?next=${encodeURIComponent(location.pathname + location.search)}`)
    return false
  }, [user, navigate, location])
}
