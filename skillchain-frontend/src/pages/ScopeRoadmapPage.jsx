import React from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  CheckCircle2,
  FlaskConical,
  Layers,
  Lock,
  FileCheck2,
  QrCode,
  ShieldCheck,
  Upload,
  Hash,
  UserCheck,
  PlayCircle,
} from 'lucide-react'
import StatusBadge from '../components/ui/StatusBadge'

const JOURNEY = [
  { label: 'Upload', detail: 'Synthetic PDF', icon: Upload },
  { label: 'Encrypt', detail: 'AES-256-GCM', icon: Lock },
  { label: 'Hash', detail: 'SHA-256 digest', icon: Hash },
  { label: 'Issue', detail: 'Ed25519 signed', icon: FileCheck2 },
  { label: 'Consent', detail: 'Selected claims', icon: UserCheck },
  { label: 'Share', detail: '1× opaque QR', icon: QrCode },
  { label: 'Verify', detail: 'Live & revocable', icon: ShieldCheck },
]

const STATUS_LEGEND = [
  { status: 'Implemented', desc: 'Built, wired to real backend APIs and MongoDB, and covered by automated tests.' },
  { status: 'Prototype', desc: 'Lightweight demonstrable slice with clear limitations; not production-grade.' },
  { status: 'Mock', desc: 'Simulated external adapter strictly labeled as non-live test data.' },
  { status: 'Integration Pending', desc: 'Adapter or contract prepared, awaiting credentials, deployment, or funding.' },
  { status: 'Planned', desc: 'Documented architecture target; intentionally not built in this hackathon scope.' },
]

const CORE_FEATURES = [
  { name: 'AES-256-GCM Document Encryption', status: 'Implemented', detail: 'Off-chain vault using SCGCM1 + 96-bit random nonce + 128-bit GCM auth tag; legacy Fernet decrypt preserved.', to: '/wallet' },
  { name: 'SHA-256 Document Hashing', status: 'Implemented', detail: 'Computed on original bytes and bound to signed credential evidence without sharing raw PDFs.', to: '/issuer' },
  { name: 'Ed25519 Credential Signatures', status: 'Implemented', detail: 'Canonical JSON signing, salted commitment hashes, and server-side signature verification.', to: '/issuer' },
  { name: 'Citizen Digital Wallet', status: 'Implemented', detail: 'Stores encrypted uploads, issuer-signed credentials, fingerprint metadata, and consent actions.', to: '/wallet' },
  { name: 'Issuer & Verifier Workflow', status: 'Implemented', detail: 'Role-isolated JWT portals with RBAC, organization checks, and separate accounts.', to: '/issuer' },
  { name: 'Selective Consent', status: 'Implemented', detail: 'Citizens approve only requested claim subsets; unrequested claims are rejected server-side.', to: '/wallet' },
  { name: 'QR Presentation Verification', status: 'Implemented', detail: 'Short-lived opaque 1× QR tokens containing zero personal data inside the QR payload.', to: '/verifier' },
  { name: 'Replay Protection', status: 'Implemented', detail: 'One-time token redemption enforces HTTP 409 conflict on reused presentations.', to: '/demo' },
  { name: 'Credential Revocation', status: 'Implemented', detail: 'Confirmed issuer revocation flips live verification responses to REVOKED.', to: '/verify' },
]

const PROTOTYPE_FEATURES = [
  { name: 'AI Document Intelligence', status: 'Prototype', detail: 'PyPDF2 text extraction, keyword classification, and field drafts. Never treated as authenticity proof.', to: '/wallet' },
  { name: 'Basic Fraud Anomaly Analysis', status: 'Prototype', detail: 'Rule-based heuristic indicators only — NOT a trained document-forgery ML model.', to: '/fraud' },
  { name: 'Blockchain Trust Registry Interface', status: 'Integration Pending', detail: 'SentinelChainTrustRegistry.sol compiled & Amoy (80002) RPC verified; credentials stay NOT_ANCHORED until deployed.', to: '/admin' },
  { name: 'AI Scholarship Assistant', status: 'Prototype', detail: 'Deterministic DEMO CONFIGURATION checklists with opt-in metadata-only reading; external LLM disabled.', to: '/assistant' },
  { name: 'Advanced Security Monitoring', status: 'Prototype', detail: 'Live 9-point health status and audit logs; in-memory rate limiting is single-instance only.', to: '/admin' },
  { name: 'Hybrid PQC (ML-DSA-44 / FIPS 204)', status: 'Prototype', detail: 'Pure-Python dilithium-py reference alongside Ed25519; migrate to liboqs/HSM for production hardening.', to: '/issuer' },
  { name: 'Off-Chain Document Storage (IPFS)', status: 'Integration Pending', detail: 'Uses explicitly labeled LOCAL_STORAGE_DEV_FALLBACK until Pinata credentials are configured.', to: '/admin' },
]

const FUTURE_INTEGRATIONS = [
  { name: 'Live DigiLocker Integration', status: 'Mock', requirement: 'Authorized government partner credentials, OAuth onboarding, and sandbox-to-production approval.' },
  { name: 'Zero-Knowledge Proof Verification', status: 'Planned', requirement: 'Replace server-enforced selective disclosure with cryptographic BBS+ or SD-JWT proofs.' },
  { name: 'Advanced AI Fraud Detection Models', status: 'Planned', requirement: 'Labeled forgery datasets, raster OCR (Tesseract), and evaluated computer-vision forensics.' },
  { name: 'Full Multi-Organization Blockchain Consortium', status: 'Planned', requirement: 'Production governance and node operations (e.g., Hyperledger Fabric or funded Layer-2 registry).' },
  { name: 'External Government Service Integrations', status: 'Planned', requirement: 'Standardized university registries, scholarship portals, and verified identity gateways.' },
]

function FeatureTable({ items, showLink = false }) {
  return (
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
      <div className="divide-y divide-slate-100">
        {items.map((item) => (
          <div key={item.name} className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-bold text-[#0F172A]">{item.name}</span>
                <StatusBadge status={item.status} />
              </div>
              <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                {item.detail || item.requirement}
              </p>
            </div>
            {showLink && item.to && (
              <Link
                to={item.to}
                className="shrink-0 inline-flex items-center gap-1 text-xs font-semibold text-[#0D9488] hover:text-teal-700"
              >
                Open <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}

export default function ScopeRoadmapPage() {
  return (
    <div className="space-y-8 pb-10">
      {/* Header */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 lg:p-8 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="max-w-2xl space-y-2">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 border border-slate-200 text-[11px] font-bold uppercase tracking-wider">
            <Layers className="w-3.5 h-3.5" /> Architecture &amp; Scope Optimization
          </span>
          <h1 className="text-2xl lg:text-3xl font-extrabold text-[#0F172A]">
            Scope, Trust Status &amp; Integration Readiness
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            SENTINEL CHAIN keeps hackathon execution focused on a working, auditable core while clearly separating lightweight prototypes and future integrations. No fake metrics, simulated transactions, or unverified certifications.
          </p>
        </div>
        <Link
          to="/demo"
          className="shrink-0 inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#0D9488] text-white text-sm font-bold hover:bg-teal-700 transition-colors"
        >
          <PlayCircle className="w-4 h-4" /> Run Guided Demo
        </Link>
      </div>

      {/* Core Document Journey */}
      <section className="space-y-3">
        <h2 className="text-base font-extrabold text-[#0F172A]">Core Document Journey</h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
          {JOURNEY.map((step, i) => {
            const Icon = step.icon
            return (
              <div key={step.label} className="bg-white border border-slate-200 rounded-xl p-3 text-center shadow-sm">
                <div className="w-8 h-8 rounded-lg bg-[#0F172A] text-teal-300 flex items-center justify-center mx-auto mb-2">
                  <Icon className="w-4 h-4" />
                </div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-teal-700">{i + 1}. {step.label}</div>
                <div className="text-[11px] text-slate-500 mt-0.5">{step.detail}</div>
              </div>
            )
          })}
        </div>
      </section>

      {/* Honest Status Legend */}
      <section className="bg-slate-50 border border-slate-200 rounded-xl p-4">
        <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">Honest Status Legend</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3">
          {STATUS_LEGEND.map((s) => (
            <div key={s.status} className="space-y-1">
              <StatusBadge status={s.status} />
              <p className="text-[11px] text-slate-600 leading-snug">{s.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Category 1 */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <CheckCircle2 className="w-5 h-5 text-teal-700" />
          <div>
            <h2 className="text-base font-extrabold text-[#0F172A]">1. Core Implemented Features</h2>
            <p className="text-xs text-slate-500">Preserved, backed by live APIs and MongoDB, and verified by automated + browser tests.</p>
          </div>
        </div>
        <FeatureTable items={CORE_FEATURES} showLink />
      </section>

      {/* Category 2 */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <FlaskConical className="w-5 h-5 text-sky-700" />
          <div>
            <h2 className="text-base font-extrabold text-[#0F172A]">2. Lightweight Prototype Features</h2>
            <p className="text-xs text-slate-500">Small, honest, demonstrable capabilities clearly labeled with current technical limits.</p>
          </div>
        </div>
        <FeatureTable items={PROTOTYPE_FEATURES} showLink />
      </section>

      {/* Category 3 */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <Layers className="w-5 h-5 text-slate-600" />
          <div>
            <h2 className="text-base font-extrabold text-[#0F172A]">3. Future Integrations (Not Built Yet)</h2>
            <p className="text-xs text-slate-500">Architecture-ready roadmap items. No unnecessary backend infrastructure or simulated responses added.</p>
          </div>
        </div>
        <FeatureTable items={FUTURE_INTEGRATIONS} />
      </section>
    </div>
  )
}
