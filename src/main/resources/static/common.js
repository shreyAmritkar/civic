'use strict';
/* Shared helpers: session, API calls, formatting, toasts, header/footer for public pages */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const store = {
  get(k) { try { return localStorage.getItem(k) } catch { return null } },
  set(k, v) { try { localStorage.setItem(k, v) } catch { } },
  del(k) { try { localStorage.removeItem(k) } catch { } }
};
const state = { token: store.get('token'), user: readUser() };
function readUser() { try { return JSON.parse(store.get('user') || 'null') } catch { return null } }
const isSignedIn = () => !!(state.token && state.user);

function esc(v) {
  return String(v ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
}

async function api(path, opt = {}) {
  const headers = { 'Content-Type': 'application/json', ...(state.token ? { Authorization: 'Bearer ' + state.token } : {}), ...(opt.headers || {}) };
  const r = await fetch('/api' + path, { ...opt, headers });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) {
    // Spring answers an expired or invalid token with an empty 403
    if (state.token && !path.startsWith('/auth/') && (r.status === 401 || (r.status === 403 && !data.error))) {
      signOut('expired');
      throw Error('Your session has expired. Please sign in again.');
    }
    const msg = data.error && data.error !== 'Bad Request' ? data.error : (r.status === 400 ? 'Please check the details you entered.' : 'Something went wrong. Please try again.');
    throw Error(msg);
  }
  return data;
}

function signIn(res) {
  state.token = res.token;
  state.user = { name: res.name, role: res.role };
  store.set('token', res.token);
  store.set('user', JSON.stringify(state.user));
}
function signOut(reason) {
  store.del('token'); store.del('user');
  state.token = null; state.user = null;
  location.href = '/login.html' + (reason ? '?reason=' + reason : '');
}

/* ---------- formatting ---------- */
const STAGES = ['SUBMITTED', 'ASSIGNED', 'IN_PROGRESS', 'RESOLVED', 'VERIFIED'];
const STATUS_LABEL = { SUBMITTED: 'Submitted', ASSIGNED: 'Assigned', IN_PROGRESS: 'In progress', RESOLVED: 'Resolved', VERIFIED: 'Verified', REOPENED: 'Reopened' };
const titleCase = s => String(s || '').toLowerCase().replace(/_/g, ' ').replace(/^\w/, c => c.toUpperCase());
const fmtDate = iso => iso ? new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '';
const fmtDateTime = iso => iso ? new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '';
const fmtSize = b => b >= 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB';
const initials = n => String(n || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join('');

function dueText(c) {
  if (!c.slaDeadline || c.status === 'RESOLVED' || c.status === 'VERIFIED') return null;
  const ms = new Date(c.slaDeadline) - Date.now(), h = Math.abs(ms) / 36e5;
  const span = h >= 48 ? Math.floor(h / 24) + ' days' : Math.max(1, Math.round(h)) + ' hours';
  return ms < 0 ? 'Overdue by ' + span : 'Due in ' + span;
}

/* five-stop progress line; REOPENED sits at "In progress" in red */
function tracker(status) {
  const reopened = status === 'REOPENED';
  const at = reopened ? 2 : STAGES.indexOf(status);
  const cls = reopened ? ' reopened' : status === 'VERIFIED' ? ' verified' : '';
  const items = STAGES.map((s, i) => `<li class="${i < at ? 'done' : i === at ? 'current' : ''}"${i === at ? ' aria-current="step"' : ''}>${STATUS_LABEL[s]}</li>`).join('');
  return `<ol class="tracker${cls}" aria-label="Progress: ${STATUS_LABEL[status] || status}">${items}</ol>`;
}

function toast(msg, kind = 'info') {
  let box = $('#toasts');
  if (!box) {
    box = document.createElement('div');
    box.id = 'toasts'; box.setAttribute('role', 'status'); box.setAttribute('aria-live', 'polite');
    document.body.append(box);
  }
  const t = document.createElement('div');
  t.className = 'toast ' + kind; t.textContent = msg;
  box.append(t);
  setTimeout(() => t.remove(), 5000);
}

/* ---------- header and footer for the public pages ---------- */
const BRAND = `<svg viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="8" fill="#ffc400"/><path d="M7 23 L13 15 L18 19 L25 9" fill="none" stroke="#1b2430" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><circle cx="25" cy="9" r="3" fill="#1b2430"/></svg>`;

function renderChrome() {
  const here = location.pathname;
  const h = $('#site-header');
  if (h) {
    const links = isSignedIn()
      ? `<a class="btn btn-dark btn-sm" href="/app.html">Open dashboard</a>`
      : `<a class="btn btn-ghost btn-sm" href="/login.html"${here.endsWith('login.html') ? ' aria-current="page"' : ''}>Log in</a><a class="btn btn-primary btn-sm" href="/signup.html">Sign up</a>`;
    h.className = 'site-header';
    h.innerHTML = `<div class="bar"><a class="brand" href="/">${BRAND}<span>CivicTrack</span></a><div class="bar-end">${links}</div></div>`;
  }
  const f = $('#site-footer');
  if (f) {
    f.className = 'site-footer';
    f.innerHTML = `<div class="wrap"><span>CivicTrack: report community issues and follow them until they are fixed.</span><span>College project</span></div>`;
  }
}
document.addEventListener('DOMContentLoaded', renderChrome);