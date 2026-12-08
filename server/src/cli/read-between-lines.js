// Adds "Reading between the lines" (what Fariha and Mohammad each seem to be hinting at) to lessons that
// were reviewed before the feature existed. One small Claude API call per lesson; scores are not changed.
//
//   npm run read-between-lines            every reviewed lesson that doesn't have it yet
//   npm run read-between-lines -- L03     just these lessons
import { config } from '../config.js';
import { initDb, getDb } from '../db/connection.js';
import { parseJson } from '../services/common.js';
import { addPerspectives } from '../services/lessonReview.js';
import { aiStatus } from '../services/aiClient.js';

initDb(config.dbPath);
console.log(`Database: ${config.dbLabel}`);
if (!aiStatus().available) {
  console.error(`Claude is not available: ${aiStatus().reason}`);
  process.exit(1);
}
const wanted = process.argv.slice(2).map((s) => s.toUpperCase());
const latest = getDb()
  .prepare('SELECT lesson_id, review_json FROM lesson_reviews r WHERE id = (SELECT MAX(id) FROM lesson_reviews WHERE lesson_id = r.lesson_id) ORDER BY lesson_id')
  .all();
const todo = latest
  .filter((r) => (wanted.length ? wanted.includes(r.lesson_id) : !parseJson(r.review_json, {}).learner_perspective))
  .map((r) => r.lesson_id);
if (!todo.length) console.log('Nothing to do: every reviewed lesson already has it.');
for (const id of todo) {
  try {
    const r = await addPerspectives(id, 'read-between-lines');
    console.log(`${id}: ${r.tutor_perspective?.hints?.length || 0} hint(s) from the tutor, ${r.learner_perspective?.hints?.length || 0} from the learner.`);
  } catch (err) {
    console.error(`${id}: ${err.message}`);
  }
}
process.exit(0);
