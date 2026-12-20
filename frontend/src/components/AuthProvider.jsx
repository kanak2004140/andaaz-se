import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import * as cognito from '../lib/auth'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null) // { username, email } | null (guest)
  const [ready, setReady] = useState(false)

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

  const value = useMemo(() => ({ user, ready, signIn, signOut, enabled: cognito.authEnabled }), [user, ready, signIn, signOut])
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
