import { test } from "node:test";
import assert from "node:assert/strict";
import { groupIdOf, loadSong, tagsWithControle } from "./pco.ts";
import { amazingGrace } from "./rules/fixtures/amazing-grace.ts";
import { fakeApi, groups, tag } from "./fake-pco.ts";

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

test("the Controle tag is swapped for To Do, the other tags stay", () => {
  const arrangementTags = { data: [tag("Engels", "2"), tag("Done", "4")] };
  const controleTags = { data: [tag("Done", "4"), tag("To Do", "4")] };
  assert.deepEqual(
    tagsWithControle(arrangementTags, { data: groups }, controleTags, "To Do"),
    ["Engels", "To Do"],
  );
});

test("without a To Do tag in Controle nothing is swapped", () => {
  const arrangementTags = { data: [tag("Done", "4")] };
  const controleTags = { data: [tag("Done", "4")] };
  assert.throws(
    () =>
      tagsWithControle(
        arrangementTags,
        { data: groups },
        controleTags,
        "To Do",
      ),
    /No "To Do" tag in Controle/,
  );
});

test("a tag group is found by name", () => {
  assert.equal(groupIdOf({ data: groups }, "Controle"), "4");
  assert.equal(groupIdOf({ data: groups }, "Missing"), null);
});
