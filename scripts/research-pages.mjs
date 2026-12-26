import {
  YEARS, esc, milestoneCitationUrl, milestoneUrl, validYear, yearUrl
} from '../yearly-index.js';
import {
  CATALOG_PAGE_SIZE, COVERAGE_URL, MAP_URL, SOURCES_URL, SOURCE_ID, SOURCE_STATUSES, areaAnchor,
  catalogIndexUrl, catalogRow, datasetUrl, hasHistoricalPublications, hasRegisterNotes, loadSnapshotParts, mapCoverageText, prepareSnapshots,
  researchYearUrl, reviewDateText, sourceRecordUrl, sourceYears, surveyId
} from '../research-index.js';
import {
  mapPreview, publicLink, referenceId, referenceList, renderDatasetData, researchNotes, uniqueReferences
} from './research-public-data.mjs';

const researchFiles = [
  'religion-data', 'historical-religion-data', 'state-year-research',
  'census-expanded-state-records', 'historical-gss-state-model', 'state-records-1975-2000',
  'modern-state-records', 'national-religion-data', 'modern-source-catalog',
  'survey-source-guide', 'yearly-religion-polls', 'research-gap-review'
];

const publicationTypes = {
  Book: 'Book',
  CreativeWork: 'Historical document',
  NewsArticle: 'Article',
  PublicationIssue: 'Periodical issue'
};

function sourceIdentity(url) {
  const address = new URL(url);
  address.hash = '';
  return address.href.replace(/\/(?=\?|$)/, '');
}

function historicalPublications(read) {
  const {records} = read('faith-modern-sources.json');
  keyed(records, 'historical publication');
  const urls = new Set();
  for (const record of records) {
    const {year, date, title, sourceUrl, repository, type} = record;
    const day = new Date(date);
    if (!Number.isInteger(year) || !hasHistoricalPublications(year) ||
        typeof date !== 'string' || !/^\d{4}(?:-\d{2}(?:-\d{2})?)?$/.test(date) ||
        !date.startsWith(String(year)) || !Number.isFinite(day.getTime()) ||
        !day.toISOString().startsWith(date) || !Object.hasOwn(publicationTypes, type) ||
        ![title, repository].every(value => typeof value === 'string' && value.trim()) ||
        !publicLink(sourceUrl) || urls.has(sourceIdentity(sourceUrl))) {
      throw new Error(`Invalid or duplicate historical publication: ${record.id}`);
    }
    urls.add(sourceIdentity(sourceUrl));
  }
  return records;
}

function keyed(items, label) {
  const result = new Map();
  for (const item of items) {
    if (typeof item.id !== 'string' || !SOURCE_ID.test(item.id) || result.has(item.id)) {
      throw new Error(`Invalid or duplicate ${label} ID: ${item.id}`);
    }
    result.set(item.id, item);
  }
  return result;
}

function byIndexedYear(items, yearsFor) {
  const result = new Map(YEARS.map(year => [year, []]));
  for (const item of items) {
    for (const year of new Set(yearsFor(item))) {
      if (validYear(year)) result.get(year).push(item);
    }
  }
  return result;
}

function groupPolls(pollsByYear) {
  const index = new Map();
  for (const [year, records] of Object.entries(pollsByYear)) {
    for (const record of records) {
      if (!index.has(record.id)) index.set(record.id, {id: record.id, title: record.title, variants: new Map(), years: []});
      const study = index.get(record.id);
      const {years, ...display} = record;
      const key = JSON.stringify(display);
      if (!study.variants.has(key)) study.variants.set(key, {record, years: []});
      study.variants.get(key).years.push(Number(year));
      study.years.push(Number(year), ...(years || []));
    }
  }
  for (const study of index.values()) study.years = [...new Set(study.years)].filter(validYear).sort((a, b) => a - b);
  return keyed(index.values(), 'poll');
}

function groupLeads(archiveLeads, reviewLeads) {
  const records = new Map();
  function add(url, title, note, years) {
    if (!publicLink(url)) return;
    if (!records.has(url)) records.set(url, {id: referenceId(url), title, url, notes: [], years: []});
    const record = records.get(url);
    record.notes.push(note);
    record.years.push(...years);
  }
  for (const lead of archiveLeads) add(lead.sourceUrl, lead.sourceLabel, lead.note, lead.years);
  for (const lead of reviewLeads) add(lead.url, lead.source, lead.status, [lead.year]);
  return [...records.values()];
}

export async function loadResearchPages(read) {
  const [modern, historical, archive, census, historicalModel, lateCentury, modernRecords,
    national, catalog, guide, polls, review] = researchFiles.map(file => read(`${file}.json`));
  await loadSnapshotParts(archive, 'state-year-research', read);
  await loadSnapshotParts(modernRecords, 'modern-state-records', read);
  const snapshots = prepareSnapshots([modern, historical, archive, census, historicalModel, lateCentury, modernRecords], national);
  const snapshotById = keyed(snapshots, 'dataset');
  for (const snapshot of snapshots) {
    if (!publicLink(snapshot.sourceUrl)) throw new Error(`No public HTTPS source for dataset: ${snapshot.id}`);
  }
  keyed(catalog.records, 'catalog source');
  const surveyRecords = guide.providers.flatMap(provider => provider.entries.map(entry => ({
    id: surveyId(provider.id, entry.year), provider, entry
  })));
  keyed(surveyRecords, 'survey guide');
  const pollsById = groupPolls(polls.years);
  const leads = groupLeads(archive.researchLeads, review.reviewedLeads);
  const publications = historicalPublications(read);
  const defaultMap = snapshotById.get('2024');
  if (!defaultMap) throw new Error('The default map source is missing.');
  return {
    catalog, guide, review, snapshots, snapshotById, defaultMap, surveyRecords, pollsById, leads, publications,
    publicationsByYear: byIndexedYear(publications, record => [record.year]),
    datasetsByYear: byIndexedYear(snapshots, sourceYears),
    catalogByYear: byIndexedYear(catalog.records, record => record.years),
    surveyByYear: byIndexedYear(surveyRecords, record => [record.entry.year]),
    pollsByYear: byIndexedYear(pollsById.values(), poll => poll.years),
    leadsByYear: byIndexedYear(leads, lead => lead.years)
  };
}

export function readResourceCards(markup) {
  const cards = [...markup.matchAll(/<a data-resource-id="([^"]+)" href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)].map(match => {
    const [, id, url, content] = match;
    const title = content.match(/<h3>([^<]+)<\/h3>/)?.[1].replace(/\s+↗$/, '');
    const description = content.match(/<p>([^<]+)<\/p>/)?.[1];
    if (!title || !description || !publicLink(url)) throw new Error(`Incomplete institutional source: ${id}`);
    return {id, url, title, description, content};
  });
  if (!cards.length) throw new Error('The institutional source list is empty.');
  keyed(cards, 'institutional source');
  return cards;
}

const resourceCards = cards => cards.map(card => `<a href="${sourceRecordUrl('resource', card.id)}">${card.content.replace(' ↗</h3>', ' <span aria-hidden="true">→</span></h3>')}</a>`).join('\n');

const originalNav = [
  [SOURCES_URL, 'Source Index'],
  [COVERAGE_URL, 'Browse research by year'],
  [catalogIndexUrl(), 'Complete research index']
];

function navigation(links, label = 'Research navigation') {
  return `<nav class="reading-navigation" aria-label="${esc(label)}">${links.map(([href, text]) => `<a href="${esc(href)}">${esc(text)}</a>`).join('\n')}</nav>`;
}

function linkList(links) {
  return `<ul class="research-link-list">${links.map(({href, text, detail}) =>
    `<li><a href="${esc(href)}">${esc(text)}</a>${detail ? ` <small>${esc(detail)}</small>` : ''}</li>`
  ).join('\n')}</ul>`;
}

function facts(records) {
  const fields = records.filter(([, value]) => value !== undefined && value !== null && value !== '');
  return fields.length ? `<dl class="research-facts">${fields.map(([label, value]) =>
    `<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`
  ).join('\n')}</dl>` : '';
}

function fieldCoverage(years) {
  const included = [...new Set(years)].filter(validYear).sort((a, b) => a - b);
  if (included.length === 1) return String(included[0]);
  if (included.length > 1 && included.at(-1) - included[0] + 1 === included.length) return `${included[0]}/${included.at(-1)}`;
  return included.length ? included.map(String) : undefined;
}

function yearNav(years) {
  const links = [...new Set(years)].filter(validYear).sort((a, b) => a - b).map(year => ({
    href: researchYearUrl(year), text: `${year} sources`
  }));
  return links.length ? `<section class="research-block"><h2>Years in the Source Index</h2>${linkList(links)}</section>` : '';
}

function cited(items) {
  return uniqueReferences(items).map(reference => ({
    '@type': 'CreativeWork', name: reference.label, url: reference.url
  }));
}

function sourceData(title, description, items, extra = {}) {
  return {'@type': 'CreativeWork', name: title, description, citation: cited(items), ...extra};
}

function collectionData(title, description, links, absolute) {
  return {
    '@type': 'CollectionPage', name: title, description,
    mainEntity: {
      '@type': 'ItemList', numberOfItems: links.length,
      // Link to each fully described entity instead of repeating the entire
      // source label on every regional and annual index in the JSON-LD.
      itemListElement: links.map(({href}, position) => ({
        '@type': 'ListItem', position: position + 1, item: {'@id': absolute(href)}
      }))
    }
  };
}

function recordPage(write, pathname, title, description, content, data, section = 'sources') {
  write({
    pathname, title: `${title} | Religion of America`, description, data, section,
    content: `${navigation(originalNav)}\n<article class="research-reading"><h1 class="reading-heading">${esc(title)}</h1>\n${content}</article>`
  });
}

export function staticResearchPanels(research, cards) {
  return {
    'map-reading': mapPreview(research.defaultMap),
    'source-count': `${research.catalog.records.length.toLocaleString('en-US')} source records`,
    'source-review-date': reviewDateText(research.catalog.reviewedDate),
    'source-rows': research.catalog.records.slice(0, 20).map(record => catalogRow(record)).join('\n'),
    resources: resourceCards(cards)
  };
}

function catalogPage(records, page, pageCount, reviewedDate) {
  const start = (page - 1) * CATALOG_PAGE_SIZE;
  const items = records.slice(start, start + CATALOG_PAGE_SIZE);
  const previous = page > 1 ? [[catalogIndexUrl(page - 1), 'Previous sources']] : [];
  const next = page < pageCount ? [[catalogIndexUrl(page + 1), 'Next sources']] : [];
  const pager = navigation([...previous, ...next], 'Research index pagination');
  return {items, content: `<p>Showing ${start + 1}–${start + items.length} of ${records.length.toLocaleString('en-US')} records.</p>
    ${pager}
    <div class="table-scroll" tabindex="0" role="region" aria-label="Research inventory">
      <table><caption>Research inventory · reviewed ${esc(reviewDateText(reviewedDate))}</caption>
        <thead><tr><th scope="col">Source</th><th scope="col">Data years</th><th scope="col">Status</th><th scope="col">Coverage, measure, and original sources</th></tr></thead>
        <tbody>${items.map(record => catalogRow(record)).join('\n')}</tbody>
      </table>
    </div>
    ${pager}`};
}

function datasetLinks(items) {
  return items.map(record => ({href: datasetUrl(record.id), text: record.label, detail: record.sourceLabel}));
}

function catalogLinks(items) {
  return items.map(record => ({href: sourceRecordUrl('catalog', record.id), text: record.title, detail: SOURCE_STATUSES[record.status]}));
}

function coveragePage(write, research, absolute) {
  const title = 'Research coverage by year';
  const description = 'Browse the historical publications, datasets, polls, and research leads indexed for each year.';
  const rows = YEARS.map(year => {
    const datasets = research.datasetsByYear.get(year).length;
    const polls = research.pollsByYear.get(year).length;
    const leads = research.leadsByYear.get(year).length;
    const publications = research.publicationsByYear.get(year).length;
    return `<tr><th scope="row"><a href="${researchYearUrl(year)}">${year}</a></th><td>${datasets ? 'Data added' : leads ? 'Source located' : 'No dataset added'}</td><td>${datasets}</td><td>${polls}</td><td>${leads}</td><td>${publications}</td></tr>`;
  }).join('\n');
  const content = `<p>${esc(description)}</p><p>The table describes coverage in this collection. A source can cover more than one year.</p>
    <p><a href="/assets/research-gap-review.csv">Download the state-by-year coverage review (CSV)</a> · <a href="/assets/research-gap-review.json">Coverage review (JSON)</a></p>
    <p><a href="/assets/faith-modern-sources.json">Download historical publications for 1914–1964 (JSON)</a></p>
    <div class="table-scroll" tabindex="0" role="region" aria-label="Coverage table"><table>
      <caption>Source coverage by year</caption>
      <thead><tr><th scope="col">Year</th><th scope="col">Map coverage</th><th scope="col">Datasets</th><th scope="col">Polls and historical studies</th><th scope="col">Research leads</th><th scope="col">Historical publications</th></tr></thead>
      <tbody>${rows}</tbody>
    </table></div>`;
  recordPage(write, COVERAGE_URL, title, description, content,
    collectionData(title, description, YEARS.map(year => ({href: researchYearUrl(year), text: `${year} sources`})), absolute));
}

function statePages(write, research, absolute) {
  const directory = '/map/states/';
  const states = [...research.review.stateLocators].sort((a, b) => a.name.localeCompare(b.name, 'en-US'));
  const pathname = state => `/map/state/${state.state.toLowerCase()}/`;
  const group = new Map(states.map(state => [state.state, []]));
  for (const snapshot of research.snapshots) {
    if (snapshot.regionType) continue;
    for (const [id, area] of Object.entries(snapshot.states || {})) {
      if (group.has(id) && !area.unavailable && Object.keys(area.categories || {}).length) group.get(id).push(snapshot);
    }
  }
  const title = 'Religion data by state or district';
  const description = 'Find the original studies that publish figures for each state or the District of Columbia.';
  const links = states.map(state => ({href: pathname(state), text: state.name}));
  recordPage(write, directory, title, description,
    `<p>${esc(description)}</p>${linkList(links)}`, collectionData(title, description, links, absolute), 'map');
  for (const state of states) {
    const name = `Religion data for ${state.name}`;
    const coverage = `Find the published study tables with a separate reporting row for ${state.name}.`;
    const items = group.get(state.state).sort((a, b) => b.year - a.year || a.label.localeCompare(b.label)).map(record => ({
      href: `${datasetUrl(record.id)}#${areaAnchor('state', state.state)}`, text: record.label, detail: record.sourceLabel
    }));
    const content = `${navigation([[directory, 'All states and districts'], [MAP_URL, 'Religion by State']], 'State data navigation')}
      <p>${esc(coverage)} For combined reporting areas, browse the study by year.</p>
      ${items.length ? linkList(items) : '<p>This collection has no standalone reporting row for this state or district.</p>'}`;
    recordPage(write, pathname(state), name, coverage, content, {
      ...collectionData(name, coverage, items, absolute),
      spatialCoverage: {'@type': 'AdministrativeArea', name: state.name}
    }, 'map');
  }
}

function yearSection(id, title, links, empty) {
  return `<section class="research-block" id="${id}"><h2>${title}</h2>${links.length ? linkList(links) : `<p>${empty}</p>`}</section>`;
}

function publicationDate(date) {
  if (date.length === 4) return date;
  return new Date(date).toLocaleDateString('en-US', {
    timeZone: 'UTC', month: 'long', year: 'numeric',
    ...(date.length === 10 ? {day: 'numeric'} : {})
  });
}

function archiveLinks(publications) {
  return publications.map(record => ({
    href: sourceRecordUrl('archive', record.id), text: record.title,
    detail: [publicationDate(record.date), record.repository].join(' · ')
  }));
}

function archiveSourcePage(write, record, absolute) {
  const {id, year, date, title, type, repository, publication, sourceUrl} = record;
  const description = `Source record for “${title}” in the ${year} Religion of America index.`;
  const references = [{label: `View “${title}” at ${repository}`, url: sourceUrl}];
  const document = type === 'CreativeWork';
  const content = facts([
    [document ? 'Document date' : 'Date published', publicationDate(date)], ['Source type', publicationTypes[type]],
    ['Publication', publication], ['Online collection', repository]
  ]) + referenceList(references, 'Original source') + yearNav([year]);
  const data = sourceData(title, description, references, {
    '@type': type, [document ? 'dateCreated' : 'datePublished']: date,
    ...(publication ? {isPartOf: {'@type': 'Periodical', name: publication}} : {})
  });
  recordPage(write, sourceRecordUrl('archive', id), title, description, content, data);
}

function sourceYearPage(write, year, research, events, absolute) {
  const title = `Religion sources for ${year}`;
  const publications = research.publicationsByYear.get(year);
  const description = publications.length
    ? `Browse historical publications, milestone citations, and related research indexed for ${year}.`
    : `Browse the datasets, studies, coverage notes, and milestone citations indexed for ${year}.`;
  const maps = datasetLinks(research.datasetsByYear.get(year));
  const polls = research.pollsByYear.get(year).map(record => ({href: sourceRecordUrl('poll', record.id), text: record.title}));
  const surveys = research.surveyByYear.get(year).map(({id, provider, entry}) => ({
    href: sourceRecordUrl('survey', id), text: `${provider.name} · ${entry.title}`, detail: entry.statusLabel
  }));
  const catalog = catalogLinks(research.catalogByYear.get(year));
  const leads = research.leadsByYear.get(year).map(record => ({href: sourceRecordUrl('lead', record.id), text: record.title}));
  const citations = events.map(event => ({href: milestoneCitationUrl(event), text: event.sourceLabel, detail: event.title}));
  let overview = '';
  if (publications.length) {
    const sourceCount = new Set([...publications, ...events].map(record => sourceIdentity(record.sourceUrl))).size;
    overview = `<p id="year-source-count">${sourceCount} distinct sources across the historical publications and milestone citations below.</p>
      ${navigation([['#publications', 'Historical publications'], ['#citations', 'Milestone citations']], 'On this source page')}`;
  }
  if (hasRegisterNotes(year) && year < 1700) {
    const registerNote = year >= 1594
      ? '<p>A single page of a church register can document several different baptisms, marriages or burials. Dates follow the cited editions. Indexers sometimes standardized names. Marriage banns record an intention to marry. An application or license alone cannot establish that a wedding took place.</p>' : '';
    overview += `<p>Records from New Spain and the Caribbean give context for religious life in the colonies. They include events outside the present-day United States. Surviving records favor institutions that kept written accounts. Entry counts cannot tell us how common a belief or practice was.</p>
      ${registerNote}<p>For archival files, the year follows the catalogue. Allegations in an Inquisition file are evidence of what officials or witnesses reported. They do not establish a person’s beliefs or guilt.</p>
      ${navigation([['#citations', 'Go to milestone citations']], 'On this source page')}`;
  } else if (hasRegisterNotes(year)) {
    overview += `<p>Each baptism or marriage in the index marks a separate event. A single page of a church register can document several of them. Names and dates follow the cited editions, which vary in spelling and calendar conventions.</p>
      <p>Church registers from New York and New England supply many of these entries. Their availability shapes the selection, so the counts cannot tell us how common a faith was.</p>
      ${navigation([['#citations', 'Go to milestone citations']], 'On this source page')}`;
  }
  const sections = [
    ...(publications.length ? [['publications', 'Historical publications', archiveLinks(publications)]] : []),
    ['datasets', 'State and regional datasets', maps, 'No verified dataset has been added for this year.'],
    ['polls', 'Polls and historical studies', polls, 'No study of this kind is indexed for this year.'],
    ['surveys', 'Survey program coverage', surveys, 'The survey program guide covers 2000 through 2026.'],
    ['catalog', 'Research catalog', catalog, 'No catalog record is indexed for this year.'],
    ['leads', 'Research leads and reviews', leads, 'No separate research lead is indexed for this year.'],
    ['citations', 'Milestone citations', citations, 'No milestone citation is indexed for this year.']
  ];
  const links = sections.flatMap(([, , items]) => items);
  const content = `${navigation([
    [yearUrl(year), `Yearly Index for ${year}`],
    ...[year - 1, year + 1].filter(validYear).map(neighbor => [researchYearUrl(neighbor), `Sources for ${neighbor}`])
  ], 'Adjacent years and milestones')}\n${overview}\n${sections.map(section => yearSection(...section)).join('\n')}`;
  recordPage(write, researchYearUrl(year), title, description, content,
    {...collectionData(title, description, links, absolute), temporalCoverage: String(year)});
}

function datasetPage(write, writeAttachment, snapshot, reviewLinks, absolute) {
  const pathname = datasetUrl(snapshot.id);
  const title = /^\d{4}(?:[–-]\d{2,4})?$/.test(snapshot.label)
    ? `${snapshot.sourceLabel} · ${snapshot.label}` : snapshot.label;
  const description = snapshot.measure;
  const {content: figures, csv, references} = renderDatasetData(snapshot);
  const timingNotes = [
    snapshot.coverageNotice, snapshot.geographyNote, snapshot.methodology, snapshot.detailNote,
    snapshot.sourceQualityNote, snapshot.coverageNote, snapshot.seriesBreakNote
  ];
  const content = `${facts([
    ['Source', snapshot.sourceLabel], ['Provider', snapshot.provider], ['Period', snapshot.period],
    ['Measure', snapshot.measure], ['Unit', snapshot.measureUnit || snapshot.unit],
    ['Coverage', mapCoverageText(snapshot)], ['Denominator', snapshot.denominatorLabel]
  ])}
  <section class="research-block"><h2>Coverage and methodology</h2>${researchNotes(timingNotes)}
    <p>Use the original source’s measure and period when comparing figures. A missing figure represents unavailable data in this collection.</p>
  </section>
  ${referenceList(references)}
  ${figures}
  ${reviewLinks.length ? `<section class="research-block"><h2>Related research records</h2>${linkList(reviewLinks)}</section>` : ''}
  ${yearNav(sourceYears(snapshot))}
  <p><a href="${MAP_URL}#map/${snapshot.id}/${encodeURIComponent(snapshot.defaultCategory || 'Christian')}/${encodeURIComponent(snapshot.preferredLocator || 'VA')}">Explore this source on the interactive map</a></p>`;
  if (csv) writeAttachment(`${pathname}data.csv`, csv);
  const data = sourceData(title, description, references, {
    '@type': 'Dataset',
    temporalCoverage: fieldCoverage(sourceYears(snapshot)),
    measurementTechnique: snapshot.methodology,
    ...(csv ? {distribution: {'@type': 'DataDownload', contentUrl: absolute(`${pathname}data.csv`), encodingFormat: 'text/csv'}} : {})
  });
  recordPage(write, pathname, title, description, content, data);
}

function catalogRecordPage(write, record, snapshot, absolute) {
  const title = record.title;
  const description = record.note || record.measure || `${record.family} source record.`;
  const categories = (record.categoryInventory || []).map(category => typeof category === 'string' ? category : category.label || category.name).filter(Boolean);
  const content = `${facts([
    ['Research program', record.family], ['Data years', record.years.join(', ')], ['Research status', SOURCE_STATUSES[record.status] || record.status],
    ['Coverage', record.geography], ['Measure', record.measure]
  ])}
  ${researchNotes([record.note])}
  ${snapshot ? `<p><a href="${datasetUrl(snapshot.id)}">Published data and methodology for ${esc(snapshot.label)}</a></p>` : ''}
  ${categories.length ? `<section class="research-block"><h2>Categories reviewed</h2><ul class="research-link-list">${categories.map(name => `<li>${esc(name)}</li>`).join('\n')}</ul></section>` : ''}
  ${referenceList(record.links)}${yearNav(record.years)}`;
  const data = sourceData(title, description, record.links, {
    temporalCoverage: fieldCoverage(record.years),
    ...(snapshot ? {about: {'@id': absolute(datasetUrl(snapshot.id))}} : {})
  });
  recordPage(write, sourceRecordUrl('catalog', record.id), title, description, content, data);
}

function pollPage(write, study, snapshotById, absolute) {
  const listed = [...study.variants.values()];
  const primary = listed[0].record;
  const references = listed.flatMap(({record}) => [{label: `${record.title} · original source`, url: record.url}, record.coverageSource]);
  const rendered = listed.map(({record, years}, index) => {
    const snapshot = snapshotById.get(record.mapId);
    const measures = record.figures || [];
    return `<section class="research-block" id="report-${index + 1}">
      <h2>${esc(listed.length === 1 ? 'Study details' : `Report indexed for ${years.join(', ')}`)}</h2>
      ${facts([
        ...(study.title === record.title ? [] : [['Study', record.title]]),
        ['Provider', record.provider], ['Period', record.period], ['Population', record.population], ['Measure', record.measure]
      ])}
      ${measures.length ? `<table><caption>Published figures</caption><thead><tr><th scope="col">Measure</th><th scope="col">Reported value</th></tr></thead><tbody>${measures.map(figure => `<tr><th scope="row">${esc(figure.label)}</th><td>${esc(figure.display)}</td></tr>`).join('\n')}</tbody></table>` : ''}
      ${researchNotes([record.note, record.mapNote])}
      ${snapshot ? `<p><a href="${datasetUrl(snapshot.id)}">${esc(record.mapLabel || 'Read the matching data record')}</a></p>` : ''}
    </section>`;
  }).join('\n');
  const related = [...new Set(listed.map(({record}) => record.mapId).filter(id => snapshotById.has(id)))];
  const data = sourceData(study.title, primary.measure, references, {
    temporalCoverage: fieldCoverage(study.years),
    ...(related.length ? {about: related.map(id => ({'@id': absolute(datasetUrl(id))}))} : {})
  });
  recordPage(write, sourceRecordUrl('poll', study.id), study.title, primary.measure,
    rendered + referenceList(references) + yearNav(study.years), data);
}

function surveyPage(write, record, snapshotById, absolute) {
  const {provider, entry} = record;
  const title = `${provider.name} · ${entry.year} survey coverage`;
  const description = entry.stateDataExplanation || entry.note || entry.title;
  const maps = (entry.mappedSourceIds || []).map(id => snapshotById.get(id)).filter(Boolean);
  const references = [...(entry.links || []), ...(entry.availabilityEvidenceLinks || [])];
  const content = `${facts([
    ['Study or reference', entry.title], ['Coverage status', entry.statusLabel],
    ['Fieldwork', entry.fieldwork], ['Observation years', (entry.observationYears || []).join(', ')],
    ['Publication year', entry.publicationYear], ['National comparison', entry.nationalReferenceStatus]
  ])}
  ${researchNotes([entry.note, entry.stateDataExplanation])}
  ${maps.length ? `<section class="research-block"><h2>Published data records</h2>${linkList(datasetLinks(maps))}</section>` : ''}
  ${referenceList(references)}
  ${yearNav([entry.year, ...(entry.observationYears || [])])}`;
  const data = sourceData(title, description, references, {
    temporalCoverage: fieldCoverage(entry.observationYears || []),
    ...(maps.length ? {about: maps.map(source => ({'@id': absolute(datasetUrl(source.id))}))} : {})
  });
  recordPage(write, sourceRecordUrl('survey', record.id), title, description, content, data);
}

function milestoneSourcePage(write, event, absolute) {
  const milestone = event.indexedMilestone ?? event;
  const references = [{label: event.sourceLabel, url: event.sourceUrl}];
  const content = `<p>Cited for <a href="${milestoneUrl(milestone)}">${esc(milestone.title)}</a> in the ${milestone.year} Yearly Index.</p>
    ${referenceList(references, 'Original citation')}
    ${yearNav([event.year])}`;
  const data = {
    '@type': 'CreativeWork', name: event.sourceLabel, temporalCoverage: String(milestone.year),
    citation: [{'@type': 'CreativeWork', url: event.sourceUrl}],
    about: {'@id': absolute(milestoneUrl(milestone))}
  };
  recordPage(write, milestoneCitationUrl(event), event.sourceLabel, null, content, data);
}

export function writeResearchPages({research, eventsByYear, duplicateEntries, cards, write, writeAttachment, absolute}) {
  coveragePage(write, research, absolute);
  statePages(write, research, absolute);
  const catalog = research.catalog.records;
  const pageCount = Math.ceil(catalog.length / CATALOG_PAGE_SIZE);
  for (let page = 1; page <= pageCount; page++) {
    const title = page === 1 ? 'Complete research index' : `Research index · page ${page}`;
    const description = 'Browse the full inventory of public survey, census, and historical research records.';
    const {content, items} = catalogPage(catalog, page, pageCount, research.catalog.reviewedDate);
    recordPage(write, catalogIndexUrl(page), title, description, content,
      collectionData(title, description, catalogLinks(items), absolute));
  }

  const catalogByDataset = Map.groupBy(catalog.filter(record => record.snapshotId), record => record.snapshotId);
  for (const snapshot of research.snapshots) {
    datasetPage(write, writeAttachment, snapshot, catalogLinks(catalogByDataset.get(snapshot.id) || []), absolute);
  }
  for (const record of catalog) catalogRecordPage(write, record, research.snapshotById.get(record.snapshotId), absolute);
  for (const study of research.pollsById.values()) pollPage(write, study, research.snapshotById, absolute);
  for (const survey of research.surveyRecords) surveyPage(write, survey, research.snapshotById, absolute);
  for (const publication of research.publications) archiveSourcePage(write, publication, absolute);

  for (const lead of research.leads) {
    const refs = [{label: lead.title, url: lead.url}];
    const content = researchNotes(lead.notes) + referenceList(refs) + yearNav(lead.years);
    recordPage(write, sourceRecordUrl('lead', lead.id), lead.title, lead.notes[0], content,
      sourceData(lead.title, lead.notes[0], refs));
  }
  for (const card of cards) {
    const refs = [{label: card.title, url: card.url}];
    const content = `<p>${esc(card.description)}</p>${referenceList(refs, 'Institution website')}`;
    recordPage(write, sourceRecordUrl('resource', card.id), card.title, card.description, content,
      sourceData(card.title, card.description, refs));
  }
  for (const [year, events] of eventsByYear) {
    sourceYearPage(write, year, research, events, absolute);
    for (const event of events) milestoneSourcePage(write, event, absolute);
  }
  for (const event of duplicateEntries) milestoneSourcePage(write, event, absolute);
}
