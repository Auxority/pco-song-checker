import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import type { Reply, Request } from "./background.ts";

// A fake chrome.storage and PCO token endpoint that accepts each refresh token once, as OAuth 2.1 asks for public apps.
let store: Record<string, unknown> = {};
let refreshCalls = 0;
let omitRefreshToken = false;
let tokenAnswer: Record<string, unknown> = {};
let readDelay = 0;
let tokenStatus = 200;
const used = new Set<string>();
let onMessage: (
  req: Request,
  sender: unknown,
  respond: (reply: Reply) => void,
) => void;

Object.assign(globalThis, {
  chrome: {
    runtime: {
      onMessage: {
        addListener: (listener: typeof onMessage) => {
          onMessage = listener;
        },
      },
    },
    storage: {
      local: {
        // Reads the value at call time and answers after readDelay, like a slow storage read.
        get: async (key: string) => {
          const value = key in store ? { [key]: store[key] } : {};
          await new Promise((r) => setTimeout(r, readDelay));
          return value;
        },
        set: async (items: Record<string, unknown>) => {
          Object.assign(store, items);
        },
        remove: async (key: string) => {
          delete store[key];
        },
      },
    },
  },
  fetch: async (_url: string, init: { body: URLSearchParams }) => {
    refreshCalls++;
    const old = init.body.get("refresh_token")!;
    await new Promise((r) => setTimeout(r, 10));
    if (tokenStatus !== 200) {
      return new Response("", { status: tokenStatus });
    }
    if (used.has(old)) {
      return new Response('{"error":"invalid_grant"}', { status: 400 });
    }
    used.add(old);
    return Response.json({
      access_token: `access-${refreshCalls}`,
      expires_in: 7200,
      ...(omitRefreshToken ? {} : { refresh_token: `refresh-${refreshCalls}` }),
      ...tokenAnswer,
    });
  },
});
const { accessToken } = await import("./background.ts");

function send(req: Request): Promise<Reply> {
  return new Promise((respond) => onMessage(req, {}, respond));
}

beforeEach(() => {
  store = {
    tokens: {
      access: "old",
      refresh: "refresh-0",
      expiresAt: Date.now() - 1000,
    },
  };
  refreshCalls = 0;
  omitRefreshToken = false;
  tokenAnswer = {};
  readDelay = 0;
  tokenStatus = 200;
  used.clear();
});

test("parallel calls with an expired token share one refresh", async () => {
  const tokens = await Promise.all([
    accessToken(),
    accessToken(),
    accessToken(),
  ]);
  assert.deepEqual(tokens, ["access-1", "access-1", "access-1"]);
  assert.equal(refreshCalls, 1);
  assert.equal((store.tokens as { refresh: string }).refresh, "refresh-1");
});

test("a refresh answer without a refresh token keeps the old one", async () => {
  omitRefreshToken = true;
  await accessToken();
  assert.equal((store.tokens as { refresh: string }).refresh, "refresh-0");
});

test("a call whose storage read ends after a refresh still gets the fresh token", async () => {
  const first = accessToken();
  await new Promise((r) => setTimeout(r, 1));
  readDelay = 30; // this read sees the expired tokens, but answers after the refresh is done
  const tokens = await Promise.all([first, accessToken()]);
  assert.deepEqual(tokens, ["access-1", "access-1"]);
  assert.equal(refreshCalls, 1);
});

test("a token answer without expires_in signs the user out", async () => {
  tokenAnswer = { expires_in: undefined };
  await assert.rejects(accessToken());
  assert.equal(store.tokens, undefined);
});

test("a refresh token PCO refuses signs the user out", async () => {
  used.add("refresh-0");
  await assert.rejects(accessToken());
  assert.equal(store.tokens, undefined);
});

test("signing out during a refresh leaves no tokens behind", async () => {
  const refreshing = accessToken();
  const reply = await send({ type: "signOut" });
  await refreshing;
  assert.deepEqual(reply, { kind: "signedOut" });
  assert.equal(store.tokens, undefined);
});

test("a token endpoint that is down keeps the user signed in", async () => {
  tokenStatus = 503;
  await assert.rejects(accessToken(), /HTTP 503/);
  assert.equal((store.tokens as { refresh: string }).refresh, "refresh-0");
});
