import {esc, external} from './yearly-index.js';

export const MAP_URL = '/map/';
export const SOURCES_URL = '/sources/';
export const ABOUT_URL = '/about/';
export const COVERAGE_URL = '/sources/coverage/';
export const CATALOG_PAGE_SIZE = 50;
export const SOURCE_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const SOURCE_STATUSES = {
  added: 'New map data',
  'already-covered': 'On the map',
  'source-located': 'Source located',
  held: 'Not imported',
  'no-release-verified': 'Release unverified',
  'review-needed': 'Review pending'
};

export const catalogIndexUrl = (page = 1) => `/sources/catalog/${page > 1 ? `${page}/` : ''}`;
export const researchYearUrl = year => `/sources/year/${year}/`;
export const sourceRecordUrl = (kind, id) => `/source/${kind}/${encodeURIComponent(id)}/`;
export const hasHistoricalPublications = year => year >= 1914 && year <= 1964;
export const hasRegisterNotes = year => year >= 1700 && year <= 1775;
export const datasetUrl = id => sourceRecordUrl('dataset', id);
export const surveyId = (provider, year) => `${provider}-${year}`;
export const areaAnchor = (type, id) => `area-${type}-${encodeURIComponent(id).toLowerCase()}`;
export const sourceYears = snapshot => snapshot.coverageYears || [snapshot.year || Number(snapshot.id)].filter(Number.isFinite);
export const mapKind = snapshot => snapshot?.kind || 'survey';
export const isHistoricalMap = snapshot => Boolean(snapshot && mapKind(snapshot) !== 'survey');
export const mapRecords = snapshot => snapshot?.regionType ? snapshot.sourceGroupRecords || [] : Object.values(snapshot?.states || {});
export const reportedValue = (category, snapshot) => category?.display || snapshot?.missingLabel || 'Not reported';

export function reviewDateText(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return '';
  const date = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(date.valueOf())) return '';
  return new Intl.DateTimeFormat('en-US', {dateStyle: 'long', timeZone: 'UTC'}).format(date);
}

export function mapCoverageText(snapshot) {
  const count = mapRecords(snapshot).filter(record => !record.unavailable && Object.keys(record.categories || {}).length).length;
  if (snapshot?.regionType) return `${count} ${snapshot.regionType}${count === 1 ? '' : 's'}`;
  return `${count} state or regional records`;
}

export function reportedCountText(category) {
  if (category?.countQualifier && category.display) return category.display;
  const count = typeof category?.count === 'number'
    ? category.count
    : category?.sourceCountOnly ? category.sourceReportedCount : undefined;
  return typeof count === 'number' ? count.toLocaleString('en-US') : '—';
}

export function modelIntervalText(category) {
  return category?.modelInterval?.display ? `95% model interval ${category.modelInterval.display}` : '';
}

export function catalogRow(record, {interactive = false} = {}) {
  const sourcePath = sourceRecordUrl('catalog', record.id);
  const label = SOURCE_STATUSES[record.status] || record.status;
  const mapLink = record.snapshotId
    ? `<a class="text-button" href="${datasetUrl(record.snapshotId)}"${interactive ? ` data-map-source="${esc(record.snapshotId)}"` : ''}>${interactive ? 'Explore map' : 'View data table'} <span aria-hidden="true">→</span></a>`
    : '';
  const categories = record.categoryInventory || [];
  const inventory = interactive && categories.length
    ? `<details><summary>Browse ${categories.length} source categories</summary><p>${categories.map(category => esc(typeof category === 'string' ? category : category.name)).join(' · ')}</p></details>`
    : '';
  return `<tr>
    <th scope="row"><a href="${sourcePath}">${esc(record.title)}</a><small>${esc(record.family)}</small>${mapLink}</th>
    <td>${esc(record.years.length ? record.years.join(', ') : 'Series review')}</td>
    <td><span class="research-tag ${esc(record.status)}">${esc(label)}</span></td>
    <td>${esc(record.geography || 'See original source')}<small>${esc(record.measure || '')}</small>
      ${record.note ? `<p>${esc(record.note)}</p>` : ''}
      ${inventory}
      ${record.links.map(link => `<a href="${external(link.url)}" target="_blank" rel="noopener noreferrer">${esc(link.label)} <span aria-hidden="true">↗</span></a>`).join(' · ')}
    </td>
  </tr>`;
}

function restoreSnapshotStrings(value, strings) {
  if (value === null || typeof value !== 'object') return value;
  if (Object.prototype.hasOwnProperty.call(value, '$string')) {
    const index = value.$string;
    if (!Number.isInteger(index) || Object.keys(value).length !== 1 || typeof strings[index] !== 'string') {
      throw new Error('Invalid state-record string reference');
    }
    return strings[index];
  }
  for (const key of Object.keys(value)) value[key] = restoreSnapshotStrings(value[key], strings);
  return value;
}

// Each tagged array holds a literal list (0), a row of a known shape (>0),
// or a single reference into the repeated-string table (<0).
function restoreSnapshotTables({schema, tokens, data}) {
  if (!Array.isArray(schema) || !schema.every(keys => Array.isArray(keys)
      && keys.every(key => typeof key === 'string') && new Set(keys).size === keys.length)
      || !Array.isArray(tokens) || !tokens.every(token => typeof token === 'string')) {
    throw new Error('Invalid state-record tables');
  }
  function decode(row) {
    if (row === null || typeof row !== 'object') return row;
    if (!Array.isArray(row) || !Number.isSafeInteger(row[0])) throw new Error('Invalid state-record row');
    const tag = row[0];
    if (tag === 0) return row.slice(1).map(decode);
    if (tag < 0) {
      if (row.length !== 1 || -tag > tokens.length) throw new Error('Invalid state-record string reference');
      return tokens[-tag - 1];
    }
    const keys = schema[tag - 1];
    if (!keys || keys.length !== row.length - 1) throw new Error('Invalid state-record fields');
    return Object.fromEntries(keys.map((key, i) => [key, decode(row[i + 1])]));
  }
  return decode(data);
}

export function decodeResearchData(part) {
  if (part?.encoding === 'snapshot-tables-v2') {
    part = restoreSnapshotTables(part);
  } else if (part?.encoding === 'snapshot-strings-v1') {
    if (!Array.isArray(part.strings)) throw new Error('Invalid state-record string table');
    part = restoreSnapshotStrings(part.data, part.strings);
  } else if (part?.encoding !== undefined) {
    throw new Error('Unknown state-record encoding');
  }
  return part;
}

export function decodeSnapshotPart(encoded) {
  const part = decodeResearchData(encoded);
  if (!Array.isArray(part?.snapshots)) throw new Error('Invalid state-record data part');
  return part;
}

export async function loadSnapshotParts(recordSet, fileStem, read) {
  if (!recordSet.snapshotFiles?.length) return;
  const partName = new RegExp(`^${fileStem}-part-\\d+\\.json$`);
  const parts = await Promise.all(recordSet.snapshotFiles.map(async file => {
    if (!partName.test(file)) throw new Error('Invalid state-record data part');
    return decodeSnapshotPart(await read(file)).snapshots;
  }));
  const complete = [...recordSet.snapshots, ...parts.flat()];
  if (complete.length !== recordSet.snapshotCount) throw new Error('Incomplete state-record data');
  recordSet.snapshots = complete;
}

export function prepareSnapshots(recordSets, national) {
  return recordSets.flatMap(recordSet => recordSet.snapshots).map(snapshot => {
    snapshot.national = national.sources[snapshot.id] || snapshot.national;
    snapshot.year ??= Number(snapshot.id);
    snapshot.coverageYears ??= snapshot.id === '2024' ? [2023, 2024] : [snapshot.year];
    if (!isHistoricalMap(snapshot)) snapshot.provider ??= 'Pew Research Center';
    snapshot.seriesId ??= mapKind(snapshot) === 'adherents' ? 'religion-census-adherents' : snapshot.provider || snapshot.sourceLabel;
    return snapshot;
  });
}
