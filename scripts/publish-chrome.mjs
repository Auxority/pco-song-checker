// Usage: CWS_SERVICE_ACCOUNT_KEY=<json key> CWS_PUBLISHER_ID=<id> node scripts/publish-chrome.mjs <zip>
import { createSign } from 'node:crypto';
import { readFile } from 'node:fs/promises';

const item = 'geiknpneojgcoooiocleffngaibiabai';
const api = 'https://chromewebstore.googleapis.com';
const [zip] = process.argv.slice(2);
const { CWS_SERVICE_ACCOUNT_KEY: json, CWS_PUBLISHER_ID: publisher } = process.env;
if (!zip || !json || !publisher) throw new Error('Needs a zip path, CWS_SERVICE_ACCOUNT_KEY and CWS_PUBLISHER_ID.');
const itemPath = `publishers/${publisher}/items/${item}`;

function b64url(value) {
  return Buffer.from(JSON.stringify(value)).toString('base64url');
}

function signedJwt(key) {
  const now = Math.floor(Date.now() / 1000);
  const header = b64url({ alg: 'RS256', typ: 'JWT' });
  const claims = b64url({
    iss: key.client_email,
    scope: 'https://www.googleapis.com/auth/chromewebstore',
    aud: 'https://oauth2.googleapis.com/token',
    iat: now,
    exp: now + 600,
  });
  const signature = createSign('RSA-SHA256').update(`${header}.${claims}`).sign(key.private_key, 'base64url');
  return `${header}.${claims}.${signature}`;
}

async function accessToken(key) {
  const body = new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: signedJwt(key) });
  const res = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', body });
  // Only the error text is printed: on success the body holds the token.
  if (!res.ok) {
    const error = await res.text();
    throw new Error(`Token request failed: ${res.status} ${error}`);
  }
  const answer = await res.json();
  return answer.access_token;
}

// GitHub hides only the secrets it knows, and the log of this public repo is public.
function hideFromLog(value) {
  console.log(`::add-mask::${value}`);
}

async function post(token, url, body) {
  const res = await fetch(url, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body });
  const text = await res.text();
  console.log(`${url.replace(api, '')} -> ${res.status} ${text}`);
  if (!res.ok) throw new Error(`Chrome Web Store answered ${res.status}`);
  return text;
}

async function uploadZip(token) {
  const content = await readFile(zip);
  const answer = await post(token, `${api}/upload/v2/${itemPath}:upload`, content);
  const upload = JSON.parse(answer);
  if (upload.uploadState !== 'SUCCEEDED') throw new Error('The upload was not accepted, see the answer above.');
}

async function submitForReview(token) {
  await post(token, `${api}/v2/${itemPath}:publish`);
}

const key = JSON.parse(json);
const token = await accessToken(key);
hideFromLog(token);
await uploadZip(token);
await submitForReview(token);
