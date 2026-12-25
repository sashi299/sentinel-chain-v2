import React, { useState } from 'react'
import api from '../services/api'

export default function FraudPage() {
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')

  const scan = async (e) => {
    const file = e.target.files[0]
    if (!file) return
    setResult(null)
    setError('')
    const form = new FormData()
    form.append('file', file)
    try {
      const res = await api.post('/api/fraud/scan-pdf', form, { headers: { 'Content-Type': 'multipart/form-data' } })
      setResult(res.data)
    } catch {
      setError('Could not scan this file. Use a PDF under 5 MB.')
    }
  }

  return (
    <div className="max-w-lg mx-auto mt-10 bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
      <h1 className="text-xl font-bold text-slate-900">AI PDF Risk Check (Prototype)</h1>
      <input type="file" accept="application/pdf" onChange={scan} />
      {error && <p className="text-red-700">{error}</p>}
      {result && (
        <div className="space-y-1">
          <p className="text-2xl font-bold">{result.level} · {result.risk_percent}%</p>
          {result.reasons.map((r) => <p key={r}>• {r}</p>)}
          <p className="text-xs text-slate-500">{result.note}</p>
        </div>
      )}
    </div>
  )
}
