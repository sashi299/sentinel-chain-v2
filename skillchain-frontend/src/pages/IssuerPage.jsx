import React, { useCallback, useEffect, useState } from 'react'
import { Building2, AlertCircle, CheckCircle2, Ban, Copy, Check, Camera, ShieldCheck, ShieldAlert, X, Loader2, Download } from 'lucide-react'
import { listSchemas, listIssuedVCs, issueVC, revokeVC, redeemIssuerPresentation } from '../services/sentinelService'
import QrCameraModal from '../components/ui/QrCameraModal'

const SCHEMA_FIELDS = {
  academic_qualification_v1: [
    { key: 'program', label: 'Program / Degree', type: 'text', placeholder: 'B.Tech Computer Science', defaultVal: 'B.Tech Computer Science' },
    { key: 'institution', label: 'Institution Name', type: 'text', placeholder: 'National Institute of Technology', defaultVal: 'National Institute of Technology' },
    { key: 'graduation_year', label: 'Graduation Year', type: 'number', placeholder: '2026', defaultVal: '2026' },
    { key: 'cgpa', label: 'CGPA / Score', type: 'number', step: '0.01', placeholder: '8.9', defaultVal: '8.9' },
  ],
  scholarship_eligibility_v1: [
    { key: 'scholarship_program', label: 'Scholarship Program', type: 'text', placeholder: 'Merit Scholarship', defaultVal: 'Merit Scholarship' },
    { key: 'eligibility_band', label: 'Eligibility Band', type: 'text', placeholder: 'Tier A', defaultVal: 'Tier A' },
    { key: 'academic_year', label: 'Academic Year', type: 'text', placeholder: '2026-27', defaultVal: '2026-27' },
  ],
  vocational_certificate_v1: [
    { key: 'course_name', label: 'Course Name', type: 'text', placeholder: 'Cloud Security Essentials', defaultVal: 'Cloud Security Essentials' },
    { key: 'level', label: 'Skill Level', type: 'text', placeholder: 'Level 4', defaultVal: 'Level 4' },
    { key: 'grade', label: 'Grade', type: 'text', placeholder: 'A', defaultVal: 'A' },
  ],
}

function defaultsForSchema(sid) {
  const fields = SCHEMA_FIELDS[sid] || SCHEMA_FIELDS.academic_qualification_v1
  return Object.fromEntries(fields.map((f) => [f.key, f.defaultVal]))
}

export default function IssuerPage() {
  const [schemas, setSchemas] = useState([])
  const [issued, setIssued] = useState([])
  const [schemaId, setSchemaId] = useState('academic_qualification_v1')
  const [holderEmail, setHolderEmail] = useState('')
  const [claimValues, setClaimValues] = useState(() => defaultsForSchema('academic_qualification_v1'))
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [copiedId, setCopiedId] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [cameraOpen, setCameraOpen] = useState(false)
  const [scanModal, setScanModal] = useState(null)

  const handleDownloadOriginalFile = (tf) => {
    if (!tf?.file_base64) return
    const bin = atob(tf.file_base64)
    const bytes = new Uint8Array(bin.length)
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
    const blob = new Blob([bytes], { type: tf.mime_type || 'application/octet-stream' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = tf.filename || 'document'
    a.click()
    URL.revokeObjectURL(url)
  }

  const handleDownloadProofReceipt = (scanData) => {
    const receipt = {
      type: 'SentinelChainVerifiedProofReceipt',
      verified_at: new Date().toISOString(),
      outcome: scanData.verification?.outcome || 'UNKNOWN',
      reason: scanData.verification?.reason || '',
      issuer_name: scanData.issuer_name || '',
      schema_id: scanData.schema_id || '',
      credential_id: scanData.credential_id || null,
      disclosed_claims: scanData.disclosed_claims || {},
      hashes: {
        token_sha256_hash: scanData.token_sha256_hash || null,
        transfer_payload_sha256: scanData.transfer_payload_sha256 || null,
        commitment_hash: scanData.commitment_hash || null,
        source_document_sha256: scanData.source_document_sha256 || null,
      },
      hash_integrity_verified: Boolean(scanData.hash_integrity_verified),
      replay_protection: 'single_use_consumed',
      privacy_note: 'Raw citizen PDF is never transmitted inside 1x QR (Share Proof, Not Your PDF).',
    }
    const blob = new Blob([JSON.stringify(receipt, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `sentinel-proof-${String(scanData.token_sha256_hash || Date.now()).slice(0, 12)}.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  const handleDownloadProofReport = (scanData) => {
    const lines = [
      'SENTINEL CHAIN — VERIFIED 1x QR PROOF REPORT',
      '============================================',
      `Verified At : ${new Date().toLocaleString()}`,
      `Outcome     : ${scanData.verification?.outcome || 'UNKNOWN'}`,
      `Reason      : ${scanData.verification?.reason || ''}`,
      `Issuer      : ${scanData.issuer_name || ''}`,
      `Schema      : ${scanData.schema_id || ''}`,
      `Cred ID     : ${scanData.credential_id || 'N/A (Uploaded Document Proof)'}`,
      '',
      'APPROVED DISCLOSED DETAILS:',
      ...Object.entries(scanData.disclosed_claims || {}).map(([k, v]) => `  - ${k}: ${String(v)}`),
      '',
      'CRYPTOGRAPHIC HASHES:',
      `  Token SHA-256  : ${scanData.token_sha256_hash || '—'}`,
      `  Claims SHA-256 : ${scanData.transfer_payload_sha256 || '—'}`,
      `  Commitment     : ${scanData.commitment_hash || '—'}`,
      `  Doc SHA-256    : ${scanData.source_document_sha256 || '—'}`,
      '',
      'Status: Consumed (0 uses remaining - replay blocked)',
      'Note  : Raw citizen PDF is kept private in citizen vault (DPDP data minimisation).',
    ]
    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `sentinel-proof-${String(scanData.token_sha256_hash || Date.now()).slice(0, 12)}.txt`
    a.click()
    URL.revokeObjectURL(url)
  }

  const handleIssuerQrScan = useCallback(async (rawValue) => {
    setCameraOpen(false)
    const raw = String(rawValue || '').trim()
    let tok = ''
    if (raw.startsWith('SENTINEL1X:')) {
      tok = raw.slice('SENTINEL1X:'.length).trim()
    } else if (raw.includes('token=')) {
      const m = raw.match(/token=([^&\s]+)/)
      tok = m ? decodeURIComponent(m[1]) : raw
    } else {
      tok = raw
    }
    if (!tok) return
    setScanModal({ loading: true, data: null, error: '' })
    try {
      const { data } = await redeemIssuerPresentation(tok)
      setScanModal({ loading: false, data, error: '' })
    } catch (err) {
      setScanModal({
        loading: false,
        data: null,
        error:
          err.response?.data?.error?.message ||
          err.response?.data?.detail ||
          'Invalid or already scanned 1× QR code.',
      })
    }
  }, [])

  async function load() {
    setError('')
    try {
      const [sRes, iRes] = await Promise.all([listSchemas(), listIssuedVCs()])
      setSchemas(sRes.data.schemas || [])
      setIssued(iRes.data.credentials || [])
    } catch (e) {
      setError(e.response?.data?.error?.message || e.response?.data?.detail || 'Unable to load issuer workspace.')
    }
  }

  useEffect(() => { load() }, [])

  const onSchemaChange = (nextId) => {
    setSchemaId(nextId)
    setClaimValues(defaultsForSchema(nextId))
  }

  const handleCopy = async (id) => {
    try {
      await navigator.clipboard.writeText(id)
      setCopiedId(id)
      setTimeout(() => setCopiedId(''), 1800)
    } catch {
      setError('Copy failed — please copy manually.')
    }
  }

  const handleIssue = async (e) => {
    e.preventDefault()
    setError('')
    setMessage('')
    const activeFields = SCHEMA_FIELDS[schemaId] || SCHEMA_FIELDS.academic_qualification_v1
    const claims = {}
    for (const f of activeFields) {
      const raw = String(claimValues[f.key] ?? '').trim()
      if (!raw) {
        setError(`Please enter ${f.label}.`)
        return
      }
      claims[f.key] = f.type === 'number' ? Number(raw) : raw
    }

    setSubmitting(true)
    try {
      const { data } = await issueVC({
        schema_id: schemaId,
        holder_email: holderEmail.trim(),
        claims,
        is_demo: true,
      })
      setMessage(`Signed credential issued: ${data.credential.credential_id}`)
      setHolderEmail('')
      await load()
    } catch (err) {
      setError(err.response?.data?.error?.message || err.response?.data?.detail || 'Issuance failed')
    } finally {
      setSubmitting(false)
    }
  }

  const handleRevoke = async (id) => {
    const confirmed = window.confirm(
      `Revoke credential ${id}? This permanently marks it REVOKED for future verifications.`
    )
    if (!confirmed) return
    try {
      await revokeVC(id, 'Revoked via Issuer Console')
      setMessage(`Credential ${id} revoked.`)
      await load()
    } catch (err) {
      setError(err.response?.data?.error?.message || err.response?.data?.detail || 'Revocation failed')
    }
  }

  const activeFields = SCHEMA_FIELDS[schemaId] || SCHEMA_FIELDS.academic_qualification_v1

  return (
    <div className="space-y-8 pb-12 pt-2">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-[#0F172A] flex items-center gap-2">
            <Building2 className="w-6 h-6 text-[#1E3A5F]" /> Issuer Console
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Only active, admin-authorized issuer organizations can sign and revoke credentials.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCameraOpen(true)}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#0D9488] text-white text-sm font-bold hover:bg-teal-700 transition-colors shadow-sm"
        >
          <Camera className="w-4 h-4" /> Scan Citizen 1× QR
        </button>
      </div>
      <QrCameraModal open={cameraOpen} onClose={() => setCameraOpen(false)} onScan={handleIssuerQrScan} />

      {scanModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full shadow-2xl border border-slate-200 overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50">
              <div className="flex items-center gap-2 font-extrabold text-[#0F172A] text-sm">
                {scanModal.error ? (
                  <ShieldAlert className="w-5 h-5 text-red-600" />
                ) : (
                  <ShieldCheck className="w-5 h-5 text-[#0D9488]" />
                )}
                <span>1× QR Verification Details</span>
              </div>
              <button
                type="button"
                onClick={() => setScanModal(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200"
                aria-label="Close popup"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              {scanModal.loading && (
                <div className="py-8 flex flex-col items-center gap-2 text-sm text-slate-600">
                  <Loader2 className="w-6 h-6 animate-spin text-[#0D9488]" />
                  <span>Verifying &amp; consuming 1× QR token…</span>
                </div>
              )}

              {!scanModal.loading && scanModal.error && (
                <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm font-semibold">
                  {scanModal.error}
                </div>
              )}

              {!scanModal.loading && scanModal.data && (
                <div className="space-y-4 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                      {scanModal.data.issuer_name}
                    </span>
                    <span className={`px-3 py-1 rounded-lg border text-xs font-extrabold ${
                      scanModal.data.verification?.outcome === 'VALID'
                        ? 'bg-teal-50 text-teal-800 border-teal-200'
                        : 'bg-amber-50 text-amber-800 border-amber-200'
                    }`}>
                      {scanModal.data.verification?.outcome}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600">{scanModal.data.verification?.reason}</p>
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
                    <p className="text-xs font-bold text-slate-700 mb-2">Disclosed Citizen Details (1× Approved):</p>
                    <dl className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                      {Object.entries(scanModal.data.disclosed_claims || {}).map(([k, v]) => (
                        <React.Fragment key={k}>
                          <dt className="text-slate-500 font-semibold capitalize">{k.replace(/_/g, ' ')}</dt>
                          <dd className="text-slate-900 font-bold break-all">{String(v)}</dd>
                        </React.Fragment>
                      ))}
                    </dl>
                  </div>
                  <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 text-[11px] font-mono text-slate-600 break-all space-y-1">
                    <div>Transfer Mode: <strong className="text-teal-700">Issuer-Only · SHA-256 Hash Integrity Verified</strong></div>
                    <div>Token SHA-256 (stored only as hash): <strong className="text-slate-900">{scanModal.data.token_sha256_hash}</strong></div>
                    <div>Claims SHA-256: <strong className="text-slate-900">{scanModal.data.transfer_payload_sha256}</strong></div>
                    <div>Status: <strong className="text-teal-700">Consumed (0 uses remaining · replay blocked)</strong></div>
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                <div className="flex flex-wrap items-center gap-2">
                  {!scanModal.loading && scanModal.data && (
                    <>
                      {scanModal.data.transferred_file && (
                        <button
                          type="button"
                          onClick={() => handleDownloadOriginalFile(scanModal.data.transferred_file)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0D9488] text-white text-xs font-bold hover:bg-teal-700 transition-colors"
                        >
                          <Download className="w-3.5 h-3.5" /> Download {scanModal.data.transferred_file.filename}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDownloadProofReport(scanModal.data)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#0D9488] text-teal-800 bg-teal-50 text-xs font-bold hover:bg-teal-100 transition-colors"
                      >
                        <Download className="w-3.5 h-3.5" /> Report (.txt)
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDownloadProofReceipt(scanModal.data)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-50 transition-colors"
                      >
                        <Download className="w-3.5 h-3.5" /> Proof JSON
                      </button>
                    </>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setScanModal(null)}
                  className="px-6 py-2.5 rounded-lg bg-[#0F172A] text-white text-sm font-bold hover:bg-[#1E3A5F] transition-colors"
                >
                  OK
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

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

      <form onSubmit={handleIssue} className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5 shadow-sm">
        <h2 className="text-lg font-bold text-[#0F172A]">Issue Signed Credential</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label htmlFor="vc-schema" className="block text-sm font-medium text-slate-700 mb-1">Credential type</label>
            <select
              id="vc-schema"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
              value={schemaId}
              onChange={(e) => onSchemaChange(e.target.value)}
            >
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
            <label htmlFor="vc-holder" className="block text-sm font-medium text-slate-700 mb-1">Citizen email</label>
            <input
              id="vc-holder"
              type="email"
              required
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              placeholder="citizen@sentinel.demo"
              value={holderEmail}
              onChange={(e) => setHolderEmail(e.target.value)}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1 border-t border-slate-100">
          {activeFields.map((f) => (
            <div key={f.key}>
              <label htmlFor={`claim-${f.key}`} className="block text-xs font-semibold text-slate-600 mb-1">
                {f.label}
              </label>
              <input
                id={`claim-${f.key}`}
                type={f.type}
                step={f.step}
                required
                placeholder={f.placeholder}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                value={claimValues[f.key] ?? ''}
                onChange={(e) => setClaimValues((prev) => ({ ...prev, [f.key]: e.target.value }))}
              />
            </div>
          ))}
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="px-5 py-2.5 rounded-lg bg-[#0F172A] text-white text-sm font-semibold hover:bg-[#1E3A5F] disabled:opacity-60"
        >
          {submitting ? 'Signing...' : 'Approve & Sign Credential'}
        </button>
      </form>

      <section className="space-y-3">
        <h2 className="text-lg font-bold text-[#0F172A]">Issued by Your Organization ({issued.length})</h2>
        {issued.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-6 text-sm text-slate-500">No credentials issued yet.</div>
        ) : (
          <div className="space-y-3">
            {issued.map((vc) => (
              <div key={vc.credential_id} className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4 shadow-sm">
                <div className="space-y-1 text-sm min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-[#0F172A]">{vc.claims?.program || vc.claims?.scholarship_program || vc.claims?.course_name || vc.schema_id}</span>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded border ${vc.status === 'ACTIVE' ? 'bg-blue-50 text-blue-800 border-blue-200' : 'bg-red-50 text-red-700 border-red-200'}`}>
                      {vc.status}
                    </span>
                    {vc.pqc_signed && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded border bg-teal-50 text-teal-800 border-teal-200">
                        PQC: ML-DSA-44
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500">
                    {vc.holder_email ? `Issued to: ${vc.holder_email} · ` : ''}
                    <span className="font-mono">{vc.credential_id}</span>
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleCopy(vc.credential_id)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 text-slate-700 text-xs font-semibold hover:bg-slate-50"
                  >
                    {copiedId === vc.credential_id ? <Check className="w-3.5 h-3.5 text-teal-600" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedId === vc.credential_id ? 'Copied' : 'Copy ID'}
                  </button>
                  {vc.status === 'ACTIVE' && (
                    <button onClick={() => handleRevoke(vc.credential_id)} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-red-200 text-red-700 text-xs font-semibold hover:bg-red-50">
                      <Ban className="w-3.5 h-3.5" /> Revoke
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
