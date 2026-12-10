// Organising team shown on the Innovation Fair "About" page (stored in the fair's Postgres DB).
// Only signed-in, active GESA admins can change it. Needs FAIR_DATABASE_URL.
import pg from 'pg'
import { initFirebase, getAdminCaller } from './_admin.js'

const pool = globalThis._fairPool || new pg.Pool({ connectionString: process.env.FAIR_DATABASE_URL, ssl: { rejectUnauthorized: false }, max: 1 })
globalThis._fairPool = pool

let ready
const ensure = () => ready || (ready = pool.query(
  `CREATE TABLE IF NOT EXISTS fair_executives (
     id SERIAL PRIMARY KEY, name TEXT NOT NULL, role TEXT NOT NULL,
     detail TEXT, phone TEXT, email TEXT, sort_order INT NOT NULL DEFAULT 0)`
).catch(e => { ready = null; throw e }))

const txt = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '')

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })
  try { initFirebase() } catch (e) { return res.status(500).json({ error: e.message }) }
  if (!process.env.FAIR_DATABASE_URL) return res.status(500).json({ error: 'FAIR_DATABASE_URL is not set' })
  if (!(await getAdminCaller(req))) return res.status(401).json({ error: 'Not authorised. Sign in again.' })

  const b = req.body || {}
  try {
    await ensure()
    if (b.action === 'list') {
      const r = await pool.query('SELECT * FROM fair_executives ORDER BY sort_order, id')
      return res.status(200).json({ rows: r.rows })
    }
    if (b.action === 'save') {
      const name = txt(b.name, 120), role = txt(b.role, 80), detail = txt(b.detail, 120)
      const phone = txt(b.phone, 30), email = txt(b.email, 120), order = Number.isInteger(+b.sort_order) ? +b.sort_order : 0
      if (!name || !role) return res.status(400).json({ error: 'Name and role are required' })
      if (phone && !/^[0-9+()\s-]+$/.test(phone)) return res.status(400).json({ error: 'Phone can only contain digits, spaces, + ( ) -' })
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: 'Enter a valid email' })
      if (b.id) {
        const r = await pool.query('UPDATE fair_executives SET name=$1, role=$2, detail=$3, phone=$4, email=$5, sort_order=$6 WHERE id=$7',
          [name, role, detail, phone, email, order, +b.id])
        if (!r.rowCount) return res.status(404).json({ error: 'Not found' })
      } else {
        await pool.query('INSERT INTO fair_executives (name, role, detail, phone, email, sort_order) VALUES ($1,$2,$3,$4,$5,$6)',
          [name, role, detail, phone, email, order])
      }
      return res.status(200).json({ ok: true })
    }
    if (b.action === 'delete') {
      await pool.query('DELETE FROM fair_executives WHERE id=$1', [+b.id])
      return res.status(200).json({ ok: true })
    }
    return res.status(400).json({ error: 'Unknown action' })
  } catch (e) {
    console.error('fair-executives error:', e.message)
    return res.status(500).json({ error: 'Database error' })
  }
}
