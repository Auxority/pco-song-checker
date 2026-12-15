import { test } from "node:test";
import assert from "node:assert/strict";
import { daysUntil, next, type State } from "./schedule.ts";

const run = (
  days: number,
  songs: number,
  open: number,
  state: State = {},
  leaders = 1,
) => next(state, { days, songs, open, leaders, today: `day-${days}` });

test("days between two calendar dates", () => {
  assert.equal(daysUntil("2026-12-06", "2026-12-20"), 14);
  assert.equal(daysUntil("2026-12-31", "2027-01-01"), 1);
  assert.equal(daysUntil("2026-03-28", "2026-03-30"), 2);
});

test("nothing before the two-week window", () => {
  assert.equal(run(15, 3, 2).email, null);
  assert.deepEqual(run(15, 3, 2).state, {});
});

test("first email two weeks ahead when songs are planned and something is open", () => {
  const { email, state } = run(14, 5, 2);
  assert.equal(email, "first");
  assert.equal(state.first, "day-14");
});

test("no email when every song is clean", () => {
  assert.equal(run(14, 5, 0).email, null);
});

test("without songs at two weeks, the first email waits for one week", () => {
  const seen = run(14, 0, 0).state;
  assert.equal(seen.hadSongs, false);
  assert.equal(run(10, 3, 2, seen).email, null);
  assert.equal(run(7, 3, 2, seen).email, "first");
});

test("songs planned at two weeks but only broken later: email the next day", () => {
  const seen = run(14, 5, 0).state;
  assert.equal(run(12, 5, 1, seen).email, "first");
});

test("still no songs one week ahead: tell the worship leader once", () => {
  const seen = run(14, 0, 0).state;
  const { email, state } = run(7, 0, 0, seen);
  assert.equal(email, "noSongs");
  assert.equal(run(6, 0, 0, state).email, null);
});

test("reminder two days ahead when still open", () => {
  const first = run(14, 5, 2).state;
  assert.equal(run(3, 5, 2, first).email, null);
  const { email, state } = run(2, 5, 1, first);
  assert.equal(email, "reminder");
  assert.equal(run(1, 5, 1, state).email, null);
});

test("no reminder when everything was fixed", () => {
  const first = run(14, 5, 2).state;
  assert.equal(run(2, 5, 0, first).email, null);
});

test("a missed day still sends: the window is a range, not one day", () => {
  assert.equal(run(13, 5, 2).email, "first");
  const first = run(13, 5, 2).state;
  assert.equal(run(1, 5, 2, first).email, "reminder");
});

test("first email and reminder never go out on the same day", () => {
  const { email, state } = run(2, 5, 2);
  assert.equal(email, "first");
  assert.equal(run(2, 5, 2, state).email, null);
});

test("without a worship leader nothing is sent or marked, so a leader added later still gets the email", () => {
  const nobody = run(14, 5, 2, {}, 0);
  assert.equal(nobody.email, null);
  assert.equal(nobody.state.first, undefined);
  assert.equal(run(12, 5, 2, nobody.state).email, "first");
});
