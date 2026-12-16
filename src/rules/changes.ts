import { headerOf, keyOf, linesOf, type Header } from "./chart.ts";
import { checkSong } from "./check.ts";
import { fixes } from "./fixes.ts";
import { defaults, type Settings } from "./settings.ts";
import type { Song } from "./types.ts";

// What one fix writes through the PCO API. The background turns it into the request, so only these fields can change.
export type Change =
  | { kind: "song"; attributes: { copyright: string } }
  | {
      kind: "arrangement";
      arrangementId: string;
      attributes: { name?: string; chord_chart?: string; sequence?: string[] };
    }
  | { kind: "controle"; arrangementId: string; to: "To Do" };

// The rules whose fix is "Fix headers", which can also rename the sequence.
export const headerRules: ReadonlySet<string> = new Set([
  "ruleHeaderLabels",
  "ruleHeaderRepeated",
  "ruleHeaderSingleNumber",
]);

// The rules with an API fix; the panel shows a button only for these.
export const changeRules: ReadonlySet<string> = new Set([
  ...Object.keys(fixes),
  "ruleCopyrightClean",
  "ruleArrangementBundelName",
  "ruleControleDone",
]);

// CCLI writes "… Songs and Resterende deel is niet aangesloten", so the "and" before the note goes too.
const unaffiliated =
  /(?:[\s,.]+and\b)?[\s,.]*(?:resterende deel is niet aangesloten|remaining portion is unaffiliated)/gi;

// PCS puts its own "©" in front of the copyright, so every "©" or "Copyright" in the text is one too many.
export function cleanCopyright(text: string): string {
  const withoutUnaffiliated = text.replace(unaffiliated, "");
  const withoutMarks = withoutUnaffiliated.replace(/©|\bcopyright\b/gi, "");
  return withoutMarks.replace(/\s+/g, " ").trim();
}

const headersIn = (chart: string, settings: Settings) =>
  linesOf(chart)
    .map((l) => headerOf(l.text, settings))
    .filter((h) => h !== null);

// A header that only got another number takes its sequence items along. A header that became several
// (VERSE → VERSE 1, VERSE 2) is ambiguous, and a translated label isn't in the sequence, so those stay.
export function renameSequence(
  sequence: string[],
  oldChart: string,
  newChart: string,
  settings: Settings,
): string[] {
  const before = headersIn(oldChart, settings);
  const after = headersIn(newChart, settings);
  if (before.length !== after.length) {
    return sequence;
  }
  const renames = new Map<string, Map<string, Header>>();
  before.forEach((old, i) => {
    const next = after[i]!;
    if (old.key !== next.key) {
      return;
    }
    const oldKey = keyOf(old.text);
    const targets = renames.get(oldKey) ?? new Map<string, Header>();
    targets.set(keyOf(next.text), next);
    renames.set(oldKey, targets);
  });
  return sequence.map((item) => {
    const targets = renames.get(keyOf(item));
    if (targets?.size !== 1) {
      return item;
    }
    const [newKey, header] = [...targets][0]!;
    if (newKey === keyOf(item)) {
      return item;
    }
    const label = item.replace(/\s*\d+$/, "");
    return header.number ? `${label} ${header.number}` : label;
  });
}

// The sequence after "Fix headers" on this chart, for a fix typed in the editor while the sequence lives in PCO.
export function sequenceAfterHeaderFix(
  sequence: string[],
  chart: string,
  settings: Settings,
): string[] {
  const fixed = fixes.ruleHeaderLabels!(
    chart,
    { rule: "ruleHeaderLabels", status: "error" },
    settings,
  );
  return renameSequence(sequence, chart, fixed, settings);
}

// Checks this song, which the caller has just loaded, again; null when the finding passes or no safe change exists.
// arrangementId is the arrangement the finding belongs to, or null for a finding on the song.
export function changeFor(
  song: Song,
  rule: string,
  arrangementId: string | null,
  settings: Settings = defaults,
): Change | null {
  const report = checkSong(song, settings);
  const arrangement =
    arrangementId === null
      ? null
      : song.arrangements.find((a) => a.id === arrangementId);
  if (arrangement === undefined) {
    return null;
  }
  const findings = arrangement
    ? report.arrangements.find((a) => a.id === arrangement.id)!.findings
    : report.song;
  const finding = findings.find((f) => f.rule === rule);
  if (!finding || finding.status === "pass") {
    return null;
  }
  if (rule === "ruleCopyrightClean") {
    const copyright = cleanCopyright(song.copyright ?? "");
    // An empty copyright would only trade this warning for a must-fix.
    return copyright ? { kind: "song", attributes: { copyright } } : null;
  }
  if (rule === "ruleArrangementBundelName") {
    // With several arrangements only a person knows which one is the Bundel's own.
    const only =
      song.arrangementNames.length === 1 && song.arrangements.length === 1
        ? song.arrangements[0]!
        : null;
    return only && song.bundel
      ? {
          kind: "arrangement",
          arrangementId: only.id,
          attributes: { name: song.bundel },
        }
      : null;
  }
  if (rule === "ruleControleDone") {
    return arrangement
      ? { kind: "controle", arrangementId: arrangement.id, to: "To Do" }
      : null;
  }
  const fix = fixes[rule];
  if (!fix || !arrangement) {
    return null;
  }
  const chart = fix(arrangement.chordChart, finding, settings);
  const sequence = headerRules.has(rule)
    ? renameSequence(
        arrangement.sequence,
        arrangement.chordChart,
        chart,
        settings,
      )
    : arrangement.sequence;
  const sequenceChanged =
    JSON.stringify(sequence) !== JSON.stringify(arrangement.sequence);
  return {
    kind: "arrangement",
    arrangementId: arrangement.id,
    attributes: sequenceChanged
      ? { chord_chart: chart, sequence }
      : { chord_chart: chart },
  };
}
