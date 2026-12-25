import React, { useCallback, useEffect, useRef, useState } from 'react'
import { Camera, RefreshCw, Sparkles, X, Loader2, AlertCircle, CheckCircle2, ScanLine } from 'lucide-react'
import { fbAuth } from '../../services/firebaseClient'

export default function LiveAiDocScanner({ open, onClose, onResult }) {
  const videoRef = useRef(null)
  const canvasRef = useRef(null)
  const streamRef = useRef(null)
  const autoTimerRef = useRef(null)
  const busyRef = useRef(false)

  const [facing, setFacing] = useState('environment')
  const [starting, setStarting] = useState(true)
  const [analyzing, setAnalyzing] = useState(false)
  const [autoMode, setAutoMode] = useState(true)
  const [status, setStatus] = useState('Hold your document clearly inside the frame…')
  const [error, setError] = useState('')
  const [lastSnap, setLastSnap] = useState(null)

  const stopStream = useCallback(() => {
    if (autoTimerRef.current) {
      clearInterval(autoTimerRef.current)
      autoTimerRef.current = null
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop())
      streamRef.current = null
    }
  }, [])

  const captureAndAnalyze = useCallback(async (isAuto = false) => {
    const v = videoRef.current
    const c = canvasRef.current
    if (!v || !c || v.readyState < 2 || busyRef.current) return

    busyRef.current = true
    setAnalyzing(true)
    setError('')
    setStatus(isAuto ? 'AI auto-scanning frame…' : 'Analyzing document with Gemini Vision AI…')

    try {
      const targetW = Math.min(1024, v.videoWidth || 640)
      const scale = targetW / (v.videoWidth || 640)
      const targetH = Math.round((v.videoHeight || 480) * scale)
      c.width = targetW
      c.height = targetH
      const ctx = c.getContext('2d')
      ctx.drawImage(v, 0, 0, targetW, targetH)
      const dataUrl = c.toDataURL('image/jpeg', 0.85)
      const base64 = dataUrl.replace(/^data:image\/jpeg;base64,/, '')

      const idToken = await fbAuth.currentUser?.getIdToken()
      const resp = await fetch('/api/fraud', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
        },
        body: JSON.stringify({
          filename: 'live-camera-capture.jpg',
          mime_type: 'image/jpeg',
          file_base64: base64,
          metadata_flags: ['live_camera_capture'],
          camera_mode: true,
        }),
      })

      if (!resp.ok) {
        if (!isAuto) setError(`AI Vision service returned HTTP ${resp.status}. Please try again.`)
        setStatus('Waiting to retry…')
        return
      }

      const data = await resp.json()
      if (!data.external_llm_used) {
        if (!isAuto) setError('Gemini AI is temporarily unavailable. Please try again in a few seconds.')
        setStatus('AI waiting…')
        return
      }

      if (data.document_detected === false) {
        setStatus('No document paper detected — hold ONLY the certificate/card flat (faces are ignored).')
        return
      }

      if (!Array.isArray(data.document_box) || data.document_box.length !== 4) {
        setStatus('Document edges unclear — move closer or keep the paper flat inside the frame.')
        return
      }

      // Tightly crop ONLY the document paper region (excludes human face & background!)
      const [ymin, xmin, ymax, xmax] = data.document_box
      const pad = 12 // ~1.2% margin in 0..1000 space
      const sy = Math.max(0, Math.floor(((ymin - pad) / 1000) * targetH))
      const sx = Math.max(0, Math.floor(((xmin - pad) / 1000) * targetW))
      const ey = Math.min(targetH, Math.ceil(((ymax + pad) / 1000) * targetH))
      const ex = Math.min(targetW, Math.ceil(((xmax + pad) / 1000) * targetW))
      const cw = Math.max(80, ex - sx)
      const ch = Math.max(80, ey - sy)

      const cropCanvas = document.createElement('canvas')
      cropCanvas.width = cw
      cropCanvas.height = ch
      const cropCtx = cropCanvas.getContext('2d')
      cropCtx.drawImage(c, sx, sy, cw, ch, 0, 0, cw, ch)
      const croppedDataUrl = cropCanvas.toDataURL('image/jpeg', 0.9)

      // Document detected & cropped! Show ONLY the cropped paper (no face/background)
      setLastSnap(croppedDataUrl)
      setStatus(`Auto-cropped ${data.paper_format || 'document'} (face excluded) — ${data.level} risk · ${data.risk_percent}%`)
      setAutoMode(false)
      onResult(data, croppedDataUrl)
    } catch (err) {
      if (!isAuto) setError(err?.message || 'Camera AI inspection failed.')
    } finally {
      busyRef.current = false
      setAnalyzing(false)
    }
  }, [onResult])

  useEffect(() => {
    if (!open) {
      stopStream()
      return undefined
    }
    let active = true
    setError('')
    setStarting(true)
    setLastSnap(null)
    setStatus('Hold your document clearly inside the frame…')

    async function start() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setStarting(false)
        setError('Live camera is not supported on this browser.')
        return
      }
      try {
        stopStream()
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: facing }, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        })
        if (!active) {
          stream.getTracks().forEach((t) => t.stop())
          return
        }
        streamRef.current = stream
        if (videoRef.current) {
          videoRef.current.srcObject = stream
          videoRef.current.setAttribute('playsinline', 'true')
          await videoRef.current.play()
        }
        setStarting(false)
      } catch (err) {
        setStarting(false)
        setError(
          err?.name === 'NotAllowedError'
            ? 'Camera permission denied. Allow camera access in your browser address bar.'
            : 'Could not access camera. Check if another app is using it.'
        )
      }
    }

    start()
    return () => {
      active = false
      stopStream()
    }
  }, [open, facing, stopStream])

  useEffect(() => {
    if (!open || !autoMode || starting || error) {
      if (autoTimerRef.current) {
        clearInterval(autoTimerRef.current)
        autoTimerRef.current = null
      }
      return undefined
    }
    autoTimerRef.current = setInterval(() => {
      captureAndAnalyze(true)
    }, 4500)
    return () => {
      if (autoTimerRef.current) {
        clearInterval(autoTimerRef.current)
        autoTimerRef.current = null
      }
    }
  }, [open, autoMode, starting, error, captureAndAnalyze])

  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-4">
      <div className="bg-white rounded-2xl max-w-2xl w-full shadow-2xl border border-slate-200 overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 bg-slate-50">
          <div className="flex items-center gap-2 font-extrabold text-[#0F172A] text-sm">
            <Sparkles className="w-4 h-4 text-[#0D9488]" /> Live AI Document Scanner (Gemini Vision)
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close live AI camera"
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="relative rounded-xl overflow-hidden bg-slate-950 aspect-video flex items-center justify-center">
            <video ref={videoRef} muted playsInline className="w-full h-full object-cover" />
            <canvas ref={canvasRef} className="hidden" />
            {!error && (
              <div className="pointer-events-none absolute inset-6 border-2 border-[#0D9488] rounded-xl shadow-[0_0_0_9999px_rgba(15,23,42,0.35)] flex items-end justify-center pb-2">
                <span className="text-[11px] font-bold bg-[#0F172A]/80 text-teal-200 px-3 py-1 rounded-full flex items-center gap-1.5">
                  {analyzing ? <Loader2 className="w-3 h-3 animate-spin" /> : <ScanLine className="w-3 h-3" />}
                  {status}
                </span>
              </div>
            )}
            {starting && !error && (
              <span className="absolute text-xs text-slate-200 font-medium">Starting live camera…</span>
            )}
          </div>

          {error && (
            <div role="alert" className="flex items-start gap-2 p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {lastSnap && (
            <div className="flex items-center gap-3 p-2.5 rounded-lg bg-teal-50 border border-teal-200 text-teal-900 text-xs">
              <img src={lastSnap} alt="Auto-cropped document" className="w-16 h-12 object-cover rounded border border-teal-300 shrink-0" />
              <CheckCircle2 className="w-4 h-4 shrink-0 text-[#0D9488]" />
              <span className="font-semibold">Document paper auto-cropped (face &amp; background removed) and analyzed!</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={analyzing || starting || Boolean(error)}
                onClick={() => captureAndAnalyze(false)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0D9488] text-white text-xs font-bold hover:bg-teal-700 disabled:opacity-50"
              >
                {analyzing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Camera className="w-4 h-4" />}
                {analyzing ? 'Scanning…' : 'Capture & AI Scan'}
              </button>
              <button
                type="button"
                onClick={() => setFacing((f) => (f === 'environment' ? 'user' : 'environment'))}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-50"
              >
                <RefreshCw className="w-3.5 h-3.5" /> Flip Camera
              </button>
              <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 px-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoMode}
                  onChange={(e) => setAutoMode(e.target.checked)}
                />
                Auto-detect (every 4.5s)
              </label>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg bg-slate-100 text-xs font-semibold text-slate-700 hover:bg-slate-200"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
