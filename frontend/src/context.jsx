import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { store, setAccessToken, refreshSession, logoutRequest } from './lib.js';

/* ---------- who is signed in ---------- */
const AuthCtx = createContext(null);
export const useAuth = () => useContext(AuthCtx);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);

  // On every page load the access token is gone, so ask the refresh cookie for a new one.
  useEffect(() => {
    if (!store.get('hasSession')) { setReady(true); return; }
    refreshSession()
      .then(d => setUser({ name: d.name, role: d.role }))
      .catch(() => store.del('hasSession'))
      .finally(() => setReady(true));
  }, []);

  const signIn = res => {
    setAccessToken(res.token);
    store.set('hasSession', '1');
    setUser({ name: res.name, role: res.role });
  };
  const signOut = async () => {
    await logoutRequest();
    store.del('hasSession');
    setUser(null);
  };

  // Wait until we know whether the cookie restored a session, so a reload doesn't bounce you to /login.
  if (!ready) return <p className="loading">Loading…</p>;
  return <AuthCtx.Provider value={{ user, signIn, signOut }}>{children}</AuthCtx.Provider>;
}

/* ---------- toasts ---------- */
const ToastCtx = createContext(() => { });
export const useToast = () => useContext(ToastCtx);

export function ToastProvider({ children }) {
  const [items, setItems] = useState([]);
  const toast = useCallback((msg, kind = 'info') => {
    const id = Math.random();
    setItems(list => [...list, { id, msg, kind }]);
    setTimeout(() => setItems(list => list.filter(t => t.id !== id)), 5000);
  }, []);
  return (
    <ToastCtx.Provider value={toast}>
      {children}
      <div id="toasts" role="status" aria-live="polite">
        {items.map(t => <div key={t.id} className={'toast ' + t.kind}>{t.msg}</div>)}
      </div>
    </ToastCtx.Provider>
  );
}