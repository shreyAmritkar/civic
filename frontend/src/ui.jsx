import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth, useToast } from './context.jsx';
import { api, post, STAGES, STATUS_LABEL, NEXT, NEXT_LABEL, titleCase, fmtDate, dueText } from './lib.js';

/* ---------- small presentational components ---------- */
export const Brand = () => (
  <svg viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="8" fill="#ffc400" /><path d="M7 23 L13 15 L18 19 L25 9" fill="none" stroke="#1b2430" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /><circle cx="25" cy="9" r="3" fill="#1b2430" /></svg>
);

export function SiteHeader() {
  const { user } = useAuth();
  return (
    <header className="site-header">
      <div className="bar">
        <Link className="brand" to="/"><Brand /><span>CivicTrack</span></Link>
        <div className="bar-end">
          {user
            ? <Link className="btn btn-dark btn-sm" to="/app">Open dashboard</Link>
            : <><Link className="btn btn-ghost btn-sm" to="/login">Log in</Link><Link className="btn btn-primary btn-sm" to="/signup">Sign up</Link></>}
        </div>
      </div>
    </header>
  );
}

export const SiteFooter = () => (
  <footer className="site-footer"><div className="wrap"><span>CivicTrack: report community issues and follow them until they are fixed.</span><span>College project</span></div></footer>
);

export function Tracker({ status }) {
  const reopened = status === 'REOPENED';
  const at = reopened ? 2 : STAGES.indexOf(status);
  const cls = reopened ? ' reopened' : status === 'VERIFIED' ? ' verified' : '';
  return (
    <ol className={'tracker' + cls} aria-label={'Progress: ' + (STATUS_LABEL[status] || status)}>
      {STAGES.map((s, i) => (
        <li key={s} className={i < at ? 'done' : i === at ? 'current' : ''} aria-current={i === at ? 'step' : undefined}>{STATUS_LABEL[s]}</li>
      ))}
    </ol>
  );
}

/* ---------- a modal <dialog>: opens itself on mount, tells the parent when it closes ---------- */
export function Modal({ onClose, className = '', labelledBy, children }) {
  const ref = useRef(null);
  useEffect(() => { ref.current.showModal(); }, []);
  return (
    <dialog ref={ref} className={className} aria-labelledby={labelledBy} onClose={onClose}
      onClick={e => { if (e.target === ref.current) ref.current.close(); }}>
      {children(() => ref.current.close())}
    </dialog>
  );
}

/* small form in a dialog. onSubmit receives the values; onCancel closes it. */
export function FormDialog({ title, intro, fields, confirm = 'Save', onSubmit, onCancel }) {
  const [error, setError] = useState('');
  const submit = e => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.target));
    const missing = fields.find(f => f.required && !String(data[f.name] || '').trim());
    if (missing) { setError(missing.label + ' is required.'); return; }
    onSubmit(data);
  };
  return (
    <Modal className="modal" onClose={onCancel}>
      {close => (
        <form onSubmit={submit} noValidate>
          <h2>{title}</h2>
          {intro && <p className="muted">{intro}</p>}
          {fields.map((f, i) => (
            <label className="field" key={f.name}>
              <span>{f.label}</span>
              {f.type === 'textarea' ? <textarea name={f.name} autoFocus={i === 0} />
                : f.type === 'select' ? <select name={f.name} autoFocus={i === 0}>{f.options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
                : <input name={f.name} autoFocus={i === 0} />}
              {f.hint && <small>{f.hint}</small>}
            </label>
          ))}
          <p className="form-error" role="alert">{error}</p>
          <div className="row">
            <button type="button" className="btn btn-ghost" onClick={close}>Cancel</button>
            <button className="btn btn-primary" type="submit">{confirm}</button>
          </div>
        </form>
      )}
    </Modal>
  );
}

/* ---------- buttons that depend on role + status; they own their dialog ---------- */
export function ComplaintActions({ c, role, onChanged, onOpen }) {
  const toast = useToast();
  const [form, setForm] = useState(null);

  async function run(path, body, okMsg) {
    try { await post(path, body); toast(okMsg, 'ok'); setForm(null); onChanged(); }
    catch (x) { toast(x.message, 'error'); }
  }

  function advance() {
    const next = NEXT[c.status], resolving = next === 'RESOLVED';
    setForm({
      title: resolving ? 'Mark as resolved' : NEXT_LABEL[c.status],
      intro: resolving ? 'The citizen is asked to confirm the fix, so describe what was done.' : 'The citizen is notified of the new status.',
      fields: [{ name: 'note', type: 'textarea', label: resolving ? 'What was done?' : 'Progress note (optional)', required: resolving }],
      confirm: resolving ? 'Mark resolved' : 'Update status',
      onSubmit: v => run(`/official/complaints/${c.id}/transition`, { status: next, note: v.note.trim() }, 'Status updated')
    });
  }
  function decide(status) {
    const reopen = status === 'REOPENED';
    setForm({
      title: reopen ? 'Report that it is still broken' : 'Confirm the fix',
      intro: reopen ? 'The complaint goes back to the department.' : 'This closes the complaint.',
      fields: [{ name: 'note', type: 'textarea', label: reopen ? 'What is still wrong?' : 'Note (optional)', required: reopen }],
      confirm: reopen ? 'Reopen complaint' : 'Confirm fixed',
      onSubmit: v => run(`/complaints/${c.id}/transition`, { status, note: v.note.trim() }, reopen ? 'Complaint reopened' : 'Thanks. The complaint is closed.')
    });
  }
  async function assign() {
    let departments;
    try { departments = await api('/admin/departments'); } catch (x) { return toast(x.message, 'error'); }
    if (!departments.length) return toast('Add a department first (Departments tab).', 'error');
    setForm({
      title: 'Assign complaint', intro: 'Choose the department. Add an official only if you want a specific person.',
      fields: [
        { name: 'departmentId', type: 'select', label: 'Department', required: true, options: departments.map(d => ({ value: d.id, label: d.name })) },
        { name: 'officialId', type: 'text', label: 'Official ID (optional)', hint: 'Leave empty to assign to the department only.' }
      ],
      confirm: 'Assign',
      onSubmit: v => run(`/admin/complaints/${c.id}/assign`, { departmentId: v.departmentId, officialId: v.officialId.trim() || null }, 'Complaint assigned')
    });
  }

  return (
    <>
      {onOpen && <button className="btn btn-ghost btn-sm" onClick={() => onOpen(c.id)}>View details</button>}
      {(role === 'OFFICIAL' || role === 'ADMIN') && NEXT[c.status] &&
        <button className="btn btn-dark btn-sm" onClick={advance}>{NEXT_LABEL[c.status]}</button>}
      {role === 'ADMIN' && c.status === 'SUBMITTED' &&
        <button className="btn btn-primary btn-sm" onClick={assign}>Assign</button>}
      {role === 'CITIZEN' && c.status === 'RESOLVED' && <>
        <button className="btn btn-primary btn-sm" onClick={() => decide('VERIFIED')}>Confirm it's fixed</button>
        <button className="btn btn-danger btn-sm" onClick={() => decide('REOPENED')}>Still broken</button>
      </>}
      {form && <FormDialog {...form} onCancel={() => setForm(null)} />}
    </>
  );
}

/* ---------- one complaint card ---------- */
export function ComplaintCard({ c, role, onChanged, onOpen }) {
  const due = dueText(c);
  return (
    <article className="card">
      <div className="card-top">
        <span className="chip">{titleCase(c.category)}</span>
        <span className={'chip pr-' + c.priority}>{titleCase(c.priority)}</span>
        {c.overdue && <span className="chip overdue">Overdue</span>}
      </div>
      <h3><button className="link" onClick={() => onOpen(c.id)}>{c.title}</button></h3>
      <p className="muted small">{c.location}{c.ward ? ', ward ' + c.ward : ''}</p>
      <Tracker status={c.status} />
      {c.status === 'REOPENED' && <p className="reopen-note">Reopened: the citizen says it is not fixed.</p>}
      <div className="card-foot">
        <span className="muted small">{due || 'Filed ' + fmtDate(c.createdAt)}</span>
        <div className="actions"><ComplaintActions c={c} role={role} onChanged={onChanged} onOpen={onOpen} /></div>
      </div>
    </article>
  );
}
