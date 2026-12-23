import http from 'k6/http';
import { check, sleep } from 'k6';

const BASE = __ENV.BASE || 'http://localhost:8080';
const PASSWORD = 'Civic@123';
const CITIZENS = ['asha', 'rohan', 'meera'].map(n => `${n}@civictrack.test`);
const OFFICIALS = ['ravi.roads', 'priya.water', 'sunil.waste', 'anita.power'].map(n => `${n}@civictrack.test`);
const CATEGORIES = ['ROADS', 'WASTE', 'WATER', 'STREETLIGHTS', 'DRAINAGE', 'OTHER'];
const JSON_H = { 'Content-Type': 'application/json' };

const SCALE = Number(__ENV.SCALE || 2);
const ramp = (peak, exec) => ({
  executor: 'ramping-vus', startVUs: 0, exec,
  stages: [{ duration: '1m', target: peak * SCALE }, { duration: '3m', target: peak * SCALE }, { duration: '1m', target: 0 }],
});

export const options = {
  scenarios: {
    browse: ramp(100, 'citizenBrowse'),   // 100 citizens reading
    report: ramp(10, 'citizenReport'),    // 10 citizens filing complaints
    work: ramp(20, 'officialWork'),       // 20 officials working
  },
  thresholds: {
    http_req_failed: ['rate<0.01'],

    'http_req_duration{kind:read}': ['p(95)<500'],

    'http_req_duration{kind:write}': ['p(95)<1000'],

    'http_req_duration{endpoint:complaint_list}': ['p(95)<500'],
    'http_req_duration{endpoint:complaint_detail}': ['p(95)<500'],
    'http_req_duration{endpoint:complaint_history}': ['p(95)<500'],
    'http_req_duration{endpoint:notifications}': ['p(95)<500'],
    'http_req_duration{endpoint:official_desk}': ['p(95)<500']
  },
};

let token;   // each virtual user logs in once, then reuses its token (the test lasts 5 min, under the 15 min expiry)
function headers(email) {
  if (!token) {
    const r = http.post(`${BASE}/api/auth/login`, JSON.stringify({ email, password: PASSWORD }),
      { headers: JSON_H, tags: { kind: 'login' } });
    check(r, { 'login ok': x => x.status === 200 });
    token = r.json('token');
  }
  return { ...JSON_H, Authorization: `Bearer ${token}` };
}
const pick = a => a[Math.floor(Math.random() * a.length)];


export function citizenBrowse() {
  const h = headers(CITIZENS[__VU % CITIZENS.length]);

  // Complaint listing
  const list = http.get(`${BASE}/api/complaints`, {
    headers: h,
    tags: {
      kind: 'read',
      endpoint: 'complaint_list'
    }
  });

  check(list, { 'list ok': r => r.status === 200 });

  const items = list.status === 200 ? list.json() : [];

  if (items.length) {
    const c = pick(items);

    // Complaint details
    const detail = http.get(
      `${BASE}/api/complaints/${c.id}`,
      {
        headers: h,
        tags: {
          kind: 'read',
          endpoint: 'complaint_detail'
        }
      }
    );

    check(detail, { 'detail ok': r => r.status === 200 });

    // Complaint history
    const history = http.get(
      `${BASE}/api/complaints/${c.id}/history`,
      {
        headers: h,
        tags: {
          kind: 'read',
          endpoint: 'complaint_history'
        }
      }
    );

    check(history, { 'history ok': r => r.status === 200 });
  }

  // Notifications
  const notifications = http.get(
    `${BASE}/api/complaints/notifications`,
    {
      headers: h,
      tags: {
        kind: 'read',
        endpoint: 'notifications'
      }
    }
  );

  check(notifications, {
    'notifications ok': r => r.status === 200
  });

  sleep(Math.random() * 3 + 2);
}


export function citizenReport() {
  const h = headers(CITIZENS[__VU % CITIZENS.length]);
  const body = { title: `Load test ${__VU}-${__ITER}`, description: 'Created by k6', category: pick(CATEGORIES),
    priority: 'MEDIUM', location: 'Test Road', ward: null };
  const r = http.post(`${BASE}/api/complaints`, JSON.stringify(body), { headers: h, tags: { kind: 'write' } });
  check(r, { 'create ok': x => x.status === 200 || x.status === 201 });
  sleep(5 + Math.random() * 10);
}

export function officialWork() {
  const h = headers(OFFICIALS[__VU % OFFICIALS.length]);
  const list = http.get(`${BASE}/api/official/complaints`, { headers: h, tags: { kind: 'read' , endpoint: 'official_desk'} });
  check(list, { 'desk ok': r => r.status === 200 });
  const todo = list.status === 200 ? list.json().find(c => c.status === 'ASSIGNED') : null;
  if (todo && Math.random() < 0.3) {
    const r = http.post(`${BASE}/api/official/complaints/${todo.id}/transition`,
      JSON.stringify({ status: 'IN_PROGRESS', note: '' }),
      { headers: h, tags: { kind: 'write' , endpoint: 'official_transition'}, responseCallback: http.expectedStatuses(200, 400, 409) });
    check(r, { 'transition ok': x => [200, 400, 409].includes(x.status) });   // another VU may move it first
  }
  sleep(Math.random() * 3 + 3);
}