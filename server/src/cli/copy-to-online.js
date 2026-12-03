// Copies everything in the local database file (data/db/learning.sqlite) to the online database (Neon),
// using the same export/import as Settings > Backups. Run:  npm run copy-to-online --prefix server
// If the online database already holds lessons, add --replace to overwrite it with the local data.
import { config } from '../config.js';
import { initDb, closeDb, getDb } from '../db/connection.js';
import { seedDatabase } from '../db/seed.js';
import { exportData, importData } from '../services/data.js';

const url = process.env.DATABASE_URL;
if (!url) {
  console.error('DATABASE_URL is not set in server/.env.');
  process.exit(1);
}

console.log(`Reading ${config.localDbPath} …`);
initDb(config.localDbPath);
const payload = exportData();
closeDb();
const sizes = Object.entries(payload.tables).map(([t, rows]) => `${t} ${rows.length}`);
console.log(`Local data: ${sizes.join(', ')}`);

console.log(`Connecting to the online database (${new URL(url).hostname}) …`);
const started = Date.now();
initDb(url);
seedDatabase();
const existing = getDb().prepare('SELECT COUNT(*) AS n FROM tutoring_sessions').get().n;
if (existing && !process.argv.includes('--replace')) {
  console.error(`The online database already has ${existing} lesson session(s). Run again with --replace to overwrite it with the local data.`);
  closeDb();
  process.exit(1);
}
const r = importData(payload, 'copy-to-online');
const check = getDb().prepare('SELECT (SELECT COUNT(*) FROM tutoring_sessions) AS sessions, (SELECT COUNT(*) FROM transcript_segments) AS segments, (SELECT COUNT(*) FROM homework) AS homework').get();
closeDb();
console.log(`Copied in ${Math.round((Date.now() - started) / 1000)} s. Online now: ${check.sessions} sessions, ${check.segments} transcript lines, ${check.homework} homework.`);
if (r.warnings.length) console.log(`Warnings: ${r.warnings.join(' ')}`);
