// The online Learning Studio server (Vercel). It is the same Express app as on your PC, using the online
// database (Neon, DATABASE_URL) and requiring a login (AUTH_USERS, SESSION_SECRET). The PC-only jobs
// (Hearsay folder watching, calendar reminders) are not started here; they keep running on your PC.
import { createApp } from '../server/src/app.js';

let app = null;

export default function handler(req, res) {
  if (!process.env.DATABASE_URL) return res.status(503).json({ error: 'The online database is not connected (DATABASE_URL is missing in Vercel).' });
  if (!app) {
    try {
      app = createApp({ serveClient: false });
    } catch (err) {
      console.error('[start-up failed]', err.message); // tried again on the next request
      return res.status(503).json({ error: 'The online server could not start. Try again in a minute, or check the Vercel logs.' });
    }
  }
  return app(req, res);
}
