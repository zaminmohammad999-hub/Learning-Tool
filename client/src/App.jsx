import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { Navigate, NavLink, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { api } from './api.js';
import Overview from './pages/Overview.jsx';
import Curriculum from './pages/Curriculum.jsx';
import Schedule from './pages/Schedule.jsx';
import Intelligence from './pages/Intelligence.jsx';
import Sessions from './pages/Sessions.jsx';
import Assessments from './pages/Assessments.jsx';
import Feedback from './pages/Feedback.jsx';
import Gaps from './pages/Gaps.jsx';
import Settings from './pages/Settings.jsx';
import HomeworkPage from './pages/Homework.jsx';
import LessonTests from './pages/LessonTests.jsx';
import CourseMap from './pages/CourseMap.jsx';
import { VIEWS, ViewSwitch, useView } from './view.jsx';

export const AppContext = createContext({ health: null, refreshHealth: () => {} });
export const useAppContext = () => useContext(AppContext);

export const LABELS = {
  '/': 'Home',
  '/schedule': 'Lessons',
  '/intelligence': 'Review & plan',
  '/homework': 'Homework',
  '/assessments': 'Skill & module tests',
  '/tests': 'Assessments',
  '/mastery': 'Practical application',
  '/curriculum': 'Course map',
  '/sessions': 'Recordings',
  '/feedback': "Fariha's feedback",
  '/gaps': 'Next-lesson plan',
  '/settings': 'Settings',
};

/** Claude on/off. Shown only in Settings. */
export function AiIndicator({ ai }) {
  if (!ai) return null;
  return (
    <span className={`badge ${ai.available ? 'good' : ''}`} title={ai.reason || `Using ${ai.model}`}>
      <span aria-hidden="true">{ai.available ? '●' : '○'}</span> Claude {ai.available ? `on · ${ai.model}` : 'runs on the PC'}
    </span>
  );
}

function Brand() {
  return (
    <div className="brand">
      <span className="brand-mark" aria-hidden="true">LS</span>
      <span>
        <div className="brand-name">Learning Studio</div>
        <div className="brand-sub">Vibe Coding · 12 weeks</div>
      </span>
    </div>
  );
}

export default function App() {
  const [health, setHealth] = useState(null);
  const [healthError, setHealthError] = useState(null);
  const location = useLocation();
  const navigate = useNavigate();
  const refreshHealth = useCallback(async () => {
    try {
      setHealth(await api.get('/health'));
      setHealthError(null);
    } catch (e) {
      setHealthError(e);
    }
  }, []);
  useEffect(() => {
    refreshHealth();
  }, [refreshHealth, location.pathname]);

  // Only the pages of the current view are listed. Switching away from a page the new view
  // doesn't have goes back to Home.
  const { view, user } = useView();
  const nav = VIEWS[view].nav.map((to) => [to, LABELS[to]]);
  const current = location.pathname === '/' ? '/' : `/${location.pathname.split('/')[1]}`;
  useEffect(() => {
    if (!VIEWS[view].pages.includes(current)) navigate('/');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view]);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location.pathname]);
  const logout = async () => {
    await api.post('/logout').catch(() => {});
    window.location.reload();
  };

  return (
    <AppContext.Provider value={{ health, refreshHealth }}>
      {health?.mode === 'demo' && (
        <div className="banner demo" role="status">
          Sample data. Your real records are untouched. Turn this off in Settings.
        </div>
      )}
      {healthError && (
        <div className="banner error" role="alert">
          Cannot reach Learning Studio's server ({healthError.message}). Is it running? Start it with <code>npm start</code>.
        </div>
      )}
      <div className="layout">
        <aside className="sidebar" aria-label="Main navigation">
          <Brand />
          <div className="viewing">
            <span className="eyebrow">Viewing as</span>
            <ViewSwitch />
          </div>
          <nav className="nav">
            {nav.map(([to, text]) => (
              <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => (isActive || (to === '/tests' && current === '/assessments') ? 'active' : undefined)}>
                {text}
              </NavLink>
            ))}
          </nav>
          <div className="sidebar-foot">
            <nav className="nav" aria-label="Settings">
              <NavLink to="/settings">Settings</NavLink>
            </nav>
            {user && (
              <div className="who">
                Logged in as {user} ·{' '}
                <button type="button" className="btn link" style={{ fontSize: 13 }} onClick={logout}>
                  Log out
                </button>
              </div>
            )}
          </div>
        </aside>
        <div style={{ minWidth: 0 }}>
          <div className="topbar">
            <Brand />
            <ViewSwitch />
          </div>
          <nav className="mobile-tabs" aria-label="Pages">
            {[...nav, ['/settings', 'Settings']].map(([to, text]) => (
              <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => (isActive || (to === '/tests' && current === '/assessments') ? 'active' : undefined)}>
                {text}
              </NavLink>
            ))}
            {user && (
              <button type="button" className="btn link" style={{ flex: 'none', padding: '0 14px' }} onClick={logout}>
                Log out
              </button>
            )}
          </nav>
          <main className="main">
            <Routes>
              <Route path="/" element={<Overview />} />
              <Route path="/curriculum" element={<CourseMap />} />
              <Route path="/curriculum/exercises" element={<Curriculum />} />
              <Route path="/schedule" element={<Schedule />} />
              <Route path="/schedule/:lessonId" element={<Schedule />} />
              <Route path="/intelligence" element={<Intelligence />} />
              <Route path="/schedule/homework" element={<HomeworkPage />} />
              <Route path="/homework" element={<Navigate to="/schedule/homework" replace />} />
              <Route path="/tests" element={<LessonTests />} />
              <Route path="/tests/:lessonId" element={<LessonTests />} />
              <Route path="/mastery" element={<Navigate to="/curriculum" replace />} />
              <Route path="/sessions" element={<Sessions />} />
              <Route path="/sessions/:sessionId" element={<Sessions />} />
              <Route path="/assessments" element={<Assessments />} />
              <Route path="/assessments/:competencyId" element={<Assessments />} />
              <Route path="/feedback" element={<Feedback />} />
              <Route path="/gaps" element={<Gaps />} />
              <Route path="/settings" element={<Settings />} />
              <Route path="*" element={<p>Page not found.</p>} />
            </Routes>
          </main>
        </div>
      </div>
    </AppContext.Provider>
  );
}
