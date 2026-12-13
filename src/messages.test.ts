import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const messages = JSON.parse(readFileSync("_locales/en/messages.json", "utf8"));
const rules = new Set<string>(
  readdirSync("src/rules")
    .filter((f) => f.endsWith(".ts") && !f.endsWith(".test.ts"))
    .flatMap(
      (f) =>
        readFileSync(`src/rules/${f}`, "utf8").match(/\brule[A-Z]\w+/g) ?? [],
    ),
);

test("every rule has a sentence and a short title", () => {
  assert.ok(rules.size > 30, "rules found");
  for (const rule of rules) {
    assert.ok(messages[rule]?.message, `${rule} has no message`);
    assert.ok(messages[`${rule}Title`]?.message, `${rule} has no Title`);
  }
});
