import React, { useEffect, useState } from 'react'
import { EmailAuthProvider, reauthenticateWithCredential, updatePassword } from 'firebase/auth'
import { auth } from '../firebase'
import { updateMyProfile } from '../hooks/useFirestore'
import { useToast } from '../hooks/useToast'

export default function ProfilePage({ info }) {
  const user = auth.currentUser
  const [name, setName]   = useState('')
  const [email, setEmail] = useState('')
  const [savingP, setSavingP] = useState(false)
  const [pw, setPw] = useState({ current: '', next: '', again: '' })
  const [savingW, setSavingW] = useState(false)
  const { show, Toast } = useToast()

  useEffect(() => {
    setName(info?.name || user?.displayName || '')
    setEmail(info?.email || user?.email || '')
  }, [info?.name, info?.email]) // eslint-disable-line

  async function saveProfile(e) {
    e.preventDefault()
    setSavingP(true)
    try { await updateMyProfile(name, email); show('Profile updated.') }
    catch (err) { show(err.message, 'error') }
    finally { setSavingP(false) }
  }

  async function savePassword(e) {
    e.preventDefault()
    if (pw.next.length < 8) return show('New password must be at least 8 characters', 'error')
    if (pw.next !== pw.again) return show("The new passwords don't match", 'error')
    setSavingW(true)
    try {
      // Firebase asks for a fresh sign-in before a password change.
      await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, pw.current))
      await updatePassword(user, pw.next)
      setPw({ current: '', next: '', again: '' })
      show('Password changed.')
    } catch (err) {
      show(['auth/wrong-password', 'auth/invalid-credential'].includes(err.code) ? 'Current password is incorrect' : err.message, 'error')
    } finally { setSavingW(false) }
  }

  return (
    <div style={{ maxWidth: 560 }}>
      {Toast}
      <h1 style={s.title}>My Profile</h1>
      <p style={s.hint}>{info?.role === 'super' ? 'Super admin' : 'Admin'}</p>

      <div className="card" style={{ marginBottom: 24 }}>
        <h2 style={s.formTitle}>Name &amp; email</h2>
        <form onSubmit={saveProfile}>
          <div className="form-group"><label>Name</label><input value={name} onChange={e => setName(e.target.value)} /></div>
          <div className="form-group"><label>Email (used to log in)</label><input type="email" value={email} onChange={e => setEmail(e.target.value)} /></div>
          <button className="btn btn-gold" disabled={savingP}>{savingP ? <span className="spinner" /> : 'Save'}</button>
        </form>
      </div>

      <div className="card">
        <h2 style={s.formTitle}>Change password</h2>
        <form onSubmit={savePassword}>
          <div className="form-group"><label>Current password</label><input type="password" autoComplete="current-password" value={pw.current} onChange={e => setPw(p => ({ ...p, current: e.target.value }))} /></div>
          <div className="form-group"><label>New password (min 8 characters)</label><input type="password" autoComplete="new-password" value={pw.next} onChange={e => setPw(p => ({ ...p, next: e.target.value }))} /></div>
          <div className="form-group"><label>Repeat new password</label><input type="password" autoComplete="new-password" value={pw.again} onChange={e => setPw(p => ({ ...p, again: e.target.value }))} /></div>
          <button className="btn btn-gold" disabled={savingW}>{savingW ? <span className="spinner" /> : 'Change password'}</button>
        </form>
      </div>
    </div>
  )
}

const s = {
  title:     { fontSize: 22, fontWeight: 800, color: '#f0ecff', marginBottom: 6 },
  hint:      { fontSize: 13, color: '#9b8ec0', marginBottom: 20 },
  formTitle: { fontSize: 15, fontWeight: 700, color: '#f0ecff', marginBottom: 14 },
}
