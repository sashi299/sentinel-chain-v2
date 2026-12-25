import React, { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ShieldCheck, ShieldAlert, Search, ExternalLink, CheckCircle2, XCircle, Loader2, Info, ArrowRight, QrCode, Camera } from 'lucide-react'
import { verifyVC, redeemPublicPresentation } from '../services/sentinelService'
import QrCameraModal from '../components/ui/QrCameraModal'

function outcomeBadgeClass(outcome) {
  if (outcome === 'VALID') return 'bg-teal-50 text-teal-800 border-teal-200'
  if (outcome === 'DOCUMENT_HASH_VERIFIED') return 'bg-amber-50 text-amber-800 border-amber-200'
  if (outcome === 'REVOKED' || outcome === 'INVALID_SIGNATURE' || outcome === 'EXPIRED') return 'bg-red-50 text-red-800 border-red-200'
  return 'bg-amber-50 text-amber-800 border-amber-200'
}

export default function VerifyPage() {
  const [credentialId, setCredentialId] = useState('')
  const [qrToken, setQrToken] = useState('')
  const [qrResult, setQrResult] = useState(null)
  const [qrLoading, setQrLoading] = useState(false)
  const [qrError, setQrError] = useState('')
  const [cameraOpen, setCameraOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')
  const autoRedeemedTokenRef = useRef('')

  const redeemTokenNow = useCallback(async (rawTok) => {
    const clean = String(rawTok || '').trim()
    if (!clean) return
    setQrToken(clean)
    setQrLoading(true)
    setQrError('')
    setQrResult(null)
    try {
      const { data } = await redeemPublicPresentation(clean)
      setQrResult(data)
    } catch (err) {
      setQrError(
        err.response?.data?.error?.message ||
          err.response?.data?.detail ||
          'Restricted QR: This 1× QR can only be scanned inside an authorized Issuer Console.'
      )
    } finally {
      setQrLoading(false)
    }
  }, [])

  const runVerify = async (idToCheck) => {
    const clean = (idToCheck || '').trim()
    if (!clean) return
    setLoading(true)
    setError('')
    setResult(null)
    try {
      const { data } = await verifyVC({ credential_id: clean })
      setResult(data)
    } catch (err) {
      setError(
        err.response?.data?.error?.message ||
          err.response?.data?.detail ||
          'Verification API unavailable. Confirm FastAPI is running on port 8000.'
      )
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const idParam = params.get('id')
    const tokenParam = params.get('token')
    if (tokenParam) {
      const clean = tokenParam.trim()
      if (autoRedeemedTokenRef.current !== clean) {
        autoRedeemedTokenRef.current = clean
        redeemTokenNow(clean)
      }
    }
    if (idParam) {
      setCredentialId(idParam)
      runVerify(idParam)
    }
  }, [redeemTokenNow])

  const handleRevealPublicQR = () => redeemTokenNow(qrToken)

  const handleScannedText = useCallback((rawValue) => {
    setCameraOpen(false)
    setQrError('')
    const raw = String(rawValue || '').trim()
    if (!raw) return
    if (raw.startsWith('SENTINEL1X:')) {
      const tok = raw.slice('SENTINEL1X:'.length).trim()
      autoRedeemedTokenRef.current = tok
      redeemTokenNow(tok)
      return
    }
    if (raw.includes('token=')) {
      const m = raw.match(/token=([^&\s]+)/)
      if (m) {
        const tok = decodeURIComponent(m[1])
        autoRedeemedTokenRef.current = tok
        redeemTokenNow(tok)
        return
      }
    }
    setCredentialId(raw)
    runVerify(raw)
  }, [redeemTokenNow])

  const handleSubmit = (e) => {
    e.preventDefault()
    const clean = credentialId.trim()
    if (clean.startsWith('SENTINEL1X:')) {
      const tok = clean.slice('SENTINEL1X:'.length).trim()
      autoRedeemedTokenRef.current = tok
      redeemTokenNow(tok)
      return
    }
    if (clean.includes('token=')) {
      const m = clean.match(/token=([^&\s]+)/)
      if (m) {
        const tok = decodeURIComponent(m[1])
        autoRedeemedTokenRef.current = tok
        redeemTokenNow(tok)
        return
      }
    }
    runVerify(clean)
  }

  const checks = result?.checks || {}

  return (
    <div className="max-w-3xl mx-auto space-y-6 pb-12">
      <div className="bg-white border border-slate-200 rounded-2xl p-8 shadow-sm space-y-3">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-teal-50 text-teal-800 border border-teal-200 text-xs font-semibold">
          <ShieldCheck className="w-4 h-4" /> SENTINEL CHAIN Verification Portal
        </div>
        <h1 className="text-2xl lg:text-3xl font-extrabold text-[#0F172A]">Verify an Issued Credential</h1>
        <p className="text-sm text-slate-600 leading-relaxed">
          Performs live verification against the authorized issuer registry, schema rules, digital signature, salted SHA-256 commitment hash, expiry, and revocation status.
        </p>

        <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-3 pt-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
            <input
              type="text"
              required
              placeholder="Paste Credential UUID or SENTINEL1X:... token..."
              className="w-full rounded-lg border border-slate-300 pl-10 pr-3.5 py-2.5 text-sm font-mono focus:border-[#0D9488]"
              value={credentialId}
              onChange={(e) => setCredentialId(e.target.value)}
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#0F172A] text-white text-sm font-semibold hover:bg-[#1E3A5F] disabled:opacity-60"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
            {loading ? 'Verifying...' : 'Verify Credential'}
          </button>
          <button
            type="button"
            onClick={() => setCameraOpen(true)}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#0D9488] text-white text-xs font-bold hover:bg-teal-700 shrink-0"
          >
            <Camera className="w-4 h-4" /> Scan QR (Camera)
          </button>
        </form>
        <QrCameraModal open={cameraOpen} onClose={() => setCameraOpen(false)} onScan={handleScannedText} />

        {!qrToken && (
          <div className="pt-2">
            <Link to="/verifier" className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0D9488] hover:underline">
              Need to create a verification request or redeem a 1× QR token? Open Verifier Console <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        )}
      </div>

      {qrToken && (
        <div className="bg-teal-50 border border-teal-200 rounded-2xl p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="space-y-1 min-w-0">
              <p className="text-sm font-bold text-teal-900 flex items-center gap-2">
                <QrCode className="w-4 h-4" /> 1× QR Presentation {qrLoading ? 'Verifying…' : qrResult ? 'Verified & Consumed' : qrError ? 'Rejected / Used' : 'Detected'}
              </p>
              <p className="text-xs text-teal-800">
                Single-use QR auto-verifies on scan and permanently burns the token (any 2nd scan is blocked with HTTP 409).
              </p>
              <p className="text-[11px] font-mono text-teal-700 truncate">{qrToken}</p>
            </div>
            <div className="flex flex-wrap gap-2 shrink-0">
              <button
                type="button"
                disabled={qrLoading}
                onClick={handleRevealPublicQR}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#0D9488] text-white text-xs font-bold hover:bg-teal-700 disabled:opacity-60 transition-colors"
              >
                {qrLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ShieldCheck className="w-3.5 h-3.5" />}
                {qrLoading ? 'Verifying...' : 'Re-Check Token (1×)'}
              </button>
            </div>
          </div>

          {qrError && (
            <div role="alert" className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs font-semibold flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>{qrError}</span>
            </div>
          )}

          {qrResult && (
            <div className="bg-white border border-teal-200 rounded-xl p-5 space-y-3 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">Issued by {qrResult.issuer_name}</p>
                  <p className="text-xs text-slate-600">{qrResult.verification?.reason}</p>
                </div>
                <span className={`px-3 py-1 rounded-lg border text-xs font-extrabold ${outcomeBadgeClass(qrResult.verification?.outcome)}`}>
                  {qrResult.verification?.outcome}
                </span>
              </div>
              <div>
                <p className="text-xs font-bold text-slate-700 mb-1.5">Approved Claims Disclosed ONLY:</p>
                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs bg-slate-50 p-3 rounded-lg border border-slate-200">
                  {Object.entries(qrResult.disclosed_claims || {}).map(([k, v]) => (
                    <React.Fragment key={k}>
                      <dt className="text-slate-500 font-semibold">{k}</dt>
                      <dd className="text-slate-900 font-bold break-all">{String(v)}</dd>
                    </React.Fragment>
                  ))}
                </dl>
              </div>
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-1 text-[11px] text-slate-600 font-mono break-all">
                <div>Token SHA-256 (stored only as hash): <strong className="text-slate-900">{qrResult.token_sha256_hash || '—'}</strong></div>
                <div>Disclosed Claims SHA-256: <strong className="text-slate-900">{qrResult.transfer_payload_sha256 || '—'}</strong></div>
                <div>Credential Commitment: <strong className="text-slate-900">{qrResult.commitment_hash}</strong></div>
                <div>Status: <strong className="text-teal-700">Consumed (0 uses remaining · replay blocked)</strong></div>
              </div>
            </div>
          )}
        </div>
      )}

      {error && (
        <div role="alert" className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {result && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs text-slate-500 uppercase tracking-wider font-semibold">Verification Outcome</p>
              <p className="text-sm text-slate-700 mt-0.5">{result.reason}</p>
            </div>
            <span className={`text-sm font-extrabold px-3 py-1 rounded-lg border ${outcomeBadgeClass(result.outcome)}`}>
              {result.outcome}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
            {[
              ['Issuer Trusted (Active Org)', checks.issuer_trusted],
              ['Schema Valid', checks.schema_valid],
              [checks.signature_algorithm ? `Signature Valid (${checks.signature_algorithm})` : 'Digital Signature Valid', checks.signature_valid],
              ['Salted Commitment Verified', checks.commitment_verified],
              ['Not Expired', checks.not_expired],
              ['Not Revoked', checks.not_revoked],
            ].map(([label, val]) => (
              <div key={label} className="flex items-center justify-between px-3 py-2 rounded-lg bg-slate-50 border border-slate-200">
                <span className="text-slate-700 font-medium">{label}</span>
                {val === true ? (
                  <CheckCircle2 className="w-4 h-4 text-teal-600" />
                ) : val === false ? (
                  <XCircle className="w-4 h-4 text-red-600" />
                ) : (
                  <span className="text-slate-400">N/A</span>
                )}
              </div>
            ))}
          </div>
          {checks.pqc_verified === true && (
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-teal-50 text-teal-800 border border-teal-200 text-xs font-semibold">
              <CheckCircle2 className="w-3.5 h-3.5" /> Post-Quantum ML-DSA-44 Verified
            </div>
          )}

          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-slate-500 font-semibold">Blockchain Anchor Status</span>
              <span className="font-bold text-slate-900">{result.chain_status || 'NOT_ANCHORED'}</span>
            </div>
            {result.explorer_url ? (
              <a href={result.explorer_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-[#0D9488] font-semibold hover:underline">
                View on Polygon Amoy Explorer <ExternalLink className="w-3.5 h-3.5" />
              </a>
            ) : (
              <p className="text-slate-500">Not anchored on-chain yet. No simulated transaction hash is shown.</p>
            )}
            {result.commitment_hash && (
              <p className="text-slate-600 break-all">
                Commitment: <code className="bg-white px-1.5 py-0.5 rounded border border-slate-200">{result.commitment_hash}</code>
              </p>
            )}
            {result.source_document_sha256 && (
              <p className="text-slate-600 break-all">
                Bound Document SHA-256: <code className="bg-white px-1.5 py-0.5 rounded border border-slate-200">{result.source_document_sha256}</code>
              </p>
            )}
          </div>
        </div>
      )}

      <div className="flex items-start gap-2.5 p-4 rounded-xl bg-slate-100 border border-slate-200 text-slate-700 text-xs">
        <Info className="w-4 h-4 shrink-0 mt-0.5 text-slate-500" />
        <span>Independent prototype using synthetic test data. No third-party compliance certification or government approval is claimed.</span>
      </div>
    </div>
  )
}
