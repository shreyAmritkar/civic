'use strict';
/* Dashboard: one page, views chosen by role (common.js is loaded first) */
if (!isSignedIn()) location.replace('/login.html');

const role = state.user?.role;
const NAV = {
  CITIZEN: [['complaints', 'My complaints'], ['report', 'Report an issue']],
  OFFICIAL: [['desk', 'Department desk']],
  ADMIN: [['admin', 'Admin desk']]
}[role] || [];
const DEFAULT_ROUTE = NAV[0]?.[0];
const ROLE_LABEL = { CITIZEN: 'Citizen', OFFICIAL: 'Official', ADMIN: 'Admin' };
const CATEGORIES = ['ROADS', 'WASTE', 'WATER', 'STREETLIGHTS', 'DRAINAGE', 'OTHER'];
const PRIORITIES = [['LOW', 'Low: not urgent'], ['MEDIUM', 'Medium: needs attention'], ['HIGH', 'High: affects many people'], ['URGENT', 'Urgent: safety risk']];
const NEXT = { ASSIGNED: 'IN_PROGRESS', IN_PROGRESS: 'RESOLVED', REOPENED: 'IN_PROGRESS' };
const NEXT_LABEL = { ASSIGNED: 'Start work', IN_PROGRESS: 'Mark resolved', REOPENED: 'Resume work' };
const ASSIGNMENT_LABEL = { PENDING_REVIEW: 'Waiting for admin review', AUTO_ASSIGNED: 'Assigned automatically', MANUALLY_ASSIGNED: 'Assigned by an admin' };

const view = $('#view');
let notes = [];
let departments = null;

/* ======================= header ======================= */
function renderHeader() {
  const links = NAV.map(([id, label]) => `<a href="#/${id}" data-route="${id}">${label}</a>`).join('');
  $('#app-header').innerHTML = `
    <div class="bar">
      <a class="brand" href="/app.html">${BRAND}<span>CivicTrack</span></a>
      <nav class="bar-links" aria-label="Main">${links}</nav>
      <div class="bar-end">
        <div class="pop-wrap">
          <button class="icon-btn" id="bell" aria-label="Notifications" aria-expanded="false" aria-controls="notes">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/></svg>
            <span class="badge" id="badge" hidden></span>
          </button>
          <div class="popover" id="notes" hidden></div>
        </div>
        <div class="who"><span class="avatar" aria-hidden="true">${esc(initials(state.user.name))}</span><div class="who-text"><strong>${esc(state.user.name)}</strong><small>${ROLE_LABEL[role] || ''}</small></div></div>
        <button class="btn btn-ghost btn-sm" data-act="signout">Sign out</button>
      </div>
    </div>`;
}
function markNav(route) {
  $$('#app-header [data-route]').forEach(a => { if (a.dataset.route === route) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
}

/* ======================= notifications ======================= */
const seenKey = () => 'notesSeen:' + state.user.name;
function renderNotes() {
  const seen = Number(store.get(seenKey()) || 0);
  const fresh = notes.filter(n => new Date(n.createdAt).getTime() > seen).length;
  const badge = $('#badge');
  badge.hidden = fresh === 0; badge.textContent = fresh > 9 ? '9+' : fresh;
  $('#notes').innerHTML = `<h3>Notifications</h3>` + (notes.length
    ? notes.slice(0, 8).map(n => `<div class="note${new Date(n.createdAt).getTime() > seen ? ' new' : ''}">${esc(n.message)}<time>${fmtDateTime(n.createdAt)}</time></div>`).join('')
    : `<p class="note muted">Nothing yet. Updates on your complaints will appear here.</p>`);
}
async function loadNotes() {
  try { notes = await api('/complaints/notifications'); renderNotes(); } catch { }
}
function toggleNotes(open) {
  const pop = $('#notes'), bell = $('#bell');
  pop.hidden = !open; bell.setAttribute('aria-expanded', open);
  if (open) { renderNotes(); store.set(seenKey(), Date.now()); $('#badge').hidden = true; }
}

/* ======================= small UI helpers ======================= */
function loading() { view.innerHTML = '<p class="loading">Loading…</p>'; }
function failed(msg) { view.innerHTML = `<div class="notice error">${esc(msg)} <button class="btn btn-ghost btn-sm" data-act="retry">Try again</button></div>`; }

/* A small form in a dialog. Resolves with the values, or null when cancelled. */
function askForm({ title, intro, fields, confirm = 'Save' }) {
  return new Promise(resolve => {
    const dlg = document.createElement('dialog');
    dlg.className = 'modal';
    const inputs = fields.map(f => {
      const req = f.required ? ' required' : '';
      const ph = ` placeholder="${esc(f.placeholder || '')}"`;
      const control = f.type === 'textarea' ? `<textarea name="${f.name}"${req}${ph}></textarea>`
        : f.type === 'select' ? `<select name="${f.name}"${req}>${f.options.map(o => `<option value="${esc(o.value)}">${esc(o.label)}</option>`).join('')}</select>`
        : `<input name="${f.name}"${req}${ph}>`;
      return `<label class="field"><span>${esc(f.label)}</span>${control}${f.hint ? `<small>${esc(f.hint)}</small>` : ''}</label>`;
    }).join('');
    dlg.innerHTML = `<form method="dialog" novalidate><h2>${esc(title)}</h2>${intro ? `<p class="muted">${esc(intro)}</p>` : ''}${inputs}<p class="form-error" role="alert"></p><div class="row"><button type="button" class="btn btn-ghost" data-cancel>Cancel</button><button class="btn btn-primary" type="submit">${esc(confirm)}</button></div></form>`;
    let result = null;
    dlg.querySelector('[data-cancel]').onclick = () => dlg.close();
    dlg.querySelector('form').onsubmit = e => {
      e.preventDefault();
      const data = Object.fromEntries(new FormData(e.target));
      const missing = fields.find(f => f.required && !String(data[f.name] || '').trim());
      if (missing) { dlg.querySelector('.form-error').textContent = missing.label + ' is required.'; return; }
      result = data; dlg.close();
    };
    dlg.addEventListener('close', () => { dlg.remove(); resolve(result); });
    document.body.append(dlg);
    dlg.showModal();
    dlg.querySelector('input,textarea,select')?.focus();
  });
}

/* ======================= complaint cards and lists ======================= */
function actionsFor(c) {
  const b = [`<button class="btn btn-ghost btn-sm" data-act="open" data-id="${c.id}">View details</button>`];
  if ((role === 'OFFICIAL' || role === 'ADMIN') && NEXT[c.status])
    b.push(`<button class="btn btn-dark btn-sm" data-act="advance" data-id="${c.id}" data-status="${c.status}">${NEXT_LABEL[c.status]}</button>`);
  if (role === 'ADMIN' && c.status === 'SUBMITTED')
    b.push(`<button class="btn btn-primary btn-sm" data-act="assign" data-id="${c.id}">Assign</button>`);
  if (role === 'CITIZEN' && c.status === 'RESOLVED')
    b.push(`<button class="btn btn-primary btn-sm" data-act="decide" data-id="${c.id}" data-status="VERIFIED">Confirm it's fixed</button>`,
      `<button class="btn btn-danger btn-sm" data-act="decide" data-id="${c.id}" data-status="REOPENED">Still broken</button>`);
  return b.join('');
}
function card(c) {
  const due = dueText(c);
  return `<article class="card">
    <div class="card-top"><span class="chip">${esc(titleCase(c.category))}</span><span class="chip pr-${esc(c.priority)}">${esc(titleCase(c.priority))}</span>${c.overdue ? '<span class="chip overdue">Overdue</span>' : ''}</div>
    <h3><button class="link" data-act="open" data-id="${c.id}">${esc(c.title)}</button></h3>
    <p class="muted small">${esc(c.location)}${c.ward ? ', ward ' + esc(c.ward) : ''}</p>
    ${tracker(c.status)}
    ${c.status === 'REOPENED' ? '<p class="reopen-note">Reopened: the citizen says it is not fixed.</p>' : ''}
    <div class="card-foot"><span class="muted small">${esc(due || 'Filed ' + fmtDate(c.createdAt))}</span><div class="actions">${actionsFor(c)}</div></div>
  </article>`;
}

/* shared list: search + status filter (+ optional quick tabs) */
function mountList({ items, emptyTitle, emptyText, emptyCta, tabs }) {
  const state_ = { q: '', status: 'ALL', tab: tabs ? tabs[0][0] : null };
  const root = document.createElement('div');
  root.innerHTML = `<div class="toolbar">
      ${tabs ? `<div class="tabs" role="group" aria-label="Quick filter">${tabs.map(([id, label]) => `<button class="tab" data-tab="${id}" aria-pressed="${id === state_.tab}">${label}</button>`).join('')}</div>` : ''}
      <input type="search" placeholder="Search by title or location" aria-label="Search complaints">
      <select aria-label="Filter by status"><option value="ALL">All statuses</option>${[...STAGES, 'REOPENED'].map(s => `<option value="${s}">${STATUS_LABEL[s]}</option>`).join('')}</select>
    </div><div class="grid" id="list"></div>`;
  const list = root.querySelector('#list');
  function paint() {
    const q = state_.q.toLowerCase();
    const rows = items.filter(c => (state_.status === 'ALL' || c.status === state_.status)
      && (!q || (c.title + ' ' + c.location).toLowerCase().includes(q))
      && (!tabs || tabs.find(t => t[0] === state_.tab)[2](c)));
    list.innerHTML = rows.length ? rows.map(card).join('')
      : `<div class="empty"><h3>${items.length ? 'No complaints match' : esc(emptyTitle)}</h3><p>${items.length ? 'Try a different search or filter.' : esc(emptyText)}</p>${!items.length && emptyCta ? emptyCta : ''}</div>`;
  }
  root.querySelector('input').oninput = e => { state_.q = e.target.value; paint(); };
  root.querySelector('select').onchange = e => { state_.status = e.target.value; paint(); };
  root.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => {
    state_.tab = b.dataset.tab;
    root.querySelectorAll('[data-tab]').forEach(x => x.setAttribute('aria-pressed', x === b));
    paint();
  });
  paint();
  return root;
}
const head = (title, sub, extra = '') => `<div class="page-head"><div><h2>${title}</h2><p>${sub}</p></div>${extra}</div>`;

/* ======================= views ======================= */
const views = {
  async complaints() {
    const items = await api('/complaints');
    view.innerHTML = head('My complaints', 'Everything you have reported and where it stands.', '<a class="btn btn-primary" href="#/report">Report an issue</a>');
    view.append(mountList({ items, emptyTitle: 'You have not reported anything yet', emptyText: 'Spotted a problem? Report it and follow it here.', emptyCta: '<a class="btn btn-primary" href="#/report">Report an issue</a>' }));
  },
  async desk() {
    const items = await api('/official/complaints');
    view.innerHTML = head('Department desk', 'Complaints routed to your department. Work the open ones first.');
    const open = c => c.status !== 'VERIFIED' && c.status !== 'RESOLVED';
    view.append(mountList({ items, emptyTitle: 'No complaints assigned', emptyText: 'New complaints for your department will show up here.',
      tabs: [['open', 'Needs action', open], ['overdue', 'Overdue', c => c.overdue && open(c)], ['all', 'Everything', () => true]] }));
  },
  async admin() {
    const [items, depts] = await Promise.all([api('/admin/complaints'), api('/admin/departments')]);
    departments = depts;
    view.innerHTML = head('Admin desk', 'Route complaints that could not be assigned automatically and manage departments.');
    const tabs = document.createElement('div');
    tabs.className = 'tabs'; tabs.style.marginBottom = '18px';
    tabs.innerHTML = `<button class="tab" data-panel="complaints" aria-pressed="true">Complaints</button><button class="tab" data-panel="departments" aria-pressed="false">Departments</button>`;
    const body = document.createElement('div');
    const show = p => {
      tabs.querySelectorAll('[data-panel]').forEach(b => b.setAttribute('aria-pressed', b.dataset.panel === p));
      body.replaceChildren(p === 'complaints'
        ? mountList({ items, emptyTitle: 'No complaints yet', emptyText: 'Complaints from citizens will appear here.',
            tabs: [['review', 'Needs assignment', c => c.status === 'SUBMITTED'], ['overdue', 'Overdue', c => c.overdue && c.status !== 'VERIFIED'], ['all', 'Everything', () => true]] })
        : departmentsPanel(depts));
    };
    tabs.onclick = e => { const b = e.target.closest('[data-panel]'); if (b) show(b.dataset.panel); };
    view.append(tabs, body);
    show('complaints');
  },
  async report() {
    view.innerHTML = head('Report an issue', 'Tell us what is wrong and where. You can add photos or video as evidence.') + `
      <div class="split">
        <form id="report" class="panel form" novalidate>
          <label class="field"><span>Short title</span><input name="title" maxlength="160" placeholder="e.g. Streetlight out on Park Road" required></label>
          <div class="form-row">
            <label class="field"><span>Category</span><select name="category">${CATEGORIES.map(c => `<option value="${c}">${titleCase(c)}</option>`).join('')}</select></label>
            <label class="field"><span>How urgent is it?</span><select name="priority">${PRIORITIES.map(([v, l]) => `<option value="${v}"${v === 'MEDIUM' ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
          </div>
          <div class="form-row">
            <label class="field"><span>Location</span><input name="location" placeholder="Street, landmark or area" required></label>
            <label class="field"><span>Ward <small>(optional)</small></span><input name="ward" placeholder="e.g. North"></label>
          </div>
          <label class="field"><span>What is the problem?</span><textarea name="description" placeholder="Describe what you see and how long it has been like this" required></textarea></label>
          <div class="field"><span>Photos or videos <small>(optional, up to ${MAX_FILES} files)</small></span>
            <input id="files" type="file" multiple accept="${FILE_TYPES.join(',')}">
            <small>Images up to 10 MB, videos up to 50 MB.</small>
            <ul class="files" id="file-list"></ul>
          </div>
          <p class="form-error" id="report-error" role="alert"></p>
          <button class="btn btn-primary btn-lg" type="submit" id="report-btn">Submit complaint</button>
        </form>
        <aside class="panel side">
          <h3>What happens next</h3>
          <ol><li>We route your complaint to the right department.</li><li>An official takes it on and updates the status.</li><li>You get an in-app message and an email at each step.</li><li>When it is marked resolved, you confirm the fix or reopen it.</li></ol>
        </aside>
      </div>`;
    initReportForm();
  }
};

function departmentsPanel(depts) {
  const root = document.createElement('div');
  root.className = 'split';
  root.innerHTML = `<section class="panel"><h3 style="margin-bottom:8px">Departments</h3>${depts.length ? depts.map(d => `<div class="dept"><strong>${esc(d.name)}</strong><span class="muted small">${esc(d.categories.split(',').map(s => titleCase(s.trim())).join(', '))}</span></div>`).join('') : '<p class="muted">No departments yet. Add the first one.</p>'}</section>
    <form class="panel form" id="dept-form" novalidate><h3>Add a department</h3>
      <label class="field"><span>Name</span><input name="name" required></label>
      <label class="field"><span>Categories</span><input name="categories" placeholder="ROADS, DRAINAGE" required><small>Comma-separated. Complaints in these categories are routed here.</small></label>
      <p class="form-error" role="alert"></p><button class="btn btn-dark" type="submit">Save department</button></form>`;
  root.querySelector('#dept-form').onsubmit = async e => {
    e.preventDefault();
    const f = e.target, d = Object.fromEntries(new FormData(f)), err = f.querySelector('.form-error');
    if (!d.name.trim() || !d.categories.trim()) { err.textContent = 'Enter a name and at least one category.'; return; }
    try { await api('/admin/departments', { method: 'POST', body: JSON.stringify({ name: d.name.trim(), categories: d.categories.trim() }) }); toast('Department saved', 'ok'); route(); }
    catch (x) { err.textContent = x.message; }
  };
  return root;
}

/* ======================= evidence (presigned S3 upload) ======================= */
const MAX_FILES = 5, MAX_IMAGE = 10 * 1048576, MAX_VIDEO = 50 * 1048576;
const FILE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/webm', 'video/quicktime'];
function fileProblem(f) {
  if (!FILE_TYPES.includes(f.type)) return 'unsupported file type';
  const max = f.type.startsWith('video/') ? MAX_VIDEO : MAX_IMAGE;
  return f.size > max ? 'too large (max ' + max / 1048576 + ' MB)' : null;
}
async function uploadOne(id, file) {
  const t = await api(`/complaints/${id}/media/presign`, { method: 'POST', body: JSON.stringify({ fileName: file.name, contentType: file.type, sizeBytes: file.size }) });
  const put = await fetch(t.uploadUrl, { method: 'PUT', headers: t.headers, body: file }); // straight to S3, no auth header
  if (!put.ok) throw Error('storage rejected the upload (HTTP ' + put.status + ')');
  return api(`/complaints/${id}/media/${t.mediaId}/confirm`, { method: 'POST' });
}
async function uploadAll(id, files, say) {
  const failed = [];
  for (const [i, f] of files.entries()) {
    say(`Uploading ${i + 1} of ${files.length}: ${f.name}…`);
    try { const p = fileProblem(f); if (p) throw Error(p); await uploadOne(id, f); } catch (e) { failed.push(`${f.name} (${e.message})`); }
  }
  return failed;
}
function mediaItem(m) {
  const u = esc(m.url), n = esc(m.fileName);
  return m.contentType.startsWith('video/')
    ? `<figure><video controls preload="metadata" src="${u}"></video><figcaption>${n}</figcaption></figure>`
    : `<figure><a href="${u}" target="_blank" rel="noopener"><img loading="lazy" src="${u}" alt="${n}"></a><figcaption>${n}</figcaption></figure>`;
}
async function loadMedia(id) {
  const box = $('#media'); if (!box) return;
  try { box.innerHTML = (await api(`/complaints/${id}/media`)).map(mediaItem).join('') || '<p class="muted small">No evidence attached.</p>'; }
  catch (e) { box.innerHTML = `<p class="muted small">Could not load evidence: ${esc(e.message)}</p>`; }
}

function initReportForm() {
  const form = $('#report'), input = $('#files'), list = $('#file-list'), err = $('#report-error'), btn = $('#report-btn');
  let files = [];
  const paint = () => {
    list.innerHTML = files.map((f, i) => { const p = fileProblem(f); return `<li><span>${esc(f.name)} · ${fmtSize(f.size)}${p ? ` <span class="bad">${esc(p)}</span>` : ''}</span><button type="button" class="btn btn-ghost btn-sm" data-remove="${i}" aria-label="Remove ${esc(f.name)}">Remove</button></li>`; }).join('');
  };
  input.onchange = () => { files = files.concat([...input.files]); input.value = ''; paint(); };
  list.onclick = e => { const b = e.target.closest('[data-remove]'); if (b) { files.splice(Number(b.dataset.remove), 1); paint(); } };
  form.onsubmit = async e => {
    e.preventDefault(); err.textContent = '';
    const d = Object.fromEntries(new FormData(form));
    if (!d.title.trim() || !d.location.trim() || !d.description.trim()) { err.textContent = 'Fill in the title, location and description.'; return; }
    if (files.length > MAX_FILES) { err.textContent = `Choose at most ${MAX_FILES} files.`; return; }
    const bad = files.find(f => fileProblem(f));
    if (bad) { err.textContent = `${bad.name}: ${fileProblem(bad)}. Remove it and try again.`; return; }
    btn.disabled = true; btn.textContent = 'Submitting…';
    try {
      const c = await api('/complaints', { method: 'POST', body: JSON.stringify({ title: d.title.trim(), description: d.description.trim(), category: d.category, priority: d.priority, location: d.location.trim(), ward: d.ward.trim() || null }) });
      // the complaint is saved first, so a failed upload never loses the report
      const failed = await uploadAll(c.id, files, m => { btn.textContent = m; });
      if (failed.length) toast('Complaint submitted, but these files failed: ' + failed.join('; ') + '. Open the complaint to retry.', 'error');
      else toast('Complaint submitted', 'ok');
      loadNotes();
      location.hash = '#/complaints';
    } catch (x) { err.textContent = x.message; btn.disabled = false; btn.textContent = 'Submit complaint'; }
  };
}

/* ======================= detail dialog ======================= */
async function openDetail(id) {
  const dlg = $('#detail');
  dlg.innerHTML = '<div class="dlg-body"><p class="loading">Loading…</p></div>';
  if (!dlg.open) dlg.showModal();
  try {
    const [c, h] = await Promise.all([api('/complaints/' + id), api(`/complaints/${id}/history`)]);
    const due = dueText(c);
    dlg.innerHTML = `
      <div class="dlg-head"><div><h2 id="detail-title">${esc(c.title)}</h2><p class="muted small">Filed ${fmtDate(c.createdAt)}</p></div><button class="btn btn-ghost btn-sm" data-act="close">Close</button></div>
      <div class="dlg-body">
        ${tracker(c.status)}
        <dl class="facts">
          <div><dt>Category</dt><dd>${esc(titleCase(c.category))}</dd></div>
          <div><dt>Priority</dt><dd>${esc(titleCase(c.priority))}</dd></div>
          <div><dt>Location</dt><dd>${esc(c.location)}${c.ward ? ', ward ' + esc(c.ward) : ''}</dd></div>
          <div><dt>Handling</dt><dd>${esc(ASSIGNMENT_LABEL[c.assignmentStatus] || titleCase(c.assignmentStatus))}</dd></div>
          ${due ? `<div><dt>Deadline</dt><dd${c.overdue ? ' style="color:var(--red)"' : ''}>${esc(due)}</dd></div>` : ''}
        </dl>
        <p>${esc(c.description)}</p>
        ${c.resolutionNotes ? `<div class="callout"><strong>Resolution</strong><br>${esc(c.resolutionNotes)}</div>` : ''}
        <section><h3 style="margin-bottom:10px">Evidence</h3><div class="media" id="media"><p class="muted small">Loading…</p></div>
          ${role === 'CITIZEN' ? `<div style="margin-top:12px;display:flex;gap:8px;flex-wrap:wrap;align-items:center"><input type="file" id="more-files" multiple accept="${FILE_TYPES.join(',')}" style="max-width:320px"><button class="btn btn-ghost btn-sm" data-act="more-evidence" data-id="${c.id}">Upload</button></div><p class="muted small" id="more-status"></p>` : ''}
        </section>
        <section><h3 style="margin-bottom:10px">Timeline</h3><ol class="timeline">${h.map(x => `<li><strong>${esc(STATUS_LABEL[x.toStatus] || x.toStatus)}</strong>${x.actor?.name ? ` <small>by ${esc(x.actor.name)}</small>` : ''}${x.note ? `<br>${esc(x.note)}` : ''}<br><small>${fmtDateTime(x.createdAt)}</small></li>`).join('')}</ol></section>
        <div class="actions">${actionsFor(c).replace(/<button class="btn btn-ghost btn-sm" data-act="open"[^>]*>View details<\/button>/, '')}</div>
      </div>`;
    loadMedia(id);
  } catch (e) {
    dlg.innerHTML = `<div class="dlg-body"><p class="notice error">${esc(e.message)}</p><button class="btn btn-ghost" data-act="close">Close</button></div>`;
  }
}

/* ======================= actions ======================= */
async function refresh(id) { await route(); if ($('#detail').open && id) openDetail(id); }
const actions = {
  open: b => openDetail(b.dataset.id),
  close: () => $('#detail').close(),
  retry: () => route(),
  signout: () => signOut(),
  async advance(b) {
    const id = b.dataset.id, next = NEXT[b.dataset.status], resolving = next === 'RESOLVED';
    const v = await askForm({ title: resolving ? 'Mark as resolved' : NEXT_LABEL[b.dataset.status],
      intro: resolving ? 'The citizen is asked to confirm the fix, so describe what was done.' : 'The citizen is notified of the new status.',
      fields: [{ name: 'note', type: 'textarea', label: resolving ? 'What was done?' : 'Progress note (optional)', required: resolving }], confirm: resolving ? 'Mark resolved' : 'Update status' });
    if (!v) return;
    try { await api(`/official/complaints/${id}/transition`, { method: 'POST', body: JSON.stringify({ status: next, note: v.note.trim() }) }); toast('Status updated', 'ok'); refresh(id); }
    catch (x) { toast(x.message, 'error'); }
  },
  async decide(b) {
    const id = b.dataset.id, status = b.dataset.status, reopen = status === 'REOPENED';
    const v = await askForm({ title: reopen ? 'Report that it is still broken' : 'Confirm the fix',
      intro: reopen ? 'The complaint goes back to the department.' : 'This closes the complaint.',
      fields: [{ name: 'note', type: 'textarea', label: reopen ? 'What is still wrong?' : 'Note (optional)', required: reopen }], confirm: reopen ? 'Reopen complaint' : 'Confirm fixed' });
    if (!v) return;
    try { await api(`/complaints/${id}/transition`, { method: 'POST', body: JSON.stringify({ status, note: v.note.trim() }) }); toast(reopen ? 'Complaint reopened' : 'Thanks. The complaint is closed.', 'ok'); refresh(id); }
    catch (x) { toast(x.message, 'error'); }
  },
  async assign(b) {
    const id = b.dataset.id;
    if (!departments) try { departments = await api('/admin/departments'); } catch (x) { return toast(x.message, 'error'); }
    if (!departments.length) return toast('Add a department first (Departments tab).', 'error');
    const v = await askForm({ title: 'Assign complaint', intro: 'Choose the department. Add an official only if you want a specific person.',
      fields: [{ name: 'departmentId', type: 'select', label: 'Department', required: true, options: departments.map(d => ({ value: d.id, label: d.name })) },
        { name: 'officialId', type: 'text', label: 'Official ID (optional)', hint: 'Leave empty to assign to the department only.' }], confirm: 'Assign' });
    if (!v) return;
    try { await api(`/admin/complaints/${id}/assign`, { method: 'POST', body: JSON.stringify({ departmentId: v.departmentId, officialId: v.officialId.trim() || null }) }); toast('Complaint assigned', 'ok'); refresh(id); }
    catch (x) { toast(x.message, 'error'); }
  },
  async 'more-evidence'(b) {
    const id = b.dataset.id, input = $('#more-files'), status = $('#more-status'), files = [...input.files];
    if (!files.length) { status.textContent = 'Choose at least one file.'; return; }
    if (files.length > MAX_FILES) { status.textContent = `Choose at most ${MAX_FILES} files.`; return; }
    b.disabled = true;
    const failed = await uploadAll(id, files, m => { status.textContent = m; });
    status.textContent = failed.length ? 'Failed: ' + failed.join('; ') : 'Uploaded.';
    input.value = ''; b.disabled = false; loadMedia(id);
  }
};

document.addEventListener('click', e => {
  const t = e.target.closest('[data-act]');
  if (t && actions[t.dataset.act]) { actions[t.dataset.act](t); return; }
  if (e.target.closest('#bell')) { toggleNotes($('#notes').hidden); return; }
  if (!e.target.closest('#notes')) toggleNotes(false);
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') toggleNotes(false); });
$('#detail').addEventListener('click', e => { if (e.target === $('#detail')) $('#detail').close(); }); // click on the backdrop

/* ======================= routing ======================= */
async function route() {
  if (!NAV.length) { failed('Your account has no dashboard.'); return; }
  const wanted = location.hash.replace(/^#\//, '');
  const name = NAV.some(n => n[0] === wanted) ? wanted : DEFAULT_ROUTE;
  markNav(name);
  document.title = NAV.find(n => n[0] === name)[1] + ' · CivicTrack';
  loading();
  try { await views[name](); } catch (e) { failed(e.message); }
}
if (isSignedIn()) {
  window.addEventListener('hashchange', route);
  renderHeader();
  route();
  loadNotes();
  setInterval(loadNotes, 60000);
}