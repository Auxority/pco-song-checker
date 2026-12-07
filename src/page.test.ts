import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pageFromUrl } from './page.ts';

const pcs = 'https://services.planningcenteronline.com';

test('song page', () => {
  assert.deepEqual(pageFromUrl(`${pcs}/songs/29205569`), { songId: '29205569', arrangementId: undefined });
});

test('arrangement page', () => {
  assert.deepEqual(pageFromUrl(`${pcs}/songs/29205569/arrangements/34117455?tab=keys`), { songId: '29205569', arrangementId: '34117455' });
});

test('other pages', () => {
  for (const path of ['/songs', '/songs/29205569/arrangements/34117455/chord_chart/edit', '/plans/1']) {
    assert.equal(pageFromUrl(pcs + path), null, path);
  }
});
