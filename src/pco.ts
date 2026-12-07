import type { Arrangement, Attachment, Key, Song } from './rules/types.ts';

type Resource<A = Record<string, unknown>> = { id: string; type: string; attributes: A; relationships?: Record<string, { data: { id: string } | null }> };
export type Doc = { data: Resource | Resource[]; included?: Resource[] };

// PCO's documented attributes, so a misspelt field fails to compile. Trusted as given, not checked at runtime.
type SongAttributes = { title: string; ccli_number: number | null; author: string | null; copyright: string | null };
type ArrangementAttributes = { name: string; bpm: number | null; meter: string | null; sequence: string[]; chord_chart: string | null; chord_chart_key: string | null };
type KeyAttributes = { name: string | null; starting_key: string; starting_minor: boolean };
type AttachmentAttributes = { filename: string; pco_type: string; content_type: string | null };
type NameAttributes = { name: string };
// Fetches a path below /services/v2 and returns the JSON:API document.
export type Get = (path: string) => Promise<Doc>;

const list = <A>(doc: Doc) => (Array.isArray(doc.data) ? doc.data : [doc.data]) as Resource<A>[];

// The tag picked in each tag group, by group name ("Bundel", "Taal", "Controle").
function tagsByGroup(doc: Doc): Map<string, string> {
  const groups = new Map((doc.included ?? []).filter((r) => r.type === 'TagGroup').map((g) => [g.id, (g as Resource<NameAttributes>).attributes.name]));
  return new Map(list<NameAttributes>(doc).map((t) => [groups.get(t.relationships?.tag_group?.data?.id ?? '') ?? '', t.attributes.name]));
}

const attachment = (a: Resource<AttachmentAttributes>): Attachment => ({ filename: a.attributes.filename, pcoType: a.attributes.pco_type, contentType: a.attributes.content_type });

async function loadArrangement(get: Get, songPath: string, a: Resource<ArrangementAttributes>): Promise<Arrangement> {
  const path = `${songPath}/arrangements/${a.id}`;
  const [tags, keys, attachments] = await Promise.all([get(`${path}/tags?include=tag_group&per_page=100`), get(`${path}/keys?per_page=100`), get(`${path}/attachments?per_page=100`)]);
  const loadedKeys: Key[] = await Promise.all(list<KeyAttributes>(keys).map(async (k) => ({
    name: k.attributes.name,
    startingKey: k.attributes.starting_key,
    startingMinor: k.attributes.starting_minor,
    attachments: list<AttachmentAttributes>(await get(`${path}/keys/${k.id}/attachments?per_page=100`)).map(attachment),
  })));
  const at = a.attributes;
  return {
    id: a.id,
    name: at.name,
    bpm: at.bpm,
    meter: at.meter,
    sequence: at.sequence,
    chordChart: at.chord_chart ?? '',
    chordChartKey: at.chord_chart_key,
    controle: tagsByGroup(tags).get('Controle') ?? null,
    keys: loadedKeys,
    attachments: list<AttachmentAttributes>(attachments).map(attachment),
  };
}

// One song with its tags, arrangements, keys and attachments; about 3 + 4 per arrangement API calls.
export async function loadSong(get: Get, songId: string): Promise<Song> {
  const path = `/songs/${encodeURIComponent(songId)}`;
  const [song, tags, arrangements] = await Promise.all([get(path), get(`${path}/tags?include=tag_group&per_page=100`), get(`${path}/arrangements?per_page=100`)]);
  const s = list<SongAttributes>(song)[0]!.attributes;
  const groups = tagsByGroup(tags);
  return {
    id: songId,
    title: s.title,
    ccliNumber: s.ccli_number,
    author: s.author,
    copyright: s.copyright,
    bundel: groups.get('Bundel') ?? null,
    taal: groups.get('Taal') ?? null,
    arrangements: await Promise.all(list<ArrangementAttributes>(arrangements).map((a) => loadArrangement(get, path, a))),
  };
}
