import React, { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Shield, AlertCircle } from 'lucide-react'
import { login as apiLogin } from '../services/authService'
import { normalizeRole, useAuth } from '../context/AuthContext'

function destForRole(role) {
  const r = normalizeRole(role)
  if (r === 'citizen') return '/wallet'
  if (r === 'issuer') return '/issuer'
  if (r === 'verifier') return '/verifier'
  if (r === 'platform_admin') return '/admin'
  return '/'
}

export default function LoginPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const auth = useAuth()
  const navigate = useNavigate()

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setSubmitting(true)
    try {
      const { data } = await apiLogin({ email: email.trim(), password })
      auth.login(data.access_token, data.user)
      navigate(destForRole(data.user?.canonical_role || data.user?.role))
    } catch (err) {
      const msg =
        err.response?.data?.error?.message ||
        err.response?.data?.detail ||
        'Sign-in failed. Check your credentials and confirm the backend API is running on port 8000.'
      setError(msg)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="max-w-md mx-auto mt-8 mb-16">
      <div className="bg-white border border-slate-200 rounded-2xl p-8 shadow-sm space-y-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-[#0F172A] text-white flex items-center justify-center">
            <Shield className="w-5 h-5 text-teal-300" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-[#0F172A]">Sign in to Sentinel Chain</h1>
            <p className="text-xs text-slate-500">Sign in to access your role-specific workspace</p>
          </div>
        </div>

        {error && (
          <div role="alert" className="flex items-start gap-2.5 p-3 rounded-lg bg-red-50 border border-red-200 text-red-800 text-sm">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="login-email" className="block text-sm font-medium text-slate-700 mb-1">
              Email address
            </label>
            <input
              id="login-email"
              type="email"
              required
              autoComplete="email"
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#0D9488]"
              placeholder="name@example.org"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <div>
            <label htmlFor="login-password" className="block text-sm font-medium text-slate-700 mb-1">
              Password
            </label>
            <input
              id="login-password"
              type="password"
              required
              autoComplete="current-password"
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#0D9488]"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 px-4 rounded-lg bg-[#0F172A] text-white text-sm font-semibold hover:bg-[#1E3A5F] disabled:opacity-60 transition-colors"
          >
            {submitting ? 'Signing in...' : 'Sign In'}
          </button>
        </form>

        <p className="text-sm text-center text-slate-600">
          Need an account?{' '}
          <Link to="/register" className="text-[#0D9488] font-semibold hover:underline">
            Register
          </Link>
        </p>

        <div className="pt-3 border-t border-slate-100 space-y-2">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Quick-Fill Role Email</p>
          <div className="flex flex-wrap gap-1.5">
            {[
              ['Citizen', 'citizen@sentinel.demo'],
              ['Issuer', 'issuer@sentinel.demo'],
              ['Verifier', 'verifier@sentinel.demo'],
              ['Admin', 'admin@sentinel.demo'],
            ].map(([label, mail]) => (
              <button
                key={mail}
                type="button"
                onClick={() => setEmail(mail)}
                className="px-2.5 py-1 rounded-md border border-slate-200 bg-slate-50 text-xs font-medium text-slate-700 hover:border-[#0D9488] hover:text-[#0D9488]"
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
