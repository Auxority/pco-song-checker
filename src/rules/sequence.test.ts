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
  assert.deepEqual(sequenceRules(base, defaults), [{ rule: 'ruleSequenceHeaders', status: 'pass' }]);
  const chart = 'PRECHORUS\nLa\n\nCHORUS\nLa';
  assert.equal(sequenceRules({ ...base, chordChart: chart, sequence: ['Pre-Chorus', 'Chorus'] }, defaults)[0]!.status, 'pass');
});

test('missing and unused headers are named', () => {
  const [finding] = sequenceRules({ ...base, sequence: ['Intro', 'Verse 1', 'Chorus'] }, defaults);
  assert.deepEqual(finding, { rule: 'ruleSequenceHeaders', status: 'error', details: ['Chorus', 'VERSE 2', 'INSTRUMENTAL', 'VERSE 3', 'VERSE 4'] });
});
