/* Plain helpers: storage, API calls, formatting, constants. No React in here. */
export const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { } },
  del(k) { try { localStorage.removeItem(k); } catch { } }
};

export const API = import.meta.env.VITE_API_URL ?? '';
const XHR = { 'X-Requested-With': 'fetch' };

/* Access token lives only in memory. A reload clears it; AuthProvider restores it from the refresh cookie. */
let accessToken = null;
export const setAccessToken = t => { accessToken = t; };

function send(path, opt = {}) {
  const headers = { 'Content-Type': 'application/json', ...(accessToken ? { Authorization: 'Bearer ' + accessToken } : {}), ...(opt.headers || {}) };
  return fetch(API + '/api' + path, { ...opt, headers, credentials: 'include' });
}

/* One refresh at a time: parallel callers share the same request. */
let refreshing = null;
export function refreshSession() {
  refreshing ??= fetch(API + '/api/auth/refresh', { method: 'POST', credentials: 'include', headers: XHR })
    .then(async r => { if (!r.ok) throw Error('expired'); const d = await r.json(); accessToken = d.token; return d; })
    .finally(() => { refreshing = null; });
  return refreshing;
}

export async function logoutRequest() {
  try { await fetch(API + '/api/auth/logout', { method: 'POST', credentials: 'include', headers: XHR }); } catch { }
  accessToken = null;
}

function expire() {
  accessToken = null;
  store.del('hasSession');
  window.location.href = '/login?reason=expired';
  throw Error('Your session has expired. Please sign in again.');
}
// Spring answers an expired or invalid access token with an empty 403
const looksExpired = (r, data) => r.status === 401 || (r.status === 403 && !data.error);

export async function api(path, opt = {}) {
  const isAuth = path.startsWith('/auth/');
  let r = await send(path, opt);
  let data = await r.json().catch(() => ({}));
  if (!r.ok && !isAuth && accessToken && looksExpired(r, data)) {
    try { await refreshSession(); } catch { expire(); }
    r = await send(path, opt);                       // retry once with the new access token
    data = await r.json().catch(() => ({}));
    if (r.status === 401) expire();
  }
  if (!r.ok) {
    const msg = data.error && data.error !== 'Bad Request' ? data.error : (r.status === 400 ? 'Please check the details you entered.' : 'Something went wrong. Please try again.');
    throw Error(msg);
  }
  return data;
}
export const post = (path, body) => api(path, { method: 'POST', body: body === undefined ? undefined : JSON.stringify(body) });

/* ---------- constants ---------- */
export const STAGES = ['SUBMITTED', 'ASSIGNED', 'IN_PROGRESS', 'RESOLVED', 'VERIFIED'];
export const STATUS_LABEL = { SUBMITTED: 'Submitted', ASSIGNED: 'Assigned', IN_PROGRESS: 'In progress', RESOLVED: 'Resolved', VERIFIED: 'Verified', REOPENED: 'Reopened' };
export const NAV = {
  CITIZEN: [['complaints', 'My complaints'], ['report', 'Report an issue']],
  OFFICIAL: [['desk', 'Department desk']],
  ADMIN: [['admin', 'Admin desk']]
};
export const ROLE_LABEL = { CITIZEN: 'Citizen', OFFICIAL: 'Official', ADMIN: 'Admin' };
export const CATEGORIES = ['ROADS', 'WASTE', 'WATER', 'STREETLIGHTS', 'DRAINAGE', 'OTHER'];
export const PRIORITIES = [['LOW', 'Low: not urgent'], ['MEDIUM', 'Medium: needs attention'], ['HIGH', 'High: affects many people'], ['URGENT', 'Urgent: safety risk']];
export const NEXT = { ASSIGNED: 'IN_PROGRESS', IN_PROGRESS: 'RESOLVED', REOPENED: 'IN_PROGRESS' };
export const NEXT_LABEL = { ASSIGNED: 'Start work', IN_PROGRESS: 'Mark resolved', REOPENED: 'Resume work' };
export const ASSIGNMENT_LABEL = { PENDING_REVIEW: 'Waiting for admin review', AUTO_ASSIGNED: 'Assigned automatically', MANUALLY_ASSIGNED: 'Assigned by an admin' };

export const MAX_FILES = 5, MAX_IMAGE = 10 * 1048576, MAX_VIDEO = 50 * 1048576;
export const FILE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/webm', 'video/quicktime'];

/* ---------- formatting ---------- */
export const titleCase = s => String(s || '').toLowerCase().replace(/_/g, ' ').replace(/^\w/, c => c.toUpperCase());
export const fmtDate = iso => iso ? new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '';
export const fmtDateTime = iso => iso ? new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '';
export const fmtSize = b => b >= 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB';
export const initials = n => String(n || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join('');

export function dueText(c) {
  if (!c.slaDeadline || c.status === 'RESOLVED' || c.status === 'VERIFIED') return null;
  const ms = new Date(c.slaDeadline) - Date.now(), h = Math.abs(ms) / 36e5;
  const span = h >= 48 ? Math.floor(h / 24) + ' days' : Math.max(1, Math.round(h)) + ' hours';
  return ms < 0 ? 'Overdue by ' + span : 'Due in ' + span;
}

export function fileProblem(f) {
  if (!FILE_TYPES.includes(f.type)) return 'unsupported file type';
  const max = f.type.startsWith('video/') ? MAX_VIDEO : MAX_IMAGE;
  return f.size > max ? 'too large (max ' + max / 1048576 + ' MB)' : null;
}

/* presigned S3 upload: ask the API for a URL, PUT the file straight to S3, then confirm */
async function uploadOne(id, file) {
  const t = await post(`/complaints/${id}/media/presign`, { fileName: file.name, contentType: file.type, sizeBytes: file.size });
  const put = await fetch(t.uploadUrl, { method: 'PUT', headers: t.headers, body: file });
  if (!put.ok) throw Error('storage rejected the upload (HTTP ' + put.status + ')');
  return post(`/complaints/${id}/media/${t.mediaId}/confirm`);
}
export async function uploadAll(id, files, say) {
  const failed = [];
  for (const [i, f] of files.entries()) {
    say(`Uploading ${i + 1} of ${files.length}: ${f.name}…`);
    try { const p = fileProblem(f); if (p) throw Error(p); await uploadOne(id, f); } catch (e) { failed.push(`${f.name} (${e.message})`); }
  }
  return failed;
}
