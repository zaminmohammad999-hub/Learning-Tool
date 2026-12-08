// Lesson assessments: for each lesson, 4 practical tasks (one per lesson exercise, handed in as a screen-recording
// link) and 4 multiple-choice questions. The learner saves as they go, then submits; the tutor then marks it
// Passed or Needs more work. The tasks and questions come from data/lesson_assessments.json.
import fs from 'node:fs';
import path from 'node:path';
import { getDb, nowIso } from '../db/connection.js';
import { DATA_DIR } from '../config.js';
import { HttpError, notFound, audit, isCovered } from './common.js';

const db = () => getDb();
let bank;
export function questionBank() {
  if (!bank) bank = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'lesson_assessments.json'), 'utf8'));
  return bank;
}

/** A fixed shuffle per question, so the right answer isn't always in the same place (same order every time). */
function order(lessonId, qi, n) {
  let seed = [...`${lessonId}#${qi}`].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
  const idx = [...Array(n).keys()];
  for (let i = n - 1; i > 0; i--) {
    seed = (seed * 1103515245 + 12345) >>> 0;
    const j = seed % (i + 1);
    [idx[i], idx[j]] = [idx[j], idx[i]];
  }
  return idx;
}

const parse = (s, fallback) => {
  try {
    return s ? JSON.parse(s) : fallback;
  } catch {
    return fallback;
  }
};

function lessonRows() {
  return db()
    .prepare(
      `SELECT l.id, l.number, l.week, l.title, l.domain_id, d.name AS domain_name, d.sort_order AS domain_order,
              COALESCE(lp.status, 'planned') AS lesson_status, lp.held_date
       FROM lessons l JOIN learning_domains d ON d.id = l.domain_id LEFT JOIN lesson_progress lp ON lp.lesson_id = l.id
       ORDER BY l.number`
    )
    .all();
}

function exercisesOf(lessonId) {
  return db()
    .prepare(
      `SELECT e.id, e.description, p.status, p.coverage_confirmed FROM practical_exercises e
       JOIN core_competencies cc ON cc.id = e.competency_id
       LEFT JOIN exercise_progress p ON p.exercise_id = e.id
       WHERE cc.lesson_id = ? AND e.is_canonical = 1 ORDER BY e.sort_order`
    )
    .all(lessonId);
}

const rowOf = (lessonId) => db().prepare('SELECT * FROM lesson_assessments WHERE lesson_id = ?').get(lessonId);

/**
 * Where a lesson's assessment stands:
 * not_due (lesson not held yet) · not_attempted (held, nothing submitted; a saved draft still counts as not attempted
 * for the tutor) · submitted · passed · needs_work.
 */
function stateOf(lesson, row) {
  if (row && row.status !== 'draft') return row.status;
  if (lesson.lesson_status === 'held') return 'not_attempted';
  return 'not_due';
}

/** Every lesson's assessment, for the list page; also what mastery of each lesson looks like. */
export function listAssessments() {
  const rows = Object.fromEntries(db().prepare('SELECT * FROM lesson_assessments').all().map((r) => [r.lesson_id, r]));
  return lessonRows().map((l) => {
    const row = rows[l.id];
    const ex = exercisesOf(l.id);
    const content = questionBank()[l.id] || {};
    return {
      lesson_id: l.id,
      number: l.number,
      week: l.week,
      title: l.title,
      domain_id: l.domain_id,
      domain_name: l.domain_name,
      lesson_status: l.lesson_status,
      state: stateOf(l, row),
      started: Boolean(row && row.status === 'draft' && (parse(row.links_json, []).some(Boolean) || parse(row.answers_json, []).some((a) => a != null))),
      mcq_score: row && row.status !== 'draft' ? row.mcq_score : null,
      submitted_at: row?.submitted_at || null,
      reviewed_at: row?.reviewed_at || null,
      coverage: { covered: ex.filter((e) => isCovered(e.status, e.coverage_confirmed)).length, total: ex.length },
      mastery: content.mastery || null,
    };
  });
}

/** One lesson's assessment: the tasks, the questions (answers only once submitted) and what has been handed in. */
export function getAssessment(lessonId) {
  const lesson = lessonRows().find((l) => l.id === lessonId);
  if (!lesson) throw notFound('Lesson');
  const content = questionBank()[lessonId];
  if (!content) throw notFound('Assessment');
  const row = rowOf(lessonId);
  const state = stateOf(lesson, row);
  const done = ['submitted', 'passed', 'needs_work'].includes(row?.status);
  const ex = exercisesOf(lessonId);
  return {
    lesson: { id: lesson.id, number: lesson.number, title: lesson.title, domain_name: lesson.domain_name, status: lesson.lesson_status },
    state,
    status: row?.status || null,
    practical: content.practical.map((task, i) => ({ task, exercise_id: ex[i]?.id || null, exercise: ex[i]?.description || null })),
    mcq: content.mcq.map((m, qi) => ({
      q: m.q,
      options: order(lessonId, qi, m.options.length).map((oi) => ({ value: oi, text: m.options[oi] })),
      ...(done ? { answer: m.answer, why: m.why } : {}),
    })),
    links: parse(row?.links_json, []),
    answers: parse(row?.answers_json, []),
    mcq_score: done ? row.mcq_score : null,
    submitted_at: row?.submitted_at || null,
    submitted_by: row?.submitted_by || null,
    reviewed_at: row?.reviewed_at || null,
    reviewer: row?.reviewer || null,
    review_note: row?.review_note || null,
    mastery: content.mastery || null,
  };
}

const URL_RE = /^https?:\/\/\S+$/i;

function clean({ links = [], answers = [] }, content) {
  const l = Array.from({ length: content.practical.length }, (_, i) => (typeof links[i] === 'string' ? links[i].trim().slice(0, 2000) : ''));
  const a = Array.from({ length: content.mcq.length }, (_, i) => (Number.isInteger(answers[i]) && answers[i] >= 0 && answers[i] < content.mcq[i].options.length ? answers[i] : null));
  return { l, a };
}

/** Save the learner's progress (links and answers) without submitting. Reopens a "needs more work" assessment. */
export function saveDraft(lessonId, body, actor) {
  const content = questionBank()[lessonId];
  if (!content) throw notFound('Assessment');
  const row = rowOf(lessonId);
  if (row && ['submitted', 'passed'].includes(row.status)) throw new HttpError(409, 'This assessment has already been handed in.');
  const { l, a } = clean(body, content);
  const now = nowIso();
  db()
    .prepare(
      `INSERT INTO lesson_assessments (lesson_id, status, links_json, answers_json, updated_at) VALUES (?, 'draft', ?, ?, ?)
       ON CONFLICT(lesson_id) DO UPDATE SET status = 'draft', links_json = excluded.links_json, answers_json = excluded.answers_json, updated_at = excluded.updated_at`
    )
    .run(lessonId, JSON.stringify(l), JSON.stringify(a), now);
  if (!row) audit('lesson_assessment', lessonId, 'started', null, null, actor);
  return getAssessment(lessonId);
}

/** Hand in: every task needs a recording link and every question an answer. Marks the multiple choice. */
export function submit(lessonId, body, actor) {
  const content = questionBank()[lessonId];
  if (!content) throw notFound('Assessment');
  const row = rowOf(lessonId);
  if (row && ['submitted', 'passed'].includes(row.status)) throw new HttpError(409, 'This assessment has already been handed in.');
  const { l, a } = clean(body, content);
  const missingLinks = l.map((x, i) => (URL_RE.test(x) ? null : i + 1)).filter(Boolean);
  const missingAnswers = a.map((x, i) => (x == null ? i + 1 : null)).filter(Boolean);
  if (missingLinks.length || missingAnswers.length)
    throw new HttpError(
      400,
      [missingLinks.length && `Add a recording link (starting with https://) for task ${missingLinks.join(', ')}.`, missingAnswers.length && `Answer question ${missingAnswers.join(', ')}.`]
        .filter(Boolean)
        .join(' ')
    );
  const score = a.filter((x, i) => x === content.mcq[i].answer).length;
  const now = nowIso();
  db()
    .prepare(
      `INSERT INTO lesson_assessments (lesson_id, status, links_json, answers_json, mcq_score, submitted_at, submitted_by, updated_at)
       VALUES (?, 'submitted', ?, ?, ?, ?, ?, ?)
       ON CONFLICT(lesson_id) DO UPDATE SET status = 'submitted', links_json = excluded.links_json, answers_json = excluded.answers_json,
         mcq_score = excluded.mcq_score, submitted_at = excluded.submitted_at, submitted_by = excluded.submitted_by,
         reviewed_at = NULL, reviewer = NULL, updated_at = excluded.updated_at`
    )
    .run(lessonId, JSON.stringify(l), JSON.stringify(a), score, now, actor || 'user', now);
  audit('lesson_assessment', lessonId, 'submitted', row ? { status: row.status } : null, { mcq_score: score, links: l }, actor);
  return getAssessment(lessonId);
}

/** The tutor's decision on a handed-in assessment. */
export function review(lessonId, { verdict, note, reviewer }, actor) {
  const row = rowOf(lessonId);
  if (!row || !['submitted', 'passed', 'needs_work'].includes(row.status)) throw new HttpError(409, 'Nothing has been handed in for this lesson yet.');
  const now = nowIso();
  db()
    .prepare('UPDATE lesson_assessments SET status = ?, review_note = ?, reviewer = ?, reviewed_at = ?, updated_at = ? WHERE lesson_id = ?')
    .run(verdict, note?.trim() || null, reviewer, now, now, lessonId);
  audit('lesson_assessment', lessonId, 'reviewed', { status: row.status }, { status: verdict, note: note || null }, actor);
  return getAssessment(lessonId);
}
