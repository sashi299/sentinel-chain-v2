import React, { createContext, useContext, useEffect, useState } from 'react'
import { authAPI } from '../services/api'
import { isFirebaseMode } from '../services/firebaseClient'

const AuthContext = createContext(null)

export const ROLE_ALIASES = {
  learner: 'citizen',
  citizen: 'citizen',
  institute: 'issuer',
  issuer: 'issuer',
  verifier: 'verifier',
  platform_admin: 'platform_admin',
}

export function normalizeRole(role) {
  return ROLE_ALIASES[role] || role || null
}

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null)
  const [token, setToken] = useState(() => localStorage.getItem('token'))
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    async function load() {
      const saved = localStorage.getItem('token')
      if (!saved || saved === 'demo-token') {
        if (saved === 'demo-token') localStorage.removeItem('token')
        setUser(null)
        setToken(null)
        setLoading(false)
        return
      }
      try {
        const { data } = await authAPI.get('/api/auth/me')
        setUser(data?.user || data)
      } catch (e) {
        setUser(null)
        setToken(null)
        localStorage.removeItem('token')
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [])

  const login = (tokenValue, userData) => {
    localStorage.setItem('token', tokenValue)
    localStorage.removeItem('demoMode')
    setToken(tokenValue)
    setUser(userData)
  }

  const logout = async () => {
    try {
      if (isFirebaseMode()) {
        await authAPI.post('/api/auth/logout')
      }
    } catch {
      // Ignore logout API error and clear local state anyway
    }
    localStorage.removeItem('token')
    localStorage.removeItem('demoMode')
    localStorage.removeItem('demoFormData')
    setToken(null)
    setUser(null)
    window.location.href = '/login'
  }

  const canonicalRole = normalizeRole(user?.canonical_role || user?.role)

  const value = {
    user,
    token,
    loading,
    login,
    logout,
    isAuthenticated: !!user,
    role: user?.role || null,
    canonicalRole,
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export const useAuth = () => useContext(AuthContext)
