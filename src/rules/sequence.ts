import type { Settings } from './settings.ts';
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

export function sequenceRules(a: Arrangement, settings: Settings): Finding[] {
  if (a.sequence.length === 0) return [];
  const headers = headersOf(a.chordChart, settings.headers);
  const inLyrics = new Set(headers.map(normalize));
  const inSequence = new Set(a.sequence.map(normalize));
  const details = [
    ...new Set(a.sequence.filter((item) => !inLyrics.has(normalize(item)))),
    ...headers.filter((header) => !inSequence.has(normalize(header))),
  ];
  return [details.length ? { rule: 'ruleSequenceHeaders', status: 'error', details } : { rule: 'ruleSequenceHeaders', status: 'pass' }];
}
