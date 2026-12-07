import type { Settings } from './settings.ts';
import { lineMark, linesOf } from './lyrics.ts';
import type { Arrangement, Finding } from './types.ts';

// The PCS sequence editor writes "Pre-Chorus" and "Verse 1"; the lyrics may say "PRECHORUS" and "VERSE 1".
const normalize = (s: string) => s.toUpperCase().replace(/-/g, '').replace(/\s+/g, ' ').trim();

export function headersOf(chordChart: string, allowed: string[]): string[] {
  const labels = new Set(allowed.map(normalize));
  return chordChart
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => {
      const m = line.match(/^([A-Za-z-]+)(?: \d+)?$/);
      return m !== null && labels.has(normalize(m[1]!));
    });
}

// Only a person can read the sheet music, so a missing one of these is a hint, not an error.
const sheetMusicSections = ['INTRO', 'INSTRUMENTAL', 'OUTRO'];

export function sequenceRules(a: Arrangement, settings: Settings): Finding[] {
  const headers = headersOf(a.chordChart, settings.headers);
  const labels = new Set(headers.map((h) => normalize(h.replace(/ \d+$/, ''))));
  const missing = sheetMusicSections.filter((s) => !labels.has(s));
  const hint: Finding[] = missing.length ? [{ rule: 'ruleSheetMusicSections', status: 'info', details: missing }] : [];
  if (a.sequence.length === 0) return hint;
  const inLyrics = new Set(headers.map(normalize));
  const inSequence = new Set(a.sequence.map(normalize));
  const unused = headers.filter((header) => !inSequence.has(normalize(header)));
  const details = [...new Set(a.sequence.filter((item) => !inLyrics.has(normalize(item)))), ...unused];
  // Only headers have a place in the lyrics; a sequence item without a header has nothing to mark.
  const marks = linesOf(a.chordChart).filter((l) => unused.includes(l.text.trim())).map((l) => lineMark(l.n, l.text));
  return [...hint, details.length ? { rule: 'ruleSequenceHeaders', status: 'error', details, marks } : { rule: 'ruleSequenceHeaders', status: 'pass' }];
}
