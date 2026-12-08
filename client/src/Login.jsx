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

  const STEPS = [
    ['Record', 'Hearsay records the lesson.'],
    ['Translate', 'Claude turns the Urdu into English.'],
    ['Analyse', 'Claude checks it against the 12-week course.'],
    ['Fill in', 'progress, feedback and homework update themselves.'],
  ];
  return (
    <main className="login-wrap">
      <section className="login-story">
        <div className="brand" style={{ padding: 0 }}>
          <span className="brand-mark" aria-hidden="true">LS</span>
          <span className="brand-name">Learning Studio</span>
        </div>
        <h1>Record a lesson. It fills itself in.</h1>
        <p>Learning Studio turns recorded tutoring lessons, in Urdu and English, into progress, feedback and homework for the learner and the tutor.</p>
        <ol className="login-steps">
          {STEPS.map(([t, d], i) => (
            <li key={t}>
              <span className="n">{i + 1}</span>
              <span>
                <strong>{t}:</strong> {d}
              </span>
            </li>
          ))}
        </ol>
      </section>
      <section className="login-form">
        <form onSubmit={submit}>
          <div>
            <h2>Log in</h2>
            <p className="sub" style={{ margin: '4px 0 0' }}>Use your name and password.</p>
          </div>
          <label className="field">
            Name
            <input type="text" autoComplete="off" placeholder="Your name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
          </label>
          <label className="field">
            Password
            <input type="password" autoComplete="current-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required />
          </label>
          {error && <p role="alert" className="error" style={{ margin: 0 }}>{error}</p>}
          <button className="btn primary" type="submit" disabled={busy}>
            {busy ? 'Logging in…' : 'Log in'}
          </button>
          <p className="caption" style={{ margin: 0, textAlign: 'center' }}>Private to the learner and the tutor.</p>
        </form>
      </section>
    </main>
  );
}
