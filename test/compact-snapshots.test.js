import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {decodeResearchData, decodeSnapshotPart, loadSnapshotParts} from '../research-index.js';
import {encodeSnapshotPart, researchTables} from '../scripts/compact-snapshots.mjs';

test('online and saved research tables retain every field, value and offline file list', () => {
  const load = file => JSON.parse(fs.readFileSync(file, 'utf8'));
  for (const file of researchTables) {
    const original = load('assets/' + file);
    const published = load('dist/assets/' + file);
    assert.equal(published.encoding, 'snapshot-tables-v2', file);
    assert.deepEqual(published.snapshotFiles, original.snapshotFiles, file);
    assert.deepEqual(decodeResearchData(published), original, file);
    assert.equal(decodeResearchData(original), original, file);
  }
  for (const file of ['modern-source-catalog', 'research-gap-review', 'faith-modern-sources', 'survey-source-guide']) {
    assert.deepEqual(load('dist/assets/' + file + '.json'), load('assets/' + file + '.json'), file);
  }
});

test('a map can combine cached plain and string-table data with new files', async () => {
  const shared = 'Repeated citation';
  const example = {id: '1860', source: shared, groups: [null, 0, -1, true, false, [shared], {}]};
  const first = {snapshots: [example]};
  const second = {encoding: 'snapshot-strings-v1', strings: [shared],
    data: {snapshots: [{id: '1870', source: {$string: 0}}]}};
  const third = encodeSnapshotPart(first);
  const files = {'test-part-1.json': first, 'test-part-2.json': second, 'test-part-3.json': third};
  const set = {snapshots: [], snapshotCount: 3, snapshotFiles: Object.keys(files)};
  await loadSnapshotParts(set, 'test', file => structuredClone(files[file]));
  assert.deepEqual(set.snapshots, [example, {id: '1870', source: shared}, example]);
});

test('malformed snapshot tables and broken references fail closed', () => {
  const part = {encoding: 'snapshot-tables-v2', tokens: ['example'], schema: [['snapshots']], data: [1, [0]]};
  for (const invalid of [
    {encoding: 'unknown'}, {schema: [['x', 'x']]}, {schema: [[11]]}, {tokens: [12]},
    {data: []}, {data: {}}, {data: [1]}, {data: [2, null]}, {data: [1, 0]},
    {data: [1, [0, [-2]]]}, {data: [1, [0, [-1, 1]]]}, {data: [1, [0, [1.1]]]}
  ]) assert.throws(() => decodeSnapshotPart({...part, ...invalid}), /state-record/);
});

test('every published map part restores every original value and field in order', () => {
  const names = fs.readdirSync('assets').filter(file => /^(?:modern-state-records|state-year-research)-part-\d+\.json$/.test(file));
  assert.ok(names.length > 0);
  const load = file => JSON.parse(fs.readFileSync(file, 'utf8'));
  for (const file of names) {
    const original = JSON.stringify(decodeSnapshotPart(load('assets/' + file)));
    const part = load('dist/assets/' + file);
    assert.equal(part.encoding, 'snapshot-tables-v2', file);
    assert.ok(original === JSON.stringify(decodeSnapshotPart(part)), file + ' differs after unpacking');
  }
});
