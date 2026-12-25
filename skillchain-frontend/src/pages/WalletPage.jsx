import { useAuth } from '../context/AuthContext'
import React, { useEffect, useState } from 'react'
import { Wallet, FileUp, ShieldCheck, Trash2, Download, Check, X, QrCode, AlertCircle, Clock, Share2, Copy, Camera, CheckCircle2 } from 'lucide-react'
import LiveAiDocScanner from '../components/ui/LiveAiDocScanner'
import {
  getWalletVCs,
  listMyDocuments,
  uploadDocument,
  deleteDocument,
  downloadDocumentBlob,
  getIncomingRequests,
  approveRequest,
  denyRequest,
  createSelfShareQR,
  createDocumentShareQR,
  getConsentHistory,
} from '../services/sentinelService'
import { isFirebaseMode } from '../services/firebaseClient'
import { subscribePresentationStatus } from '../services/firebaseAdapter'

export default function WalletPage() {
  const auth = useAuth()
  const [vcs, setVcs] = useState([])
  const [docs, setDocs] = useState([])
  const [requests, setRequests] = useState([])
  const [history, setHistory] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [uploading, setUploading] = useState(false)
  const [aiCamOpen, setAiCamOpen] = useState(false)
  const [activeQR, setActiveQR] = useState(null)
  const [qrStatus, setQrStatus] = useState(null)
  const [shareTarget, setShareTarget] = useState(null)
  const [shareClaims, setShareClaims] = useState([])
  const [shareTtl, setShareTtl] = useState(10)
  const [copied, setCopied] = useState(false)
  const [copiedCredId, setCopiedCredId] = useState('')
  const [selectedClaimsMap, setSelectedClaimsMap] = useState({})
  const [selectedCredMap, setSelectedCredMap] = useState({})

  async function refresh() {
    setLoading(true)
    setError('')
    try {
      const [vcRes, docRes, reqRes, histRes] = await Promise.all([
        getWalletVCs(),
        listMyDocuments(),
        getIncomingRequests(),
        getConsentHistory(),
      ])
      setVcs(vcRes.data.credentials || [])
      setDocs(docRes.data.documents || [])
      setRequests(reqRes.data.requests || [])
      setHistory(histRes.data.history || [])
    } catch (e) {
      setError(e.response?.data?.error?.message || e.response?.data?.detail || 'Unable to load wallet. Confirm backend API is running.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { refresh() }, [])

  useEffect(() => {
    setQrStatus(null)
    if (!activeQR?.presentation_token || !isFirebaseMode()) return undefined
    const unsub = subscribePresentationStatus(activeQR.presentation_token, (status) => {
      setQrStatus(status)
    })
    return () => unsub()
  }, [activeQR?.presentation_token])

  const handleUpload = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    setUploading(true)
    setError('')
    setNotice('')
    try {
      const fd = new FormData()
      fd.append('file', file)
      await uploadDocument(fd)
      setNotice(`Encrypted & saved "${file.name}" to your vault.`)
      await refresh()
    } catch (err) {
      setError(err.response?.data?.error?.message || err.response?.data?.detail || 'Upload failed')
    } finally {
      setUploading(false)
      e.target.value = ''
    }
  }

  const handleAiCameraUpload = async (aiData, dataUrl) => {
    setAiCamOpen(false)
    setUploading(true)
    setError('')
    setNotice('')
    try {
      const res = await fetch(dataUrl)
      const blob = await res.blob()
      const slug = String(aiData?.document_type || 'scanned-document')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 40) || 'scanned-document'
      const filename = `${slug}-${Date.now().toString().slice(-5)}.jpg`
      const file = new File([blob], filename, { type: 'image/jpeg' })
      const fd = new FormData()
      fd.append('file', file)
      fd.append('title', String(aiData?.extracted_summary?.title || aiData?.document_type || filename))
      fd.append('document_type', slug)
      await uploadDocument(fd)
      setNotice(`AI auto-cropped ${aiData?.paper_format || 'document'} (face excluded) & encrypted "${aiData?.document_type || 'Document'}" (${aiData?.level || 'LOW'} risk · ${aiData?.risk_percent ?? 0}%). Ready to share via 1× QR!`)
      await refresh()
    } catch (err) {
      setError(err.response?.data?.error?.message || err.response?.data?.detail || 'AI camera upload failed')
    } finally {
      setUploading(false)
    }
  }

  const handleDownload = async (doc) => {
    setError('')
    try {
      const res = await downloadDocumentBlob(doc.document_id)
      const url = window.URL.createObjectURL(res.data)
      const a = document.createElement('a')
      a.href = url
      a.download = doc.original_filename || doc.filename || 'document.pdf'
      a.click()
      window.URL.revokeObjectURL(url)
    } catch (err) {
      setError(err.response?.data?.error?.message || err.response?.data?.detail || 'Unable to download encrypted document.')
    }
  }

  const openSharePicker = (vc) => {
    setShareTarget(vc)
    setShareClaims(Object.keys(vc.claims || {}))
    setShareTtl(10)
    setError('')
  }

  const toggleShareClaim = (k) => {
    setShareClaims((prev) => (prev.includes(k) ? prev.filter((x) => x !== k) : [...prev, k]))
  }

  const handleGenerateSelfQR = async () => {
    if (!shareTarget) return
    if (shareClaims.length === 0) {
      setError('Select at least 1 field to share.')
      return
    }
    setError('')
    try {
      const { data } = await createSelfShareQR({
        credential_id: shareTarget.credential_id,
        approved_claims: shareClaims,
        presentation_ttl_minutes: Number(shareTtl) || 10,
      })
      setActiveQR(data)
      setShareTarget(null)
      setCopied(false)
      await refresh()
    } catch (err) {
      setError(err.response?.data?.error?.message || err.response?.data?.detail || 'Could not generate 1× QR code.')
    }
  }

  const handleGenerateDocQR = async (doc) => {
    setError('')
    try {
      const { data } = await createDocumentShareQR({
        document_id: doc.document_id,
        presentation_ttl_minutes: 10,
      })
      setActiveQR(data)
      setCopied(false)
      await refresh()
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch (err) {
      setError(err.response?.data?.error?.message || err.response?.data?.detail || 'Could not generate 1× QR code for this document.')
    }
  }

  const handleCopyCredId = async (id) => {
    try {
      await navigator.clipboard.writeText(id)
      setCopiedCredId(id)
      setTimeout(() => setCopiedCredId(''), 1800)
    } catch {
      setError('Copy failed — please copy manually.')
    }
  }

  const handleCopyLink = async () => {
    if (!activeQR?.qr_payload) return
    try {
      await navigator.clipboard.writeText(activeQR.qr_payload)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      setError('Copy failed — please copy the link manually.')
    }
  }

  const handleDelete = async (id) => {
    try {
      await deleteDocument(id)
      await refresh()
    } catch (err) {
      setError('Unable to delete document')
    }
  }

  const handleApprove = async (req) => {
    const matching = vcs.filter((v) => v.schema_id === req.schema_id && v.status === 'ACTIVE')
    const credId = selectedCredMap[req.request_id] || matching[0]?.credential_id
    if (!credId) {
      setError('No active credential matches this requested schema.')
      return
    }
    const claims = selectedClaimsMap[req.request_id] || req.requested_claims
    try {
      const { data } = await approveRequest(req.request_id, {
        credential_id: credId,
        approved_claims: claims,
        presentation_ttl_minutes: 10,
        one_time_use: true,
      })
      setActiveQR(data)
      await refresh()
    } catch (err) {
      setError(err.response?.data?.error?.message || err.response?.data?.detail || 'Approval failed')
    }
  }

  const handleDeny = async (id) => {
    try {
      await denyRequest(id)
      await refresh()
    } catch (err) {
      setError('Unable to deny request')
    }
  }

  const toggleClaim = (reqId, claim, defaults) => {
    const current = new Set(selectedClaimsMap[reqId] || defaults)
    if (current.has(claim)) current.delete(claim)
    else current.add(claim)
    setSelectedClaimsMap({ ...selectedClaimsMap, [reqId]: Array.from(current) })
  }

  return (
    <div className="space-y-8 pb-12">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-[#0F172A] flex items-center gap-2">
            <Wallet className="w-6 h-6 text-[#0D9488]" /> Citizen Wallet & Encrypted Vault
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Uploaded files, AI extraction drafts, and issuer-signed credentials are strictly separated.
          </p>
          {auth?.user?.did && <p className="text-xs font-mono text-slate-500 mt-1 break-all">Your DID: {auth.user.did}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={uploading}
            onClick={() => setAiCamOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#0D9488] text-white text-sm font-bold hover:bg-teal-700 disabled:opacity-60 transition-colors"
          >
            <Camera className="w-4 h-4" /> Scan &amp; Upload (AI Camera)
          </button>
          <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#0F172A] text-white text-sm font-semibold hover:bg-[#1E3A5F] cursor-pointer">
            <FileUp className="w-4 h-4" />
            {uploading ? 'Encrypting & Uploading...' : 'Upload Document'}
            <input type="file" accept=".pdf,.png,.jpg,.jpeg,.webp,.ppt,.pptx,.doc,.docx" className="hidden" onChange={handleUpload} disabled={uploading} />
          </label>
        </div>
      </div>
      <LiveAiDocScanner open={aiCamOpen} onClose={() => setAiCamOpen(false)} onResult={handleAiCameraUpload} />

      {notice && (
        <div role="status" className="flex items-center gap-2 p-3 rounded-lg bg-teal-50 border border-teal-200 text-teal-800 text-sm">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {error && (
        <div role="alert" className="flex items-center gap-2 p-3 rounded-lg bg-red-50 border border-red-200 text-red-800 text-sm">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {activeQR && (
        <div className={`border rounded-2xl p-6 flex flex-col sm:flex-row items-start sm:items-center gap-6 shadow-sm ${qrStatus?.used ? 'bg-red-50 border-red-300' : 'bg-teal-50 border-teal-200'}`}>
          <div className="relative w-40 h-40 shrink-0">
            <img
              src={`data:image/png;base64,${activeQR.qr_code_base64}`}
              alt="Temporary verification QR code"
              className={`w-40 h-40 bg-white p-2 rounded-xl border ${qrStatus?.used ? 'border-red-300 blur-md opacity-40' : 'border-teal-300'}`}
            />
            {qrStatus?.used && (
              <div className="absolute inset-0 flex flex-col items-center justify-center rounded-xl bg-red-950/70 text-white text-center p-2">
                <span className="text-xs font-extrabold uppercase tracking-wider">1× QR USED</span>
                <span className="text-[10px] text-red-100 mt-0.5">Permanently Burned</span>
              </div>
            )}
          </div>
          <div className="space-y-2.5 text-sm min-w-0 flex-1">
            <div className={`flex items-center gap-2 font-bold ${qrStatus?.used ? 'text-red-900' : 'text-teal-900'}`}>
              <QrCode className="w-4 h-4" /> {qrStatus?.used ? 'QR Scanned & Permanently Burned' : 'One-Time Scannable QR Ready'}
            </div>
            {qrStatus?.used && (
              <p className="text-xs font-semibold text-red-800 bg-white/80 border border-red-200 rounded-lg px-3 py-2">
                This QR was just scanned{qrStatus.last_used_at ? ` at ${new Date(qrStatus.last_used_at).toLocaleTimeString()}` : ''} (0 uses left). Any further scan is blocked with HTTP 409.
              </p>
            )}
            <p className={qrStatus?.used ? 'text-red-800' : 'text-teal-800'}>
              Shared fields ONLY: <span className="font-semibold">{(activeQR.disclosed_claim_keys || []).join(', ')}</span>
            </p>
            {activeQR.qr_payload && !qrStatus?.used && (
              <p className="text-xs text-teal-700">
                <strong>In-App Only QR:</strong> Normal phone camera apps cannot open this code. Scan it only using <strong>Sentinel Chain&apos;s Camera Scanner</strong> inside Issuer / Verifier / Verify Proof.
              </p>
            )}
            <p className={`text-xs flex items-center gap-1 ${qrStatus?.used ? 'text-red-700' : 'text-teal-700'}`}>
              <Clock className="w-3.5 h-3.5" /> Expires: {new Date(activeQR.expires_at).toLocaleString()} · Single scan only (2nd scan blocked)
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              {activeQR.qr_payload && !qrStatus?.used && (
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0D9488] text-white text-xs font-semibold hover:bg-teal-700"
                >
                  <Copy className="w-3.5 h-3.5" /> {copied ? 'Copied!' : 'Copy Secure Token'}
                </button>
              )}
              {!qrStatus?.used && (
                <a
                  href={`data:image/png;base64,${activeQR.qr_code_base64}`}
                  download="sentinel-1x-qr.png"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-teal-300 text-teal-900 text-xs font-semibold hover:bg-teal-100"
                >
                  <Download className="w-3.5 h-3.5" /> Download QR PNG
                </a>
              )}
              <button onClick={() => setActiveQR(null)} className={`px-2 py-1 text-xs font-semibold underline ${qrStatus?.used ? 'text-red-900' : 'text-teal-900'}`}>Dismiss</button>
            </div>
          </div>
        </div>
      )}

      {shareTarget && (
        <div className="bg-white border-2 border-[#0D9488] rounded-2xl p-6 shadow-md space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-[#0F172A] flex items-center gap-2">
                <Share2 className="w-4 h-4 text-[#0D9488]" /> Share Proof via 1× QR ({shareTarget.schema_id})
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">Choose ONLY the fields the receiver should see. Unchecked fields &amp; raw PDF stay private.</p>
            </div>
            <button onClick={() => setShareTarget(null)} className="p-1 text-slate-400 hover:text-slate-700" aria-label="Close share dialog">
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="flex flex-wrap gap-2.5 text-xs">
            {Object.entries(shareTarget.claims || {}).map(([k, v]) => (
              <label key={k} className={`inline-flex items-center gap-2 px-3 py-2 rounded-lg border cursor-pointer ${shareClaims.includes(k) ? 'bg-teal-50 border-teal-300 text-teal-900' : 'bg-slate-50 border-slate-200 text-slate-600'}`}>
                <input type="checkbox" checked={shareClaims.includes(k)} onChange={() => toggleShareClaim(k)} />
                <span className="font-semibold">{k}:</span>
                <span className="truncate max-w-[140px]">{String(v)}</span>
              </label>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <label className="text-xs font-medium text-slate-700 flex items-center gap-2">
              Expires in:
              <select className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs bg-white" value={shareTtl} onChange={(e) => setShareTtl(Number(e.target.value))}>
                <option value={5}>5 minutes</option>
                <option value={10}>10 minutes</option>
                <option value={30}>30 minutes</option>
              </select>
            </label>
            <button
              type="button"
              onClick={handleGenerateSelfQR}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0D9488] text-white text-xs font-bold hover:bg-teal-700"
            >
              <QrCode className="w-3.5 h-3.5" /> Generate 1× Scannable QR
            </button>
          </div>
        </div>
      )}

      {loading ? (
        <p className="text-sm text-slate-600" role="status">Loading wallet...</p>
      ) : (
        <>
          {/* Issuer-Signed Credentials */}
          <section className="space-y-3">
            <div>
              <h2 className="text-lg font-bold text-[#0F172A]">My Issued Credentials ({vcs.length})</h2>
              <p className="text-xs text-slate-500">Officially issued to your citizen account ({auth?.user?.email}) — read-only.</p>
            </div>
            {vcs.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-xl p-6 text-sm text-slate-500">
                No issuer-signed credentials yet. Uploaded documents never appear here until signed by an authorized issuer.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {vcs.map((vc) => (
                  <div key={vc.credential_id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 shadow-sm">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-[#0F172A]">{vc.claims?.program || vc.claims?.scholarship_program || vc.claims?.course_name || vc.schema_id}</p>
                        <p className="text-xs text-slate-500">Issuer: {vc.issuer_name}</p>
                      </div>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded border shrink-0 ${vc.status === 'ACTIVE' ? 'bg-blue-50 text-blue-800 border-blue-200' : 'bg-red-50 text-red-700 border-red-200'}`}>
                        {vc.status === 'ACTIVE' ? 'VERIFIED' : 'REVOKED'}
                      </span>
                    </div>
                    <dl className="text-xs grid grid-cols-2 gap-x-3 gap-y-1.5 bg-slate-50 p-3 rounded-lg border border-slate-100">
                      {Object.entries(vc.claims || {}).map(([k, v]) => (
                        <React.Fragment key={k}>
                          <dt className="text-slate-500 font-medium capitalize">{k.replace(/_/g, ' ')}</dt>
                          <dd className="text-slate-900 font-semibold break-words">{String(v)}</dd>
                        </React.Fragment>
                      ))}
                    </dl>
                    <p className="text-[11px] text-slate-500 font-mono break-all">
                      ID: <span className="text-slate-700">{vc.credential_id}</span>
                    </p>
                    <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => handleCopyCredId(vc.credential_id)}
                        className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-slate-200 text-slate-700 text-xs font-semibold hover:bg-slate-50 transition-colors"
                      >
                        {copiedCredId === vc.credential_id ? <Check className="w-3.5 h-3.5 text-teal-600" /> : <Copy className="w-3.5 h-3.5" />}
                        {copiedCredId === vc.credential_id ? 'Copied' : 'Copy ID'}
                      </button>
                      {vc.status === 'ACTIVE' && (
                        <button
                          type="button"
                          onClick={() => openSharePicker(vc)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0D9488] text-white text-xs font-bold hover:bg-teal-700 transition-colors"
                        >
                          <Share2 className="w-3.5 h-3.5" /> Share (1× QR)
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Uploaded Documents (Unverified Drafts) */}
          <section className="space-y-3">
            <div>
              <h2 className="text-lg font-bold text-[#0F172A]">My Uploaded Documents ({docs.length})</h2>
              <p className="text-xs text-slate-500">Private files only you can see — share SHA-256 proof via a 1× QR without exposing the PDF.</p>
            </div>
            {docs.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-xl p-6 text-sm text-slate-500">
                No documents uploaded. PDF, PPT/PPTX, DOC/DOCX, or image uploads (≤ 500 KB) are encrypted with AES-256-GCM right in your browser before storage.
              </div>
            ) : (
              <div className="space-y-3">
                {docs.map((doc) => (
                  <div key={doc.document_id} className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-[#0F172A]">{doc.original_filename}</span>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded border bg-slate-100 text-slate-700 border-slate-300">
                          {doc.verification_badge}
                        </span>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded border bg-amber-50 text-amber-800 border-amber-200">
                          {doc.review_status}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500">
                        Encryption: <strong>{doc.encryption_algorithm || 'AES-256-GCM'}</strong> · Size: {Math.max(1, Math.round((doc.size_bytes || 0) / 1024))} KB
                      </p>
                      <p className="text-[10px] text-slate-500 font-mono break-all">
                        SHA-256: {doc.sha256_hash}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleGenerateDocQR(doc)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#0D9488] hover:bg-teal-700 text-white text-xs font-bold transition-colors"
                      >
                        <QrCode className="w-3.5 h-3.5" /> Generate 1× QR
                      </button>
                      {doc.download_available !== false ? (
                        <button onClick={() => handleDownload(doc)} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold" aria-label={`Download ${doc.original_filename}`}>
                          <Download className="w-4 h-4" /> Download
                        </button>
                      ) : (
                        <span className="text-[11px] font-medium text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-1.5 rounded-lg">
                          Hash only — re-upload ≤ 500 KB to download
                        </span>
                      )}
                      <button onClick={() => handleDelete(doc.document_id)} className="p-2 rounded-lg border border-red-200 hover:bg-red-50 text-red-600" aria-label={`Delete ${doc.original_filename}`}>
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Consent Requests */}
          <section className="space-y-3">
            <h2 className="text-lg font-bold text-[#0F172A] flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-[#0D9488]" /> Consent & Verification Requests ({requests.length})
            </h2>
            {requests.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-xl p-6 text-sm text-slate-500">
                No incoming verification requests.
              </div>
            ) : (
              <div className="space-y-3">
                {requests.map((req) => (
                  <div key={req.request_id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 shadow-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-[#0F172A]">{req.verifier_org_name}</p>
                        <p className="text-xs text-slate-600">Purpose: {req.purpose} · Schema: {req.schema_id}</p>
                      </div>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded border bg-slate-100 text-slate-700 border-slate-300">
                        {req.status}
                      </span>
                    </div>

                    {req.status === 'PENDING' && (
                      <div className="space-y-3 pt-2 border-t border-slate-100">
                        <div className="flex flex-wrap gap-3 text-xs">
                          {req.requested_claims.map((c) => {
                            const checked = (selectedClaimsMap[req.request_id] || req.requested_claims).includes(c)
                            return (
                              <label key={c} className="inline-flex items-center gap-1.5 bg-slate-50 border border-slate-200 px-2.5 py-1.5 rounded-lg cursor-pointer">
                                <input type="checkbox" checked={checked} onChange={() => toggleClaim(req.request_id, c, req.requested_claims)} />
                                <span>{c}</span>
                              </label>
                            )
                          })}
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <select
                            className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs bg-white"
                            value={selectedCredMap[req.request_id] || ''}
                            onChange={(e) => setSelectedCredMap({ ...selectedCredMap, [req.request_id]: e.target.value })}
                          >
                            <option value="">Select matching credential...</option>
                            {vcs.filter((v) => v.schema_id === req.schema_id && v.status === 'ACTIVE').map((v) => (
                              <option key={v.credential_id} value={v.credential_id}>
                                {v.schema_id} ({v.credential_id.slice(0, 8)})
                              </option>
                            ))}
                          </select>
                          <button onClick={() => handleApprove(req)} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#0D9488] text-white text-xs font-semibold hover:bg-teal-700">
                            <Check className="w-3.5 h-3.5" /> Approve Selected & Create QR
                          </button>
                          <button onClick={() => handleDeny(req.request_id)} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-100 text-slate-700 text-xs font-semibold hover:bg-slate-200">
                            <X className="w-3.5 h-3.5" /> Deny
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Access History */}
          {history.length > 0 && (
            <section className="space-y-2">
              <h2 className="text-lg font-bold text-[#0F172A]">Recent Access History</h2>
              <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100 text-xs">
                {history.slice(0, 10).map((h, i) => (
                  <div key={i} className="px-4 py-2.5 flex items-center justify-between gap-4">
                    <span className="font-semibold text-slate-800">{h.action}</span>
                    <span className="text-slate-500">{new Date(h.timestamp).toLocaleString()}</span>
                  </div>
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  )
}
