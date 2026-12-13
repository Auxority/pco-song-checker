import { loadSong, type Detect, type Doc } from "./pco.ts";
import type { Song } from "./rules/types.ts";
import { challengeFor, randomString } from "./pkce.ts";

// A public OAuth app: PCO requires PKCE and issues no secret for it, so the client ID is not a secret.
const CLIENT_ID =
  "c44b95ba3de3897cae89d06ac859f8ea12d2c1f3b090bb81cac8f2884907e1b4";
const PCO = "https://api.planningcenteronline.com";

type Tokens = { access: string; refresh: string; expiresAt: number };
export type Request =
  | { type: "signIn" }
  | { type: "signOut" }
  | { type: "loadSong"; songId: string };
export type Reply =
  | { kind: "loaded"; song: Song }
  | { kind: "signedOut" }
  | { kind: "signedIn" }
  | { kind: "failed"; error: string };

class SignedOut extends Error {}
// PCO turned the grant down; other failures may pass, so the tokens stay.
class Refused extends Error {}

async function requestTokens(params: Record<string, string>): Promise<Tokens> {
  const r = await fetch(`${PCO}/oauth/token`, {
    method: "POST",
    body: new URLSearchParams({ client_id: CLIENT_ID, ...params }),
  });
  if (r.status === 400 || r.status === 401) {
    throw new Refused(
      `token request (${params.grant_type}) refused: HTTP ${r.status}`,
    );
  }
  if (!r.ok) {
    throw new Error(
      `token request (${params.grant_type}) failed: HTTP ${r.status}`,
    );
  }
  const j = await r.json();
  // A refresh answer may leave out the refresh token; then the old one stays valid.
  const refresh = j.refresh_token ?? params.refresh_token;
  if (
    typeof j.access_token !== "string" ||
    typeof refresh !== "string" ||
    !Number.isFinite(j.expires_in)
  ) {
    throw new Refused(
      `token request (${params.grant_type}) gave an incomplete answer`,
    );
  }
  const tokens = {
    access: j.access_token,
    refresh,
    expiresAt: Date.now() + j.expires_in * 1000,
  };
  await chrome.storage.local.set({ tokens });
  return tokens;
}

async function signIn(): Promise<void> {
  const verifier = randomString(),
    state = randomString(16),
    redirect = chrome.identity.getRedirectURL();
  const url =
    `${PCO}/oauth/authorize?` +
    new URLSearchParams({
      client_id: CLIENT_ID,
      redirect_uri: redirect,
      response_type: "code",
      scope: "services",
      code_challenge: await challengeFor(verifier),
      code_challenge_method: "S256",
      state,
    });
  const back = new URL(
    (await chrome.identity.launchWebAuthFlow({ url, interactive: true }))!,
  );
  if (back.searchParams.get("state") !== state) {
    throw new Error("sign-in answer has the wrong state");
  }
  const code = back.searchParams.get("code");
  if (!code) {
    throw new Error(
      `sign-in refused: ${back.searchParams.get("error") ?? "no code"}`,
    );
  }
  await requestTokens({
    grant_type: "authorization_code",
    code,
    code_verifier: verifier,
    redirect_uri: redirect,
  });
  console.info("signed in");
}

async function signOut(reason: string, cause?: unknown): Promise<never> {
  console.warn(reason, cause ?? "");
  await chrome.storage.local.remove("tokens");
  throw new SignedOut();
}

async function readOrRefresh(): Promise<string> {
  const { tokens } = (await chrome.storage.local.get("tokens")) as {
    tokens?: Tokens;
  };
  if (!tokens) {
    throw new SignedOut();
  }
  if (Date.now() < tokens.expiresAt - 60_000) {
    return tokens.access;
  }
  try {
    const fresh = await requestTokens({
      grant_type: "refresh_token",
      refresh_token: tokens.refresh,
    });
    console.info("access token refreshed");
    return fresh.access;
  } catch (e) {
    if (!(e instanceof Refused)) {
      throw e;
    }
    return signOut("refresh failed, so the user must sign in again:", e);
  }
}

// One lookup at a time, read included: a song load makes parallel calls, and PCO accepts each refresh token only once.
let current: Promise<string> | null = null;

export function accessToken(): Promise<string> {
  return (current ??= readOrRefresh().finally(() => {
    current = null;
  }));
}

// A refresh still running would store its new tokens after they were removed.
async function forgetTokens(): Promise<void> {
  await current?.catch(() => {});
  await chrome.storage.local.remove("tokens");
  console.info("signed out by the user");
}

async function get(path: string): Promise<Doc> {
  const r = await fetch(`${PCO}/services/v2${path}`, {
    headers: { Authorization: `Bearer ${await accessToken()}` },
  });
  if (r.status === 401) {
    return signOut("API refused the access token; signing out");
  }
  if (!r.ok) {
    throw new Error(`PCO API ${path.split("?")[0]}: HTTP ${r.status}`);
  }
  return r.json();
}

// Detected from the saved lyrics: the language rarely changes while someone edits.
const detect: Detect = (text) =>
  text
    ? chrome.i18n.detectLanguage(text).catch(() => null)
    : Promise.resolve(null);

async function handle(req: Request): Promise<Reply> {
  if (req.type === "signIn") {
    return signIn().then(() => ({ kind: "signedIn" }));
  }
  if (req.type === "signOut") {
    return forgetTokens().then(() => ({ kind: "signedOut" }));
  }
  try {
    return { kind: "loaded", song: await loadSong(get, detect, req.songId) };
  } catch (e) {
    if (e instanceof SignedOut) {
      return { kind: "signedOut" };
    }
    throw e;
  }
}

chrome.runtime.onMessage.addListener((req: Request, _sender, respond) => {
  handle(req).then(respond, (e) => {
    console.error(`${req.type} failed:`, e);
    respond({
      kind: "failed",
      error: String(e instanceof Error ? e.message : e),
    } satisfies Reply);
  });
  return true;
});
