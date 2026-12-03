import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const here = path.dirname(fileURLToPath(import.meta.url));
export const ROOT_DIR = path.resolve(here, '..', '..');
export const DATA_DIR = path.join(ROOT_DIR, 'data');
export const CURRICULUM_PATH = path.join(DATA_DIR, 'vibe_coding_curriculum.json');
export const CLIENT_DIST = path.join(ROOT_DIR, 'client', 'dist');

// Secrets live in server/.env (never committed): only the back end uses them. A .env in the project root
// is still read as a fallback. Values already in the environment win over both.
dotenv.config({ path: [path.join(ROOT_DIR, 'server', '.env'), path.join(ROOT_DIR, '.env')], quiet: true });

function resolveFromRoot(p, fallback) {
  if (!p) return fallback;
  return path.isAbsolute(p) ? p : path.join(ROOT_DIR, p);
}

// The online database (Neon Postgres) is used on Vercel, and on this PC only when USE_ONLINE_DB=true.
// Otherwise the local SQLite file is used, as before.
const online = Boolean(process.env.DATABASE_URL) && (Boolean(process.env.VERCEL) || process.env.USE_ONLINE_DB === 'true');

export const config = {
  port: Number(process.env.PORT || 4000),
  // Localhost-only by default. Changing HOST exposes private transcripts on your network.
  host: process.env.HOST || '127.0.0.1',
  online,
  dbPath: online ? process.env.DATABASE_URL : resolveFromRoot(process.env.DB_PATH, path.join(DATA_DIR, 'db', 'learning.sqlite')),
  localDbPath: resolveFromRoot(process.env.DB_PATH, path.join(DATA_DIR, 'db', 'learning.sqlite')),
  // Safe to print: never includes the password.
  get dbLabel() {
    return online ? `online database (Neon, ${new URL(process.env.DATABASE_URL).hostname})` : this.dbPath;
  },
  backupDir: resolveFromRoot(process.env.BACKUP_DIR, path.join(DATA_DIR, 'backups')),
  maxTranscriptBytes: Number(process.env.MAX_TRANSCRIPT_BYTES || 2_000_000),
  // Read at call time so tests / settings changes are honoured; never sent to the client.
  get anthropicKeyPresent() {
    return Boolean(process.env.ANTHROPIC_API_KEY && process.env.ANTHROPIC_API_KEY.trim());
  },
  defaultModel: process.env.CLAUDE_MODEL || 'claude-opus-5-5',
};
