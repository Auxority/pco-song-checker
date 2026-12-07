import { loadSong, type Doc } from './pco.ts';
import { challengeFor, randomString } from './pkce.ts';

// A public OAuth app: PCO requires PKCE and issues no secret for it, so the client ID is not a secret.
const CLIENT_ID = 'c44b95ba3de3897cae89d06ac859f8ea12d2c1f3b090bb81cac8f2884907e1b4';
const PCO = 'https://api.planningcenteronline.com';

type Tokens = { access: string; refresh: string; expiresAt: number };
export type Request = { type: 'signIn' } | { type: 'loadSong'; songId: string };

class SignedOut extends Error {}

async function requestTokens(params: Record<string, string>): Promise<Tokens> {
  const r = await fetch(`${PCO}/oauth/token`, { method: 'POST', body: new URLSearchParams({ client_id: CLIENT_ID, ...params }) });
  if (!r.ok) throw new Error(`token request (${params.grant_type}) failed: HTTP ${r.status}`);
  const j = await r.json();
  // A refresh answer may leave out the refresh token; then the old one stays valid.
  const tokens = { access: j.access_token, refresh: j.refresh_token ?? params.refresh_token, expiresAt: Date.now() + j.expires_in * 1000 };
  await chrome.storage.local.set({ tokens });
  return tokens;
}

async function signIn(): Promise<void> {
  const verifier = randomString(), state = randomString(16), redirect = chrome.identity.getRedirectURL();
  const url = `${PCO}/oauth/authorize?` + new URLSearchParams({
    client_id: CLIENT_ID, redirect_uri: redirect, response_type: 'code', scope: 'services',
    code_challenge: await challengeFor(verifier), code_challenge_method: 'S256', state,
  });
  const back = new URL((await chrome.identity.launchWebAuthFlow({ url, interactive: true }))!);
  if (back.searchParams.get('state') !== state) throw new Error('sign-in answer has the wrong state');
  const code = back.searchParams.get('code');
  if (!code) throw new Error(`sign-in refused: ${back.searchParams.get('error') ?? 'no code'}`);
  await requestTokens({ grant_type: 'authorization_code', code, code_verifier: verifier, redirect_uri: redirect });
  console.info('signed in');
}

// One refresh at a time: a song load makes parallel calls, and PCO may accept each refresh token only once.
let refreshing: Promise<Tokens> | null = null;

export async function accessToken(): Promise<string> {
  const { tokens } = (await chrome.storage.local.get('tokens')) as { tokens?: Tokens };
  if (!tokens) throw new SignedOut();
  if (Date.now() < tokens.expiresAt - 60_000) return tokens.access;
  refreshing ??= requestTokens({ grant_type: 'refresh_token', refresh_token: tokens.refresh })
    .then((fresh) => { console.info('access token refreshed'); return fresh; })
    .catch(async (e) => {
      console.warn('refresh failed, so the user must sign in again:', e);
      await chrome.storage.local.remove('tokens');
      throw new SignedOut();
    })
    .finally(() => { refreshing = null; });
  return (await refreshing).access;
}

async function get(path: string): Promise<Doc> {
  const r = await fetch(`${PCO}/services/v2${path}`, { headers: { Authorization: `Bearer ${await accessToken()}` } });
  if (r.status === 401) {
    console.warn('API refused the access token; signing out');
    await chrome.storage.local.remove('tokens');
    throw new SignedOut();
  }
  if (!r.ok) throw new Error(`PCO API ${path.split('?')[0]}: HTTP ${r.status}`);
  return r.json();
}

async function handle(req: Request) {
  if (req.type === 'signIn') return signIn().then(() => ({ ok: true }));
  try {
    return { song: await loadSong(get, req.songId) };
  } catch (e) {
    if (e instanceof SignedOut) return { signedOut: true };
    throw e;
  }
}

chrome.runtime.onMessage.addListener((req: Request, _sender, respond) => {
  handle(req).then(respond, (e) => {
    console.error(`${req.type} failed:`, e);
    respond({ error: String(e instanceof Error ? e.message : e) });
  });
  return true;
});
