const FIREBASE_WEB_API_KEY =
  process.env.FIREBASE_WEB_API_KEY ||
  process.env.VITE_FIREBASE_API_KEY ||
  'AIzaSyCH-U6pY5vmB7zf4L8CQ0G6TBAy_jIG9FM'

export async function verifyFirebaseBearer(req) {
  const header = String(req.headers?.authorization || req.headers?.Authorization || '').trim()
  if (!header.toLowerCase().startsWith('bearer ')) {
    return { ok: false, status: 401, error: 'Authentication required (missing Bearer token).' }
  }
  const idToken = header.slice(7).trim()
  if (idToken.length < 20) {
    return { ok: false, status: 401, error: 'Invalid authentication token.' }
  }

  try {
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(FIREBASE_WEB_API_KEY)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    )
    if (!resp.ok) {
      return { ok: false, status: 401, error: 'Invalid or expired Firebase session token.' }
    }
    const data = await resp.json()
    const user = data?.users?.[0]
    if (!user?.localId) {
      return { ok: false, status: 401, error: 'Session user not found.' }
    }
    return { ok: true, uid: user.localId, email: user.email || null }
  } catch {
    return { ok: false, status: 503, error: 'Unable to verify authentication token.' }
  }
}
