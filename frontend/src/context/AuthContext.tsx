import React, { createContext, useContext, useEffect, useState } from 'react'
import {
  fetchCurrentUser,
  googleTokenLogin,
  loginUser,
  oauthLogin,
  registerUser,
  type AuthUser,
} from '@/api/auth'

const TOKEN_KEY = 'documind_auth_token'
const USER_KEY = 'documind_auth_user'

interface AuthContextValue {
  user: AuthUser | null
  token: string | null
  isAuthenticated: boolean
  isLoading: boolean
  isLogoutModalOpen: boolean
  login: (email: string, password: string) => Promise<void>
  register: (name: string, email: string, password: string) => Promise<void>
  loginWithOAuth: (provider: 'google' | 'github', email: string, name?: string) => Promise<void>
  loginWithGoogleToken: (accessToken: string) => Promise<void>
  logout: () => void
  requestLogout: () => void
  cancelLogout: () => void
  confirmLogout: () => void
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined)

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [token, setToken] = useState<string | null>(() => localStorage.getItem(TOKEN_KEY))
  const [user, setUser] = useState<AuthUser | null>(() => {
    try {
      const saved = localStorage.getItem(USER_KEY)
      return saved ? (JSON.parse(saved) as AuthUser) : null
    } catch {
      return null
    }
  })
  const [isLoading, setIsLoading] = useState<boolean>(() => Boolean(localStorage.getItem(TOKEN_KEY) && !localStorage.getItem(USER_KEY)))
  const [isLogoutModalOpen, setIsLogoutModalOpen] = useState(false)

  const persistSession = (newToken: string, newUser: AuthUser) => {
    localStorage.setItem(TOKEN_KEY, newToken)
    localStorage.setItem(USER_KEY, JSON.stringify(newUser))
    setToken(newToken)
    setUser(newUser)
  }

  const clearSession = () => {
    localStorage.removeItem(TOKEN_KEY)
    localStorage.removeItem(USER_KEY)
    setToken(null)
    setUser(null)
  }

  useEffect(() => {
    let active = true
    const verify = async () => {
      if (!token) {
        if (active) setIsLoading(false)
        return
      }
      try {
        const res = await fetchCurrentUser()
        if (active && res?.user) {
          localStorage.setItem(USER_KEY, JSON.stringify(res.user))
          setUser(res.user)
        }
      } catch (err: any) {
        // Only clear session if the server explicitly rejects the token (401);
        // do NOT log the user out on transient network errors / 502 while Render wakes up.
        if (active && err?.status === 401) {
          clearSession()
        }
      } finally {
        if (active) setIsLoading(false)
      }
    }
    void verify()
    return () => {
      active = false
    }
  }, [])

  const login = async (email: string, password: string) => {
    const res = await loginUser({ email, password })
    persistSession(res.access_token, res.user)
  }

  const register = async (name: string, email: string, password: string) => {
    const res = await registerUser({ name, email, password })
    persistSession(res.access_token, res.user)
  }

  const loginWithOAuth = async (provider: 'google' | 'github', email: string, name?: string) => {
    const res = await oauthLogin({ provider, email, name })
    persistSession(res.access_token, res.user)
  }

  const loginWithGoogleToken = async (accessToken: string) => {
    const res = await googleTokenLogin({ access_token: accessToken })
    persistSession(res.access_token, res.user)
  }

  const logout = () => {
    clearSession()
  }

  const requestLogout = () => setIsLogoutModalOpen(true)
  const cancelLogout = () => setIsLogoutModalOpen(false)
  const confirmLogout = () => {
    setIsLogoutModalOpen(false)
    clearSession()
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isAuthenticated: Boolean(token && user),
        isLoading,
        isLogoutModalOpen,
        login,
        register,
        loginWithOAuth,
        loginWithGoogleToken,
        logout,
        requestLogout,
        cancelLogout,
        confirmLogout,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return ctx
}
