// Usage: CWS_SERVICE_ACCOUNT_KEY=<json key> CWS_PUBLISHER_ID=<id> node scripts/publish-chrome.mjs <zip>
import { createSign } from "node:crypto";
import { readFile } from "node:fs/promises";

const item = "geiknpneojgcoooiocleffngaibiabai";
const api = "https://chromewebstore.googleapis.com";
const tokenUrl = "https://oauth2.googleapis.com/token";
const scope = "https://www.googleapis.com/auth/chromewebstore";
const jwtLifetimeSeconds = 600;
const [zip] = process.argv.slice(2);
// A pasted secret can carry stray spaces or a line break: AMO_JWT_SECRET did in the first v0.5.0 run.
const json = process.env.CWS_SERVICE_ACCOUNT_KEY?.trim();
const publisher = process.env.CWS_PUBLISHER_ID?.trim();
if (!zip || !json || !publisher) {
  throw new Error(
    "Needs a zip path, CWS_SERVICE_ACCOUNT_KEY and CWS_PUBLISHER_ID.",
  );
}
const itemPath = `publishers/${publisher}/items/${item}`;

function b64url(value) {
  const text = JSON.stringify(value);
  return Buffer.from(text).toString("base64url");
}

function secondsSinceEpoch() {
  return Math.floor(Date.now() / 1000);
}

function signedJwt(key) {
  const now = secondsSinceEpoch();
  const header = b64url({ alg: "RS256", typ: "JWT" });
  const claims = b64url({
    iss: key.client_email,
    scope,
    aud: tokenUrl,
    iat: now,
    exp: now + jwtLifetimeSeconds,
  });
  const unsigned = `${header}.${claims}`;
  const signature = createSign("RSA-SHA256")
    .update(unsigned)
    .sign(key.private_key, "base64url");
  return `${unsigned}.${signature}`;
}

async function accessToken(key) {
  const assertion = signedJwt(key);
  const body = new URLSearchParams({
    grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
    assertion,
  });
  const res = await fetch(tokenUrl, { method: "POST", body });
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

async function post(token, path, body) {
  const headers = { Authorization: `Bearer ${token}` };
  const res = await fetch(api + path, { method: "POST", headers, body });
  const text = await res.text();
  console.log(`${path} -> ${res.status} ${text}`);
  if (!res.ok) {
    throw new Error(`Chrome Web Store answered ${res.status}`);
  }
  return text;
}

async function uploadZip(token) {
  const content = await readFile(zip);
  const answer = await post(token, `/upload/v2/${itemPath}:upload`, content);
  const upload = JSON.parse(answer);
  if (upload.uploadState !== "SUCCEEDED") {
    throw new Error("The upload was not accepted, see the answer above.");
  }
}

async function submitForReview(token) {
  await post(token, `/v2/${itemPath}:publish`);
}

const key = JSON.parse(json);
const token = await accessToken(key);
hideFromLog(token);
await uploadZip(token);
await submitForReview(token);
