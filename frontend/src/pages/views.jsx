import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import ComplaintList from './ComplaintList.jsx';
import { useFetch } from '../hooks.js';
import { useAuth, useToast } from '../context.jsx';
import { api, post, uploadAll, fileProblem, fmtSize, titleCase, CATEGORIES, PRIORITIES, FILE_TYPES, MAX_FILES } from '../lib.js';

const Head = ({ title, sub, children }) => <div className="page-head"><div><h2>{title}</h2><p>{sub}</p></div>{children}</div>;

/* Loading / error wrapper so every view handles both the same way */
function Loaded({ state, children }) {
  if (state.loading) return <p className="loading">Loading…</p>;
  if (state.error) return <div className="notice error">{state.error} <button className="btn btn-ghost btn-sm" onClick={state.reload}>Try again</button></div>;
  return children(state.data);
}

/* ---------------- citizen: my complaints ---------------- */
export function MyComplaints() {
  const { user } = useAuth();
  const res = useFetch(() => api('/complaints'), []);
  const cta = <Link className="btn btn-primary" to="/app/report">Report an issue</Link>;
  return (
    <>
      <Head title="My complaints" sub="Everything you have reported and where it stands.">{cta}</Head>
      <Loaded state={res}>{items =>
        <ComplaintList items={items} reload={res.reload} role={user.role}
          emptyTitle="You have not reported anything yet" emptyText="Spotted a problem? Report it and follow it here." emptyCta={cta} />}
      </Loaded>
    </>
  );
}

/* ---------------- official: department desk ---------------- */
export function Desk() {
  const { user } = useAuth();
  const res = useFetch(() => api('/official/complaints'), []);
  const open = c => c.status !== 'VERIFIED' && c.status !== 'RESOLVED';
  const tabs = [['open', 'Needs action', open], ['overdue', 'Overdue', c => c.overdue && open(c)], ['all', 'Everything', () => true]];
  return (
    <>
      <Head title="Department desk" sub="Complaints routed to your department. Work the open ones first." />
      <Loaded state={res}>{items =>
        <ComplaintList items={items} reload={res.reload} role={user.role} tabs={tabs}
          emptyTitle="No complaints assigned" emptyText="New complaints for your department will show up here." />}
      </Loaded>
    </>
  );
}

/* ---------------- admin ---------------- */
function Departments({ depts, reload }) {
  const toast = useToast();
  const [error, setError] = useState('');
  async function save(e) {
    e.preventDefault();
    const form = e.target, d = Object.fromEntries(new FormData(form));
    if (!d.name.trim() || !d.categories.trim()) return setError('Enter a name and at least one category.');
    try { await post('/admin/departments', { name: d.name.trim(), categories: d.categories.trim() }); toast('Department saved', 'ok'); form.reset(); setError(''); reload(); }
    catch (x) { setError(x.message); }
  }
  return (
    <div className="split">
      <section className="panel">
        <h3 style={{ marginBottom: 8 }}>Departments</h3>
        {depts.length ? depts.map(d => (
          <div className="dept" key={d.id}>
            <strong>{d.name}</strong>
            <span className="muted small">{d.categories.split(',').map(s => titleCase(s.trim())).join(', ')}</span>
          </div>
        )) : <p className="muted">No departments yet. Add the first one.</p>}
      </section>
      <form className="panel form" onSubmit={save} noValidate>
        <h3>Add a department</h3>
        <label className="field"><span>Name</span><input name="name" required /></label>
        <label className="field"><span>Categories</span><input name="categories" placeholder="ROADS, DRAINAGE" required /><small>Comma-separated. Complaints in these categories are routed here.</small></label>
        <p className="form-error" role="alert">{error}</p>
        <button className="btn btn-dark" type="submit">Save department</button>
      </form>
    </div>
  );
}

export function Admin() {
  const { user } = useAuth();
  const [panel, setPanel] = useState('complaints');
  const res = useFetch(() => Promise.all([api('/admin/complaints'), api('/admin/departments')]), []);
  const tabs = [['review', 'Needs assignment', c => c.status === 'SUBMITTED'], ['overdue', 'Overdue', c => c.overdue && c.status !== 'VERIFIED'], ['all', 'Everything', () => true]];
  return (
    <>
      <Head title="Admin desk" sub="Route complaints that could not be assigned automatically and manage departments." />
      <Loaded state={res}>{([items, depts]) => <>
        <div className="tabs" style={{ marginBottom: 18 }}>
          {[['complaints', 'Complaints'], ['departments', 'Departments']].map(([id, label]) =>
            <button key={id} className="tab" aria-pressed={panel === id} onClick={() => setPanel(id)}>{label}</button>)}
        </div>
        {panel === 'complaints'
          ? <ComplaintList items={items} reload={res.reload} role={user.role} tabs={tabs} emptyTitle="No complaints yet" emptyText="Complaints from citizens will appear here." />
          : <Departments depts={depts} reload={res.reload} />}
      </>}</Loaded>
    </>
  );
}

/* ---------------- citizen: report an issue ---------------- */
export function Report() {
  const toast = useToast();
  const navigate = useNavigate();
  const [files, setFiles] = useState([]);
  const [error, setError] = useState('');
  const [btn, setBtn] = useState('Submit complaint');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault(); setError('');
    const d = Object.fromEntries(new FormData(e.target));
    if (!d.title.trim() || !d.location.trim() || !d.description.trim()) return setError('Fill in the title, location and description.');
    if (files.length > MAX_FILES) return setError(`Choose at most ${MAX_FILES} files.`);
    const bad = files.find(fileProblem);
    if (bad) return setError(`${bad.name}: ${fileProblem(bad)}. Remove it and try again.`);
    setBusy(true); setBtn('Submitting…');
    try {
      const c = await post('/complaints', { title: d.title.trim(), description: d.description.trim(), category: d.category, priority: d.priority, location: d.location.trim(), ward: d.ward.trim() || null });
      // the complaint is saved first, so a failed upload never loses the report
      const failed = await uploadAll(c.id, files, setBtn);
      if (failed.length) toast('Complaint submitted, but these files failed: ' + failed.join('; ') + '. Open the complaint to retry.', 'error');
      else toast('Complaint submitted', 'ok');
      navigate('/app/complaints');
    } catch (x) { setError(x.message); setBusy(false); setBtn('Submit complaint'); }
  }

  return (
    <>
      <Head title="Report an issue" sub="Tell us what is wrong and where. You can add photos or video as evidence." />
      <div className="split">
        <form className="panel form" onSubmit={submit} noValidate>
          <label className="field"><span>Short title</span><input name="title" maxLength={160} placeholder="e.g. Streetlight out on Park Road" required /></label>
          <div className="form-row">
            <label className="field"><span>Category</span><select name="category">{CATEGORIES.map(c => <option key={c} value={c}>{titleCase(c)}</option>)}</select></label>
            <label className="field"><span>How urgent is it?</span><select name="priority" defaultValue="MEDIUM">{PRIORITIES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
          </div>
          <div className="form-row">
            <label className="field"><span>Location</span><input name="location" placeholder="Street, landmark or area" required /></label>
            <label className="field"><span>Ward <small>(optional)</small></span><input name="ward" placeholder="e.g. North" /></label>
          </div>
          <label className="field"><span>What is the problem?</span><textarea name="description" placeholder="Describe what you see and how long it has been like this" required /></label>
          <div className="field">
            <span>Photos or videos <small>(optional, up to {MAX_FILES} files)</small></span>
            <input type="file" multiple accept={FILE_TYPES.join(',')} onChange={e => { setFiles(f => f.concat([...e.target.files])); e.target.value = ''; }} />
            <small>Images up to 10 MB, videos up to 50 MB.</small>
            <ul className="files">
              {files.map((f, i) => {
                const p = fileProblem(f);
                return (
                  <li key={i}>
                    <span>{f.name} · {fmtSize(f.size)}{p && <> <span className="bad">{p}</span></>}</span>
                    <button type="button" className="btn btn-ghost btn-sm" aria-label={'Remove ' + f.name} onClick={() => setFiles(list => list.filter((_, j) => j !== i))}>Remove</button>
                  </li>
                );
              })}
            </ul>
          </div>
          <p className="form-error" role="alert">{error}</p>
          <button className="btn btn-primary btn-lg" type="submit" disabled={busy}>{btn}</button>
        </form>
        <aside className="panel side">
          <h3>What happens next</h3>
          <ol><li>We route your complaint to the right department.</li><li>An official takes it on and updates the status.</li><li>You get an in-app message and an email at each step.</li><li>When it is marked resolved, you confirm the fix or reopen it.</li></ol>
        </aside>
      </div>
    </>
  );
}
