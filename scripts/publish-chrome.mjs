// Usage: CWS_SERVICE_ACCOUNT_KEY=<json key> CWS_PUBLISHER_ID=<id> node scripts/publish-chrome.mjs <zip>
import { createSign } from 'node:crypto';
import { readFile } from 'node:fs/promises';

const item = 'geiknpneojgcoooiocleffngaibiabai';
const api = 'https://chromewebstore.googleapis.com';
const [zip] = process.argv.slice(2);
const { CWS_SERVICE_ACCOUNT_KEY: json, CWS_PUBLISHER_ID: publisher } = process.env;
if (!zip || !json || !publisher) throw new Error('Needs a zip path, CWS_SERVICE_ACCOUNT_KEY and CWS_PUBLISHER_ID.');

const b64url = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');

function signedJwt(key) {
  const now = Math.floor(Date.now() / 1000);
  const unsigned = `${b64url({ alg: 'RS256', typ: 'JWT' })}.${b64url({
    iss: key.client_email,
    scope: 'https://www.googleapis.com/auth/chromewebstore',
    aud: 'https://oauth2.googleapis.com/token',
    iat: now,
    exp: now + 600,
  })}`;
  return `${unsigned}.${createSign('RSA-SHA256').update(unsigned).sign(key.private_key, 'base64url')}`;
}

async function accessToken(key) {
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: signedJwt(key) }),
  });
  // Only the error text is printed: on success the body holds the token.
  if (!res.ok) throw new Error(`Token request failed: ${res.status} ${await res.text()}`);
  return (await res.json()).access_token;
}

// GitHub hides only the secrets it knows, and the log of this public repo is public.
const hideFromLog = (value) => console.log(`::add-mask::${value}`);

async function post(token, url, body) {
  const res = await fetch(url, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body });
  const text = await res.text();
  console.log(`${url.replace(api, '')} -> ${res.status} ${text}`);
  if (!res.ok) throw new Error(`Chrome Web Store answered ${res.status}`);
  return text;
}

const path = `publishers/${publisher}/items/${item}`;

async function uploadZip(token) {
  const upload = JSON.parse(await post(token, `${api}/upload/v2/${path}:upload`, await readFile(zip)));
  if (upload.uploadState !== 'SUCCEEDED') throw new Error('The upload was not accepted, see the answer above.');
}

const submitForReview = (token) => post(token, `${api}/v2/${path}:publish`);

const token = await accessToken(JSON.parse(json));
hideFromLog(token);
await uploadZip(token);
await submitForReview(token);
