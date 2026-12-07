import type { Arrangement, Attachment, Key, Song } from './rules/types.ts';

type Resource = { id: string; type: string; attributes: Record<string, any>; relationships?: Record<string, { data: { id: string } | null }> };
export type Doc = { data: Resource | Resource[]; included?: Resource[] };
// Fetches a path below /services/v2 and returns the JSON:API document.
export type Get = (path: string) => Promise<Doc>;

const list = (doc: Doc) => (Array.isArray(doc.data) ? doc.data : [doc.data]);

// The tag picked in each tag group, by group name ("Bundel", "Taal", "Controle").
function tagsByGroup(doc: Doc): Map<string, string> {
  const groups = new Map((doc.included ?? []).filter((r) => r.type === 'TagGroup').map((g) => [g.id, g.attributes.name as string]));
  return new Map(list(doc).map((t) => [groups.get(t.relationships?.tag_group?.data?.id ?? '') ?? '', t.attributes.name as string]));
}

const attachment = (a: Resource): Attachment => ({ filename: a.attributes.filename, pcoType: a.attributes.pco_type, contentType: a.attributes.content_type });

async function loadArrangement(get: Get, songPath: string, a: Resource): Promise<Arrangement> {
  const path = `${songPath}/arrangements/${a.id}`;
  const [tags, keys, attachments] = await Promise.all([get(`${path}/tags?include=tag_group&per_page=100`), get(`${path}/keys?per_page=100`), get(`${path}/attachments?per_page=100`)]);
  const loadedKeys: Key[] = await Promise.all(list(keys).map(async (k) => ({
    name: k.attributes.name,
    startingKey: k.attributes.starting_key,
    startingMinor: k.attributes.starting_minor,
    attachments: list(await get(`${path}/keys/${k.id}/attachments?per_page=100`)).map(attachment),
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
    attachments: list(attachments).map(attachment),
  };
}

// One song with its tags, arrangements, keys and attachments; about 3 + 4 per arrangement API calls.
export async function loadSong(get: Get, songId: string): Promise<Song> {
  const path = `/songs/${encodeURIComponent(songId)}`;
  const [song, tags, arrangements] = await Promise.all([get(path), get(`${path}/tags?include=tag_group&per_page=100`), get(`${path}/arrangements?per_page=100`)]);
  const s = list(song)[0]!.attributes;
  const groups = tagsByGroup(tags);
  return {
    id: songId,
    title: s.title,
    ccliNumber: s.ccli_number,
    author: s.author,
    copyright: s.copyright,
    bundel: groups.get('Bundel') ?? null,
    taal: groups.get('Taal') ?? null,
    arrangements: await Promise.all(list(arrangements).map((a) => loadArrangement(get, path, a))),
  };
}
