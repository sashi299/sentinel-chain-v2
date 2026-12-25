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
    const userQuery = String(body.query || 'Prepare a credential verification checklist').slice(0, 400)
    const workflowId = String(body.workflow_id || 'custom_ai_checklist').slice(0, 80)
    const credMeta = Array.isArray(body.credential_metadata) ? body.credential_metadata.slice(0, 20) : []
    const docMeta = Array.isArray(body.document_metadata) ? body.document_metadata.slice(0, 20) : []

    const prompt = [
      'You are Sentinel Chain AI Checklist Assistant.',
      'Generate a concise, practical, non-duplicate document/credential preparation checklist as strict JSON.',
      'Never claim official government approval. Output ONLY valid JSON matching this schema:',
      '{',
      '  "workflow_id": string,',
      '  "title": string,',
      '  "guidance_notice": string,',
      '  "checklist": [',
      '    {',
      '      "requirement_id": string (unique slug like req_1, req_2),',
      '      "label": string (short requirement title),',
      '      "status": "READY" | "MISSING" | "UPLOADED_UNVERIFIED" | "REVOKED" | "EXPIRED",',
      '      "rule_source": string (short source label like "AI Checklist Guidance"),',
      '      "note": string (1 clear sentence explaining what to prepare or verify)',
      '    }',
      '  ]',
      '}',
      `User Goal: ${userQuery}`,
      `Requested Workflow Template: ${workflowId}`,
      `Opt-in Credential Metadata (schema/status/expiry ONLY): ${JSON.stringify(credMeta)}`,
      `Opt-in Document Metadata (classification/status ONLY): ${JSON.stringify(docMeta)}`,
      'Provide 3 to 6 distinct, deduplicated requirements.',
    ].join('\n')

    const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite'
    const resp = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.2,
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
    const parsed = JSON.parse(rawText)

    const seen = new Set()
    const checklist = (Array.isArray(parsed.checklist) ? parsed.checklist : [])
      .filter((item) => {
        const key = String(item?.label || '').trim().toLowerCase()
        if (!key || seen.has(key)) return false
        seen.add(key)
        return true
      })
      .map((item, idx) => ({
        requirement_id: String(item?.requirement_id || `req_${idx + 1}`),
        label: String(item?.label || `Requirement ${idx + 1}`),
        status: ['READY', 'MISSING', 'UPLOADED_UNVERIFIED', 'REVOKED', 'EXPIRED'].includes(item?.status)
          ? item.status
          : 'MISSING',
        rule_source: String(item?.rule_source || `Gemini AI (${model})`),
        note: String(item?.note || 'Review this requirement before submission.'),
      }))

    return res.status(200).json({
      configured: true,
      workflow_id: String(parsed.workflow_id || workflowId),
      title: String(parsed.title || 'AI-Generated Checklist'),
      guidance_notice: String(
        parsed.guidance_notice || 'AI-generated guidance only — verify official requirements before submission.'
      ),
      external_llm_used: true,
      provider_mode: model,
      checklist,
    })
  } catch (err) {
    return res.status(500).json({
      configured: true,
      external_llm_used: false,
      error: err?.message || 'Failed to generate AI checklist',
    })
  }
}
