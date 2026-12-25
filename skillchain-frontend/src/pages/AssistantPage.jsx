import React, { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Bot, Download, AlertCircle, Info } from 'lucide-react'
import { listWorkflows, generateChecklist } from '../services/sentinelService'
import { useAuth } from '../context/AuthContext'

export default function AssistantPage() {
  const auth = useAuth()
  const [workflows, setWorkflows] = useState([])
  const [query, setQuery] = useState('Help me prepare a scholarship application')
  const [workflowId, setWorkflowId] = useState('')
  const [includeCreds, setIncludeCreds] = useState(false)
  const [includeDocs, setIncludeDocs] = useState(false)
  const [checklist, setChecklist] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    listWorkflows()
      .then((res) => setWorkflows(res.data.workflows || []))
      .catch(() => setError('Unable to load workflow templates from backend API.'))
  }, [])

  const handleGenerate = async (e) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const { data } = await generateChecklist({
        query,
        workflow_id: workflowId || null,
        include_credential_metadata: includeCreds,
        include_document_metadata: includeDocs,
      })
      setChecklist(data)
    } catch (err) {
      setError(
        err.response?.data?.error?.message ||
          err.response?.data?.detail ||
          'Sign in as a Citizen/Holder to generate a personalized checklist.'
      )
    } finally {
      setLoading(false)
    }
  }

  const exportJson = () => {
    if (!checklist) return
    const blob = new Blob([JSON.stringify(checklist, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${checklist.workflow_id}-checklist.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6 pb-12 pt-3">
      <div>
        <h1 className="text-2xl font-extrabold text-[#0F172A] flex items-center gap-2">
          <Bot className="w-6 h-6 text-[#0D9488]" /> AI Checklist Assistant
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Generate a personalized document and credential preparation checklist from your opted-in wallet metadata.
        </p>
      </div>

      <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-blue-50 border border-blue-200 text-blue-900 text-xs">
        <Info className="w-4 h-4 shrink-0 mt-0.5" />
        <span>Suggestions are guidance only — NOT official eligibility, deadlines, or government approval.</span>
      </div>

      {error && (
        <div role="alert" className="flex items-center gap-2 p-3 rounded-lg bg-red-50 border border-red-200 text-red-800 text-sm">
          <AlertCircle className="w-4 h-4 shrink-0" /> <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleGenerate} className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4 shadow-sm">
        <div>
          <label htmlFor="as-query" className="block text-sm font-medium text-slate-700 mb-1">What are you preparing for?</label>
          <input
            id="as-query"
            type="text"
            className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <div>
          <label htmlFor="as-wf" className="block text-sm font-medium text-slate-700 mb-1">Workflow template (optional override)</label>
          <select id="as-wf" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white" value={workflowId} onChange={(e) => setWorkflowId(e.target.value)}>
            <option value="">Auto-detect from request</option>
            {workflows.map((w) => (
              <option key={w.workflow_id} value={w.workflow_id}>{w.title}</option>
            ))}
          </select>
        </div>
        <div className="space-y-2 text-xs text-slate-700">
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={includeCreds} onChange={(e) => setIncludeCreds(e.target.checked)} />
            <span>Allow reading my signed credential <strong>metadata only</strong> (schema, status, expiry).</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={includeDocs} onChange={(e) => setIncludeDocs(e.target.checked)} />
            <span>Allow reading my uploaded document <strong>classification metadata only</strong> (never raw contents).</span>
          </label>
        </div>
        {auth?.isAuthenticated ? (
          <button type="submit" disabled={loading} className="px-5 py-2.5 rounded-lg bg-[#0F172A] text-white text-sm font-semibold hover:bg-[#1E3A5F] disabled:opacity-50">
            {loading ? 'Generating...' : 'Generate Checklist'}
          </button>
        ) : (
          <Link to="/login" className="inline-flex items-center px-5 py-2.5 rounded-lg bg-[#0D9488] text-white text-sm font-semibold hover:bg-teal-700">
            Sign In as Citizen to Run
          </Link>
        )}
      </form>

      {checklist && (
        <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-bold text-[#0F172A]">{checklist.title}</h2>
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${checklist.external_llm_used ? 'bg-teal-50 text-teal-800 border-teal-200' : 'bg-slate-100 text-slate-600 border-slate-300'}`}>
                  {checklist.external_llm_used ? `AI: ${checklist.provider_mode}` : 'Rule Engine (No LLM Key Set)'}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">{checklist.guidance_notice}</p>
            </div>
            <button onClick={exportJson} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold hover:bg-slate-50">
              <Download className="w-3.5 h-3.5" /> Export JSON
            </button>
          </div>
          <div className="space-y-3">
            {(checklist.checklist || []).map((item, idx) => (
              <div key={item.requirement_id || `${idx}-${item.label}`} className="p-4 rounded-xl border border-slate-200 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <p className="text-sm font-bold text-[#0F172A]">{item.label}</p>
                  <p className="text-xs text-slate-600">{item.note}</p>
                  <p className="text-[11px] text-slate-500">Rule source: <code>{item.rule_source}</code></p>
                </div>
                <span className={`text-[10px] font-bold px-2.5 py-1 rounded border shrink-0 ${item.status === 'READY' ? 'bg-teal-50 text-teal-800 border-teal-200' : item.status === 'UPLOADED_UNVERIFIED' ? 'bg-blue-50 text-blue-800 border-blue-200' : 'bg-amber-50 text-amber-800 border-amber-200'}`}>
                  {item.status}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
