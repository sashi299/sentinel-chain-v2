import React, { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Shield, AlertCircle } from 'lucide-react'
import { register as apiRegister } from '../services/authService'
import { normalizeRole, useAuth } from '../context/AuthContext'

export default function RegisterPage() {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState('citizen')
  const [organizationName, setOrganizationName] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const auth = useAuth()
  const navigate = useNavigate()

  const needsOrg = role === 'issuer' || role === 'verifier'

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setSubmitting(true)
    try {
      const payload = {
        name: name.trim(),
        email: email.trim(),
        password,
        role,
        organization_name: needsOrg ? organizationName.trim() : undefined,
        institution_name: needsOrg ? organizationName.trim() : undefined,
      }
      const { data } = await apiRegister(payload)
      auth.login(data.access_token, data.user)
      const r = normalizeRole(data.user?.canonical_role || data.user?.role)
      navigate(r === 'citizen' ? '/wallet' : r === 'issuer' ? '/issuer' : r === 'verifier' ? '/verifier' : '/')
    } catch (err) {
      const msg =
        err.response?.data?.error?.message ||
        err.response?.data?.detail ||
        'Registration failed. Ensure the backend API is running on port 8000.'
      setError(msg)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="max-w-md mx-auto mt-6 mb-16">
      <div className="bg-white border border-slate-200 rounded-2xl p-8 shadow-sm space-y-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-[#0F172A] text-white flex items-center justify-center">
            <Shield className="w-5 h-5 text-teal-300" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-[#0F172A]">Create Account</h1>
            <p className="text-xs text-slate-500">Create your Citizen, Issuer, or Verifier account</p>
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
            <label htmlFor="reg-name" className="block text-sm font-medium text-slate-700 mb-1">Full name</label>
            <input
              id="reg-name"
              type="text"
              required
              minLength={2}
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>

          <div>
            <label htmlFor="reg-email" className="block text-sm font-medium text-slate-700 mb-1">Email address</label>
            <input
              id="reg-email"
              type="email"
              required
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <div>
            <label htmlFor="reg-password" className="block text-sm font-medium text-slate-700 mb-1">Password (min 8 chars)</label>
            <input
              id="reg-password"
              type="password"
              required
              minLength={8}
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>

          <div>
            <label htmlFor="reg-role" className="block text-sm font-medium text-slate-700 mb-1">Account role</label>
            <select
              id="reg-role"
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm bg-white"
              value={role}
              onChange={(e) => setRole(e.target.value)}
            >
              <option value="citizen">Citizen / Holder</option>
              <option value="issuer">Issuer Institution (requires admin approval)</option>
              <option value="verifier">Verifier Organization (requires admin approval)</option>
            </select>
          </div>

          {needsOrg && (
            <div>
              <label htmlFor="reg-org" className="block text-sm font-medium text-slate-700 mb-1">Organization name</label>
              <input
                id="reg-org"
                type="text"
                required
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm"
                placeholder="Example University"
                value={organizationName}
                onChange={(e) => setOrganizationName(e.target.value)}
              />
              <p className="text-xs text-slate-500 mt-1">
                New organizations start in <strong>pending</strong> status until activated by a Platform Admin.
              </p>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 px-4 rounded-lg bg-[#0F172A] text-white text-sm font-semibold hover:bg-[#1E3A5F] disabled:opacity-60 transition-colors"
          >
            {submitting ? 'Creating account...' : 'Create Account'}
          </button>
        </form>

        <p className="text-sm text-center text-slate-600">
          Already registered?{' '}
          <Link to="/login" className="text-[#0D9488] font-semibold hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  )
}
