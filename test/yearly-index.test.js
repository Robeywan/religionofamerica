import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {test} from 'node:test';
import {gunzipSync} from 'node:zlib';
import {
  ERAS, FIRST_YEAR, HOME_YEAR, LAST_YEAR, MILESTONE_ID, YEAR_DIRECTORY, YEARS, RECORDS_ORIGIN,
  esc, eventCard, milestoneCitationUrl, milestoneUrl, traditionName, yearFromPath, yearUrl
} from '../yearly-index.js';

const output = fileURLToPath(new URL('../dist/', import.meta.url));
const read = file => fs.readFileSync(path.join(output, file), 'utf8');
const origin = `https://${read('CNAME').trim()}`;
const events = JSON.parse(fs.readFileSync(new URL('../assets/events.json', import.meta.url), 'utf8'));
const itemsByYear = Map.groupBy(events, event => event.year);
const page = pathname => read(path.join(new URL(pathname, origin).pathname, 'index.html'));
const canonical = pathname => new URL(pathname, origin).href;
const headings = html => [...html.matchAll(/<h([1-6])\b/g)].map(match => Number(match[1]));
const hrefs = html => [...html.matchAll(/<a\b[^>]*\bhref="([^"]+)"/g)].map(match => match[1]);
const linkedYears = html => hrefs(html).filter(url => yearFromPath(url) !== null);

function main(html) {
  assert.match(html, /<a class="skip-link" href="#main-content">Skip to main content<\/a>/);
  const match = html.match(/<main\b[^>]*id="main-content"[^>]*>([\s\S]+?)<\/main>/);
  assert.ok(match, 'The skip link leads to the main landmark');
  return match[1];
}

function metadata(html, pathname, type) {
  const canonicalLink = html.match(/<link rel="canonical" href="([^"]+)">/);
  assert.equal(canonicalLink?.[1], canonical(pathname));
  const data = JSON.parse(html.match(/<script type="application\/ld\+json">([^]*?)<\/script>/)[1]);
  assert.equal(data['@context'], 'https://schema.org');
  assert.equal(data['@type'], type);
  assert.equal(data['@id'], canonical(pathname));
  return data;
}

function eventHrefs(html) {
  return hrefs(html).filter(url => url.startsWith('/milestone/') || url.startsWith(RECORDS_ORIGIN + '/milestone/'));
}

test('each year in A Changing Landscape has at least 150 distinct milestones', () => {
  for (let year = 1965; year <= 2026; year++) {
    const records = itemsByYear.get(year) ?? [];
    const titles = new Set(records.map(record => record.title.normalize('NFKC')
      .toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()));
    assert.equal(titles.size, records.length, `${year} has a repeated milestone title`);
    assert.ok(titles.size >= 150, `${year} has ${titles.size} milestones`);
  }
});

test('each year in Faith in Modern America has at least 150 distinct sourced milestones', () => {
  for (let year = 1914; year <= 1964; year++) {
    const records = itemsByYear.get(year) ?? [];
    const titles = new Set(records.map(record => record.title.normalize('NFKC')
      .toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()));
    assert.equal(titles.size, records.length, `${year} has a repeated milestone title`);
    assert.ok(titles.size >= 150, `${year} has ${titles.size} milestones`);
  }
});

test('every Expansion and Change year has at least 150 distinct sourced milestones', () => {
  for (let year = 1850; year <= 1913; year++) {
    const records = itemsByYear.get(year) ?? [];
    const titles = new Set(records.map(record => record.title.normalize('NFKC')
      .toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()));
    assert.equal(titles.size, records.length, year + ' has a repeated milestone title');
    assert.ok(titles.size >= 150, year + ' has only ' + titles.size + ' milestones');
    for (const record of records) {
      assert.ok(record.sourceLabel?.trim() && /^https?:\/\//.test(record.sourceUrl), record.id);
    }
  }
});

test('Awakening and Revolution retains distinct, individually sourced records for all 76 years', () => {
  for (let year = 1700; year <= 1775; year++) {
    const records = itemsByYear.get(year) ?? [];
    const titles = new Set(records.map(record => record.title.normalize('NFKC')
      .toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()));
    assert.equal(titles.size, records.length, year + ' has a repeated milestone title');
    assert.ok(records.length >= 150, 'Lost coverage for ' + year);
    assert.ok(page(yearUrl(year)).includes(`<a id="view-year-sources" class="text-button timeline-polls-link" href="/sources/year/${year}/">Religion sources for ${year}</a>`), year);
    const sources = page(`/sources/year/${year}/`);
    assert.ok(sources.includes('href="#citations"') && sources.includes('id="citations"'));
    assert.match(sources, /A single page of a church register/);
    const descriptions = new Set(records.map(record => record.summary.trim()));
    assert.equal(descriptions.size, records.length, year + ' has a repeated description');
    for (const record of records) {
      assert.match(record.id, MILESTONE_ID);
      assert.ok(record.summary?.trim() && record.sourceLabel?.trim(), record.id);
      assert.match(record.sourceUrl, /^https?:\/\//);
    }
  }
});

test('standalone reading pages link to the complete photograph credit and license', () => {
  const record = itemsByYear.get(1731)[0];
  for (const pathname of [milestoneUrl(record), milestoneCitationUrl(record), '/sources/year/1731/']) {
    const footer = page(pathname).split('<footer').at(-1);
    assert.ok(hrefs(footer).includes('/about/#photo'), pathname);
    assert.match(footer, /Donatas Dabravolskas.*CC BY-SA 4\.0/);
  }
  const credit = page('/about/').match(/<p [^>]*id="photo"[^>]*>([\s\S]*?)<\/p>/)?.[1];
  assert.ok(credit);
  assert.ok(hrefs(credit).includes('https://commons.wikimedia.org/wiki/File:Redentor_Over_Clouds_1.jpg'));
  assert.ok(hrefs(credit).includes('https://creativecommons.org/licenses/by-sa/4.0/'));
  assert.match(credit, /rel="license\b/);
});

test('A New Nation retains distinct, individually sourced records for all 74 years', () => {
  for (let year = 1776; year <= 1849; year++) {
    const records = itemsByYear.get(year) ?? [];
    const titles = new Set(records.map(record => record.title.normalize('NFKC')
      .toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()));
    assert.equal(titles.size, records.length, year + ' has a repeated milestone title');
    assert.ok(records.length >= 150, 'Lost coverage for ' + year);
    for (const record of records) {
      assert.match(record.id, MILESTONE_ID);
      assert.ok(record.summary?.trim() && record.sourceLabel?.trim(), record.id);
      assert.match(record.sourceUrl, /^https?:\/\//);
    }
  }
});

test('reading pages retain labeled navigation and a shared offline stylesheet', () => {
  const css = read('reading.css');
  const navigation = [...css.matchAll(/\.site-header nav a\[href="([^"]+)"\]::before \{ --icon: url\("data:image\/svg\+xml,/g)];
  assert.deepEqual(navigation.map(match => match[1]), [YEAR_DIRECTORY, '/map/', '/about/', '/sources/']);
  assert.match(css, /\.site-header nav a::before \{ display: none; \}/);
  assert.ok(read('sw.js').includes("resource('reading.css')"));
  for (const sheet of [css, read('theme.css')]) {
    const rule = sheet.match(/\.event-card \.event-source\s*\{([^}]*min-height[^}]*)\}/)?.[1];
    assert.ok(rule && parseFloat(rule.match(/min-height:\s*(\d+)px/)?.[1]) >= 24);
    assert.ok(parseFloat(rule.match(/min-width:\s*(\d+)px/)?.[1]) >= 24);
  }
  const record = itemsByYear.get(1776).at(-1);
  for (const url of [YEAR_DIRECTORY, milestoneUrl(record), milestoneCitationUrl(record), '/sources/year/1849/']) {
    const html = page(url);
    assert.match(html, /<link rel=stylesheet href="\/reading\.css\?v=\d+">/);
    const nav = html.match(/<nav\b[^>]*aria-label="Main navigation"[^>]*>([\s\S]+?)<\/nav>/)?.[1];
    assert.ok(nav, url);
    assert.deepEqual(hrefs(nav), navigation.map(match => match[1]));
    assert.deepEqual([...nav.matchAll(/<a\b[^>]*>([^<]+)<\/a>/g)].map(m => m[1].trim()),
      ['Yearly Index', 'Religion by State', 'About the Project', 'Source Index']);
  }
});

test('the year directory links to every year under its era without JavaScript', () => {
  const html = page(YEAR_DIRECTORY);
  const content = main(html);
  assert.deepEqual(headings(content), [1, ...ERAS.map(() => 2)]);
  assert.deepEqual(linkedYears(content), YEARS.map(yearUrl));
  const data = metadata(html, YEAR_DIRECTORY, 'CollectionPage');
  assert.equal(data.mainEntity.numberOfItems, YEARS.length);
  assert.deepEqual(data.mainEntity.itemListElement.map(record => record.item['@id']), YEARS.map(year => canonical(yearUrl(year))));
});

test('the homepage and every year contain their milestone cards and native navigation in the initial HTML', () => {
  for (const [year, pathname] of [[HOME_YEAR, '/'], ...YEARS.map(year => [year, yearUrl(year)])]) {
    const html = page(pathname);
    const content = main(html);
    const navigation = content.match(/<div class="year-browser">([\s\S]+?)<div id="event-list">/)?.[1];
    const items = itemsByYear.get(year) ?? [];
    const data = metadata(html, pathname, 'CollectionPage');
    assert.ok(content.includes(`<h1 id="page-heading" class="sr-only">Religion in ${year}</h1>`), pathname);
    assert.match(content, new RegExp(`<h3 id="result-title">In ${year}</h3>`), pathname);
    assert.match(navigation, /<a href="\/year\/" class="year-directory-link">Browse all years<\/a>/, pathname);
    assert.match(navigation, new RegExp(`<a[^>]+href="${yearUrl(year)}"[^>]+aria-current="page"[^>]*>`), pathname);
    assert.match(navigation, /<select id="year-select" aria-label="Select a year" hidden>/, pathname);
    for (const [id, label, destination] of [
      ['previous-year', 'Previous year', year > FIRST_YEAR ? yearUrl(year - 1) : null],
      ['next-year', 'Next year', year < LAST_YEAR ? yearUrl(year + 1) : null]
    ]) {
      const control = navigation.match(new RegExp(`<a id="${id}"[^>]+>`))?.[0];
      assert.ok(control?.includes(`aria-label="${label}"`), pathname);
      if (destination) assert.ok(control.includes(`href="${destination}"`), pathname);
      else {
        assert.ok(control.includes('role="link"'), pathname);
        assert.ok(control.includes('aria-disabled="true"'), pathname);
        assert.doesNotMatch(control, /\bhref=/, pathname);
      }
    }
    assert.doesNotMatch(navigation, /tabindex="-\d"|href="#"|onclick=/, pathname);
    const cards = [...content.matchAll(/<article class="event-card"[^>]*>[\s\S]*?<\/article>/g)].map(match => match[0]);
    assert.equal(cards.length, items.length, pathname);
    for (const [index, event] of items.entries()) {
      const card = cards[index];
      assert.ok(card.includes(`<h4 class="event-title">${esc(event.title)}</h4>`), event.id);
      assert.ok(card.includes(`<p>${esc(event.summary)}</p>`), event.id);
      assert.ok(card.includes(`href="${esc(event.sourceUrl)}"`), event.id);
      assert.ok(card.includes(`aria-label="Permanent link for ${esc(event.title)}"`), event.id);
    }
    assert.deepEqual(eventHrefs(content), items.map(milestoneUrl), pathname);
    assert.equal(data.temporalCoverage, String(year), pathname);
    assert.equal(data.mainEntity.numberOfItems, items.length, pathname);
    assert.deepEqual(data.mainEntity.itemListElement.map(record => record.item['@id']), items.map(event => canonical(milestoneUrl(event))), pathname);
  }
});

test('each milestone has a unique permanent URL, accessible text, and a traceable citation', () => {
  const identifiers = new Set();
  for (const event of events) {
    assert.match(event.id, MILESTONE_ID);
    assert.ok(!identifiers.has(event.id), event.id);
    identifiers.add(event.id);
    const pathname = milestoneUrl(event);
    assert.equal(milestoneUrl({...event, year: event.year + 1, title: 'Corrected title'}), pathname);
    const html = page(pathname);
    const content = main(html);
    const data = metadata(html, pathname, 'Article');
    assert.doesNotMatch(html, /<script\b(?! type="application\/ld\+json")/, pathname);
    assert.deepEqual(headings(content), [1], pathname);
    assert.ok(content.includes(`<h1 class="event-title">${esc(event.title)}</h1>`), pathname);
    assert.ok(content.includes(`<time datetime="${event.year}">${event.year}</time>`), pathname);
    assert.ok(content.includes(`<p>${esc(event.summary)}</p>`), pathname);
    assert.ok(content.includes(`href="${esc(event.sourceUrl)}" target="_blank" rel="noopener noreferrer">${esc(event.sourceLabel)}`), pathname);
    assert.ok(hrefs(content).includes(yearUrl(event.year)), pathname);
    assert.equal(data.headline, event.title, pathname);
    assert.equal(data.description, event.summary, pathname);
    assert.equal(data.temporalCoverage, String(event.year), pathname);
    assert.equal(data.about.name, traditionName(event.tradition), pathname);
    assert.equal(data.isPartOf['@id'], canonical(yearUrl(event.year)), pathname);
    const citations = [data.citation].flat();
    assert.equal(citations[0].name, event.sourceLabel, pathname);
    assert.equal(citations[0].url, event.sourceUrl, pathname);
    assert.equal(citations[0]['@id'], canonical(milestoneCitationUrl(event)), pathname);
    assert.ok(hrefs(content).includes(milestoneCitationUrl(event)), pathname);
  }
});

test('the merged 1920 Bahá’í record retains both permanent pages and sources', () => {
  const indexed = events.find(event => event.id === 'bahai-delegates-choose-the-design-for-the-wilmette-temple');
  const duplicate = indexed.duplicateEntries.find(event => event.id === 'bahai-temple-unity-selects-louis-bourgeoiss-wilmette-design');
  const fromYear = eventHrefs(main(page(yearUrl(indexed.year))));
  assert.equal(fromYear.filter(url => url === milestoneUrl(indexed)).length, 1);
  assert.ok(!fromYear.includes(milestoneUrl(duplicate)));

  const indexedPage = page(milestoneUrl(indexed));
  assert.ok(hrefs(main(indexedPage)).includes(milestoneCitationUrl(duplicate)));
  assert.deepEqual(metadata(indexedPage, milestoneUrl(indexed), 'Article').citation.map(source => source.url),
    [indexed.sourceUrl, duplicate.sourceUrl]);

  const legacyPage = page(milestoneUrl(duplicate));
  assert.ok(main(legacyPage).includes(esc(duplicate.summary)));
  assert.ok(hrefs(legacyPage).includes(milestoneUrl(indexed)));
  assert.ok(hrefs(legacyPage).includes(milestoneCitationUrl(duplicate)));

  const sourcePage = page(milestoneCitationUrl(duplicate));
  assert.ok(hrefs(sourcePage).includes(milestoneUrl(indexed)));
  assert.ok(hrefs(sourcePage).includes(esc(duplicate.sourceUrl)));
});

test('consolidated milestones keep their original records and distinct citations', () => {
  for (const previousId of [
    'the-national-bahai-office-opens-at-green-acre',
    'american-synagogue-council-of-all-shades-of-judaism-is-formed',
    'geyserville-hosts-its-first-bahai-summer-school',
    'rabbis-at-columbus-adopt-new-principles-for-reform-judaism',
    'the-bahai-centenary-is-celebrated-in-wilmette'
  ]) {
    const indexed = events.find(item => item.duplicateEntries?.some(entry => entry.id === previousId));
    assert.ok(indexed, previousId);
    const previous = indexed.duplicateEntries.find(entry => entry.id === previousId);
    const yearLinks = eventHrefs(main(page(yearUrl(indexed.year))));
    assert.equal(yearLinks.filter(link => link === milestoneUrl(indexed)).length, 1);
    assert.ok(!yearLinks.includes(milestoneUrl(previous)));
    const oldPage = main(page(milestoneUrl(previous)));
    assert.ok(oldPage.includes(esc(previous.summary)));
    assert.ok(hrefs(oldPage).includes(milestoneUrl(indexed)));
    assert.ok(hrefs(oldPage).includes(milestoneCitationUrl(previous)));
    const links = hrefs(main(page(milestoneCitationUrl(previous))));
    assert.ok(links.includes(milestoneUrl(indexed)));
    assert.ok(links.includes(esc(previous.sourceUrl)));
    const html = page(milestoneUrl(indexed));
    const citations = [metadata(html, milestoneUrl(indexed), 'Article').citation].flat();
    assert.deepEqual(citations.map(item => item.url),
      [...new Set([indexed, ...indexed.duplicateEntries].map(item => item.sourceUrl))]);
  }
});

test('chronology corrections retain milestone and citation permalinks', () => {
  const moved = events.find(event => event.id === 'theodore-edgar-mccarrick-is-appointed-bishop-of-metuchen-new-jersey');
  assert.equal(moved.year, 1981);
  assert.ok(eventHrefs(main(page(yearUrl(1981)))).includes(milestoneUrl(moved)));

  const milone = events.find(event => event.id === 'anthony-michael-milone-is-appointed-auxiliary-bishop-of-omaha-nebraska');
  const paola = events.find(event => event.id === 'saint-francis-of-paola-parish-is-established-in-greenpoint-brooklyn');
  const berkeley = events.find(event => event.id === 'berkeley-buddhists-dedicate-a-temple-on-channing-way');
  const corrected = [
    {event: milone, year: 1981, formerYear: 1918, previousId: `${milone.id}-2`},
    {event: paola, year: 1918, formerYear: 1920, previousId: 'the-brooklyn-diocese-establishes-saint-francis-of-paola-parish-in-greenpoint'},
    {event: berkeley, year: 1921, formerYear: 1921, previousId: 'the-berkeley-buddhist-temple-is-dedicated'}
  ];
  for (const {event, year, formerYear, previousId} of corrected) {
    assert.equal(event.year, year);
    const previous = event.duplicateEntries.find(entry => entry.id === previousId);
    const previousUrl = milestoneUrl(previous);
    assert.equal(previous.year, year);
    assert.ok(!eventHrefs(main(page(yearUrl(formerYear)))).includes(previousUrl));
    const yearLinks = eventHrefs(main(page(yearUrl(year))));
    assert.ok(yearLinks.includes(milestoneUrl(event)));
    assert.ok(!yearLinks.includes(previousUrl));
    const previousHtml = page(previousUrl);
    assert.equal(metadata(previousHtml, previousUrl, 'Article').temporalCoverage, String(year));
    assert.ok(hrefs(main(previousHtml)).includes(milestoneUrl(event)));
    const citationLinks = hrefs(main(page(milestoneCitationUrl(previous))));
    assert.ok(citationLinks.includes(milestoneUrl(event)));
    assert.ok(citationLinks.includes(esc(previous.sourceUrl)));
  }
  const mainCitation = metadata(page(milestoneUrl(milone)), milestoneUrl(milone), 'Article').citation;
  assert.equal(mainCitation.url, milone.sourceUrl);

  const baptist = {id: 'the-national-baptist-convention-u-s-a-inc-convenes-in-memphis'};
  assert.match(main(page(milestoneUrl(baptist))), /convenes in St\. Louis/);
});

test('the sitemap matches the public HTML inventory and the build includes the timeline dataset', () => {
  const sitemap = read('sitemap.xml');
  const locations = xml => [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(match => match[1]);
  const maps = sitemap.includes('<sitemapindex') ? locations(sitemap).map(url => read(new URL(url).pathname)) : [sitemap];
  const {bundles} = JSON.parse(read('assets/colonial/manifest.json'));
  const archiveMap = gunzipSync(fs.readFileSync(path.join(output, 'assets/colonial/sitemap-' + bundles.sitemap + '.bin'))).toString();
  assert.ok(locations(archiveMap).every(link => new URL(link).origin === RECORDS_ORIGIN));
  const listed = new Set([...maps.flatMap(locations), ...locations(archiveMap)]);
  const duplicates = events.flatMap(event => event.duplicateEntries ?? []);
  for (const pathname of ['/', YEAR_DIRECTORY, ...YEARS.map(yearUrl), ...events.map(milestoneUrl),
    ...duplicates.map(milestoneUrl), ...duplicates.map(milestoneCitationUrl)]) {
    assert.ok(listed.has(canonical(pathname)), pathname);
  }
  assert.equal(read('robots.txt'), `Sitemap: ${canonical('/sitemap.xml')}\n`);
  assert.deepEqual(JSON.parse(read('assets/events.json')), events);
  for (const excluded of ['AGENTS.md', '.git', '.github', 'scripts', 'test']) {
    assert.ok(!fs.existsSync(path.join(output, excluded)), excluded);
  }
});

test('the shared renderer escapes record text and tolerates a cached record without an ID', () => {
  const record = {...events[0], title: 'Test </script> & "quoted"', sourceUrl: 'javascript:alert(1)'};
  assert.ok(eventCard(record).includes('Test &lt;/script&gt; &amp; &quot;quoted&quot;'));
  assert.doesNotMatch(eventCard(record), /<\/script>|javascript:/);
  assert.doesNotMatch(eventCard({...record, id: undefined}), /id="undefined"|\/milestone\/|Permanent link/);
  assert.doesNotMatch(eventCard({...record, id: '" onclick="alert(1)'}), /onclick|Permanent link/);
});
