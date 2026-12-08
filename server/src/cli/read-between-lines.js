// Adds "Reading between the lines" (what Fariha and Mohammad each seem to be hinting at) to lessons that
// were reviewed before the feature existed. Scores are not changed.
//
//   npm run read-between-lines                       every reviewed lesson without it (one paid Claude API call each)
//   npm run read-between-lines -- L03                just these lessons (paid API)
//   npm run read-between-lines -- --print L03 out.md write the lesson's English transcript to a file, to read in Claude Code
//   npm run read-between-lines -- --from file.json   save readings written in Claude Code (no API credit):
//                                                    { "L03": { "tutor_hints": [...], "learner_perspective": {...} }, ... }
import fs from 'node:fs';
import { config } from '../config.js';
import { initDb, getDb } from '../db/connection.js';
import { parseJson } from '../services/common.js';
import { addPerspectives, savePerspectives, lessonTranscriptText } from '../services/lessonReview.js';
import { aiStatus } from '../services/aiClient.js';

initDb(config.dbPath);
console.log(`Database: ${config.dbLabel}`);
const args = process.argv.slice(2);

if (args[0] === '--print') {
  const [, id, out] = args;
  const { text } = lessonTranscriptText(id.toUpperCase());
  fs.writeFileSync(out, text, 'utf8');
  console.log(`${id}: transcript written to ${out} (${text.split('\n').length} lines).`);
  process.exit(0);
}

if (args[0] === '--from') {
  const all = JSON.parse(fs.readFileSync(args[1], 'utf8'));
  let failed = 0;
  for (const [id, data] of Object.entries(all)) {
    try {
      const r = savePerspectives(id.toUpperCase(), data, 'read-between-lines (Claude Code)');
      console.log(`${id}: saved ${r.tutor_perspective?.hints?.length || 0} hint(s) from the tutor, ${r.learner_perspective?.hints?.length || 0} from the learner.`);
    } catch (err) {
      failed++;
      console.error(`${id}: ${err.message}`);
    }
  }
  process.exit(failed ? 1 : 0);
}

if (!aiStatus().available) {
  console.error(`Claude is not available: ${aiStatus().reason}`);
  process.exit(1);
}
const wanted = args.map((s) => s.toUpperCase());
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
