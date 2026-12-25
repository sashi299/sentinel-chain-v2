import React from 'react'
import { Link } from 'react-router-dom'
import {
  Building2,
  Wallet,
  ShieldCheck,
  ArrowRight,
  Upload,
  Lock,
  FileCheck2,
  UserCheck,
  QrCode,
  CheckCircle2,
} from 'lucide-react'

const JOURNEY = [
  { label: 'Upload', sub: 'Private file', icon: Upload },
  { label: 'Encrypt', sub: 'AES-256-GCM', icon: Lock },
  { label: 'Issue', sub: 'Signed proof', icon: FileCheck2 },
  { label: 'Select', sub: 'Minimum fields', icon: UserCheck },
  { label: 'Share', sub: '1× opaque QR', icon: QrCode },
  { label: 'Verify', sub: 'Live & 1-use', icon: CheckCircle2 },
]

const PORTALS = [
  {
    icon: Building2,
    badge: 'ISSUER',
    title: 'Issue Signed Credentials',
    desc: 'Authorize recipient details, bind SHA-256 commitments, sign credentials, and revoke instantly when needed.',
    to: '/issuer',
    cta: 'Open Issuer Portal',
  },
  {
    icon: Wallet,
    badge: 'CITIZEN',
    title: 'Own Your Credentials',
    desc: 'Keep AES-256-GCM encrypted files, copy credential IDs, pick only needed fields, and generate 1× scannable QR codes.',
    to: '/wallet',
    cta: 'Open My Wallet',
  },
  {
    icon: ShieldCheck,
    badge: 'VERIFIER',
    title: 'Verify Without Exposure',
    desc: 'Request specific fields, scan single-use QR proofs with replay protection, and check live revocation status.',
    to: '/verifier',
    cta: 'Open Verifier Portal',
  },
]

export default function LandingPage() {
  return (
    <div className="space-y-8 pb-10 pt-2">
      {/* Clean Hero */}
      <section className="bg-white border border-slate-200 rounded-2xl p-7 lg:p-10 shadow-sm">
        <div className="max-w-3xl space-y-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-teal-50 text-teal-800 border border-teal-200 text-xs font-semibold">
            <ShieldCheck className="w-3.5 h-3.5" />
            Privacy-First Digital Credentials
          </div>
          <h1 className="text-3xl lg:text-5xl font-extrabold tracking-tight text-[#0F172A] leading-tight">
            Share Proof,<br className="hidden sm:inline" /> Not Your PDF.
          </h1>
          <p className="text-sm lg:text-base text-slate-600 leading-relaxed max-w-2xl">
            Stop forwarding full marks memos and ID scans. Sentinel Chain encrypts files with <strong>AES-256-GCM</strong>, binds <strong>SHA-256 salted commitments</strong> to signed credentials, and shares only the fields you approve through <strong>single-use QR codes</strong>.
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <Link
              to="/login"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#0D9488] text-white text-sm font-bold hover:bg-teal-700 transition-colors shadow-sm"
            >
              Sign In to Portal <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              to="/verify"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#0F172A] text-white text-sm font-semibold hover:bg-[#1E3A5F] transition-colors"
            >
              Verify a Proof / QR
            </Link>
            <Link
              to="/register"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-sm font-semibold hover:bg-slate-50 transition-colors"
            >
              Create Account
            </Link>
          </div>
        </div>
      </section>

      {/* Why Sentinel Chain: Side-by-Side Comparison */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2.5">
          <p className="text-xs font-bold uppercase tracking-wider text-red-700">Traditional PDF Sharing</p>
          <ul className="space-y-1.5 text-sm text-slate-600">
            <li>• Exposes every personal detail on the certificate</li>
            <li>• Easy to edit, screenshot, or forward forever</li>
            <li>• Cannot tell if a degree was later revoked</li>
          </ul>
        </div>
        <div className="bg-teal-50/60 border border-teal-200 rounded-xl p-5 space-y-2.5">
          <p className="text-xs font-bold uppercase tracking-wider text-teal-800">Sentinel Chain 1× QR Proof</p>
          <ul className="space-y-1.5 text-sm text-slate-800">
            <li>• Shares <strong>only</strong> the fields you choose (no raw PDF)</li>
            <li>• Expires automatically; 2nd scan is blocked</li>
            <li>• Live signature &amp; revocation check at scan time</li>
          </ul>
        </div>
      </section>

      {/* 6-Step Balanced Journey */}
      <section className="space-y-3">
        <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">How It Works</h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {JOURNEY.map((step, i) => {
            const Icon = step.icon
            return (
              <div key={step.label} className="bg-white border border-slate-200 rounded-xl p-3.5 flex flex-col items-center text-center shadow-sm">
                <div className="w-8 h-8 rounded-lg bg-[#0F172A] text-teal-300 flex items-center justify-center mb-2">
                  <Icon className="w-4 h-4" />
                </div>
                <div className="text-xs font-bold text-[#0F172A]">{i + 1}. {step.label}</div>
                <div className="text-[11px] text-slate-500">{step.sub}</div>
              </div>
            )
          })}
        </div>
      </section>

      {/* Three Role-Isolated Portals */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {PORTALS.map((portal) => {
          const Icon = portal.icon
          return (
            <div key={portal.title} className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between gap-4 shadow-sm">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="w-9 h-9 rounded-lg bg-slate-100 text-[#1E3A5F] flex items-center justify-center">
                    <Icon className="w-5 h-5" />
                  </div>
                  <span className="text-[10px] font-bold tracking-wider px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200">
                    {portal.badge}
                  </span>
                </div>
                <h2 className="text-base font-bold text-[#0F172A]">{portal.title}</h2>
                <p className="text-sm text-slate-600 leading-relaxed">{portal.desc}</p>
              </div>
              <Link to={portal.to} className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0D9488] hover:text-teal-700">
                {portal.cta} <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          )
        })}
      </section>
    </div>
  )
}
