// Admin-account management. Runs on the server with the Firebase Admin SDK, because
// creating / disabling / deleting login accounts can't be done safely from the browser.
//
// Who may call what:
//   super admin only:  list, create, setDisabled, delete
//   any active admin:  updateProfile (their OWN name / email)
//
// Needs one environment variable in Vercel: FIREBASE_SERVICE_ACCOUNT (the service-account
// JSON from Firebase console -> Project settings -> Service accounts). See ADMINS_SETUP.md.

import { initializeApp, getApps, cert } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { getFirestore, FieldValue } from 'firebase-admin/firestore'

function init() {
  if (getApps().length) return
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT
  if (!raw) throw new Error('FIREBASE_SERVICE_ACCOUNT is not set')
  const sa = JSON.parse(raw)
  initializeApp({ credential: cert({ ...sa, private_key: sa.private_key.replace(/\\n/g, '\n') }) })
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const fail = (res, code, error) => res.status(code).json({ error })

// Returns { uid, role, ...doc } for a signed-in, non-disabled admin, else null.
async function getCaller(req) {
  const m = /^Bearer (.+)$/.exec(req.headers.authorization || '')
  if (!m) return null
  try {
    const decoded = await getAuth().verifyIdToken(m[1], true) // true = also reject revoked sessions
    const snap = await getFirestore().doc(`admins/${decoded.uid}`).get()
    if (!snap.exists || snap.data().disabled === true) return null
    return { uid: decoded.uid, ...snap.data(), role: snap.data().role === 'super' ? 'super' : 'admin' }
  } catch { return null }
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return fail(res, 405, 'Method not allowed')
  try { init() } catch (e) { return fail(res, 500, e.message) }

  const caller = await getCaller(req)
  if (!caller) return fail(res, 401, 'Not authorised. Sign in again.')

  const auth = getAuth()
  const db = getFirestore()
  const { action } = req.body || {}
  const b = req.body || {}

  try {
    // ── Any admin: change own name / email ──────────────────────────────
    if (action === 'updateProfile') {
      const name = String(b.name || '').trim().slice(0, 80)
      const email = String(b.email || '').trim().toLowerCase()
      if (!name) return fail(res, 400, 'Name is required')
      if (!EMAIL_RE.test(email)) return fail(res, 400, 'Enter a valid email')
      try {
        await auth.updateUser(caller.uid, { email, displayName: name })
      } catch (e) {
        if (e.code === 'auth/email-already-exists') return fail(res, 409, 'That email is already used by another account')
        throw e
      }
      await db.doc(`admins/${caller.uid}`).set({ name, email }, { merge: true })
      return res.status(200).json({ ok: true })
    }

    // Everything below is super-admin only.
    if (caller.role !== 'super') return fail(res, 403, 'Only the super admin can do this')

    if (action === 'list') {
      const snap = await db.collection('admins').get()
      const docs = snap.docs.map(d => ({ uid: d.id, ...d.data() }))
      const found = {}
      for (let i = 0; i < docs.length; i += 100) {
        const r = await auth.getUsers(docs.slice(i, i + 100).map(d => ({ uid: d.uid })))
        r.users.forEach(u => { found[u.uid] = u })
      }
      const admins = docs.map(d => {
        const u = found[d.uid]
        return {
          uid: d.uid,
          name: d.name || u?.displayName || '',
          email: d.email || u?.email || '',
          role: d.role === 'super' ? 'super' : 'admin',
          disabled: d.disabled === true,
          lastSignIn: u?.metadata?.lastSignInTime || null,
          missingAccount: !u,
        }
      }).sort((a, b) => (a.role === 'super' ? -1 : 0) - (b.role === 'super' ? -1 : 0) || a.name.localeCompare(b.name))
      return res.status(200).json({ admins })
    }

    if (action === 'create') {
      const name = String(b.name || '').trim().slice(0, 80)
      const email = String(b.email || '').trim().toLowerCase()
      const password = String(b.password || '')
      if (!name) return fail(res, 400, 'Name is required')
      if (!EMAIL_RE.test(email)) return fail(res, 400, 'Enter a valid email')
      if (password.length < 8) return fail(res, 400, 'Temporary password must be at least 8 characters')
      let user
      try {
        user = await auth.createUser({ email, password, displayName: name })
      } catch (e) {
        if (e.code === 'auth/email-already-exists') return fail(res, 409, 'An account with that email already exists')
        throw e
      }
      try {
        await db.doc(`admins/${user.uid}`).set({
          email, name, role: 'admin', disabled: false,
          createdAt: FieldValue.serverTimestamp(), createdBy: caller.uid,
        })
      } catch (e) {
        await auth.deleteUser(user.uid).catch(() => {}) // don't leave a login with no admin record
        throw e
      }
      return res.status(200).json({ ok: true, uid: user.uid })
    }

    if (['setDisabled', 'delete'].includes(action)) {
      const uid = String(b.uid || '')
      if (!/^[A-Za-z0-9]{6,128}$/.test(uid)) return fail(res, 400, 'Bad admin id')
      if (uid === caller.uid) return fail(res, 400, "You can't do this to your own account")
      const ref = db.doc(`admins/${uid}`)
      const snap = await ref.get()
      if (!snap.exists) return fail(res, 404, 'Admin not found')
      if (snap.data().role === 'super') return fail(res, 403, "You can't change a super admin")

      if (action === 'setDisabled') {
        const disabled = b.disabled === true
        // Firestore record first: security rules look at it, so access stops straight away.
        await ref.update({ disabled })
        await auth.updateUser(uid, { disabled }).catch(e => { if (e.code !== 'auth/user-not-found') throw e })
        if (disabled) await auth.revokeRefreshTokens(uid).catch(() => {})
        return res.status(200).json({ ok: true })
      }

      // delete: only after disabling
      if (snap.data().disabled !== true) return fail(res, 400, 'Disable this admin first, then delete')
      await auth.deleteUser(uid).catch(e => { if (e.code !== 'auth/user-not-found') throw e })
      await ref.delete()
      return res.status(200).json({ ok: true })
    }

    return fail(res, 400, 'Unknown action')
  } catch (e) {
    console.error(e)
    return fail(res, 500, e.message || 'Server error')
  }
}
