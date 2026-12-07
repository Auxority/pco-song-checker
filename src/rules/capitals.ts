import { blocksOf, lyricsOf, sectionsOf } from './lyrics.ts';
import type { Settings } from './settings.ts';
import type { Arrangement, Finding, Song } from './types.ts';

// Whole words only, so "Heer" doesn't match "heerlijk"; \p{L} also counts letters like é.
const wordsRegex = (words: string[]) => new RegExp(`(?<!\\p{L})(?:${words.join('|')})(?!\\p{L})`, 'giu');

const distinctMatches = (lines: string[], words: string[]) => [...new Set(lines.flatMap((l) => l.match(wordsRegex(words)) ?? []))];

const info = (rule: string, details: string[]): Finding => (details.length ? { rule, status: 'info', details } : { rule, status: 'pass' });

export function capitalRules(a: Arrangement, song: Song, settings: Settings): Finding[] {
  const sections = sectionsOf(a.chordChart.split(/\r?\n/), settings).map((s) => ({ ...s, lines: lyricsOf(s.lines) }));
  const lines = sections.flatMap((s) => s.lines);

  const misspelled = distinctMatches(lines, settings.divineNames).filter((m) => !settings.divineNames.includes(m));

  const taal = song.taal?.toLowerCase();
  const pronouns = taal === 'engels' ? settings.deityPronounsEnglish : taal === 'overig' ? [...settings.deityPronounsDutch, ...settings.deityPronounsEnglish] : settings.deityPronounsDutch;

  // A capital is fine at the start of a sentence, for "I", and for names that always have one.
  const alwaysCapital = new Set(['i', ...settings.divineNames.map((w) => w.split(' ')[0]!.toLowerCase())]);
  const midSentence = sections.flatMap((s) =>
    blocksOf(s.lines).flatMap((block) =>
      block.slice(1).filter((line, i) => {
        const first = line.trim().match(/^\P{L}*(\p{L}+)/u)?.[1];
        return !/[.!?]["'”’)]*$/.test(block[i]!.trim()) && !!first && first[0] !== first[0]!.toLowerCase() && !alwaysCapital.has(first.toLowerCase());
      }),
    ),
  );

  return [
    misspelled.length ? { rule: 'ruleDivineNames', status: 'warning', details: misspelled } : { rule: 'ruleDivineNames', status: 'pass' },
    info('ruleDeityPronouns', distinctMatches(lines, pronouns)),
    info('ruleDivineTitles', distinctMatches(lines, settings.divineTitles)),
    info('ruleMidSentenceCapital', midSentence.map((l) => l.trim())),
  ];
}
