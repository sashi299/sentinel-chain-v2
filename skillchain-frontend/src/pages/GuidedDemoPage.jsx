import React, { useState } from 'react'
import { Link } from 'react-router-dom'
import { PlayCircle, CheckCircle2, AlertCircle, RotateCcw, Loader2, Shield, ArrowRight, UserCheck, Building2, Wallet } from 'lucide-react'
import api from '../services/api'
import { isFirebaseMode } from '../services/firebaseClient'
import { useAuth } from '../context/AuthContext'

const STEP_LABELS = [
  '1. Upload synthetic certificate (Citizen)',
  '2. Verify AES-256-GCM & SHA-256 fingerprint',
  '3. Issue signed credential (Issuer)',
  '4. Confirm credential in Citizen Wallet',
  '5. Request selected claims (Verifier)',
  '6. Approve partial claims (Citizen)',
  '7. Generate 1× opaque QR presentation',
  '8. Validate presentation (Verifier)',
  '9. Demonstrate replay block (409)',
  '10. Revoke & confirm REVOKED status',
]

function makeSyntheticPdfFile() {
  const minimalPdf = `%PDF-1.4
1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj
2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj
3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj
4 0 obj << /Length 146 >> stream
BT /F1 14 Tf 60 720 Td (Degree Certificate - Synthetic Guided Demo) Tj 0 -24 Td (Program: B.Tech Computer Science) Tj 0 -24 Td (CGPA: 9.20) Tj ET
endstream endobj
5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj
xref
0 6
0000000000 65535 f 
0000000009 00000 n 
0000000058 00000 n 
0000000115 00000 n 
0000000241 00000 n 
0000000438 00000 n 
trailer << /Size 6 /Root 1 0 R >>
startxref
506
%%EOF`
  return new File([minimalPdf], 'guided_demo_degree.pdf', { type: 'application/pdf' })
}

function CloudGuidedDemo() {
  return (
    <div className="max-w-3xl mx-auto space-y-6 pb-12 pt-2">
      <div className="bg-white border border-slate-200 rounded-2xl p-8 shadow-sm space-y-4">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-teal-50 text-teal-800 border border-teal-200 text-xs font-semibold">
          <PlayCircle className="w-4 h-4" /> Live Cloud Walkthrough
        </div>
        <h1 className="text-2xl lg:text-3xl font-extrabold text-[#0F172A]">Try Sentinel Chain Step by Step</h1>
        <p className="text-sm text-slate-600 leading-relaxed">
          On the live website, every role runs in its own isolated account for security. Sign in with each role below to test the full flow end-to-end:
        </p>
        <ol className="space-y-3 text-sm text-slate-700 pt-2">
          <li className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
            <strong className="text-[#0F172A]">1. Issuer</strong> — Sign in at <Link to="/login" className="text-[#0D9488] font-semibold underline">/login</Link> as <code>issuer@sentinel.demo</code>, fill the form, and click <strong>Approve &amp; Sign Credential</strong>.
          </li>
          <li className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
            <strong className="text-[#0F172A]">2. Citizen</strong> — Sign in as <code>citizen@sentinel.demo</code>, open your wallet, click <strong>Share (1× QR)</strong>, pick only the fields to reveal, and generate a scannable QR code.
          </li>
          <li className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
            <strong className="text-[#0F172A]">3. Anyone / Verifier</strong> — Open the QR link on <Link to="/verify" className="text-[#0D9488] font-semibold underline">/verify</Link> to see <strong>VALID</strong> with only approved fields and SHA-256 transfer hashes. Open it a 2nd time to confirm replay blocking.
          </li>
        </ol>
        <div className="flex flex-wrap gap-3 pt-2">
          <Link to="/login" className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#0D9488] text-white text-sm font-bold hover:bg-teal-700">
            Open Sign In <ArrowRight className="w-4 h-4" />
          </Link>
          <Link to="/verify" className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#0F172A] text-white text-sm font-semibold hover:bg-[#1E3A5F]">
            Verify a Proof / QR
          </Link>
        </div>
      </div>
    </div>
  )
}

export default function GuidedDemoPage() {
  if (isFirebaseMode()) return <CloudGuidedDemo />
  return <LocalGuidedDemo />
}

function LocalGuidedDemo() {
  const auth = useAuth()
  const [step, setStep] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [switching, setSwitching] = useState('')

  const [doc, setDoc] = useState(null)
  const [vc, setVc] = useState(null)
  const [reqObj, setReqObj] = useState(null)
  const [pres, setPres] = useState(null)
  const [verifyRes, setVerifyRes] = useState(null)
  const [replayMsg, setReplayMsg] = useState('')
  const [revokedRes, setRevokedRes] = useState(null)

  const getRoleSession = async (role) => {
    const { data } = await api.post('/api/demo/session', { role })
    return data
  }

  const switchRoleUI = async (role) => {
    setSwitching(role)
    setError('')
    try {
      const data = await getRoleSession(role)
      auth.login(data.access_token, data.user)
    } catch (e) {
      setError(e.response?.data?.error?.message || e.response?.data?.detail || 'Guided Demo endpoint unavailable.')
    } finally {
      setSwitching('')
    }
  }

  const reset = () => {
    setStep(0)
    setError('')
    setDoc(null)
    setVc(null)
    setReqObj(null)
    setPres(null)
    setVerifyRes(null)
    setReplayMsg('')
    setRevokedRes(null)
  }

  const runStep = async (targetStep) => {
    setBusy(true)
    setError('')
    try {
      if (targetStep === 1) {
        const s = await getRoleSession('citizen')
        auth.login(s.access_token, s.user)
        const fd = new FormData()
        fd.append('file', makeSyntheticPdfFile())
        const { data } = await api.post('/api/documents/upload', fd, {
          headers: { Authorization: `Bearer ${s.access_token}`, 'Content-Type': 'multipart/form-data' },
        })
        setDoc(data.document)
        setStep(2)
      } else if (targetStep === 3) {
        const s = await getRoleSession('issuer')
        auth.login(s.access_token, s.user)
        const { data } = await api.post(
          '/api/credentials/issue',
          {
            schema_id: 'academic_qualification_v1',
            holder_email: 'guided.citizen@sentinel.demo',
            claims: {
              program: 'B.Tech Computer Science (Guided Demo)',
              institution: 'Guided Demo National University',
              graduation_year: 2026,
              cgpa: 9.2,
            },
            source_document_id: doc.document_id,
            is_demo: true,
          },
          { headers: { Authorization: `Bearer ${s.access_token}` } }
        )
        setVc(data.credential)
        setStep(3)
      } else if (targetStep === 4) {
        const s = await getRoleSession('citizen')
        auth.login(s.access_token, s.user)
        const { data } = await api.get('/api/credentials/wallet', {
          headers: { Authorization: `Bearer ${s.access_token}` },
        })
        const found = (data.credentials || []).find((c) => c.credential_id === vc.credential_id)
        if (!found) throw new Error('Issued credential not found in citizen wallet.')
        setStep(4)
      } else if (targetStep === 5) {
        const s = await getRoleSession('verifier')
        auth.login(s.access_token, s.user)
        const { data } = await api.post(
          '/api/consent/requests',
          {
            holder_email: 'guided.citizen@sentinel.demo',
            schema_id: 'academic_qualification_v1',
            requested_claims: ['program', 'cgpa', 'graduation_year'],
            purpose: 'Guided demo scholarship eligibility check',
            expires_in_minutes: 30,
          },
          { headers: { Authorization: `Bearer ${s.access_token}` } }
        )
        setReqObj(data.request)
        setStep(5)
      } else if (targetStep === 6) {
        const s = await getRoleSession('citizen')
        auth.login(s.access_token, s.user)
        const { data } = await api.post(
          `/api/consent/requests/${reqObj.request_id}/approve`,
          {
            credential_id: vc.credential_id,
            approved_claims: ['program', 'cgpa'], // graduation_year intentionally omitted!
            presentation_ttl_minutes: 10,
            one_time_use: true,
          },
          { headers: { Authorization: `Bearer ${s.access_token}` } }
        )
        setPres(data)
        setStep(7)
      } else if (targetStep === 8) {
        const s = await getRoleSession('verifier')
        auth.login(s.access_token, s.user)
        const { data } = await api.post(
          '/api/consent/presentations/redeem',
          { presentation_token: pres.presentation_token },
          { headers: { Authorization: `Bearer ${s.access_token}` } }
        )
        setVerifyRes(data)
        setStep(8)
      } else if (targetStep === 9) {
        const s = await getRoleSession('verifier')
        try {
          await api.post(
            '/api/consent/presentations/redeem',
            { presentation_token: pres.presentation_token },
            { headers: { Authorization: `Bearer ${s.access_token}` } }
          )
          setError('Unexpected: replay was allowed!')
        } catch (err) {
          const code = err.response?.status
          const msg = err.response?.data?.error?.message || err.response?.data?.detail || 'Replay blocked'
          setReplayMsg(`HTTP ${code}: ${msg}`)
          setStep(9)
        }
      } else if (targetStep === 10) {
        const ok = window.confirm('Revoke this demo credential and re-verify it?')
        if (!ok) {
          setBusy(false)
          return
        }
        const s = await getRoleSession('issuer')
        auth.login(s.access_token, s.user)
        await api.post(
          `/api/credentials/${vc.credential_id}/revoke`,
          { reason: 'Guided demo revocation step' },
          { headers: { Authorization: `Bearer ${s.access_token}` } }
        )
        const { data } = await api.post('/api/credentials/verify', { credential_id: vc.credential_id })
        setRevokedRes(data)
        setStep(10)
      }
    } catch (e) {
      setError(e.response?.data?.error?.message || e.response?.data?.detail || e.message || 'Step failed')
    } finally {
      setBusy(false)
    }
  }

  const nextAction = () => {
    if (step === 0) return { label: 'Run Steps 1–2: Upload & Encrypt PDF', target: 1 }
    if (step === 2) return { label: 'Run Step 3: Issue Hybrid Signed VC', target: 3 }
    if (step === 3) return { label: 'Run Step 4: Verify in Citizen Wallet', target: 4 }
    if (step === 4) return { label: 'Run Step 5: Verifier Requests 3 Claims', target: 5 }
    if (step === 5) return { label: 'Run Steps 6–7: Approve 2 Claims & Generate QR', target: 6 }
    if (step === 7) return { label: 'Run Step 8: Verifier Validates QR', target: 8 }
    if (step === 8) return { label: 'Run Step 9: Attempt QR Replay', target: 9 }
    if (step === 9) return { label: 'Run Step 10: Revoke & Re-Verify', target: 10 }
    return null
  }

  const cta = nextAction()

  return (
    <div className="space-y-6 pb-12">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider px-2.5 py-1 rounded bg-teal-50 text-teal-800 border border-teal-200 mb-2">
            <PlayCircle className="w-3.5 h-3.5" /> Real Backend APIs · Separate MongoDB Accounts
          </div>
          <h1 className="text-2xl font-extrabold text-[#0F172A]">Guided 10-Step Demo</h1>
          <p className="text-sm text-slate-600 mt-1">
            Every step hits the real FastAPI backend, real <strong>AES-256-GCM</strong> encryption, real <strong>Ed25519 + ML-DSA-44</strong> signing, and real MongoDB persistence.
          </p>
        </div>
        <button
          onClick={reset}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <RotateCcw className="w-3.5 h-3.5" /> Restart Demo
        </button>
      </div>

      {/* Convenient Role Switcher (real JWT swap, no platform_admin) */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 shadow-sm">
        <div className="text-xs text-slate-600">
          <strong className="text-[#0F172A]">Active Demo Role Switcher:</strong>{' '}
          {auth?.isAuthenticated ? (
            <span>Signed in as <strong>{auth.user?.email}</strong> ({auth.canonicalRole})</span>
          ) : (
            <span>Not signed in yet</span>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {[
            { role: 'issuer', label: 'Switch: Issuer', icon: Building2 },
            { role: 'citizen', label: 'Switch: Citizen', icon: Wallet },
            { role: 'verifier', label: 'Switch: Verifier', icon: UserCheck },
          ].map(({ role, label, icon: Icon }) => (
            <button
              key={role}
              type="button"
              disabled={!!switching}
              onClick={() => switchRoleUI(role)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                auth?.canonicalRole === role
                  ? 'bg-[#0F172A] text-white border-[#0F172A]'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {switching === role ? 'Switching...' : label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div role="alert" className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Progress Bar + Next Action */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-5">
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
            <span>Progress</span>
            <span>{step} / 10 steps completed</span>
          </div>
          <div className="h-2.5 bg-slate-100 rounded-full overflow-hidden">
            <div className="h-full bg-[#0D9488] transition-all duration-300" style={{ width: `${(step / 10) * 100}%` }} />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          {cta ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => runStep(cta.target)}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#0D9488] text-white text-sm font-bold hover:bg-teal-700 disabled:opacity-60"
            >
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <ArrowRight className="w-4 h-4" />}
              {busy ? 'Executing live API call...' : cta.label}
            </button>
          ) : (
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-teal-50 text-teal-900 border border-teal-200 text-sm font-bold">
              <CheckCircle2 className="w-4 h-4 text-teal-600" /> All 10 Guided Demo steps completed live!
            </div>
          )}
          <span className="text-[11px] text-slate-500 flex items-center gap-1">
            <Shield className="w-3.5 h-3.5" /> Zero PII on-chain · Chain status: NOT_ANCHORED
          </span>
        </div>

        {/* Step Checklist Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2 pt-2">
          {STEP_LABELS.map((lbl, idx) => {
            const done = step >= idx + 1
            return (
              <div
                key={lbl}
                className={`px-3 py-2 rounded-lg border text-xs flex items-center gap-2 ${
                  done ? 'bg-teal-50 border-teal-200 text-teal-900 font-semibold' : 'bg-slate-50 border-slate-200 text-slate-600'
                }`}
              >
                <CheckCircle2 className={`w-4 h-4 shrink-0 ${done ? 'text-teal-600' : 'text-slate-300'}`} />
                <span>{lbl}</span>
              </div>
            )
          })}
        </div>
      </div>

      {/* Live Output Evidence Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {doc && (
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-1.5 text-xs shadow-sm">
            <h2 className="text-sm font-bold text-[#0F172A]">Steps 1–2: Encrypted Upload Evidence</h2>
            <p>Badge: <strong>{doc.verification_badge}</strong> (never auto-verified)</p>
            <p>Encryption: <strong>{doc.encryption_algorithm}</strong> ({doc.encryption_mode})</p>
            <p className="font-mono break-all text-[11px] text-slate-600">SHA-256: {doc.sha256_hash}</p>
          </div>
        )}

        {vc && (
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-1.5 text-xs shadow-sm">
            <h2 className="text-sm font-bold text-[#0F172A]">Steps 3–4: Signed Credential Evidence</h2>
            <p>ID: <code className="bg-slate-100 px-1 rounded">{vc.credential_id}</code></p>
            <p>Signatures: <strong>Ed25519 + {vc.pqc_algorithm}</strong> · Chain: <strong>{vc.chain_status}</strong></p>
            <p className="font-mono break-all text-[11px] text-slate-600">Commitment: {vc.commitment_hash}</p>
          </div>
        )}

        {pres && (
          <div className="bg-white border border-slate-200 rounded-xl p-5 flex items-center gap-4 text-xs shadow-sm">
            <img
              src={`data:image/png;base64,${pres.qr_code_base64}`}
              alt="Guided demo one-time QR"
              className="w-28 h-28 rounded border border-slate-300 bg-white p-1 shrink-0"
            />
            <div className="space-y-1 min-w-0">
              <h2 className="text-sm font-bold text-[#0F172A]">Steps 6–7: Selective 1× QR</h2>
              <p>Disclosed ONLY: <strong>{pres.disclosed_claim_keys.join(', ')}</strong></p>
              <p className="text-slate-500">Original PDF &amp; <code>graduation_year</code> omitted.</p>
            </div>
          </div>
        )}

        {verifyRes && (
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-1.5 text-xs shadow-sm">
            <h2 className="text-sm font-bold text-[#0F172A]">Step 8: Verifier Result</h2>
            <p>Outcome: <strong className="text-teal-700">{verifyRes.verification.outcome}</strong> · Hybrid PQC: <strong>{String(verifyRes.verification.checks.pqc_verified)}</strong> · Commitment: <strong>{String(verifyRes.verification.checks.commitment_verified)}</strong></p>
            <dl className="bg-slate-50 p-3 rounded-lg border border-slate-200 grid grid-cols-2 gap-1.5 text-xs">
              {Object.entries(verifyRes.disclosed_claims || {}).map(([k, v]) => (
                <React.Fragment key={k}>
                  <dt className="text-slate-500 font-semibold capitalize">{k.replace(/_/g, ' ')}</dt>
                  <dd className="text-slate-900 font-bold break-all">{String(v)}</dd>
                </React.Fragment>
              ))}
            </dl>
          </div>
        )}

        {replayMsg && (
          <div className="bg-red-50 border border-red-200 rounded-xl p-5 space-y-1 text-xs text-red-900">
            <h2 className="text-sm font-bold">Step 9: Replay Attack Blocked</h2>
            <p>{replayMsg}</p>
          </div>
        )}

        {revokedRes && (
          <div className="bg-red-50 border border-red-200 rounded-xl p-5 space-y-1 text-xs text-red-900">
            <h2 className="text-sm font-bold">Step 10: Post-Revocation Check</h2>
            <p>Outcome: <strong>{revokedRes.outcome}</strong> — {revokedRes.reason}</p>
          </div>
        )}
      </div>
    </div>
  )
}
