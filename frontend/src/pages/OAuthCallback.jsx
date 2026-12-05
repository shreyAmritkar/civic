import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context.jsx';
import { refreshSession } from '../lib.js';

/* Google sent the browser back here. The backend already set the refresh cookie,
   so we only need to swap it for an access token. */
export default function OAuthCallback() {
  const { signIn } = useAuth();
  const navigate = useNavigate();
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;      // StrictMode runs effects twice in development
    started.current = true;
    refreshSession()
      .then(d => { signIn(d); navigate('/app', { replace: true }); })
      .catch(() => navigate('/login?reason=oauth', { replace: true }));
  }, []);

  return <p className="loading">Signing you in…</p>;
}