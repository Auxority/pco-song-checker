// Usage: CLASPRC_JSON=<~/.clasprc.json> APPS_SCRIPT_ID=<id> node scripts/deploy-mail.mjs
// Replaces the Apps Script project's files with dist/mail, as `clasp push --force` did, without clasp's 229 packages.
import { readFile } from "node:fs/promises";

const tokenUrl = "https://oauth2.googleapis.com/token";
const api = "https://script.googleapis.com/v1/projects";
// A pasted secret can carry stray spaces or a line break: AMO_JWT_SECRET did in the first v0.5.0 run.
const json = process.env.CLASPRC_JSON?.trim();
const scriptId = process.env.APPS_SCRIPT_ID?.trim();
if (!json || !scriptId) {
  throw new Error("Needs CLASPRC_JSON and APPS_SCRIPT_ID.");
}

// `clasp login` stored a refresh token for clasp's OAuth client; it buys a short-lived access token.
async function accessToken(login) {
  const body = new URLSearchParams({
    grant_type: "refresh_token",
    client_id: login.client_id,
    client_secret: login.client_secret,
    refresh_token: login.refresh_token,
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

// updateContent deletes every file it isn't given, so this is the whole project.
async function projectFiles() {
  const code = await readFile("dist/mail/Code.js", "utf8");
  const manifest = await readFile("dist/mail/appsscript.json", "utf8");
  return [
    { name: "Code", type: "SERVER_JS", source: code },
    { name: "appsscript", type: "JSON", source: manifest },
  ];
}

async function replaceContent(token, files) {
  const res = await fetch(`${api}/${scriptId}/content`, {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ files }),
  });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`Apps Script answered ${res.status}: ${text}`);
  }
  console.log(
    `Apps Script ${scriptId} -> ${res.status}, ${files.length} files`,
  );
}

const login = JSON.parse(json).tokens.default;
const token = await accessToken(login);
hideFromLog(token);
await replaceContent(token, await projectFiles());
