import React, { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import {
  LayoutDashboard,
  Building2,
  Wallet,
  ShieldCheck,
  PlayCircle,
  ChevronDown,
  ChevronRight,
  Bot,
  AlertTriangle,
  Settings2,
  BarChart3,
  Layers,
  Shield,
  User,
  X,
} from 'lucide-react'
import { useAuth } from '../../context/AuthContext'

const MAIN_NAV = [
  { path: '/', label: 'Dashboard', icon: LayoutDashboard },
  { path: '/issuer', label: 'Issuer', icon: Building2 },
  { path: '/wallet', label: 'My Wallet', icon: Wallet },
  { path: '/verify', label: 'Verify', icon: ShieldCheck },
  { path: '/demo', label: 'Guided Demo', icon: PlayCircle, highlight: true },
]

const ADVANCED_NAV = [
  { path: '/assistant', label: 'AI Checklist Assistant', icon: Bot },
  { path: '/fraud', label: 'AI PDF Risk Check', icon: AlertTriangle },
  { path: '/admin', label: 'Admin Health & Audit', icon: Settings2 },
  { path: '/dashboard', label: 'Analytics Preview', icon: BarChart3 },
  { path: '/roadmap', label: 'Scope & Roadmap', icon: Layers },
]

export default function Sidebar({ isOpen = false, onClose = () => {} }) {
  const location = useLocation()
  const auth = useAuth()
  const role = auth?.canonicalRole
  const isAdvancedRoute = ADVANCED_NAV.some((i) => location.pathname.startsWith(i.path))
  const [advOpen, setAdvOpen] = useState(isAdvancedRoute)

  const isActive = (path) => {
    if (path === '/') return location.pathname === '/'
    if (path === '/verify') return location.pathname === '/verify' || location.pathname === '/verifier'
    return location.pathname.startsWith(path)
  }

  const SidebarContent = () => (
    <div className="w-64 h-full flex flex-col bg-[#0F172A] text-slate-200 border-r border-slate-800">
      <div className="flex items-center px-5 h-[68px] border-b border-slate-800 shrink-0 gap-2.5">
        <div className="w-8 h-8 rounded-lg bg-[#0D9488] flex items-center justify-center shrink-0">
          <Shield className="w-4 h-4 text-white" />
        </div>
        <Link to="/" onClick={onClose} className="min-w-0">
          <div className="text-sm font-extrabold tracking-tight text-white leading-none">SENTINEL CHAIN</div>
          <div className="text-[10px] text-teal-300 font-medium mt-1 truncate">Digital Trust Platform</div>
        </Link>
      </div>

      <nav className="flex-1 p-3 space-y-1 overflow-y-auto" aria-label="Main navigation">
        {MAIN_NAV.map((item) => {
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
                  : item.highlight
                    ? 'bg-teal-950/60 text-teal-200 border border-teal-800/70 hover:bg-teal-900/60'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{item.label}</span>
            </Link>
          )
        })}

        <div className="pt-4 mt-4 border-t border-slate-800">
          <button
            type="button"
            onClick={() => setAdvOpen((v) => !v)}
            className="w-full flex items-center justify-between px-3 py-2 text-[11px] font-bold uppercase tracking-wider text-slate-400 hover:text-slate-200 rounded-lg"
            aria-expanded={advOpen}
          >
            <span>Advanced Capabilities</span>
            {advOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
          </button>

          {advOpen && (
            <div className="mt-1 space-y-0.5">
              {ADVANCED_NAV.map((item) => {
                const Icon = item.icon
                const active = location.pathname.startsWith(item.path)
                return (
                  <Link
                    key={item.path}
                    to={item.path}
                    onClick={onClose}
                    className={`w-full flex items-center gap-2.5 px-3.5 py-2 rounded-lg text-xs font-medium transition-colors ${
                      active ? 'bg-slate-700 text-white' : 'text-slate-400 hover:bg-slate-800 hover:text-slate-100'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span>{item.label}</span>
                  </Link>
                )
              })}
            </div>
          )}
        </div>
      </nav>

      <div className="p-3.5 border-t border-slate-800">
        {auth?.isAuthenticated ? (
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
            Zero PII on-chain · DigiLocker optional (Mock)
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
