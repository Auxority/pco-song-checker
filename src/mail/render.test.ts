import { test } from "node:test";
import assert from "node:assert/strict";
import { leaderEmail, overviewEmail, type PlanCheck } from "./render.ts";

const plan = (over: Partial<PlanCheck> = {}): PlanCheck => ({
  id: "1",
  title: "Sunday service",
  date: "2026-12-20",
  days: 14,
  url: "https://services.planningcenteronline.com/plans/1",
  leaders: [{ name: "Sanne de Vries", email: "sanne@example.org" }],
  positions: ["Worship Leader"],
  songs: [
    {
      title: "Ancient Of Days",
      arrangement: "CityAlight",
      url: "https://services.planningcenteronline.com/songs/2",
      must: ["No sequence"],
      should: ["No YouTube link or mp3"],
    },
    {
      title: "Goede Vader",
      arrangement: "Opwekking",
      url: "https://services.planningcenteronline.com/songs/3",
      must: [],
      should: [],
    },
  ],
  state: {},
  ...over,
});

test("first email: subject names the date and the number of songs", () => {
  const mail = leaderEmail(plan(), "first");
  assert.equal(mail.subject, "Sun 20 Dec: 1 song needs work");
  assert.match(mail.html, /Hi Sanne,/);
  assert.match(mail.html, /1 song needs work before it goes on the screen/);
  assert.match(mail.html, /1 of 2 songs ready/);
  assert.match(mail.text, /Ancient Of Days\n- Must: No sequence\n- Should:/);
});

test("clean songs are left out of the leader email", () => {
  assert.doesNotMatch(leaderEmail(plan(), "first").html, /Goede Vader/);
});

test("reminder thanks for songs fixed since the first email", () => {
  const mail = leaderEmail(
    plan({
      days: 2,
      state: { openAtFirst: ["Ancient Of Days", "Goede Vader"] },
    }),
    "reminder",
  );
  assert.equal(mail.subject, "Sunday: Ancient Of Days still needs work");
  assert.match(mail.html, /Goede Vader is fixed\. Thanks!/);
});

test("no-songs email", () => {
  const mail = leaderEmail(plan({ days: 7, songs: [] }), "noSongs");
  assert.equal(mail.subject, "Sun 20 Dec: no songs planned yet");
});

test("text from PCO is escaped", () => {
  const evil = plan();
  evil.songs[0]!.title = "<img src=x onerror=alert(1)>";
  assert.doesNotMatch(leaderEmail(evil, "first").html, /<img src=x/);
});

test("overview counts songs to fix and lists services without a leader", () => {
  const mail = overviewEmail([
    plan(),
    plan({ id: "2", date: "2026-12-24", days: 4, leaders: [], songs: [] }),
  ]);
  assert.equal(mail.subject, "1 song to fix in the next 2 weeks");
  assert.match(mail.html, /No worship leader/);
  assert.match(mail.html, /No songs/);
  assert.match(mail.html, /1 ready:<\/span> Goede Vader/);
});

test("overview with nothing to fix", () => {
  const clean = plan();
  clean.songs[0]!.must = [];
  clean.songs[0]!.should = [];
  assert.equal(
    overviewEmail([clean]).subject,
    "All songs ready for the next 2 weeks",
  );
});
