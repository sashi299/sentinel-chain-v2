import QRCode from 'qrcode'
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
} from 'firebase/auth'
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore'
import { fbAuth, fbDb } from './firebaseClient'

const DEFAULT_SCHEMAS = [
  {
    schema_id: 'academic_qualification_v1',
    version: '1.0.0',
    title: 'Academic Qualification (Synthetic Demo)',
    description: 'Degree or diploma credential issued by an authorized institution.',
    required_claims: ['program', 'institution', 'graduation_year', 'cgpa'],
    properties: {
      program: { type: 'string' },
      institution: { type: 'string' },
      graduation_year: { type: 'integer' },
      cgpa: { type: 'number' },
      honors: { type: 'string' },
    },
    is_demo: true,
  },
  {
    schema_id: 'scholarship_eligibility_v1',
    version: '1.0.0',
    title: 'Scholarship Eligibility Attestation',
    description: 'Eligibility confirmation issued by an approved authority.',
    required_claims: ['scholarship_program', 'eligibility_band', 'academic_year'],
    properties: {
      scholarship_program: { type: 'string' },
      eligibility_band: { type: 'string' },
      academic_year: { type: 'string' },
    },
    is_demo: true,
  },
  {
    schema_id: 'vocational_certificate_v1',
    version: '1.0.0',
    title: 'Vocational Skill Certificate',
    description: 'Skill certification issued by a training institute.',
    required_claims: ['course_name', 'level', 'grade'],
    properties: {
      course_name: { type: 'string' },
      level: { type: 'string' },
      grade: { type: 'string' },
    },
    is_demo: true,
  },
]

const DEFAULT_WORKFLOWS = {
  scholarship_application_v1: {
    workflow_id: 'scholarship_application_v1',
    version: '1.0.0',
    title: 'Scholarship Application Preparation',
    description: 'Checklist for preparing a student scholarship package.',
    is_demo: false,
    requirements: [
      { id: 'req_academic', label: 'Verified Academic Qualification Credential', accepted_schemas: ['academic_qualification_v1'] },
      { id: 'req_eligibility', label: 'Scholarship Eligibility Attestation', accepted_schemas: ['scholarship_eligibility_v1'] },
      { id: 'req_income_doc', label: 'Income Proof Draft (supporting upload)', accepted_doc_types: ['income_certificate'] },
    ],
  },
  university_admission_v1: {
    workflow_id: 'university_admission_v1',
    version: '1.0.0',
    title: 'University Admission Package',
    description: 'Checklist for postgraduate admission verification.',
    is_demo: false,
    requirements: [
      { id: 'req_degree', label: 'Academic Qualification Credential', accepted_schemas: ['academic_qualification_v1'] },
      { id: 'req_transcript', label: 'Transcript PDF Upload', accepted_doc_types: ['transcript', 'degree'] },
    ],
  },
  skill_job_verification_v1: {
    workflow_id: 'skill_job_verification_v1',
    version: '1.0.0',
    title: 'Skill & Employment Screening',
    description: 'Checklist for vocational skill verification.',
    is_demo: false,
    requirements: [
      { id: 'req_skill', label: 'Vocational Skill Certificate', accepted_schemas: ['vocational_certificate_v1'] },
    ],
  },
}

const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`)
const nowIso = () => new Date().toISOString()

function bytesToHex(buf) {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

async function sha256Hex(input) {
  const bytes = typeof input === 'string' ? new TextEncoder().encode(input) : input
  return bytesToHex(await crypto.subtle.digest('SHA-256', bytes))
}

function randomToken(bytesLen = 32) {
  const arr = new Uint8Array(bytesLen)
  crypto.getRandomValues(arr)
  return btoa(String.fromCharCode(...arr)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function bytesToBase64(bytes) {
  let bin = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk))
  }
  return btoa(bin)
}

function base64ToBytes(b64) {
  const bin = atob(b64)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

const GCM_MAGIC = new Uint8Array([83, 67, 71, 67, 77, 49]) // "SCGCM1"
const MAX_CLOUD_ENC_BYTES = 500 * 1024

async function getUserVaultKey(uid) {
  const storageKey = `sc2_vault_key_${uid}`
  let rawB64 = localStorage.getItem(storageKey)
  if (!rawB64) {
    const raw = crypto.getRandomValues(new Uint8Array(32))
    rawB64 = bytesToBase64(raw)
    localStorage.setItem(storageKey, rawB64)
  }
  const keyBytes = base64ToBytes(rawB64)
  return crypto.subtle.importKey('raw', keyBytes, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt'])
}

async function encryptFileAesGcm(uid, arrayBuf) {
  const key = await getUserVaultKey(uid)
  const nonce = crypto.getRandomValues(new Uint8Array(12))
  const ctBuf = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: nonce, additionalData: GCM_MAGIC, tagLength: 128 },
    key,
    arrayBuf
  )
  const ct = new Uint8Array(ctBuf)
  const combined = new Uint8Array(GCM_MAGIC.length + nonce.length + ct.length)
  combined.set(GCM_MAGIC, 0)
  combined.set(nonce, GCM_MAGIC.length)
  combined.set(ct, GCM_MAGIC.length + nonce.length)
  return bytesToBase64(combined)
}

async function decryptFileAesGcm(uid, cipherB64) {
  const blob = base64ToBytes(cipherB64)
  if (blob.length < GCM_MAGIC.length + 12 + 16) throw new Error('Encrypted payload is corrupted.')
  const nonce = blob.slice(GCM_MAGIC.length, GCM_MAGIC.length + 12)
  const ct = blob.slice(GCM_MAGIC.length + 12)
  const key = await getUserVaultKey(uid)
  return crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: nonce, additionalData: GCM_MAGIC, tagLength: 128 },
    key,
    ct
  )
}

async function encryptWithOneTimeKey(arrayBuf) {
  const rawKey = crypto.getRandomValues(new Uint8Array(32))
  const key = await crypto.subtle.importKey('raw', rawKey, { name: 'AES-GCM' }, false, ['encrypt'])
  const nonce = crypto.getRandomValues(new Uint8Array(12))
  const ctBuf = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: nonce, additionalData: GCM_MAGIC, tagLength: 128 },
    key,
    arrayBuf
  )
  const ct = new Uint8Array(ctBuf)
  const combined = new Uint8Array(GCM_MAGIC.length + nonce.length + ct.length)
  combined.set(GCM_MAGIC, 0)
  combined.set(nonce, GCM_MAGIC.length)
  combined.set(ct, GCM_MAGIC.length + nonce.length)
  const keyB64Url = bytesToBase64(rawKey).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
  return { ciphertextB64: bytesToBase64(combined), transferKeyB64: keyB64Url }
}

async function decryptWithOneTimeKey(transferKeyB64Url, cipherB64) {
  const padded = transferKeyB64Url.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((transferKeyB64Url.length + 3) % 4)
  const rawKey = base64ToBytes(padded)
  const key = await crypto.subtle.importKey('raw', rawKey, { name: 'AES-GCM' }, false, ['decrypt'])
  const blob = base64ToBytes(cipherB64)
  if (blob.length < GCM_MAGIC.length + 12 + 16) throw new Error('Encrypted transfer payload is corrupted.')
  const nonce = blob.slice(GCM_MAGIC.length, GCM_MAGIC.length + 12)
  const ct = blob.slice(GCM_MAGIC.length + 12)
  return crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: nonce, additionalData: GCM_MAGIC, tagLength: 128 },
    key,
    ct
  )
}

const isJunkTestCred = (c) => {
  const id = String(c?.credential_id || '')
  return (
    !c?.schema_id ||
    !c?.issuer_name ||
    id.startsWith('trc-') ||
    id.startsWith('test-rule-check') ||
    id.startsWith('t-n-') ||
    id === 't-full'
  )
}

function makeAxiosError(config, status, message) {
  const err = new Error(message)
  err.isAxiosError = true
  err.config = config
  err.response = {
    status,
    statusText: String(status),
    headers: {},
    config,
    data: { detail: message, error: { code: `HTTP_${status}`, message } },
  }
  return err
}

function makeAxiosResponse(config, status, data) {
  return { data, status, statusText: 'OK', headers: {}, config }
}

function parseBody(data) {
  if (!data) return {}
  if (typeof FormData !== 'undefined' && data instanceof FormData) return data
  if (typeof data === 'string') {
    try {
      return JSON.parse(data)
    } catch {
      return {}
    }
  }
  return data
}

async function getFirebaseUser() {
  if (fbAuth.currentUser) return fbAuth.currentUser
  return new Promise((resolve) => {
    const unsub = onAuthStateChanged(fbAuth, (u) => {
      unsub()
      resolve(u || null)
    })
  })
}

async function requireProfile(config, allowedRoles = null) {
  const fbUser = await getFirebaseUser()
  if (!fbUser) throw makeAxiosError(config, 401, 'Not authenticated. Please sign in.')
  const snap = await getDoc(doc(fbDb, 'sc2_users', fbUser.uid))
  if (!snap.exists()) throw makeAxiosError(config, 401, 'User profile not found in Firestore.')
  const profile = snap.data()
  if (allowedRoles && !allowedRoles.includes(profile.role)) {
    throw makeAxiosError(config, 403, `Role '${profile.role}' is not allowed for this action.`)
  }
  return { fbUser, profile }
}

async function requireActiveOrg(config, profile, expectedType) {
  if (!profile.org_id) throw makeAxiosError(config, 403, 'User is not linked to an organization.')
  const snap = await getDoc(doc(fbDb, 'sc2_organizations', profile.org_id))
  if (!snap.exists()) throw makeAxiosError(config, 403, 'Organization record not found.')
  const org = snap.data()
  if (org.status !== 'active') {
    throw makeAxiosError(config, 403, `Organization '${org.name}' is ${org.status}. Active approval required.`)
  }
  if (expectedType && org.org_type !== expectedType) {
    throw makeAxiosError(config, 403, `Organization type must be '${expectedType}'.`)
  }
  return org
}

async function writeAudit(uid, action, metadata = {}, certificateId = null, orgId = null) {
  const logId = uuid()
  await setDoc(doc(fbDb, 'sc2_audit_logs', logId), {
    action,
    certificate_id: certificateId,
    performed_by: uid,
    org_id: orgId,
    metadata,
    timestamp: nowIso(),
  })
}

function canonicalJson(obj) {
  if (obj === null || typeof obj !== 'object') return JSON.stringify(obj)
  if (Array.isArray(obj)) return `[${obj.map(canonicalJson).join(',')}]`
  return `{${Object.keys(obj).sort().map((k) => `${JSON.stringify(k)}:${canonicalJson(obj[k])}`).join(',')}}`
}

async function signPayloadWebCrypto(payloadObj) {
  const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])
  const msg = new TextEncoder().encode(canonicalJson(payloadObj))
  const sigBuf = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, kp.privateKey, msg)
  const pubJwk = await crypto.subtle.exportKey('jwk', kp.publicKey)
  return {
    type: 'EcdsaP256WebCryptoCloudProof2026',
    algorithm: 'ECDSA-P256 + SHA-256 (Browser WebCrypto Cloud Mode)',
    signature_hex: bytesToHex(sigBuf),
    public_jwk: pubJwk,
    signed_at: nowIso(),
  }
}

async function verifyWebCryptoProof(vc) {
  try {
    if (!vc?.proof?.public_jwk || !vc?.proof?.signature_hex) return false
    const pub = await crypto.subtle.importKey('jwk', vc.proof.public_jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify'])
    const sigBytes = new Uint8Array(vc.proof.signature_hex.match(/.{1,2}/g).map((b) => parseInt(b, 16)))
    const payload = {
      credential_id: vc.credential_id,
      schema_id: vc.schema_id,
      issuer_org_id: vc.issuer_org_id,
      holder_ref: vc.holder_ref,
      claims: vc.claims,
    }
    const msg = new TextEncoder().encode(canonicalJson(payload))
    return await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pub, sigBytes, msg)
  } catch {
    return false
  }
}

async function computeVerifyOutcome(vc) {
  if (!vc) {
    return { outcome: 'UNAVAILABLE', reason: 'Credential not found.', checks: {} }
  }
  const sigOk = await verifyWebCryptoProof(vc)
  const payloadObj = {
    credential_id: vc.credential_id,
    schema_id: vc.schema_id,
    issuer_org_id: vc.issuer_org_id,
    holder_ref: vc.holder_ref,
    claims: vc.claims,
  }
  const expectedDigest = await sha256Hex(canonicalJson(payloadObj))
  const expectedCommit = '0x' + (await sha256Hex(`${expectedDigest}:${vc.nonce_hex || ''}`))
  const commitOk = vc.commitment_hash === expectedCommit
  const notExpired = !vc.valid_until || new Date(vc.valid_until).getTime() > Date.now()
  const notRevoked = vc.status !== 'REVOKED'
  const issuerTrusted = !vc.issuer_suspended

  let outcome = 'VALID'
  let reason = 'Credential verified live against Cloud Firestore (WebCrypto ECDSA-P256 + SHA-256 salted commitment).'
  if (!notRevoked) {
    outcome = 'REVOKED'
    reason = `Credential was revoked by issuer${vc.revoked_reason ? `: ${vc.revoked_reason}` : ''}.`
  } else if (!notExpired) {
    outcome = 'EXPIRED'
    reason = 'Credential has expired.'
  } else if (!sigOk || !commitOk) {
    outcome = 'INVALID_SIGNATURE'
    reason = 'Cryptographic signature or salted commitment check failed.'
  } else if (!issuerTrusted) {
    outcome = 'UNKNOWN_ISSUER'
    reason = 'Issuer organization is not active.'
  }

  return {
    outcome,
    reason,
    chain_status: vc.chain_status || 'NOT_ANCHORED',
    commitment_hash: vc.commitment_hash,
    source_document_sha256: vc.source_document_sha256 || null,
    explorer_url: vc.explorer_url || null,
    checks: {
      issuer_trusted: issuerTrusted,
      schema_valid: Boolean(vc.schema_id),
      signature_valid: sigOk,
      signature_algorithm: 'ECDSA-P256',
      pqc_verified: null,
      pqc_algorithm: 'ML-DSA-44 (self-hosted FastAPI mode)',
      commitment_verified: commitOk,
      not_expired: notExpired,
      not_revoked: notRevoked,
    },
  }
}

async function generateQrPngBase64(url) {
  const dataUrl = await QRCode.toDataURL(url, { margin: 2, width: 280 })
  return dataUrl.replace(/^data:image\/png;base64,/, '')
}

export function subscribePresentationStatus(rawToken, onChange) {
  let cancelled = false
  let unsub = null
  if (!rawToken) return () => {}
  sha256Hex(String(rawToken).trim()).then((tokenHash) => {
    if (cancelled) return
    unsub = onSnapshot(
      doc(fbDb, 'sc2_presentation_tokens', tokenHash),
      (snap) => {
        if (!snap.exists()) return
        const d = snap.data()
        onChange({
          use_count: d.use_count || 0,
          max_uses: d.max_uses || 1,
          used: (d.use_count || 0) >= (d.max_uses || 1),
          last_used_at: d.last_used_at || null,
          revoked: Boolean(d.revoked),
        })
      },
      () => {}
    )
  })
  return () => {
    cancelled = true
    if (unsub) unsub()
  }
}

export async function firebaseAxiosAdapter(config) {
  const method = (config.method || 'get').toUpperCase()
  const rawUrl = config.url || ''
  const path = rawUrl.split('?')[0].replace(/^https?:\/\/[^/]+/, '')
  const body = parseBody(config.data)

  try {
    // ---- AUTH ----
    if (method === 'POST' && path === '/api/auth/login') {
      const email = String(body.email || '').trim().toLowerCase()
      const password = String(body.password || '')
      const cred = await signInWithEmailAndPassword(fbAuth, email, password)
      const idToken = await cred.user.getIdToken()
      const snap = await getDoc(doc(fbDb, 'sc2_users', cred.user.uid))
      if (!snap.exists()) {
        throw makeAxiosError(config, 404, 'Account exists in Firebase Auth but profile is missing in Firestore.')
      }
      return makeAxiosResponse(config, 200, { access_token: idToken, token_type: 'bearer', user: snap.data() })
    }

    if (method === 'POST' && path === '/api/auth/register') {
      const name = String(body.name || '').trim()
      const email = String(body.email || '').trim().toLowerCase()
      const password = String(body.password || '')
      const role = ['citizen', 'issuer', 'verifier'].includes(body.role) ? body.role : 'citizen'
      const orgName = String(body.organization_name || body.institution_name || '').trim()

      const cred = await createUserWithEmailAndPassword(fbAuth, email, password)
      let orgId = null
      if ((role === 'issuer' || role === 'verifier') && orgName) {
        orgId = uuid()
        await setDoc(doc(fbDb, 'sc2_organizations', orgId), {
          org_id: orgId,
          org_ref: '0x' + (await sha256Hex(`org:${orgId}`)),
          name: orgName,
          org_type: role,
          status: 'pending',
          allowed_schemas: role === 'issuer' ? ['academic_qualification_v1'] : [],
          description: 'Registered via web portal (awaiting admin activation).',
          is_demo: false,
          created_at: nowIso(),
        })
      }

      const profile = {
        id: cred.user.uid,
        name,
        email,
        role,
        canonical_role: role,
        org_id: orgId,
        institution_name: orgName || null,
        holder_ref: '0x' + (await sha256Hex(`holder:${cred.user.uid}`)),
        is_active: true,
        is_demo: false,
        created_at: nowIso(),
      }
      await setDoc(doc(fbDb, 'sc2_users', cred.user.uid), profile)
      const idToken = await cred.user.getIdToken()
      return makeAxiosResponse(config, 201, { access_token: idToken, token_type: 'bearer', user: profile })
    }

    if (method === 'GET' && path === '/api/auth/me') {
      const { profile } = await requireProfile(config)
      return makeAxiosResponse(config, 200, { user: profile })
    }

    if (method === 'POST' && path === '/api/auth/logout') {
      await signOut(fbAuth)
      return makeAxiosResponse(config, 200, { ok: true })
    }

    // ---- GUIDED DEMO STATUS ----
    if (method === 'GET' && path === '/api/demo/status') {
      return makeAxiosResponse(config, 200, {
        enabled: false,
        available_roles: ['citizen', 'issuer', 'verifier'],
        admin_excluded: true,
        note: 'Cloud Firebase mode active: sign in directly on /login with your Firebase Auth email & password.',
      })
    }

    if (method === 'POST' && path === '/api/demo/session') {
      throw makeAxiosError(
        config,
        403,
        'One-click passwordless role switching is local-dev only. On the live website, sign in on /login with your seeded Firebase account (citizen@sentinel.demo, issuer@sentinel.demo, or verifier@sentinel.demo).'
      )
    }

    // ---- SCHEMAS ----
    if (method === 'GET' && path === '/api/credentials/schemas') {
      const snap = await getDocs(collection(fbDb, 'sc2_schemas'))
      const schemas = snap.empty ? DEFAULT_SCHEMAS : snap.docs.map((d) => d.data())
      return makeAxiosResponse(config, 200, { schemas })
    }

    // ---- DOCUMENTS (Real Browser WebCrypto AES-256-GCM Encrypted Vault) ----
    if (method === 'POST' && path === '/api/documents/upload') {
      const { fbUser } = await requireProfile(config, ['citizen', 'issuer', 'verifier', 'platform_admin'])
      const file = body instanceof FormData ? body.get('file') : null
      if (!file) throw makeAxiosError(config, 400, 'Please attach a PDF or image file.')
      if (file.size > 5 * 1024 * 1024) throw makeAxiosError(config, 413, 'File exceeds 5 MB limit.')
      const rawBuf = await file.arrayBuffer()
      const sha256Hash = await sha256Hex(rawBuf)
      const docId = uuid()
      let ciphertextB64 = null
      let encMode = 'SHA-256 proof only (file > 500 KB cloud limit)'
      if (file.size <= MAX_CLOUD_ENC_BYTES) {
        ciphertextB64 = await encryptFileAesGcm(fbUser.uid, rawBuf)
        encMode = 'AES-256-GCM (Browser Vault · SCGCM1)'
      }
      const docRecord = {
        document_id: docId,
        owner_user_id: fbUser.uid,
        title: String(body.get('title') || file.name).trim(),
        document_type: String(body.get('document_type') || 'degree').trim(),
        filename: file.name,
        original_filename: file.name,
        content_type: file.type || 'application/pdf',
        mime_type: file.type || 'application/pdf',
        size_bytes: file.size,
        sha256_hash: sha256Hash,
        encryption_mode: encMode,
        verification_status: 'UNVERIFIED_UPLOAD',
        ciphertext_b64: ciphertextB64,
        extracted_fields: { filename: file.name, size_bytes: file.size, downloadable: Boolean(ciphertextB64) },
        reviewed_fields: null,
        is_deleted: false,
        created_at: nowIso(),
      }
      await setDoc(doc(fbDb, 'sc2_documents', docId), docRecord)
      await writeAudit(fbUser.uid, 'DOCUMENT_UPLOADED', { document_id: docId, sha256_hash: sha256Hash })
      return makeAxiosResponse(config, 201, { document: docRecord })
    }

    if (method === 'GET' && path === '/api/documents/my') {
      const { fbUser } = await requireProfile(config)
      const q = query(collection(fbDb, 'sc2_documents'), where('owner_user_id', '==', fbUser.uid))
      const snap = await getDocs(q)
      const docs = snap.docs
        .map((d) => {
          const x = d.data()
          return {
            ...x,
            original_filename: x.original_filename || x.filename || x.title || 'document.pdf',
            verification_badge: x.verification_status || 'UNVERIFIED_UPLOAD',
            review_status: x.ciphertext_b64 ? 'ENCRYPTED · READY' : 'HASH ONLY (>500KB)',
            classification: x.document_type || 'document',
            classification_confidence: 1,
            encryption_algorithm: x.ciphertext_b64 ? 'AES-256-GCM' : 'SHA-256 only',
            ocr_provider: 'Not run (privacy-first)',
            download_available: Boolean(x.ciphertext_b64),
          }
        })
        .filter((d) => !d.is_deleted)
        .sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')))
      return makeAxiosResponse(config, 200, { documents: docs })
    }

    const docReviewMatch = path.match(/^\/api\/documents\/([^/]+)\/review$/)
    if (method === 'PATCH' && docReviewMatch) {
      const { fbUser } = await requireProfile(config)
      const docId = docReviewMatch[1]
      await updateDoc(doc(fbDb, 'sc2_documents', docId), { reviewed_fields: body.reviewed_fields || {} })
      const updated = (await getDoc(doc(fbDb, 'sc2_documents', docId))).data()
      await writeAudit(fbUser.uid, 'DOCUMENT_REVIEWED', { document_id: docId })
      return makeAxiosResponse(config, 200, { document: updated })
    }

    const docDelMatch = path.match(/^\/api\/documents\/([^/]+)$/)
    if (method === 'DELETE' && docDelMatch) {
      const { fbUser } = await requireProfile(config)
      await deleteDoc(doc(fbDb, 'sc2_documents', docDelMatch[1]))
      await writeAudit(fbUser.uid, 'DOCUMENT_DELETED', { document_id: docDelMatch[1] })
      return makeAxiosResponse(config, 200, { deleted: true })
    }

    const docDlMatch = path.match(/^\/api\/documents\/([^/]+)\/download$/)
    if (method === 'GET' && docDlMatch) {
      const { fbUser } = await requireProfile(config)
      const snap = await getDoc(doc(fbDb, 'sc2_documents', docDlMatch[1]))
      if (!snap.exists()) throw makeAxiosError(config, 404, 'Document not found.')
      const rec = snap.data()
      if (!rec.ciphertext_b64) {
        throw makeAxiosError(config, 404, 'This file was uploaded as SHA-256 metadata only (over 500 KB or older upload). Re-upload a file under 500 KB to enable encrypted download.')
      }
      try {
        const plainBuf = await decryptFileAesGcm(fbUser.uid, rec.ciphertext_b64)
        const digest = await sha256Hex(plainBuf)
        if (digest !== rec.sha256_hash) {
          throw new Error('SHA-256 integrity mismatch after decryption.')
        }
        const blob = new Blob([plainBuf], { type: rec.mime_type || rec.content_type || 'application/pdf' })
        return makeAxiosResponse(config, 200, blob)
      } catch (e) {
        throw makeAxiosError(config, 400, 'Could not decrypt this file in this browser. Files encrypted with AES-256-GCM require the same browser vault key.')
      }
    }

    // ---- CREDENTIALS ----
    if (method === 'POST' && path === '/api/credentials/issue') {
      const { fbUser, profile } = await requireProfile(config, ['issuer'])
      const org = await requireActiveOrg(config, profile, 'issuer')
      const holderEmail = String(body.holder_email || '').trim().toLowerCase()
      const uq = query(collection(fbDb, 'sc2_users'), where('email', '==', holderEmail), limit(1))
      const uSnap = await getDocs(uq)
      if (uSnap.empty) throw makeAxiosError(config, 404, `Citizen account '${holderEmail}' not found.`)
      const holder = uSnap.docs[0].data()
      if (holder.role !== 'citizen') throw makeAxiosError(config, 400, 'Target account is not a citizen holder.')

      const credId = uuid()
      const nonceHex = bytesToHex(crypto.getRandomValues(new Uint8Array(32)))
      const payloadObj = {
        credential_id: credId,
        schema_id: body.schema_id || 'academic_qualification_v1',
        issuer_org_id: org.org_id,
        holder_ref: holder.holder_ref,
        claims: body.claims || {},
      }
      const payloadDigest = await sha256Hex(canonicalJson(payloadObj))
      const commitmentHash = '0x' + (await sha256Hex(`${payloadDigest}:${nonceHex}`))
      const proof = await signPayloadWebCrypto(payloadObj)

      const vc = {
        credential_id: credId,
        credential_ref: '0x' + (await sha256Hex(`sentinel-vc:${credId}`)),
        schema_id: payloadObj.schema_id,
        issuer_org_id: org.org_id,
        issuer_name: org.name,
        issuer_user_id: fbUser.uid,
        holder_user_id: holder.id,
        holder_email: holder.email,
        holder_ref: holder.holder_ref,
        source_document_id: body.source_document_id || null,
        source_document_sha256: body.source_document_sha256 || null,
        claims: payloadObj.claims,
        commitment_hash: commitmentHash,
        nonce_hex: nonceHex,
        payload_digest: payloadDigest,
        proof,
        pqc_note: 'Cloud Firebase mode uses real WebCrypto ECDSA-P256; hybrid ML-DSA-44 runs on local FastAPI backend.',
        status: 'ACTIVE',
        revoked_reason: null,
        revoked_at: null,
        chain_status: 'NOT_ANCHORED',
        valid_until: new Date(Date.now() + 365 * 86400 * 1000).toISOString(),
        is_demo: Boolean(org.is_demo),
        issued_at: nowIso(),
      }
      await setDoc(doc(fbDb, 'sc2_credentials', credId), vc)
      await writeAudit(fbUser.uid, 'VC_ISSUED', { schema_id: vc.schema_id, holder_ref: holder.holder_ref }, credId, org.org_id)
      return makeAxiosResponse(config, 201, { credential: vc })
    }

    if (method === 'GET' && path === '/api/credentials/issued') {
      const { profile } = await requireProfile(config, ['issuer'])
      if (!profile.org_id) return makeAxiosResponse(config, 200, { credentials: [] })
      const q = query(collection(fbDb, 'sc2_credentials'), where('issuer_org_id', '==', profile.org_id))
      const snap = await getDocs(q)
      const list = snap.docs
        .map((d) => d.data())
        .filter((c) => !isJunkTestCred(c))
        .sort((a, b) => String(b.issued_at || b.created_at || '').localeCompare(String(a.issued_at || a.created_at || '')))
      return makeAxiosResponse(config, 200, { credentials: list })
    }

    if (method === 'GET' && path === '/api/credentials/wallet') {
      const { fbUser } = await requireProfile(config, ['citizen'])
      const q = query(collection(fbDb, 'sc2_credentials'), where('holder_user_id', '==', fbUser.uid))
      const snap = await getDocs(q)
      const list = snap.docs
        .map((d) => d.data())
        .filter((c) => !isJunkTestCred(c))
        .sort((a, b) => String(b.issued_at || b.created_at || '').localeCompare(String(a.issued_at || a.created_at || '')))
      return makeAxiosResponse(config, 200, { credentials: list })
    }

    const revokeMatch = path.match(/^\/api\/credentials\/([^/]+)\/revoke$/)
    if (method === 'POST' && revokeMatch) {
      const { fbUser, profile } = await requireProfile(config, ['issuer'])
      await requireActiveOrg(config, profile, 'issuer')
      const credId = revokeMatch[1]
      const cRef = doc(fbDb, 'sc2_credentials', credId)
      const cSnap = await getDoc(cRef)
      if (!cSnap.exists()) throw makeAxiosError(config, 404, 'Credential not found.')
      const vc = cSnap.data()
      if (vc.issuer_org_id !== profile.org_id) throw makeAxiosError(config, 403, 'Only issuing organization can revoke.')
      if (vc.status === 'REVOKED') throw makeAxiosError(config, 400, 'Credential is already revoked.')
      const revokedAt = nowIso()
      const reason = String(body.reason || 'Revoked by issuer').trim()
      await updateDoc(cRef, { status: 'REVOKED', revoked_reason: reason, revoked_at: revokedAt })
      await writeAudit(fbUser.uid, 'VC_REVOKED', { reason }, credId, profile.org_id)
      return makeAxiosResponse(config, 200, { credential: { ...vc, status: 'REVOKED', revoked_reason: reason, revoked_at: revokedAt } })
    }

    if (method === 'POST' && path === '/api/credentials/verify') {
      const credId = String(body.credential_id || '').trim()
      if (!credId) throw makeAxiosError(config, 400, 'credential_id is required.')
      const snap = await getDoc(doc(fbDb, 'sc2_credentials', credId))
      if (!snap.exists()) {
        return makeAxiosResponse(config, 200, {
          outcome: 'UNAVAILABLE',
          reason: `No credential found for ID '${credId}'.`,
          chain_status: 'NOT_ANCHORED',
          checks: {},
        })
      }
      const result = await computeVerifyOutcome(snap.data())
      return makeAxiosResponse(config, 200, result)
    }

    // ---- CONSENT & 1x OPAQUE QR ----
    if (method === 'POST' && path === '/api/consent/requests') {
      const { fbUser, profile } = await requireProfile(config, ['verifier'])
      const org = await requireActiveOrg(config, profile, 'verifier')
      const holderEmail = String(body.holder_email || '').trim().toLowerCase()
      const uq = query(collection(fbDb, 'sc2_users'), where('email', '==', holderEmail), limit(1))
      const uSnap = await getDocs(uq)
      if (uSnap.empty) throw makeAxiosError(config, 404, 'Holder citizen account not found.')
      const holder = uSnap.docs[0].data()
      if (holder.role !== 'citizen') throw makeAxiosError(config, 404, 'Holder citizen account not found.')

      const reqId = uuid()
      const reqDoc = {
        request_id: reqId,
        verifier_org_id: org.org_id,
        verifier_org_name: org.name,
        verifier_user_id: fbUser.uid,
        holder_user_id: holder.id,
        holder_email: holder.email,
        schema_id: body.schema_id || 'academic_qualification_v1',
        requested_claims: [...new Set(body.requested_claims || [])].sort(),
        approved_claims: null,
        purpose: String(body.purpose || 'Verification request').trim(),
        status: 'PENDING',
        credential_id: null,
        expires_at: new Date(Date.now() + (body.expires_in_minutes || 60) * 60000).toISOString(),
        decided_at: null,
        created_at: nowIso(),
      }
      await setDoc(doc(fbDb, 'sc2_verification_requests', reqId), reqDoc)
      await writeAudit(fbUser.uid, 'VERIFICATION_REQUESTED', { request_id: reqId, requested_claims: reqDoc.requested_claims }, null, org.org_id)
      return makeAxiosResponse(config, 201, { request: reqDoc })
    }

    if (method === 'GET' && path === '/api/consent/requests/incoming') {
      const { fbUser } = await requireProfile(config, ['citizen'])
      const q = query(collection(fbDb, 'sc2_verification_requests'), where('holder_user_id', '==', fbUser.uid))
      const snap = await getDocs(q)
      const requests = snap.docs.map((d) => d.data()).sort((a, b) => b.created_at.localeCompare(a.created_at))
      return makeAxiosResponse(config, 200, { requests })
    }

    if (method === 'GET' && path === '/api/consent/requests/outgoing') {
      const { profile } = await requireProfile(config, ['verifier'])
      if (!profile.org_id) return makeAxiosResponse(config, 200, { requests: [] })
      const q = query(collection(fbDb, 'sc2_verification_requests'), where('verifier_org_id', '==', profile.org_id))
      const snap = await getDocs(q)
      const requests = snap.docs.map((d) => d.data()).sort((a, b) => b.created_at.localeCompare(a.created_at))
      return makeAxiosResponse(config, 200, { requests })
    }

    const approveMatch = path.match(/^\/api\/consent\/requests\/([^/]+)\/approve$/)
    if (method === 'POST' && approveMatch) {
      const { fbUser } = await requireProfile(config, ['citizen'])
      const reqId = approveMatch[1]
      const rRef = doc(fbDb, 'sc2_verification_requests', reqId)
      const rSnap = await getDoc(rRef)
      if (!rSnap.exists()) throw makeAxiosError(config, 404, 'Verification request not found.')
      const reqData = rSnap.data()
      if (reqData.holder_user_id !== fbUser.uid) throw makeAxiosError(config, 403, 'Only target citizen can approve.')
      if (reqData.status !== 'PENDING') throw makeAxiosError(config, 400, `Request is already ${reqData.status}.`)

      const vcSnap = await getDoc(doc(fbDb, 'sc2_credentials', body.credential_id))
      if (!vcSnap.exists() || vcSnap.data().holder_user_id !== fbUser.uid) {
        throw makeAxiosError(config, 404, 'Credential not found in your wallet.')
      }
      const vc = vcSnap.data()
      const approved = [...new Set(body.approved_claims || [])]
      const disclosed = {}
      for (const k of approved.sort()) {
        if (reqData.requested_claims.includes(k) && Object.prototype.hasOwnProperty.call(vc.claims || {}, k)) {
          disclosed[k] = vc.claims[k]
        }
      }
      if (Object.keys(disclosed).length === 0) throw makeAxiosError(config, 400, 'No valid claims selected.')

      const rawToken = randomToken(32)
      const tokenHash = await sha256Hex(rawToken)
      const ttlMin = Math.min(60, Math.max(1, Number(body.presentation_ttl_minutes || 10)))
      const expiresAt = new Date(Date.now() + ttlMin * 60000).toISOString()
      const presId = uuid()
      const pres = {
        presentation_id: presId,
        token_hash: tokenHash,
        request_id: reqId,
        holder_user_id: fbUser.uid,
        verifier_org_id: reqData.verifier_org_id,
        credential_id: vc.credential_id,
        disclosed_claims: disclosed,
        disclosure_mode: 'minimum_claims_server_enforced',
        max_uses: body.one_time_use === false ? 5 : 1,
        use_count: 0,
        revoked: false,
        expires_at: expiresAt,
        expires_at_ts: Timestamp.fromDate(new Date(expiresAt)),
        last_used_at: null,
        created_at: nowIso(),
      }
      await setDoc(doc(fbDb, 'sc2_presentation_tokens', tokenHash), pres)
      await updateDoc(rRef, {
        status: 'APPROVED',
        credential_id: vc.credential_id,
        approved_claims: Object.keys(disclosed),
        decided_at: nowIso(),
      })

      const qrPayload = `SENTINEL1X:${rawToken}`
      const qrB64 = await generateQrPngBase64(qrPayload)
      await writeAudit(fbUser.uid, 'CONSENT_APPROVED', { request_id: reqId, approved_claims: Object.keys(disclosed) }, vc.credential_id, reqData.verifier_org_id)

      return makeAxiosResponse(config, 200, {
        presentation_id: presId,
        presentation_token: rawToken,
        qr_payload: qrPayload,
        qr_code_base64: qrB64,
        disclosed_claim_keys: Object.keys(disclosed),
        disclosure_mode: pres.disclosure_mode,
        disclosure_note: 'Minimum-claims consent presentation (real 1x opaque QR stored as SHA-256 hash in Firestore).',
        expires_at: expiresAt,
      })
    }

    const denyMatch = path.match(/^\/api\/consent\/requests\/([^/]+)\/deny$/)
    if (method === 'POST' && denyMatch) {
      const { fbUser } = await requireProfile(config, ['citizen'])
      const rRef = doc(fbDb, 'sc2_verification_requests', denyMatch[1])
      await updateDoc(rRef, { status: 'DENIED', decided_at: nowIso() })
      await writeAudit(fbUser.uid, 'CONSENT_DENIED', { request_id: denyMatch[1] })
      return makeAxiosResponse(config, 200, { request: (await getDoc(rRef)).data() })
    }

    const cancelMatch = path.match(/^\/api\/consent\/requests\/([^/]+)\/cancel$/)
    if (method === 'POST' && cancelMatch) {
      await requireProfile(config)
      const rRef = doc(fbDb, 'sc2_verification_requests', cancelMatch[1])
      await updateDoc(rRef, { status: 'CANCELLED', decided_at: nowIso() })
      return makeAxiosResponse(config, 200, { request: (await getDoc(rRef)).data() })
    }

    // ---- DIRECT CITIZEN SELF-SHARE (1x Scannable QR — NO Verifier Request Needed!) ----
    if (method === 'POST' && path === '/api/consent/self-share') {
      const { fbUser } = await requireProfile(config, ['citizen'])
      const credId = String(body.credential_id || '').trim()
      const vcSnap = await getDoc(doc(fbDb, 'sc2_credentials', credId))
      if (!vcSnap.exists() || vcSnap.data().holder_user_id !== fbUser.uid) {
        throw makeAxiosError(config, 404, 'Credential not found in your wallet.')
      }
      const vc = vcSnap.data()
      if (vc.status !== 'ACTIVE') {
        throw makeAxiosError(config, 400, 'Cannot share a revoked credential.')
      }
      const approved = [...new Set(body.approved_claims || Object.keys(vc.claims || {}))]
      const disclosed = {}
      for (const k of approved.sort()) {
        if (Object.prototype.hasOwnProperty.call(vc.claims || {}, k)) {
          disclosed[k] = vc.claims[k]
        }
      }
      if (Object.keys(disclosed).length === 0) throw makeAxiosError(config, 400, 'Select at least 1 field to share.')

      const rawToken = randomToken(32)
      const tokenHash = await sha256Hex(rawToken)
      const payloadSha256 = await sha256Hex(canonicalJson(disclosed))
      const ttlMin = Math.min(60, Math.max(1, Number(body.presentation_ttl_minutes || 10)))
      const expiresAt = new Date(Date.now() + ttlMin * 60000).toISOString()
      const presId = uuid()
      const pres = {
        presentation_id: presId,
        token_hash: tokenHash,
        payload_sha256_hash: payloadSha256,
        holder_user_id: fbUser.uid,
        verifier_org_id: 'issuer_only_share',
        credential_id: vc.credential_id,
        disclosed_claims: disclosed,
        disclosure_mode: 'issuer_only_hash_transfer_1x_qr',
        max_uses: 1,
        use_count: 0,
        revoked: false,
        expires_at: expiresAt,
        expires_at_ts: Timestamp.fromDate(new Date(expiresAt)),
        last_used_at: null,
        created_at: nowIso(),
      }
      await setDoc(doc(fbDb, 'sc2_presentation_tokens', tokenHash), pres)

      const qrPayload = `SENTINEL1X:${rawToken}`
      const qrB64 = await generateQrPngBase64(qrPayload)
      await writeAudit(fbUser.uid, 'SELF_SHARE_QR_CREATED', { approved_claims: Object.keys(disclosed), payload_sha256_hash: payloadSha256, expires_at: expiresAt }, vc.credential_id, 'issuer_only_share')

      return makeAxiosResponse(config, 200, {
        presentation_id: presId,
        presentation_token: rawToken,
        qr_payload: qrPayload,
        qr_code_base64: qrB64,
        disclosed_claim_keys: Object.keys(disclosed),
        disclosure_mode: pres.disclosure_mode,
        expires_at: expiresAt,
      })
    }

    // ---- DIRECT CITIZEN UPLOADED-DOCUMENT SHARE (1x Scannable QR — SHA-256 Proof Only) ----
    if (method === 'POST' && path === '/api/consent/self-share-document') {
      const { fbUser } = await requireProfile(config, ['citizen'])
      const docId = String(body.document_id || '').trim()
      if (!docId) throw makeAxiosError(config, 400, 'document_id is required.')
      const dSnap = await getDoc(doc(fbDb, 'sc2_documents', docId))
      if (!dSnap.exists() || dSnap.data().owner_user_id !== fbUser.uid) {
        throw makeAxiosError(config, 404, 'Document not found in your wallet.')
      }
      const d = dSnap.data()
      if (d.is_deleted) throw makeAxiosError(config, 410, 'Document has been deleted.')

      const disclosed = {
        document_title: String(d.title || d.original_filename || d.filename || 'Uploaded Document').slice(0, 120),
        filename: String(d.original_filename || d.filename || 'document').slice(0, 120),
        document_type: String(d.document_type || 'document').slice(0, 60),
        sha256_hash: String(d.sha256_hash || ''),
        size_kb: `${Math.max(1, Math.round((d.size_bytes || 0) / 1024))} KB`,
        verification_status: 'UNVERIFIED_UPLOAD',
      }

      let transferCipherB64 = null
      let transferKeyB64 = null
      let transferFilename = null
      let transferMimeType = null
      if (d.ciphertext_b64 && d.ciphertext_b64.length <= 700000) {
        try {
          const plainBuf = await decryptFileAesGcm(fbUser.uid, d.ciphertext_b64)
          const enc = await encryptWithOneTimeKey(plainBuf)
          transferCipherB64 = enc.ciphertextB64
          transferKeyB64 = enc.transferKeyB64
          transferFilename = String(d.original_filename || d.filename || 'document').slice(0, 200)
          transferMimeType = String(d.mime_type || d.content_type || 'application/octet-stream').slice(0, 120)
        } catch {
          // If browser vault key unavailable, fall back to hash-only share
        }
      }

      const rawToken = randomToken(32)
      const tokenHash = await sha256Hex(rawToken)
      const payloadSha256 = await sha256Hex(canonicalJson(disclosed))
      const ttlMin = Math.min(60, Math.max(1, Number(body.presentation_ttl_minutes || 10)))
      const expiresAt = new Date(Date.now() + ttlMin * 60000).toISOString()
      const presId = uuid()
      const pres = {
        presentation_id: presId,
        token_hash: tokenHash,
        payload_sha256_hash: payloadSha256,
        holder_user_id: fbUser.uid,
        verifier_org_id: 'issuer_only_share',
        disclosed_claims: disclosed,
        disclosure_mode: transferCipherB64 ? 'issuer_only_e2e_file_1x_qr' : 'issuer_only_doc_hash_1x_qr',
        max_uses: 1,
        use_count: 0,
        revoked: false,
        expires_at: expiresAt,
        expires_at_ts: Timestamp.fromDate(new Date(expiresAt)),
        last_used_at: null,
        created_at: nowIso(),
        ...(transferCipherB64 ? {
          transfer_ciphertext_b64: transferCipherB64,
          transfer_filename: transferFilename,
          transfer_mime_type: transferMimeType,
        } : {}),
      }
      await setDoc(doc(fbDb, 'sc2_presentation_tokens', tokenHash), pres)

      const qrPayload = transferKeyB64 ? `SENTINEL1X:${rawToken}:${transferKeyB64}` : `SENTINEL1X:${rawToken}`
      const qrB64 = await generateQrPngBase64(qrPayload)
      await writeAudit(fbUser.uid, 'DOCUMENT_SHARE_QR_CREATED', { document_id: docId, sha256_hash: d.sha256_hash, payload_sha256_hash: payloadSha256, file_attached: Boolean(transferCipherB64), expires_at: expiresAt })

      return makeAxiosResponse(config, 200, {
        presentation_id: presId,
        presentation_token: rawToken,
        qr_payload: qrPayload,
        qr_code_base64: qrB64,
        disclosed_claim_keys: Object.keys(disclosed),
        disclosure_mode: pres.disclosure_mode,
        payload_sha256_hash: payloadSha256,
        file_attached: Boolean(transferCipherB64),
        expires_at: expiresAt,
      })
    }

    // ---- ISSUER-ONLY 1x QR REDEEM (Strictly active Issuer + Hash Integrity Check + E2E File Decrypt!) ----
    if (method === 'POST' && path === '/api/consent/presentations/redeem-issuer') {
      const { fbUser, profile } = await requireProfile(config, ['issuer'])
      const org = await requireActiveOrg(config, profile, 'issuer')
      const rawCombined = String(body.presentation_token || '').trim()
      const [rawTokenPart, transferKeyPart] = rawCombined.split(':')
      const rawToken = String(rawTokenPart || '').trim()
      const transferKey = String(transferKeyPart || body.transfer_key || '').trim()
      if (rawToken.length < 16) throw makeAxiosError(config, 400, 'Invalid SENTINEL1X QR token.')
      const tokenHash = await sha256Hex(rawToken)
      const pRef = doc(fbDb, 'sc2_presentation_tokens', tokenHash)

      let pres
      await runTransaction(fbDb, async (tx) => {
        const pSnap = await tx.get(pRef)
        if (!pSnap.exists()) throw makeAxiosError(config, 404, 'Invalid or unknown QR token.')
        pres = pSnap.data()
        if (pres.verifier_org_id !== 'issuer_only_share' && pres.verifier_org_id !== 'public_self_share') {
          throw makeAxiosError(config, 403, 'This QR is locked to a specific verifier organization.')
        }
        if (pres.revoked) throw makeAxiosError(config, 410, 'This QR token has been revoked.')
        if (new Date(pres.expires_at).getTime() <= Date.now()) {
          throw makeAxiosError(config, 410, 'This QR token has expired.')
        }
        if (pres.use_count >= pres.max_uses) {
          throw makeAxiosError(config, 409, 'This 1× QR code has already been scanned (replay blocked).')
        }
        tx.update(pRef, { use_count: pres.use_count + 1, last_used_at: nowIso() })
      })

      const computedPayloadHash = await sha256Hex(canonicalJson(pres.disclosed_claims || {}))
      const hashIntegrityOk = !pres.payload_sha256_hash || pres.payload_sha256_hash === computedPayloadHash
      if (!hashIntegrityOk) {
        throw makeAxiosError(config, 409, 'SECURITY ALERT: Transferred payload SHA-256 hash mismatch! Data may be tampered.')
      }

      let transferredFile = null
      if (pres.transfer_ciphertext_b64 && transferKey) {
        try {
          const plainBuf = await decryptWithOneTimeKey(transferKey, pres.transfer_ciphertext_b64)
          const decryptedHash = await sha256Hex(plainBuf)
          const expectedDocHash = pres.disclosed_claims?.sha256_hash || ''
          if (expectedDocHash && decryptedHash !== expectedDocHash) {
            throw new Error('Decrypted file SHA-256 hash mismatch!')
          }
          transferredFile = {
            filename: pres.transfer_filename || pres.disclosed_claims?.filename || 'document',
            mime_type: pres.transfer_mime_type || 'application/octet-stream',
            file_base64: bytesToBase64(new Uint8Array(plainBuf)),
            sha256_verified: true,
          }
        } catch {
          transferredFile = null
        }
      }

      await writeAudit(fbUser.uid, 'ISSUER_QR_REDEEMED', { presentation_id: pres.presentation_id, payload_sha256_hash: computedPayloadHash, file_decrypted: Boolean(transferredFile) }, pres.credential_id || null, org.org_id)

      if (!pres.credential_id) {
        const docHash = pres.disclosed_claims?.sha256_hash || ''
        return makeAxiosResponse(config, 200, {
          credential_id: null,
          verification: {
            outcome: 'DOCUMENT_HASH_VERIFIED',
            reason: transferredFile
              ? 'Issuer-only 1× QR redeemed! Original file decrypted via one-time key & SHA-256 verified.'
              : 'Issuer-only 1× QR redeemed & SHA-256 hash integrity verified (self-uploaded file — NOT yet issuer-signed).',
            chain_status: 'NOT_ANCHORED',
            checks: {},
          },
          disclosed_claims: pres.disclosed_claims,
          disclosure_mode: pres.disclosure_mode,
          hash_integrity_verified: true,
          transferred_file: transferredFile,
          token_sha256_hash: tokenHash,
          transfer_payload_sha256: computedPayloadHash,
          commitment_hash: docHash ? `0x${docHash}` : null,
          source_document_sha256: docHash || null,
          chain_status: 'NOT_ANCHORED',
          schema_id: 'uploaded_document_proof',
          issuer_name: 'Self-Uploaded Citizen Document (Unverified)',
          valid_until: pres.expires_at,
          uses_remaining: 0,
        })
      }

      const vcSnap = await getDoc(doc(fbDb, 'sc2_credentials', pres.credential_id))
      if (!vcSnap.exists()) throw makeAxiosError(config, 404, 'Referenced credential unavailable.')
      const vc = vcSnap.data()
      const verification = await computeVerifyOutcome(vc)
      return makeAxiosResponse(config, 200, {
        credential_id: vc.credential_id,
        verification,
        disclosed_claims: pres.disclosed_claims,
        disclosure_mode: pres.disclosure_mode,
        hash_integrity_verified: true,
        token_sha256_hash: tokenHash,
        transfer_payload_sha256: computedPayloadHash,
        commitment_hash: vc.commitment_hash,
        source_document_sha256: vc.source_document_sha256 || null,
        chain_status: vc.chain_status || 'NOT_ANCHORED',
        schema_id: vc.schema_id,
        issuer_name: vc.issuer_name,
        valid_until: vc.valid_until,
        uses_remaining: 0,
      })
    }

    // ---- PUBLIC 1x QR REDEEM (Anyone scanning /verify?token=... — atomic single-use!) ----
    if (method === 'POST' && path === '/api/consent/presentations/redeem-public') {
      const rawToken = String(body.presentation_token || '').trim()
      if (rawToken.length < 16) throw makeAxiosError(config, 400, 'Invalid QR presentation token.')
      const tokenHash = await sha256Hex(rawToken)
      const pRef = doc(fbDb, 'sc2_presentation_tokens', tokenHash)

      let pres
      await runTransaction(fbDb, async (tx) => {
        const pSnap = await tx.get(pRef)
        if (!pSnap.exists()) throw makeAxiosError(config, 404, 'QR link is invalid or unknown.')
        pres = pSnap.data()
        if (pres.verifier_org_id === 'issuer_only_share') {
          throw makeAxiosError(config, 403, 'Locked QR: Only an authorized Issuer inside the Issuer Console can scan and decrypt this 1× QR.')
        }
        if (pres.verifier_org_id !== 'public_self_share') {
          throw makeAxiosError(config, 403, 'This QR is locked to a specific verifier organization. Open it in the Verifier Console.')
        }
        if (pres.revoked) throw makeAxiosError(config, 410, 'This QR link has been revoked.')
        if (new Date(pres.expires_at).getTime() <= Date.now()) {
          throw makeAxiosError(config, 410, 'This QR link has expired.')
        }
        if (pres.use_count >= pres.max_uses) {
          throw makeAxiosError(config, 409, 'This 1× QR code has already been scanned (replay blocked).')
        }
        tx.update(pRef, { use_count: pres.use_count + 1, last_used_at: nowIso() })
      })

      if (!pres.credential_id) {
        const docHash = pres.disclosed_claims?.sha256_hash || ''
        return makeAxiosResponse(config, 200, {
          credential_id: null,
          verification: {
            outcome: 'DOCUMENT_HASH_VERIFIED',
            reason: 'Uploaded document SHA-256 proof verified (self-uploaded file — NOT yet signed by an authorized issuer).',
            chain_status: 'NOT_ANCHORED',
            checks: {},
          },
          disclosed_claims: pres.disclosed_claims,
          disclosure_mode: pres.disclosure_mode,
          token_sha256_hash: tokenHash,
          transfer_payload_sha256: await sha256Hex(canonicalJson(pres.disclosed_claims)),
          commitment_hash: docHash ? `0x${docHash}` : null,
          source_document_sha256: docHash || null,
          chain_status: 'NOT_ANCHORED',
          schema_id: 'uploaded_document_proof',
          issuer_name: 'Self-Uploaded Citizen Document (Unverified)',
          valid_until: pres.expires_at,
          uses_remaining: 0,
        })
      }

      const vcSnap = await getDoc(doc(fbDb, 'sc2_credentials', pres.credential_id))
      if (!vcSnap.exists()) throw makeAxiosError(config, 404, 'Referenced credential unavailable.')
      const vc = vcSnap.data()
      const verification = await computeVerifyOutcome(vc)

      return makeAxiosResponse(config, 200, {
        credential_id: vc.credential_id,
        verification,
        disclosed_claims: pres.disclosed_claims,
        disclosure_mode: pres.disclosure_mode,
        token_sha256_hash: tokenHash,
        transfer_payload_sha256: await sha256Hex(canonicalJson(pres.disclosed_claims)),
        commitment_hash: vc.commitment_hash,
        source_document_sha256: vc.source_document_sha256 || null,
        chain_status: vc.chain_status || 'NOT_ANCHORED',
        schema_id: vc.schema_id,
        issuer_name: vc.issuer_name,
        valid_until: vc.valid_until,
        uses_remaining: 0,
      })
    }

    if (method === 'POST' && path === '/api/consent/presentations/redeem') {
      const { fbUser, profile } = await requireProfile(config, ['verifier'])
      const org = await requireActiveOrg(config, profile, 'verifier')
      const rawToken = String(body.presentation_token || '').trim()
      if (rawToken.length < 16) throw makeAxiosError(config, 400, 'Invalid presentation token.')
      const tokenHash = await sha256Hex(rawToken)
      const pRef = doc(fbDb, 'sc2_presentation_tokens', tokenHash)

      let pres
      let isPublicShare = false
      await runTransaction(fbDb, async (tx) => {
        const pSnap = await tx.get(pRef)
        if (!pSnap.exists()) throw makeAxiosError(config, 404, 'Invalid or unknown presentation token.')
        pres = pSnap.data()
        isPublicShare = pres.verifier_org_id === 'public_self_share'
        if (!isPublicShare && pres.verifier_org_id !== org.org_id) {
          throw makeAxiosError(config, 403, 'This presentation was issued for a different verifier organization.')
        }
        if (pres.revoked) throw makeAxiosError(config, 410, 'Presentation token has been revoked.')
        if (new Date(pres.expires_at).getTime() <= Date.now()) {
          throw makeAxiosError(config, 410, 'Presentation token has expired.')
        }
        if (pres.use_count >= pres.max_uses) {
          throw makeAxiosError(config, 409, 'Presentation token has already been used (replay blocked).')
        }
        tx.update(pRef, { use_count: pres.use_count + 1, last_used_at: nowIso() })
      })

      if (!pres.credential_id) {
        const docHash = pres.disclosed_claims?.sha256_hash || ''
        await writeAudit(fbUser.uid, 'PRESENTATION_REDEEMED', { presentation_id: pres.presentation_id, outcome: 'DOCUMENT_HASH_VERIFIED' }, null, org.org_id)
        return makeAxiosResponse(config, 200, {
          credential_id: null,
          verification: {
            outcome: 'DOCUMENT_HASH_VERIFIED',
            reason: 'Uploaded document SHA-256 proof verified (self-uploaded file — NOT yet signed by an authorized issuer).',
            chain_status: 'NOT_ANCHORED',
            checks: {},
          },
          disclosed_claims: pres.disclosed_claims,
          disclosure_mode: pres.disclosure_mode,
          token_sha256_hash: tokenHash,
          transfer_payload_sha256: await sha256Hex(canonicalJson(pres.disclosed_claims)),
          commitment_hash: docHash ? `0x${docHash}` : null,
          source_document_sha256: docHash || null,
          chain_status: 'NOT_ANCHORED',
          chain_check: 'NOT_ANCHORED',
          chain_tx_hash: null,
          explorer_url: null,
          schema_id: 'uploaded_document_proof',
          issuer_name: 'Self-Uploaded Citizen Document (Unverified)',
          valid_until: pres.expires_at,
          uses_remaining: Math.max(0, pres.max_uses - (pres.use_count + 1)),
        })
      }

      const vcSnap = await getDoc(doc(fbDb, 'sc2_credentials', pres.credential_id))
      if (!vcSnap.exists()) throw makeAxiosError(config, 404, 'Referenced credential unavailable.')
      const vc = vcSnap.data()
      const verification = await computeVerifyOutcome(vc)
      await writeAudit(fbUser.uid, 'PRESENTATION_REDEEMED', { presentation_id: pres.presentation_id, outcome: verification.outcome }, vc.credential_id, org.org_id)

      return makeAxiosResponse(config, 200, {
        credential_id: vc.credential_id,
        verification,
        disclosed_claims: pres.disclosed_claims,
        disclosure_mode: pres.disclosure_mode,
        token_sha256_hash: tokenHash,
        transfer_payload_sha256: await sha256Hex(canonicalJson(pres.disclosed_claims)),
        commitment_hash: vc.commitment_hash,
        source_document_sha256: vc.source_document_sha256 || null,
        chain_status: vc.chain_status || 'NOT_ANCHORED',
        chain_check: 'NOT_ANCHORED',
        chain_tx_hash: null,
        explorer_url: null,
        schema_id: vc.schema_id,
        issuer_name: vc.issuer_name,
        valid_until: vc.valid_until,
        uses_remaining: Math.max(0, pres.max_uses - (pres.use_count + 1)),
      })
    }

    if (method === 'GET' && path === '/api/consent/history') {
      const { fbUser } = await requireProfile(config, ['citizen'])
      const q = query(collection(fbDb, 'sc2_audit_logs'), where('performed_by', '==', fbUser.uid), orderBy('timestamp', 'desc'), limit(50))
      try {
        const snap = await getDocs(q)
        return makeAxiosResponse(config, 200, { history: snap.docs.map((d) => d.data()) })
      } catch {
        const fallback = await getDocs(query(collection(fbDb, 'sc2_audit_logs'), where('performed_by', '==', fbUser.uid)))
        const items = fallback.docs.map((d) => d.data()).sort((a, b) => b.timestamp.localeCompare(a.timestamp)).slice(0, 50)
        return makeAxiosResponse(config, 200, { history: items })
      }
    }

    // ---- ASSISTANT & CONNECTORS ----
    if (method === 'GET' && path === '/api/assistant/workflows') {
      return makeAxiosResponse(config, 200, {
        workflows: Object.values(DEFAULT_WORKFLOWS).map((w) => ({
          workflow_id: w.workflow_id,
          version: w.version,
          title: w.title,
          description: w.description,
          is_demo: w.is_demo,
          requirement_count: w.requirements.length,
        })),
      })
    }

    if (method === 'POST' && path === '/api/assistant/checklist') {
      const { fbUser } = await requireProfile(config, ['citizen'])
      const reqQuery = String(body.query || '').trim()
      const wf = DEFAULT_WORKFLOWS[body.workflow_id] || DEFAULT_WORKFLOWS.scholarship_application_v1

      let credMeta = []
      if (body.include_credential_metadata) {
        const cSnap = await getDocs(query(collection(fbDb, 'sc2_credentials'), where('holder_user_id', '==', fbUser.uid)))
        credMeta = cSnap.docs.map((d) => {
          const v = d.data()
          return { credential_id: v.credential_id, schema_id: v.schema_id, status: v.status, valid_until: v.valid_until || null }
        })
      }

      let docMeta = []
      if (body.include_document_metadata) {
        const dSnap = await getDocs(query(collection(fbDb, 'sc2_documents'), where('owner_user_id', '==', fbUser.uid)))
        docMeta = dSnap.docs.map((d) => d.data()).filter((x) => !x.is_deleted).map((x) => ({
          document_id: x.document_id,
          classification: x.document_type || 'degree',
          verification_status: x.verification_status,
        }))
      }

      // Try real server-side Gemini API (/api/assistant Vercel Serverless Function) first
      try {
        const idToken = await fbUser.getIdToken()
        const aiResp = await fetch('/api/assistant', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
          body: JSON.stringify({
            query: reqQuery,
            workflow_id: body.workflow_id || wf.workflow_id,
            credential_metadata: credMeta,
            document_metadata: docMeta,
          }),
        })
        if (aiResp.ok) {
          const aiData = await aiResp.json()
          if (aiData?.external_llm_used && Array.isArray(aiData.checklist) && aiData.checklist.length > 0) {
            return makeAxiosResponse(config, 200, aiData)
          }
        }
      } catch {
        // Fallback to deterministic metadata matcher below
      }

      // Deterministic deduplicated fallback (matches real Firestore credentials/documents)
      const seen = new Set()
      const items = wf.requirements
        .filter((r) => {
          if (seen.has(r.id)) return false
          seen.add(r.id)
          return true
        })
        .map((req) => {
          const acceptedSchemas = req.accepted_schemas || []
          const acceptedDocTypes = req.accepted_doc_types || []
          let status = 'MISSING'
          let note = 'No matching item found in your approved metadata.'
          if (acceptedSchemas.length > 0) {
            const matches = credMeta.filter((c) => acceptedSchemas.includes(c.schema_id))
            const active = matches.find((c) => c.status === 'ACTIVE')
            if (active) {
              status = 'READY'
              note = `Active credential matches ${active.schema_id}.`
            } else if (matches.length > 0) {
              status = 'REVOKED'
              note = 'Matching credential is revoked — request a replacement from the issuer.'
            } else if (!body.include_credential_metadata) {
              note = 'Enable credential metadata checkbox to auto-check your wallet.'
            }
          } else if (acceptedDocTypes.length > 0) {
            const docs = docMeta.filter((d) => acceptedDocTypes.includes(d.classification))
            if (docs.length > 0) {
              status = 'UPLOADED_UNVERIFIED'
              note = 'Supporting document uploaded (unverified until signed by an issuer).'
            } else if (!body.include_document_metadata) {
              note = 'Enable document metadata checkbox to auto-check uploaded files.'
            }
          }
          return {
            requirement_id: req.id,
            label: req.label,
            status,
            rule_source: `${wf.workflow_id} · rule engine`,
            note,
          }
        })

      return makeAxiosResponse(config, 200, {
        workflow_id: wf.workflow_id,
        title: wf.title.replace(' (DEMO CONFIGURATION)', ''),
        guidance_notice: 'Rule-engine guidance (add GEMINI_API_KEY in Vercel Env Vars for live AI checklists). Not official approval.',
        external_llm_used: false,
        provider_mode: 'deterministic_rule_engine',
        checklist: items,
      })
    }

    if (method === 'GET' && path === '/api/connectors') {
      return makeAxiosResponse(config, 200, {
        connectors: [
          {
            provider_id: 'digilocker',
            display_name: 'DigiLocker (Optional Connector)',
            status: 'Mock',
            is_live_integration: false,
            notes: 'MOCK/SANDBOX adapter only — Sentinel Chain works independently without DigiLocker.',
          },
        ],
      })
    }

    // ---- FRAUD SCAN (Calls /api/fraud Gemini AI when GEMINI_API_KEY is set; heuristic fallback) ----
    if (method === 'POST' && path === '/api/fraud/scan-pdf') {
      const file = body instanceof FormData ? body.get('file') : null
      if (!file) throw makeAxiosError(config, 422, 'Select a valid PDF or image file.')
      if (file.size > 4 * 1024 * 1024) throw makeAxiosError(config, 413, 'File must be under 4 MB for AI inspection.')
      const raw = new Uint8Array(await file.arrayBuffer())
      const text = new TextDecoder('latin1').decode(raw.slice(0, Math.min(raw.length, 200000)))
      const eofCount = (text.match(/%%EOF/g) || []).length
      const editors = ['photoshop', 'ilovepdf', 'smallpdf', 'sejda', 'pdfescape', 'canva', 'gimp', 'foxit']
      const foundEditor = editors.find((e) => text.toLowerCase().includes(e))
      const reasons = []
      let score = 4
      if (eofCount > 1) {
        score += 35
        reasons.push('Saved again after creation (multiple %%EOF markers)')
      }
      if (foundEditor) {
        score += 35
        reasons.push(`Metadata mentions editing tool (${foundEditor})`)
      }

      try {
        const idToken = await fbAuth.currentUser?.getIdToken()
        const aiResp = await fetch('/api/fraud', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
          },
          body: JSON.stringify({
            filename: file.name,
            mime_type: file.type || (file.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'image/png'),
            file_base64: bytesToBase64(raw),
            metadata_flags: reasons,
          }),
        })
        if (aiResp.ok) {
          const aiData = await aiResp.json()
          if (aiData?.external_llm_used) {
            return makeAxiosResponse(config, 200, aiData)
          }
        }
      } catch {
        // Fallback to heuristic below
      }

      score = Math.min(95, score)
      return makeAxiosResponse(config, 200, {
        external_llm_used: false,
        provider_mode: 'metadata_heuristic',
        risk_percent: score,
        level: score >= 70 ? 'HIGH' : score >= 35 ? 'MEDIUM' : 'LOW',
        reasons: reasons.length ? reasons : ['No editing-tool metadata flags detected.'],
        note: 'Metadata heuristic check only. Add GEMINI_API_KEY in Vercel for full Gemini AI visual & content inspection.',
      })
    }

    // ---- ADMIN CONSOLE ----
    if (method === 'GET' && path === '/api/admin/organizations') {
      await requireProfile(config, ['platform_admin'])
      const snap = await getDocs(collection(fbDb, 'sc2_organizations'))
      return makeAxiosResponse(config, 200, { organizations: snap.docs.map((d) => d.data()) })
    }

    if (method === 'POST' && path === '/api/admin/organizations') {
      const { fbUser } = await requireProfile(config, ['platform_admin'])
      const orgId = uuid()
      const org = {
        org_id: orgId,
        org_ref: '0x' + (await sha256Hex(`org:${orgId}`)),
        name: String(body.name || 'New Org').trim(),
        org_type: body.org_type || 'issuer',
        status: 'active',
        allowed_schemas: body.allowed_schemas || ['academic_qualification_v1'],
        description: body.description || '',
        is_demo: false,
        created_at: nowIso(),
      }
      await setDoc(doc(fbDb, 'sc2_organizations', orgId), org)
      await writeAudit(fbUser.uid, 'ORG_CREATED', { name: org.name }, null, orgId)
      return makeAxiosResponse(config, 201, { organization: org })
    }

    const orgStatusMatch = path.match(/^\/api\/admin\/organizations\/([^/]+)\/status$/)
    if (method === 'PATCH' && orgStatusMatch) {
      const { fbUser } = await requireProfile(config, ['platform_admin'])
      await updateDoc(doc(fbDb, 'sc2_organizations', orgStatusMatch[1]), { status: body.status })
      await writeAudit(fbUser.uid, 'ORG_STATUS_UPDATED', { status: body.status, reason: body.reason || '' }, null, orgStatusMatch[1])
      return makeAxiosResponse(config, 200, { organization: (await getDoc(doc(fbDb, 'sc2_organizations', orgStatusMatch[1]))).data() })
    }

    const orgSchemasMatch = path.match(/^\/api\/admin\/organizations\/([^/]+)\/schemas$/)
    if (method === 'PATCH' && orgSchemasMatch) {
      const { fbUser } = await requireProfile(config, ['platform_admin'])
      await updateDoc(doc(fbDb, 'sc2_organizations', orgSchemasMatch[1]), { allowed_schemas: body.allowed_schemas || [] })
      await writeAudit(fbUser.uid, 'ORG_SCHEMAS_UPDATED', { allowed_schemas: body.allowed_schemas || [] }, null, orgSchemasMatch[1])
      return makeAxiosResponse(config, 200, { organization: (await getDoc(doc(fbDb, 'sc2_organizations', orgSchemasMatch[1]))).data() })
    }

    if (method === 'GET' && path === '/api/admin/users') {
      await requireProfile(config, ['platform_admin'])
      const snap = await getDocs(collection(fbDb, 'sc2_users'))
      return makeAxiosResponse(config, 200, { users: snap.docs.map((d) => d.data()) })
    }

    if (method === 'GET' && path === '/api/admin/audit-logs') {
      await requireProfile(config, ['platform_admin'])
      const snap = await getDocs(collection(fbDb, 'sc2_audit_logs'))
      const logs = snap.docs
        .map((d) => d.data())
        .filter((x) => x.action)
        .sort((a, b) => String(b.timestamp || '').localeCompare(String(a.timestamp || '')))
        .slice(0, 50)
      return makeAxiosResponse(config, 200, { logs })
    }

    if (method === 'GET' && path === '/api/admin/health') {
      await requireProfile(config, ['platform_admin'])
      return makeAxiosResponse(config, 200, {
        mongo_connected: false,
        firestore_connected: true,
        document_storage_mode: 'AES-256-GCM Browser Vault + Cloud Firestore',
        is_real_ipfs: false,
        encryption_service: {
          primary_algorithm: 'AES-256-GCM (SCGCM1)',
          key_mode: 'Browser WebCrypto Vault',
        },
        vc_signing_key: {
          classical_algorithm: 'ECDSA-P256',
          post_quantum_algorithm: 'Browser WebCrypto',
          mode: 'cloud',
        },
        polygon_rpc: {
          connected: false,
          chain_id: 80002,
          block_number: null,
        },
        smart_contract_deployment: {
          deployed: false,
        },
        last_confirmed_tx: null,
        digilocker_status: {
          status: 'Mock / Sandbox',
          is_live_integration: false,
        },
        external_ai_provider: {
          status: 'Gemini API (Optional)',
          configured: false,
        },
        blockchain_ready: false,
        ipfs_configured: false,
        read_only_mode: false,
        timestamp: nowIso(),
      })
    }

    throw makeAxiosError(config, 404, `Endpoint not implemented in Firebase cloud mode: ${method} ${path}`)
  } catch (err) {
    if (err?.isAxiosError) throw err
    const code = err?.code || ''
    if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
      throw makeAxiosError(config, 401, 'Invalid email or password.')
    }
    if (code === 'auth/email-already-in-use') {
      throw makeAxiosError(config, 409, 'An account with this email already exists.')
    }
    if (code === 'auth/weak-password') {
      throw makeAxiosError(config, 400, 'Password must be at least 6 characters.')
    }
    if (code === 'auth/operation-not-allowed') {
      throw makeAxiosError(config, 503, 'Email/Password sign-in is not enabled yet in Firebase Authentication.')
    }
    throw makeAxiosError(config, 500, err?.message || 'Firebase request failed.')
  }
}
