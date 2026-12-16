import { test } from "node:test";
import assert from "node:assert/strict";
import { loadSong, type Doc } from "./pco.ts";
import { amazingGrace } from "./rules/fixtures/amazing-grace.ts";

const groups = [
  { id: "1", type: "TagGroup", attributes: { name: "Bundel" } },
  { id: "2", type: "TagGroup", attributes: { name: "Taal" } },
  { id: "3", type: "TagGroup", attributes: { name: "Thema" } },
  { id: "4", type: "TagGroup", attributes: { name: "Controle" } },
];
const tag = (name: string, group: string) => ({
  id: name,
  type: "Tag",
  attributes: { name },
  relationships: { tag_group: { data: { id: group } } },
});
const file = (
  a: { filename: string; pcoType: string; contentType: string | null },
  i: number,
) => ({
  id: String(i),
  type: "Attachment",
  attributes: {
    filename: a.filename,
    pco_type: a.pcoType,
    content_type: a.contentType,
  },
});

// The API documents PCO returns for Amazing Grace, rebuilt from the fixture in PCO's snake_case.
// Like the real API, the tags endpoints give no tag groups in "included"; their names come from /tag_groups.
function fakeApi(): Record<string, Doc> {
  const s = amazingGrace,
    base = `/songs/${s.id}`;
  const docs: Record<string, Doc> = {
    "/tag_groups?per_page=100": { data: groups },
    [base]: {
      data: {
        id: s.id,
        type: "Song",
        attributes: {
          title: s.title,
          ccli_number: s.ccliNumber,
          author: s.author,
          copyright: s.copyright,
          themes: "Grace",
        },
      },
    },
    [`${base}/tags?per_page=100`]: {
      data: [tag(s.bundel!, "1"), tag("Genade", "3"), tag(s.taal!, "2")],
    },
    [`${base}/arrangements?per_page=100`]: {
      data: s.arrangements.map((a) => ({
        id: a.id,
        type: "Arrangement",
        attributes: {
          name: a.name,
          bpm: a.bpm,
          meter: a.meter,
          sequence: a.sequence,
          chord_chart: a.chordChart,
          chord_chart_key: a.chordChartKey,
          lyrics: "ignored",
        },
      })),
    },
  };
  for (const a of s.arrangements) {
    const p = `${base}/arrangements/${a.id}`;
    docs[`${p}/tags?per_page=100`] = {
      data: a.controle ? [tag(a.controle, "4")] : [],
    };
    docs[`${p}/keys?per_page=100`] = {
      data: a.keys.map((k, i) => ({
        id: String(i),
        type: "Key",
        attributes: {
          name: k.name,
          starting_key: k.startingKey,
          starting_minor: k.startingMinor,
        },
      })),
    };
    docs[`${p}/attachments?per_page=100`] = { data: a.attachments.map(file) };
    a.keys.forEach((k, i) => {
      docs[`${p}/keys/${i}/attachments?per_page=100`] = {
        data: k.attachments.map(file),
      };
    });
  }
  return docs;
}

test("loads a song with its tags, arrangements, keys and attachments", async () => {
  const docs = fakeApi(),
    asked: string[] = [],
    detected: string[] = [];
  const get = async (path: string) => {
    asked.push(path);
    assert.ok(docs[path], `unexpected call: ${path}`);
    return docs[path]!;
  };
  const song = await loadSong(
    get,
    async (text) => {
      detected.push(text);
      return null;
    },
    amazingGrace.id,
  );
  assert.deepEqual(song, amazingGrace);
  assert.ok(
    detected[0]!.startsWith("Amazing grace how sweet the sound\n"),
    "the language comes from the sung text, without headers",
  );
  assert.equal(
    asked.length,
    Object.keys(docs).length,
    "every document is fetched once",
  );
});

test("a song without tags has no Bundel, Taal or Controle", async () => {
  const docs = fakeApi();
  for (const path of Object.keys(docs)) {
    if (path.includes("/tags?")) {
      docs[path] = { data: [] };
    }
  }
  const song = await loadSong(
    async (path) => docs[path]!,
    async () => null,
    amazingGrace.id,
  );
  assert.equal(song.bundel, null);
  assert.equal(song.taal, null);
  assert.ok(song.arrangements.every((a) => a.controle === null));
});

test("loads only the asked arrangement, or none for null", async () => {
  const docs = fakeApi(),
    asked: string[] = [];
  const list = `/songs/${amazingGrace.id}/arrangements?per_page=100`;
  const listed = [docs[list]!.data].flat();
  const other = {
    ...listed[0]!,
    id: "other",
    attributes: { ...listed[0]!.attributes, name: "Piano" },
  };
  docs[list] = { data: [...listed, other] };
  const get = async (path: string) => {
    asked.push(path);
    assert.ok(docs[path], `unexpected call: ${path}`);
    return docs[path]!;
  };
  const planned = amazingGrace.arrangements[0]!.id;
  const only = await loadSong(get, async () => null, amazingGrace.id, planned);
  assert.deepEqual(only, {
    ...amazingGrace,
    arrangementNames: ["Alan Jackson", "Piano"],
  });
  const none = await loadSong(get, async () => null, amazingGrace.id, null);
  assert.deepEqual(none.arrangements, []);
  assert.deepEqual(
    none.arrangementNames,
    ["Alan Jackson", "Piano"],
    "the names of all arrangements, also those not loaded",
  );
  assert.ok(!asked.some((p) => p.includes("/arrangements/other")));
});
