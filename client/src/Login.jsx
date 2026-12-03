import { useEffect, useState } from 'react';
import { api } from './api.js';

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
  if (!state.required || state.name) return children;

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

  return (
    <main className="login">
      <form className="card stack" onSubmit={submit} style={{ maxWidth: 340, margin: '12vh auto', padding: 24 }}>
        <h1 style={{ margin: 0, fontSize: '1.3rem' }}>Learning Studio</h1>
        <p className="faint" style={{ margin: 0 }}>Log in to see the lessons.</p>
        <label className="stack" style={{ gap: 4 }}>
          Name
          <input autoComplete="username" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
        </label>
        <label className="stack" style={{ gap: 4 }}>
          Password
          <input type="password" autoComplete="current-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required />
        </label>
        {error && <p role="alert" style={{ color: 'var(--bad, #c0392b)', margin: 0 }}>{error}</p>}
        <button className="btn primary" type="submit" disabled={busy}>
          {busy ? 'Logging in…' : 'Log in'}
        </button>
      </form>
    </main>
  );
}
