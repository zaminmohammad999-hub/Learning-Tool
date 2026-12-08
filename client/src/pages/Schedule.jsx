import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { api } from '../api.js';
import { useApi, useAction } from '../hooks.js';
import { useView } from '../view.jsx';
import ExerciseRow from '../components/ExerciseRow.jsx';
import { HomeworkList } from '../components/Homework.jsx';
import BetweenTheLines from '../components/BetweenTheLines.jsx';
import { Badge, Card, Empty, ErrorBox, Field, Loading, PageHead, agendaLabel, carryOver, fmtDay, fmtDayTime, fmtShort, label } from '../components/ui.jsx';

const COVERAGE = {
  not_covered: ['', 'Not covered'],
  discussed: ['info', 'Discussed'],
  demonstrated: ['info', 'Demonstrated'],
  independently_completed: ['good', 'Done independently'],
};
const STATUS_TEXT = { not_started: 'Not started', discussed: 'Discussed', demonstrated: 'Demonstrated', independently_completed: 'Done independently', needs_practice: 'Needs practice' };

function useIsPhone() {
  const q = '(max-width: 860px)';
  const [phone, setPhone] = useState(() => typeof window !== 'undefined' && window.matchMedia?.(q).matches);
  useEffect(() => {
    const m = window.matchMedia?.(q);
    if (!m) return;
    const on = () => setPhone(m.matches);
    m.addEventListener?.('change', on);
    return () => m.removeEventListener?.('change', on);
  }, []);
  return phone;
}

/** Review tab: Claude's per-objective reading of the recording, plus the recorded progress for each. */
function ReviewTab({ lesson, review, reloadReview, onChanged }) {
  const { data: ai } = useApi('/ai/status');
  const act = useAction();
  const r = review;
  const scoreFor = new Map((r?.objectives || []).map((o) => [o.exercise_id, o]));
  const sessionId = lesson.sessions?.[0]?.id;
  const run = () => act.run(async () => { await api.post(`/lessons/${lesson.id}/review`); await reloadReview(); });
  return (
    <div>
      <ErrorBox error={act.error} />
      {r ? (
        <p style={{ fontSize: 15, marginTop: 0 }}>{r.overall_summary}</p>
      ) : (
        <Empty>Not scored yet. Lessons are scored by Claude after the recording is processed.</Empty>
      )}
      <ul className="comp-list" style={{ marginTop: 8 }}>
        {lesson.exercises.map((e) => {
          const o = scoreFor.get(e.id);
          return (
            <li key={e.id} className="objective">
              <span style={{ fontWeight: 500 }} title={e.id}>
                {e.description} {o && <Badge tone={COVERAGE[o.coverage]?.[0]}>{COVERAGE[o.coverage]?.[1] || o.coverage}</Badge>}
              </span>
              <span className="score">{o ? `${o.score}%` : '–'}</span>
              {o && (
                <div className="bar thin">
                  <span style={{ width: `${o.score}%` }} />
                </div>
              )}
              {o && (
                <div className="full sub">
                  {o.summary}
                  {o.evidence_segment ? (
                    <>
                      {' '}
                      {sessionId ? <Link to={`/sessions/${sessionId}`}>(transcript line #{o.evidence_segment})</Link> : `(transcript line #${o.evidence_segment})`}
                    </>
                  ) : null}
                </div>
              )}
              <details className="full">
                <summary>
                  Recorded progress: {STATUS_TEXT[e.status] || label(e.status)} · Edit
                </summary>
                <ExerciseRow ex={e} onChange={onChanged} />
              </details>
            </li>
          );
        })}
      </ul>
      {r?.went_well?.length > 0 && (
        <div style={{ marginTop: 16 }}>
          <h3>What went well</h3>
          <ul style={{ margin: 0, paddingLeft: 20 }}>{r.went_well.map((x, i) => <li key={i}>{x}</li>)}</ul>
        </div>
      )}
      {r && (
        <p className="caption" style={{ margin: '16px 0 0' }}>
          The lesson score is Claude's reading of the recording. Recorded progress only changes when evidence is approved, so it can be lower. Scored{' '}
          {new Date(r.created_at).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
          {r.truncated ? ' · the recording was very long and only the first part was scored' : ''}.
        </p>
      )}
      {ai?.available && lesson.sessions?.length > 0 && (
        <button className="btn quiet small" style={{ marginTop: 8 }} disabled={act.busy} onClick={run}>
          {act.busy ? 'Scoring…' : r ? 'Score again' : 'Score from the recording'}
        </button>
      )}
    </div>
  );
}

function FeedbackTab({ lesson, tutor }) {
  const { view } = useView();
  const block = (title, text) =>
    text ? (
      <div>
        <h3>{title}</h3>
        <div style={{ whiteSpace: 'pre-line', fontSize: 14 }}>{text}</div>
      </div>
    ) : null;
  if (!lesson.feedback.length)
    return <Empty>No feedback yet. After a recorded lesson, {tutor}'s points are filled in from the recording.</Empty>;
  return (
    <div className="stack" style={{ gap: 16 }}>
      {lesson.feedback.map((f) => (
        <div key={f.id} className="stack">
          <div className="caption">
            From the recording of {fmtDay(f.feedback_date)}
            {String(f.author || '').includes('(automatic') ? ' · filled in automatically' : f.author ? ` · ${f.author}` : ''}
          </div>
          <div className="grid cols-2">
            {block(`What ${tutor} liked`, f.strengths)}
            {block('What to work on', f.weaknesses)}
          </div>
          <div className="grid cols-2">
            {block('Next priorities', f.next_priorities)}
            {block('Her comments', f.corrections)}
          </div>
          {f.tutor_questions && (
            <details>
              <summary><strong>Questions she asked</strong></summary>
              <div style={{ whiteSpace: 'pre-line', fontSize: 14, marginTop: 6 }}>{f.tutor_questions}</div>
            </details>
          )}
        </div>
      ))}
      {view === 'tutor' && (
        <div className="row" style={{ gap: 4 }}>
          <Link className="btn quiet" to="/feedback">All feedback →</Link>
          <Link className="btn quiet" to={`/feedback?lesson=${lesson.id}`}>+ Add feedback</Link>
        </div>
      )}
    </div>
  );
}

function HomeworkTab({ lesson, tutor, reload }) {
  const [hw, setHw] = useState({ description: '', due_date: '' });
  const act = useAction();
  const total = lesson.homework.length;
  const approved = lesson.homework.filter((h) => h.review_status === 'approved').length;
  return (
    <div>
      <HomeworkList items={lesson.homework} tutor={tutor} onChange={reload} showLesson={false} empty="No homework for this lesson." />
      <div className="row" style={{ marginTop: 16 }}>
        <input type="text" placeholder="New homework task" value={hw.description} onChange={(e) => setHw({ ...hw, description: e.target.value })} style={{ flex: 1, minWidth: 200 }} aria-label="New homework task" />
        <input type="date" value={hw.due_date} onChange={(e) => setHw({ ...hw, due_date: e.target.value })} aria-label="Due date" />
        <button
          className="btn"
          disabled={!hw.description.trim() || act.busy}
          onClick={() => act.run(async () => { await api.post('/homework', { ...hw, lesson_id: lesson.id }); setHw({ description: '', due_date: '' }); reload(); })}
        >
          Add
        </button>
      </div>
      <ErrorBox error={act.error} />
      <hr />
      <h3>Skill test</h3>
      {total && approved < total ? (
        <p className="sub">
          <Badge>Locked</Badge> Unlocks when all homework for this lesson is approved ({approved} of {total}).
        </p>
      ) : (
        <p className="sub">
          Best result so far: {lesson.mastery.best_criteria_passed} of {lesson.mastery.mandatory_count} checks passed independently.{' '}
          <Link to={`/assessments/${lesson.competency_id}`}>Open skill test →</Link>
        </p>
      )}
    </div>
  );
}

function RecordingTab({ lesson, tutor }) {
  if (!lesson.sessions.length) return <Empty>No recording linked to this lesson.</Empty>;
  return (
    <div>
      <p className="sub" style={{ marginTop: 0 }}>Recorded with Hearsay in Urdu and English, translated to English by Claude.</p>
      <ul className="decision-list">
        {lesson.sessions.map((s) => (
          <li key={s.id}>
            <span>
              {fmtDay(s.session_date)}
              {s.title?.match(/\d{1,2}:\d{2}/) ? `, ${s.title.match(/\d{1,2}:\d{2}/)[0]}` : ''}
              {s.duration_minutes ? ` · ${s.duration_minutes} min` : ''} · with {s.tutor || tutor}
            </span>
            <Link className="btn" to={`/sessions/${s.id}`}>Open recording</Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

function DetailsTab({ lesson, reload, onChanged }) {
  const [form, setForm] = useState({ status: lesson.status, held_date: lesson.held_date || '', tutor: lesson.tutor || '', notes: lesson.notes || '' });
  const act = useAction();
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const save = () =>
    act.run(async () => {
      await api.patch(`/lessons/${lesson.id}/progress`, form);
      await reload();
      onChanged?.();
    });
  const da = lesson.domain_assessment_after;
  return (
    <div>
      <div className="grid cols-3">
        <Field label="Lesson status">
          <select value={form.status} onChange={set('status')}>
            <option value="planned">Planned</option>
            <option value="held">Held</option>
            <option value="missed">Missed</option>
          </select>
        </Field>
        <Field label="Held on"><input type="date" value={form.held_date} onChange={set('held_date')} /></Field>
        <Field label="Tutor"><input type="text" value={form.tutor} onChange={set('tutor')} /></Field>
      </div>
      <Field label="Notes" style={{ marginTop: 12 }}><textarea rows={3} value={form.notes} onChange={set('notes')} /></Field>
      <div className="row" style={{ marginTop: 12 }}>
        <button className="btn primary" disabled={act.busy} onClick={save}>{act.busy ? 'Saving…' : 'Save lesson'}</button>
        <ErrorBox error={act.error} />
      </div>
      {da && (
        <p className="sub" style={{ marginTop: 16 }}>
          Module {String(da.domain_id || '').replace(/\D/g, '')} test is after this lesson:{' '}
          {da.latest_result ? <Badge status={da.latest_result} /> : <Badge>Not tried</Badge>}
        </p>
      )}
    </div>
  );
}

/** Plan tab: a 60-minute agenda built from saved records. Shared with Review & plan. */
export function LessonPlan({ lessonId, footnote = 'Built from saved records, no AI needed.' }) {
  const { data: b, loading, error } = useApi(`/briefing?lesson_id=${lessonId}`);
  if (loading && !b) return <Loading />;
  if (error) return <ErrorBox error={error} />;
  if (!b) return null;
  const carry = carryOver(b);
  return (
    <div className="stack" style={{ gap: 16 }}>
      <div>
        <h3>Suggested 60 minutes</h3>
        <ul className="agenda">
          {(b.agenda || []).map((a, i) => (
            <li key={i}>
              <span className="min">{a.minutes} min</span>
              <span>{agendaLabel(a.item, { carry_over_gaps: carry })}</span>
            </li>
          ))}
        </ul>
      </div>
      <div>
        <h3>This lesson's {b.exercises?.length || 4} exercises</h3>
        <ul className="agenda">
          {(b.exercises || []).map((e) => (
            <li key={e.id} style={{ gridTemplateColumns: 'minmax(0,1fr) auto' }}>
              <span title={e.id}>{e.description}</span>
              {e.covered ? <Badge tone="good">✓ Taught</Badge> : <Badge>Not yet</Badge>}
            </li>
          ))}
        </ul>
      </div>
      {carry.length > 0 && (
        <div>
          <h3>Carried over from earlier lessons ({carry.length})</h3>
          <ul style={{ margin: 0, paddingLeft: 20, fontSize: 14 }}>
            {carry.slice(0, 5).map((t, i) => <li key={i}>{t}</li>)}
          </ul>
          {carry.length > 5 && <div className="caption" style={{ marginTop: 4 }}>and {carry.length - 5} more</div>}
        </div>
      )}
      {b.open_homework?.length > 0 && (
        <p className="sub" style={{ margin: 0 }}>
          <Link to="/schedule/homework">{b.open_homework.length} homework tasks still open →</Link>
        </p>
      )}
      <p className="caption" style={{ margin: 0 }}>
        {footnote} <Link to={`/gaps?lesson=${lessonId}`}>Full plan</Link>
      </p>
    </div>
  );
}

function LessonDetail({ lessonId, onChanged, nextId, phone }) {
  const { data: l, error, loading, reload } = useApi(`/lessons/${lessonId}`);
  const { data: review, reload: reloadReview } = useApi(`/lessons/${lessonId}/review`);
  const { data: set } = useApi('/settings');
  const [params, setParams] = useSearchParams();
  if (loading && !l) return <Loading />;
  if (error) return <ErrorBox error={error} retry={reload} />;
  if (!l) return null;
  const tutor = l.tutor || set?.settings?.tutor_name || 'Fariha';
  const held = l.status === 'held' || l.sessions.length > 0;
  const tabs = held
    ? [['review', 'Review'], ['feedback', 'Feedback'], ['between', 'Between the lines'], ['homework', `Homework (${l.homework.length})`], ['recording', 'Recording'], ['details', 'Details']]
    : [['plan', 'Plan'], ['homework', `Homework (${l.homework.length})`], ['details', 'Details']];
  const tab = tabs.some(([k]) => k === params.get('tab')) ? params.get('tab') : tabs[0][0];
  const statusBadge = l.status === 'held' ? <Badge status="held" /> : l.status === 'missed' ? <Badge status="missed" /> : l.id === nextId ? <Badge tone="info">● Next</Badge> : <Badge status="planned" />;
  const session = l.sessions[0];
  return (
    <section className="card">
      {phone && (
        <Link to="/schedule" className="btn quiet" style={{ marginLeft: -8, marginBottom: 8 }}>← All lessons</Link>
      )}
      <div className="detail-head">
        <div>
          <div className="eyebrow">
            Week {l.week} · Lesson {l.number} of 24 · {l.domain_name}
          </div>
          <h1>{l.title}</h1>
          <div className="row" style={{ gap: 8 }}>
            {statusBadge}
            <span className="sub">
              {l.status === 'held'
                ? [fmtDay(l.held_date || session?.session_date), session?.duration_minutes ? `${session.duration_minutes} min` : `${l.duration_minutes} min`, `with ${tutor}`].join(' · ')
                : l.planned_date
                  ? `${l.scheduled_time ? fmtDayTime(`${l.planned_date}T${l.scheduled_time}`) : fmtDay(l.planned_date)}${l.schedule_source === 'calendar' ? ' (from your calendar)' : ''}`
                  : 'Date not set'}
            </span>
          </div>
        </div>
        {review && (
          <div className="detail-score">
            <div className="num-lg">{review.overall_score}%</div>
            <div className="sub">Lesson score</div>
          </div>
        )}
      </div>
      <nav className="tabs" aria-label="Lesson sections">
        {tabs.map(([k, text]) => (
          <button
            key={k}
            type="button"
            className={tab === k ? 'active' : ''}
            aria-current={tab === k ? 'page' : undefined}
            onClick={() => setParams({ tab: k }, { replace: true })}
          >
            {text}
          </button>
        ))}
      </nav>
      <div style={{ paddingTop: 4 }}>
        {tab === 'review' && <ReviewTab lesson={l} review={review} reloadReview={reloadReview} onChanged={reload} />}
        {tab === 'feedback' && <FeedbackTab lesson={l} tutor={tutor} />}
        {tab === 'between' && (
          <BetweenTheLines review={review} names={{ tutor, learner: set?.settings?.learner_name || 'Mohammad' }} sessionId={session?.id} />
        )}
        {tab === 'homework' && <HomeworkTab lesson={l} tutor={tutor} reload={reload} />}
        {tab === 'recording' && <RecordingTab lesson={l} tutor={tutor} />}
        {tab === 'details' && <DetailsTab key={l.id + l.status} lesson={l} reload={reload} onChanged={onChanged} />}
        {tab === 'plan' && <LessonPlan lessonId={l.id} />}
      </div>
    </section>
  );
}

const ICON = { held: ['✓', 'Done'], planned: ['○', 'Planned'], missed: ['✕', 'Missed'], next: ['●', 'Next lesson'] };

/** The switch at the top of the Lessons page: each lesson, or every homework task in one list. */
export function LessonsSwitch({ current }) {
  const { data: hw } = useApi('/homework');
  const open = (hw || []).filter((h) => h.review_status !== 'approved').length;
  return (
    <nav className="view-switch page-switch" aria-label="Lessons or homework">
      <Link to="/schedule" className={current === 'lessons' ? 'on' : ''} aria-current={current === 'lessons' ? 'page' : undefined}>By lesson</Link>
      <Link to="/schedule/homework" className={current === 'homework' ? 'on' : ''} aria-current={current === 'homework' ? 'page' : undefined}>
        All homework{open ? ` (${open} open)` : ''}
      </Link>
    </nav>
  );
}

export default function Schedule() {
  const { lessonId } = useParams();
  const navigate = useNavigate();
  const phone = useIsPhone();
  const { data, error, loading, reload } = useApi('/schedule');
  const all = (data || []).flatMap((w) => w.lessons);
  const nextId = all.find((l) => l.status === 'planned')?.id;
  const defaultId = [...all].reverse().find((l) => l.status === 'held' && l.transcript_count > 0)?.id || nextId || all[0]?.id;

  useEffect(() => {
    if (!lessonId && !phone && defaultId) navigate(`/schedule/${defaultId}`, { replace: true });
  }, [lessonId, phone, defaultId, navigate]);

  if (loading && !data) return <Loading what="Loading lessons" />;
  if (error) return <ErrorBox error={error} retry={reload} />;
  return (
    <div>
      {!(phone && lessonId) && (
        <PageHead title="Lessons" lede="24 one-hour lessons over 12 weeks. Pick one to see what was covered, the tutor's feedback and homework.">
          <LessonsSwitch current="lessons" />
        </PageHead>
      )}
      <div className={`lessons-layout ${lessonId ? 'has-detail' : ''}`}>
        <div className="card lesson-list-card" style={{ padding: 0 }}>
          <nav className="lesson-list" aria-label="Lessons">
            {data.map((w) => (
              <div key={w.week}>
                <div className="wk">Week {w.week}</div>
                {w.lessons.map((l) => {
                  const kind = l.status === 'planned' && l.id === nextId ? 'next' : l.status;
                  const [icon, text] = ICON[kind] || ['○', l.status];
                  return (
                    <Link key={l.id} to={`/schedule/${l.id}`} className="lesson-item" aria-current={l.id === lessonId ? 'page' : undefined}>
                      <span className={`i ${kind}`} role="img" aria-label={text}>{icon}</span>
                      <span className="t">
                        L{l.number} {l.title}
                      </span>
                      <span className="m">{fmtShort(l.status === 'held' ? l.held_date || l.planned_date : l.planned_date)}</span>
                    </Link>
                  );
                })}
              </div>
            ))}
          </nav>
        </div>
        <div className="lesson-detail" style={{ minWidth: 0 }}>
          {lessonId && <LessonDetail key={lessonId} lessonId={lessonId} onChanged={reload} nextId={nextId} phone={phone} />}
        </div>
      </div>
    </div>
  );
}
