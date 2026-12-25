import { verifyFirebaseBearer } from './_auth.js'

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' })
  }

  const authCheck = await verifyFirebaseBearer(req)
  if (!authCheck.ok) {
    return res.status(authCheck.status).json({ error: authCheck.error, external_llm_used: false })
  }

  const apiKey = (process.env.GEMINI_API_KEY || '').trim()
  if (!apiKey) {
    return res.status(200).json({
      configured: false,
      external_llm_used: false,
      provider_mode: 'not_configured',
    })
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {}
    const filename = String(body.filename || 'document.pdf').slice(0, 120)
    const mimeType = String(body.mime_type || 'application/pdf')
    const fileB64 = String(body.file_base64 || '')
    const metadataFlags = Array.isArray(body.metadata_flags) ? body.metadata_flags : []
    const isCamera = Boolean(body.camera_mode)

    if (!fileB64 || fileB64.length > 5600000) {
      return res.status(400).json({ error: 'Missing or oversized document payload (max 4 MB).' })
    }

    const prompt = [
      'You are Sentinel Chain AI Live Document & Fraud Inspector.',
      isCamera
        ? 'This is a LIVE WEBCAM frame. First detect whether a person is holding a clear physical/screen document, paper sheet, certificate, ID card, or marksheet. If ONLY a face/person/room is visible with NO document, set document_detected=false and document_box=null.'
        : 'Inspect the attached certificate/document carefully for visual tampering, inconsistent fonts/alignment, editing artifacts, missing issuer details, and extract key summary metadata.',
      'Be honest: AI inspection is advisory risk analysis, never cryptographic proof of authenticity.',
      'Score risk_percent accurately using this exact rubric (do NOT always return 15):',
      '- 2 to 18: Clean, consistent layout, official-looking typography, seal/signature aligned, no visible edits.',
      '- 20 to 48: Minor issues such as low resolution, glare, skewed angle, partial crop, missing date/serial, or informal formatting.',
      '- 50 to 74: Notable red flags such as inconsistent fonts, misaligned numbers/dates, re-saved PDF metadata, or blurry edited patches.',
      '- 75 to 98: Strong signs of alteration, pasted/overlaid text, placeholder/fake/sample text, or missing core authority elements.',
      'Output ONLY valid JSON matching this exact schema:',
      '{',
      '  "document_detected": boolean (true ONLY if a readable document/card/certificate paper is clearly visible — NEVER true for just a face),',
      '  "document_box": [ymin, xmin, ymax, xmax] | null (tight bounding box of ONLY the document paper/card edges, normalized 0 to 1000, EXCLUDING human face, body, and room background),',
      '  "paper_format": string (e.g. "A4 Portrait", "A4 Landscape", "ID Card", "Certificate", "Unknown"),',
      '  "risk_percent": integer (0 to 100 — follow the rubric above strictly),',
      '  "level": "LOW" | "MEDIUM" | "HIGH",',
      '  "document_type": string (e.g. "Degree Certificate", "ID Card", "Marksheet", or "No document visible"),',
      '  "extracted_summary": { "title": string, "issuer": string, "recipient_or_subject": string },',
      '  "reasons": [string (concise specific observations unique to this document, 2 to 5 items)],',
      '  "note": string (1 sentence advisory summary)',
      '}',
      `Filename: ${filename}`,
      `PDF Structural Flags Detected: ${JSON.stringify(metadataFlags)}`,
    ].join('\n')

    const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite'
    const resp = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [
            {
              role: 'user',
              parts: [
                { text: prompt },
                { inlineData: { mimeType, data: fileB64 } },
              ],
            },
          ],
          generationConfig: {
            temperature: 0.25,
            responseMimeType: 'application/json',
          },
        }),
      }
    )

    if (!resp.ok) {
      const errText = await resp.text()
      return res.status(502).json({
        configured: true,
        external_llm_used: false,
        error: `Gemini API error (${resp.status})`,
        detail: errText.slice(0, 300),
      })
    }

    const data = await resp.json()
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '{}'
    const cleaned = rawText.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '').trim()
    const parsed = JSON.parse(cleaned)
    const rawRisk = Number(parsed.risk_percent)
    const hasValidRisk = Number.isFinite(rawRisk) && rawRisk >= 0 && rawRisk <= 100
    const flagBoost = Math.min(40, metadataFlags.length * 18)
    const risk = hasValidRisk
      ? Math.min(100, Math.max(0, Math.round(rawRisk)))
      : Math.min(95, Math.max(5, 8 + flagBoost))
    const level = ['LOW', 'MEDIUM', 'HIGH'].includes(String(parsed.level || '').toUpperCase())
      ? String(parsed.level).toUpperCase()
      : risk >= 70
        ? 'HIGH'
        : risk >= 35
          ? 'MEDIUM'
          : 'LOW'

    let documentBox = null
    if (Array.isArray(parsed.document_box) && parsed.document_box.length === 4) {
      const nums = parsed.document_box.map((n) => Math.min(1000, Math.max(0, Math.round(Number(n)))))
      if (nums.every(Number.isFinite) && nums[2] - nums[0] > 60 && nums[3] - nums[1] > 60) {
        documentBox = nums
      }
    }

    return res.status(200).json({
      configured: true,
      external_llm_used: true,
      provider_mode: model,
      document_detected: parsed.document_detected === true,
      document_box: documentBox,
      paper_format: String(parsed.paper_format || 'Document'),
      risk_percent: risk,
      level,
      document_type: String(parsed.document_type || 'Document'),
      extracted_summary: parsed.extracted_summary || null,
      reasons: Array.isArray(parsed.reasons) ? parsed.reasons.slice(0, 6).map(String) : [],
      note: String(parsed.note || 'AI inspection complete. Cryptographic verification still requires an issuer-signed credential.'),
    })
  } catch (err) {
    return res.status(500).json({
      configured: true,
      external_llm_used: false,
      error: err?.message || 'AI fraud inspection failed',
    })
  }
}
