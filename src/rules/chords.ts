import { blank, found, lineMark, linesOf, marksOf, sectionsOf } from './lyrics.ts';
import type { Settings } from './settings.ts';
import type { Arrangement, Finding, Mark } from './types.ts';

const chord = /^[A-G][#b]?(?:maj|min|m|dim|aug|sus|add)?\d*(?:\/[A-G][#b]?)?$/;
// Bar marks "[|]" and time signatures "(4/4)" sit between the chords, as SongSelect writes them.
const tokens = (line: string) => line.replace(/\[\|\]|\(\d+\/\d+\)/g, ' ').trim().split(/\s+/);
const isChordLine = (line: string) => tokens(line)[0] !== '' && tokens(line).every((t) => chord.test(t.replace(/^\[(.*)\]$/, '$1')));
const isBracketed = (line: string) => tokens(line).every((t) => /^\[.*\]$/.test(t));

const repeatMarker = /\(\s*[x×]\s*\d+\s*\)|\(\s*\d+\s*[x×]\s*\)|(?<!\p{L})\d+\s*[x×](?!\p{L})|(?<!\p{L})[x×]\s*\d+(?!\p{L})/giu;
const chordSections = ['INTRO', 'INSTRUMENTAL', 'OUTRO'];

const warning = (rule: string, details: string[], marks: Mark[]) => found(rule, 'warning', details, marks);

export function chordRules(a: Arrangement, settings: Settings): Finding[] {
  const all = linesOf(a.chordChart);
  const lines = all.map((l) => l.text);
  const directions = new RegExp(`\\((?:${settings.directions.join('|')})(?: \\d+)?\\)`, 'gi');
  // ProPresenter would show these on the slide, so every song is checked for them.
  const everySong = [
    warning('ruleRepeatMarkers', [...new Set(lines.flatMap((l) => l.match(repeatMarker) ?? []))], marksOf(all, repeatMarker)),
    warning('ruleDirections', [...new Set(lines.flatMap((l) => l.match(directions) ?? []))], marksOf(all, directions)),
  ];
  if (!lines.some(isChordLine) && !/\[[A-G][^\]]*\]/.test(a.chordChart)) return everySong;

  const sections = sectionsOf(all, settings);
  const badSections = sections.filter((s) => {
    if (!s.header || !chordSections.includes(s.header.replace(/ \d+$/, '').toUpperCase())) return false;
    const filled = s.lines.map((l) => l.text).filter((l) => !blank(l));
    return !filled.some(isChordLine) || !filled.every(isChordLine);
  });

  const unbracketed = all.filter((l) => isChordLine(l.text) && !isBracketed(l.text));
  const canon = marksOf(all, /\(\d+\)\s*-/g);
  return [
    warning('ruleChordBrackets', unbracketed.map((l) => l.text.trim()), unbracketed.map((l) => lineMark(l.n, l.text))),
    warning('ruleChordSections', badSections.map((s) => s.header!), badSections.map((s) => lineMark(s.at, lines[s.at]!))),
    ...everySong,
    canon.length ? { rule: 'ruleCanonDash', status: 'warning', marks: canon } : { rule: 'ruleCanonDash', status: 'pass' },
  ];
}
