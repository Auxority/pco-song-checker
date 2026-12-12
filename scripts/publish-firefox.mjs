// Uploads a zip to addons.mozilla.org as a new listed version, with the source zip for review (AMO API v5).
// Usage: AMO_JWT_ISSUER=<key> AMO_JWT_SECRET=<secret> node scripts/publish-firefox.mjs <add-on zip> <source zip>
import { createHmac } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { basename } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const addon = 'pco-song-checker@kerkdefontein.nl';
const api = 'https://addons.mozilla.org/api/v5/addons/';
const [zip, source] = process.argv.slice(2);
const { AMO_JWT_ISSUER: issuer, AMO_JWT_SECRET: secret } = process.env;
if (!zip || !source || !issuer || !secret) throw new Error('Needs the add-on zip, the source zip, AMO_JWT_ISSUER and AMO_JWT_SECRET.');

const b64url = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');

// AMO wants a fresh JWT per request, signed with the API secret.
function token() {
  const now = Math.floor(Date.now() / 1000);
  const unsigned = `${b64url({ alg: 'HS256', typ: 'JWT' })}.${b64url({ iss: issuer, iat: now, exp: now + 300 })}`;
  return `${unsigned}.${createHmac('sha256', secret).update(unsigned).digest('base64url')}`;
}

async function call(method, path, body) {
  const res = await fetch(api + path, { method, body, headers: { Authorization: `JWT ${token()}`, Accept: 'application/json' } });
  const text = await res.text();
  console.log(`${method} ${path} -> ${res.status}`);
  if (!res.ok) throw new Error(`AMO answered ${res.status}: ${text}`);
  return JSON.parse(text);
}

const uploadForm = new FormData();
uploadForm.set('channel', 'listed');
uploadForm.set('upload', new Blob([await readFile(zip)]), basename(zip));
let upload = await call('POST', 'upload/', uploadForm);

// AMO validates the upload first; this usually takes seconds.
const deadline = Date.now() + 300_000;
while (!upload.processed) {
  if (Date.now() > deadline) throw new Error('AMO did not finish validating within 5 minutes.');
  await sleep(2000);
  upload = await call('GET', `upload/${upload.uuid}/`);
}
if (!upload.valid) throw new Error(`Validation failed: ${JSON.stringify(upload.validation, null, 2)}`);

// One request, so a version never exists without the source zip its review needs.
const versionForm = new FormData();
versionForm.set('upload', upload.uuid);
versionForm.set('source', new Blob([await readFile(source)]), basename(source));
const version = await call('POST', `addon/${addon}/versions/`, versionForm);
console.log(`Submitted version ${version.version} (id ${version.id}) for review.`);
