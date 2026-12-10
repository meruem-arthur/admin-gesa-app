import React, { useEffect, useState } from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import { onAuthStateChanged, signOut } from 'firebase/auth'
import { doc, onSnapshot } from 'firebase/firestore'
import { auth, db } from './firebase'
import WaveBackground    from './components/WaveBackground'
import Sidebar           from './components/Sidebar'
import LoginPage         from './pages/LoginPage'
import Dashboard         from './pages/Dashboard'
import ExecutivesPage    from './pages/ExecutivesPage'
import LecturersPage     from './pages/LecturersPage'
import EventsPage        from './pages/EventsPage'
import AnnouncementsPage from './pages/AnnouncementsPage'
import WordsPage         from './pages/WordsPage'
import MaterialsPage     from './pages/MaterialsPage'
import PastQPage         from './pages/PastQPage'
import ExamsPage         from './pages/ExamsPage'
import MemesPage         from './pages/MemesPage'
import NotificationsPage from './pages/NotificationsPage'
import ForumPage        from './pages/ForumPage'
import TimetablePage    from './pages/TimetablePage'
import ReportsPage      from './pages/ReportsPage'
import SoftwarePage     from './pages/SoftwarePage'
import TutorialsPage    from './pages/TutorialsPage'
import HeroSlidesPage   from './pages/HeroSlidesPage'
import SiteGalleryPage  from './pages/SiteGalleryPage'
import SiteContentPage  from './pages/SiteContentPage'
import SiteLinksPage    from './pages/SiteLinksPage'
import BusinessesPage   from './pages/BusinessesPage'
import AdminsPage       from './pages/AdminsPage'
import ProfilePage      from './pages/ProfilePage'
import FairPage         from './pages/FairPage'
import FairTeamPage     from './pages/FairTeamPage'

export default function App() {
  const [user, setUser]       = useState(null)
  const [isAdmin, setIsAdmin] = useState(false)
  const [adminInfo, setAdminInfo] = useState(null)  // this admin's record: name, email, role, disabled
  const [checking, setChecking] = useState(true)
  const [netError, setNetError] = useState(false)   // couldn't reach Firebase to verify admin access
  const [attempt, setAttempt]   = useState(0)       // bump to re-run the check

  useEffect(() => {
    // Fires on load and whenever sign-in/sign-out happens. A signed-in user must also have a
    // record in /admins that isn't disabled. We listen live, so disabling an admin kicks
    // them out straight away instead of at their next page load.
    let unsubDoc = null
    const unsubAuth = onAuthStateChanged(auth, (firebaseUser) => {
      if (unsubDoc) { unsubDoc(); unsubDoc = null }
      setUser(firebaseUser)
      setNetError(false)
      if (!firebaseUser) { setIsAdmin(false); setAdminInfo(null); setChecking(false); return }
      unsubDoc = onSnapshot(
        doc(db, 'admins', firebaseUser.uid),
        (snap) => {
          if (snap.metadata.fromCache && !snap.exists()) {
            // Offline: "no record" here means "couldn't check", not "not an admin".
            setIsAdmin(false); setAdminInfo(null); setNetError(true)
          } else {
            const d = snap.exists() ? snap.data() : null
            setAdminInfo(d); setIsAdmin(!!d && d.disabled !== true); setNetError(false)
          }
          setChecking(false)
        },
        (err) => {
          // permission-denied = the rules say "not an admin"; anything else = couldn't reach Firebase.
          setIsAdmin(false); setAdminInfo(null)
          if (err?.code !== 'permission-denied') setNetError(true)
          setChecking(false)
        },
      )
    })
    return () => { if (unsubDoc) unsubDoc(); unsubAuth() }
  }, [attempt])

  const role = adminInfo?.role === 'super' ? 'super' : 'admin'

  function handleLogout() { signOut(auth) }
  function handleRetry()  { setChecking(true); setAttempt(a => a + 1) }

  if (checking) {
    return (
      <div style={{ position: 'relative', minHeight: '100vh' }}>
        <WaveBackground />
        <div style={{
          position: 'relative', zIndex: 1, minHeight: '100vh',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}>
          <span className="spinner" />
        </div>
      </div>
    )
  }

  return (
    <div style={{ position: 'relative', minHeight: '100vh' }}>

      {/* Wave — fixed behind everything */}
      <WaveBackground />

      {/* App content */}
      <div style={{ position: 'relative', zIndex: 1, display: 'flex', minHeight: '100vh' }}>
        {!user
          ? <LoginPage />
          : netError
          ? (
            <div style={{
              flex: 1, display: 'flex', flexDirection: 'column',
              alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24, textAlign: 'center',
            }}>
              <h2 style={{ color: '#f0ecff' }}>Can't reach the server</h2>
              <p style={{ color: '#9b8ec0', maxWidth: 420 }}>
                You're signed in, but we couldn't check your admin access. Check your internet
                connection (if other sites work, your network's DNS may be blocking Google services) and try again.
              </p>
              <div style={{ display: 'flex', gap: 10 }}>
                <button className="btn btn-gold" onClick={handleRetry}>Try again</button>
                <button className="btn btn-ghost" onClick={handleLogout}>Sign out</button>
              </div>
            </div>
          )
          : !isAdmin
          ? (
            <div style={{
              flex: 1, display: 'flex', flexDirection: 'column',
              alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24, textAlign: 'center',
            }}>
              <h2 style={{ color: '#f0ecff' }}>{adminInfo?.disabled ? 'Your admin account has been disabled' : "This account doesn't have admin access"}</h2>
              <p style={{ color: '#9b8ec0' }}>{adminInfo?.disabled ? 'Contact the super admin if you think this is a mistake.' : 'Ask the super admin to add your account.'}</p>
              <button className="btn btn-gold" onClick={handleLogout}>Sign out</button>
            </div>
          )
          : (
            <>
              <Sidebar onLogout={handleLogout} role={role} name={adminInfo?.name || user?.displayName || user?.email} />
              <main style={{
                flex: 1,
                padding: '24px',
                overflowY: 'auto',
                background: 'transparent',
                // On mobile leave space for the hamburger button
                paddingTop: window.innerWidth < 768 ? '72px' : '32px',
                minWidth: 0, // prevents overflow
              }}>
                <Routes>
                  <Route path="/"              element={<Dashboard />} />
                  <Route path="/executives"    element={<ExecutivesPage />} />
                  <Route path="/lecturers"     element={<LecturersPage />} />
                  <Route path="/businesses"    element={<BusinessesPage />} />
                  <Route path="/events"        element={<EventsPage />} />
                  <Route path="/announcements" element={<AnnouncementsPage />} />
                  <Route path="/words"         element={<WordsPage />} />
                  <Route path="/materials"     element={<MaterialsPage />} />
                  <Route path="/pastquestions" element={<PastQPage />} />
                  <Route path="/exams"         element={<ExamsPage />} />
                  <Route path="/memes"         element={<MemesPage />} />
                  <Route path="/notifications" element={<NotificationsPage />} />
                  <Route path="/forum"         element={<ForumPage />} />
                  <Route path="/timetable"     element={<TimetablePage />} />
                  <Route path="/reports"       element={<ReportsPage />} />
                  <Route path="/software"      element={<SoftwarePage />} />
                  <Route path="/tutorials"     element={<TutorialsPage />} />
                  <Route path="/hero-slides"   element={<HeroSlidesPage />} />
                  <Route path="/site-gallery"  element={<SiteGalleryPage />} />
                  <Route path="/site-content"  element={<SiteContentPage />} />
                  <Route path="/site-links"    element={<SiteLinksPage />} />
                  <Route path="/fair-team"     element={<FairTeamPage />} />
                  <Route path="/fair"          element={<FairPage />} />
                  <Route path="/profile"       element={<ProfilePage info={adminInfo} />} />
                  <Route path="/admins"        element={role === 'super' ? <AdminsPage /> : <Navigate to="/" />} />
                  <Route path="*"              element={<Navigate to="/" />} />
                </Routes>
              </main>
            </>
          )
        }
      </div>
    </div>
  )
}
