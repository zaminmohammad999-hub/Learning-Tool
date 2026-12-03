import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { migrations } from './migrations.js';
import { PgSyncDatabase, pgMigrationSql } from './pgSync.js';

let state = { db: null, mode: 'real', realPath: null, path: null };

export function nowIso() {
  return new Date().toISOString();
}

/** True for a Postgres target (the online Neon database, or PGlite in tests) rather than a SQLite file. */
export function isPostgresTarget(target) {
  return /^(postgres(ql)?:\/\/|pglite:)/i.test(String(target));
}

function open(target) {
  if (isPostgresTarget(target)) {
    const db = new PgSyncDatabase(target);
    migrate(db);
    return db;
  }
  if (target !== ':memory:') fs.mkdirSync(path.dirname(target), { recursive: true });
  const db = new DatabaseSync(target);
  db.dialect = 'sqlite';
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA busy_timeout = 5000;');
  migrate(db);
  return db;
}

export function migrate(db) {
  const pg = db.dialect === 'postgres';
  db.exec(`CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, name TEXT, applied_at TEXT)`);
  const applied = new Set(db.prepare('SELECT version FROM schema_migrations').all().map((r) => r.version));
  for (const m of migrations) {
    if (applied.has(m.version)) continue;
    db.exec('BEGIN');
    try {
      db.exec(pg ? pgMigrationSql(m) : m.sql);
      db.prepare('INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)').run(m.version, m.name, nowIso());
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  }
}

/** Open the primary (real) database: a SQLite file path, or a Postgres URL for the online database. */
export function initDb(target) {
  if (state.db) state.db.close();
  state = { db: open(target), mode: 'real', realPath: target, path: target };
  return state.db;
}

export function getDb() {
  if (!state.db) throw new Error('Database not initialised');
  return state.db;
}

/** 'postgres' (online) or 'sqlite' (local file). */
export function dialect() {
  return getDb().dialect || 'sqlite';
}

export function getMode() {
  return state.mode;
}

export function demoPathFor(realPath) {
  if (realPath === ':memory:') return ':memory:';
  return path.join(path.dirname(realPath), 'demo.sqlite');
}

/** Switch between the real DB and a fully separate demo DB file. Returns true if the demo DB is new. */
export function switchMode(mode) {
  if (mode === state.mode) return false;
  if (isPostgresTarget(state.realPath)) throw Object.assign(new Error('Demo mode only works in the local version of Learning Studio.'), { status: 400 });
  const target = mode === 'demo' ? demoPathFor(state.realPath) : state.realPath;
  const isNew = target === ':memory:' || !fs.existsSync(target);
  state.db.close();
  state.db = open(target);
  state.mode = mode;
  state.path = target;
  return isNew;
}

export function closeDb() {
  if (state.db) state.db.close();
  state = { db: null, mode: 'real', realPath: null, path: null };
}

/** Run fn inside a transaction (nested calls reuse the outer transaction). */
export function tx(fn) {
  const db = getDb();
  if (db.isTransaction) return fn(db);
  db.exec('BEGIN');
  try {
    const result = fn(db);
    db.exec('COMMIT');
    return result;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}
