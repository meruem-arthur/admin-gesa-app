import React, { useEffect, useState } from 'react'
import { getEvents, addEvent, updateEvent, deleteEvent } from '../hooks/useFirestore'
import { uploadPhoto } from '../cloudinary'
import { useToast } from '../hooks/useToast'

const TAGS  = ['General', 'Academic', 'Formal', 'Social', 'Trip']
const EMPTY = { title: '', description: '', date: '', location: '', tag: 'General', featured: false, dateTBA: false }

function fmtDate(val) {
  if (!val) return ''
  const d = val.toDate ? val.toDate() : new Date(val)
  return d.toLocaleDateString('en-GB', { weekday:'short', day:'numeric', month:'short', year:'numeric', hour:'2-digit', minute:'2-digit' })
}

// Turns a stored Firestore date back into the text format the form expects
// (YYYY-MM-DDTHH:MM:SSZ) so an event can be edited without retyping its date.
function toInputDate(val) {
  if (!val) return ''
  const d = val.toDate ? val.toDate() : new Date(val)
  if (isNaN(d)) return ''
  return d.toISOString().replace('.000Z', 'Z')
}

export default function EventsPage() {
  const [list, setList]         = useState([])
  const [loading, setLoading]   = useState(true)
  const [form, setForm]         = useState(EMPTY)
  const [editingId, setEditingId] = useState(null)
  const [existingImageUrl, setExistingImageUrl] = useState('')
  const [removeImage, setRemoveImage] = useState(false)
  const [imageFile, setImageFile] = useState(null)
  const [imagePreview, setImagePreview] = useState(null)
  const [saving, setSaving]     = useState(false)
  const [progress, setProgress] = useState('')
  const { show, Toast }         = useToast()

  const load = async () => { setLoading(true); setList(await getEvents()); setLoading(false) }
  useEffect(() => { load() }, [])

  function handleImagePick(e) {
    const file = e.target.files[0]
    if (!file) return
    setImageFile(file)
    setImagePreview(URL.createObjectURL(file))
    setRemoveImage(false)
  }

  function resetForm() {
    setForm(EMPTY); setEditingId(null)
    setExistingImageUrl(''); setRemoveImage(false)
    setImageFile(null); setImagePreview(null)
  }

  function handleEdit(ev) {
    setEditingId(ev.id)
    setForm({
      title: ev.title || '', description: ev.description || '',
      date: ev.date ? toInputDate(ev.date) : '', dateTBA: !ev.date, location: ev.location || '',
      tag: ev.tag || 'General', featured: !!ev.featured,
    })
    setExistingImageUrl(ev.imageUrl || '')
    setRemoveImage(false)
    setImageFile(null); setImagePreview(null)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  async function handleSubmit(e) {
    e.preventDefault()
    if (!form.title || (!form.dateTBA && !form.date)) return show('Fill title and date', 'error')
    if (!form.dateTBA && isNaN(new Date(form.date))) return show('Date format should look like 2026-11-14T13:00:00Z', 'error')
    setSaving(true)
    try {
      // imageUrl stays undefined when editing and nothing about the flyer changed,
      // so the saved flyer is left exactly as it is.
      let imageUrl
      if (imageFile) {
        setProgress('Uploading flyer…')
        imageUrl = await uploadPhoto(imageFile, 'gesa/events')
      } else if (removeImage) {
        imageUrl = ''
      } else if (!editingId) {
        imageUrl = ''
      }
      setProgress('Saving event…')
      if (editingId) {
        await updateEvent(editingId, { ...form, imageUrl })
        show('Event updated!')
      } else {
        await addEvent({ ...form, imageUrl })
        show('Event added!')
      }
      await load()
      resetForm()
      setProgress('')
    } catch (err) { show(err.message, 'error'); setProgress('') }
    finally { setSaving(false) }
  }

  async function handleDelete(id, title) {
    if (!confirm(`Delete "${title}"?`)) return
    await deleteEvent(id); await load(); show('Deleted.')
    if (editingId === id) resetForm()
  }

  const now      = new Date()
  const upcoming = list.filter(e => !e.date || (e.date?.toDate ? e.date.toDate() : new Date(e.date)) >= now)
  const past     = list.filter(e => e.date && (e.date.toDate ? e.date.toDate() : new Date(e.date)) < now)

  return (
    <div>
      {Toast}
      <h1 style={s.title}>Events</h1>

      <div className="card" style={{ marginBottom: 28 }}>
        <h2 style={s.formTitle}>{editingId ? '✏️ Edit Event' : '➕ Add Event'}</h2>
        <form onSubmit={handleSubmit}>
          <div className="form-row">
            <div className="form-group"><label>Title *</label><input value={form.title} onChange={e=>setForm(f=>({...f,title:e.target.value}))} placeholder="e.g. GESA General Meeting" /></div>
            <div className="form-group"><label>Location</label><input value={form.location} onChange={e=>setForm(f=>({...f,location:e.target.value}))} placeholder="e.g. LT1, Essikado Campus" /></div>
          </div>
          <div className="form-row">
            <div className="form-group">
              <label>Date & Time *</label>
              <input value={form.dateTBA ? '' : form.date} disabled={form.dateTBA} onChange={e=>setForm(f=>({...f,date:e.target.value}))} placeholder="e.g. 2025-06-01T10:00:00Z" />
              <small style={{color:'var(--dim)',fontSize:11}}>Format: YYYY-MM-DDTHH:MM:SSZ</small>
              <label style={{display:'flex',alignItems:'center',gap:8,marginTop:8,textTransform:'none'}}>
                <input type="checkbox" checked={form.dateTBA} onChange={e=>setForm(f=>({...f,dateTBA:e.target.checked}))} style={{width:'auto'}} />
                Date to be announced
              </label>
            </div>
            <div className="form-group">
              <label>Tag</label>
              <div className="chip-group" style={{marginTop:6}}>
                {TAGS.map(t=>(
                  <span key={t} className={`chip${form.tag===t?' active':''}`} onClick={()=>setForm(f=>({...f,tag:t}))}>{t}</span>
                ))}
              </div>
            </div>
          </div>
          <div className="form-group"><label>Description</label><textarea value={form.description} onChange={e=>setForm(f=>({...f,description:e.target.value}))} placeholder="Details about the event…" /></div>

          {/* Event image / flyer */}
          <div className="form-group">
            <label>
              Event Image / Flyer{' '}
              <span style={{color:'var(--muted)',fontWeight:400}}>
                (optional{editingId && existingImageUrl ? ' — pick a new one to replace the current flyer' : editingId ? ' — pick one to add a flyer to this event' : ''})
              </span>
            </label>
            <input type="file" accept="image/*" onChange={handleImagePick} style={{padding:'8px 12px'}} />
            {imagePreview && (
              <div style={{marginTop:10,position:'relative',display:'inline-block'}}>
                <img src={imagePreview} alt="Preview" style={{width:'100%',maxWidth:320,borderRadius:8,border:'1px solid var(--border)',display:'block'}} />
                <button
                  type="button"
                  onClick={() => { setImageFile(null); setImagePreview(null) }}
                  style={{position:'absolute',top:6,right:6,background:'rgba(0,0,0,0.6)',border:'none',color:'#fff',borderRadius:'50%',width:24,height:24,cursor:'pointer',fontSize:14,lineHeight:'24px',textAlign:'center'}}
                >✕</button>
                <div style={{fontSize:11,color:'var(--gold2)',marginTop:4}}>New flyer — will be saved when you click Save</div>
              </div>
            )}
            {!imagePreview && existingImageUrl && !removeImage && (
              <div style={{marginTop:10,display:'inline-block'}}>
                <img src={existingImageUrl} alt="Current flyer" style={{width:'100%',maxWidth:320,borderRadius:8,border:'1px solid var(--border)',display:'block'}} />
                <div style={{display:'flex',alignItems:'center',gap:12,marginTop:6}}>
                  <span style={{fontSize:11,color:'var(--dim)'}}>Current flyer</span>
                  <button type="button" className="btn btn-red btn-sm" onClick={() => setRemoveImage(true)}>Remove flyer</button>
                </div>
              </div>
            )}
            {!imagePreview && editingId && existingImageUrl && removeImage && (
              <p style={{marginTop:10,fontSize:12,color:'var(--muted)'}}>
                Flyer will be removed when you save.{' '}
                <button type="button" onClick={() => setRemoveImage(false)} style={{background:'none',border:'none',color:'var(--gold2)',cursor:'pointer',textDecoration:'underline',fontSize:12}}>Undo</button>
              </p>
            )}
          </div>

          <div className="form-group" style={{display:'flex',alignItems:'center',gap:10}}>
            <input type="checkbox" id="featured" checked={form.featured} onChange={e=>setForm(f=>({...f,featured:e.target.checked}))} style={{width:'auto'}} />
            <label htmlFor="featured" style={{margin:0,textTransform:'none',fontSize:13,color:'var(--muted)'}}>Mark as featured event</label>
          </div>
          {progress && <p style={{fontSize:12,color:'var(--muted)',marginBottom:10}}>⏳ {progress}</p>}
          <div style={{display:'flex',gap:10}}>
            <button type="submit" className="btn btn-gold" disabled={saving}>
              {saving ? <span className="spinner"/> : (editingId ? '💾 Save Changes' : 'Add Event')}
            </button>
            {editingId && (
              <button type="button" className="btn" onClick={resetForm} disabled={saving}
                style={{background:'transparent',border:'1px solid var(--border)',color:'var(--muted)'}}>
                Cancel
              </button>
            )}
          </div>
        </form>
      </div>

      {/* Upcoming */}
      <div className="card" style={{marginBottom:20}}>
        <h2 style={s.formTitle}>Upcoming ({upcoming.length})</h2>
        {loading ? <div style={{textAlign:'center',padding:32}}><span className="spinner"/></div>
          : upcoming.length===0 ? <div className="empty-state"><div className="icon">📅</div><p>No upcoming events</p></div>
          : (
            <table>
              <thead><tr><th>Image</th><th>Title</th><th>Date</th><th>Location</th><th>Tag</th><th>Actions</th></tr></thead>
              <tbody>
                {upcoming.map(ev=>(
                  <tr key={ev.id}>
                    <td>
                      {ev.imageUrl
                        ? <img src={ev.imageUrl} alt="" style={{width:48,height:36,objectFit:'cover',borderRadius:4,border:'1px solid var(--border)'}} />
                        : <span style={{color:'var(--dim)',fontSize:11}}>No flyer</span>}
                    </td>
                    <td style={{fontWeight:600}}>{ev.title}{ev.featured && <span className="badge badge-gold" style={{marginLeft:8}}>Featured</span>}</td>
                    <td style={{color:'var(--gold2)',fontSize:12}}>{ev.date ? fmtDate(ev.date) : 'Date TBA'}</td>
                    <td style={{color:'var(--muted)',fontSize:12}}>{ev.location}</td>
                    <td><span className="badge badge-purple">{ev.tag}</span></td>
                    <td style={{display:'flex',gap:6}}>
                      <button className="btn btn-ghost btn-sm" onClick={()=>handleEdit(ev)}>✏️ Edit</button>
                      <button className="btn btn-red btn-sm" onClick={()=>handleDelete(ev.id,ev.title)}>🗑️ Delete</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
      </div>

      {/* Past */}
      {past.length > 0 && (
        <div className="card" style={{opacity:0.6}}>
          <h2 style={s.formTitle}>Past Events ({past.length})</h2>
          <table>
            <thead><tr><th>Title</th><th>Date</th><th>Location</th><th>Actions</th></tr></thead>
            <tbody>
              {past.map(ev=>(
                <tr key={ev.id}>
                  <td style={{color:'var(--muted)'}}>{ev.title}</td>
                  <td style={{color:'var(--dim)',fontSize:12}}>{ev.date ? fmtDate(ev.date) : 'Date TBA'}</td>
                  <td style={{color:'var(--dim)',fontSize:12}}>{ev.location}</td>
                  <td style={{display:'flex',gap:6}}>
                    <button className="btn btn-ghost btn-sm" onClick={()=>handleEdit(ev)}>✏️</button>
                    <button className="btn btn-red btn-sm" onClick={()=>handleDelete(ev.id,ev.title)}>🗑️</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

const s = {
  title:     { fontSize: 22, fontWeight: 800, color: 'var(--text)', marginBottom: 24 },
  formTitle: { fontSize: 15, fontWeight: 700, color: 'var(--gold2)', marginBottom: 16 },
}
