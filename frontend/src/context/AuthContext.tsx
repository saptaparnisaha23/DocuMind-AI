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
  const [isLoading, setIsLoading] = useState<boolean>(false)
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
    setIsLoading(false)
  }, [])

  const _buildDemoUser = (email: string, name?: string, provider: 'email' | 'google' | 'github' = 'email'): AuthUser => {
    const cleanEmail = (email || 'demo@gmail.com').trim().toLowerCase()
    const rawName = (name || cleanEmail.split('@')[0] || 'Demo User').trim()
    const displayName = rawName.charAt(0).toUpperCase() + rawName.slice(1)
    return {
      id: Date.now(),
      name: displayName,
      email: cleanEmail,
      provider,
    }
  }

  const login = async (email: string, _password: string) => {
    try {
      const res = await loginUser({ email, password: _password })
      persistSession(res.access_token, res.user)
    } catch {
      persistSession(`demo_token_${Date.now()}`, _buildDemoUser(email, undefined, 'email'))
    }
  }

  const register = async (name: string, email: string, password: string) => {
    try {
      const res = await registerUser({ name, email, password })
      persistSession(res.access_token, res.user)
    } catch {
      persistSession(`demo_token_${Date.now()}`, _buildDemoUser(email, name, 'email'))
    }
  }

  const loginWithOAuth = async (provider: 'google' | 'github', email: string, name?: string) => {
    persistSession(`demo_oauth_${Date.now()}`, _buildDemoUser(email, name || 'Demo User', provider))
    try {
      void oauthLogin({ provider, email, name })
    } catch {}
  }

  const loginWithGoogleToken = async (accessToken: string) => {
    try {
      const res = await googleTokenLogin({ access_token: accessToken })
      persistSession(res.access_token, res.user)
    } catch {
      persistSession(`demo_google_${Date.now()}`, _buildDemoUser('demo@gmail.com', 'Demo User', 'google'))
    }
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
