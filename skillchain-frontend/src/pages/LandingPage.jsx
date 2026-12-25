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
      <section className="bg-gradient-to-br from-[#0F172A] via-[#132238] to-[#0F293A] text-white rounded-2xl p-8 lg:p-11 shadow-md border border-slate-800">
        <div className="max-w-3xl space-y-5">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-teal-500/15 text-teal-300 border border-teal-400/30 text-xs font-semibold">
            <Lock className="w-3.5 h-3.5" />
            Selective-Disclosure Credential Platform
          </div>
          <h1 className="text-3xl lg:text-5xl font-extrabold tracking-tight leading-tight">
            Share Proof, Not Your PDF.
          </h1>
          <p className="text-sm lg:text-base text-slate-300 leading-relaxed max-w-2xl">
            Encrypt documents with <strong>AES-256-GCM</strong>, issue cryptographically signed credentials, and let holders reveal only approved fields through <strong>single-use QR codes</strong>.
          </p>
          <div className="flex flex-wrap gap-3 pt-1">
            <Link
              to="/login"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#0D9488] text-white text-sm font-bold hover:bg-teal-600 transition-colors"
            >
              <QrCode className="w-4 h-4" /> Generate 1× QR (Wallet)
            </Link>
            <Link
              to="/verify"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-white text-[#0F172A] text-sm font-bold hover:bg-slate-100 transition-colors"
            >
              <ScanLine className="w-4 h-4 text-[#0D9488]" /> Scan / Verify QR
            </Link>
            <Link
              to="/register"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-slate-600 text-slate-200 text-sm font-semibold hover:bg-white/10 transition-colors"
            >
              Create Account
            </Link>
          </div>
        </div>
      </section>

      {/* Interactive QR Generation + Verification Showcase */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-[#0F172A] flex items-center gap-2">
              <QrCode className="w-5 h-5 text-[#0D9488]" /> Generate 1× Selective QR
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
              <div className="text-xs space-y-1 min-w-0">
                <p className="font-bold text-slate-900 flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5 text-teal-600" /> Sharing {selected.length || 1} field(s) only
                </p>
                <p className="text-slate-500 break-all font-mono text-[10px]">{previewLink}</p>
              </div>
            </div>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <h2 className="text-base font-bold text-[#0F172A] flex items-center gap-2">
              <ScanLine className="w-5 h-5 text-[#0D9488]" /> Scan &amp; Verify Instantly
            </h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              Verifiers scan the 1× QR or paste a Credential ID to confirm live digital signatures, salted SHA-256 commitments, expiry, and revocation status — with automatic replay blocking on a second scan.
            </p>
            <ul className="space-y-2 text-xs text-slate-700 pt-1">
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-teal-600 shrink-0" />
                <span>Zero raw PDFs or unapproved fields exposed</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-teal-600 shrink-0" />
                <span>Token stored strictly as SHA-256 hash</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-teal-600 shrink-0" />
                <span>Instant live revocation check at scan time</span>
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
              AI Document Risk Check
            </Link>
          </div>
        </div>
      </section>

      {/* Clean 3-Portal Row */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {[
          { icon: Building2, title: 'Issuer Portal', desc: 'Sign and revoke credentials for verified recipients.', to: '/issuer' },
          { icon: Wallet, title: 'Citizen Wallet', desc: 'Encrypt files with AES-256-GCM and share 1× QR proofs.', to: '/wallet' },
          { icon: ShieldCheck, title: 'Verifier Console', desc: 'Request minimum fields and redeem 1× QR tokens.', to: '/verifier' },
        ].map((p) => (
          <Link
            key={p.title}
            to={p.to}
            className="bg-white border border-slate-200 rounded-xl p-5 hover:border-[#0D9488] transition-colors shadow-sm flex items-start gap-3.5"
          >
            <div className="w-9 h-9 rounded-lg bg-slate-100 text-[#0F172A] flex items-center justify-center shrink-0">
              <p.icon className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <h3 className="text-sm font-bold text-[#0F172A]">{p.title}</h3>
              <p className="text-xs text-slate-600">{p.desc}</p>
            </div>
          </Link>
        ))}
      </section>
    </div>
  )
}
