import React, { useEffect, useRef, useState } from 'react'
import jsQR from 'jsqr'
import { Camera, X, AlertCircle, Upload } from 'lucide-react'

export default function QrCameraModal({ open, onClose, onScan }) {
  const videoRef = useRef(null)
  const canvasRef = useRef(null)
  const streamRef = useRef(null)
  const rafRef = useRef(null)
  const [error, setError] = useState('')
  const [starting, setStarting] = useState(true)

  useEffect(() => {
    if (!open) return undefined
    let active = true
    setError('')
    setStarting(true)

    async function startCamera() {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setStarting(false)
        setError('Live camera access is not available in this browser. Use Upload QR Image below.')
        return
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        })
        if (!active) {
          stream.getTracks().forEach((t) => t.stop())
          return
        }
        streamRef.current = stream
        const video = videoRef.current
        if (video) {
          video.srcObject = stream
          video.setAttribute('playsinline', 'true')
          await video.play()
        }
        setStarting(false)

        const tick = () => {
          if (!active) return
          const v = videoRef.current
          const c = canvasRef.current
          if (v && c && v.readyState === v.HAVE_ENOUGH_DATA) {
            c.width = v.videoWidth
            c.height = v.videoHeight
            const ctx = c.getContext('2d', { willReadFrequently: true })
            ctx.drawImage(v, 0, 0, c.width, c.height)
            const imgData = ctx.getImageData(0, 0, c.width, c.height)
            const code = jsQR(imgData.data, imgData.width, imgData.height, {
              inversionAttempts: 'attemptBoth',
            })
            if (code && code.data) {
              stopAll()
              onScan(code.data)
              return
            }
          }
          rafRef.current = requestAnimationFrame(tick)
        }
        rafRef.current = requestAnimationFrame(tick)
      } catch (err) {
        setStarting(false)
        if (err?.name === 'NotAllowedError') {
          setError('Camera permission denied. Allow camera access in your browser address bar, or upload a QR image below.')
        } else {
          setError('Could not start camera. Make sure a camera is connected and not in use by another app.')
        }
      }
    }

    function stopAll() {
      if (rafRef.current) cancelAnimationFrame(rafRef.current)
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop())
        streamRef.current = null
      }
    }

    startCamera()
    return () => {
      active = false
      stopAll()
    }
  }, [open, onScan])

  const handleImagePick = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setError('')
    try {
      const bmp = await createImageBitmap(file)
      const c = document.createElement('canvas')
      c.width = bmp.width
      c.height = bmp.height
      const ctx = c.getContext('2d')
      ctx.drawImage(bmp, 0, 0)
      const imgData = ctx.getImageData(0, 0, c.width, c.height)
      const code = jsQR(imgData.data, imgData.width, imgData.height, { inversionAttempts: 'attemptBoth' })
      if (code && code.data) {
        onScan(code.data)
        return
      }
      setError('No QR code detected in that image. Try a clearer image or use the live camera.')
    } catch {
      setError('Could not read that image file.')
    }
  }

  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 backdrop-blur-sm p-4">
      <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
          <div className="flex items-center gap-2 font-bold text-[#0F172A] text-sm">
            <Camera className="w-4 h-4 text-[#0D9488]" /> Live QR Camera Scanner
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close camera scanner"
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="relative rounded-xl overflow-hidden bg-slate-950 aspect-square max-h-72 mx-auto flex items-center justify-center">
            <video ref={videoRef} muted playsInline className="w-full h-full object-cover" />
            <canvas ref={canvasRef} className="hidden" />
            {starting && !error && (
              <p className="absolute text-xs text-slate-300 font-medium">Starting camera…</p>
            )}
            {!error && (
              <div className="pointer-events-none absolute inset-8 border-2 border-[#0D9488]/80 rounded-2xl shadow-[0_0_0_9999px_rgba(15,23,42,0.35)]" />
            )}
          </div>

          {error && (
            <div role="alert" className="flex items-start gap-2 p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <p className="text-xs text-center text-slate-500">
            Point your camera at a Sentinel Chain 1× QR code. It will scan automatically.
          </p>

          <div className="flex items-center justify-between gap-3 pt-1">
            <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer">
              <Upload className="w-3.5 h-3.5 text-[#0D9488]" /> Upload QR Image
              <input type="file" accept="image/*" className="hidden" onChange={handleImagePick} />
            </label>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg bg-slate-100 text-xs font-semibold text-slate-700 hover:bg-slate-200"
            >
              Cancel
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
