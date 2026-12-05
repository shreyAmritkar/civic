import { useState } from 'react';
import { useFetch } from '../hooks.js';
import { useToast } from '../context.jsx';
import { api, post } from '../lib.js';

export default function Account() {
  const toast = useToast();
  const info = useFetch(() => api('/account'), []);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault(); setError('');
    const form = e.target;
    const d = Object.fromEntries(new FormData(form));
    if (d.newPassword.length < 6) return setError('Use a password with at least 6 characters.');
    if (d.newPassword !== d.confirm) return setError('The two passwords do not match.');
    setBusy(true);
    try {
      await post('/account/password', { currentPassword: d.currentPassword || null, newPassword: d.newPassword });
      toast(info.data.hasPassword ? 'Password changed' : 'Password set. You can now sign in with email and password too.', 'ok');
      form.reset();
      info.reload();                      // hasPassword is now true, so the form switches to "change"
    } catch (x) { setError(x.message); }
    finally { setBusy(false); }
  }

  if (info.loading) return <p className="loading">Loading…</p>;
  if (info.error) return <div className="notice error">{info.error} <button className="btn btn-ghost btn-sm" onClick={info.reload}>Try again</button></div>;

  const { email, provider, hasPassword } = info.data;
  const method = provider === 'GOOGLE' ? (hasPassword ? 'Google and password' : 'Google only') : 'Email and password';

  return (
    <>
      <div className="page-head"><div><h2>Account</h2><p>{email} · Sign-in: {method}</p></div></div>
      <form className="panel form" style={{ maxWidth: 480 }} onSubmit={submit} noValidate>
        <h3>{hasPassword ? 'Change password' : 'Set a password'}</h3>
        {!hasPassword && <p className="muted small">You currently sign in with Google. Set a password to also sign in with your email.</p>}
        {hasPassword && <label className="field"><span>Current password</span><input name="currentPassword" type="password" autoComplete="current-password" required /></label>}
        <label className="field"><span>New password</span><input name="newPassword" type="password" autoComplete="new-password" required /><small>At least 6 characters.</small></label>
        <label className="field"><span>Confirm new password</span><input name="confirm" type="password" autoComplete="new-password" required /></label>
        <p className="form-error" role="alert">{error}</p>
        <button className="btn btn-primary" type="submit" disabled={busy}>{busy ? 'Saving…' : hasPassword ? 'Change password' : 'Set password'}</button>
      </form>
    </>
  );
}