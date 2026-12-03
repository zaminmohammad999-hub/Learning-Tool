// Makes the logins for the online Learning Studio. Run:  npm run make-logins --prefix server -- Mohammad Fariha
// Prints a new random password for each person, plus the two values to paste into Vercel's
// Environment Variables (AUTH_USERS and SESSION_SECRET). Nothing is saved anywhere by this script.
import crypto from 'node:crypto';
import { hashPassword } from '../auth.js';

const names = process.argv.slice(2).length ? process.argv.slice(2) : ['Mohammad', 'Fariha'];
const bad = names.find((n) => !/^[A-Za-z][A-Za-z0-9 _-]{0,30}$/.test(n));
if (bad) {
  console.error(`"${bad}" can't be used as a login name (letters, numbers, space, - or _ only).`);
  process.exit(1);
}

const rows = names.map((name) => {
  const password = crypto.randomBytes(9).toString('base64url'); // 12 characters
  const { salt, hash } = hashPassword(password, crypto.randomBytes(16).toString('hex'));
  return { name, password, entry: `${name}:${salt}:${hash}` };
});

console.log('\nPasswords (give each person their own; they are not stored anywhere):');
for (const r of rows) console.log(`  ${r.name}: ${r.password}`);
console.log('\nIn Vercel > your project > Settings > Environment Variables, add these two:\n');
console.log(`AUTH_USERS=${rows.map((r) => r.entry).join(';')}`);
console.log(`SESSION_SECRET=${crypto.randomBytes(32).toString('base64url')}\n`);
