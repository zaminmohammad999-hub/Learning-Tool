import { Link } from 'react-router-dom';
import { useView } from '../view.jsx';
import { Badge } from './ui.jsx';

/**
 * "Reading between the lines": Claude's interpretation of what the OTHER person seems to be hinting at.
 * Student view shows the tutor's side; Tutor view shows the learner's side. Always labelled as interpretation.
 */
export function perspectiveFor(view, review, names) {
  if (!review) return null;
  if (view === 'tutor') {
    const p = review.learner_perspective;
    if (!p) return { who: names.learner, missing: true };
    return { who: names.learner, hints: p.hints || [], analysis: p.analysis, lists: [['Seemed unsure about', p.struggles], ['Seemed comfortable with', p.confident], [`Questions ${names.learner} asked`, p.questions]] };
  }
  const p = review.tutor_perspective;
  if (!p) return { who: names.tutor, missing: true };
  return { who: names.tutor, hints: p.hints || [], analysis: p.analysis, lists: [] };
}

export function InterpretationNote({ who }) {
  return (
    <div className="notice interp-note" role="note">
      <Badge tone="mastery">AI interpretation</Badge> Claude's reading of what {who} said, not {who}'s own words. It can be wrong. If something here matters, talk to {who} about it.
    </div>
  );
}

function Line({ seg, sessionId }) {
  if (!seg) return null;
  return sessionId ? (
    <Link to={`/sessions/${sessionId}`} className="caption" style={{ whiteSpace: 'nowrap' }}>line #{seg}</Link>
  ) : (
    <span className="caption">line #{seg}</span>
  );
}

/** Full version, for the lesson page. */
export default function BetweenTheLines({ review, names, sessionId }) {
  const { view } = useView();
  const p = perspectiveFor(view, review, names);
  if (!review) return <p className="sub">This appears once the lesson recording has been reviewed by Claude.</p>;
  if (p.missing || (!p.hints.length && !p.analysis))
    return (
      <div className="stack">
        <InterpretationNote who={p.who} />
        <p className="sub">
          Not read for this lesson yet.
          {view === 'tutor' && ' New lessons get it automatically. For earlier lessons, run npm run read-between-lines --prefix server in the Learning-Tool folder on the PC.'}
        </p>
      </div>
    );
  return (
    <div className="stack" style={{ gap: 16 }}>
      <InterpretationNote who={p.who} />
      {p.hints.length > 0 && (
        <div>
          <h3>What {p.who} seems to be hinting at</h3>
          <ul className="hint-list">
            {p.hints.map((h, i) => (
              <li key={i}>
                <span>{h.text}</span> <Line seg={h.evidence_segment} sessionId={sessionId} />
              </li>
            ))}
          </ul>
        </div>
      )}
      {p.analysis && (
        <div>
          <h3>How {p.who} seems to be thinking</h3>
          <p style={{ fontSize: 14, margin: 0 }}>{p.analysis}</p>
        </div>
      )}
      {p.lists.some(([, items]) => items?.length) && (
        <div className="grid cols-3">
          {p.lists.map(([title, items]) =>
            items?.length ? (
              <div key={title}>
                <h3>{title}</h3>
                <ul style={{ margin: 0, paddingLeft: 20, fontSize: 14 }}>{items.map((x, i) => <li key={i}>{x}</li>)}</ul>
              </div>
            ) : null
          )}
        </div>
      )}
    </div>
  );
}

/** Short version, for Home: up to two hints and a link to the lesson. */
export function BetweenTheLinesCard({ review, names, lessonId, lessonNumber }) {
  const { view } = useView();
  const p = perspectiveFor(view, review, names);
  if (!p || p.missing) return null;
  const items = p.hints.length ? p.hints.slice(0, 2).map((h) => h.text) : p.analysis ? [p.analysis.split(/(?<=\.)\s/).slice(0, 2).join(' ')] : [];
  if (!items.length) return null;
  return (
    <section className="card section interp-card">
      <div className="card-head">
        <h2>Reading between the lines</h2>
        <Badge tone="mastery">AI interpretation</Badge>
      </div>
      <p className="caption" style={{ marginTop: -6 }}>What {p.who} seemed to be hinting at in Lesson {lessonNumber}. Claude's reading, not {p.who}'s words.</p>
      <ul className="hint-list">{items.map((t, i) => <li key={i}>{t}</li>)}</ul>
      <Link className="btn quiet" style={{ marginLeft: -8, marginTop: 4 }} to={`/schedule/${lessonId}?tab=between`}>See the full reading</Link>
    </section>
  );
}
