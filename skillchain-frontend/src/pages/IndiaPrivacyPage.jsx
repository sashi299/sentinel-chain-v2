import React from 'react'
import { ShieldCheck, Lock, FileCheck2, EyeOff, Trash2, ScrollText, Scale, AlertCircle, CheckCircle2, Clock } from 'lucide-react'

const ACTS = [
  {
    act: 'DPDP Act, 2023',
    subtitle: 'Digital Personal Data Protection Act (India)',
    status: 'Aligned by Design',
    color: 'teal',
    icon: ShieldCheck,
    mappings: [
      { principle: 'Consent & Notice (Sec. 6)', tech: 'Citizens explicitly select which fields to share before generating a 1× QR or approving a verifier request.' },
      { principle: 'Purpose Limitation (Sec. 4)', tech: 'Verifier requests require a stated purpose shown to the citizen before approval or denial.' },
      { principle: 'Data Minimisation', tech: 'Selective disclosure shares only approved claims — raw PDFs and hidden fields never leave the wallet.' },
      { principle: 'Security Safeguards (Sec. 8(5))', tech: 'Browser WebCrypto AES-256-GCM encryption + salted SHA-256 commitments + atomic single-use QR replay protection.' },
      { principle: 'Right to Erasure (Sec. 12)', tech: 'Citizens can permanently delete uploaded encrypted documents from their vault at any time.' },
    ],
  },
  {
    act: 'IT Act, 2000 & SPDI Rules, 2011',
    subtitle: 'Information Technology Act & Reasonable Security Practices',
    status: 'Implemented Controls',
    color: 'blue',
    icon: Lock,
    mappings: [
      { principle: 'Reasonable Security Practices (Sec. 43A)', tech: 'Strict role-based access isolation (Citizen / Issuer / Verifier / Admin) enforced in both UI and Firestore Security Rules.' },
      { principle: 'Authentication & Electronic Signatures (Sec. 3 / 3A)', tech: 'Signed credentials use WebCrypto ECDSA-P256 in cloud mode and hybrid Ed25519 + NIST ML-DSA-44 on local FastAPI backend.' },
      { principle: 'Data Integrity & Non-Repudiation', tech: 'Every uploaded file and shared payload is bound to a cryptographic SHA-256 digest and verified on scan.' },
    ],
  },
  {
    act: 'CERT-In Directions, 2022',
    subtitle: 'Cybersecurity Incident & Logging Guidelines',
    status: 'Logging Active · Ops Planned',
    color: 'amber',
    icon: ScrollText,
    mappings: [
      { principle: 'Timestamped Audit Logs', tech: 'Append-only `sc2_audit_logs` records issuance, revocation, consent approvals, denials, uploads, and QR redemptions.' },
      { principle: 'Revocation & Replay Detection', tech: 'Instant issuer revocation and atomic HTTP 409 replay blocking on reused 1× QR tokens.' },
      { principle: 'Production Requirement (Planned)', tech: '180-day India-region log retention, NTP clock sync, and 6-hour CERT-In incident reporting SOP.' },
    ],
  },
  {
    act: 'Aadhaar Act, 2016 (Privacy Principle)',
    subtitle: 'No Raw National ID Storage',
    status: 'Design Principle',
    color: 'teal',
    icon: EyeOff,
    mappings: [
      { principle: 'Zero Raw ID Exposure', tech: 'Sentinel Chain does not collect, store, or transmit raw Aadhaar numbers or biometric data.' },
      { principle: 'Synthetic Demo Data Only', tech: 'Prototype uses synthetic credentials and salted commitments (`holder_ref` SHA-256 hash).' },
    ],
  },
  {
    act: 'IT Rules, 2021 & Grievance Redressal',
    subtitle: 'Intermediary Transparency & User Rights',
    status: 'Roadmap',
    color: 'slate',
    icon: Scale,
    mappings: [
      { principle: 'Transparent Disclosures', tech: 'Cloud vs Local crypto modes, optional mock DigiLocker status, and AI limitations are clearly disclosed in UI.' },
      { principle: 'Grievance Redressal Officer (Planned)', tech: 'Dedicated grievance submission, SLA tracker, and DPO contact workflow planned for production deployment.' },
    ],
  },
]

const BADGE_STYLE = {
  teal: 'bg-teal-50 text-teal-800 border-teal-200',
  blue: 'bg-blue-50 text-blue-800 border-blue-200',
  amber: 'bg-amber-50 text-amber-800 border-amber-200',
  slate: 'bg-slate-100 text-slate-700 border-slate-300',
}

export default function IndiaPrivacyPage() {
  return (
    <div className="space-y-8 pb-12 max-w-5xl mx-auto">
      <div className="bg-gradient-to-br from-[#0F172A] via-[#132238] to-[#0F293A] text-white rounded-2xl p-8 shadow-md space-y-4">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-teal-500/20 border border-teal-400/30 text-teal-200 text-xs font-semibold">
          <Scale className="w-3.5 h-3.5" /> India Privacy &amp; Regulatory Alignment
        </div>
        <h1 className="text-2xl lg:text-3xl font-extrabold tracking-tight">
          Built Around India&apos;s Privacy &amp; Trust Laws
        </h1>
        <p className="text-sm text-slate-300 max-w-3xl leading-relaxed">
          Sentinel Chain maps real, implemented technical controls—consent-first sharing, AES-256-GCM encryption, selective disclosure, 1× replay-protected QR tokens, and append-only audit logs—directly to India&apos;s digital privacy and cybersecurity frameworks.
        </p>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
          {[
            { label: 'Encryption at Rest', value: 'AES-256-GCM', icon: Lock },
            { label: 'Data Minimisation', value: '1× Selective QR', icon: EyeOff },
            { label: 'Audit Trail', value: 'Append-Only', icon: FileCheck2 },
            { label: 'Right to Erasure', value: 'Self-Delete', icon: Trash2 },
          ].map((stat) => {
            const Icon = stat.icon
            return (
              <div key={stat.label} className="bg-white/10 border border-white/15 rounded-xl p-3.5">
                <Icon className="w-4 h-4 text-teal-300 mb-1.5" />
                <div className="text-sm font-bold text-white">{stat.value}</div>
                <div className="text-[11px] text-slate-300">{stat.label}</div>
              </div>
            )
          })}
        </div>
      </div>

      <div className="flex items-start gap-3 p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs leading-relaxed">
        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
        <span>
          <strong>Honesty &amp; Legal Disclaimer:</strong> This page showcases <em>technical alignment</em> with Indian privacy and cybersecurity acts in an independent prototype. It does <strong>not</strong> claim formal government approval, legal certification, or completed regulatory audit.
        </span>
      </div>

      <div className="space-y-5">
        {ACTS.map((item) => {
          const Icon = item.icon
          return (
            <section key={item.act} className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-slate-100 flex items-center justify-center shrink-0">
                    <Icon className="w-5 h-5 text-[#0D9488]" />
                  </div>
                  <div>
                    <h2 className="text-lg font-extrabold text-[#0F172A]">{item.act}</h2>
                    <p className="text-xs text-slate-500">{item.subtitle}</p>
                  </div>
                </div>
                <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-bold ${BADGE_STYLE[item.color]}`}>
                  {item.color === 'slate' ? <Clock className="w-3.5 h-3.5" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                  {item.status}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {item.mappings.map((m) => (
                  <div key={m.principle} className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                    <div className="text-xs font-bold text-[#0F172A]">{m.principle}</div>
                    <p className="text-xs text-slate-600 leading-relaxed">{m.tech}</p>
                  </div>
                ))}
              </div>
            </section>
          )
        })}
      </div>

      <section className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-3">
        <h2 className="text-base font-extrabold text-[#0F172A]">Production Compliance Roadmap (Before Live Public Launch)</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs text-slate-700">
          {[
            'Host Firestore / MongoDB exclusively in an India region (asia-south1 / Mumbai) for data localisation.',
            'Enforce 180-day automated log retention & NTP time-sync per CERT-In 2022.',
            'Appoint a Data Protection Officer (DPO) & Grievance Officer with published contact email.',
            'Complete independent legal review, DPIA, and third-party VAPT security audit.',
          ].map((point) => (
            <div key={point} className="flex items-start gap-2 p-3 rounded-lg bg-slate-50 border border-slate-200">
              <Clock className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span>{point}</span>
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}
