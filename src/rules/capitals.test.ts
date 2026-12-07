import { test } from 'node:test';
import assert from 'node:assert/strict';
import { capitalRules } from './capitals.ts';
import { defaults } from './settings.ts';
import { amazingGrace } from './fixtures/amazing-grace.ts';
import type { Finding, Song } from './types.ts';

const base = amazingGrace.arrangements[0]!;
const check = (chordChart: string, taal: string | null = 'Nederlands') => capitalRules({ ...base, chordChart }, { ...amazingGrace, taal } as Song, defaults);
const find = (findings: Finding[], rule: string) => findings.find((f) => f.rule === rule);

test('Amazing Grace', () => {
  const findings = capitalRules(base, amazingGrace, defaults);
  assert.deepEqual(find(findings, 'ruleGodCapitals'), { rule: 'ruleGodCapitals', status: 'pass' });
  assert.deepEqual(find(findings, 'ruleGodPronouns'), { rule: 'ruleGodPronouns', status: 'info', details: ['Lord', 'His', 'He'] });
  assert.deepEqual(find(findings, 'ruleGodNames'), { rule: 'ruleGodNames', status: 'pass' });
  const lineCapital = find(findings, 'ruleLineCapital')!;
  assert.equal(lineCapital.status, 'info');
  assert.equal(lineCapital.details!.length, 11);
  assert.ok(!lineCapital.details!.includes('I once was lost but now am found'), '"I" is always a capital');
});

test('God, Heer, Jezus, Christus and Heilige Geest are written exactly like that', () => {
  assert.deepEqual(find(check('VERSE\nde heer is goed\nJezus, god van mij\nkom heilige Geest\nHEER, U bent trouw'), 'ruleGodCapitals'),
    { rule: 'ruleGodCapitals', status: 'warning', details: ['heer', 'god', 'heilige Geest', 'HEER'] });
  assert.equal(find(check('VERSE\nDe Heer is heerlijk\nGodheid en goddelijk'), 'ruleGodCapitals')!.status, 'pass');
});

test('pronouns that may refer to God depend on the language', () => {
  assert.deepEqual(find(check('VERSE\nU bent goed\nik zing voor u\nZijn liefde'), 'ruleGodPronouns'), { rule: 'ruleGodPronouns', status: 'info', details: ['U', 'u', 'Zijn'] });
  assert.equal(find(check('VERSE\nYou are good', 'Nederlands'), 'ruleGodPronouns')!.status, 'pass');
  assert.deepEqual(find(check('VERSE\nYou are good\nU bent goed', 'Overig'), 'ruleGodPronouns')!.details, ['You', 'U']);
});

test('other names for God', () => {
  assert.deepEqual(find(check('VERSE\nMijn rots en mijn Vader\nhet Lam van God'), 'ruleGodNames'), { rule: 'ruleGodNames', status: 'info', details: ['rots', 'Vader', 'Lam'] });
  assert.equal(find(check('VERSE\nRotsvast en vaderland'), 'ruleGodNames')!.status, 'pass');
});

test('a capital at the start of a line in the middle of a sentence', () => {
  assert.deepEqual(find(check('VERSE\nik zing\nVan uw trouw.\nDan zing ik\n\nVERSE 2\nNieuw blok'), 'ruleLineCapital'),
    { rule: 'ruleLineCapital', status: 'info', details: ['Van uw trouw.'] });
  assert.equal(find(check('VERSE\nik zing\nHeer, U bent goed'), 'ruleLineCapital')!.status, 'pass');
});
