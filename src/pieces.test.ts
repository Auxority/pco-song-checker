import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pieces } from './pieces.ts';
import type { Finding } from './rules/types.ts';

const text = 'VERSE\nHeer, U bent goed en trouw\n\n\nAmen';
const long: Finding = { rule: 'long', status: 'error', marks: [{ line: 1, start: 0, end: 26 }] };
const pronoun: Finding = { rule: 'pronoun', status: 'info', marks: [{ line: 1, start: 6, end: 7 }] };
const empty: Finding = { rule: 'empty', status: 'warning', marks: [{ line: 3, start: 0, end: 0 }] };
const stale: Finding = { rule: 'stale', status: 'warning', marks: [{ line: 4, start: 0, end: 9 }, { line: 9, start: 0, end: 1 }] };
const show = (t: string, fs: Finding[]) => pieces(t, fs).map((p) => [t.slice(p.start, p.end), p.findings.map((f) => f.rule).join('+')]);

test('overlapping marks split the text, worst finding first', () => {
  assert.deepEqual(show(text, [pronoun, long]), [
    ['VERSE\n', ''],
    ['Heer, ', 'long'],
    ['U', 'long+pronoun'],
    [' bent goed en trouw', 'long'],
    ['\n\n\nAmen', ''],
  ]);
});

test('an empty line gets an empty piece, marks past the text are dropped', () => {
  assert.deepEqual(show(text, [empty, stale]), [
    ['VERSE\nHeer, U bent goed en trouw\n\n', ''],
    ['', 'empty'],
    ['\nAmen', ''],
  ]);
});
