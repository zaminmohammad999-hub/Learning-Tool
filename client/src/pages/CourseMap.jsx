import { useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useApi } from '../hooks.js';
import { useView } from '../view.jsx';
import { Badge, ErrorBox, Loading, PageHead, fmtShort } from '../components/ui.jsx';
import { AssessmentBadge } from './LessonTests.jsx';

/**
 * Course map: the whole course on one page, opened from Home's Progress card.
 * Every lesson by module: held or not, topics covered, assessment, and (expand) what mastering it lets you do.
 * A lesson is mastered when its topic is fully covered AND its assessment has passed.
 */
export default function CourseMap() {
  const { view } = useView();
  const { hash } = useLocation();
  const tests = useApi('/lesson-assessments');
  const schedule = useApi('/schedule');
  const { data: set } = useApi('/settings');
  const learner = set?.settings?.learner_name || 'Mohammad';

  useEffect(() => {
    if (hash && tests.data && schedule.data) document.getElementById(hash.slice(1))?.scrollIntoView({ block: 'start' });
  }, [hash, tests.data, schedule.data]);

  if ((tests.loading && !tests.data) || (schedule.loading && !schedule.data)) return <Loading what="Loading the course" />;
  if (tests.error || schedule.error) return <ErrorBox error={tests.error || schedule.error} retry={() => { tests.reload(); schedule.reload(); }} />;

  const lessons = Object.fromEntries(schedule.data.flatMap((w) => w.lessons).map((l) => [l.id, l]));
  const nextId = schedule.data.flatMap((w) => w.lessons).find((l) => l.status === 'planned')?.id;
  const rows = tests.data;
  const covered = (a) => a.coverage.total > 0 && a.coverage.covered >= a.coverage.total;
  const mastered = (a) => covered(a) && a.state === 'passed';
  const held = rows.filter((a) => a.lesson_status === 'held').length;
  const taught = rows.reduce((n, a) => n + a.coverage.covered, 0);
  const modules = [...new Map(rows.map((a) => [a.domain_id, a.domain_name])).entries()];
  const you = view === 'tutor' ? `${learner} will be` : "you'll be";

  return (
    <div>
      <Link to="/" className="btn quiet small" style={{ marginLeft: -8 }}>← Home</Link>
      <PageHead
        title="Course map"
        lede={`All 24 lessons. A lesson is mastered when its topics are fully covered and its assessment has passed. Open a lesson to see what ${you} able to do once it's mastered.`}
      >
        <span className="sub">{held} of 24 held · {taught} of 96 exercises taught</span>
        <Badge tone="mastery">★ {rows.filter(mastered).length} mastered</Badge>
      </PageHead>

      {modules.map(([id, name], mi) => {
        const items = rows.filter((a) => a.domain_id === id);
        const cov = items.reduce((n, a) => n + a.coverage.covered, 0);
        const tot = items.reduce((n, a) => n + a.coverage.total, 0) || 16;
        return (
          <section key={id} id={id} className="card section course-module">
            <div className="card-head">
              <h2>Module {mi + 1} · {name}</h2>
              <span className="sub">{cov} of {tot} exercises taught · {items.filter(mastered).length} of 4 mastered</span>
            </div>
            <div className="bar" role="progressbar" aria-label={`${name}: exercises taught`} aria-valuenow={cov} aria-valuemin={0} aria-valuemax={tot} style={{ marginBottom: 8 }}>
              <span style={{ width: `${(cov / tot) * 100}%` }} />
            </div>
            <div className="course-rows">
              {items.map((a) => {
                const l = lessons[a.lesson_id] || {};
                const kind = a.lesson_status === 'held' ? 'held' : a.lesson_status === 'missed' ? 'missed' : a.lesson_id === nextId ? 'next' : 'planned';
                const icon = { held: '✓', missed: '✕', next: '●', planned: '○' }[kind];
                const when = a.lesson_status === 'held' ? l.held_date || l.planned_date : l.planned_date;
                return (
                  <details key={a.lesson_id} className={`course-row ${mastered(a) ? 'mastered' : ''}`}>
                    <summary>
                      <span className={`i ${kind}`} role="img" aria-label={{ held: 'Held', missed: 'Missed', next: 'Next lesson', planned: 'Planned' }[kind]}>{icon}</span>
                      <span className="t"><span className="faint">L{a.number}</span> {a.title}</span>
                      <span className="d">{when ? fmtShort(when) : ''}</span>
                      <span className="c" title={`${a.coverage.covered} of ${a.coverage.total} topics covered`}>
                        <span className="bar thin"><span style={{ width: `${(a.coverage.covered / (a.coverage.total || 4)) * 100}%` }} /></span>
                        <span className="faint">{a.coverage.covered}/{a.coverage.total}</span>
                      </span>
                      <span className="s">{mastered(a) ? <Badge tone="mastery">★ Mastered</Badge> : <AssessmentBadge a={a} view={view} learner={learner} />}</span>
                    </summary>
                    <div className="course-detail">
                      {a.mastery && (
                        <>
                          <p className="outcome-summary">{a.mastery.summary}</p>
                          <div className="caption" style={{ marginBottom: 4 }}>Once it's mastered, {you} able to:</div>
                          <ul className="outcome-list">{a.mastery.examples.map((x, i) => <li key={i}>{x}</li>)}</ul>
                        </>
                      )}
                      <div className="row" style={{ gap: 6 }}>
                        <Link className="btn small" to={`/schedule/${a.lesson_id}`}>Open lesson</Link>
                        <Link className="btn small" to={`/tests/${a.lesson_id}`}>Assessment</Link>
                      </div>
                    </div>
                  </details>
                );
              })}
            </div>
          </section>
        );
      })}
      <p className="caption section">
        ✓ held · ● next lesson · ○ planned · bar = topics covered in the lessons · ★ mastered = topics covered and assessment passed
        {view === 'tutor' && (
          <>
            {' · '}
            <Link to="/curriculum/exercises">Edit exercises</Link>
          </>
        )}
      </p>
    </div>
  );
}
