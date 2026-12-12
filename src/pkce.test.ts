import { test } from "node:test";
import assert from "node:assert/strict";
import { challengeFor, randomString } from "./pkce.ts";

test("challenge matches the RFC 7636 example", async () => {
  assert.equal(
    await challengeFor("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"),
    "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM",
  );
});

test("verifier is 43 URL-safe characters", () => {
  assert.match(randomString(), /^[A-Za-z0-9_-]{43}$/);
});
