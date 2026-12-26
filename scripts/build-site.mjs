import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {gzipSync} from 'node:zlib';
import {
  ERAS, FIRST_YEAR, LAST_YEAR, HOME_YEAR, YEARS, YEAR_DIRECTORY, MILESTONE_ID, RECORDS_ORIGIN,
  clampYear, decadeFor, decadeLabel, entryCount, eraFor, eraLabel, eraLinks,
  esc, eventCard, milestoneCitationUrl, milestoneUrl, nearbyCards, traditionName, validYear, yearHeading, yearLinks, yearUrl, yearWithNoEntries
} from '../yearly-index.js';
import {ABOUT_URL, COVERAGE_URL, MAP_URL, SOURCES_URL, datasetUrl, decodeSnapshotPart, hasHistoricalPublications, hasRegisterNotes, researchYearUrl} from '../research-index.js';
import {encodeResearchData, encodeSnapshotPart, researchTables} from './compact-snapshots.mjs';
import {loadResearchPages, readResourceCards, staticResearchPanels, writeResearchPages} from './research-pages.mjs';

const root = fs.realpathSync(fileURLToPath(new URL('..', import.meta.url)));
const output = path.join(root, 'dist');
const origin = new URL(`https://${fs.readFileSync(path.join(root, 'CNAME'), 'utf8').trim()}`).origin;
const rawTemplate = fs.readFileSync(path.join(root, 'index.html'), 'utf8').replace(/\r\n/g, '\n');
const readAsset = file => JSON.parse(fs.readFileSync(path.join(root, 'assets', file), 'utf8'));
const compactAssets = new Set(['assets/faith-modern-sources.json', 'assets/survey-source-guide.json']);
const events = readAsset('events.json');
const duplicateEntries = events.flatMap(indexedMilestone =>
  (indexedMilestone.duplicateEntries ?? []).map(entry => ({...entry, indexedMilestone}))
);
const research = await loadResearchPages(readAsset);
const cards = readResourceCards(rawTemplate);
const panels = staticResearchPanels(research, cards);
const template = replaceSlot(rawTemplate, 'resources', panels.resources);
const byYear = new Map(YEARS.map(year => [year, []]));
const eraCounts = new Map(ERAS.map(era => [era.start, 0]));
const identifiers = new Set();

for (const event of [...events, ...duplicateEntries]) {
  if (!validYear(event.year) || typeof event.id !== 'string' || !MILESTONE_ID.test(event.id) || identifiers.has(event.id)) {
    throw new Error(`Invalid year or missing or duplicate permanent ID for ${event.title}. Run the ID assignment script for new entries.`);
  }
  if (!['title', 'tradition', 'summary', 'sourceLabel', 'sourceUrl'].every(key => typeof event[key] === 'string' && event[key].trim())) {
    throw new Error(`Incomplete public milestone: ${event.id}`);
  }
  if (event.tradition.length > 100 || /[\r\n{}<>]/.test(event.tradition)) {
    throw new Error(`Invalid public tradition label for ${event.id}.`);
  }
  if (new URL(event.sourceUrl).protocol !== 'https:') throw new Error(`An HTTPS citation is required for ${event.id}.`);
  identifiers.add(event.id);
  if (event.indexedMilestone) {
    if (event.year !== event.indexedMilestone.year) throw new Error(`Duplicate entry has a different year: ${event.id}`);
    continue;
  }
  byYear.get(event.year).push(event);
  const era = eraFor(event.year);
  eraCounts.set(era.start, eraCounts.get(era.start) + 1);
}
const availableYears = new Set(YEARS.filter(year => byYear.get(year).length));
const relativeUrl = pathname => new URL(pathname, origin).href;
const structured = data => JSON.stringify({'@context': 'https://schema.org', ...data}).replaceAll('<', '\\u003c');

function replaceSlot(document, slot, content) {
  const start = `<!-- yearly:${slot}:start -->`;
  const end = `<!-- yearly:${slot}:end -->`;
  const first = document.indexOf(start);
  const last = document.indexOf(end);
  if (first < 0 || last < first || document.indexOf(start, first + start.length) >= 0) {
    throw new Error(`Missing or repeated yearly template slot: ${slot}`);
  }
  return document.slice(0, first) + content + document.slice(last + end.length);
}

function withMeta(document, title, description, pathname, data) {
  const snippet = description ? `<meta name="description" content="${esc(description)}">` : '';
  return replaceSlot(document, 'metadata', `${snippet}
  <title>${esc(title)}</title>
  <link rel="canonical" href="${esc(relativeUrl(pathname))}">
  <script type="application/ld+json">${structured({'@id': relativeUrl(pathname), ...data})}</script>`);
}

function markNavigation(document, view) {
  return document.replace(/<a class="nav-link(?: active)?"[^>]+>/g, anchor => {
    const active = anchor.includes(`data-view="${view}"`);
    return anchor.replace(/class="nav-link(?: active)?"/, `class="nav-link${active ? ' active' : ''}"`)
      .replace(/ aria-current="page"/, '').replace(/>$/, active ? ' aria-current="page">' : '>');
  });
}

function initialPanel(document, id, visible) {
  const opening = new RegExp(`<(?:div|section) id="${id}"[^>]*>`);
  if (!opening.test(document)) throw new Error(`Missing site panel: ${id}`);
  return document.replace(opening, element => element.replace(/ hidden(?=>)/, '').replace(/>$/, visible ? '>' : ' hidden>'));
}

function fillResearchPanels(document, view) {
  for (const name of ['map-reading', 'source-count', 'source-review-date', 'source-rows']) {
    const section = name === 'map-reading' ? 'map' : 'sources';
    document = replaceSlot(document, name, view === section ? panels[name] : '');
  }
  return document;
}

function stepLink(id, label, arrow, year, className, selectYear = false) {
  const destination = validYear(year)
    ? `href="${yearUrl(year)}"${selectYear ? ` data-year="${year}"` : ''}`
    : 'role="link" aria-disabled="true"';
  return `<a id="${id}" class="${className}" ${destination} aria-label="${label}">${arrow}</a>`;
}

function yearNavigation(year) {
  const decade = decadeFor(year);
  return `<div class="year-browser">
    <div class="year-top">
      <a href="${YEAR_DIRECTORY}" class="year-directory-link">Browse all years</a>
      <div class="year-controls">
        ${stepLink('previous-year', 'Previous year', '←', year - 1, 'icon-button', true)}
        <span id="index-static-year" class="year-display">${year}</span>
        <select id="year-select" aria-label="Select a year" hidden></select>
        ${stepLink('next-year', 'Next year', '→', year + 1, 'icon-button', true)}
      </div>
      <button id="show-highlights" class="text-button" type="button" hidden>View all highlights <span aria-hidden="true">↗</span></button>
    </div>
    <div class="decade-top">
      ${stepLink('previous-decade', 'Previous decade', '←', decade > decadeFor(FIRST_YEAR) ? clampYear(decade - 10) : null, 'text-button')}
      <span id="decade-label">${decadeLabel(decade)}</span>
      ${stepLink('next-decade', 'Next decade', '→', decade + 10, 'text-button')}
    </div>
    <nav id="year-grid" class="year-grid" aria-label="Select a year in this decade">${yearLinks(year, decade, availableYears)}</nav>
    <div class="year-key"><span><i aria-hidden="true"></i> Entry available</span><span>All years are selectable</span></div>
  </div>`;
}

function fillTimeline(document, year, heading = yearHeading(year)) {
  const items = byYear.get(year);
  const historical = hasHistoricalPublications(year) || hasRegisterNotes(year);
  const researchUrl = researchYearUrl(year);
  document = replaceSlot(document, 'heading', heading);
  document = replaceSlot(document, 'count', `${events.length} milestones · ${YEARS.length} years to explore`);
  document = replaceSlot(document, 'eras', eraLinks(year, eraCounts));
  document = replaceSlot(document, 'navigation', yearNavigation(year));
  return replaceSlot(document, 'results', `<div class="results-heading">
    <div><p id="result-kicker" class="eyebrow">${esc(eraLabel(year))}</p><h3 id="result-title">In ${year}</h3></div>
    <span id="result-count" class="quiet-label" aria-live="polite">${entryCount(items.length)}</span>
  </div>
  <div class="timeline-source-links">
    <a id="view-year-sources" class="text-button timeline-polls-link" href="${researchUrl}"${historical ? '' : ' hidden'}>Religion sources for ${year}</a>
    <a id="view-year-polls" class="text-button timeline-polls-link" href="${researchUrl}"${historical ? ' hidden' : ''}>Religion ${historical ? 'polls' : 'sources'} for ${year}</a>
  </div>
  <div id="event-list">${items.length ? items.map(event => eventCard(event).replace(/>\s*\n\s*</g, '><')).join('') : `<div class="empty-state"><h4>A year waiting to be explored.</h4><p>${esc(yearWithNoEntries(year))}</p><a href="${YEAR_DIRECTORY}">Browse all years</a></div>`}</div>
  <div id="nearby-section" class="nearby-section"><div class="small-heading"><h3>Continue the story</h3><span>Nearby milestones</span></div><div id="nearby-list" class="nearby-list">${nearbyCards(events, year)}</div></div>`);
}

function yearPage(year, pathname) {
  const items = byYear.get(year);
  const title = pathname === '/' ? 'American Religious History' : `${yearHeading(year)} | Religion of America`;
  const pageTemplate = pathname === '/' ? template
    .replace('class="brand"', 'class="brand home-title"')
    .replace('aria-label="Religion of America home"', `aria-label="${title} home"`)
    .replace('<span>Religion of America</span>', `<span>${title}</span>`) : template;
  const description = `Explore ${entryCount(items.length)} for ${year} in the Religion of America historical index.`;
  const document = withMeta(pageTemplate, title, description, pathname, {
    '@type': 'CollectionPage',
    '@id': relativeUrl(pathname),
    name: title,
    description,
    temporalCoverage: String(year),
    mainEntity: {
      '@type': 'ItemList',
      numberOfItems: items.length,
      itemListElement: items.map((event, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        item: {'@id': relativeUrl(milestoneUrl(event))}
      }))
    }
  });
  return fillResearchPanels(fillTimeline(document, year), 'timeline');
}

function sectionPage({view, pathname, heading, description, type, mainEntity}) {
  let document = withMeta(template, `${heading} | Religion of America`, description, pathname, {
    '@type': type, name: heading, description, mainEntity
  });
  document = fillTimeline(document, HOME_YEAR, heading);
  document = fillResearchPanels(document, view);
  document = initialPanel(document, 'timeline-panel', false);
  document = initialPanel(document, 'explore', view === 'map');
  for (const [name, id] of [['map', 'map-panel'], ['about', 'about'], ['sources', 'sources']]) {
    document = initialPanel(document, id, name === view);
  }
  return markNavigation(document, view);
}

const head = template.match(/<head>[\s\S]+?<\/head>/)?.[0].replace(/^\s*<script src=.+<\/script>\n/gm, '');
// On static reading pages the same four decorative symbols would otherwise
// be repeated in over 100,000 documents. Render them from the shared CSS.
const iconRules = [];
const sprite = fs.readFileSync(path.join(root, 'assets/navigation-icons.svg'), 'utf8');
const header = template.match(/<header class="site-header">[\s\S]+?<\/header>/)?.[0]
  .replace(/    <button class="install-app-button"[\s\S]+?<\/button>\n/, '')
  .replace(/ (?:aria-controls|id)="[^"]+"/g, '')
  .replace(/\s*<svg aria-hidden="true"[^>]*><use href="\/assets\/navigation-icons\.svg#([a-z]+)"\/><\/svg>\s*/g, (_, name) => {
    const symbol = sprite.match(new RegExp('<symbol id="' + name + '" viewBox="0 0 24 24">([\\s\\S]+?)</symbol>'));
    if (!symbol) throw new Error('Missing navigation symbol: ' + name);
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="black" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + symbol[1] + '</svg>';
    const href = {timeline: YEAR_DIRECTORY, map: MAP_URL, about: ABOUT_URL, sources: SOURCES_URL}[name];
    if (!href) throw new Error('Missing navigation destination: ' + name);
    iconRules.push(`.site-header nav a[href="${href}"]::before { --icon: url("data:image/svg+xml,${encodeURIComponent(svg)}"); }`);
    return '';
  });
if (iconRules.length !== 4) throw new Error('Incomplete reading navigation icons');
const originalStyles = [
  fs.readFileSync(path.join(root, 'styles.css'), 'utf8'),
  '.site-header nav a::before { content: ""; display: block; background: currentColor; -webkit-mask: var(--icon) center / contain no-repeat; mask: var(--icon) center / contain no-repeat; }',
  ...iconRules,
  fs.readFileSync(path.join(root, 'theme.css'), 'utf8').replaceAll('.site-header nav svg', '.site-header nav a::before')
].join('\n');
const footer = template.match(/<footer class="site-footer">[\s\S]+?<\/footer>/)?.[0];
if (!head || !header || !footer) throw new Error('The Yearly Index template is missing the shared site layout.');

// These fixed class names occur on over 100,000 script-free pages. Emit the
// same styles with short aliases, retaining the original selectors for older
// offline documents. No event text, URLs, IDs or JSON-LD pass through the map.
const aliases = new Map(Object.entries({
  'nav-link': 'n', brand: 'b', 'site-footer': 'f', 'backdrop-credit': 'c',
  'footer-top': 't', 'footer-brand': 'l', 'reading-navigation': 'r',
  'research-reading': 's', 'research-link-list': 'u', 'reference-link': 'k',
  'event-links': 'e', 'event-body': 'd', 'event-meta': 'm', 'event-year': 'w',
  'tradition-tag': 'g', explorer: 'x', 'section-wrap': 'y', 'research-block': 'q'
}));
const readingStyles = originalStyles.replace(/\.([a-z][a-z0-9-]*)\b/g,
  (selector, name) => aliases.has(name) ? ':is(' + selector + ',.' + aliases.get(name) + ')' : selector);
function compactLayout(markup) {
  return markup.replace(/ class="([a-z0-9 -]+)"/g, (attr, names) =>
    ' class="' + names.split(' ').map(name => aliases.get(name) ?? name).join(' ') + '"')
    .replace(/ (aria-current|aria-hidden|charset|class|content|height|name|rel|target|width)="([a-zA-Z0-9_#-]+)"/g, ' $1=$2');
}

function compactReadingContent(content) {
  // Only shorten attributes in the generated opening tags. Omit optional
  // end tags at specified HTML boundaries, keeping headers and values intact.
  return content
    .replace(/<([a-z][a-z0-9]*) class="([a-z0-9-]+)"/g, (attr, tag, name) =>
      aliases.has(name) && (name !== 'research-block' || content.includes('Original citation'))
        ? '<' + tag + ' class=' + aliases.get(name) : attr)
    .replace(/<th scope="row">/g, '<th scope=row>')
    .replace(/<span aria-hidden="true">/g, '<span aria-hidden=true>')
    .replace(/<\/(?:li|dt|tr)>|<\/th>(?=<td)|<\/p>(?=<\/(?:article|section|div)>|<p>|<section )/g, '');
}
const readingHead = compactLayout(head.replace(' type="image/svg+xml"', '').replace('</head>', '')
  .replace(/<link rel="stylesheet" href="\/styles.css[^"]*">\s*<link rel="stylesheet" href="\/theme.css[^"]*">/,
    '<link rel="stylesheet" href="/reading.css?v=260">'));
// Link the full photograph credit, source and license on the About page.
const readingFooter = compactLayout(footer.replace(/<p class="backdrop-credit"[^>]*>.*?<\/p>/,
  '<p class="backdrop-credit"><a href="/about/#photo">Backdrop by Donatas Dabravolskas · CC BY-SA 4.0</a></p>'));
const readingHeaders = new Map();

function readingPage({title, description, pathname, data, content, section = 'timeline'}) {
  if (!readingHeaders.has(section)) {
    const navigation = markNavigation(header, section).replace(/ data-view="[^"]+"/g, '').replace(/\s+<\/a>/g, '</a>');
    readingHeaders.set(section, compactLayout(navigation));
  }
  const metadata = withMeta(readingHead, title, data.description === description ? null : description, pathname, data)
    .replace(/>\s+(?=<)/g, '>');
  return `<!doctype html>
<html lang="en">
${metadata}
<body>
<a class="skip-link" href="#main-content">Skip to main content</a>
${readingHeaders.get(section)}
<main id="main-content" class="x y" tabindex=-1>
${compactReadingContent(content)}
</main>
${readingFooter}`.replace(/^ +(?=<)|^ *\n/gm, '').replace(/>[\t ]*\r?\n\s*(?=<)/g, '>');
}

function allYearsPage() {
  const title = 'Browse all years | Religion of America';
  const description = `Browse every year in the Religion of America historical index from ${FIRST_YEAR} through ${LAST_YEAR}.`;
  const content = `<h1 class="reading-heading">Browse all years</h1>
${ERAS.map(era => `<section class="year-directory" aria-labelledby="era-${era.start}">
  <h2 id="era-${era.start}">${esc(era.name)} <span class="quiet-label">${era.start}–${era.end}</span></h2>
  <ul class="year-grid">${YEARS.filter(year => year >= era.start && year <= era.end)
    .map(year => `<li><a class="year-cell${availableYears.has(year) ? ' has-event' : ''}" href="${yearUrl(year)}">${year}</a></li>`).join('')}</ul>
</section>`).join('\n')}`;
  return readingPage({title, description, pathname: YEAR_DIRECTORY, data: {
    '@type': 'CollectionPage',
    '@id': relativeUrl(YEAR_DIRECTORY),
    name: title,
    description,
    mainEntity: {
      '@type': 'ItemList',
      numberOfItems: YEARS.length,
      itemListElement: YEARS.map((year, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        item: {'@id': relativeUrl(yearUrl(year)), name: String(year)}
      }))
    }
  }, content});
}

function milestonePage(event) {
  const pathname = milestoneUrl(event);
  const title = `${event.title} | Religion of America`;
  const indexed = event.indexedMilestone;
  const sources = new Map([[event.sourceUrl, event]]);
  for (const duplicate of event.duplicateEntries ?? []) {
    if (!sources.has(duplicate.sourceUrl)) sources.set(duplicate.sourceUrl, duplicate);
  }
  const entries = [...sources.values()];
  const citations = entries.map(entry => ({
    '@type': 'CreativeWork', '@id': relativeUrl(milestoneCitationUrl(entry)), name: entry.sourceLabel, url: entry.sourceUrl
  }));
  const relatedLinks = indexed
    ? `<a href="${milestoneUrl(indexed)}">Yearly Index entry for this event</a>`
    : entries.slice(1).map(entry =>
      `<a href="${milestoneCitationUrl(entry)}">Additional citation from ${esc(entry.sourceLabel)}</a>`
    ).join('\n');
  const content = `<nav class="reading-navigation" aria-label="Milestone navigation">
  <a href="${YEAR_DIRECTORY}">Browse all years</a>
  <a href="${yearUrl(event.year)}">All ${event.year} milestones</a>
</nav>
${eventCard(event, {standalone: true})}
${relatedLinks ? `<nav class="reading-navigation" aria-label="Related records">${relatedLinks}</nav>` : ''}`;
  return readingPage({title, description: event.summary, pathname, data: {
    '@type': 'Article',
    '@id': relativeUrl(pathname),
    headline: event.title,
    description: event.summary,
    temporalCoverage: String(event.year),
    about: {'@type': 'Thing', name: traditionName(event.tradition)},
    isPartOf: {'@id': relativeUrl(yearUrl(event.year))},
    citation: citations.length === 1 ? citations[0] : citations
  }, content});
}

if (fs.existsSync(output)) {
  const existing = fs.realpathSync(output);
  if (path.relative(root, existing) !== 'dist' || fs.lstatSync(output).isSymbolicLink()) {
    throw new Error('The build directory resolves outside the expected repository path.');
  }
  fs.rmSync(output, {recursive: true});
}
fs.mkdirSync(output);

const publicAssets = execFileSync('git', ['ls-files', '-z', '--', 'assets'], {cwd: root, encoding: 'utf8'}).split('\0').filter(Boolean);
const publicFiles = [
  '.nojekyll', 'CNAME', 'app.js', 'offline-research.js', 'yearly-index.js',
  'research-index.js', 'manifest.webmanifest', 'styles.css', 'theme.css', 'sw.js', ...publicAssets
];
for (const file of publicFiles) {
  const input = path.join(root, file);
  const resolved = fs.realpathSync(input);
  const location = path.relative(root, resolved);
  if (location.startsWith('..') || path.isAbsolute(location) || fs.lstatSync(input).isSymbolicLink()) {
    throw new Error(`A public asset points outside the repository: ${file}`);
  }
  const destination = path.join(output, file);
  fs.mkdirSync(path.dirname(destination), {recursive: true});
  if (file === 'assets/events.json') {
    fs.writeFileSync(destination, JSON.stringify(events));
  } else if (researchTables.has(path.basename(file))) {
    fs.writeFileSync(destination, JSON.stringify(encodeResearchData(readAsset(path.basename(file)))));
  } else if (/^assets\/(?:modern-state-records|state-year-research)-part-\d+\.json$/.test(file)) {
    const records = decodeSnapshotPart(readAsset(path.basename(file)));
    fs.writeFileSync(destination, JSON.stringify(encodeSnapshotPart(records)));
  } else if (compactAssets.has(file)) {
    fs.writeFileSync(destination, JSON.stringify(readAsset(path.basename(file))));
  } else {
    fs.copyFileSync(input, destination);
  }
}

const entries = new Set();
const archive = new Map();

function writePage(url, document) {
  if (entries.has(url)) throw new Error(`Duplicate public page: ${url}`);
  const parsed = new URL(url, origin);
  if (![RECORDS_ORIGIN, origin].includes(parsed.origin)) throw new Error('Unexpected page origin: ' + url);
  const directory = path.join(output, parsed.pathname);
  fs.mkdirSync(directory, {recursive: true});
  const publicHtml = document.replace(/<!-- yearly:[a-z-]+:(?:start|end) -->/g, '');
  fs.writeFileSync(path.join(directory, 'index.html'), publicHtml);
  entries.add(url);
  if (parsed.origin === RECORDS_ORIGIN) {
    const year = parsed.pathname.match(/^\/(?:milestone|source\/citation)\/cb(1[56]\d\d)-[a-f0-9]{14}\/$/)?.[1];
    if (!year) throw new Error('Unexpected archive URL: ' + url);
    if (!archive.has(year)) archive.set(year, {});
    archive.get(year)[parsed.pathname] = publicHtml;
  }
}

function writeAttachment(url, contents) {
  const filename = path.join(output, url);
  fs.mkdirSync(path.dirname(filename), {recursive: true});
  fs.writeFileSync(filename, contents);
}

writeAttachment('/reading.css', readingStyles);
writePage('/', yearPage(HOME_YEAR, '/'));
writePage(YEAR_DIRECTORY, allYearsPage());
for (const year of YEARS) writePage(yearUrl(year), yearPage(year, yearUrl(year)));
for (const event of [...events, ...duplicateEntries]) writePage(milestoneUrl(event), milestonePage(event));
writePage(MAP_URL, sectionPage({
  view: 'map', pathname: MAP_URL, heading: 'Religion by State', type: 'CollectionPage',
  description: 'Read religious affiliation, census counts, and historical studies by published reporting area.',
  mainEntity: {'@id': relativeUrl(datasetUrl(research.defaultMap.id))}
}));
writePage(SOURCES_URL, sectionPage({
  view: 'sources', pathname: SOURCES_URL, heading: 'Source Index', type: 'CollectionPage',
  description: 'Browse the full inventory of surveys, censuses, and citations with their original studies and review status.',
  mainEntity: {'@id': relativeUrl(COVERAGE_URL)}
}));
writePage(ABOUT_URL, sectionPage({
  view: 'about', pathname: ABOUT_URL, heading: 'About the Project', type: 'AboutPage',
  description: 'Learn about the scope and historical sources of the Religion of America project.'
}));
writeResearchPages({
  research, cards, eventsByYear: byYear, duplicateEntries, absolute: relativeUrl, writeAttachment,
  write: page => writePage(page.pathname, readingPage(page))
});

const sitemapNamespace = 'http://www.sitemaps.org/schemas/sitemap/0.9';
const sitemapLimit = 50_000;
function sitemapXml(type, entryTag, paths) {
  return `<?xml version="1.0" encoding="UTF-8"?>\n<${type} xmlns="${sitemapNamespace}">\n${paths.map(entry =>
    `  <${entryTag}><loc>${esc(relativeUrl(entry))}</loc></${entryTag}>`
  ).join('\n')}\n</${type}>\n`;
}

const paths = [...entries].filter(entry => entry.startsWith('/'));
const recordUrls = [...entries].filter(entry => entry.startsWith(RECORDS_ORIGIN + '/'));
if (recordUrls.length + paths.length !== entries.size || recordUrls.length > sitemapLimit) {
  throw new Error('Check the two sitemap inventories before release');
}
// The archive reads these immutable, content-addressed public bundles after
// the tested build goes live. Keep the full HTML in dist for the release checks.
const bundles = {};
function publishBundle(key, text) {
  const bytes = gzipSync(text, {level: 9});
  const digest = createHash('sha256').update(bytes).digest('hex');
  if (bytes.length > 2_000_000 || Buffer.byteLength(text) > 8_000_000) throw new Error('Split archive bundle ' + key);
  writeAttachment(`/assets/colonial/${key}-${digest}.bin`, bytes);
  bundles[key] = digest;
}
for (const [year, pages] of archive) publishBundle(year, JSON.stringify(pages));
publishBundle('sitemap', sitemapXml('urlset', 'url', recordUrls));
writeAttachment('/assets/colonial/manifest.json', JSON.stringify({origin: RECORDS_ORIGIN, bundles}));
if (paths.length <= sitemapLimit) {
  writeAttachment('/sitemap.xml', sitemapXml('urlset', 'url', paths));
} else {
  const maps = [];
  for (let index = 0; index < paths.length; index += sitemapLimit) {
    const filename = `/sitemap-${maps.length + 1}.xml`;
    writeAttachment(filename, sitemapXml('urlset', 'url', paths.slice(index, index + sitemapLimit)));
    maps.push(filename);
  }
  writeAttachment('/sitemap.xml', sitemapXml('sitemapindex', 'sitemap', maps));
}
fs.writeFileSync(path.join(output, 'robots.txt'), `Sitemap: ${relativeUrl('/sitemap.xml')}\n`);
console.log(`Built ${entries.size} public pages with ${YEARS.length} years, ${events.length} milestones, and ${research.snapshots.length} research datasets.`);
