import { test } from 'node:test';
import assert from 'node:assert/strict';
import { headersOf, sequenceRules } from './sequence.ts';
import { defaults } from './settings.ts';
import { amazingGrace } from './fixtures/amazing-grace.ts';

const base = amazingGrace.arrangements[0]!;

test('headers are lines with an allowed label and an optional number', () => {
  assert.deepEqual(headersOf(base.chordChart, defaults.headers), ['INTRO', 'VERSE 1', 'VERSE 2', 'INSTRUMENTAL', 'VERSE 3', 'VERSE 4']);
  assert.deepEqual(headersOf('Chorus\nPre-Chorus 2\nVERSE ONE\nVerse 1 and more', defaults.headers), ['Chorus', 'Pre-Chorus 2']);
});

test('sequence and headers match, ignoring case and hyphens', () => {
  assert.equal(sequenceRules(base, defaults).find((f) => f.rule === 'ruleSequenceHeaders')?.status, 'pass');
  const chart = 'PRECHORUS\nLa\n\nCHORUS\nLa';
  assert.equal(sequenceRules({ ...base, chordChart: chart, sequence: ['Pre-Chorus', 'Chorus'] }, defaults).find((f) => f.rule === 'ruleSequenceHeaders')?.status, 'pass');
});

test('missing and unused headers are named', () => {
  const finding = sequenceRules({ ...base, sequence: ['Intro', 'Verse 1', 'Chorus'] }, defaults).find((f) => f.rule === 'ruleSequenceHeaders');
  const { marks, ...rest } = finding!;
  assert.deepEqual(rest, { rule: 'ruleSequenceHeaders', status: 'error', details: ['Chorus', 'VERSE 2', 'INSTRUMENTAL', 'VERSE 3', 'VERSE 4'] });
  const lines = base.chordChart.split(/\r?\n/);
  assert.deepEqual(marks!.map((m) => lines[m.line]!.slice(m.start, m.end)), ['VERSE 2', 'INSTRUMENTAL', 'VERSE 3', 'VERSE 4'], 'only headers can be marked');
});

test('hint to check the sheet music for an intro, instrumental or outro the lyrics lack', () => {
  const hint = (chordChart: string) => sequenceRules({ ...base, chordChart }, defaults).find((f) => f.rule === 'ruleSheetMusicSections');
  assert.deepEqual(hint(base.chordChart), { rule: 'ruleSheetMusicSections', status: 'info', details: ['OUTRO'] });
  assert.equal(hint('INTRO\n\nVERSE\nLa\n\nINSTRUMENTAL 1\n\nOutro\n'), undefined);
});
