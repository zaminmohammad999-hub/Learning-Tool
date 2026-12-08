import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { useAction, useApi } from '../hooks.js';
import { ErrorBox, fmtDay } from './ui.jsx';

const stepOf = (f, name) => (f?.pipeline || []).find((p) => p.step === name);
const stateOf = (p) => (!p ? 'todo' : p.status === 'done' ? 'done' : p.status === 'failed' ? 'failed' : 'todo');

/**
 * The 10-second story: the latest lesson was recorded, translated, analysed by Claude and filled in.
 * Shared by the Student and Tutor homes.
 */
export default function LatestLessonHero({ status, lessons, tutor = 'Fariha', onChange }) {
  const f = status?.files?.find((x) => x.status === 'imported' && x.lesson_id) || status?.files?.find((x) => x.status === 'imported');
  const lessonId = f?.lesson_id;
  const { data: review } = useApi(lessonId ? `/lessons/${lessonId}/review` : null);
  const undo = useAction();

  if (!f) {
    return (
      <section className="hero" aria-label="Latest lesson">
        <div>
          <div className="eyebrow">No lessons recorded yet</div>
          <h2>Record your first lesson with Hearsay</h2>
          <p className="sub">When it's saved, it is translated, analysed and filled in here automatically.</p>
        </div>
        <div className="hero-foot">
          <Link to="/settings#automation" className="btn quiet">Set up automation</Link>
        </div>
      </section>
    );
  }

  const lesson = lessons?.find((l) => l.id === lessonId);
  const summary = f.auto_summary;
  const translate = stepOf(f, 'translate');
  const analysis = stepOf(f, 'claude_analysis') || stepOf(f, 'rule_based_analysis');
  const applied = stepOf(f, 'auto_apply');
  const reviewed = stepOf(f, 'lesson_review');
  const filled = applied?.status === 'done' && (!reviewed || reviewed.status === 'done') ? 'done' : stateOf(applied);
  const urdu = f.language === 'ur';
  const nObjectives = review?.objectives?.length;
  const fillParts = [];
  if (summary?.approved?.length) fillParts.push(`${summary.approved.length} progress update${summary.approved.length === 1 ? '' : 's'}`);
  if (summary?.feedback_id) fillParts.push('feedback · homework');

  const steps = [
    { label: 'Recorded', sub: urdu ? 'Hearsay · Urdu and English' : 'Hearsay', state: 'done' },
    {
      label: 'Translated',
      sub: urdu ? 'Urdu → English' : 'Already in English',
      state: urdu ? stateOf(translate) : 'done',
    },
    {
      label: 'Analysed by Claude',
      sub: nObjectives ? `${nObjectives} objectives scored` : analysis?.status === 'done' ? 'Matched to the course' : 'Waiting',
      state: stateOf(analysis),
    },
    { label: 'Filled in', sub: fillParts.join(' · ') || 'Progress, feedback, homework', state: filled },
  ];
  const icon = { done: '✓', failed: '!', todo: '…' };
  const left = summary?.left_for_review?.length || 0;

  return (
    <section className="hero" aria-label="Latest lesson">
      <div>
        <div className="eyebrow">
          Latest lesson · {fmtDay(f.recorded_at)}
          {f.duration_minutes ? ` · ${f.duration_minutes} min` : ''}
        </div>
        <h2>{lesson ? `Lesson ${lesson.number} · ${lesson.title}` : 'Lesson recording'}</h2>
        <ol className="steps">
          {steps.map((s) => (
            <li key={s.label} className={`step ${s.state === 'done' ? '' : s.state}`}>
              <span className="dot" aria-hidden="true">{icon[s.state]}</span>
              <strong>{s.label}</strong>
              <span>{s.sub}</span>
              <span className="sr-only">{s.state === 'done' ? 'done' : s.state === 'failed' ? 'failed' : 'not done yet'}</span>
            </li>
          ))}
        </ol>
      </div>
      {review && (
        <div className="hero-score">
          <span className="num-hero">{review.overall_score}%</span>
          <span className="sub" style={{ fontWeight: 600, color: 'var(--text)' }}>Lesson score</span>
          <span className="caption">how much of this lesson's {nObjectives} objectives it covered</span>
        </div>
      )}
      <div className="hero-foot">
        {lessonId && (
          <Link to={`/schedule/${lessonId}?tab=review`} className="btn primary">
            Open lesson review
          </Link>
        )}
        {f.session_id && (
          <Link to={`/sessions/${f.session_id}`} className="btn quiet">
            Listen and read the transcript
          </Link>
        )}
        {summary && f.transcript_id && (
          <span className="note">
            {f.auto_undone_at ? (
              'Automatic updates were undone'
            ) : (
              <>
                Filled in automatically{left ? ` · ${left} left for ${tutor} to check` : ''}
                <button
                  type="button"
                  className="btn quiet small"
                  disabled={undo.busy}
                  onClick={() =>
                    window.confirm('Undo the automatic updates from this lesson? The findings go back to Review & plan for you to decide.') &&
                    undo.run(async () => {
                      await api.post(`/transcripts/${f.transcript_id}/auto-apply/undo`);
                      onChange?.();
                    })
                  }
                >
                  Undo
                </button>
              </>
            )}
          </span>
        )}
        <ErrorBox error={undo.error} />
      </div>
    </section>
  );
}
