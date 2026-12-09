import React, { useEffect, useState } from 'react'
import { listAdmins, createAdmin, setAdminDisabled, deleteAdmin } from '../hooks/useFirestore'
import { useToast } from '../hooks/useToast'

const EMPTY = { name: '', email: '', password: '' }

export default function AdminsPage() {
  const [list, setList]       = useState([])
  const [loading, setLoading] = useState(true)
  const [form, setForm]       = useState(EMPTY)
  const [showPwd, setShowPwd] = useState(false)
  const [saving, setSaving]   = useState(false)
  const [busy, setBusy]       = useState('')   // uid currently being changed
  const { show, Toast }       = useToast()

  async function load() {
    setLoading(true)
    try { setList(await listAdmins()) } catch (e) { show(e.message, 'error') }
    setLoading(false)
  }
  useEffect(() => { load() }, [])

  async function handleCreate(e) {
    e.preventDefault()
    if (!form.name.trim() || !form.email.trim()) return show('Enter a name and an email', 'error')
    if (form.password.length < 8) return show('Temporary password must be at least 8 characters', 'error')
    setSaving(true)
    try {
      await createAdmin(form.name, form.email, form.password)
      show(`${form.name.trim()} added. Send them the email and temporary password.`)
      setForm(EMPTY)
      await load()
    } catch (err) { show(err.message, 'error') }
    finally { setSaving(false) }
  }

  async function toggle(a) {
    const next = !a.disabled
    if (next && !confirm(`Disable ${a.name || a.email}? They will be signed out and can't log in until you enable them again.`)) return
    setBusy(a.uid)
    try { await setAdminDisabled(a.uid, next); await load(); show(next ? 'Admin disabled.' : 'Admin enabled.') }
    catch (err) { show(err.message, 'error') }
    finally { setBusy('') }
  }

  async function remove(a) {
    if (!confirm(`Permanently delete ${a.name || a.email}? This removes their login and cannot be undone. (Things they posted stay.)`)) return
    setBusy(a.uid)
    try { await deleteAdmin(a.uid); await load(); show('Admin deleted.') }
    catch (err) { show(err.message, 'error') }
    finally { setBusy('') }
  }

  const when = iso => iso ? new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'Never'

  return (
    <div>
      {Toast}
      <h1 style={s.title}>Admins</h1>
      <p style={s.hint}>
        Other admins can manage everything except this page. Only you can add, disable or delete admins.
        An admin must be <strong>disabled</strong> before they can be deleted.
      </p>

      <div className="card" style={{ marginBottom: 28 }}>
        <h2 style={s.formTitle}>➕ Add Admin</h2>
        <form onSubmit={handleCreate} autoComplete="off">
          <div className="form-row">
            <div className="form-group">
              <label>Full name *</label>
              <input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} placeholder="e.g. Kwame Mensah" />
            </div>
            <div className="form-group">
              <label>Email *</label>
              <input type="email" value={form.email} onChange={e => setForm(f => ({ ...f, email: e.target.value }))} placeholder="name@example.com" autoComplete="off" />
            </div>
          </div>
          <div className="form-group">
            <label>Temporary password * (min 8 characters)</label>
            <div style={{ display: 'flex', gap: 8 }}>
              <input type={showPwd ? 'text' : 'password'} value={form.password} onChange={e => setForm(f => ({ ...f, password: e.target.value }))} autoComplete="new-password" />
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowPwd(v => !v)}>{showPwd ? 'Hide' : 'Show'}</button>
            </div>
            <p style={s.small}>Tell them to change it under <strong>My Profile</strong> after their first login.</p>
          </div>
          <button type="submit" className="btn btn-gold" disabled={saving}>
            {saving ? <span className="spinner" /> : '➕ Add Admin'}
          </button>
        </form>
      </div>

      <div className="card" style={{ overflowX: 'auto' }}>
        {loading ? <div style={{ padding: 24, textAlign: 'center' }}><span className="spinner" /></div> : (
          <table>
            <thead><tr><th>Admin</th><th>Status</th><th>Last login</th><th /></tr></thead>
            <tbody>
              {list.map(a => (
                <tr key={a.uid}>
                  <td>
                    <div style={{ fontWeight: 600 }}>{a.name || '(no name)'}</div>
                    <div style={s.small}>{a.email}</div>
                  </td>
                  <td>
                    {a.role === 'super' ? <span className="badge badge-gold">Super admin</span>
                      : a.disabled ? <span className="badge badge-red">Disabled</span>
                      : <span className="badge badge-green">Active</span>}
                  </td>
                  <td style={s.small}>{when(a.lastSignIn)}</td>
                  <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                    {a.role !== 'super' && (
                      <>
                        <button className="btn btn-ghost btn-sm" disabled={busy === a.uid} onClick={() => toggle(a)}>
                          {a.disabled ? 'Enable' : 'Disable'}
                        </button>{' '}
                        {a.disabled && (
                          <button className="btn btn-red btn-sm" disabled={busy === a.uid} onClick={() => remove(a)}>Delete</button>
                        )}
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}

const s = {
  title:     { fontSize: 22, fontWeight: 800, color: '#f0ecff', marginBottom: 6 },
  hint:      { fontSize: 13, color: '#9b8ec0', marginBottom: 20, maxWidth: 640, lineHeight: 1.5 },
  formTitle: { fontSize: 15, fontWeight: 700, color: '#f0ecff', marginBottom: 14 },
  small:     { fontSize: 12, color: '#9b8ec0', marginTop: 2 },
}
