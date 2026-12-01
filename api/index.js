// Placeholder for the online server. The real Learning Studio server needs the online (Turso) database,
// which is the next step of the hosting work. Until then every /api request gets a clear message
// instead of a broken page. Nothing private is read or stored here.
export default function handler(req, res) {
  res.status(503).json({ error: 'The online database is not connected yet. The hosted Learning Studio will work once the database move is finished.' });
}
