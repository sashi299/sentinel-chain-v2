import React from 'react'
import { Link, Navigate } from 'react-router-dom'
import { ShieldAlert } from 'lucide-react'
import { normalizeRole, useAuth } from '../../context/AuthContext'

export default function ProtectedRoute({ children, role, roles }) {
  const auth = useAuth()

  if (auth?.loading) {
    return (
      <div className="py-16 text-center text-sm text-slate-600" role="status" aria-live="polite">
        Checking session permissions...
      </div>
    )
  }

  if (!auth?.isAuthenticated) {
    return <Navigate to="/login" replace />
  }

  const allowed = roles ? roles.map(normalizeRole) : role ? [normalizeRole(role)] : null
  if (allowed && !allowed.includes(auth.canonicalRole)) {
    const ownPath =
      auth.canonicalRole === 'citizen'
        ? '/wallet'
        : auth.canonicalRole === 'issuer'
          ? '/issuer'
          : auth.canonicalRole === 'verifier'
            ? '/verifier'
            : auth.canonicalRole === 'platform_admin'
              ? '/admin'
              : '/'

    return (
      <div className="max-w-lg mx-auto mt-12 bg-white border border-slate-200 rounded-2xl p-8 text-center shadow-sm">
        <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center mx-auto mb-4">
          <ShieldAlert className="w-6 h-6" />
        </div>
        <h1 className="text-xl font-bold text-slate-900">Role-Isolated Workspace</h1>
        <p className="text-sm text-slate-600 mt-2">
          You are currently signed in as <span className="font-semibold">{auth.canonicalRole || 'unknown'}</span>. This page belongs to <span className="font-semibold">{allowed.join(' / ')}</span>.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={auth.logout}
            className="px-5 py-2.5 rounded-lg bg-[#0D9488] text-white text-sm font-bold hover:bg-teal-700 transition-colors"
          >
            Switch Account
          </button>
          <Link to={ownPath} className="px-5 py-2.5 rounded-lg bg-[#0F172A] text-white text-sm font-semibold hover:bg-[#1E3A5F] transition-colors">
            Open My Workspace
          </Link>
        </div>
      </div>
    )
  }

  return children
}
