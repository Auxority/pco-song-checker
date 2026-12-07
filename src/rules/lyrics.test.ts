import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lyricsOf, lyricsRules } from './lyrics.ts';
import { defaults } from './settings.ts';
import { amazingGrace } from './fixtures/amazing-grace.ts';
import type { Finding, Song } from './types.ts';

const base = amazingGrace.arrangements[0]!;
const dutch: Partial<Song> = { taal: 'Nederlands' };
const check = (chordChart: string, song: Partial<Song> = dutch) => lyricsRules({ ...base, chordChart }, { ...amazingGrace, ...song }, defaults);
const find = (findings: Finding[], rule: string) => findings.find((f) => f.rule === rule);
const status = (chordChart: string, rule: string, song?: Partial<Song>) => find(check(chordChart, song), rule)?.status;

test('Amazing Grace: English blocks of 4 lines are too long, the rest passes', () => {
  const byRule = Object.fromEntries(lyricsRules(base, amazingGrace, defaults).map((f) => [f.rule, f.status]));
  assert.deepEqual(byRule, {
    ruleLyricsNotEmpty: 'pass',
    ruleHeadersPresent: 'pass',
    ruleHeaderLabels: 'pass',
    ruleHeaderRepeated: 'pass',
    ruleHeaderSingleNumber: 'pass',
    ruleDuplicateSections: 'pass',
    ruleBlockLines: 'error',
    ruleLineLength: 'pass',
    ruleTrailingSpaces: 'pass',
    ruleEmptyLines: 'pass',
    ruleSpecialCharacters: 'pass',
  });
});

test('empty lyrics only report that', () => {
  assert.deepEqual(check(' \r\n '), [{ rule: 'ruleLyricsNotEmpty', status: 'error' }]);
});

test('a song without headers is an error', () => {
  assert.equal(status('Heer, U bent goed\nU bent trouw', 'ruleHeadersPresent'), 'error');
});

test('headers are English PCS labels in capitals', () => {
  assert.equal(status('VERSE 1\nLa\n\nPOST-CHORUS\nLa', 'ruleHeaderLabels'), 'pass');
  const finding = find(check('Couplet 1\nLa\n\nRefrein\nLa\n\nVerse 2\nLa\n\nPRE-CHORUS\nLa'), 'ruleHeaderLabels');
  assert.deepEqual(finding, { rule: 'ruleHeaderLabels', status: 'error', details: ['Couplet 1', 'Refrein', 'Verse 2', 'PRE-CHORUS'] });
});

test('repeated headers need numbers, a single one has none', () => {
  assert.deepEqual(find(check('VERSE\nLa\n\nVERSE\nLi'), 'ruleHeaderRepeated'), { rule: 'ruleHeaderRepeated', status: 'error', details: ['VERSE'] });
  assert.equal(status('VERSE 1\nLa\n\nVERSE 2\nLi', 'ruleHeaderRepeated'), 'pass');
  assert.deepEqual(find(check('VERSE 1\nLa\n\nCHORUS\nLi'), 'ruleHeaderSingleNumber'), { rule: 'ruleHeaderSingleNumber', status: 'warning', details: ['VERSE 1'] });
});

test('identical lyrics under different headers are pointed out', () => {
  const chart = 'VERSE 1\nLa la\n\nCHORUS\nHeer, U bent goed\n\nVERSE 2\nLi li\n\nTAG\nHeer, U bent goed';
  assert.deepEqual(find(check(chart), 'ruleDuplicateSections'), { rule: 'ruleDuplicateSections', status: 'warning', details: ['CHORUS = TAG'] });
});

test('blocks have at most 4 lines in Dutch and 2 in other languages', () => {
  const four = 'VERSE\nEen\nTwee\nDrie\nVier';
  assert.equal(status(four, 'ruleBlockLines'), 'pass');
  assert.equal(status(four, 'ruleBlockLines', { taal: null }), 'pass');
  assert.deepEqual(find(check(four + '\nVijf'), 'ruleBlockLines'), { rule: 'ruleBlockLines', status: 'error', details: ['VERSE: Een'] });
  assert.equal(status('VERSE\nOne\nTwo', 'ruleBlockLines', { taal: 'Engels' }), 'pass');
  assert.equal(status('VERSE\nOne\nTwo\nThree', 'ruleBlockLines', { taal: 'Overig' }), 'error');
});

test('a header followed by a blank line is an intentional empty slide', () => {
  const findings = check('INTRO\n\nVERSE\nEen\nTwee');
  assert.ok(findings.every((f) => f.status === 'pass'), JSON.stringify(findings));
});

test('lines over 44 characters: a warning, an error in a full block', () => {
  const long = 'Dit is een regel die net iets te lang is, ja!'; // 45 characters
  assert.equal(status('VERSE\nKort\n' + long, 'ruleLineLength'), 'warning');
  assert.deepEqual(find(check('VERSE\nEen\nTwee\nDrie\n' + long), 'ruleLineLength'), { rule: 'ruleLineLength', status: 'error', details: [long] });
  assert.equal(status('VERSE\n' + long.slice(0, 44), 'ruleLineLength'), 'pass');
});

test('trailing spaces, several empty lines, special characters', () => {
  assert.equal(status('VERSE\nEen \nTwee', 'ruleTrailingSpaces'), 'warning');
  assert.equal(status('VERSE\r\nEen \r\nTwee', 'ruleTrailingSpaces'), 'warning', 'a space before CRLF');
  assert.equal(status('VERSE\nEen\n\n\nTwee', 'ruleEmptyLines'), 'warning');
  for (const text of ['Zij zei “ja”', 'Het is God’s tijd', 'Een\tTwee', 'Een\xa0Twee', 'Halleluja 🙌']) {
    assert.equal(status('VERSE\n' + text, 'ruleSpecialCharacters'), 'warning', text);
  }
  assert.equal(status("VERSE\nHet is God's tijd", 'ruleSpecialCharacters'), 'pass');
});

test('mixed line endings: CRLF lines with LF LF between blocks', () => {
  const chart = 'VERSE 1\r\nEen\r\nTwee\n\nVERSE 2\r\nDrie\r\nVier\r\n\r\nVijf';
  const byRule = Object.fromEntries(check(chart).map((f) => [f.rule, f.status]));
  assert.equal(byRule.ruleEmptyLines, 'pass');
  assert.equal(byRule.ruleTrailingSpaces, 'pass');
  assert.equal(byRule.ruleHeaderRepeated, 'pass');
  assert.equal(byRule.ruleBlockLines, 'pass');
  assert.equal(status(chart.replace('\n\nVERSE 2', '\n\n\r\nVERSE 2'), 'ruleEmptyLines'), 'warning');
});

test('lyricsOf removes chords and leaves out lines of only chords', () => {
  assert.deepEqual(lyricsOf(['[|] [Bb]    [Gm]    (2/4)[|]', '(1.)   [Gm]I am a [F]child', '[Gm]  You split the [F]sea', '(1.)', '', 'no chords here']), ['(1.) I am a child', 'You split the sea', '(1.)', '', 'no chords here']);
});

test('block size and line length are measured without chords', () => {
  const chart = "VERSE 1\n[|] [Gm]    [F]     [|] [Bb]    [Eb]    [|] [Gm]    [F]     [|]\nI'm no [Eb]longer a [F]slave to [Bb]fear to[Gm]day\ntwo\nthree\nfour";
  assert.equal(status(chart, 'ruleBlockLines'), 'pass');
  assert.equal(status(chart, 'ruleLineLength'), 'pass');
});
