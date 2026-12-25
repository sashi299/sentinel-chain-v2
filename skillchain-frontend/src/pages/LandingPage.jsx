import React, { useState } from 'react'
import { Link } from 'react-router-dom'
import QRCode from 'qrcode'
import {
  Building2,
  Wallet,
  ShieldCheck,
  ArrowRight,
  QrCode,
  ScanLine,
  Lock,
  CheckCircle2,
  Sparkles,
  Settings2,
  ExternalLink,
} from 'lucide-react'

const SAMPLE_CLAIMS = [
  { key: 'program', label: 'Program', value: 'B.Tech Computer Science' },
  { key: 'cgpa', label: 'CGPA', value: '9.15' },
  { key: 'graduation_year', label: 'Graduation Year', value: '2026' },
]

export default function LandingPage() {
  const [selected, setSelected] = useState(['program', 'cgpa'])
  const [previewQr, setPreviewQr] = useState('')
  const [previewLink, setPreviewLink] = useState('')

  const toggleField = (key) => {
    setSelected((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]))
    setPreviewQr('')
  }

  const handlePreviewQr = async () => {
    const chosen = selected.length ? selected : ['program']
    const sampleUrl = `${window.location.origin}/verify?preview=${encodeURIComponent(chosen.join(','))}`
    const dataUrl = await QRCode.toDataURL(sampleUrl, { margin: 2, width: 180 })
    setPreviewQr(dataUrl)
    setPreviewLink(sampleUrl)
  }

  return (
    <div className="space-y-8 pb-12 pt-2">
      {/* Executive Dark-Navy Hero */}
      <section className="bg-gradient-to-br from-[#0F172A] via-[#132238] to-[#0F293A] text-white rounded-2xl p-8 lg:p-11 shadow-lg border border-slate-800">
        <div className="max-w-3xl space-y-5">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-teal-500/15 text-teal-300 border border-teal-400/30 text-xs font-semibold">
            <Lock className="w-3.5 h-3.5" />
            Selective-Disclosure Credential &amp; AI Fraud Platform
          </div>
          <h1 className="text-3xl lg:text-5xl font-extrabold tracking-tight leading-tight">
            Share Proof, Not Your PDF.
          </h1>
          <p className="text-sm lg:text-base text-slate-300 leading-relaxed max-w-2xl">
            Encrypt documents with <strong>AES-256-GCM</strong>, detect tampering with <strong>Gemini AI</strong>, issue signed credentials, and let holders reveal only approved fields through <strong>single-use QR codes</strong>.
          </p>
          <div className="flex flex-wrap gap-3 pt-1">
            <Link
              to="/login"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#0D9488] text-white text-sm font-bold hover:bg-teal-600 transition-colors shadow-sm"
            >
              <QrCode className="w-4 h-4" /> Sign In &amp; Generate 1× QR
            </Link>
            <Link
              to="/verify"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-white text-[#0F172A] text-sm font-bold hover:bg-slate-100 transition-colors"
            >
              <ScanLine className="w-4 h-4 text-[#0D9488]" /> Scan / Verify QR
            </Link>
            <Link
              to="/fraud"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-teal-950/80 text-teal-200 border border-teal-600/50 text-sm font-bold hover:bg-teal-900/80 transition-colors"
            >
              <Sparkles className="w-4 h-4" /> AI Fraud Check
            </Link>
          </div>
        </div>
      </section>

      {/* Interactive QR Generation + Verification Showcase */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-[#0F172A] flex items-center gap-2">
              <QrCode className="w-5 h-5 text-[#0D9488]" /> 1. Generate 1× Selective QR
            </h2>
            <span className="text-[11px] font-semibold text-teal-800 bg-teal-50 border border-teal-200 px-2.5 py-0.5 rounded-full">
              Interactive Preview
            </span>
          </div>
          <p className="text-xs text-slate-600">
            Pick only the fields to share. Unchecked fields &amp; original PDFs never leave your vault.
          </p>
          <div className="flex flex-wrap gap-2">
            {SAMPLE_CLAIMS.map((c) => {
              const on = selected.includes(c.key)
              return (
                <button
                  key={c.key}
                  type="button"
                  onClick={() => toggleField(c.key)}
                  className={`px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors ${
                    on
                      ? 'bg-teal-50 border-teal-300 text-teal-900'
                      : 'bg-slate-50 border-slate-200 text-slate-500'
                  }`}
                >
                  {on ? '✓ ' : '+ '}{c.label}: {c.value}
                </button>
              )
            })}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handlePreviewQr}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0F172A] text-white text-xs font-bold hover:bg-[#1E3A5F]"
            >
              <QrCode className="w-4 h-4" /> Generate Sample QR
            </button>
            <Link to="/wallet" className="text-xs font-semibold text-[#0D9488] hover:underline">
              Open Citizen Wallet for Live 1× QR →
            </Link>
          </div>
          {previewQr && (
            <div className="flex items-center gap-4 p-3 rounded-xl bg-slate-50 border border-slate-200">
              <img src={previewQr} alt="Sample selective QR" className="w-24 h-24 rounded-lg bg-white p-1 border border-slate-200" />
              <div className="text-xs space-y-1.5 min-w-0">
                <p className="font-bold text-slate-900 flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5 text-teal-600" /> Sharing {selected.length || 1} field(s) only
                </p>
                <p className="text-slate-500 break-all font-mono text-[10px]">{previewLink}</p>
                <Link to="/verify" className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0D9488] hover:underline">
                  Test in Verify Portal <ExternalLink className="w-3 h-3" />
                </Link>
              </div>
            </div>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <h2 className="text-base font-bold text-[#0F172A] flex items-center gap-2">
              <ScanLine className="w-5 h-5 text-[#0D9488]" /> 2. Scan, Verify &amp; AI Fraud Check
            </h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              Verify any 1× QR or Credential ID with live signature, salted SHA-256 commitment, and revocation checks — or inspect raw PDFs/images with Gemini AI.
            </p>
            <ul className="space-y-2 text-xs text-slate-700 pt-1">
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-teal-600 shrink-0" />
                <span>Single-use QR blocks replay automatically on 2nd scan</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-teal-600 shrink-0" />
                <span>Tokens stored strictly as SHA-256 hashes (zero raw PII)</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-teal-600 shrink-0" />
                <span>Gemini AI inspects uploaded certificates for visual/metadata risk</span>
              </li>
            </ul>
          </div>
          <div className="flex flex-wrap gap-3 pt-2">
            <Link
              to="/verify"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0D9488] text-white text-xs font-bold hover:bg-teal-700"
            >
              Open Verify / Scanner <ArrowRight className="w-3.5 h-3.5" />
            </Link>
            <Link
              to="/fraud"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-50"
            >
              Open AI Fraud Check
            </Link>
          </div>
        </div>
      </section>

      {/* Clean 4-Card Role Directory for Jury Clarity */}
      <section className="space-y-3">
        <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">All Role Workspaces</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { icon: Building2, badge: 'ISSUER', title: 'Issuer Portal', desc: 'Sign & revoke credentials cleanly.', to: '/issuer' },
            { icon: Wallet, badge: 'CITIZEN', title: 'Citizen Wallet', desc: 'Encrypt PDFs & share 1× QR proofs.', to: '/wallet' },
            { icon: ShieldCheck, badge: 'VERIFIER', title: 'Verifier Console', desc: 'Request fields & redeem 1× QRs.', to: '/verifier' },
            { icon: Settings2, badge: 'ADMIN', title: 'Admin Console', desc: 'Org trust, accounts & audit log.', to: '/admin' },
          ].map((p) => (
            <Link
              key={p.title}
              to={p.to}
              className="bg-white border border-slate-200 rounded-xl p-5 hover:border-[#0D9488] hover:shadow-md transition-all shadow-sm flex flex-col justify-between gap-3"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <div className="w-9 h-9 rounded-lg bg-slate-100 text-[#0F172A] flex items-center justify-center">
                    <p.icon className="w-5 h-5" />
                  </div>
                  <span className="text-[10px] font-bold tracking-wider px-2 py-0.5 rounded bg-teal-50 text-teal-800 border border-teal-200">
                    {p.badge}
                  </span>
                </div>
                <h3 className="text-sm font-bold text-[#0F172A]">{p.title}</h3>
                <p className="text-xs text-slate-600">{p.desc}</p>
              </div>
              <span className="text-xs font-semibold text-[#0D9488] inline-flex items-center gap-1">
                Open <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </Link>
          ))}
        </div>
      </section>
    </div>
  )
}
