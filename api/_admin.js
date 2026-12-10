// Shared by server functions: sets up the Firebase Admin SDK and checks who is calling.
// (Files starting with "_" in /api are helpers, not public endpoints.)
import { initializeApp, getApps, cert } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { getFirestore } from 'firebase-admin/firestore'

export function initFirebase() {
  if (getApps().length) return
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT
  if (!raw) throw new Error('FIREBASE_SERVICE_ACCOUNT is not set')
  const sa = JSON.parse(raw)
  initializeApp({ credential: cert({ ...sa, private_key: sa.private_key.replace(/\\n/g, '\n') }) })
}

// Returns { uid, role, ... } for a signed-in, non-disabled admin; otherwise null.
export async function getAdminCaller(req) {
  const m = /^Bearer (.+)$/.exec(req.headers.authorization || '')
  if (!m) return null
  try {
    const decoded = await getAuth().verifyIdToken(m[1], true)
    const snap = await getFirestore().doc(`admins/${decoded.uid}`).get()
    if (!snap.exists || snap.data().disabled === true) return null
    return { uid: decoded.uid, ...snap.data(), role: snap.data().role === 'super' ? 'super' : 'admin' }
  } catch { return null }
}
