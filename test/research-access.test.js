import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {test} from 'node:test';
import {esc, milestoneCitationUrl, milestoneUrl, yearUrl, YEARS, RECORDS_ORIGIN} from '../yearly-index.js';
import {gunzipSync} from 'node:zlib';
import {
  ABOUT_URL, CATALOG_PAGE_SIZE, COVERAGE_URL, MAP_URL, SOURCES_URL, catalogIndexUrl,
  datasetUrl, decodeResearchData, researchYearUrl, sourceRecordUrl, surveyId
} from '../research-index.js';
import {referenceId, renderDatasetData} from '../scripts/research-public-data.mjs';

const output = fileURLToPath(new URL('../dist/', import.meta.url));
const read = file => fs.readFileSync(path.join(output, file), 'utf8');
const asset = file => decodeResearchData(JSON.parse(read(`/assets/${file}.json`)));
const page = pathname => read(path.join(new URL(pathname, origin).pathname, 'index.html'));
const canonical = pathname => new URL(pathname, origin).href;
const origin = `https://${read('CNAME').trim()}`;
const hrefs = html => [...html.matchAll(/<a\b[^>]*\bhref="([^"]+)"/g)].map(match => match[1]);
const data = html => JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);

function panelTag(html, id) {
  return html.match(new RegExp(`<(?:div|section) id="${id}"[^>]*>`))?.[0];
}

test('each primary site section provides visible initial HTML and a direct navigation link', () => {
  const cases = [
    [MAP_URL, 'map-panel', 'Religion by State', 'Pew Research Center Religious Landscape Study'],
    [SOURCES_URL, 'sources', 'Source Index', 'Browse the complete research index'],
    [ABOUT_URL, 'about', 'About the Project', 'A place to keep learning.']
  ];
  for (const [pathname, panel, heading, content] of cases) {
    const html = page(pathname);
    assert.match(data(html)['@id'], new RegExp(`${pathname}$`));
    assert.ok(html.includes(`<h1 id="page-heading" class="sr-only">${heading}</h1>`), pathname);
    assert.ok(panelTag(html, panel), pathname);
    assert.doesNotMatch(panelTag(html, panel), /\bhidden\b/, pathname);
    assert.match(panelTag(html, 'timeline-panel'), /\bhidden\b/, pathname);
    assert.ok(html.includes(content), pathname);
    for (const [destination] of cases) assert.ok(hrefs(html).includes(destination), destination);
  }
  const home = page('/');
  assert.ok(hrefs(home).includes(researchYearUrl(1565)));
  const sources = page(SOURCES_URL);
  assert.ok(hrefs(sources).includes(COVERAGE_URL));
  assert.ok(hrefs(sources).some(url => url.startsWith('/source/catalog/')));
  assert.ok(hrefs(sources).some(url => url.startsWith('/source/resource/')));
  assert.match(sources, /<div class="modern-source-filters" hidden>/);
  assert.match(sources, /id="modern-source-review-date">[A-Z][a-z]+ \d+, \d{4}<\/span>/);
  assert.match(page(MAP_URL), /<th scope="col">Reported measure<\/th>/);
});

test('the source and coverage inventories are discoverable and every listed page exists', () => {
  const coverage = asset('research-gap-review');
  const catalog = asset('modern-source-catalog');
  const polls = asset('yearly-religion-polls');
  const guides = asset('survey-source-guide').providers;
  const events = asset('events');
  const firstSitemap = read('sitemap.xml');
  const locations = xml => [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(match => match[1]);
  const maps = firstSitemap.includes('<sitemapindex') ? locations(firstSitemap).map(url => read(new URL(url).pathname)) : [firstSitemap];
  const listed = maps.flatMap(locations);
  assert.equal(new Set(listed).size, listed.length);
  const paths = new Set();
  const {bundles} = JSON.parse(read('assets/colonial/manifest.json'));
  const archive = locations(gunzipSync(fs.readFileSync(path.join(output, 'assets/colonial/sitemap-' + bundles.sitemap + '.bin'))).toString());
  for (const url of archive) {
    const parsed = new URL(url);
    assert.equal(parsed.origin, RECORDS_ORIGIN);
    assert.ok(fs.existsSync(path.join(output, parsed.pathname, 'index.html')), url);
    assert.ok(!paths.has(url), url);
    paths.add(url);
  }
  for (const url of listed) {
    const parsed = new URL(url);
    assert.equal(parsed.origin, origin);
    assert.ok(fs.existsSync(path.join(output, parsed.pathname, 'index.html')), parsed.pathname);
    paths.add(parsed.pathname);
  }
  const expected = [
    ...YEARS.map(researchYearUrl),
    ...coverage.sourceCoverage.map(record => datasetUrl(record.id)),
    ...catalog.records.map(record => sourceRecordUrl('catalog', record.id)),
    ...Object.values(polls.years).flat().map(record => sourceRecordUrl('poll', record.id)),
    ...guides.flatMap(provider => provider.entries.map(entry => sourceRecordUrl('survey', surveyId(provider.id, entry.year)))),
    ...asset('faith-modern-sources').records.map(record => sourceRecordUrl('archive', record.id)),
    ...events.map(milestoneCitationUrl)
  ];
  for (const url of expected) assert.ok(paths.has(url), url);

  const index = page(COVERAGE_URL);
  for (const year of YEARS) assert.ok(index.includes(`href="${researchYearUrl(year)}"`), year);
  const last = Math.ceil(catalog.records.length / CATALOG_PAGE_SIZE);
  for (let number = 1; number < last; number++) {
    assert.ok(hrefs(page(catalogIndexUrl(number))).includes(catalogIndexUrl(number + 1)), number);
  }
  assert.ok(hrefs(page(catalogIndexUrl(last))).includes(sourceRecordUrl('catalog', catalog.records.at(-1).id)));
});

test('dataset pages preserve accessible tables, citation links, and the public CSV values', () => {
  const pathname = datasetUrl('2024');
  const html = page(pathname);
  const snapshot = asset('religion-data').snapshots.find(record => record.id === '2024');
  const virginia = snapshot.states.VA.categories.Christian;
  const structured = data(html);
  assert.equal(structured['@type'], 'Dataset');
  assert.equal(structured['@id'], origin + pathname);
  assert.equal(structured.temporalCoverage, '2023/2024');
  assert.equal(structured.name, `${snapshot.sourceLabel} · ${snapshot.label}`);
  assert.equal(structured.distribution.contentUrl, `${origin}${pathname}data.csv`);
  assert.equal(structured.citation[0].url, snapshot.sourceUrl);
  assert.match(html, /<caption>Share of U\.S\. adults identifying with each religious category<\/caption>/);
  assert.match(html, /<tbody id="area-state-va">\s*<tr><th scope="rowgroup"/);
  assert.ok(html.includes(`<td>${esc(virginia.display)}</td>`));
  assert.doesNotMatch(html, /<script\b(?! type="application\/ld\+json")/);
  assert.match(read(`${pathname}data.csv`), new RegExp(`area-state-va,Virginia,Christian,${virginia.display.replace('%', '\\%')}`));
  assert.ok(hrefs(page('/map/state/va/')).includes(`${pathname}#area-state-va`));

  const historical = page(datasetUrl('1906'));
  assert.match(historical, /<th scope="col">All reported members in the original state census total<\/th>/);
  const regional = asset('research-gap-review').sourceCoverage.find(record => record.id === 'pew-2000-campaign-religion-affiliation-regions');
  const regions = page(datasetUrl(regional.id));
  assert.match(regions, /id="area-region-/);
  assert.doesNotMatch(regions, /id="area-state-/);
});

test('poll variants and survey coverage have complete records', () => {
  const shared = page(sourceRecordUrl('poll', 'aris-national-1990'));
  assert.ok(hrefs(shared).includes(datasetUrl('nsri-1990-original-religious-affiliation')));
  assert.ok(hrefs(shared).includes(datasetUrl('aris-1990')));
  const guide = page(sourceRecordUrl('survey', 'pew-2000'));
  assert.ok(hrefs(guide).includes(datasetUrl('pew-2000-campaign-religion-affiliation')));
});

test('Faith in Modern America has at least 150 distinct sources per year with permanent, script-free citations', () => {
  const publications = asset('faith-modern-sources').records;
  const byYear = Map.groupBy(publications, record => record.year);
  const events = Map.groupBy(asset('events'), record => record.year);
  const sourceUrlKey = url => {
    const source = new URL(url);
    source.hash = '';
    return source.href.replace(/\/(?=\?|$)/, '');
  };
  assert.equal(byYear.size, 51);
  assert.equal(new Set(publications.map(record => sourceUrlKey(record.sourceUrl))).size, publications.length);
  assert.ok(hrefs(page(COVERAGE_URL)).includes('/assets/faith-modern-sources.json'));

  for (let year = 1914; year <= 1964; year++) {
    const records = byYear.get(year);
    const yearPath = researchYearUrl(year);
    const html = page(yearPath);
    const originalSources = new Set([...records, ...events.get(year)].map(record => sourceUrlKey(record.sourceUrl)));
    assert.ok(originalSources.size >= 150, `Only ${originalSources.size} sources indexed for ${year}`);
    assert.ok(html.includes(`id="year-source-count">${originalSources.size} distinct sources`), yearPath);
    assert.ok(page(yearUrl(year)).includes(`<a id="view-year-sources" class="text-button timeline-polls-link" href="${yearPath}">Religion sources for ${year}</a>`), yearPath);
    assert.ok(hrefs(html).includes('#publications') && hrefs(html).includes('#citations'), yearPath);
    assert.match(html, /<section class="research-block" id="publications"><h2>Historical publications<\/h2><ul/);
    assert.doesNotMatch(html, /<script\b(?! type="application\/ld\+json")/, yearPath);
    const archivePaths = records.map(record => sourceRecordUrl('archive', record.id));
    assert.deepEqual(hrefs(html).filter(url => url.startsWith('/source/archive/')), archivePaths, yearPath);
    assert.deepEqual(data(html).mainEntity.itemListElement.map(entry => entry.item['@id'])
      .filter(url => url.startsWith(origin + '/source/archive/')), archivePaths.map(url => origin + url), yearPath);

    for (const record of records) {
      const pathname = sourceRecordUrl('archive', record.id);
      const source = page(pathname);
      const structured = data(source);
      assert.ok(source.includes(`<h1 class="reading-heading">${esc(record.title)}</h1>`), pathname);
      assert.ok(source.includes(`<dd>${esc(record.repository)}</dd>`), pathname);
      assert.ok(hrefs(source).includes(esc(record.sourceUrl)), pathname);
      assert.ok(hrefs(source).includes(yearPath), pathname);
      assert.doesNotMatch(source, /<script\b(?! type="application\/ld\+json")/, pathname);
      assert.equal(structured['@id'], origin + pathname, pathname);
      assert.equal(structured['@type'], record.type, pathname);
      assert.equal(structured.name, record.title, pathname);
      assert.equal(structured.datePublished || structured.dateCreated, record.date, pathname);
      assert.equal(structured.citation[0].url, record.sourceUrl, pathname);
    }
  }
});

test('each year source list and citation retain native links and structured references', () => {
  for (const [year, events] of Map.groupBy(asset('events'), event => event.year)) {
    const yearPath = researchYearUrl(year);
    const html = page(yearPath);
    const expected = events.map(milestoneCitationUrl);
    assert.deepEqual(hrefs(html).filter(url => url.startsWith('/source/citation/') ||
      url.startsWith(RECORDS_ORIGIN + '/source/citation/')), expected, yearPath);
    const records = data(html).mainEntity.itemListElement.map(entry => entry.item['@id']);
    assert.deepEqual(records.filter(url => url.startsWith(origin + '/source/citation/') ||
      url.startsWith(RECORDS_ORIGIN + '/source/citation/')), expected.map(canonical), yearPath);

    for (const record of events) {
      const pathname = milestoneCitationUrl(record);
      const citation = page(pathname);
      const links = hrefs(citation);
      const structured = data(citation);
      assert.ok(links.includes(milestoneUrl(record)), pathname);
      assert.ok(links.includes(esc(record.sourceUrl)), pathname);
      assert.ok(citation.includes(`id="ref-${referenceId(record.sourceUrl)}"`), pathname);
      assert.equal(structured['@id'], canonical(pathname), pathname);
      assert.equal(structured.about['@id'], canonical(milestoneUrl(record)), pathname);
      assert.equal(structured.citation[0].url, record.sourceUrl, pathname);
      assert.doesNotMatch(citation, /<script\b(?! type="application\/ld\+json")/, pathname);
    }
  }
});

test('the static data renderer excludes held figures and preserves printed suppression and uncertainty', () => {
  const snapshot = {
    id: 'test', sourceUrl: 'https://example.org/study', kind: 'membership', measure: 'Reported share',
    states: {
      VA: {name: 'Virginia', categories: {sample: {
        label: 'Published "category"', value: 11, display: 'Suppressed < 20',
        count: 987654321, countQualifier: 'suppressed', modelInterval: {display: '4–16%'}
      }}},
      NY: {name: 'New York', unavailable: true, categories: {held: {label: 'Held figure', display: 'Private raw figure'}}}
    }
  };
  const {content, csv} = renderDatasetData(snapshot);
  assert.match(content, /Suppressed &lt; 20/);
  assert.match(content, /95% model interval 4–16%/);
  assert.match(csv, /"Published ""category"""/);
  assert.doesNotMatch(content + csv, /987654321|Held figure|Private raw figure/);
});

test('data tables provide one link for shared evidence and keep distinct row sources', () => {
  const shared = 'https://example.org/virginia';
  const distinct = 'https://example.org/virginia/category-two';
  const snapshot = {
    id: 'test', sourceUrl: 'https://example.org/study', kind: 'membership', measure: 'Reported share',
    states: {
      VA: {
        name: 'Virginia', sourceUrl: shared,
        categories: {first: {label: 'Category one', value: 4}, second: {label: 'Category two', value: 6}}
      }
    }
  };
  const virginia = content => content.match(/<tbody id="area-state-va">([\s\S]+?)<\/tbody>/)?.[1];
  const rendered = renderDatasetData(snapshot);
  const rows = virginia(rendered.content);
  assert.match(rows, /<th scope="rowgroup" rowspan="2">Virginia<small><a[^>]+aria-label="Original evidence for Virginia"/);
  assert.deepEqual(hrefs(rows), [shared]);
  assert.equal(rendered.csv.split(shared).length - 1, 2);

  snapshot.states.VA.categories.second.sourceUrl = distinct;
  const separate = virginia(renderDatasetData(snapshot).content);
  assert.deepEqual(hrefs(separate), [shared, distinct]);
  assert.match(separate, /aria-label="Original evidence for Category one in Virginia"/);
  assert.match(separate, /aria-label="Original evidence for Category two in Virginia"/);
});
