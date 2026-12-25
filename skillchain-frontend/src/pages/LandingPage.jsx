import React from 'react'
import { Link } from 'react-router-dom'
import {
  PlayCircle,
  Building2,
  Wallet,
  ShieldCheck,
  ArrowRight,
  Upload,
  Lock,
  Hash,
  FileCheck2,
  UserCheck,
  QrCode,
  CheckCircle2,
} from 'lucide-react'
import StatusBadge from '../components/ui/StatusBadge'

const JOURNEY = [
  { label: 'Upload', sub: 'Synthetic PDF', icon: Upload },
  { label: 'Encrypt', sub: 'AES-256-GCM', icon: Lock },
  { label: 'Hash', sub: 'SHA-256', icon: Hash },
  { label: 'Issue', sub: 'Ed25519 signed', icon: FileCheck2 },
  { label: 'Consent', sub: 'Selected claims', icon: UserCheck },
  { label: 'Share', sub: '1× opaque QR', icon: QrCode },
  { label: 'Verify', sub: 'Replay & revoke', icon: CheckCircle2 },
]

const PORTALS = [
  {
    icon: Building2,
    badge: 'ISSUER PORTAL',
    title: 'Issue Signed Credentials',
    desc: 'Authorize documents, compute SHA-256 digests, sign credentials, and manage revocations with confirmation.',
    to: '/issuer',
    cta: 'Open Issuer Portal',
  },
  {
    icon: Wallet,
    badge: 'CITIZEN WALLET',
    title: 'Own Your Credentials',
    desc: 'Store AES-256-GCM encrypted files, hold signed credentials, approve selected claims, and generate 1× QR codes.',
    to: '/wallet',
    cta: 'Open My Wallet',
  },
  {
    icon: ShieldCheck,
    badge: 'VERIFIER PORTAL',
    title: 'Verify Without Exposure',
    desc: 'Request minimum claims, redeem short-lived QR tokens, block replay (409), and check live revocation status.',
    to: '/verifier',
    cta: 'Open Verifier Portal',
  },
]

const SCOPE_SUMMARY = [
  {
    title: 'Core Implemented',
    status: 'Implemented',
    items: 'AES-256-GCM, SHA-256 hashing, Ed25519 signatures, Digital Wallet, Issuer/Verifier flow, Selective Consent, QR verification, Replay block, Revocation.',
  },
  {
    title: 'Lightweight Prototypes',
    status: 'Prototype',
    items: 'AI document classification, rule-based anomaly check, scholarship checklist, monitoring, and Amoy trust registry interface (NOT_ANCHORED).',
  },
  {
    title: 'Future Integrations',
    status: 'Planned',
    items: 'Live DigiLocker (currently Mock), Zero-Knowledge proofs (BBS+/SD-JWT), trained forgery ML, multi-org consortium, government APIs.',
  },
]

export default function LandingPage() {
  return (
    <div className="space-y-7 pb-8">
      {/* Compact Institutional Hero */}
      <section className="bg-white border border-slate-200 rounded-2xl p-7 lg:p-9 shadow-sm">
        <div className="max-w-3xl space-y-3.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-teal-50 text-teal-800 border border-teal-200 text-xs font-semibold">
              <ShieldCheck className="w-3.5 h-3.5" />
              Focused Hackathon Prototype
            </span>
            <StatusBadge status="Implemented" />
          </div>
          <h1 className="text-3xl lg:text-4xl font-extrabold tracking-tight text-[#0F172A] leading-tight">
            SENTINEL CHAIN
          </h1>
          <p className="text-base lg:text-lg font-medium text-[#1E3A5F]">
            Your Identity. Your Documents. Your Trust.
          </p>
          <p className="text-sm text-slate-600 leading-relaxed max-w-2xl">
            Encrypt documents off-chain with <strong>AES-256-GCM</strong>, bind <strong>SHA-256</strong> hashes to <strong>Ed25519</strong> signed credentials (with reference <strong>ML-DSA-44</strong> hybrid support), and verify only approved claims via one-time QR codes — zero personal data on-chain.
          </p>
          <div className="flex flex-wrap gap-3 pt-1">
            <Link
              to="/demo"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#0D9488] text-white text-sm font-bold hover:bg-teal-700 transition-colors shadow-sm"
            >
              <PlayCircle className="w-4 h-4" /> Launch Guided Demo (3 Min)
            </Link>
            <Link
              to="/verify"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#0F172A] text-white text-sm font-semibold hover:bg-[#1E3A5F] transition-colors"
            >
              Verify Credential ID
            </Link>
            <Link
              to="/roadmap"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-sm font-semibold hover:bg-slate-50 transition-colors"
            >
              Scope &amp; Roadmap
            </Link>
          </div>
        </div>
      </section>

      {/* Core Document Journey */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Core Document Journey
          </h2>
          <span className="text-[11px] text-slate-500">Upload → Encrypt → Hash → Issue → Consent → Share → Verify</span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
          {JOURNEY.map((step, i) => {
            const Icon = step.icon
            return (
              <div key={step.label} className="bg-white border border-slate-200 rounded-xl p-3 flex flex-col items-center text-center shadow-sm">
                <div className="w-8 h-8 rounded-lg bg-[#0F172A] text-teal-300 flex items-center justify-center mb-1.5">
                  <Icon className="w-4 h-4" />
                </div>
                <div className="text-[11px] font-bold text-[#0F172A]">{i + 1}. {step.label}</div>
                <div className="text-[10px] text-slate-500">{step.sub}</div>
              </div>
            )
          })}
        </div>
      </section>

      {/* Three Primary Portals */}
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

      {/* Honest 3-Tier Scope Snapshot */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {SCOPE_SUMMARY.map((tier) => (
          <div key={tier.title} className="bg-white border border-slate-200 rounded-xl p-4 space-y-2 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[#0F172A]">{tier.title}</h3>
              <StatusBadge status={tier.status} />
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">{tier.items}</p>
          </div>
        ))}
      </section>

      {/* Compact Trust Strip */}
      <section className="bg-[#0F172A] text-slate-200 rounded-xl px-5 py-4 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <strong className="text-white">Live Status:</strong>
          <span>Core Flow:</span> <StatusBadge status="Implemented" />
          <span>Amoy Registry:</span> <StatusBadge status="Integration Pending" />
          <span>DigiLocker:</span> <StatusBadge status="Mock" />
        </div>
        <div className="flex items-center gap-4">
          <Link to="/roadmap" className="text-teal-300 font-semibold hover:underline">Scope &amp; Roadmap →</Link>
          <Link to="/admin" className="text-slate-300 font-semibold hover:underline">System Health →</Link>
        </div>
      </section>
    </div>
  )
}
