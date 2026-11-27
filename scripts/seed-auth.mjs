// Server-side developer utility. Never import into the Expo app.
// Uses the supported Auth Admin REST API; sends no signup/invitation emails.
import { randomBytes } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';

const url = process.env.SUPABASE_URL?.replace(/\/$/, '');
const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
if (process.env.FITORA_ALLOW_DEV_SEED !== 'true' || !key || !url) {
  throw new Error('Set FITORA_ALLOW_DEV_SEED=true, SUPABASE_URL and a server-only SUPABASE_SECRET_KEY in .env.seed.local. Never use EXPO_PUBLIC for this key.');
}
const host = new URL(url).hostname;
if (!['pkxuxdkgrdnddfcmmiyw.supabase.co', '127.0.0.1', 'localhost'].includes(host)) {
  throw new Error('Refusing to seed an unrecognized project. This script is restricted to FITORA Development or local Supabase.');
}
async function auth(path, init = {}) {
  const response = await fetch(`${url}/auth/v1${path}`, {
    ...init,
    headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
  });
  if (!response.ok) throw new Error(`Auth Admin request failed (${response.status}). Check server key and project; no secret is logged.`);
  return response.json();
}
const existing = [];
for (let page = 1; ; page++) {
  const result = await auth(`/admin/users?page=${page}&per_page=100`);
  existing.push(...result.users);
  if (result.users.length < 100) break;
}
let credentials = [];
try {
  credentials = JSON.parse(await readFile('.seed-credentials.local.json', 'utf8'));
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}
for (const [email, name] of [['customer@fitora.example', 'Mika Santos'], ['owner@fitora.example', 'Rosa Orbong']]) {
  const found = existing.find(u => u.email?.toLowerCase() === email);
  if (found) { console.log(`Already exists: ${email} (${found.id}); password unchanged.`); continue; }
  const saved = credentials.find(c => c.email === email);
  const password = saved?.password || randomBytes(24).toString('base64url');
  // Save before creation so a failed disk write cannot lose a created password.
  if (!saved) credentials.push({ email, password });
  await writeFile('.seed-credentials.local.json', JSON.stringify(credentials, null, 2), { mode: 0o600 });
  const user = await auth('/admin/users', {
    method: 'POST',
    body: JSON.stringify({ email, password, email_confirm: true, user_metadata: { full_name: name, development_seed: true } }),
  });
  console.log(`Created: ${email} (${user.id || user.user?.id}).`);
}
console.log('Auth users ready. Run supabase/seed.sql then supabase/seed_development.sql using the SQL editor or a trusted database session. Newly generated passwords are in the ignored .seed-credentials.local.json.');
