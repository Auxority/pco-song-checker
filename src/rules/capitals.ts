import { blocksOf, found, lyricsOf, linesOf, marksOf, sectionsOf, withoutChords, type Line } from './lyrics.ts';
import type { Settings } from './settings.ts';
import type { Arrangement, Finding, Song } from './types.ts';

// Whole words only, so "Heer" doesn't match "heerlijk"; \p{L} also counts letters like é.
// Any run of spaces between the words of a name, since a chord between them is blanked out with spaces.
const wordsRegex = (words: string[]) => new RegExp(`(?<!\\p{L})(?:${words.map((w) => w.replace(/ /g, '\\s+')).join('|')})(?!\\p{L})`, 'giu');

const distinctMatches = (lines: Line[], words: string[]) => [...new Set(lines.flatMap((l) => l.text.match(wordsRegex(words)) ?? []))];

export function capitalRules(a: Arrangement, song: Song, settings: Settings): Finding[] {
  const all = linesOf(a.chordChart);
  const sections = sectionsOf(all, settings).map((s) => ({ ...s, lines: lyricsOf(s.lines) }));
  const lines = sections.flatMap((s) => s.lines);
  // The same lyric lines with chords blanked out, to find where each word sits in the chord chart.
  const inChart = lines.map((l) => withoutChords(all[l.n]!));

  const misspelled = distinctMatches(lines, settings.divineNames).filter((m) => !settings.divineNames.includes(m));
  const blanked = new Map(inChart.map((l) => [l.n, l.text]));
  const misspelledMarks = marksOf(inChart, wordsRegex(settings.divineNames))
    .filter((m) => !settings.divineNames.includes(blanked.get(m.line)!.slice(m.start, m.end).replace(/\s+/g, ' ')));

  const taal = song.taal?.toLowerCase();
  const pronouns = taal === 'engels' ? settings.deityPronounsEnglish : taal === 'overig' ? [...settings.deityPronounsDutch, ...settings.deityPronounsEnglish] : settings.deityPronounsDutch;

  // A capital is fine at the start of a sentence, for "I", and for names that always have one.
  const alwaysCapital = new Set(['i', ...settings.divineNames.map((w) => w.split(' ')[0]!.toLowerCase())]);
  const midSentence = sections.flatMap((s) =>
    blocksOf(s.lines).flatMap((block) =>
      block.slice(1).filter((line, i) => {
        const first = line.text.trim().match(/^\P{L}*(\p{L}+)/u)?.[1];
        return !/[.!?]["'”’)]*$/.test(block[i]!.text.trim()) && !!first && first[0] !== first[0]!.toLowerCase() && !alwaysCapital.has(first.toLowerCase());
      }),
    ),
  );
  // The mark covers the first word of the line, found in the chord chart line.
  const firstWords = midSentence.flatMap((l) => marksOf([withoutChords(all[l.n]!)], /\p{L}+/gu).slice(0, 1));

  return [
    found('ruleDivineNames', 'warning', misspelled, misspelledMarks),
    found('ruleDeityPronouns', 'info', distinctMatches(lines, pronouns), marksOf(inChart, wordsRegex(pronouns))),
    found('ruleDivineTitles', 'info', distinctMatches(lines, settings.divineTitles), marksOf(inChart, wordsRegex(settings.divineTitles))),
    found('ruleMidSentenceCapital', 'info', midSentence.map((l) => l.text.trim()), firstWords),
  ];
}
