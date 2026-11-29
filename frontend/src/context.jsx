import { createContext, useCallback, useContext, useState } from 'react';
import { store } from './lib.js';

/* ---------- who is signed in ---------- */
const AuthCtx = createContext(null);
export const useAuth = () => useContext(AuthCtx);

function readUser() { try { return JSON.parse(store.get('user') || 'null'); } catch { return null; } }

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => (store.get('token') ? readUser() : null));
  const signIn = res => {
    store.set('token', res.token);
    const u = { name: res.name, role: res.role };
    store.set('user', JSON.stringify(u));
    setUser(u);
  };
  const signOut = () => { store.del('token'); store.del('user'); setUser(null); };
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
