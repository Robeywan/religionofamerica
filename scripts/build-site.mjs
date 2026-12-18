import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {
  ERAS, FIRST_YEAR, LAST_YEAR, HOME_YEAR, YEARS, YEAR_DIRECTORY, MILESTONE_ID,
  clampYear, decadeFor, decadeLabel, entryCount, eraFor, eraLabel, eraLinks,
  esc, eventCard, milestoneUrl, nearbyCards, traditionName, validYear, yearHeading, yearLinks, yearUrl, yearWithNoEntries
} from '../yearly-index.js';

const root = fs.realpathSync(fileURLToPath(new URL('..', import.meta.url)));
const output = path.join(root, 'dist');
const origin = new URL(`https://${fs.readFileSync(path.join(root, 'CNAME'), 'utf8').trim()}`).origin;
const template = fs.readFileSync(path.join(root, 'index.html'), 'utf8').replace(/\r\n/g, '\n');
const events = JSON.parse(fs.readFileSync(path.join(root, 'assets/events.json'), 'utf8'));
const byYear = new Map(YEARS.map(year => [year, []]));
const eraCounts = new Map(ERAS.map(era => [era.start, 0]));
const identifiers = new Set();

for (const event of events) {
  if (!validYear(event.year) || typeof event.id !== 'string' || !MILESTONE_ID.test(event.id) || identifiers.has(event.id)) {
    throw new Error(`Invalid year or missing or duplicate permanent ID for ${event.title}. Run the ID assignment script for new entries.`);
  }
  if (!['title', 'tradition', 'summary', 'sourceLabel', 'sourceUrl'].every(key => typeof event[key] === 'string' && event[key].trim())) {
    throw new Error(`Incomplete public milestone: ${event.id}`);
  }
  if (new URL(event.sourceUrl).protocol !== 'https:') throw new Error(`An HTTPS citation is required for ${event.id}.`);
  identifiers.add(event.id);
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
  return replaceSlot(document, 'metadata', `<meta name="description" content="${esc(description)}">
  <title>${esc(title)}</title>
  <link rel="canonical" href="${esc(relativeUrl(pathname))}">
  <script type="application/ld+json">${structured(data)}</script>`);
}

function stepLink(id, label, arrow, year, className, selectYear = false) {
  const destination = validYear(year)
    ? `href="${yearUrl(year)}"${selectYear ? ` data-year="${year}"` : ''}`
    : 'aria-disabled="true"';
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

function yearPage(year, pathname) {
  const items = byYear.get(year);
  const title = pathname === '/' ? 'Religion of America' : `${yearHeading(year)} | Religion of America`;
  const description = `Explore ${entryCount(items.length)} for ${year} in the Religion of America historical index.`;
  let document = withMeta(template, title, description, pathname, {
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
        item: {'@id': relativeUrl(milestoneUrl(event)), name: event.title}
      }))
    }
  });
  document = replaceSlot(document, 'heading', yearHeading(year));
  document = replaceSlot(document, 'count', `${events.length} milestones · ${YEARS.length} years to explore`);
  document = replaceSlot(document, 'eras', eraLinks(year, eraCounts));
  document = replaceSlot(document, 'navigation', yearNavigation(year));
  return replaceSlot(document, 'results', `<div class="results-heading">
    <div><p id="result-kicker" class="eyebrow">${esc(eraLabel(year))}</p><h3 id="result-title">In ${year}</h3></div>
    <span id="result-count" class="quiet-label" aria-live="polite">${entryCount(items.length)}</span>
  </div>
  <button id="view-year-polls" class="text-button timeline-polls-link" type="button" hidden>Religion sources for this year</button>
  <div id="event-list">${items.length ? items.map(event => eventCard(event)).join('\n') : `<div class="empty-state"><h4>A year waiting to be explored.</h4><p>${esc(yearWithNoEntries(year))}</p><a href="${YEAR_DIRECTORY}">Browse all years</a></div>`}</div>
  <div id="nearby-section" class="nearby-section"><div class="small-heading"><h3>Continue the story</h3><span>Nearby milestones</span></div><div id="nearby-list" class="nearby-list">${nearbyCards(events, year)}</div></div>`);
}

const head = template.match(/<head>[\s\S]+?<\/head>/)?.[0].replace(/^\s*<script src=.+<\/script>\n/gm, '');
const header = template.match(/<header class="site-header">[\s\S]+?<\/header>/)?.[0]
  .replace(/    <button class="install-app-button"[\s\S]+?<\/button>\n/, '')
  .replace(/ aria-controls="[^"]+"/g, '')
  .replace(' aria-current="page"', '');
const footer = template.match(/<footer class="site-footer">[\s\S]+?<\/footer>/)?.[0];
if (!head || !header || !footer) throw new Error('The Yearly Index template is missing the shared site layout.');

function readingPage({title, description, pathname, data, content}) {
  return `<!doctype html>
<html lang="en">
${withMeta(head, title, description, pathname, data)}
<body>
<a class="skip-link" href="#main-content">Skip to main content</a>
${header}
<main id="main-content" class="explorer section-wrap" tabindex="-1">
${content}
</main>
${footer}
</body>
</html>
`;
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
  const content = `<nav class="reading-navigation" aria-label="Milestone navigation">
  <a href="${YEAR_DIRECTORY}">Browse all years</a>
  <a href="${yearUrl(event.year)}">All ${event.year} milestones</a>
</nav>
${eventCard(event, {standalone: true})}`;
  return readingPage({title, description: event.summary, pathname, data: {
    '@type': 'Article',
    '@id': relativeUrl(pathname),
    mainEntityOfPage: relativeUrl(pathname),
    headline: event.title,
    description: event.summary,
    temporalCoverage: String(event.year),
    about: {'@type': 'Thing', name: traditionName(event.tradition)},
    isPartOf: {'@id': relativeUrl(yearUrl(event.year))},
    citation: {'@type': 'CreativeWork', name: event.sourceLabel, url: event.sourceUrl}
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
  'manifest.webmanifest', 'styles.css', 'theme.css', 'sw.js', ...publicAssets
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
  fs.copyFileSync(input, destination);
}

function writePage(url, document) {
  const directory = path.join(output, url);
  fs.mkdirSync(directory, {recursive: true});
  fs.writeFileSync(path.join(directory, 'index.html'), document);
}

writePage('/', yearPage(HOME_YEAR, '/'));
writePage(YEAR_DIRECTORY, allYearsPage());
for (const year of YEARS) writePage(yearUrl(year), yearPage(year, yearUrl(year)));
for (const event of events) writePage(milestoneUrl(event), milestonePage(event));

const entries = ['/', YEAR_DIRECTORY, ...YEARS.map(yearUrl), ...events.map(milestoneUrl)];
fs.writeFileSync(path.join(output, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries.map(entry => `  <url><loc>${esc(relativeUrl(entry))}</loc></url>`).join('\n')}
</urlset>
`);
fs.writeFileSync(path.join(output, 'robots.txt'), `Sitemap: ${relativeUrl('/sitemap.xml')}\n`);
console.log(`Built ${YEARS.length} year pages and ${events.length} permanent milestone pages.`);
