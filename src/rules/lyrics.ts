import type { Settings } from './settings.ts';
import type { Arrangement, Finding, Song } from './types.ts';

// Dutch headers are recognised as headers, so they can be flagged and later translated.
const dutchLabels = ['COUPLET', 'VOORREFREIN', 'REFREIN', 'BRUG', 'TUSSENSPEL', 'SLOT'];

export type Section = { header: string | null; lines: string[] };

export const blank = (line: string) => line.trim() === '';
const normalize = (label: string) => label.toUpperCase().replace(/-/g, '');
const labelOf = (header: string) => header.replace(/ \d+$/, '');
const length = (line: string) => [...line.trimEnd()].length;
const chords = /\[[^\]]*\]/g;

// The lines as ProPresenter shows them: chords removed, and lines of only chords and bar marks left out.
export function lyricsOf(lines: string[]): string[] {
  return lines
    .filter((l) => !l.includes('[') || /\p{L}/u.test(l.replace(chords, '')))
    .map((l) => (l.includes('[') ? l.replace(chords, '').replace(/ {2,}/g, ' ').trimStart() : l.replace(/ {2,}/g, ' ')));
}

export function sectionsOf(lines: string[], settings: Settings): Section[] {
  const known = new Set([...settings.headers, ...dutchLabels].map(normalize));
  const sections: Section[] = [{ header: null, lines: [] }];
  for (const line of lines) {
    const m = line.trim().match(/^([A-Za-z-]+)(?: \d+)?$/);
    if (m && known.has(normalize(m[1]!))) sections.push({ header: line.trim(), lines: [] });
    else sections.at(-1)!.lines.push(line);
  }
  return sections.filter((s, i) => i > 0 || s.lines.some((l) => !blank(l)));
}

// A block is the lines between two blank lines; in ProPresenter each block is one slide.
export function blocksOf(lines: string[]): string[][] {
  const blocks: string[][] = [[]];
  for (const line of lines) {
    if (blank(line)) blocks.push([]);
    else blocks.at(-1)!.push(line);
  }
  return blocks.filter((b) => b.length > 0);
}

const result = (rule: string, status: 'warning' | 'error', details: string[]): Finding =>
  details.length ? { rule, status, details } : { rule, status: 'pass' };

export function lyricsRules(a: Arrangement, song: Song, settings: Settings): Finding[] {
  if (blank(a.chordChart)) return [{ rule: 'ruleLyricsNotEmpty', status: 'error' }];
  const lines = a.chordChart.split(/\r?\n/);
  const sections = sectionsOf(lines, settings);
  const headers = sections.flatMap((s) => (s.header ? [s.header] : []));

  const byLabel = new Map<string, string[]>();
  for (const h of headers) byLabel.set(normalize(labelOf(h)), [...(byLabel.get(normalize(labelOf(h))) ?? []), h]);
  const groups = [...byLabel.values()];

  const seen = new Map<string, string>();
  const duplicates: string[] = [];
  for (const s of sections) {
    const text = s.lines.filter((l) => !blank(l)).map((l) => l.trim()).join('\n');
    if (!s.header || !text) continue;
    const first = seen.get(text);
    if (first === undefined) seen.set(text, s.header);
    else if (first !== s.header) duplicates.push(`${first} = ${s.header}`);
  }

  const other = settings.otherLanguages.some((t) => t.toLowerCase() === song.taal?.toLowerCase());
  const max = other ? settings.maxLinesOther : settings.maxLinesDutch;
  const blocks = sections.flatMap((s) => blocksOf(lyricsOf(s.lines)).map((block) => ({ header: s.header, block })));
  const tooManyLines = blocks.filter((b) => b.block.length > max).map((b) => (b.header ? `${b.header}: ` : '') + b.block[0]!.trim());
  const longLines = blocks.flatMap((b) => b.block.filter((l) => length(l) > settings.maxLineLength).map((line) => ({ line: line.trimEnd(), full: b.block.length >= max })));

  return [
    { rule: 'ruleLyricsNotEmpty', status: 'pass' },
    { rule: 'ruleHeadersPresent', status: headers.length ? 'pass' : 'error' },
    result('ruleHeaderLabels', 'error', headers.filter((h) => !settings.headers.includes(labelOf(h)))),
    result('ruleHeaderRepeated', 'error', groups.filter((hs) => hs.length > 1 && hs.some((h) => labelOf(h) === h)).map((hs) => labelOf(hs[0]!))),
    result('ruleHeaderSingleNumber', 'warning', groups.filter((hs) => hs.length === 1 && labelOf(hs[0]!) !== hs[0]).map((hs) => hs[0]!)),
    result('ruleDuplicateSections', 'warning', duplicates),
    result('ruleBlockLines', 'error', tooManyLines),
    // A long line in a full block wraps in ProPresenter and pushes the last line off the slide.
    result('ruleLineLength', longLines.some((l) => l.full) ? 'error' : 'warning', longLines.map((l) => l.line)),
    { rule: 'ruleTrailingSpaces', status: lines.some((l) => /[ \t\xa0]+$/.test(l)) ? 'warning' : 'pass' },
    { rule: 'ruleEmptyLines', status: lines.some((l, i) => i > 0 && blank(l) && blank(lines[i - 1]!)) ? 'warning' : 'pass' },
    { rule: 'ruleSpecialCharacters', status: lines.some((l) => /[‘’“”\t\xa0]|\p{Extended_Pictographic}/u.test(l)) ? 'warning' : 'pass' },
  ];
}
