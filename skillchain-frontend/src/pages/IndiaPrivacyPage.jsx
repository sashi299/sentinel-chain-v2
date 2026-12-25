import React from 'react'
import { ShieldCheck, Lock, FileCheck2, EyeOff, Trash2, ScrollText, Scale, CheckCircle2 } from 'lucide-react'

const ACTS = [
  {
    act: 'DPDP Act, 2023',
    subtitle: 'Digital Personal Data Protection Act',
    icon: ShieldCheck,
    items: [
      { title: 'Consent & Notice', detail: 'Citizens select exact fields before approving any share or 1× QR.' },
      { title: 'Purpose Limitation', detail: 'Every verifier request displays its stated purpose prior to approval.' },
      { title: 'Data Minimisation', detail: 'Only approved claims are disclosed; private files stay in the wallet.' },
      { title: 'Right to Erasure', detail: 'Citizens can permanently delete uploaded encrypted documents anytime.' },
    ],
  },
  {
    act: 'IT Act, 2000 & SPDI Rules, 2011',
    subtitle: 'Information Security & Electronic Signatures',
    icon: Lock,
    items: [
      { title: 'Access Control (Sec. 43A)', detail: 'Strict role isolation for Citizen, Issuer, Verifier, and Admin.' },
      { title: 'Digital Signatures (Sec. 3 / 3A)', detail: 'Cryptographic signing with ECDSA-P256 and post-quantum ML-DSA-44 support.' },
      { title: 'Data Integrity', detail: 'Every file and proof payload is verified with SHA-256 hashing.' },
    ],
  },
  {
    act: 'CERT-In Directions, 2022',
    subtitle: 'Audit Logging & Incident Controls',
    icon: ScrollText,
    items: [
      { title: 'Immutable Audit Trail', detail: 'Append-only timestamped logs for issuance, revocation, consent, and scans.' },
      { title: 'Replay & Revocation Defence', detail: 'Instant issuer revocation and single-use QR replay blocking (HTTP 409).' },
    ],
  },
  {
    act: 'Aadhaar Act, 2016',
    subtitle: 'Minimal-ID Privacy Principle',
    icon: EyeOff,
    items: [
      { title: 'Zero Raw ID Storage', detail: 'No raw Aadhaar numbers or biometrics are collected or stored.' },
      { title: 'Salted Commitments', detail: 'Identity references use salted SHA-256 cryptographic hashes.' },
    ],
  },
  {
    act: 'IT Rules, 2021',
    subtitle: 'Transparency & User Rights',
    icon: Scale,
    items: [
      { title: 'User Consent History', detail: 'Citizens can review their sharing and verification history anytime.' },
      { title: 'Grievance Readiness', detail: 'Clear privacy disclosures and structured consent withdrawal controls.' },
    ],
  },
]

export default function IndiaPrivacyPage() {
  return (
    <div className="space-y-6 pb-12 max-w-5xl mx-auto">
      <div className="bg-gradient-to-br from-[#0F172A] via-[#132238] to-[#0F293A] text-white rounded-2xl p-7 shadow-md space-y-4">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-teal-500/20 border border-teal-400/30 text-teal-200 text-xs font-semibold">
          <Scale className="w-3.5 h-3.5" /> India Privacy &amp; Legal Alignment
        </div>
        <h1 className="text-2xl lg:text-3xl font-extrabold tracking-tight">
          Built Around India&apos;s Privacy &amp; Trust Laws
        </h1>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
          {[
            { label: 'Encryption', value: 'AES-256-GCM', icon: Lock },
            { label: 'Selective Share', value: '1× QR Proof', icon: EyeOff },
            { label: 'Audit Logs', value: 'Append-Only', icon: FileCheck2 },
            { label: 'Erasure', value: 'Self-Delete', icon: Trash2 },
          ].map((stat) => {
            const Icon = stat.icon
            return (
              <div key={stat.label} className="bg-white/10 border border-white/15 rounded-xl p-3">
                <Icon className="w-4 h-4 text-teal-300 mb-1" />
                <div className="text-sm font-bold text-white">{stat.value}</div>
                <div className="text-[11px] text-slate-300">{stat.label}</div>
              </div>
            )
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4">
        {ACTS.map((item) => {
          const Icon = item.icon
          return (
            <section key={item.act} className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-teal-50 flex items-center justify-center shrink-0">
                    <Icon className="w-4.5 h-4.5 text-[#0D9488]" />
                  </div>
                  <div>
                    <h2 className="text-base font-extrabold text-[#0F172A]">{item.act}</h2>
                    <p className="text-xs text-slate-500">{item.subtitle}</p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-teal-200 bg-teal-50 text-teal-800 text-[11px] font-bold">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Aligned
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {item.items.map((m) => (
                  <div key={m.title} className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                    <div className="text-xs font-bold text-[#0F172A]">{m.title}</div>
                    <p className="text-xs text-slate-600 mt-0.5">{m.detail}</p>
                  </div>
                ))}
              </div>
            </section>
          )
        })}
      </div>

      <p className="text-[11px] text-center text-slate-500 pt-1">
        Technical design alignment with Indian privacy frameworks; independent prototype with no formal government certification claimed.
      </p>
    </div>
  )
}
