import type { Settings } from "./settings.ts";
import type { Mark } from "./types.ts";

// The chord chart as every rule reads it: lines, headers, sections and blocks.

// Dutch headers are recognised as headers, so they can be flagged, and "Fix headers" translates them.
export const dutchHeaders: Record<string, string> = {
  COUPLET: "VERSE",
  VOORREFREIN: "PRECHORUS",
  REFREIN: "CHORUS",
  BRUG: "BRIDGE",
  TUSSENSPEL: "INSTRUMENTAL",
  SLOT: "OUTRO",
};
// Sections only a person can read from the sheet music, so they hold chords and no lyrics.
export const sheetMusicSections = ["INTRO", "INSTRUMENTAL", "OUTRO"];

// n is the line's index in the chord chart, so a finding can point at it in the editor.
export type Line = { text: string; n: number };
// "Pre-Chorus 2" has label "Pre-Chorus", number "2" and key "PRECHORUS".
export type Header = {
  text: string;
  label: string;
  number: string | null;
  key: string;
};
export type Section = { header: Header | null; at: number; lines: Line[] };
export type HeadedSection = Section & { header: Header };

export const chords = /\[[^\]]*\]/g;

export const linesOf = (chart: string): Line[] =>
  chart.split(/\r?\n/).map((text, n) => ({ text, n }));
export const blank = (line: string) => line.trim() === "";
// The PCS sequence editor writes "Pre-Chorus" and "Verse 1"; the lyrics may say "PRECHORUS" and "VERSE  1".
export const keyOf = (label: string) =>
  label.toUpperCase().replace(/-/g, "").replace(/\s+/g, " ").trim();
export const isHeaded = (s: Section): s is HeadedSection => s.header !== null;
// The allowed header with this key, as settings.headers spells it; undefined for Dutch headers.
export const englishOf = (key: string, settings: Settings) =>
  settings.headers.find((label) => keyOf(label) === key);

export function headerOf(line: string, settings: Settings): Header | null {
  const m = line.trim().match(/^([A-Za-z-]+)(?: (\d+))?$/);
  const key = m && keyOf(m[1]!);
  if (!key || !(englishOf(key, settings) || dutchHeaders[key])) {
    return null;
  }
  return { text: line.trim(), label: m[1]!, number: m[2] ?? null, key };
}

export function sectionsOf(lines: Line[], settings: Settings): Section[] {
  const sections: Section[] = [{ header: null, at: -1, lines: [] }];
  for (const line of lines) {
    const header = headerOf(line.text, settings);
    if (header) {
      sections.push({ header, at: line.n, lines: [] });
    } else {
      sections.at(-1)!.lines.push(line);
    }
  }
  return sections.filter(
    (s, i) => i > 0 || s.lines.some((l) => !blank(l.text)),
  );
}

// A block is the lines between two blank lines; in ProPresenter each block is one slide.
export function blocksOf(lines: Line[]): Line[][] {
  const blocks: Line[][] = [[]];
  for (const line of lines) {
    if (blank(line.text)) {
      blocks.push([]);
    } else {
      blocks.at(-1)!.push(line);
    }
  }
  return blocks.filter((b) => b.length > 0);
}

export const lineMark = (n: number, text: string): Mark => ({
  line: n,
  start: 0,
  end: text.trimEnd().length,
});
export const marksOf = (lines: Line[], re: RegExp): Mark[] =>
  lines.flatMap((l) =>
    [...l.text.matchAll(re)].map((m) => ({
      line: l.n,
      start: m.index,
      end: m.index + m[0].length,
    })),
  );
// Chords blanked out with spaces, so a word found here sits at the same place in the chord chart.
export const withoutChords = (l: Line): Line => ({
  n: l.n,
  text: l.text.replace(chords, (c) => " ".repeat(c.length)),
});

// The lines as ProPresenter shows them: chords removed, and lines of only chords and bar marks left out.
export function lyricsOf(lines: Line[]): Line[] {
  return lines
    .filter(
      (l) => !l.text.includes("[") || /\p{L}/u.test(l.text.replace(chords, "")),
    )
    .map((l) => ({
      n: l.n,
      text: l.text.includes("[")
        ? l.text.replace(chords, "").replace(/ {2,}/g, " ").trimStart()
        : l.text.replace(/ {2,}/g, " "),
    }));
}

// For language detection: chords and headers are English in every song, so they would tip Dutch lyrics to English.
export const sungText = (chart: string, settings: Settings) =>
  sectionsOf(lyricsOf(linesOf(chart)), settings)
    .flatMap((s) => s.lines.map((l) => l.text.trim()).filter(Boolean))
    .join("\n");
