import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useApi } from '../hooks.js';
import { useView } from '../view.jsx';
import LatestLessonHero from '../components/LatestLessonHero.jsx';
import ProgressPanel from '../components/ProgressPanel.jsx';
import { BetweenTheLinesCard } from '../components/BetweenTheLines.jsx';
import { InboxRow, ago } from '../components/AutomationPanel.jsx';
import { Badge, Card, ErrorBox, Loading, agendaLabel, carryOver, fmtDay, fmtDayTime } from '../components/ui.jsx';

const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const longDate = (iso) => new Date(`${iso}T00:00`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });

/** Home: a different first screen for the learner and the tutor, same data. */
export default function Overview() {
  const { view } = useView();
  const stats = useApi('/dashboard/stats');
  const status = useApi('/automation/status');
  const homework = useApi('/homework');
  const settings = useApi('/settings');
  const reloadAll = () => {
    stats.reload();
    status.reload();
    homework.reload();
  };
  useEffect(() => {
    const t = setInterval(status.reload, 30000);
    return () => clearInterval(t);
  }, [status.reload]);

  const s = stats.data;
  if (stats.loading && !s) return <Loading what="Loading" />;
  if (stats.error) return <ErrorBox error={stats.error} retry={stats.reload} />;
  const names = { learner: settings.data?.settings?.learner_name || 'Mohammad', tutor: settings.data?.settings?.tutor_name || 'Fariha' };
  const lessons = s.timeline.flatMap((w) => w.lessons.map((l) => ({ ...l, week: w.week })));
  const props = { s, st: status.data, hw: homework.data || [], names, lessons, reloadAll };
  return view === 'tutor' ? <TutorHome {...props} /> : <StudentHome {...props} />;
}

function Alerts({ st }) {
  if (!st) return null;
  return (
    <>
      {st.alert && (
        <div className={`notice ${st.alert.level === 'warn' ? 'warn' : ''}`} role="alert" style={{ marginBottom: 16 }}>
          <strong>{st.alert.title}.</strong> {st.alert.body}
        </div>
      )}
      {st.credit?.low && (
        <div className="notice warn" role="alert" style={{ marginBottom: 16 }}>
          <strong>{st.credit.ran_out ? 'Claude credit has run out.' : `Claude credit is running low: about $${st.credit.remaining_usd.toFixed(2)} left.`}</strong> After each lesson, open Claude Code and type{' '}
          <code>/process-lesson</code>. It does the same work on your Pro plan.
        </div>
      )}
    </>
  );
}

/** The short "reading between the lines" for the latest lesson (the other person's side). */
function LatestBetween({ st, lessons, names }) {
  const f = st?.files?.find((x) => x.status === 'imported' && x.lesson_id);
  const { data: review } = useApi(f ? `/lessons/${f.lesson_id}/review` : null);
  if (!f || !review) return null;
  const l = lessons.find((x) => x.id === f.lesson_id);
  return <BetweenTheLinesCard review={review} names={names} lessonId={f.lesson_id} lessonNumber={l?.number ?? ''} />;
}

function Head({ s, greeting, lede }) {
  return (
    <div className="page-head">
      <div>
        <div className="eyebrow">{longDate(s.today)}</div>
        <h1 style={{ fontSize: 'var(--fs-2xl)' }}>{greeting}</h1>
        <p className="lede">{lede}</p>
      </div>
    </div>
  );
}

const weekNow = (s) => s.next_lesson?.week ?? 12;

function StudentHome({ s, st, hw, names, lessons, reloadAll }) {
  const inbox = st?.files?.filter((f) => f.status === 'needs_review') || [];
  const toHandIn = hw.filter((h) => !['approved', 'submitted'].includes(h.review_status));
  const pastDue = toHandIn.filter((h) => h.due_date && h.due_date < s.today);
  const next = st?.calendar?.upcoming?.find((e) => e.lesson_id);
  const nl = s.next_lesson;
  return (
    <div>
      <Alerts st={st} />
      <Head s={s} greeting={`Hi ${names.learner}`} lede={`Week ${weekNow(s)} of 12 · ${s.lessons.held} of 24 lessons done.`} />
      <ProgressPanel s={s} />
      <LatestLessonHero status={st} lessons={lessons} tutor={names.tutor} onChange={reloadAll} />
      <LatestBetween st={st} lessons={lessons} names={names} />

      {inbox.length > 0 && (
        <Card title={plural(inbox.length, 'recording') + ' made outside lesson time'} className="section">
          <p className="sub" style={{ marginTop: -6 }}>Was it a lesson? Pick the lesson and import it, or ignore it.</p>
          <ul className="decision-list">
            {inbox.map((f) => <InboxRow key={f.id} f={f} onDone={reloadAll} compact />)}
          </ul>
        </Card>
      )}

      <div className="section grid cols-2">
        <section className="card answer">
          <span className="eyebrow">Next lesson</span>
          {next || nl ? (
            <>
              <span className="num-lg">{fmtDay(next?.starts_at || nl.planned_date)}</span>
              <span className="sub">
                {next ? `${new Date(next.starts_at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })} · ` : nl.scheduled_time ? `${nl.scheduled_time} · ` : ''}
                Lesson {next?.lesson_number ?? nl.number} · {next?.lesson_title ?? nl.title}
              </span>
              <Link className="btn" to={`/schedule/${next?.lesson_id ?? nl.id}?tab=plan`}>See the plan</Link>
            </>
          ) : (
            <span className="sub">All 24 lessons are done.</span>
          )}
        </section>
        <section className="card answer">
          <span className="eyebrow">To hand in</span>
          <span className="num-lg">{toHandIn.length}</span>
          {toHandIn.length ? (
            pastDue.length ? <span className="sub" style={{ color: 'var(--warn-text)', fontWeight: 600 }}>{pastDue.length} past {pastDue.length === 1 ? 'its' : 'their'} due date</span> : <span className="sub">All on time</span>
          ) : (
            <span className="sub">Nothing to hand in</span>
          )}
          <Link className="btn" to="/schedule/homework">Open homework</Link>
        </section>
      </div>

      <Timeline s={s} title="Your 12 weeks" />
      <AutomationStrip st={st} />
    </div>
  );
}

function TutorHome({ s, st, hw, names, lessons, reloadAll }) {
  const pending = useApi('/review/pending');
  const briefing = useApi('/briefing');
  const lessonOfTranscript = Object.fromEntries((st?.files || []).filter((f) => f.transcript_id).map((f) => [f.transcript_id, f.lesson_id]));
  const findings = (pending.data || []).flatMap((a) => (a.matches || []).filter((m) => m.review_status === 'pending').map((m) => ({ ...m, lesson_id: lessonOfTranscript[a.transcript_id] })));
  const findingLessons = [...new Set(findings.map((m) => m.lesson_id).filter(Boolean))].map((id) => lessons.find((l) => l.id === id)?.number).filter(Boolean);
  const submitted = hw.filter((h) => h.review_status === 'submitted');
  const inbox = st?.files?.filter((f) => f.status === 'needs_review') || [];
  const warnings = s.warnings.filter((w) => ['missing_transcript', 'session_without_transcript', 'unanalysed_transcript'].includes(w.type));
  const overdue = s.overdue.filter((o) => o.type === 'lesson' || o.type === 'domain_assessment');
  const count = (findings.length ? 1 : 0) + (submitted.length ? 1 : 0) + inbox.length + warnings.length + overdue.length;
  const b = briefing.data;

  return (
    <div>
      <Alerts st={st} />
      <Head s={s} greeting={`Hi ${names.tutor}`} lede={`${names.learner} is in week ${weekNow(s)} of 12 · ${s.lessons.held} of 24 lessons done.`} />
      <ProgressPanel s={s} />
      <LatestLessonHero status={st} lessons={lessons} tutor={names.tutor} onChange={() => { reloadAll(); pending.reload(); }} />
      <LatestBetween st={st} lessons={lessons} names={names} />

      <div className="section grid cols-2">
        <Card title="Needs your decision" actions={count > 0 && <Badge tone="warn">{count}</Badge>}>
          {count === 0 ? (
            <p className="sub">Nothing needs you. Everything from the last lesson was clear enough to fill in on its own.</p>
          ) : (
            <ul className="decision-list">
              {findings.length > 0 && (
                <li>
                  <span>
                    {plural(findings.length, 'thing')} Claude wasn't sure about{findingLessons.length ? ` in Lesson ${findingLessons.join(', ')}` : ''}
                  </span>
                  <Link className="btn small" to="/intelligence">Check</Link>
                </li>
              )}
              {submitted.length > 0 && (
                <li>
                  <span>{plural(submitted.length, 'homework task')} handed in, waiting for you</span>
                  <Link className="btn small" to="/schedule/homework">Decide</Link>
                </li>
              )}
              {inbox.map((f) => (
                <li key={`f${f.id}`} className="block">
                  <div className="sub" style={{ marginBottom: 4 }}>Recording made outside lesson time. Was it a lesson?</div>
                  <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
                    <InboxRow f={f} onDone={reloadAll} compact />
                  </ul>
                </li>
              ))}
              {warnings.map((w, i) => (
                <li key={`w${i}`}>
                  <span>{w.message}</span>
                  {(w.lesson_id || w.session_id) && (
                    <Link className="btn small" to={w.lesson_id ? `/schedule/${w.lesson_id}` : `/sessions/${w.session_id}`}>Open</Link>
                  )}
                </li>
              ))}
              {overdue.map((o, i) => (
                <li key={`o${i}`}>
                  <span>{o.type === 'lesson' ? `${o.label}: date passed. Mark it done or missed.` : `${o.label}: not tried yet`}</span>
                  {o.id && o.type === 'lesson' && <Link className="btn small" to={`/schedule/${o.id}?tab=details`}>Open</Link>}
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Next lesson plan">
          {b?.lesson ? (
            <>
              <div className="eyebrow">
                Lesson {b.lesson.number} ·{' '}
                {(() => {
                  const time = b.lesson.scheduled_time || (s.next_lesson?.id === b.lesson.id ? s.next_lesson.scheduled_time : null);
                  return time ? fmtDayTime(`${b.lesson.planned_date}T${time}`) : fmtDay(b.lesson.planned_date);
                })()}
              </div>
              <h3 style={{ fontSize: 'var(--fs-md)', margin: '2px 0 8px' }}>{b.lesson.title}</h3>
              <ul className="agenda">
                {(b.agenda || []).map((a, i) => (
                  <li key={i}>
                    <span className="min">{a.minutes} min</span>
                    <span>{agendaLabel(a.item, { carry_over_gaps: carryOver(b) })}</span>
                  </li>
                ))}
              </ul>
              <div className="row" style={{ marginTop: 8, gap: 4 }}>
                <Link className="btn quiet" to={`/schedule/${b.lesson.id}?tab=plan`}>Open full plan</Link>
                <Link className="btn quiet" to="/intelligence">Claude's suggested format</Link>
              </div>
            </>
          ) : briefing.loading ? (
            <Loading />
          ) : (
            <p className="sub">All lessons are done.</p>
          )}
        </Card>
      </div>

      <Card title="Modules and tests" className="section" actions={<span className="sub">{s.mastery.verified_passed} of 24 skills verified</span>}>
        <div className="module-rows">
          {s.domains.map((d, i) => {
            const r = d.domain_assessment.latest_result;
            return [
              <span key={`n${d.id}`}>
                <span className="faint">Module {i + 1}</span> · {d.name}
              </span>,
              <div key={`b${d.id}`} className="bar thin" title={`${d.coverage.covered} of 16 exercises taught`}>
                <span style={{ width: `${(d.coverage.covered / 16) * 100}%` }} />
              </div>,
              <span key={`v${d.id}`} className="v faint" style={{ fontSize: 13 }}>
                {d.mastered} of 4 verified
              </span>,
              <span key={`t${d.id}`}>{r ? <Badge status={r}>Module test {r === 'pass' ? 'passed' : 'failed'}</Badge> : <Badge>Test not tried</Badge>}</span>,
            ];
          })}
        </div>
      </Card>

      <Timeline s={s} title="12 weeks" />
      <AutomationStrip st={st} />
    </div>
  );
}

function Timeline({ s, title }) {
  const next = s.next_lesson;
  const verb = { held: 'done', missed: 'missed', planned: 'planned' };
  return (
    <Card title={title} className="section">
      <div className="timeline" role="list">
        {s.timeline.map((w) => (
          <div key={w.week} className="tl-week" role="listitem">
            <div className="wk">Wk {w.week}</div>
            {w.lessons.map((l) => (
              <Link
                key={l.id}
                to={`/schedule/${l.id}`}
                className={`tl-lesson ${l.status} ${next?.id === l.id ? 'next' : ''}`}
                title={`Lesson ${l.number}: ${l.title} — ${verb[l.status] || l.status} · ${l.coverage.covered} of ${l.coverage.total} exercises taught${l.domain_assessment_after ? ' · module test after this lesson' : ''}`}
              >
                <span>
                  L{l.number} {l.status === 'held' ? '✓' : l.status === 'missed' ? '✕' : ''}
                </span>
                <span className="mini"><span style={{ width: `${(l.coverage.covered / 4) * 100}%` }} /></span>
                {l.domain_assessment_after && <span className="test-dot" aria-label="Module test after this lesson" />}
              </Link>
            ))}
          </div>
        ))}
      </div>
      <p className="caption" style={{ marginTop: 10, marginBottom: 0 }}>
        ✓ done · ✕ missed · outlined = next lesson · blue line = exercises taught · purple dot = module test after this lesson
      </p>
    </Card>
  );
}

function AutomationStrip({ st }) {
  if (!st) return null;
  const configured = st.watcher.enabled || st.calendar.configured || st.calendar.synced_by_pc;
  return (
    <div className="section notice strip">
      {configured ? (
        <>
          {st.watcher.enabled && (
            <span>
              <span className="live-dot" aria-hidden="true">●</span> {st.paused ? 'Paused in sample-data mode' : 'Watching for new recordings'}
            </span>
          )}
          {(st.calendar.configured || st.calendar.synced_by_pc) && <span>Calendar synced {ago(st.calendar.last_sync)}</span>}
          {st.credit?.remaining_usd != null && <span>Claude credit about ${st.credit.remaining_usd.toFixed(2)} left</span>}
        </>
      ) : (
        <span>Automate after-lesson updates: connect your calendar and the Hearsay folder in Settings.</span>
      )}
      <Link to="/settings#automation" className="btn quiet small" style={{ marginLeft: 'auto' }}>Automation settings</Link>
    </div>
  );
}
