import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import {RECORDS_ORIGIN, milestoneUrl, milestoneCitationUrl} from '../yearly-index.js';
import worker from '../scripts/records-worker.mjs';

const root = new URL('../dist/', import.meta.url);
const read = path => fs.readFileSync(new URL(path, root));
const events = JSON.parse(read('assets/events.json'));
const archive = events.filter(x => /^cb1[56]\d\d-[a-f0-9]{14}$/.test(x.id));
const manifest = JSON.parse(read('assets/colonial/manifest.json'));
const site = 'https://americanreligioushistory.com';
const group = Map.groupBy(events, e => e.year);
const normalize = s => s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const publicFile = file => read('assets/colonial/' + file);
const readKey = key => {
  const digest = manifest.bundles[key];
  const bytes = publicFile(key + '-' + digest + '.bin');
  assert.equal(createHash('sha256').update(bytes).digest('hex'),digest);
  return gunzipSync(bytes).toString();
};

test('Colonial Beginnings preserves annual coverage, locations and differentiated sources', () => {
  assert.equal(RECORDS_ORIGIN, manifest.origin);
  const keys = new Set(archive.map(x => x.id));
  for (const event of events) {
    const prefix = keys.has(event.id) ? RECORDS_ORIGIN : '';
    assert.equal(milestoneUrl(event), prefix + '/milestone/' + event.id + '/');
    assert.equal(milestoneCitationUrl(event), prefix + '/source/citation/' + event.id + '/');
  }
  for (let year=1521; year<=1699; year++) {
    const records = group.get(year);
    const additions = records.filter(x => keys.has(x.id));
    assert.ok(additions.length, 'Missing colonial records for ' + year);
    assert.equal(new Set(records.map(r => normalize(r.title))).size, records.length, 'Repeated title in ' + year);
    assert.equal(new Set(records.map(r => normalize(r.summary))).size, records.length, 'Repeated description in ' + year);
    assert.ok(records.length >= 19, year);
    if (year >= 1644 || [1628,1629,1631,1633,1634,1636,1640,1641,1642].includes(year)) assert.ok(records.length >= 150, year);
    const html = read('year/' + year + '/index.html').toString();
    const sources = read('sources/year/' + year + '/index.html').toString();
    assert.ok(html.includes('href="/sources/year/' + year + '/">Religion sources for ' + year + '</a>'));
    assert.ok(sources.includes('href="#citations"') && sources.includes('id="citations"'));
    assert.match(sources, /New Spain and the Caribbean/);
    if (year >= 1594) assert.match(sources,/Marriage banns record an intention/);
    for (const event of additions) {
      assert.equal(new URL(event.sourceUrl).protocol, 'https:');
      assert.ok(event.sourceLabel.trim() && event.summary.trim() && event.tradition.trim());
      assert.doesNotMatch(event.title + ' ' + event.summary, /\b(?:undefined|null|NaN)\b|\ufffd/);
    }
  }
});

test('the archive sitemap and immutable bundles contain only the tested, published pages', () => {
  const urls = archive.flatMap(x => [milestoneUrl(x),milestoneCitationUrl(x)]).sort();
  const list = [...readKey('sitemap').matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]).sort();
  assert.deepEqual(list, urls);
  assert.ok(list.length <= 50000);
  const pages = [];
  for (const key of Object.keys(manifest.bundles).filter(k => k !== 'sitemap')) {
    for (const [path, page] of Object.entries(JSON.parse(readKey(key)))) {
      assert.ok(path.includes('/cb' + key + '-'));
      assert.equal(page,read(path.slice(1)+'index.html').toString(),path);
      assert.ok(page.includes('rel="canonical" href="' + RECORDS_ORIGIN + path + '"'));
      pages.push(RECORDS_ORIGIN + path);
    }
  }
  assert.deepEqual(pages.sort(),urls);
});

test('the R2 reader serves both page types, verifies bytes, limits routes and survives an upstream outage', async t => {
  const objects = new Map();
  let upstream = true, tamper = false, calls = 0;
  t.mock.method(globalThis, 'fetch', async url => {
    calls++;
    if (!upstream) throw Error('Offline');
    assert.ok(url.startsWith(site+'/assets/colonial/'));
    const file = url.split('/').pop();
    return new Response(tamper && file.endsWith('.bin') ? 'changed' : publicFile(file));
  });
  const env = {ARCHIVE: {
    async get(k) {
      if (!objects.has(k)) return null;
      const response = new Response(objects.get(k));
      return {uploaded: new Date(upstream ? Date.now() : 0), json: () => response.json(), body: response.body};
    },
    async put(k,bytes) {objects.set(k,bytes)}
  }};
  const query = (path, method='GET') => worker.fetch(new Request(new URL(path,RECORDS_ORIGIN),{method}),env);
  for (const path of ['/assets/events.json','/archive/','/manifest.json','/source/citation/not-listed/','/private/','https://invalid.example/']) {
    assert.equal((await query(path)).status,404);
  }
  assert.equal((await query(milestoneUrl(archive[0]),'POST')).status,405);
  assert.equal(calls,0);
  const one = archive.find(e => e.year===1637);
  for (const path of [milestoneUrl(one),milestoneCitationUrl(one)]) {
    const response = await query(path);
    assert.equal(response.status,200);
    assert.match(response.headers.get('content-type'),/^text\/html/);
    assert.equal(await response.text(), read(new URL(path).pathname.slice(1)+'index.html').toString());
    assert.equal((await query(path,'HEAD')).status,200);
  }
  assert.equal(calls,2);
  for (const link of ['/year/1637/','/sources/year/1637/','/','/year/','/sources/','/map/','/about/','/sources/coverage/','/sources/catalog/','/reading.css?v=260','/assets/emblem.svg']) {
    const result = await query(link);
    assert.equal(result.status,302);
    assert.equal(result.headers.get('location'),site + link);
  }
  assert.equal(await (await query('/sitemap.xml')).text(),readKey('sitemap'));
  assert.equal((await query('/milestone/cb1637-00000000000000/')).status,404);
  tamper = true;
  assert.equal((await query(milestoneUrl(archive.at(-1)))).status,503);
  assert.equal(objects.size,3);
  upstream = false;
  assert.equal((await query(milestoneUrl(one))).status,200);
});
