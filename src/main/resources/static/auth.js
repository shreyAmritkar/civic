'use strict';
/* Login and sign-up pages (common.js is loaded first) */
if (isSignedIn()) location.replace('/app.html');

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
function showError(msg) { $('#form-error').textContent = msg || ''; }

$$('.pw button').forEach(b => b.onclick = () => {
  const input = b.parentElement.querySelector('input');
  const show = input.type === 'password';
  input.type = show ? 'text' : 'password';
  b.textContent = show ? 'Hide' : 'Show';
  b.setAttribute('aria-pressed', show);
});

const reason = new URLSearchParams(location.search).get('reason');
if (reason === 'expired' && $('#notice')) {
  $('#notice').textContent = 'Your session expired. Please sign in again.';
  $('#notice').hidden = false;
}

async function submit(e, path, build, validate) {
  e.preventDefault();
  showError('');
  const form = e.target, data = Object.fromEntries(new FormData(form));
  const problem = validate(data);
  if (problem) return showError(problem);
  const btn = form.querySelector('button[type=submit]'), label = btn.textContent;
  btn.disabled = true; btn.textContent = 'Please wait…';
  try {
    signIn(await api(path, { method: 'POST', body: JSON.stringify(build(data)) }));
    location.href = '/app.html';
  } catch (x) {
    showError(x.message);
    btn.disabled = false; btn.textContent = label;
  }
}

const login = $('#login');
if (login) login.onsubmit = e => submit(e, '/auth/login',
  d => ({ email: d.email.trim(), password: d.password }),
  d => !EMAIL.test(d.email.trim()) ? 'Enter a valid email address.' : !d.password ? 'Enter your password.' : '');

const signup = $('#signup');
if (signup) signup.onsubmit = e => submit(e, '/auth/register',
  d => ({ name: d.name.trim(), email: d.email.trim(), password: d.password }),
  d => !d.name.trim() ? 'Enter your full name.'
    : !EMAIL.test(d.email.trim()) ? 'Enter a valid email address.'
    : d.password.length < 6 ? 'Use a password with at least 6 characters.'
    : d.password !== d.confirm ? 'The two passwords do not match.' : '');