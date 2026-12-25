import React, { useCallback, useEffect, useState } from 'react'
import { ShieldCheck, AlertCircle, CheckCircle2, Camera } from 'lucide-react'
import QrCameraModal from '../components/ui/QrCameraModal'
import {
  createVerificationRequest,
  getOutgoingRequests,
  redeemPresentation,
  listSchemas,
  verifyVC,
} from '../services/sentinelService'

const SCHEMA_CLAIM_OPTIONS = {
  academic_qualification_v1: ['program', 'institution', 'graduation_year', 'cgpa'],
  scholarship_eligibility_v1: ['scholarship_program', 'eligibility_band', 'academic_year'],
  vocational_certificate_v1: ['course_name', 'level', 'grade'],
}

function extractToken(raw) {
  const clean = String(raw || '').trim()
  if (clean.startsWith('SENTINEL1X:')) {
    return clean.slice('SENTINEL1X:'.length).trim()
  }
  if (clean.includes('token=')) {
    try {
      const u = new URL(clean)
      return u.searchParams.get('token') || clean
    } catch {
      const m = clean.match(/token=([^&\s]+)/)
      if (m) return decodeURIComponent(m[1])
    }
  }
  return clean
}

function FileHashCheck({ expected }) {
  const [match, setMatch] = useState(null)
  const check = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer())
    const hex = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
    setMatch(hex === expected.replace(/^0x/, ''))
  }
  return (
    <div className="mt-2 space-y-1">
      <label className="block text-xs text-slate-600">
        Verify a received PDF matches original hash:{' '}
        <input type="file" accept="application/pdf" onChange={check} className="mt-1 block text-xs" />
      </label>
      {match !== null && (
        <div className={`text-xs font-bold ${match ? 'text-teal-700' : 'text-red-700'}`}>
          {match ? 'Original file verified (SHA-256 matches).' : 'Warning: file is different or altered.'}
        </div>
      )}
    </div>
  )
}

export default function VerifierPage() {
  const [schemas, setSchemas] = useState([])
  const [requests, setRequests] = useState([])
  const [holderEmail, setHolderEmail] = useState('')
  const [schemaId, setSchemaId] = useState('academic_qualification_v1')
  const [selectedClaims, setSelectedClaims] = useState(['program', 'cgpa', 'graduation_year'])
  const [purpose, setPurpose] = useState('Scholarship eligibility review')
  const [tokenInput, setTokenInput] = useState('')
  const [statusCredId, setStatusCredId] = useState('')
  const [statusResult, setStatusResult] = useState(null)
  const [result, setResult] = useState(null)
  const [cameraOpen, setCameraOpen] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  async function load() {
    try {
      const [sRes, oRes] = await Promise.all([listSchemas(), getOutgoingRequests()])
      setSchemas(sRes.data.schemas || [])
      setRequests(oRes.data.requests || [])
    } catch (e) {
      setError(e.response?.data?.error?.message || e.response?.data?.detail || 'Unable to load verifier workspace.')
    }
  }

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const tokenParam = params.get('token')
    if (tokenParam) {
      setTokenInput(tokenParam.trim())
    }
    load()
  }, [])

  const onSchemaChange = (nextId) => {
    setSchemaId(nextId)
    setSelectedClaims(SCHEMA_CLAIM_OPTIONS[nextId] || ['program', 'cgpa'])
  }

  const toggleClaim = (claim) => {
    setSelectedClaims((prev) => (prev.includes(claim) ? prev.filter((c) => c !== claim) : [...prev, claim]))
  }

  const handleRequest = async (e) => {
    e.preventDefault()
    setError('')
    setMessage('')
    if (selectedClaims.length === 0) {
      setError('Select at least 1 field to request.')
      return
    }
    try {
      await createVerificationRequest({
        holder_email: holderEmail.trim(),
        schema_id: schemaId,
        requested_claims: selectedClaims,
        purpose,
        expires_in_minutes: 60,
      })
      setMessage('Verification request sent to citizen for consent.')
      setHolderEmail('')
      await load()
    } catch (err) {
      setError(err.response?.data?.error?.message || err.response?.data?.detail || 'Request failed')
    }
  }

  const redeemTokenDirect = useCallback(async (rawTok) => {
    const tok = extractToken(rawTok)
    if (!tok) return
    setError('')
    setMessage('')
    setResult(null)
    try {
      const { data } = await redeemPresentation(tok)
      setResult(data)
      if (data.credential_id) setStatusCredId(data.credential_id)
      setTokenInput('')
    } catch (err) {
      setError(err.response?.data?.error?.message || err.response?.data?.detail || 'Presentation redemption failed')
    }
  }, [])

  const handleRedeem = async (e) => {
    e.preventDefault()
    await redeemTokenDirect(tokenInput)
  }

  const handleCameraScan = useCallback((raw) => {
    setCameraOpen(false)
    const tok = extractToken(raw)
    setTokenInput(tok)
    redeemTokenDirect(tok)
  }, [redeemTokenDirect])

  const handleCheckStatus = async (e) => {
    e.preventDefault()
    setError('')
    setStatusResult(null)
    try {
      const { data } = await verifyVC({ credential_id: statusCredId.trim() })
      setStatusResult(data)
    } catch (err) {
      setError(err.response?.data?.error?.message || err.response?.data?.detail || 'Status check failed')
    }
  }

  const claimOptions = SCHEMA_CLAIM_OPTIONS[schemaId] || ['program', 'institution', 'graduation_year', 'cgpa']

  return (
    <div className="space-y-8 pb-12 pt-2">
      <div>
        <h1 className="text-2xl font-extrabold text-[#0F172A] flex items-center gap-2">
          <ShieldCheck className="w-6 h-6 text-[#0D9488]" /> Verifier Console
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Request minimum necessary fields for a stated purpose, or redeem any citizen&apos;s 1× QR proof.
        </p>
      </div>

      {error && (
        <div role="alert" className="flex items-center gap-2 p-3 rounded-lg bg-red-50 border border-red-200 text-red-800 text-sm">
          <AlertCircle className="w-4 h-4 shrink-0" /> <span>{error}</span>
        </div>
      )}
      {message && (
        <div role="status" className="flex items-center gap-2 p-3 rounded-lg bg-teal-50 border border-teal-200 text-teal-800 text-sm">
          <CheckCircle2 className="w-4 h-4 shrink-0" /> <span>{message}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form onSubmit={handleRequest} className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4 shadow-sm">
          <h2 className="text-lg font-bold text-[#0F172A]">Create Consent Request</h2>
          <div>
            <label htmlFor="vr-email" className="block text-sm font-medium text-slate-700 mb-1">Citizen email</label>
            <input
              id="vr-email"
              type="email"
              required
              placeholder="citizen@sentinel.demo"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              value={holderEmail}
              onChange={(e) => setHolderEmail(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="vr-schema" className="block text-sm font-medium text-slate-700 mb-1">Credential type</label>
            <select id="vr-schema" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white" value={schemaId} onChange={(e) => onSchemaChange(e.target.value)}>
              {schemas.length === 0 ? (
                <option value="academic_qualification_v1">Academic Qualification</option>
              ) : (
                schemas.map((s) => (
                  <option key={s.schema_id} value={s.schema_id}>{s.name || s.title || s.schema_id}</option>
                ))
              )}
            </select>
          </div>
          <div>
            <span className="block text-sm font-medium text-slate-700 mb-1.5">Select fields to request</span>
            <div className="flex flex-wrap gap-2 text-xs">
              {claimOptions.map((c) => {
                const checked = selectedClaims.includes(c)
                return (
                  <label key={c} className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border cursor-pointer ${checked ? 'bg-teal-50 border-teal-300 text-teal-900 font-semibold' : 'bg-slate-50 border-slate-200 text-slate-600'}`}>
                    <input type="checkbox" checked={checked} onChange={() => toggleClaim(c)} />
                    <span>{c.replace(/_/g, ' ')}</span>
                  </label>
                )
              })}
            </div>
          </div>
          <div>
            <label htmlFor="vr-purpose" className="block text-sm font-medium text-slate-700 mb-1">Stated purpose</label>
            <input id="vr-purpose" type="text" required minLength={5} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" value={purpose} onChange={(e) => setPurpose(e.target.value)} />
          </div>
          <button type="submit" className="px-5 py-2.5 rounded-lg bg-[#0F172A] text-white text-sm font-semibold hover:bg-[#1E3A5F]">
            Send Request
          </button>
        </form>

        <form onSubmit={handleRedeem} className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4 shadow-sm">
          <h2 className="text-lg font-bold text-[#0F172A]">Redeem 1× QR Proof</h2>
          <p className="text-xs text-slate-500">
            Paste a scanned QR link/token, or upload a QR image. Tokens are stored strictly as SHA-256 hashes and are replay-protected.
          </p>
          <input
            type="text"
            required
            placeholder="Paste QR link or presentation token..."
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
            value={tokenInput}
            onChange={(e) => setTokenInput(e.target.value)}
          />
          <div className="flex flex-wrap items-center gap-2.5">
            <button type="submit" className="px-5 py-2.5 rounded-lg bg-[#0D9488] text-white text-sm font-semibold hover:bg-teal-700">
              Verify Presentation
            </button>
            <button
              type="button"
              onClick={() => setCameraOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg border border-[#0D9488] bg-teal-50 text-teal-900 text-xs font-bold hover:bg-teal-100"
            >
              <Camera className="w-4 h-4 text-[#0D9488]" /> Scan QR (Camera)
            </button>
          </div>
          <QrCameraModal open={cameraOpen} onClose={() => setCameraOpen(false)} onScan={handleCameraScan} />

          {result && (
            <div className="mt-4 p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3 text-sm">
              <div className="flex items-center justify-between">
                <span className="font-bold text-[#0F172A]">Verification Result</span>
                <span className={`px-2.5 py-0.5 rounded font-bold text-xs ${
                  result.verification.outcome === 'VALID'
                    ? 'bg-teal-100 text-teal-800'
                    : result.verification.outcome === 'DOCUMENT_HASH_VERIFIED'
                      ? 'bg-amber-100 text-amber-800'
                      : 'bg-red-100 text-red-800'
                }`}>
                  {result.verification.outcome}
                </span>
              </div>
              <p className="text-xs text-slate-600">{result.verification.reason}</p>
              <div className="border-t border-slate-200 pt-2">
                <p className="text-xs font-bold text-slate-700 mb-1.5">Approved Claims Disclosed ONLY:</p>
                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs bg-white p-3 rounded-lg border border-slate-200">
                  {Object.entries(result.disclosed_claims || {}).map(([k, v]) => (
                    <React.Fragment key={k}>
                      <dt className="text-slate-500 font-semibold capitalize">{k.replace(/_/g, ' ')}</dt>
                      <dd className="text-slate-900 font-bold break-all">{String(v)}</dd>
                    </React.Fragment>
                  ))}
                </dl>
              </div>
              {result.commitment_hash && (
                <div className="text-[11px] text-slate-600 font-mono break-all space-y-0.5">
                  {result.token_sha256_hash && <div>Token SHA-256: {result.token_sha256_hash}</div>}
                  {result.transfer_payload_sha256 && <div>Claims SHA-256: {result.transfer_payload_sha256}</div>}
                  <div>Commitment: {result.commitment_hash}</div>
                  {result.source_document_sha256 && <FileHashCheck key={result.source_document_sha256} expected={result.source_document_sha256} />}
                </div>
              )}
              <p className="text-[11px] text-slate-500">
                Uses remaining: <strong>{result.uses_remaining}</strong>
              </p>
            </div>
          )}
        </form>
      </div>

      <form onSubmit={handleCheckStatus} className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3 shadow-sm">
        <h2 className="text-base font-bold text-[#0F172A]">Re-Verify Credential Revocation &amp; Signature Status</h2>
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            required
            placeholder="Credential UUID..."
            className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
            value={statusCredId}
            onChange={(e) => setStatusCredId(e.target.value)}
          />
          <button type="submit" className="px-4 py-2 rounded-lg bg-[#0F172A] text-white text-sm font-semibold hover:bg-[#1E3A5F]">
            Check Current Status
          </button>
        </div>
        {statusResult && (
          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-slate-700">{statusResult.reason}</span>
            <span className={`px-2 py-0.5 rounded font-bold ${statusResult.outcome === 'VALID' ? 'bg-teal-100 text-teal-800' : 'bg-red-100 text-red-800'}`}>
              {statusResult.outcome}
            </span>
          </div>
        )}
      </form>

      <section className="space-y-3">
        <h2 className="text-lg font-bold text-[#0F172A]">Outgoing Requests ({requests.length})</h2>
        {requests.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-6 text-sm text-slate-500">No requests created yet.</div>
        ) : (
          <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
            {requests.map((r) => (
              <div key={r.request_id} className="p-4 flex flex-wrap items-center justify-between gap-2 text-sm">
                <div>
                  <span className="font-semibold text-[#0F172A]">{r.holder_email}</span>
                  <span className="text-slate-500 text-xs ml-2">({r.requested_claims?.join(', ')}) — {r.purpose}</span>
                </div>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded border bg-slate-100 text-slate-700 border-slate-300">{r.status}</span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
