import React from 'react'
import { Link, useLocation } from 'react-router-dom'
import {
  Home,
  Building2,
  Wallet,
  ShieldCheck,
  Bot,
  Settings2,
  Shield,
  User,
  X,
  Sparkles,
  LogIn,
  Scale,
} from 'lucide-react'
import { useAuth } from '../../context/AuthContext'

function getNavForRole(isAuthenticated, role) {
  if (!isAuthenticated) {
    return [
      { path: '/', label: 'Dashboard', icon: Home },
      { path: '/verify', label: 'Verify & Scan QR', icon: ShieldCheck },
      { path: '/fraud', label: 'AI Fraud Check', icon: Sparkles },
      { path: '/login', label: 'Sign In', icon: LogIn },
    ]
  }
  if (role === 'citizen') {
    return [
      { path: '/wallet', label: 'My Wallet', icon: Wallet },
      { path: '/verify', label: 'Verify & Scan QR', icon: ShieldCheck },
      { path: '/fraud', label: 'AI Fraud Check', icon: Sparkles },
      { path: '/assistant', label: 'AI Checklist', icon: Bot },
      { path: '/privacy', label: 'India Privacy & Acts', icon: Scale },
    ]
  }
  if (role === 'issuer') {
    return [
      { path: '/issuer', label: 'Issuer Console', icon: Building2 },
      { path: '/verify', label: 'Verify & Scan QR', icon: ShieldCheck },
      { path: '/fraud', label: 'AI Fraud Check', icon: Sparkles },
      { path: '/privacy', label: 'India Privacy & Acts', icon: Scale },
    ]
  }
  if (role === 'verifier') {
    return [
      { path: '/verifier', label: 'Verifier Console', icon: ShieldCheck },
      { path: '/verify', label: 'Verify & Scan QR', icon: ShieldCheck },
      { path: '/fraud', label: 'AI Fraud Check', icon: Sparkles },
      { path: '/privacy', label: 'India Privacy & Acts', icon: Scale },
    ]
  }
  if (role === 'platform_admin') {
    return [
      { path: '/admin', label: 'Admin Console', icon: Settings2 },
      { path: '/verify', label: 'Verify & Scan QR', icon: ShieldCheck },
      { path: '/fraud', label: 'AI Fraud Check', icon: Sparkles },
      { path: '/privacy', label: 'India Privacy & Acts', icon: Scale },
    ]
  }
  return [
    { path: '/', label: 'Dashboard', icon: Home },
    { path: '/verify', label: 'Verify & Scan QR', icon: ShieldCheck },
  ]
}

const ROLE_SUBTITLE = {
  citizen: 'Citizen Wallet',
  issuer: 'Issuer Portal',
  verifier: 'Verifier Portal',
  platform_admin: 'Admin Portal',
}

export default function Sidebar({ isOpen = false, onClose = () => {} }) {
  const location = useLocation()
  const auth = useAuth()
  const isAuthenticated = Boolean(auth?.isAuthenticated)
  const role = auth?.canonicalRole
  const navItems = getNavForRole(isAuthenticated, role)
  const homeHref = !isAuthenticated
    ? '/'
    : role === 'citizen'
      ? '/wallet'
      : role === 'issuer'
        ? '/issuer'
        : role === 'verifier'
          ? '/verifier'
          : role === 'platform_admin'
            ? '/admin'
            : '/'

  const isActive = (path) => {
    if (path === '/') return location.pathname === '/'
    return location.pathname === path || location.pathname.startsWith(path + '/')
  }

  const SidebarContent = () => (
    <div className="w-64 h-full flex flex-col bg-[#0F172A] text-slate-200 border-r border-slate-800">
      <div className="flex items-center px-5 h-[68px] border-b border-slate-800 shrink-0 gap-2.5">
        <div className="w-8 h-8 rounded-lg bg-[#0D9488] flex items-center justify-center shrink-0">
          <Shield className="w-4 h-4 text-white" />
        </div>
        <Link to={homeHref} onClick={onClose} className="min-w-0">
          <div className="text-sm font-extrabold tracking-tight text-white leading-none">SENTINEL CHAIN</div>
          <div className="text-[10px] text-teal-300 font-medium mt-1 truncate">
            {isAuthenticated ? (ROLE_SUBTITLE[role] || 'Verified Portal') : 'Quantum-Safe Credentials'}
          </div>
        </Link>
      </div>

      <nav className="flex-1 p-3 space-y-1 overflow-y-auto" aria-label="Main navigation">
        {navItems.map((item) => {
          const Icon = item.icon
          const active = isActive(item.path)
          return (
            <Link
              key={item.path}
              to={item.path}
              onClick={onClose}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                active
                  ? 'bg-[#0D9488] text-white'
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{item.label}</span>
            </Link>
          )
        })}
      </nav>

      <div className="p-3.5 border-t border-slate-800">
        {isAuthenticated ? (
          <div className="flex items-center gap-2.5 px-1.5 py-1">
            <div className="w-8 h-8 rounded-full bg-slate-700 flex items-center justify-center shrink-0">
              <User className="w-4 h-4 text-slate-200" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-white truncate">{auth.user?.name || 'User'}</p>
              <p className="text-[10px] text-teal-300 uppercase tracking-wider font-bold">{role || 'member'}</p>
            </div>
          </div>
        ) : (
          <p className="text-[11px] text-slate-400 px-1 leading-snug">
            Share Proof, Not Your PDF
          </p>
        )}
      </div>
    </div>
  )

  return (
    <>
      <aside className="hidden lg:block fixed top-0 left-0 bottom-0 w-64 z-50">
        <SidebarContent />
      </aside>

      {isOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm" onClick={onClose} aria-hidden="true" />
          <aside className="relative w-64 h-full shadow-2xl">
            <button
              aria-label="Close navigation"
              onClick={onClose}
              className="absolute top-4 right-3 p-1.5 text-slate-300 hover:bg-slate-800 rounded-lg z-10"
            >
              <X className="w-5 h-5" />
            </button>
            <SidebarContent />
          </aside>
        </div>
      )}
    </>
  )
}
