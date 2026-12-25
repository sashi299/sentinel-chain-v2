import React from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Menu, Shield, PlayCircle } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'

export default function Navbar({ onToggleSidebar = () => {} }) {
  const auth = useAuth()
  const location = useLocation()

  return (
    <header className="fixed top-0 right-0 left-0 lg:left-64 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200 flex items-center justify-between px-5 lg:px-8 h-[68px]">
      <div className="flex items-center gap-3">
        <button
          aria-label="Open navigation"
          onClick={onToggleSidebar}
          className="lg:hidden p-2 -ml-2 text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
        >
          <Menu className="w-5 h-5" />
        </button>
        <Link to="/" className="lg:hidden flex items-center gap-2 text-sm font-extrabold text-[#0F172A]">
          <Shield className="w-4 h-4 text-[#0D9488]" />
          <span>SENTINEL CHAIN</span>
        </Link>
        <span className="hidden sm:inline-flex text-[10px] font-bold uppercase tracking-wider bg-slate-100 text-slate-700 px-2.5 py-1 rounded-md border border-slate-200">
          Prototype · Zero PII On-Chain
        </span>
      </div>

      <div className="flex items-center gap-3 ml-auto">
        {location.pathname !== '/demo' && (
          <Link
            to="/demo"
            className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-teal-50 text-teal-800 border border-teal-200 text-xs font-bold hover:bg-teal-100 transition-colors"
          >
            <PlayCircle className="w-3.5 h-3.5" /> Guided Demo
          </Link>
        )}

        {!auth?.isAuthenticated ? (
          <>
            <Link to="/login" className="text-sm font-medium text-slate-600 hover:text-[#0F172A] px-2">
              Sign In
            </Link>
            <Link
              to="/register"
              className="bg-[#0F172A] text-white px-4 py-2 rounded-lg font-semibold text-xs hover:bg-[#1E3A5F] transition-colors whitespace-nowrap"
            >
              Register
            </Link>
          </>
        ) : (
          <div className="flex items-center gap-3">
            <span className="hidden md:inline-flex text-[11px] font-bold uppercase tracking-wider bg-blue-50 text-blue-800 border border-blue-200 px-2.5 py-1 rounded-md">
              {auth.canonicalRole}
            </span>
            <button onClick={auth.logout} className="text-xs font-semibold text-slate-600 hover:text-red-600 transition-colors">
              Logout
            </button>
          </div>
        )}
      </div>
    </header>
  )
}
