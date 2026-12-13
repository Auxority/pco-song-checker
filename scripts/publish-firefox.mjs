// Usage: AMO_JWT_ISSUER=<key> AMO_JWT_SECRET=<secret> node scripts/publish-firefox.mjs <add-on zip> <source zip>
import { createHmac } from "node:crypto";
import { readFile } from "node:fs/promises";
import { basename } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

const addon = "pco-song-checker@kerkdefontein.nl";
const api = "https://addons.mozilla.org/api/v5/addons/";
const jwtLifetimeSeconds = 300;
const validationTimeout = 300_000;
const validationPollInterval = 2000;
const [zip, source] = process.argv.slice(2);
// A pasted secret can carry stray spaces or a line break: AMO_JWT_SECRET did in the first v0.5.0 run.
const issuer = process.env.AMO_JWT_ISSUER?.trim();
const secret = process.env.AMO_JWT_SECRET?.trim();
if (!zip || !source || !issuer || !secret) {
  throw new Error(
    "Needs the add-on zip, the source zip, AMO_JWT_ISSUER and AMO_JWT_SECRET.",
  );
}

function b64url(value) {
  const text = JSON.stringify(value);
  return Buffer.from(text).toString("base64url");
}

function secondsSinceEpoch() {
  return Math.floor(Date.now() / 1000);
}

// A fresh JWT per request, because waiting for validation can outlast one JWT's 5 minutes.
function signedJwt() {
  const now = secondsSinceEpoch();
  const header = b64url({ alg: "HS256", typ: "JWT" });
  const claims = b64url({
    iss: issuer,
    iat: now,
    exp: now + jwtLifetimeSeconds,
  });
  const unsigned = `${header}.${claims}`;
  const signature = createHmac("sha256", secret)
    .update(unsigned)
    .digest("base64url");
  return `${unsigned}.${signature}`;
}

async function call(method, path, body) {
  const jwt = signedJwt();
  const headers = { Authorization: `JWT ${jwt}`, Accept: "application/json" };
  const res = await fetch(api + path, { method, headers, body });
  const text = await res.text();
  console.log(`${method} ${path} -> ${res.status}`);
  if (!res.ok) {
    throw new Error(`AMO answered ${res.status}: ${text}`);
  }
  return JSON.parse(text);
}

async function fileOf(path) {
  const content = await readFile(path);
  return new File([content], basename(path));
}

async function uploadAddon() {
  const file = await fileOf(zip);
  const form = new FormData();
  form.set("channel", "listed");
  form.set("upload", file);
  return call("POST", "upload/", form);
}

async function waitForValidation(upload) {
  const deadline = Date.now() + validationTimeout;
  let current = upload;
  while (!current.processed) {
    if (Date.now() > deadline) {
      throw new Error("AMO did not finish validating within 5 minutes.");
    }
    await sleep(validationPollInterval);
    current = await call("GET", `upload/${upload.uuid}/`);
  }
  if (!current.valid) {
    throw new Error(
      `Validation failed: ${JSON.stringify(current.validation, null, 2)}`,
    );
  }
  return current;
}

// One request, so a version never exists without the source zip its review needs.
async function submitVersion(upload) {
  const sourceFile = await fileOf(source);
  const form = new FormData();
  form.set("upload", upload.uuid);
  form.set("source", sourceFile);
  return call("POST", `addon/${addon}/versions/`, form);
}

const upload = await uploadAddon();
const validated = await waitForValidation(upload);
const version = await submitVersion(validated);
console.log(
  `Submitted version ${version.version} (id ${version.id}) for review.`,
);
