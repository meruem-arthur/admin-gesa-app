import React, { useEffect, useState } from 'react'
import { listFairTeam, saveFairTeamMember, deleteFairTeamMember } from '../hooks/useFirestore'
import { useToast } from '../hooks/useToast'

const EMPTY = { id: null, name: '', role: '', detail: '', phone: '', email: '', sort_order: 0 }

export default function FairTeamPage() {
  const [rows, setRows] = useState([]), [loading, setLoading] = useState(true)
  const [form, setForm] = useState(EMPTY), [saving, setSaving] = useState(false)
  const { show, Toast } = useToast()
  const set = k => e => setForm(f => ({ ...f, [k]: e.target.value }))

  async function load() {
    try { setRows(await listFairTeam()) } catch (e) { show(e.message, 'error') }
    setLoading(false)
  }
  useEffect(() => { load() }, [])

  async function save(e) {
    e.preventDefault()
    if (!form.name.trim() || !form.role.trim()) return show('Name and role are required', 'error')
    setSaving(true)
    try { await saveFairTeamMember(form); show(form.id ? 'Updated.' : 'Added.'); setForm(EMPTY); await load() }
    catch (err) { show(err.message, 'error') }
    finally { setSaving(false) }
  }
  async function remove(r) {
    if (!confirm(`Remove ${r.name} from the fair's About page?`)) return
    try { await deleteFairTeamMember(r.id); show('Removed.'); if (form.id === r.id) setForm(EMPTY); await load() }
    catch (err) { show(err.message, 'error') }
  }

  return (
    <div>
      {Toast}
      <h1 style={s.title}>Fair Team</h1>
      <p style={s.hint}>The contact people shown on the Innovation Fair "About" page (for example President, Vice President, Organiser). Lowest order number shows first.</p>

      <div className="card" style={{ marginBottom: 24 }}>
        <h2 style={s.formTitle}>{form.id ? '✏️ Edit person' : '➕ Add person'}</h2>
        <form onSubmit={save}>
          <div className="form-row">
            <div className="form-group"><label>Name *</label><input value={form.name} onChange={set('name')} /></div>
            <div className="form-group"><label>Role *</label><input value={form.role} onChange={set('role')} placeholder="e.g. President" /></div>
          </div>
          <div className="form-row">
            <div className="form-group"><label>Extra line (optional)</label><input value={form.detail} onChange={set('detail')} placeholder="e.g. GESA-SRID | Level 400" /></div>
            <div className="form-group"><label>Order</label><input type="number" value={form.sort_order} onChange={set('sort_order')} /></div>
          </div>
          <div className="form-row">
            <div className="form-group"><label>Phone</label><input value={form.phone} onChange={set('phone')} placeholder="+233 55 000 0000" /></div>
            <div className="form-group"><label>Email</label><input type="email" value={form.email} onChange={set('email')} /></div>
          </div>
          <button className="btn btn-gold" disabled={saving}>{saving ? <span className="spinner" /> : form.id ? 'Save changes' : 'Add'}</button>{' '}
          {form.id && <button type="button" className="btn btn-ghost" onClick={() => setForm(EMPTY)}>Cancel</button>}
        </form>
      </div>

      <div className="card" style={{ overflowX: 'auto' }}>
        {loading ? <div style={{ padding: 24, textAlign: 'center' }}><span className="spinner" /></div>
          : !rows.length ? <div style={{ padding: 16, color: '#9b8ec0' }}>Nobody added yet. The About page will say "Contact details coming soon."</div> : (
          <table>
            <thead><tr><th>#</th><th>Person</th><th>Contact</th><th /></tr></thead>
            <tbody>{rows.map(r => (
              <tr key={r.id}>
                <td style={s.small}>{r.sort_order}</td>
                <td><div style={{ fontWeight: 600 }}>{r.name}</div><div style={s.small}>{r.role}{r.detail ? ` · ${r.detail}` : ''}</div></td>
                <td style={s.small}>{r.phone}{r.phone && r.email ? <br /> : null}{r.email}</td>
                <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                  <button className="btn btn-ghost btn-sm" onClick={() => { setForm({ ...EMPTY, ...r, detail: r.detail || '', phone: r.phone || '', email: r.email || '' }); window.scrollTo({ top: 0, behavior: 'smooth' }) }}>Edit</button>{' '}
                  <button className="btn btn-red btn-sm" onClick={() => remove(r)}>Delete</button>
                </td>
              </tr>))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}

const s = {
  title: { fontSize: 22, fontWeight: 800, color: '#f0ecff', marginBottom: 6 },
  hint: { fontSize: 13, color: '#9b8ec0', marginBottom: 20, maxWidth: 640, lineHeight: 1.5 },
  formTitle: { fontSize: 15, fontWeight: 700, color: '#f0ecff', marginBottom: 14 },
  small: { fontSize: 12, color: '#9b8ec0' },
}
