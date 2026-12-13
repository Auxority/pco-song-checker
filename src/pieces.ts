import type { Finding, Mark } from "./rules/types.ts";
import { rank } from "./status.ts";

export type Piece = { start: number; end: number; findings: Finding[] };

export function lineStarts(text: string): number[] {
  const starts = [0];
  for (let i = text.indexOf("\n"); i !== -1; i = text.indexOf("\n", i + 1)) {
    starts.push(i + 1);
  }
  return starts;
}

// Where a mark sits in the text; null when the text has changed under it.
export function offsets(
  text: string,
  starts: number[],
  m: Mark,
): [number, number] | null {
  const from = starts[m.line];
  const lineEnd =
    starts[m.line + 1] !== undefined ? starts[m.line + 1]! - 1 : text.length;
  return from === undefined || from + m.end > lineEnd
    ? null
    : [from + m.start, from + m.end];
}

// The text cut wherever a mark starts or ends; each piece lists the findings covering it, worst first.
// An empty line has nothing to cover, so its mark becomes an empty piece.
export function pieces(text: string, findings: Finding[]): Piece[] {
  const starts = lineStarts(text);
  const items = findings.flatMap((f) =>
    (f.marks ?? []).flatMap((m) => {
      const at = offsets(text, starts, m);
      return at ? [{ f, start: at[0], end: at[1] }] : [];
    }),
  );
  const cuts = [
    ...new Set([0, text.length, ...items.flatMap((i) => [i.start, i.end])]),
  ].sort((a, b) => a - b);
  const out: Piece[] = [];
  const add = (start: number, end: number, over: typeof items) =>
    out.push({
      start,
      end,
      findings: [...new Set(over.map((i) => i.f))].sort(
        (a, b) => rank[b.status] - rank[a.status],
      ),
    });
  cuts.forEach((at, k) => {
    const empty = items.filter((i) => i.start === at && i.end === at);
    if (empty.length) {
      add(at, at, empty);
    }
    const next = cuts[k + 1];
    if (next !== undefined) {
      add(
        at,
        next,
        items.filter((i) => i.start <= at && i.end >= next && i.start < i.end),
      );
    }
  });
  return out;
}

// The part of old that next replaces: what lies between their common start and their common end.
export function changedRange(
  old: string,
  next: string,
): { start: number; end: number; inserted: string } {
  let start = 0;
  while (
    start < old.length &&
    start < next.length &&
    old[start] === next[start]
  ) {
    start++;
  }
  let tail = 0;
  while (
    tail < old.length - start &&
    tail < next.length - start &&
    old[old.length - 1 - tail] === next[next.length - 1 - tail]
  ) {
    tail++;
  }
  return {
    start,
    end: old.length - tail,
    inserted: next.slice(start, next.length - tail),
  };
}
