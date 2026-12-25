import React, { useEffect, useState } from 'react'
import { Building2, AlertCircle, CheckCircle2, Ban } from 'lucide-react'
import { listSchemas, listIssuedVCs, issueVC, revokeVC } from '../services/sentinelService'

export default function IssuerPage() {
  const [schemas, setSchemas] = useState([])
  const [issued, setIssued] = useState([])
  const [schemaId, setSchemaId] = useState('academic_qualification_v1')
  const [holderEmail, setHolderEmail] = useState('')
  const [claimsText, setClaimsText] = useState('{\n  "program": "B.Tech Computer Science (Synthetic)",\n  "institution": "Demo National Institute",\n  "graduation_year": 2026,\n  "cgpa": 8.9\n}')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [submitting, setSubmitting] = useState(false)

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

  const handleIssue = async (e) => {
    e.preventDefault()
    setError('')
    setMessage('')
    let claims
    try {
      claims = JSON.parse(claimsText)
    } catch {
      setError('Claims must be valid JSON.')
      return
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

  return (
    <div className="space-y-8 pb-12">
      <div>
        <h1 className="text-2xl font-extrabold text-[#0F172A] flex items-center gap-2">
          <Building2 className="w-6 h-6 text-[#1E3A5F]" /> Issuer Console
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Only active, admin-authorized issuer organizations can sign and revoke credentials under permitted schemas.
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

      <form onSubmit={handleIssue} className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4 shadow-sm">
        <h2 className="text-lg font-bold text-[#0F172A]">Issue Ed25519-Signed Credential</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label htmlFor="vc-schema" className="block text-sm font-medium text-slate-700 mb-1">Approved schema</label>
            <select
              id="vc-schema"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
              value={schemaId}
              onChange={(e) => setSchemaId(e.target.value)}
            >
              {schemas.map((s) => (
                <option key={s.schema_id} value={s.schema_id}>{s.name || s.title || s.schema_id} ({s.schema_id})</option>
              ))}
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
        <div>
          <label htmlFor="vc-claims" className="block text-sm font-medium text-slate-700 mb-1">Structured claims (JSON)</label>
          <textarea
            id="vc-claims"
            rows={6}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono"
            value={claimsText}
            onChange={(e) => setClaimsText(e.target.value)}
          />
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
                <div className="space-y-1 text-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-[#0F172A]">{vc.schema_id}</span>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded border ${vc.status === 'ACTIVE' ? 'bg-blue-50 text-blue-800 border-blue-200' : 'bg-red-50 text-red-700 border-red-200'}`}>
                      {vc.status}
                    </span>
                    {vc.pqc_signed && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded border bg-teal-50 text-teal-800 border-teal-200">
                        PQC: ML-DSA-44
                      </span>
                    )}
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded border bg-slate-50 text-slate-600 border-slate-200">
                      {vc.chain_status || 'NOT_ANCHORED'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 font-mono">{vc.credential_id}</p>
                </div>
                {vc.status === 'ACTIVE' && (
                  <button onClick={() => handleRevoke(vc.credential_id)} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-red-200 text-red-700 text-xs font-semibold hover:bg-red-50">
                    <Ban className="w-3.5 h-3.5" /> Revoke
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
