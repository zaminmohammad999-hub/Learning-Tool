import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import App from '../App.jsx';
import { ViewProvider } from '../view.jsx';
import AnalysisReview from '../components/AnalysisReview.jsx';
import BetweenTheLines from '../components/BetweenTheLines.jsx';

const health = { ok: true, mode: 'real', counts: { exercises: 96 }, ai: { available: false, key_configured: false, model: 'claude-opus-5-5', reason: 'ANTHROPIC_API_KEY is not set' } };
const lesson = (n, status = 'planned') => ({ id: `L${String(n).padStart(2, '0')}`, number: n, title: `Lesson ${n}`, status, planned_date: null, coverage: { covered: n === 6 ? 1 : 0, total: 4 }, mastery_state: 'not_assessed', transcript_count: 0, domain_assessment_after: n % 4 === 0 ? `DA-D${n / 4}` : null });
const stats = {
  today: '2026-11-23',
  programme: { title: 'Vibe Coding & AI Development Mastery' },
  coverage: { covered: 1, total: 96, percent: 1, status_counts: {} },
  mastery: { verified_passed: 0, total: 24, percent: 0, state_counts: {} },
  lessons: { planned: 24, held: 0, missed: 0, total: 24 },
  next_lesson: lesson(1),
  domains: [
    { id: 'D2', name: 'Git & GitHub Version Control', coverage: { covered: 1, total: 16 }, mastered: 0, competencies: [{ id: 'D2-C2', title: 'Remote repository operations', lesson_id: 'L06', lesson_number: 6, coverage: { covered: 1, total: 4 }, mastery_state: 'not_assessed', criteria: '0/4' }], domain_assessment: { id: 'DA-D2', latest_result: null } },
  ],
  timeline: Array.from({ length: 12 }, (_, i) => ({ week: i + 1, lessons: [lesson(i * 2 + 1), lesson(i * 2 + 2)] })),
  overdue: [],
  warnings: [{ type: 'pending_review', message: '2 proposed transcript match(es) are awaiting your review.' }],
  recent_sessions: [],
  recent_attempts: [],
};

function mockFetch(routes) {
  const calls = [];
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, opts = {}) => {
    const path = String(url).replace(/^\/api/, '');
    calls.push({ path, method: opts.method || 'GET', body: opts.body ? JSON.parse(opts.body) : undefined });
    const key = Object.keys(routes).find((k) => path.startsWith(k));
    const body = key ? (typeof routes[key] === 'function' ? routes[key](path, opts) : routes[key]) : { error: 'not mocked' };
    return new Response(JSON.stringify(body), { status: key ? 200 : 404, headers: { 'Content-Type': 'application/json' } });
  });
  return calls;
}

const automation = {
  watcher: { enabled: true, folder_exists: true },
  calendar: { configured: false, synced_by_pc: true, last_sync: '2026-11-22T10:00:00Z', upcoming: [] },
  files: [
    {
      id: 1, status: 'imported', lesson_id: 'L01', session_id: 5, transcript_id: 3, recorded_at: '2026-11-22T16:00:00Z', duration_minutes: 60, language: 'ur',
      pipeline: [{ step: 'translate', status: 'done' }, { step: 'claude_analysis', status: 'done' }, { step: 'auto_apply', status: 'done' }, { step: 'lesson_review', status: 'done' }],
      auto_summary: { approved: [{}, {}], left_for_review: [{}], lessons_held: ['L01'], feedback_id: 2 },
    },
  ],
  credit: { remaining_usd: 10, low: false },
};
const homeRoutes = {
  '/health': health,
  '/dashboard/stats': stats,
  '/automation/status': automation,
  '/homework': [{ id: 1, review_status: 'not_submitted', due_date: '2026-11-20' }, { id: 2, review_status: 'submitted', due_date: '2026-11-30' }],
  '/settings': { settings: { learner_name: 'Mohammad', tutor_name: 'Fariha' } },
  '/lessons/L01/review': { overall_score: 40, objectives: [{}, {}, {}, {}] },
  '/review/pending': [{ transcript_id: 3, matches: [{ review_status: 'pending' }] }],
  '/briefing': { lesson: { id: 'L01', number: 1, title: 'Lesson 1', planned_date: '2026-11-24' }, agenda: [{ minutes: 15, item: 'Close carry-over gaps: D1-C1-E2' }], carry_over_gaps: [] },
};

describe('Home', () => {
  it('Student home tells the story: the latest lesson filled itself in, then next lesson, homework and progress', async () => {
    mockFetch(homeRoutes);
    render(<MemoryRouter initialEntries={['/']}><ViewProvider initialView="student"><App /></ViewProvider></MemoryRouter>);
    expect(await screen.findByText('Hi Mohammad')).toBeInTheDocument();
    expect(await screen.findByText('Analysed by Claude')).toBeInTheDocument();
    expect(screen.getByText('Filled in')).toBeInTheDocument();
    expect(await screen.findByText('40%')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open lesson review' })).toHaveAttribute('href', '/schedule/L01?tab=review');
    expect(screen.getByRole('img', { name: '1% of the course covered: 1 of 96 exercises' })).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Exercises taught' })).toHaveAttribute('aria-valuenow', '1');
    expect(screen.getByRole('img', { name: /Spider chart/ })).toBeInTheDocument();
    expect(screen.getByLabelText('Git & GitHub Version Control: 1 of 16 exercises taught')).toBeInTheDocument();
    expect(await screen.findByText('1 past its due date')).toBeInTheDocument();
    expect(screen.getAllByText(/^Wk \d+$/)).toHaveLength(12);
    expect(screen.queryByText(/AI off/)).toBeNull();
  });

  it('Tutor home lists what needs her decision and the next lesson plan without codes', async () => {
    mockFetch(homeRoutes);
    render(<MemoryRouter initialEntries={['/']}><ViewProvider initialView="tutor"><App /></ViewProvider></MemoryRouter>);
    expect(await screen.findByText('Hi Fariha')).toBeInTheDocument();
    expect(await screen.findByText(/1 thing Claude wasn't sure about in Lesson 1/)).toBeInTheDocument();
    expect(screen.getByText(/1 homework task handed in/)).toBeInTheDocument();
    expect(await screen.findByText('Revisit things from earlier lessons')).toBeInTheDocument();
    expect(screen.queryByText(/D1-C1-E2/)).toBeNull();
  });
});

describe('Student and Tutor views', () => {
  it('Student view hides the tutor pages; switching to Tutor shows them, and the choice is remembered', async () => {
    mockFetch(homeRoutes);
    render(<MemoryRouter initialEntries={['/']}><ViewProvider><App /></ViewProvider></MemoryRouter>);
    await screen.findByText('Hi Mohammad');
    const nav = document.querySelector('nav.nav');
    expect(within(nav).queryByText('Review & plan')).toBeNull();
    expect(within(nav).getByText('Lessons')).toBeInTheDocument();
    expect(within(nav).queryByText('Homework')).toBeNull(); // homework lives inside Lessons now
    fireEvent.click(screen.getAllByRole('button', { name: 'Tutor' })[0]);
    expect(await within(nav).findByText('Review & plan')).toBeInTheDocument();
    expect(within(nav).getByText('Assessments')).toBeInTheDocument();
    expect(within(nav).queryByText('Skill tests')).toBeNull(); // skill tests live inside Assessments now
    expect(localStorage.getItem('ls_view_local')).toBe('tutor');
    localStorage.removeItem('ls_view_local');
  });
});

describe('Reading between the lines', () => {
  const review = {
    tutor_perspective: { analysis: 'She seems keen to move on.', hints: [{ text: 'She may be hinting he should prepare more.', evidence_segment: 12 }] },
    learner_perspective: { analysis: 'He seems unsure.', hints: [{ text: 'He seems worried about the pace.', evidence_segment: 30 }], struggles: [], confident: [], questions: [] },
  };
  const names = { tutor: 'Fariha', learner: 'Mohammad' };
  it("Student view shows only the tutor's side, labelled as AI interpretation", () => {
    render(<MemoryRouter><ViewProvider initialView="student"><BetweenTheLines review={review} names={names} sessionId={3} /></ViewProvider></MemoryRouter>);
    expect(screen.getByText(/She may be hinting he should prepare more/)).toBeInTheDocument();
    expect(screen.queryByText(/worried about the pace/)).toBeNull();
    expect(screen.getByText('AI interpretation')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'line #12' })).toHaveAttribute('href', '/sessions/3');
  });
  it("Tutor view shows only the learner's side", () => {
    render(<MemoryRouter><ViewProvider initialView="tutor"><BetweenTheLines review={review} names={names} /></ViewProvider></MemoryRouter>);
    expect(screen.getByText(/worried about the pace/)).toBeInTheDocument();
    expect(screen.queryByText(/prepare more/)).toBeNull();
  });
});

describe('Transcript review', () => {
  const analysis = {
    id: 7,
    version: 1,
    method: 'rule_based',
    created_at: '2026-11-23T10:00:00Z',
    transcript_id: 3,
    status: 'completed',
    warnings: [],
    gaps: [{ exercise_id: 'D2-C2-E3', facet: 'git fetch', message: 'git fetch — not evidenced in this transcript (part of D2-C2-E3).' }],
    extraction: null,
    matches: [
      { id: 11, exercise_id: 'D2-C2-E2', exercise_description: 'Clone a repository to the computer.', category: 'demonstrated', confidence: 0.84, rationale: 'Command executed', snippet: 'git clone https://github.com/example/x.git', timecode: '00:03:40', speaker: 'Learner', review_status: 'pending', current_status: 'not_started', facets: null, extra_snippets: [] },
      { id: 12, exercise_id: 'D2-C2-E4', exercise_description: 'Inspect git remote -v…', category: 'uncertain', confidence: 0.25, rationale: 'Planned for later', snippet: "We'll look at git remote -v next session.", timecode: '00:05:20', speaker: 'Tutor', review_status: 'pending', current_status: 'not_started', facets: null, extra_snippets: [] },
    ],
  };

  it('shows what Claude heard → course exercise → the recording, and posts an explicit approval', async () => {
    const calls = mockFetch({ '/matches/11/decision': { match: { id: 11 } } });
    const onDecided = vi.fn();
    render(<MemoryRouter><AnalysisReview analysis={analysis} onDecided={onDecided} /></MemoryRouter>);
    expect(screen.getByText(/git fetch — not evidenced/)).toBeInTheDocument();
    expect(screen.getByText(/git clone https:\/\/github.com\/example\/x.git/)).toBeInTheDocument();
    // Uncertain matches cannot be approved as-is: they get "Count it as…" instead of Approve.
    const approveButtons = screen.getAllByRole('button', { name: 'Approve' });
    expect(approveButtons).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Count it as…' })).toBeInTheDocument();
    fireEvent.click(approveButtons[0]);
    await waitFor(() => expect(onDecided).toHaveBeenCalled());
    expect(calls.find((c) => c.path === '/matches/11/decision')).toMatchObject({ method: 'POST', body: { decision: 'approve' } });
  });
});

describe('Practical assessment', () => {
  it('previews FAIL when any mandatory criterion is assisted and PASS only when all count', async () => {
    const criteria = ['E1', 'E2', 'E3', 'E4'].map((e, i) => ({ id: `RC-D2-C2-${e}`, text: `Criterion ${i + 1}`, mandatory: 1, active: 1, exercise_id: `D2-C2-${e}`, seed_text: `Criterion ${i + 1}` }));
    const comp = {
      id: 'D2-C2', title: 'Remote repository operations', domain_id: 'D2', domain_name: 'Git', lesson_id: 'L06', lesson_number: 6, week: 3,
      rubric: { id: 'RUB-D2-C2', criteria },
      mastery: { state: 'not_assessed', best_criteria_passed: 0, mandatory_count: 4, attempts: 0, verifiable_attempt_id: null, note: null },
    };
    mockFetch({
      '/health': health,
      '/assessments/attempts': [],
      '/assessments': { competencies: [comp], domain_assessments: [{ id: 'DA-D2', domain_id: 'D2', after_lesson_id: 'L08', week: 4, latest_result: null, rubric: { id: 'RUB-DA-D2', criteria: [] } }], skill_checks_due: [] },
    });
    render(<MemoryRouter initialEntries={['/assessments/D2-C2']}><ViewProvider initialView="tutor"><App /></ViewProvider></MemoryRouter>);
    const table = await screen.findByRole('table');
    const rows = within(table).getAllByRole('row').slice(1);
    rows.forEach((row) => {
      fireEvent.change(within(row).getByLabelText('Result'), { target: { value: 'pass' } });
      fireEvent.change(within(row).getByLabelText('Evidence text'), { target: { value: 'seen live' } });
    });
    expect(screen.getByText(/Preview: PASS · 4\/4/)).toBeInTheDocument();
    fireEvent.change(within(rows[2]).getByLabelText('Independence'), { target: { value: 'assisted' } });
    expect(screen.getByText(/Preview: FAIL · 3\/4/)).toBeInTheDocument();
    fireEvent.change(within(rows[2]).getByLabelText('Independence'), { target: { value: 'independent' } });
    fireEvent.change(within(rows[0]).getByLabelText('Evidence type'), { target: { value: 'transcript_only' } });
    expect(screen.getByText(/Preview: FAIL · 3\/4/)).toBeInTheDocument();
    expect(screen.getByText(/Verify Pass becomes available/)).toBeInTheDocument();
  });
});
