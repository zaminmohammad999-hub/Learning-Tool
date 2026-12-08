import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { useApi, useAction } from '../hooks.js';
import { useView } from '../view.jsx';
import { Badge, Card, ErrorBox, Loading, PageHead, fmtDay } from '../components/ui.jsx';

/** Where an assessment stands, in words, for each view. A saved draft still reads "Not attempted" for the tutor. */
export function AssessmentBadge({ a, view, learner = 'Mohammad' }) {
  if (a.state === 'passed') return <Badge tone="good">✓ Passed</Badge>;
  if (a.state === 'needs_work') return <Badge tone="warn">Needs more work</Badge>;
  if (a.state === 'submitted') return <Badge tone="info">{view === 'tutor' ? 'Handed in · to review' : 'Handed in · waiting for review'}</Badge>;
  if (a.state === 'not_attempted') return view === 'student' && a.started ? <Badge tone="info">Started</Badge> : <Badge tone="bad">Not attempted</Badge>;
  return <Badge>{view === 'tutor' ? `Lesson not held yet` : 'After the lesson'}</Badge>;
}

/** Tutor only: the switch between lesson assessments and the skill & module tests (the tutor's grading checklists). */
export function AssessSwitch({ current }) {
  const { view } = useView();
  if (view !== 'tutor') return null;
  return (
    <nav className="view-switch page-switch" aria-label="Kind of assessment">
      <Link to="/tests" className={current === 'lesson' ? 'on' : ''} aria-current={current === 'lesson' ? 'page' : undefined}>Lesson assessments</Link>
      <Link to="/assessments" className={current === 'skill' ? 'on' : ''} aria-current={current === 'skill' ? 'page' : undefined}>Skill &amp; module tests</Link>
    </nav>
  );
}

const score = (a) => (a.mcq_score != null ? `${a.mcq_score} of 4 questions right` : null);

function List() {
  const { view } = useView();
  const { data, error, loading, reload } = useApi('/lesson-assessments');
  const { data: set } = useApi('/settings');
  const learner = set?.settings?.learner_name || 'Mohammad';
  if (loading && !data) return <Loading what="Loading assessments" />;
  if (error) return <ErrorBox error={error} retry={reload} />;
  const toReview = data.filter((a) => a.state === 'submitted').length;
  const due = data.filter((a) => a.state === 'not_attempted' || a.state === 'needs_work').length;
  const modules = [...new Map(data.map((a) => [a.domain_id, a.domain_name])).entries()];
  return (
    <div>
      <PageHead
        title="Assessments"
        lede={
          view === 'tutor'
            ? `One assessment per lesson: 4 practical tasks ${learner} records (Loom or any screen recorder) and 4 multiple-choice questions. Review each one once it's handed in.`
            : 'One assessment per lesson: record yourself doing 4 practical tasks (Loom or any screen recorder, a link is enough) and answer 4 multiple-choice questions. Then hand it in.'
        }
      >
        {view === 'tutor' ? toReview > 0 && <Badge tone="info">{toReview} to review</Badge> : due > 0 && <Badge tone="warn">{due} to do</Badge>}
        <AssessSwitch current="lesson" />
      </PageHead>
      {modules.map(([id, name], mi) => (
        <Card key={id} title={`Module ${mi + 1} · ${name}`} className={mi ? 'section' : ''}>
          <ul className="test-list">
            {data
              .filter((a) => a.domain_id === id)
              .map((a) => {
                const open = a.state !== 'not_due' || view === 'student';
                const action =
                  view === 'tutor'
                    ? a.state === 'submitted' ? 'Review' : ['passed', 'needs_work'].includes(a.state) ? 'Open' : a.state === 'not_attempted' ? 'See tasks' : null
                    : a.state === 'not_attempted' ? (a.started ? 'Continue' : 'Start') : a.state === 'needs_work' ? 'Redo' : a.state === 'not_due' ? 'Preview' : 'Open';
                return (
                  <li key={a.lesson_id}>
                    <span className="t">
                      <span className="faint">L{a.number}</span> {a.title}
                      {(score(a) || a.submitted_at) && (
                        <span className="caption" style={{ display: 'block' }}>
                          {[score(a), a.submitted_at && `handed in ${fmtDay(a.submitted_at)}`].filter(Boolean).join(' · ')}
                        </span>
                      )}
                    </span>
                    <AssessmentBadge a={a} view={view} learner={learner} />
                    {open && action ? (
                      <Link className={`btn small ${(view === 'tutor' && a.state === 'submitted') || (view === 'student' && ['not_attempted', 'needs_work'].includes(a.state)) ? 'primary' : ''}`} to={`/tests/${a.lesson_id}`}>
                        {action}
                      </Link>
                    ) : (
                      <span />
                    )}
                  </li>
                );
              })}
          </ul>
        </Card>
      ))}
    </div>
  );
}

function Detail({ lessonId }) {
  const { view } = useView();
  const { data, error, loading, reload } = useApi(`/lesson-assessments/${lessonId}`);
  const { data: set } = useApi('/settings');
  const learner = set?.settings?.learner_name || 'Mohammad';
  const tutor = set?.settings?.tutor_name || 'Fariha';
  const [links, setLinks] = useState(['', '', '', '']);
  const [answers, setAnswers] = useState([null, null, null, null]);
  const [note, setNote] = useState('');
  const [saved, setSaved] = useState(null);
  const act = useAction();

  useEffect(() => {
    if (!data) return;
    setLinks(data.practical.map((_, i) => data.links[i] || ''));
    setAnswers(data.mcq.map((_, i) => data.answers[i] ?? null));
    setNote(data.review_note || '');
  }, [data]);

  if (loading && !data) return <Loading what="Loading the assessment" />;
  if (error) return <ErrorBox error={error} retry={reload} />;
  const a = data;
  const handedIn = ['submitted', 'passed', 'needs_work'].includes(a.status);
  const editable = view === 'student' && a.status !== 'submitted' && a.status !== 'passed';
  const showAnswers = handedIn;

  const save = () =>
    act.run(async () => {
      await api.put(`/lesson-assessments/${lessonId}`, { links, answers });
      await reload();
      setSaved(new Date());
    });
  const submit = () =>
    window.confirm(`Hand in the Lesson ${a.lesson.number} assessment? ${tutor} will see it, and you can't change it unless she asks for more work.`) &&
    act.run(async () => {
      await api.post(`/lesson-assessments/${lessonId}/submit`, { links, answers });
      await reload();
    });
  const decide = (verdict) =>
    act.run(async () => {
      await api.post(`/lesson-assessments/${lessonId}/review`, { verdict, note });
      await reload();
    });

  const answered = answers.filter((x) => x != null).length;
  const linked = links.filter((x) => /^https?:\/\/\S+$/i.test(x.trim())).length;

  return (
    <div>
      <Link to="/tests" className="btn quiet small" style={{ marginLeft: -8 }}>← All assessments</Link>
      <PageHead eyebrow={`Lesson ${a.lesson.number} · ${a.lesson.domain_name}`} title={`${a.lesson.title}: assessment`}>
        <AssessmentBadge a={a} view={view} learner={learner} />
      </PageHead>

      {a.lesson.status !== 'held' && <div className="notice" style={{ marginBottom: 16 }}>This lesson hasn't been held yet. {view === 'student' ? 'You can look ahead, but do it after the lesson.' : ''}</div>}
      {view === 'tutor' && !handedIn && (
        <div className="notice" style={{ marginBottom: 16 }}>
          {a.state === 'not_attempted' ? `${learner} hasn't handed this in yet.` : `${learner} does this after the lesson.`} These are the tasks and questions {learner} will get.
        </div>
      )}
      {a.status === 'needs_work' && (
        <div className="notice warn" style={{ marginBottom: 16 }}>
          <strong>{a.reviewer || tutor} asked for more work.</strong> {a.review_note || ''} {view === 'student' && 'Change what you need to and hand it in again.'}
        </div>
      )}
      {a.status === 'passed' && (
        <div className="notice good" style={{ marginBottom: 16 }}>
          <strong>Passed{a.reviewer ? `, approved by ${a.reviewer}` : ''}.</strong> {a.review_note || ''}
        </div>
      )}
      {a.status === 'submitted' && view === 'student' && (
        <div className="notice" style={{ marginBottom: 16 }}>Handed in {fmtDay(a.submitted_at)}. {tutor} will watch your recordings and mark it Passed or Needs more work.</div>
      )}

      <Card title="Part 1 · Practical tasks" actions={<span className="sub">{editable ? `${linked} of 4 recorded` : ''}</span>}>
        <p className="sub" style={{ marginTop: -6 }}>Record each task with Loom or any screen recorder and paste the link. Talk through what you're doing as you go.</p>
        <ol className="task-list">
          {a.practical.map((p, i) => (
            <li key={i}>
              <div className="task">{p.task}</div>
              {p.exercise && <div className="caption">Lesson objective: {p.exercise}</div>}
              {editable ? (
                <input type="url" inputMode="url" placeholder="https://www.loom.com/share/…" value={links[i]} aria-label={`Recording link for task ${i + 1}`} onChange={(e) => setLinks(links.map((x, j) => (j === i ? e.target.value : x)))} />
              ) : a.links[i] ? (
                <a href={a.links[i]} target="_blank" rel="noreferrer" className="rec-link">▶ Watch the recording</a>
              ) : (
                handedIn && <span className="caption">No link.</span>
              )}
            </li>
          ))}
        </ol>
      </Card>

      <Card
        title="Part 2 · Multiple choice"
        className="section"
        actions={handedIn ? <strong>{a.mcq_score} of 4 right</strong> : editable ? <span className="sub">{answered} of 4 answered</span> : null}
      >
        <ol className="mcq-list">
          {a.mcq.map((m, i) => {
            const chosen = handedIn ? a.answers[i] : answers[i];
            return (
              <li key={i}>
                <fieldset>
                  <legend>
                    <span className="faint">{i + 1}.</span> {m.q}
                  </legend>
                  {m.options.map((o) => {
                    const right = showAnswers && m.answer === o.value;
                    const wrong = showAnswers && chosen === o.value && m.answer !== o.value;
                    return (
                      <label key={o.value} className={`opt ${chosen === o.value ? 'chosen' : ''} ${right ? 'right' : ''} ${wrong ? 'wrong' : ''}`}>
                        <input
                          type="radio"
                          name={`q${i}`}
                          checked={chosen === o.value}
                          disabled={!editable}
                          onChange={() => setAnswers(answers.map((x, j) => (j === i ? o.value : x)))}
                        />
                        <span>{o.text}</span>
                        {right && <span className="mark" aria-label="Correct answer">✓</span>}
                        {wrong && <span className="mark" aria-label="Wrong answer">✕</span>}
                      </label>
                    );
                  })}
                  {showAnswers && m.why && <p className="caption" style={{ margin: '6px 0 0' }}>{m.why}</p>}
                </fieldset>
              </li>
            );
          })}
        </ol>
      </Card>

      {editable && (
        <div className="section row submit-bar">
          <button className="btn primary" disabled={act.busy} onClick={submit}>Hand in assessment</button>
          <button className="btn" disabled={act.busy} onClick={save}>Save and finish later</button>
          {saved && !act.error && <span className="caption">Saved {saved.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</span>}
          <span className="caption" style={{ marginLeft: 'auto' }}>{linked} of 4 recordings · {answered} of 4 answers</span>
        </div>
      )}
      {view === 'tutor' && handedIn && (
        <Card title="Your decision" className="section">
          <textarea rows={2} placeholder={`A note for ${learner} (optional)`} value={note} onChange={(e) => setNote(e.target.value)} style={{ width: '100%' }} />
          <div className="row" style={{ marginTop: 10 }}>
            <button className="btn primary" disabled={act.busy} onClick={() => decide('passed')}>Mark as passed</button>
            <button className="btn" disabled={act.busy} onClick={() => decide('needs_work')}>Needs more work</button>
            {a.reviewed_at && <span className="caption">Last decided {fmtDay(a.reviewed_at)}</span>}
          </div>
        </Card>
      )}
      <ErrorBox error={act.error} />
    </div>
  );
}

export default function LessonTests() {
  const { lessonId } = useParams();
  return lessonId ? <Detail key={lessonId} lessonId={lessonId} /> : <List />;
}
