// Uploads a zip to addons.mozilla.org as a new listed version, with the source zip for review.
// The same AMO API v5 calls as `web-ext sign`, without its 380 packages.
// Usage: AMO_JWT_ISSUER=<key> AMO_JWT_SECRET=<secret> node scripts/publish-firefox.mjs <add-on zip> <source zip>
import { createHmac } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { basename } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';

const addon = 'pco-song-checker@kerkdefontein.nl';
const api = 'https://addons.mozilla.org/api/v5/addons/';
const b64url = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');

// AMO wants a fresh JWT per request, signed with the API secret.
export function token(issuer, secret, now = Math.floor(Date.now() / 1000)) {
  const unsigned = `${b64url({ alg: 'HS256', typ: 'JWT' })}.${b64url({ iss: issuer, iat: now, exp: now + 300 })}`;
  return `${unsigned}.${createHmac('sha256', secret).update(unsigned).digest('base64url')}`;
}

async function form(fields) {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) {
    if (value.path) data.set(name, new Blob([await readFile(value.path)]), basename(value.path));
    else data.set(name, value);
  }
  return data;
}

async function call(auth, method, path, body) {
  const headers = { Authorization: `JWT ${token(auth.issuer, auth.secret)}`, Accept: 'application/json' };
  if (typeof body === 'string') headers['Content-Type'] = 'application/json';
  const res = await fetch(api + path, { method, headers, body });
  const text = await res.text();
  console.log(`${method} ${path} -> ${res.status}`);
  if (!res.ok) throw new Error(`AMO answered ${res.status}: ${text}`);
  return JSON.parse(text);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [zip, source] = process.argv.slice(2);
  const auth = { issuer: process.env.AMO_JWT_ISSUER, secret: process.env.AMO_JWT_SECRET };
  if (!zip || !source || !auth.issuer || !auth.secret) throw new Error('Needs the add-on zip, the source zip, AMO_JWT_ISSUER and AMO_JWT_SECRET.');

  let upload = await call(auth, 'POST', 'upload/', await form({ channel: 'listed', upload: { path: zip } }));
  // AMO validates the upload first; this usually takes seconds.
  for (const start = Date.now(); !upload.processed; upload = await call(auth, 'GET', `upload/${upload.uuid}/`)) {
    if (Date.now() - start > 300_000) throw new Error('AMO did not finish validating within 5 minutes.');
    await sleep(2000);
  }
  if (!upload.valid) throw new Error(`Validation failed: ${JSON.stringify(upload.validation, null, 2)}`);

  const { version } = await call(auth, 'PUT', `addon/${addon}/`, JSON.stringify({ version: { upload: upload.uuid } }));
  await call(auth, 'PATCH', `addon/${addon}/versions/${version.id}/`, await form({ source: { path: source } }));
  console.log(`Submitted ${version.version} for review: ${version.edit_url}`);
}
