import { blank, sectionsOf } from './lyrics.ts';
import type { Settings } from './settings.ts';
import type { Arrangement, Finding } from './types.ts';

const chord = /^[A-G][#b]?(?:maj|min|m|dim|aug|sus|add)?\d*(?:\/[A-G][#b]?)?$/;
// Bar marks "[|]" and time signatures "(4/4)" sit between the chords, as SongSelect writes them.
const tokens = (line: string) => line.replace(/\[\|\]|\(\d+\/\d+\)/g, ' ').trim().split(/\s+/);
const isChordLine = (line: string) => tokens(line)[0] !== '' && tokens(line).every((t) => chord.test(t.replace(/^\[(.*)\]$/, '$1')));
const isBracketed = (line: string) => tokens(line).every((t) => /^\[.*\]$/.test(t));

const repeatMarker = /\(\s*[x×]\s*\d+\s*\)|\(\s*\d+\s*[x×]\s*\)|(?<!\p{L})\d+\s*[x×](?!\p{L})|(?<!\p{L})[x×]\s*\d+(?!\p{L})/giu;
const chordSections = ['INTRO', 'INSTRUMENTAL', 'OUTRO'];

const warning = (rule: string, details: string[]): Finding => (details.length ? { rule, status: 'warning', details } : { rule, status: 'pass' });

export function chordRules(a: Arrangement, settings: Settings): Finding[] {
  const lines = a.chordChart.split(/\r?\n/);
  const directions = new RegExp(`\\((?:${settings.directions.join('|')})(?: \\d+)?\\)`, 'gi');
  // ProPresenter would show these on the slide, so every song is checked for them.
  const everySong = [
    warning('ruleRepeatMarkers', [...new Set(lines.flatMap((l) => l.match(repeatMarker) ?? []))]),
    warning('ruleDirections', [...new Set(lines.flatMap((l) => l.match(directions) ?? []))]),
  ];
  if (!lines.some(isChordLine) && !/\[[A-G][^\]]*\]/.test(a.chordChart)) return everySong;

  const sections = sectionsOf(lines, settings);
  const badSections = sections.filter((s) => {
    if (!s.header || !chordSections.includes(s.header.replace(/ \d+$/, '').toUpperCase())) return false;
    const filled = s.lines.filter((l) => !blank(l));
    return !filled.some(isChordLine) || !filled.every(isChordLine);
  });

  return [
    warning('ruleChordBrackets', lines.filter((l) => isChordLine(l) && !isBracketed(l)).map((l) => l.trim())),
    warning('ruleChordSections', badSections.map((s) => s.header!)),
    ...everySong,
    { rule: 'ruleCanonDash', status: lines.some((l) => /\(\d+\)\s*-/.test(l)) ? 'warning' : 'pass' },
  ];
}
