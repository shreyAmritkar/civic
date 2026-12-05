import { useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { SiteHeader, SiteFooter } from '../ui.jsx';
import { useAuth } from '../context.jsx';
import { post, API } from '../lib.js';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function PasswordField({ name, autoComplete, minLength }) {
  const [show, setShow] = useState(false);
  return (
    <span className="pw">
      <input name={name} type={show ? 'text' : 'password'} autoComplete={autoComplete} minLength={minLength} required />
      <button type="button" aria-pressed={show} onClick={() => setShow(s => !s)}>{show ? 'Hide' : 'Show'}</button>
    </span>
  );
}

/* One component serves both pages: mode is "login" or "signup" */
export default function Auth({ mode }) {
  const { user, signIn } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const isLogin = mode === 'login';

  if (user) return <Navigate to="/app" replace />;

  function validate(d) {
    if (!isLogin && !d.name.trim()) return 'Enter your full name.';
    if (!EMAIL.test(d.email.trim())) return 'Enter a valid email address.';
    if (isLogin) return d.password ? '' : 'Enter your password.';
    if (d.password.length < 6) return 'Use a password with at least 6 characters.';
    return d.password !== d.confirm ? 'The two passwords do not match.' : '';
  }

  async function onSubmit(e) {
    e.preventDefault();
    setError('');
    const d = Object.fromEntries(new FormData(e.target));
    const problem = validate(d);
    if (problem) return setError(problem);
    setBusy(true);
    try {
      const body = isLogin ? { email: d.email.trim(), password: d.password } : { name: d.name.trim(), email: d.email.trim(), password: d.password };
      signIn(await post(isLogin ? '/auth/login' : '/auth/register', body));
      navigate('/app');
    } catch (x) { setError(x.message); setBusy(false); }
  }

  return (
    <>
      <SiteHeader />
      <main className="auth">
        <div className="wrap">
          <div className="auth-side">
            {isLogin ? <>
              <h1>Welcome back</h1>
              <p>Sign in to see where your complaints stand, or to work the complaints assigned to you.</p>
            </> : <>
              <h1>Report an issue in a few minutes</h1>
              <p>A citizen account lets you file complaints and follow each one until it is fixed.</p>
              <ul>
                <li>Add photos or short videos as evidence.</li>
                <li>See who is handling your complaint and when it is due.</li>
                <li>Get an email and an in-app message at every step.</li>
                <li>Confirm the fix yourself before the complaint closes.</li>
              </ul>
            </>}
          </div>
          <section className="panel" aria-labelledby="t">
            <h2 id="t">{isLogin ? 'Log in' : 'Create your account'}</h2>
            <p className="muted" style={{ marginBottom: 18 }}>{isLogin ? 'Use the email and password you registered with.' : 'It is free and takes under a minute.'}</p>
            {isLogin && params.get('reason') === 'expired' && <p className="notice">Your session expired. Please sign in again.</p>}
            {isLogin && params.get('reason') === 'oauth' && <p className="notice error">Google sign-in did not complete. Please try again or use your email and password.</p>}
            <form className="form" onSubmit={onSubmit} noValidate>
              {!isLogin && <label className="field"><span>Full name</span><input name="name" autoComplete="name" required /></label>}
              <label className="field"><span>Email</span><input name="email" type="email" autoComplete="email" required /></label>
              <label className="field"><span>Password</span>
                <PasswordField name="password" autoComplete={isLogin ? 'current-password' : 'new-password'} minLength={isLogin ? undefined : 6} />
                {!isLogin && <small>At least 6 characters.</small>}
              </label>
              {!isLogin && <label className="field"><span>Confirm password</span><input name="confirm" type="password" autoComplete="new-password" required /></label>}
              <p className="form-error" role="alert">{error}</p>
              <button className="btn btn-primary btn-lg" type="submit" disabled={busy}>{busy ? 'Please wait…' : isLogin ? 'Log in' : 'Create account'}</button>
            </form>
            <p className="muted small" style={{ textAlign: 'center', margin: '16px 0' }}>or</p>
            <a className="btn btn-ghost btn-lg" style={{ width: '100%' }} href={API + '/oauth2/authorization/google'}>Continue with Google</a>
            <p className="alt">
              {isLogin ? <>New to CivicTrack? <Link to="/signup">Create an account</Link></> : <>Already registered? <Link to="/login">Log in</Link></>}
            </p>
          </section>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
