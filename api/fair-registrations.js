// Geomatic Innovation Fair registrations (stored in the fair's Postgres database).
// Only signed-in, active GESA admins can list or delete them.
//
// Needs the Vercel environment variable FAIR_DATABASE_URL (the same connection string the
// fair's registration site uses as DATABASE_URL), plus FIREBASE_SERVICE_ACCOUNT.

import pg from 'pg'
import { initFirebase, getAdminCaller } from './_admin.js'

const pool = globalThis._fairPool || new pg.Pool({
  connectionString: process.env.FAIR_DATABASE_URL,
  ssl: { rejectUnauthorized: false },
  max: 1,
})
globalThis._fairPool = pool

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })
  try { initFirebase() } catch (e) { return res.status(500).json({ error: e.message }) }
  if (!process.env.FAIR_DATABASE_URL) return res.status(500).json({ error: 'FAIR_DATABASE_URL is not set' })

  const caller = await getAdminCaller(req)
  if (!caller) return res.status(401).json({ error: 'Not authorised. Sign in again.' })

  const { action, form_id } = req.body || {}
  try {
    if (action === 'list') {
      const r = await pool.query('SELECT * FROM registrations ORDER BY submitted_at DESC')
      return res.status(200).json({ rows: r.rows })
    }
    if (action === 'delete') {
      if (typeof form_id !== 'string' || !form_id || form_id.length > 60) return res.status(400).json({ error: 'form_id required' })
      const r = await pool.query('DELETE FROM registrations WHERE form_id = $1 RETURNING form_id', [form_id])
      if (r.rowCount === 0) return res.status(404).json({ error: 'Not found' })
      return res.status(200).json({ ok: true })
    }
    return res.status(400).json({ error: 'Unknown action' })
  } catch (e) {
    console.error('fair-registrations error:', e.message)
    return res.status(500).json({ error: 'Database error' })
  }
}
