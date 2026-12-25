import React, { useCallback, useRef, useState } from 'react'
import { Camera, FileText, Loader2, ShieldAlert, ShieldCheck, Sparkles, Upload, X } from 'lucide-react'
import api from '../services/api'
import LiveAiDocScanner from '../components/ui/LiveAiDocScanner'

const MAX_BYTES = 4 * 1024 * 1024

export default function FraudPage() {
  const inputRef = useRef(null)
  const [file, setFile] = useState(null)
  const [dragging, setDragging] = useState(false)
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')
  const [cameraOpen, setCameraOpen] = useState(false)
  const [capturedPreview, setCapturedPreview] = useState(null)

  const handleLiveCameraResult = useCallback((data, snapUrl) => {
    setResult(data)
    setCapturedPreview(snapUrl)
    setError('')
    setCameraOpen(false)
  }, [])

  const pickFile = (candidate) => {
    setResult(null)
    setError('')
    if (!candidate) {
      setFile(null)
      return
    }
    const name = candidate.name.toLowerCase()
    const ok =
      candidate.type === 'application/pdf' ||
      candidate.type.startsWith('image/') ||
      /\.(pdf|png|jpg|jpeg|webp)$/.test(name)
    if (!ok) {
      setFile(null)
      setError('Please select a PDF or image file (.pdf, .png, .jpg, .webp).')
      return
    }
    if (candidate.size > MAX_BYTES) {
      setFile(null)
      setError('File exceeds the 4 MB limit.')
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
      setError('Select a PDF or image first.')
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
      const detail = err?.response?.data?.detail || err?.response?.data?.error?.message
      setError(typeof detail === 'string' ? detail : 'Could not inspect this file. Ensure it is under 4 MB.')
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
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-teal-50 border border-teal-200 text-teal-800 text-[11px] font-semibold mb-2">
            <Sparkles className="w-3.5 h-3.5" />
            AI Document &amp; Tamper Inspection
          </div>
          <h1 className="text-xl font-extrabold text-[#0F172A] tracking-tight">AI Document Risk Check</h1>
          <p className="text-sm text-slate-600 mt-1">
            Inspects uploaded certificates for visual tampering, editing-tool footprints, and document structure. Advisory signal only — cryptographic signatures remain the source of truth.
          </p>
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
              accept="application/pdf,.pdf,image/*"
              className="sr-only"
              onChange={(e) => pickFile(e.target.files?.[0])}
            />

            {!file ? (
              <label htmlFor="fraud-pdf-input" className="cursor-pointer flex flex-col items-center gap-2">
                <div className="w-11 h-11 rounded-xl bg-white border border-slate-200 flex items-center justify-center shadow-sm">
                  <Upload className="w-5 h-5 text-[#0D9488]" />
                </div>
                <div className="text-sm font-semibold text-slate-800">
                  Click to choose a PDF or image <span className="text-slate-500 font-normal">or drag and drop</span>
                </div>
                <p className="text-xs text-slate-500">PDF, PNG, JPG, or WEBP · Maximum 4 MB</p>
              </label>
            ) : (
              <div className="flex items-center justify-between gap-3 bg-white border border-slate-200 rounded-lg px-4 py-3 text-left">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-lg bg-teal-50 text-[#0D9488] flex items-center justify-center shrink-0">
                    <FileText className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 truncate">{file.name}</p>
                    <p className="text-xs text-slate-500">{(file.size / 1024).toFixed(1)} KB · Ready to inspect</p>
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
              {loading ? 'Inspecting Document…' : 'Analyze Document'}
            </button>

            <button
              type="button"
              onClick={() => setCameraOpen(true)}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg text-sm font-bold text-white bg-[#0F172A] hover:bg-[#1E3A5F] transition-colors"
            >
              <Camera className="w-4 h-4 text-teal-300" /> Live AI Camera Scan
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
        <LiveAiDocScanner open={cameraOpen} onClose={() => setCameraOpen(false)} onResult={handleLiveCameraResult} />

        {capturedPreview && (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 flex items-center gap-3">
            <img src={capturedPreview} alt="Captured document preview" className="w-24 h-16 object-cover rounded-lg border border-slate-300 shrink-0" />
            <div className="text-xs text-slate-600 flex-1">
              <p className="font-bold text-slate-800">Captured from Live Camera</p>
              <p>Analyzed directly via Gemini Vision AI — raw frame is never saved to Firestore.</p>
            </div>
            <button type="button" onClick={() => setCapturedPreview(null)} className="p-1 text-slate-400 hover:text-slate-700" aria-label="Dismiss preview">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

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
              <span className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${result.external_llm_used ? 'bg-teal-50 text-teal-800 border-teal-200' : 'bg-white text-slate-600 border-slate-200'}`}>
                {result.external_llm_used ? `Gemini AI (${result.provider_mode})` : 'Metadata Heuristic'}
              </span>
            </div>

            <div className="w-full h-2.5 bg-slate-200 rounded-full overflow-hidden">
              <div className={`h-full ${barColor} transition-all duration-300`} style={{ width: `${riskPercent}%` }} />
            </div>

            {result.extracted_summary && (
              <dl className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs bg-white p-3 rounded-lg border border-slate-200">
                <div>
                  <dt className="text-slate-500">Detected Type</dt>
                  <dd className="font-bold text-slate-900">{result.document_type || 'Document'}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Issuer</dt>
                  <dd className="font-bold text-slate-900">{result.extracted_summary.issuer || '—'}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Title / Subject</dt>
                  <dd className="font-bold text-slate-900">{result.extracted_summary.title || result.extracted_summary.recipient_or_subject || '—'}</dd>
                </div>
              </dl>
            )}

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
