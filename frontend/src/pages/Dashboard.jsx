import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Navigate, Route, Routes } from 'react-router-dom';
import { Brand } from '../ui.jsx';
import { useAuth } from '../context.jsx';
import { MyComplaints, Desk, Admin, Report } from './views.jsx';
import { api, store, NAV, ROLE_LABEL, fmtDateTime, initials } from '../lib.js';
import Account from './Account.jsx';

function Notifications({ userName }) {
  const key = 'notesSeen:' + userName;
  const [notes, setNotes] = useState([]);
  const [open, setOpen] = useState(false);
  const [seen, setSeen] = useState(() => Number(store.get(key) || 0));
  const [highlight, setHighlight] = useState(0); // notes newer than this are shown as "new" while the panel is open
  const wrap = useRef(null);

  // load now, then every minute; the cleanup function stops the timer when the component goes away
  useEffect(() => {
    const load = () => api('/complaints/notifications').then(setNotes).catch(() => { });
    load();
    const t = setInterval(load, 60000);
    return () => clearInterval(t);
  }, []);

  // close on outside click or Escape while open
  useEffect(() => {
    if (!open) return;
    const away = e => { if (!wrap.current.contains(e.target)) setOpen(false); };
    const esc = e => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', away); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', esc); };
  }, [open]);

  const isNew = n => new Date(n.createdAt).getTime() > highlight;
  const fresh = notes.filter(n => new Date(n.createdAt).getTime() > seen).length;

  function toggle() {
    if (!open) { const now = Date.now(); setHighlight(seen); store.set(key, now); setSeen(now); }
    setOpen(o => !o);
  }

  return (
    <div className="pop-wrap" ref={wrap}>
      <button className="icon-btn" aria-label="Notifications" aria-expanded={open} onClick={toggle}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" /><path d="M13.7 21a2 2 0 0 1-3.4 0" /></svg>
        {fresh > 0 && <span className="badge">{fresh > 9 ? '9+' : fresh}</span>}
      </button>
      {open && (
        <div className="popover">
          <h3>Notifications</h3>
          {notes.length
            ? notes.slice(0, 8).map((n, i) => <div key={i} className={'note' + (isNew(n) ? ' new' : '')}>{n.message}<time>{fmtDateTime(n.createdAt)}</time></div>)
            : <p className="note muted">Nothing yet. Updates on your complaints will appear here.</p>}
        </div>
      )}
    </div>
  );
}

const VIEWS = { complaints: MyComplaints, report: Report, desk: Desk, admin: Admin };

export default function Dashboard() {
  const { user, signOut } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  const nav = NAV[user.role] || [];
  if (!nav.length) return <div className="wrap"><div className="notice error">Your account has no dashboard.</div></div>;

  return (
    <>
      <header className="site-header">
        <div className="bar">
          <Link className="brand" to="/app"><Brand /><span>CivicTrack</span></Link>
          <nav className="bar-links" aria-label="Main">
            {nav.map(([id, label]) => <NavLink key={id} to={'/app/' + id}>{label}</NavLink>)}
            <NavLink to="/app/account">Account</NavLink>
          </nav>
          <div className="bar-end">
            <Notifications userName={user.name} />
            <div className="who">
              <span className="avatar" aria-hidden="true">{initials(user.name)}</span>
              <div className="who-text"><strong>{user.name}</strong><small>{ROLE_LABEL[user.role]}</small></div>
            </div>
            <button className="btn btn-ghost btn-sm" onClick={signOut}>Sign out</button>
          </div>
        </div>
      </header>
      <main className="page">
        <div className="wrap">
          <Routes>
            {nav.map(([id]) => { const View = VIEWS[id]; return <Route key={id} path={id} element={<View />} />; })}
            <Route path="account" element={<Account />} />
            <Route path="*" element={<Navigate to={nav[0][0]} replace />} />
          </Routes>
        </div>
      </main>
    </>
  );
}
