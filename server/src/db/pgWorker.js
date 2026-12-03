// Runs in a worker thread and talks to Postgres (Neon online, or PGlite in tests).
// The main thread waits for each answer (see pgSync.js), so the rest of the app can keep calling the
// database synchronously, exactly as it does with the local SQLite file.
import { workerData } from 'node:worker_threads';

const { url, schema, signal, port } = workerData;

// Return numbers and 0/1 like SQLite does, instead of strings (bigint/numeric) and true/false.
const PARSERS = { 20: (v) => Number(v), 1700: (v) => Number.parseFloat(v), 16: (v) => (v === 't' || v === true ? 1 : 0) };

let client = null;

async function connect() {
  if (url.startsWith('pglite:')) {
    const { PGlite } = await import('@electric-sql/pglite');
    const dir = url.slice('pglite:'.length);
    const db = dir ? new PGlite(dir, { parsers: PARSERS }) : new PGlite({ parsers: PARSERS });
    await db.waitReady;
    client = {
      query: async (text, values) => {
        const r = await db.query(text, values);
        return { rows: r.rows, rowCount: r.affectedRows ?? r.rows.length };
      },
      exec: (text) => db.exec(text),
      end: () => db.close(),
    };
  } else {
    const pg = (await import('pg')).default;
    for (const [oid, fn] of Object.entries(PARSERS)) pg.types.setTypeParser(Number(oid), fn);
    const c = new pg.Client({ connectionString: url, keepAlive: true });
    c.on('error', () => {
      client = null; // the connection dropped (e.g. Neon went to sleep): reconnect on the next query
    });
    await c.connect();
    client = {
      query: async (text, values) => {
        const r = await c.query({ text, values });
        return { rows: r.rows, rowCount: r.rowCount ?? 0 };
      },
      exec: (text) => c.query(text),
      end: () => c.end(),
    };
  }
  if (schema) {
    if (!/^[a-z_][a-z0-9_]*$/.test(schema)) throw new Error('Bad schema name');
    await client.exec(`CREATE SCHEMA IF NOT EXISTS ${schema}; SET search_path TO ${schema}`);
  }
}

async function handle(msg) {
  if (msg.op === 'close') {
    if (client) await client.end();
    client = null;
    return {};
  }
  if (!client) await connect();
  if (msg.op === 'connect') return {};
  if (msg.op === 'exec') {
    await client.exec(msg.sql);
    return {};
  }
  const r = await client.query(msg.sql, msg.params || []);
  return { rows: r.rows, rowCount: r.rowCount };
}

port.on('message', async (msg) => {
  let out;
  try {
    out = await handle(msg);
  } catch (err) {
    out = { error: { message: err.message, code: err.code } };
  }
  port.postMessage(out);
  Atomics.store(signal, 0, 1);
  Atomics.notify(signal, 0);
});
