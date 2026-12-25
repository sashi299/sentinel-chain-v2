import React, { useRef, useState } from 'react'
import { AlertTriangle, FileText, Loader2, ShieldAlert, ShieldCheck, Upload, X } from 'lucide-react'
import api from '../services/api'

const MAX_BYTES = 5 * 1024 * 1024

export default function FraudPage() {
  const inputRef = useRef(null)
  const [file, setFile] = useState(null)
  const [dragging, setDragging] = useState(false)
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')

  const pickFile = (candidate) => {
    setResult(null)
    setError('')
    if (!candidate) {
      setFile(null)
      return
    }
    const isPdf = candidate.type === 'application/pdf' || candidate.name.toLowerCase().endsWith('.pdf')
    if (!isPdf) {
      setFile(null)
      setError('Please select a valid PDF file (.pdf).')
      return
    }
    if (candidate.size > MAX_BYTES) {
      setFile(null)
      setError('File exceeds the 5 MB limit. Please upload a smaller PDF.')
      return
    }
    setFile(candidate)
  }

  const clearFile = () => {
    setFile(null)
    setResult(null)
    setError('')
    if (inputRef.current) inputRef.current.value = ''
  }

  const scan = async (e) => {
    e.preventDefault()
    if (!file) {
      setError('Select a PDF file first before running the risk check.')
      return
    }
    setLoading(true)
    setResult(null)
    setError('')
    const form = new FormData()
    form.append('file', file)
    try {
      const res = await api.post('/api/fraud/scan-pdf', form, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      setResult(res.data)
    } catch (err) {
      const detail = err?.response?.data?.detail
      setError(typeof detail === 'string' ? detail : 'Could not scan this file. Ensure the backend API is running and the PDF is under 5 MB.')
    } finally {
      setLoading(false)
    }
  }

  const riskPercent = Math.min(100, Math.max(0, Number(result?.risk_percent ?? 0)))
  const levelUpper = String(result?.level || '').toUpperCase()
  const isHigh = levelUpper.includes('HIGH') || riskPercent >= 70
  const isMedium = !isHigh && (levelUpper.includes('MED') || riskPercent >= 35)
  const barColor = isHigh ? 'bg-red-600' : isMedium ? 'bg-amber-500' : 'bg-emerald-600'
  const badgeStyle = isHigh
    ? 'bg-red-50 text-red-700 border-red-200'
    : isMedium
      ? 'bg-amber-50 text-amber-800 border-amber-200'
      : 'bg-emerald-50 text-emerald-700 border-emerald-200'

  return (
    <div className="max-w-2xl mx-auto py-4 space-y-5">
      <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-semibold mb-2">
              <AlertTriangle className="w-3.5 h-3.5" />
              Heuristic Prototype · Not a Trained Forgery Detector
            </div>
            <h1 className="text-xl font-extrabold text-[#0F172A] tracking-tight">AI PDF Risk Check (Prototype)</h1>
            <p className="text-sm text-slate-600 mt-1">
              Inspects PDF metadata and structural indicators using rule-based checks. Never treat this score as proof of document authenticity.
            </p>
          </div>
        </div>

        <form onSubmit={scan} className="space-y-4">
          <div
            onDragOver={(e) => {
              e.preventDefault()
              setDragging(true)
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault()
              setDragging(false)
              pickFile(e.dataTransfer.files?.[0])
            }}
            className={`rounded-xl border-2 border-dashed p-6 text-center transition-colors ${
              dragging
                ? 'border-[#0D9488] bg-teal-50/50'
                : file
                  ? 'border-teal-300 bg-teal-50/30'
                  : 'border-slate-300 bg-slate-50 hover:border-slate-400'
            }`}
          >
            <input
              ref={inputRef}
              id="fraud-pdf-input"
              type="file"
              accept="application/pdf,.pdf"
              className="sr-only"
              onChange={(e) => pickFile(e.target.files?.[0])}
            />

            {!file ? (
              <label htmlFor="fraud-pdf-input" className="cursor-pointer flex flex-col items-center gap-2">
                <div className="w-11 h-11 rounded-xl bg-white border border-slate-200 flex items-center justify-center shadow-sm">
                  <Upload className="w-5 h-5 text-[#0D9488]" />
                </div>
                <div className="text-sm font-semibold text-slate-800">
                  Click to choose a PDF <span className="text-slate-500 font-normal">or drag and drop here</span>
                </div>
                <p className="text-xs text-slate-500">Accepted format: PDF (.pdf) · Maximum size: 5 MB</p>
              </label>
            ) : (
              <div className="flex items-center justify-between gap-3 bg-white border border-slate-200 rounded-lg px-4 py-3 text-left">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-lg bg-teal-50 text-[#0D9488] flex items-center justify-center shrink-0">
                    <FileText className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 truncate">{file.name}</p>
                    <p className="text-xs text-slate-500">{(file.size / 1024).toFixed(1)} KB · Ready to scan</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={clearFile}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                  aria-label="Remove selected file"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={!file || loading}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold text-white bg-[#0D9488] hover:bg-[#0F766E] disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
              {loading ? 'Scanning PDF…' : 'Analyze PDF'}
            </button>

            {file && !loading && (
              <button
                type="button"
                onClick={clearFile}
                className="px-4 py-2.5 rounded-lg text-sm font-medium text-slate-600 border border-slate-200 hover:bg-slate-50 transition-colors"
              >
                Clear
              </button>
            )}
          </div>
        </form>

        {error && (
          <div role="alert" className="flex items-start gap-2.5 rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
            <ShieldAlert className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {result && (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className={`inline-flex items-center px-2.5 py-1 rounded-full border text-xs font-bold ${badgeStyle}`}>
                  {result.level}
                </span>
                <span className="text-2xl font-extrabold text-[#0F172A]">{riskPercent}% risk</span>
              </div>
              <span className="text-xs font-medium text-slate-500">Rule-based heuristic output</span>
            </div>

            <div className="w-full h-2.5 bg-slate-200 rounded-full overflow-hidden">
              <div
                className={`h-full ${barColor} transition-all duration-300`}
                style={{ width: `${riskPercent}%` }}
              />
            </div>

            {Array.isArray(result.reasons) && result.reasons.length > 0 && (
              <ul className="space-y-1.5 text-sm text-slate-700">
                {result.reasons.map((r) => (
                  <li key={r} className="flex items-start gap-2">
                    <span className="text-slate-400 mt-0.5">•</span>
                    <span>{r}</span>
                  </li>
                ))}
              </ul>
            )}

            {result.note && (
              <p className="text-xs text-slate-500 border-t border-slate-200 pt-3">{result.note}</p>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
