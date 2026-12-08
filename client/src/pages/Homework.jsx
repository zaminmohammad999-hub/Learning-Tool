import { useApi } from '../hooks.js';
import { useView } from '../view.jsx';
import { HomeworkList } from '../components/Homework.jsx';
import { LessonsSwitch } from './Schedule.jsx';
import { Card, ErrorBox, Loading, PageHead } from '../components/ui.jsx';

const byDue = (a, b) => String(a.due_date || '9999').localeCompare(String(b.due_date || '9999'));

/** Every homework task, grouped by what happens next. Student hands in; Tutor decides. */
export default function HomeworkPage() {
  const { view } = useView();
  const { data, error, loading, reload } = useApi('/homework');
  const { data: set } = useApi('/settings');
  const tutor = set?.settings?.tutor_name || 'Fariha';
  if (loading && !data) return <Loading what="Loading homework" />;
  if (error) return <ErrorBox error={error} retry={reload} />;
  const items = data || [];
  const toHandIn = items.filter((h) => !['approved', 'submitted'].includes(h.review_status)).sort(byDue);
  const waiting = items.filter((h) => h.review_status === 'submitted').sort(byDue);
  const approved = items.filter((h) => h.review_status === 'approved');

  const approvedBlock = (
    <section className="card section">
      <details>
        <summary>
          <h2 style={{ display: 'inline', margin: 0 }}>Approved ({approved.length})</h2>
        </summary>
        <div style={{ marginTop: 12 }}>
          <HomeworkList items={approved} tutor={tutor} onChange={reload} empty="Nothing approved yet." />
        </div>
      </details>
    </section>
  );

  if (view === 'tutor')
    return (
      <div>
        <PageHead title="Lessons" lede="Every homework task from every lesson. Approve it after watching the Loom or seeing it done live.">
          <LessonsSwitch current="homework" />
        </PageHead>
        <Card title={`Waiting for your decision (${waiting.length})`}>
          <HomeworkList items={waiting} tutor={tutor} onChange={reload} empty="Nothing handed in right now." />
        </Card>
        <Card title={`Not handed in yet (${toHandIn.length})`} className="section">
          <HomeworkList items={toHandIn} tutor={tutor} onChange={reload} empty="Everything has been handed in." />
        </Card>
        {approvedBlock}
      </div>
    );

  return (
    <div>
      <PageHead title="Lessons" lede={`Every homework task from every lesson. Hand each one in as a Loom video. It's done when ${tutor} approves it.`}>
        <LessonsSwitch current="homework" />
      </PageHead>
      <Card title={`To hand in (${toHandIn.length})`}>
        <HomeworkList items={toHandIn} tutor={tutor} onChange={reload} empty="Nothing to hand in. New homework appears here after each lesson." />
      </Card>
      <Card title={`Waiting for ${tutor} (${waiting.length})`} className="section">
        <HomeworkList items={waiting} tutor={tutor} onChange={reload} empty="Nothing waiting." />
      </Card>
      {approvedBlock}
    </div>
  );
}
