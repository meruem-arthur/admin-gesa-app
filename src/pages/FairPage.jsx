import React, { useEffect, useMemo, useState } from 'react'
import { listFairRegistrations, deleteFairRegistration } from '../hooks/useFirestore'
import { useToast } from '../hooks/useToast'

const fmt = (d, long) => !d ? '—' : new Date(d).toLocaleString('en-GB',
  long ? { day: '2-digit', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' }
       : { day: '2-digit', month: 'short', year: 'numeric' })

// Spreadsheet programs run cells that start with = + - @ as formulas. Registrations come
// from a public form, so neutralise those before exporting.
const csvCell = v => {
  let s = String(v ?? '').replace(/\r?\n/g, ' ')
  if (/^[=+\-@\t]/.test(s)) s = "'" + s
  return `"${s.replace(/"/g, '""')}"`
}

export default function FairPage() {
  const [rows, setRows]       = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError]     = useState('')
  const [filter, setFilter]   = useState('all')
  const [q, setQ]             = useState('')
  const [open, setOpen]       = useState(null)   // registration shown in the detail panel
  const [busy, setBusy]       = useState(false)
  const { show, Toast }       = useToast()

  async function load(quiet) {
    if (!quiet) setLoading(true)
    try { setRows(await listFairRegistrations()); setError('') }
    catch (e) { if (!quiet) setError(e.message) }
    setLoading(false)
  }
  useEffect(() => {
    load()
    const t = setInterval(() => { if (!document.hidden) load(true) }, 30000)
    return () => clearInterval(t)
  }, [])

  const stats = useMemo(() => {
    const ind = rows.filter(r => r.type === 'individual')
    const grp = rows.filter(r => r.type === 'group')
    return {
      total: rows.length, ind: ind.length, grp: grp.length,
      students: ind.length + grp.reduce((s, r) => s + (parseInt(r.member_count) || 1), 0),
    }
  }, [rows])

  const shown = useMemo(() => {
    const t = q.trim().toLowerCase()
    return rows.filter(r =>
      (filter === 'all' || r.type === filter) &&
      (!t || [r.full_name, r.index_number, r.all_indexes, r.project_title, r.email].some(v => (v || '').toLowerCase().includes(t))))
  }, [rows, filter, q])

  async function remove(r) {
    if (!confirm(`Delete this registration (${r.form_id})? This cannot be undone.`)) return
    setBusy(true)
    try { await deleteFairRegistration(r.form_id); setOpen(null); show('Registration deleted.'); load(true) }
    catch (e) { show(e.message, 'error') }
    finally { setBusy(false) }
  }

  function exportCSV() {
    const head = ['#', 'Type', 'Full Name', 'Index Number', 'All Indexes', 'Email', 'Phone', 'Project Title', 'Project Description', 'Members', 'Form ID', 'Submitted At']
    const lines = [head, ...rows.map((r, i) => [i + 1, r.type, r.full_name, r.index_number, r.all_indexes, r.email, r.phone,
      r.project_title, r.project_desc, r.member_count, r.form_id, r.submitted_at])]
    const blob = new Blob(['\ufeff' + lines.map(l => l.map(csvCell).join(',')).join('\n')], { type: 'text/csv' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `GIF2026_Registrations_${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  let members = []
  if (open?.type === 'group' && open.members_json) { try { members = JSON.parse(open.members_json) } catch {} }

  return (
    <div>
      {Toast}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 6 }}>
        <h1 style={s.title}>🏆 Geomatic Innovation Fair 2026</h1>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn btn-ghost btn-sm" onClick={() => load()}>↻ Refresh</button>
          <button className="btn btn-gold btn-sm" onClick={exportCSV} disabled={!rows.length}>⬇ Export CSV</button>
        </div>
      </div>
      <p style={s.hint}>Registrations from the fair's registration site. Refreshes every 30 seconds.</p>

      <div style={s.stats}>
        {[['Registered', stats.total], ['Individual', stats.ind], ['Group entries', stats.grp], ['Total students', stats.students]].map(([l, n]) => (
          <div className="card" key={l} style={{ textAlign: 'center' }}>
            <div style={{ fontSize: 28, fontWeight: 800, color: '#f0ecff' }}>{loading ? '—' : n}</div>
            <div style={s.small}>{l}</div>
          </div>
        ))}
      </div>

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', margin: '18px 0 12px' }}>
        <input style={{ flex: '1 1 240px' }} placeholder="Search name, index number, project, email…" value={q} onChange={e => setQ(e.target.value)} />
        {[['all', 'All'], ['individual', 'Individual'], ['group', 'Group']].map(([k, l]) => (
          <button key={k} className={`btn btn-sm ${filter === k ? 'btn-gold' : 'btn-ghost'}`} onClick={() => setFilter(k)}>{l}</button>
        ))}
      </div>

      <div className="card" style={{ overflowX: 'auto' }}>
        {loading ? <div style={{ padding: 24, textAlign: 'center' }}><span className="spinner" /></div>
          : error ? <div style={{ padding: 16, color: '#f87171' }}>⚠ {error}</div>
          : !shown.length ? <div style={{ padding: 16, color: '#9b8ec0' }}>No registrations found.</div> : (
          <table>
            <thead><tr><th>#</th><th>Type</th><th>Name(s)</th><th>Index no.</th><th>Project</th><th>Phone</th><th>Date</th></tr></thead>
            <tbody>
              {shown.map((r, i) => (
                <tr key={r.form_id} onClick={() => setOpen(r)} style={{ cursor: 'pointer' }}>
                  <td style={s.small}>{shown.length - i}</td>
                  <td><span className={`badge ${r.type === 'individual' ? 'badge-green' : 'badge-purple'}`}>{r.type === 'individual' ? 'Individual' : 'Group'}</span></td>
                  <td>{r.full_name || '—'}</td>
                  <td style={s.small}>{r.type === 'group' ? (r.all_indexes || r.index_number) : r.index_number}</td>
                  <td style={{ color: '#9b8ec0' }}>{r.project_title || '—'}</td>
                  <td style={s.small}>{r.phone || '—'}</td>
                  <td style={s.small}>{fmt(r.submitted_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {open && (
        <div style={s.overlay} onClick={e => { if (e.target === e.currentTarget) setOpen(null) }}>
          <div className="card" style={s.panel}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 14 }}>
              <strong style={{ color: '#f0ecff' }}>{open.type === 'group' ? 'Group registration' : 'Individual registration'}</strong>
              <button className="btn btn-ghost btn-sm" onClick={() => setOpen(null)}>✕</button>
            </div>
            {[['Name(s)', open.full_name], open.type === 'individual' && ['Index no.', open.index_number], ['Email', open.email], ['Phone', open.phone],
              open.type === 'group' && ['Members', open.member_count], ['Project', open.project_title], ['Description', open.project_desc],
              ['Submitted', fmt(open.submitted_at, true)], ['Form ID', open.form_id]].filter(Boolean).map(([k, v]) => (
              <div key={k} style={s.row}><div style={s.key}>{k}</div><div style={{ flex: 1, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{v || '—'}</div></div>
            ))}
            {members.map((m, i) => (
              <div key={i} style={{ ...s.row, flexDirection: 'column', gap: 2 }}>
                <strong style={{ fontSize: 12, color: '#9b8ec0' }}>MEMBER {i + 1}</strong>
                <div>{m.name || '—'} · {m.index || '—'}</div>
                <div style={s.small}>{m.email || '—'} · {m.phone || '—'}</div>
              </div>
            ))}
            <button className="btn btn-red" style={{ width: '100%', marginTop: 16 }} disabled={busy} onClick={() => remove(open)}>🗑 Delete registration</button>
          </div>
        </div>
      )}
    </div>
  )
}

const s = {
  title:   { fontSize: 22, fontWeight: 800, color: '#f0ecff' },
  hint:    { fontSize: 13, color: '#9b8ec0', marginBottom: 18 },
  small:   { fontSize: 12, color: '#9b8ec0' },
  stats:   { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 12 },
  overlay: { position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', zIndex: 400, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 },
  panel:   { width: '100%', maxWidth: 520, maxHeight: '90vh', overflowY: 'auto' },
  row:     { display: 'flex', gap: 12, padding: '8px 0', borderBottom: '1px solid rgba(255,255,255,0.06)', fontSize: 14 },
  key:     { width: 100, flexShrink: 0, color: '#9b8ec0', fontSize: 12 },
}
