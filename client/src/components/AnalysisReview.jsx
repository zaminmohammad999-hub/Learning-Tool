import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { useAction } from '../hooks.js';
import { Badge, ErrorBox, label } from './ui.jsx';

const CATEGORY = {
  discussed: 'Discussed',
  demonstrated: 'Demonstrated',
  independently_completed: 'Done independently',
  not_started: 'Not started',
  needs_practice: 'Needs practice',
};

function MatchRow({ m, onDecided }) {
  const [mode, setMode] = useState(null);
  const [cat, setCat] = useState(m.category === 'uncertain' ? 'discussed' : m.category);
  const [exId, setExId] = useState(m.exercise_id);
  const [note, setNote] = useState('');
  const act = useAction();
  const decide = (decision, extra = {}) =>
    act.run(async () => {
      await api.post(`/matches/${m.id}/decision`, { decision, note: note || undefined, ...extra });
      onDecided?.();
    });
  const reviewed = m.review_status !== 'pending';

  const uncertain = m.category === 'uncertain';
  const colHead = { fontSize: 12, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--text-3)', marginBottom: 4 };
  return (
    <div className="review-row">
      <div>
        <div style={colHead}>What Claude heard</div>
        <div className="row" style={{ gap: 6 }}>
          <Badge tone={uncertain ? 'warn' : 'info'}>{uncertain ? 'Not sure' : CATEGORY[m.category] || label(m.category)}</Badge>
          <Badge>{Math.round(m.confidence * 100)}% sure</Badge>
        </div>
        <p style={{ fontSize: 14, marginTop: 6 }}>{m.rationale}</p>
        {m.facets?.all?.length > 0 && (
          <div className="row" style={{ gap: 4 }}>
            {m.facets.found.map((f) => <Badge key={f} tone="good">✓ {f} shown</Badge>)} {m.facets.missing.map((f) => <Badge key={f} tone="warn">✗ {f} not shown</Badge>)}
          </div>
        )}
      </div>
      <div>
        <div style={colHead}>Course exercise</div>
        <div style={{ fontWeight: 500 }} title={m.exercise_id}>{m.exercise_description}</div>
        <div className="caption" style={{ marginTop: 2 }}>Recorded progress now: {CATEGORY[m.current_status] || label(m.current_status)}</div>
        {m.already_approved_category && <div className="caption">Already counted from this recording as {CATEGORY[m.already_approved_category] || label(m.already_approved_category)}; approving again won't count it twice.</div>}
      </div>
      <div>
        <div style={colHead}>From the recording</div>
        <div className="quote">
          {m.timecode ? `[${m.timecode}] ` : `[line ${m.segment_seq}] `}
          {m.speaker ? `${m.speaker}: ` : ''}
          {m.snippet}
        </div>
        {m.extra_snippets?.length > 0 && (
          <details>
            <summary style={{ fontSize: '0.8rem' }}>{m.extra_snippets.length} more supporting line(s)</summary>
            {m.extra_snippets.map((s, i) => (
              <div key={i} className="quote" style={{ marginTop: 4 }}>
                {s.timecode ? `[${s.timecode}] ` : `[line ${s.seq}] `}
                {s.speaker ? `${s.speaker}: ` : ''}
                {s.text}
              </div>
            ))}
          </details>
        )}
        <div className="row" style={{ marginTop: 8 }}>
          {reviewed ? (
            <Badge status={m.review_status}>{m.review_status}{m.final_category ? ` as ${label(m.final_category)}` : ''}</Badge>
          ) : (
            uncertain ? (
              <>
                <button className="btn small primary" disabled={act.busy} onClick={() => setMode(mode === 'adjust' ? null : 'adjust')}>Count it as…</button>
                <button className="btn small danger" disabled={act.busy} onClick={() => decide('reject')}>Reject</button>
              </>
            ) : (
              <>
                <button className="btn small primary" disabled={act.busy} onClick={() => decide('approve')}>Approve</button>
                <button className="btn small" disabled={act.busy} onClick={() => setMode(mode === 'adjust' ? null : 'adjust')}>Adjust…</button>
                <button className="btn small danger" disabled={act.busy} onClick={() => decide('reject')}>Reject</button>
              </>
            )
          )}
        </div>
        {mode === 'adjust' && !reviewed && (
          <div className="row" style={{ marginTop: 6 }}>
            <select value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Count it as">
              <option value="discussed">Discussed</option>
              <option value="demonstrated">Demonstrated</option>
              <option value="independently_completed">Done independently</option>
            </select>
            <label className="row" style={{ gap: 4, fontSize: 13, color: 'var(--text-2)', alignItems: 'center' }}>
              Exercise code
              <input type="text" value={exId} onChange={(e) => setExId(e.target.value.trim())} style={{ width: 110 }} />
            </label>
            <input type="text" placeholder="Reason" value={note} onChange={(e) => setNote(e.target.value)} style={{ flex: 1, minWidth: 120 }} />
            <button className="btn small primary" disabled={act.busy} onClick={() => decide('adjust', { final_category: cat, exercise_id: exId !== m.exercise_id ? exId : undefined })}>
              Save adjustment
            </button>
          </div>
        )}
        <ErrorBox error={act.error} />
      </div>
    </div>
  );
}

const EXTRACTION_LABELS = {
  commands_executed: 'Commands executed',
  commands_mentioned_only: 'Commands only mentioned (not executed)',
  difficulties: 'Difficulties',
  tutor_feedback: 'Tutor feedback remarks',
  homework: 'Homework',
  unresolved_questions: 'Questions / possibly unresolved',
  decisions: 'Decisions',
};

/** Side-by-side review: AI/rule suggestion → curriculum item → cited evidence, with Approve / Reject / Adjust. */
export default function AnalysisReview({ analysis: a, onDecided, showHeader = true, onlyPending = false }) {
  const pending = a.matches.filter((m) => m.review_status === 'pending');
  const act = useAction();
  if (onlyPending)
    return (
      <div>
        {pending.map((m) => <MatchRow key={m.id} m={m} onDecided={onDecided} />)}
      </div>
    );
  const approveHighConfidence = () =>
    act.run(async () => {
      const decisions = pending.filter((m) => m.category !== 'uncertain' && m.confidence >= 0.7).map((m) => ({ match_id: m.id, decision: 'approve' }));
      if (decisions.length) await api.post('/matches/decisions', { decisions });
      onDecided?.();
    });
  return (
    <div>
      {showHeader && (
        <div className="row between">
          <div className="sub">
            {a.method === 'claude' ? 'Claude' : 'Keyword matcher (not AI)'} ·{' '}
            {new Date(a.created_at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
          </div>
          <div className="row">
            {pending.length ? <Badge tone="warn">{pending.length} to check</Badge> : <Badge tone="good">✓ All decided</Badge>}
            {pending.length > 0 && (
              <button className="btn small" disabled={act.busy} onClick={approveHighConfidence} title="Approves non-uncertain suggestions with confidence ≥ 70%. Review the rest individually.">
                Approve all 70%+ sure
              </button>
            )}
          </div>
        </div>
      )}
      <ErrorBox error={act.error} />
      {a.status === 'failed' && <div className="error">Analysis failed: {a.error}</div>}
      {a.warnings?.length > 0 && (
        <div className="notice warn" style={{ marginTop: 8 }}>
          {a.warnings.map((w, i) => <div key={i}>⚠ {w}</div>)}
        </div>
      )}
      {a.gaps?.length > 0 && (
        <div className="notice" style={{ marginTop: 8 }}>
          <strong>Not shown in this recording</strong> <span className="faint">(not proof it was never taught)</span>
          <ul style={{ margin: '4px 0 0', paddingLeft: 18 }}>
            {a.gaps.map((g, i) => (
              <li key={i} title={g.exercise_id}>
                {String(g.message).replace(/^[A-Z0-9-]+ \((.*?)\)\s*—.*$/, '$1').replace(/\s*\(part of [A-Z0-9-]+\)\.?$/, '').replace(/^[A-Z0-9]+-[A-Z0-9-]+:\s*/, '')}
              </li>
            ))}
          </ul>
        </div>
      )}
      <div style={{ marginTop: 8 }}>
        {a.matches.length ? a.matches.map((m) => <MatchRow key={m.id} m={m} onDecided={onDecided} />) : <p className="faint">No curriculum matches were proposed.</p>}
      </div>
      {a.extraction && (
        <details style={{ marginTop: 8 }}>
          <summary><strong>Extracted session details</strong> <span className="faint">({a.extraction.method === 'claude' ? 'Claude' : 'heuristic'})</span></summary>
          <div className="grid cols-2" style={{ marginTop: 8 }}>
            {Object.entries(EXTRACTION_LABELS).map(([k, title]) =>
              a.extraction[k]?.length ? (
                <div key={k}>
                  <h3>{title}</h3>
                  <ul style={{ paddingLeft: 18, margin: 0, fontSize: '0.85rem' }}>
                    {a.extraction[k].map((it, i) => (
                      <li key={i}>
                        {it.command && <code>{it.command}</code>} {it.timecode && <span className="faint">[{it.timecode}]</span>} {it.command ? <span className="faint">{it.text}</span> : it.text}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null
            )}
          </div>
          {a.extraction.topics?.length > 0 && <p>Topics: {a.extraction.topics.join(', ')}</p>}
        </details>
      )}
      <p style={{ fontSize: '0.8rem' }} className="faint">
        Approving records evidence and can raise an exercise's progress (never lowers it). It never verifies a skill: that needs a <Link to="/assessments">skill test</Link>.
      </p>
    </div>
  );
}
