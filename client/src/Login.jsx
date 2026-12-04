import { useEffect, useState } from 'react';
import { api } from './api.js';
import { ViewProvider } from './view.jsx';

/**
 * Online, Learning Studio is only shown after logging in (Mohammad or Fariha). On your PC there is
 * no login: /api/me answers login_required: false and the app opens straight away.
 */
export default function LoginGate({ children }) {
  const [state, setState] = useState({ checked: false, name: null, required: false });
  const [form, setForm] = useState({ name: '', password: '' });
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api
      .get('/me')
      .then((me) => setState({ checked: true, name: me.name, required: me.login_required }))
      .catch((err) => setState({ checked: true, name: null, required: err.status === 401 }));
    const onExpired = () => setState((s) => ({ ...s, name: null, required: true }));
    window.addEventListener('ls-login-required', onExpired);
    return () => window.removeEventListener('ls-login-required', onExpired);
  }, []);

  if (!state.checked) return null;
  if (!state.required || state.name) return <ViewProvider user={state.name}>{children}</ViewProvider>;

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const me = await api.post('/login', form);
      setForm({ name: '', password: '' });
      setState({ checked: true, name: me.name, required: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const column = { display: 'flex', flexDirection: 'column', gap: 6 };
  const input = { width: '100%', boxSizing: 'border-box', padding: '8px 10px', fontSize: '1rem' };
  return (
    <main className="login" style={{ padding: '0 16px' }}>
      <form className="card" onSubmit={submit} style={{ ...column, gap: 14, maxWidth: 360, margin: '12vh auto', padding: 24 }}>
        <h1 style={{ margin: 0, fontSize: '1.3rem' }}>Learning Studio</h1>
        <p className="faint" style={{ margin: 0 }}>Log in with your name (Mohammad or Fariha) and password.</p>
        <label style={column}>
          Name
          <input style={input} autoComplete="off" placeholder="Mohammad or Fariha" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
        </label>
        <label style={column}>
          Password
          <input style={input} type="password" autoComplete="current-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required />
        </label>
        {error && <p role="alert" style={{ color: 'var(--bad, #c0392b)', margin: 0 }}>{error}</p>}
        <button className="btn primary" type="submit" disabled={busy}>
          {busy ? 'Logging in…' : 'Log in'}
        </button>
      </form>
    </main>
  );
}
