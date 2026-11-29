import { useState } from 'react';
import { ComplaintCard } from '../ui.jsx';
import Detail from './Detail.jsx';
import { STAGES, STATUS_LABEL } from '../lib.js';

/* Search + status filter (+ optional quick tabs). Holds the "which complaint is open" state. */
export default function ComplaintList({ items, reload, role, emptyTitle, emptyText, emptyCta, tabs }) {
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('ALL');
  const [tab, setTab] = useState(tabs ? tabs[0][0] : null);
  const [openId, setOpenId] = useState(null);

  // No useEffect needed: the visible rows are simply calculated from state on every render
  const needle = q.toLowerCase();
  const rows = items.filter(c =>
    (status === 'ALL' || c.status === status) &&
    (!needle || (c.title + ' ' + c.location).toLowerCase().includes(needle)) &&
    (!tabs || tabs.find(t => t[0] === tab)[2](c)));

  return (
    <div>
      <div className="toolbar">
        {tabs && (
          <div className="tabs" role="group" aria-label="Quick filter">
            {tabs.map(([id, label]) => <button key={id} className="tab" aria-pressed={id === tab} onClick={() => setTab(id)}>{label}</button>)}
          </div>
        )}
        <input type="search" placeholder="Search by title or location" aria-label="Search complaints" value={q} onChange={e => setQ(e.target.value)} />
        <select aria-label="Filter by status" value={status} onChange={e => setStatus(e.target.value)}>
          <option value="ALL">All statuses</option>
          {[...STAGES, 'REOPENED'].map(s => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
        </select>
      </div>

      <div className="grid">
        {rows.length ? rows.map(c => <ComplaintCard key={c.id} c={c} role={role} onChanged={reload} onOpen={setOpenId} />) : (
          <div className="empty">
            <h3>{items.length ? 'No complaints match' : emptyTitle}</h3>
            <p>{items.length ? 'Try a different search or filter.' : emptyText}</p>
            {!items.length && emptyCta}
          </div>
        )}
      </div>

      {openId && <Detail id={openId} role={role} reloadList={reload} onClose={() => setOpenId(null)} />}
    </div>
  );
}
