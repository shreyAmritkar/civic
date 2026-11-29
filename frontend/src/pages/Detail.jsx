import { useState } from 'react';
import { Modal, Tracker, ComplaintActions } from '../ui.jsx';
import { useFetch } from '../hooks.js';
import { useToast } from '../context.jsx';
import { api, uploadAll, ASSIGNMENT_LABEL, STATUS_LABEL, FILE_TYPES, MAX_FILES, titleCase, fmtDate, fmtDateTime, dueText } from '../lib.js';

function Evidence({ id, role }) {
  const media = useFetch(() => api(`/complaints/${id}/media`), [id]);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [input, setInput] = useState(null);

  async function upload() {
    const files = [...(input?.files || [])];
    if (!files.length) return setStatus('Choose at least one file.');
    if (files.length > MAX_FILES) return setStatus(`Choose at most ${MAX_FILES} files.`);
    setBusy(true);
    const failed = await uploadAll(id, files, setStatus);
    setStatus(failed.length ? 'Failed: ' + failed.join('; ') : 'Uploaded.');
    input.value = ''; setBusy(false); media.reload();
  }

  return (
    <section>
      <h3 style={{ marginBottom: 10 }}>Evidence</h3>
      <div className="media">
        {media.loading && <p className="muted small">Loading…</p>}
        {media.error && <p className="muted small">Could not load evidence: {media.error}</p>}
        {media.data && !media.data.length && <p className="muted small">No evidence attached.</p>}
        {media.data?.map(m => m.contentType.startsWith('video/')
          ? <figure key={m.id ?? m.url}><video controls preload="metadata" src={m.url} /><figcaption>{m.fileName}</figcaption></figure>
          : <figure key={m.id ?? m.url}><a href={m.url} target="_blank" rel="noopener noreferrer"><img loading="lazy" src={m.url} alt={m.fileName} /></a><figcaption>{m.fileName}</figcaption></figure>)}
      </div>
      {role === 'CITIZEN' && <>
        <div style={{ marginTop: 12, display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <input type="file" ref={setInput} multiple accept={FILE_TYPES.join(',')} style={{ maxWidth: 320 }} />
          <button className="btn btn-ghost btn-sm" onClick={upload} disabled={busy}>Upload</button>
        </div>
        <p className="muted small">{status}</p>
      </>}
    </section>
  );
}

export default function Detail({ id, role, reloadList, onClose }) {
  const toast = useToast();
  const d = useFetch(() => Promise.all([api('/complaints/' + id), api(`/complaints/${id}/history`)]), [id]);
  const changed = () => { d.reload(); reloadList(); };

  return (
    <Modal labelledBy="detail-title" onClose={onClose}>
      {close => {
        if (d.loading) return <div className="dlg-body"><p className="loading">Loading…</p></div>;
        if (d.error) return <div className="dlg-body"><p className="notice error">{d.error}</p><button className="btn btn-ghost" onClick={close}>Close</button></div>;
        const [c, history] = d.data;
        const due = dueText(c);
        return (
          <>
            <div className="dlg-head">
              <div><h2 id="detail-title">{c.title}</h2><p className="muted small">Filed {fmtDate(c.createdAt)}</p></div>
              <button className="btn btn-ghost btn-sm" onClick={close}>Close</button>
            </div>
            <div className="dlg-body">
              <Tracker status={c.status} />
              <dl className="facts">
                <div><dt>Category</dt><dd>{titleCase(c.category)}</dd></div>
                <div><dt>Priority</dt><dd>{titleCase(c.priority)}</dd></div>
                <div><dt>Location</dt><dd>{c.location}{c.ward ? ', ward ' + c.ward : ''}</dd></div>
                <div><dt>Handling</dt><dd>{ASSIGNMENT_LABEL[c.assignmentStatus] || titleCase(c.assignmentStatus)}</dd></div>
                {due && <div><dt>Deadline</dt><dd style={c.overdue ? { color: 'var(--red)' } : undefined}>{due}</dd></div>}
              </dl>
              <p>{c.description}</p>
              {c.resolutionNotes && <div className="callout"><strong>Resolution</strong><br />{c.resolutionNotes}</div>}
              <Evidence id={id} role={role} />
              <section>
                <h3 style={{ marginBottom: 10 }}>Timeline</h3>
                <ol className="timeline">
                  {history.map((x, i) => (
                    <li key={i}>
                      <strong>{STATUS_LABEL[x.toStatus] || x.toStatus}</strong>
                      {x.actor?.name && <small> by {x.actor.name}</small>}
                      {x.note && <><br />{x.note}</>}
                      <br /><small>{fmtDateTime(x.createdAt)}</small>
                    </li>
                  ))}
                </ol>
              </section>
              <div className="actions"><ComplaintActions c={c} role={role} onChanged={changed} /></div>
            </div>
          </>
        );
      }}
    </Modal>
  );
}
