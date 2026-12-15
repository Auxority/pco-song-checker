import { test } from "node:test";
import assert from "node:assert/strict";
import { spacingMs } from "./pace.ts";

test("spaces calls evenly over PCO's rate limit period, with 10% room", () => {
  const headers = {
    "X-PCO-API-Request-Rate-Limit": "100",
    "X-PCO-API-Request-Rate-Period": "20",
  };
  assert.equal(spacingMs(headers), 220);
});

test("reads the headers in any case and a period with a unit", () => {
  const headers = {
    "x-pco-api-request-rate-limit": "75",
    "x-pco-api-request-rate-period": "20 seconds",
  };
  assert.equal(spacingMs(headers), 293);
});

test("no spacing when PCO sends no rate limit headers", () => {
  assert.equal(spacingMs({}), 0);
});
