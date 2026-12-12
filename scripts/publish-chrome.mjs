// Uploads a zip to the Chrome Web Store and submits it for review (API v2, service account, no refresh token).
// Usage: CWS_SERVICE_ACCOUNT_KEY=<json key> CWS_PUBLISHER_ID=<id> node scripts/publish-chrome.mjs <zip>
import { createSign } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const item = 'geiknpneojgcoooiocleffngaibiabai';
const api = 'https://chromewebstore.googleapis.com';
const b64url = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');

// The signed JWT that Google swaps for an access token (OAuth 2.0 for service accounts).
export function assertion(key, now = Math.floor(Date.now() / 1000)) {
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
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: assertion(key) }),
  });
  // The body holds the token on success, so only Google's error text is printed.
  if (!res.ok) throw new Error(`Token request failed: ${res.status} ${await res.text()}`);
  return (await res.json()).access_token;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [zip] = process.argv.slice(2);
  const { CWS_SERVICE_ACCOUNT_KEY: json, CWS_PUBLISHER_ID: publisher } = process.env;
  if (!zip || !json || !publisher) throw new Error('Needs a zip path, CWS_SERVICE_ACCOUNT_KEY and CWS_PUBLISHER_ID.');
  const token = await accessToken(JSON.parse(json));
  // GitHub hides only the secrets it knows; this token is made during the run, and the job log is public.
  console.log(`::add-mask::${token}`);
  const path = `publishers/${publisher}/items/${item}`;

  // Prints and returns the store's answer as text: the publish answer is only shown, never read.
  const call = async (url, body) => {
    const res = await fetch(url, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body });
    const text = await res.text();
    console.log(`${url.replace(api, '')} -> ${res.status} ${text}`);
    if (!res.ok) throw new Error(`Chrome Web Store answered ${res.status}`);
    return text;
  };

  const upload = JSON.parse(await call(`${api}/upload/v2/${path}:upload`, await readFile(zip)));
  if (upload.uploadState !== 'SUCCEEDED') throw new Error('The upload was not accepted, see the answer above.');
  await call(`${api}/v2/${path}:publish`);
}
