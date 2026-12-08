import { useState } from 'react';
import { api } from '../api.js';
import { useAction, useApi } from '../hooks.js';
import { Badge, ErrorBox } from './ui.jsx';
import { useView } from '../view.jsx';

const METHOD = { loom: 'watched your Loom video', live: 'saw it done live', transcript: 'approved it in a recorded lesson', before_approval_existed: 'marked done' };

/** Which of the lesson's objectives the Loom video shows. Those become Demonstrated and 100% done. */
function ObjectivePicker({ lessonId, selected, setSelected }) {
  const { data } = useApi(`/lessons/${lessonId}`);
  const objectives = data?.exercises?.filter((e) => e.is_canonical) || [];
  if (!objectives.length) return null;
  const toggle = (id) => setSelected(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id]);
  return (
    <div className="stack" style={{ gap: 2 }}>
      <span className="faint" style={{ fontSize: '0.8rem' }}>Which objectives does this video show? They become Demonstrated and 100% done once you submit.</span>
      {objectives.map((e) => (
        <label key={e.id} className="row" style={{ fontSize: '0.85rem', gap: 6 }}>
          <input type="checkbox" checked={selected.includes(e.id)} onChange={() => toggle(e.id)} /> {e.description}
        </label>
      ))}
    </div>
  );
}

export function homeworkState(h) {
  switch (h.review_status) {
    case 'approved':
      return { tone: 'good', text: 'Approved' };
    case 'submitted':
      return { tone: 'info', text: 'Waiting for Fariha' };
    case 'changes_requested':
      return { tone: 'warn', text: 'Needs more work' };
    default:
      return { tone: '', text: 'Not handed in' };
  }
}

/**
 * One homework task. Complete only when the tutor approves it: after watching a Loom video you submitted,
 * after seeing it done live, or automatically when she approves it in a recorded lesson.
 */
const dayMonth = (iso) => new Date(`${iso}T00:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });

export function HomeworkItem({ h, tutor = 'Fariha', onChange, showLesson = true }) {
  const act = useAction();
  const { view } = useView(); // Student view hands homework in; Tutor view decides on it
  const [mode, setMode] = useState(null); // 'submit' | 'approve'
  const [url, setUrl] = useState(h.submission_url || '');
  const [note, setNote] = useState('');
  const [shown, setShown] = useState(h.exercise_ids || []);
  const st = homeworkState(h);
  const done = (p) =>
    act.run(async () => {
      await p();
      setMode(null);
      setNote('');
      onChange?.();
    });
  return (
    <li className="hw-item">
      <div className="row between" style={{ alignItems: 'flex-start', flexWrap: 'nowrap' }}>
        <span style={{ fontSize: 15 }}>{h.description}</span>
        <Badge tone={st.tone}>
          {h.review_status === 'approved' ? '✓ ' : h.review_status === 'changes_requested' ? '! ' : ''}
          {st.text}
        </Badge>
      </div>
      <div className="faint" style={{ fontSize: 13, marginTop: 2 }}>
        {showLesson && h.lesson_number ? `Lesson ${h.lesson_number}${h.lesson_title ? ` · ${h.lesson_title}` : ''} · ` : ''}
        {h.due_date ? (
          h.review_status !== 'approved' && h.review_status !== 'submitted' && h.due_date < new Date().toISOString().slice(0, 10) ? (
            <Badge tone="bad">Past due · {dayMonth(h.due_date)}</Badge>
          ) : (
            `Due ${dayMonth(h.due_date)}`
          )
        ) : (
          'No due date'
        )}
        {h.submission_url && (
          <>
            {' · '}
            <a href={h.submission_url} target="_blank" rel="noreferrer">Loom video</a>
          </>
        )}
        {h.review_status === 'approved' && ` · ${h.approved_by || tutor} ${METHOD[h.approval_method] || 'approved it'}${h.reviewed_at ? ` on ${h.reviewed_at.slice(0, 10)}` : ''}`}
        {h.review_note && ` · “${h.review_note}”`}
      </div>
      {h.review_status !== 'approved' && (
        <div className="row" style={{ gap: 6, marginTop: 4 }}>
          {view === 'student' && (
            <button className="btn small" disabled={act.busy} onClick={() => setMode(mode === 'submit' ? null : 'submit')}>
              {h.review_status === 'submitted' ? 'Change Loom link' : 'Submit Loom video'}
            </button>
          )}
          {view === 'tutor' && (
            <button className="btn small" disabled={act.busy} onClick={() => setMode(mode === 'approve' ? null : 'approve')}>
              Decide
            </button>
          )}
        </div>
      )}
      {mode === 'submit' && (
        <div className="stack" style={{ marginTop: 6 }}>
          {h.lesson_id && <ObjectivePicker lessonId={h.lesson_id} selected={shown} setSelected={setShown} />}
          <div className="row" style={{ gap: 6 }}>
            <input type="url" placeholder="https://www.loom.com/share/…" value={url} onChange={(e) => setUrl(e.target.value)} style={{ flex: 1, minWidth: 180 }} aria-label="Loom link" />
            <button className="btn small primary" disabled={act.busy || !url.trim()} onClick={() => done(() => api.post(`/homework/${h.id}/submit`, { url: url.trim(), exercise_ids: shown }))}>
              Submit
            </button>
          </div>
        </div>
      )}
      {mode === 'approve' && (
        <div className="stack" style={{ marginTop: 6 }}>
          <span className="faint" style={{ fontSize: '0.8rem' }}>Record {tutor}'s decision (only when she has checked it):</span>
          <input type="text" placeholder={`Optional comment from ${tutor}`} value={note} onChange={(e) => setNote(e.target.value)} aria-label="Comment" />
          <div className="row" style={{ gap: 6 }}>
            <button className="btn small primary" disabled={act.busy || !h.submission_url} title={h.submission_url ? '' : 'Submit a Loom link first'} onClick={() => done(() => api.post(`/homework/${h.id}/review`, { verdict: 'approved', method: 'loom', note }))}>
              Approved after watching the Loom
            </button>
            <button className="btn small primary" disabled={act.busy} onClick={() => done(() => api.post(`/homework/${h.id}/review`, { verdict: 'approved', method: 'live', note }))}>
              Approved: she saw it done live
            </button>
            <button className="btn small" disabled={act.busy} onClick={() => done(() => api.post(`/homework/${h.id}/review`, { verdict: 'changes_requested', method: h.submission_url ? 'loom' : 'live', note }))}>
              Needs more work
            </button>
          </div>
        </div>
      )}
      <ErrorBox error={act.error} />
    </li>
  );
}

export function HomeworkList({ items, tutor, onChange, showLesson = true, empty = 'No homework yet.' }) {
  if (!items?.length) return <p className="faint">{empty}</p>;
  return (
    <ul className="hw-list">
      {items.map((h) => (
        <HomeworkItem key={h.id} h={h} tutor={tutor} onChange={onChange} showLesson={showLesson} />
      ))}
    </ul>
  );
}
