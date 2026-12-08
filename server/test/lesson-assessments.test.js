import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { makeApp } from './helpers.js';
import { questionBank } from '../src/services/lessonAssessments.js';

test('question bank: every lesson has 4 practical tasks, 4 questions with 4 options and a valid answer, and mastery examples', () => {
  const bank = questionBank();
  for (let n = 1; n <= 24; n++) {
    const id = `L${String(n).padStart(2, '0')}`;
    const a = bank[id];
    assert.ok(a, `${id} exists`);
    assert.equal(a.practical.length, 4, `${id} practical`);
    assert.equal(a.mcq.length, 4, `${id} mcq`);
    a.mcq.forEach((m, i) => {
      assert.equal(m.options.length, 4, `${id} q${i + 1} options`);
      assert.ok(m.answer >= 0 && m.answer < 4, `${id} q${i + 1} answer`);
    });
    assert.ok(a.mastery.summary && a.mastery.examples.length >= 3, `${id} mastery`);
  }
});

test('lesson assessment: not due → not attempted once held → draft → submit (validated, marked) → tutor review', async () => {
  const { app } = await makeApp();
  let list = (await request(app).get('/api/lesson-assessments').expect(200)).body;
  assert.equal(list.length, 24);
  assert.equal(list[0].state, 'not_due');

  await request(app).patch('/api/lessons/L01/progress').send({ status: 'held', held_date: '2026-11-26' }).expect(200);
  list = (await request(app).get('/api/lesson-assessments').expect(200)).body;
  assert.equal(list[0].state, 'not_attempted');

  const a = (await request(app).get('/api/lesson-assessments/L01').expect(200)).body;
  assert.equal(a.practical.length, 4);
  assert.equal(a.mcq.length, 4);
  assert.ok(a.practical[0].exercise_id, 'tasks are tied to the lesson exercises');
  assert.equal(a.mcq[0].answer, undefined, 'answers are not sent before submitting');

  // A draft still counts as not attempted for the tutor.
  await request(app).put('/api/lesson-assessments/L01').send({ links: ['https://loom.com/share/a'] }).expect(200);
  list = (await request(app).get('/api/lesson-assessments').expect(200)).body;
  assert.equal(list[0].state, 'not_attempted');
  assert.equal(list[0].started, true);

  const missing = await request(app).post('/api/lesson-assessments/L01/submit').send({ links: ['https://loom.com/share/a', 'not a link'], answers: [0] }).expect(400);
  assert.match(missing.body.error, /task 2, 3, 4/);
  assert.match(missing.body.error, /question 2, 3, 4/);

  const bank = questionBank().L01;
  const answers = bank.mcq.map((m, i) => (i === 3 ? (m.answer + 1) % 4 : m.answer)); // 3 right, 1 wrong
  const links = [1, 2, 3, 4].map((i) => `https://www.loom.com/share/task${i}`);
  const done = (await request(app).post('/api/lesson-assessments/L01/submit').send({ links, answers }).expect(200)).body;
  assert.equal(done.state, 'submitted');
  assert.equal(done.mcq_score, 3);
  assert.equal(done.mcq[0].answer, bank.mcq[0].answer, 'answers are shown after submitting');
  await request(app).put('/api/lesson-assessments/L01').send({ links: [] }).expect(409);

  const reviewed = (await request(app).post('/api/lesson-assessments/L01/review').send({ verdict: 'passed', note: 'Clear videos' }).expect(200)).body;
  assert.equal(reviewed.state, 'passed');
  assert.equal(reviewed.review_note, 'Clear videos');
  await request(app).post('/api/lesson-assessments/L02/review').send({ verdict: 'passed' }).expect(409);
});
