import React, { useEffect, useState } from 'react'
import { Building2, AlertCircle, CheckCircle2, Ban, Copy, Check } from 'lucide-react'
import { listSchemas, listIssuedVCs, issueVC, revokeVC } from '../services/sentinelService'

const SCHEMA_FIELDS = {
  academic_qualification_v1: [
    { key: 'program', label: 'Program / Degree', type: 'text', placeholder: 'B.Tech Computer Science', defaultVal: 'B.Tech Computer Science' },
    { key: 'institution', label: 'Institution Name', type: 'text', placeholder: 'National Institute of Technology', defaultVal: 'Demo National Institute of Technology' },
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
      <div>
        <h1 className="text-2xl font-extrabold text-[#0F172A] flex items-center gap-2">
          <Building2 className="w-6 h-6 text-[#1E3A5F]" /> Issuer Console
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Only active, admin-authorized issuer organizations can sign and revoke credentials.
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
