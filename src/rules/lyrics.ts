import type { Settings } from './settings.ts';
import type { Arrangement, Finding, Mark, Song } from './types.ts';

// Dutch headers are recognised as headers, so they can be flagged, and "Fix headers" translates them.
export const dutchHeaders: Record<string, string> = { COUPLET: 'VERSE', VOORREFREIN: 'PRECHORUS', REFREIN: 'CHORUS', BRUG: 'BRIDGE', TUSSENSPEL: 'INSTRUMENTAL', SLOT: 'OUTRO' };

// n is the line's index in the chord chart, so a finding can point at it in the editor.
export type Line = { text: string; n: number };
export type Section = { header: string | null; at: number; lines: Line[] };

export const linesOf = (chart: string): Line[] => chart.split(/\r?\n/).map((text, n) => ({ text, n }));
export const blank = (line: string) => line.trim() === '';
export const normalize = (label: string) => label.toUpperCase().replace(/-/g, '');
export const labelOf = (header: string) => header.replace(/ \d+$/, '');
const length = (line: string) => [...line.trimEnd()].length;
const chords = /\[[^\]]*\]/g;

export const lineMark = (n: number, text: string): Mark => ({ line: n, start: 0, end: text.trimEnd().length });
export const marksOf = (lines: Line[], re: RegExp): Mark[] =>
  lines.flatMap((l) => [...l.text.matchAll(re)].map((m) => ({ line: l.n, start: m.index, end: m.index + m[0].length })));
// Chords blanked out with spaces, so a word found here sits at the same place in the chord chart.
export const withoutChords = (l: Line): Line => ({ n: l.n, text: l.text.replace(chords, (c) => ' '.repeat(c.length)) });

// The lines as ProPresenter shows them: chords removed, and lines of only chords and bar marks left out.
export function lyricsOf(lines: Line[]): Line[] {
  return lines
    .filter((l) => !l.text.includes('[') || /\p{L}/u.test(l.text.replace(chords, '')))
    .map((l) => ({ n: l.n, text: l.text.includes('[') ? l.text.replace(chords, '').replace(/ {2,}/g, ' ').trimStart() : l.text.replace(/ {2,}/g, ' ') }));
}

// For language detection: chords and headers are English in every song, so they would tip Dutch lyrics to English.
export const sungText = (chart: string, settings: Settings) =>
  sectionsOf(lyricsOf(linesOf(chart)), settings).flatMap((s) => s.lines.map((l) => l.text.trim()).filter(Boolean)).join('\n');

export function sectionsOf(lines: Line[], settings: Settings): Section[] {
  const known = new Set([...settings.headers, ...Object.keys(dutchHeaders)].map(normalize));
  const sections: Section[] = [{ header: null, at: -1, lines: [] }];
  for (const line of lines) {
    const m = line.text.trim().match(/^([A-Za-z-]+)(?: \d+)?$/);
    if (m && known.has(normalize(m[1]!))) sections.push({ header: line.text.trim(), at: line.n, lines: [] });
    else sections.at(-1)!.lines.push(line);
  }
  return sections.filter((s, i) => i > 0 || s.lines.some((l) => !blank(l.text)));
}

// A block is the lines between two blank lines; in ProPresenter each block is one slide.
export function blocksOf(lines: Line[]): Line[][] {
  const blocks: Line[][] = [[]];
  for (const line of lines) {
    if (blank(line.text)) blocks.push([]);
    else blocks.at(-1)!.push(line);
  }
  return blocks.filter((b) => b.length > 0);
}

export const found = (rule: string, status: 'warning' | 'error' | 'info', details: string[], marks: Mark[]): Finding =>
  details.length ? { rule, status, details, marks } : { rule, status: 'pass' };
export const flag = (rule: string, marks: Mark[]): Finding => (marks.length ? { rule, status: 'warning', marks } : { rule, status: 'pass' });

export function lyricsRules(a: Arrangement, song: Song, settings: Settings): Finding[] {
  if (blank(a.chordChart)) return [{ rule: 'ruleLyricsNotEmpty', status: 'error' }];
  const lines = linesOf(a.chordChart);
  const sections = sectionsOf(lines, settings);
  const headed = sections.filter((s) => s.header !== null) as (Section & { header: string })[];
  const headerMarks = (picked: Section[]) => picked.map((s) => lineMark(s.at, lines[s.at]!.text));

  const byLabel = new Map<string, (Section & { header: string })[]>();
  for (const s of headed) byLabel.set(normalize(labelOf(s.header)), [...(byLabel.get(normalize(labelOf(s.header))) ?? []), s]);
  const groups = [...byLabel.values()];

  const seen = new Map<string, Section & { header: string }>();
  const duplicates: [Section & { header: string }, Section & { header: string }][] = [];
  for (const s of headed) {
    const text = s.lines.filter((l) => !blank(l.text)).map((l) => l.text.trim()).join('\n');
    if (!text) continue;
    const first = seen.get(text);
    if (first === undefined) seen.set(text, s);
    else if (first.header !== s.header) duplicates.push([first, s]);
  }

  const other = settings.otherLanguages.some((t) => t.toLowerCase() === song.taal?.toLowerCase());
  const max = other ? settings.maxLinesOther : settings.maxLinesDutch;
  const blocks = sections.flatMap((s) => blocksOf(lyricsOf(s.lines)).map((block) => ({ header: s.header, block })));
  const tooMany = blocks.filter((b) => b.block.length > max);
  const longLines = blocks.flatMap((b) => b.block.filter((l) => length(l.text) > settings.maxLineLength).map((line) => ({ line, full: b.block.length >= max })));

  const badLabels = headed.filter((s) => !settings.headers.includes(labelOf(s.header)));
  const repeated = groups.filter((g) => g.length > 1 && (g.some((s) => labelOf(s.header) === s.header) || new Set(g.map((s) => s.header)).size < g.length));
  const singleNumber = groups.filter((g) => g.length === 1 && labelOf(g[0]!.header) !== g[0]!.header).map((g) => g[0]!);
  const raw = (l: Line) => lineMark(l.n, lines[l.n]!.text);

  return [
    { rule: 'ruleLyricsNotEmpty', status: 'pass' },
    { rule: 'ruleHeadersPresent', status: headed.length ? 'pass' : 'error' },
    found('ruleHeaderLabels', 'error', badLabels.map((s) => s.header), headerMarks(badLabels)),
    found('ruleHeaderRepeated', 'error', repeated.map((g) => labelOf(g[0]!.header)), headerMarks(repeated.flat())),
    found('ruleHeaderSingleNumber', 'warning', singleNumber.map((s) => s.header), headerMarks(singleNumber)),
    found('ruleDuplicateSections', 'warning', duplicates.map(([x, y]) => `${x.header} = ${y.header}`), headerMarks(duplicates.flat())),
    found('ruleBlockLines', 'error', tooMany.map((b) => (b.header ? `${b.header}: ` : '') + b.block[0]!.text.trim()), tooMany.flatMap((b) => b.block.map(raw))),
    // A long line in a full block wraps in ProPresenter and pushes the last line off the slide.
    found('ruleLineLength', longLines.some((l) => l.full) ? 'error' : 'warning', longLines.map((l) => l.line.text.trimEnd()), longLines.map((l) => raw(l.line))),
    flag('ruleTrailingSpaces', marksOf(lines, /[ \t\xa0]+$/g)),
    flag('ruleEmptyLines', lines.filter((l, i) => i > 0 && blank(l.text) && blank(lines[i - 1]!.text)).map((l) => ({ line: l.n, start: 0, end: l.text.length }))),
    flag('ruleSpecialCharacters', marksOf(lines, /[‘’“”\t\xa0]|\p{Extended_Pictographic}/gu)),
  ];
}
