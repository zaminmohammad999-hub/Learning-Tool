import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from './api.js';

// Student view (Mohammad) and Tutor view (Fariha). Both of you can switch; each starts in their own view.
// The data is the same in both: a view only decides which pages and buttons are shown.
// `nav` is what the menu lists; `pages` is every page the view may open (some are linked from other pages).
export const VIEWS = {
  student: {
    label: 'Student',
    nav: ['/', '/schedule', '/tests', '/sessions'],
    pages: ['/', '/schedule', '/homework', '/tests', '/mastery', '/curriculum', '/sessions', '/gaps', '/settings'],
  },
  tutor: {
    label: 'Tutor',
    nav: ['/', '/schedule', '/intelligence', '/tests', '/sessions'],
    pages: ['/', '/schedule', '/intelligence', '/homework', '/tests', '/mastery', '/assessments', '/curriculum', '/sessions', '/feedback', '/gaps', '/settings'],
  },
};

const ViewContext = createContext({ view: 'student', setView: () => {}, user: null });
export const useView = () => useContext(ViewContext);

const storageKey = (user) => `ls_view_${user || 'local'}`;
function stored(user) {
  try {
    const v = localStorage.getItem(storageKey(user));
    return v in VIEWS ? v : null;
  } catch {
    return null;
  }
}

/** user: the logged-in name online (null on the PC, where there is no login). */
export function ViewProvider({ user, initialView, children }) {
  const [view, setViewState] = useState(() => initialView || stored(user) || 'student');

  // First visit: the tutor (Settings > tutor name) starts in Tutor view, everyone else in Student view.
  useEffect(() => {
    if (stored(user) || !user) return;
    api
      .get('/settings')
      .then((s) => {
        const tutor = (s?.settings?.tutor_name || '').trim().toLowerCase();
        if (tutor && tutor === user.trim().toLowerCase()) setViewState('tutor');
      })
      .catch(() => {});
  }, [user]);

  const setView = useCallback(
    (v) => {
      setViewState(v);
      try {
        localStorage.setItem(storageKey(user), v);
      } catch {
        /* the choice just isn't remembered */
      }
    },
    [user]
  );

  return <ViewContext.Provider value={{ view, setView, user }}>{children}</ViewContext.Provider>;
}

/** The Student | Tutor switch. */
export function ViewSwitch() {
  const { view, setView } = useView();
  return (
    <div className="view-switch" role="group" aria-label="View">
      {Object.entries(VIEWS).map(([key, v]) => (
        <button key={key} type="button" className={view === key ? 'on' : ''} aria-pressed={view === key} onClick={() => setView(key)}>
          {v.label}
        </button>
      ))}
    </div>
  );
}
