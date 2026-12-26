import {createHash} from 'node:crypto';
import {esc} from '../yearly-index.js';
import {
  areaAnchor, datasetUrl, isHistoricalMap, modelIntervalText, reportedCountText, reportedValue
} from '../research-index.js';

export function publicLink(url) {
  try {
    const address = new URL(url);
    return address.protocol === 'https:' && !address.username && !address.password;
  } catch {
    return false;
  }
}

export function referenceId(url) {
  return createHash('sha256').update(url).digest('hex').slice(0, 20);
}

export function uniqueReferences(items) {
  const references = new Map();
  for (const {url, label} of items.filter(Boolean)) {
    if (publicLink(url) && !references.has(url)) references.set(url, {url, label: label || new URL(url).hostname});
  }
  return [...references.values()];
}

export function referenceList(items, title = 'Original sources and supporting references') {
  const references = uniqueReferences(items);
  if (!references.length) return '';
  return `<section class="research-block" aria-labelledby="references-heading">
    <h2 id="references-heading">${esc(title)}</h2>
    <ul class="research-link-list">${references.map(({label, url}) =>
      `<li id="ref-${referenceId(url)}"><a href="${esc(url)}">${esc(label)}</a> <a class="reference-link" href="#ref-${referenceId(url)}" aria-label="${references.length === 1 ? 'Permanent link to this citation' : 'Permanent link for ' + esc(label)}">#</a></li>`
    ).join('\n')}</ul>
  </section>`;
}

function notes(values) {
  return [...new Set(values.filter(value => typeof value === 'string' && value.trim()).map(value => value.trim()))];
}

export function researchNotes(values) {
  return notes(values).map(note => `<p>${esc(note)}</p>`).join('\n');
}

function labeled(label, url) {
  return url ? {label, url} : null;
}

export function snapshotReferences(snapshot) {
  return uniqueReferences([
    labeled(snapshot.sourceLabel || 'Original source', snapshot.sourceUrl),
    labeled('Original publication', snapshot.originalStudyUrl || snapshot.originalSourceUrl),
    labeled('Methodology', snapshot.methodologyUrl),
    labeled('Population denominator', snapshot.populationSourceUrl),
    labeled('Source-quality review', snapshot.sourceQualityUrl || snapshot.definitionContextUrl),
    ...(snapshot.sourceQualitySources || []),
    ...(snapshot.qualitySources || []),
    labeled('Comparison source', snapshot.national?.sourceUrl),
    labeled('National source-quality review', snapshot.national?.sourceQualityUrl)
  ]);
}

function areaRows(snapshot, area, {comparison = false} = {}) {
  if (area.unavailable) return [];
  const ordered = new Set([...(snapshot.categoryOrder || []), ...Object.keys(area.categories || {})]);
  return [...ordered].flatMap(key => {
    const category = area.categories?.[key];
    if (!category) return [];
    const original = category.sourceUrl || area.sourceUrl;
    const label = category.label || snapshot.categoryLabels?.[key] || key;
    return [{
      label,
      value: reportedValue(category, snapshot),
      count: isHistoricalMap(snapshot) && !category.unavailable ? reportedCountText(category) : '—',
      denominator: isHistoricalMap(snapshot) && typeof area.denominator === 'number'
        ? area.denominator.toLocaleString('en-US') : '—',
      interval: modelIntervalText(category),
      note: notes([category.note, category.unavailableReason, category.qualityNote]).join(' '),
      source: publicLink(original) ? original : comparison ? '' : snapshot.sourceUrl
    }];
  });
}

function areaInfo(area, type, id, snapshot) {
  return {
    id: areaAnchor(type, id),
    label: area.name || id,
    rows: areaRows(snapshot, area),
    notes: notes([
      typeof area.sampleSize === 'number' ? `Sample size ${area.sampleSize.toLocaleString('en-US')}` : '',
      typeof area.marginOfError === 'number' ? `Sample margin ±${area.marginOfError} percentage points` : '',
      area.note, area.geographyNote, area.qualityNote
    ]),
    references: uniqueReferences([
      labeled(`Original results for ${area.name || id}`, area.sourceUrl),
      labeled(`Source-quality review for ${area.name || id}`, area.sourceQualityUrl),
      labeled(`Population denominator for ${area.name || id}`, area.populationSourceUrl)
    ])
  };
}

function publicAreas(snapshot) {
  const areas = [];
  if (!snapshot.regionType) {
    for (const [id, area] of Object.entries(snapshot.states || {})) areas.push(areaInfo(area, 'state', id, snapshot));
  }
  for (const [index, area] of (snapshot.sourceGroupRecords || []).entries()) {
    areas.push(areaInfo(area, 'region', area.id || String(index + 1), snapshot));
  }
  return areas.sort((a, b) => a.label.localeCompare(b.label, 'en-US'));
}

function dataTable(groups, snapshot, includeCounts, caption, labelId) {
  const values = groups.flatMap(group => group.rows);
  const includeNotes = values.some(row => row.note || row.interval || row.source !== snapshot.sourceUrl);
  const label = snapshot.regionType || 'Reporting area';
  const measure = snapshot.categoryControlLabel || 'Category or measure';
  return `<div class="table-scroll research-data-table" tabindex="0" role="region" aria-labelledby="${labelId}">
    <table><caption>${esc(caption)}</caption>
    <thead><tr><th scope="col">${esc(label)}</th><th scope="col">${esc(measure)}</th><th scope="col">Reported value</th>${includeCounts ? `<th scope="col">${esc(snapshot.countColumnLabel || 'Reported count')}</th><th scope="col">${esc(snapshot.denominatorLabel || 'Denominator')}</th>` : ''}${includeNotes ? '<th scope="col">Notes and evidence</th>' : ''}</tr></thead>
    ${groups.map(group => {
      const firstSource = group.rows[0]?.source;
      const sharedSource = group.rows.length > 1 && firstSource && firstSource !== snapshot.sourceUrl
        && group.rows.every(row => row.source === firstSource) ? firstSource : null;
      const groupNotes = group.notes.length ? `<small>${esc(group.notes.join(' · '))}</small>` : '';
      const groupEvidence = sharedSource
        ? `<small><a href="${esc(sharedSource)}" aria-label="Original evidence for ${esc(group.label)}">Evidence</a></small>`
        : '';
      const groupHeading = `<th scope="rowgroup" rowspan="${group.rows.length}">${esc(group.label)}${groupNotes}${groupEvidence}</th>`;
      const rows = group.rows.map((row, index) => {
        const sourceLink = !sharedSource && row.source && row.source !== snapshot.sourceUrl
          ? ` <a href="${esc(row.source)}" aria-label="Original evidence for ${esc(row.label)} in ${esc(group.label)}">Evidence</a>`
          : '';
        return `<tr>${index === 0 ? groupHeading : ''}<th scope="row">${esc(row.label)}</th><td>${esc(row.value)}</td>${includeCounts ? `<td>${esc(row.count)}</td><td>${esc(row.denominator)}</td>` : ''}${includeNotes ? `<td>${esc([row.interval, row.note].filter(Boolean).join(' · '))}${sourceLink}</td>` : ''}</tr>`;
      }).join('\n');
      return `<tbody id="${group.id}">${rows}</tbody>`;
    }).join('\n')}
    </table>
  </div>`;
}

function csvValue(value) {
  const text = String(value ?? '');
  const safe = /^[\s]*[=+\-@]/.test(text) && !/^-?\d+(?:\.\d+)?%?$/.test(text) ? `'${text}` : text;
  return /[",\n\r]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

function researchCsv(groups, snapshot) {
  const lines = ['area_id,area,category,reported_value,reported_count,denominator,uncertainty,notes,original_source'];
  for (const group of groups) {
    for (const row of group.rows) {
      lines.push([group.id, group.label, row.label, row.value, row.count, row.denominator, row.interval,
        row.note, row.source === snapshot.sourceUrl ? '' : row.source].map(csvValue).join(','));
    }
  }
  return `${lines.join('\n')}\n`;
}

export function renderDatasetData(snapshot) {
  const areas = publicAreas(snapshot);
  const reported = areas.filter(area => area.rows.length);
  const unavailable = areas.filter(area => !area.rows.length);
  const national = snapshot.national ? {
    id: 'area-comparison',
    label: snapshot.nationalComparisonLabel || 'United States',
    rows: areaRows(snapshot, snapshot.national, {comparison: true}),
    notes: notes([snapshot.national.note])
  } : null;
  const comparison = national?.rows.length ? [national] : [];
  const includeCounts = isHistoricalMap(snapshot);
  const notices = Object.keys({...snapshot.categoryParents, ...snapshot.categoryNotices});
  const csv = reported.length || comparison.length ? researchCsv([...reported, ...comparison], snapshot) : null;
  const comparisonNotes = notes([snapshot.nationalUnavailableReason, snapshot.nationalAvailabilityNote]);
  const extraReferences = reported.flatMap(area => area.references).filter(reference => reference.url !== snapshot.sourceUrl);
  const content = `<section class="research-block" id="results">
    <h2 id="results-heading">Reported figures</h2>
    ${csv ? `<p><a href="${datasetUrl(snapshot.id)}data.csv" download>Download the reported figures (CSV)</a></p><p>The CSV uses the source cited on this page when the original-source field is blank.</p>` : ''}
    ${reported.length ? dataTable(reported, snapshot, includeCounts, snapshot.measure, 'results-heading') : '<p>This record has no published figures in the collection.</p>'}
    ${unavailable.length ? `<p><strong>Listed without figures:</strong> ${esc(unavailable.map(area => area.label).join(', '))}.</p>${researchNotes(unavailable.flatMap(area => area.notes))}` : ''}
  </section>
  <section class="research-block">
    <h2 id="comparison-heading">${esc(snapshot.nationalComparisonLabel || 'National comparison')}</h2>
    ${comparison.length ? dataTable(comparison, snapshot, includeCounts, `Comparison · ${snapshot.measure}`, 'comparison-heading')
      : comparisonNotes.length ? '' : '<p>A comparable figure is currently unavailable in this collection.</p>'}
    ${researchNotes(comparisonNotes)}
  </section>
  ${notices.length ? `<section class="research-block" aria-labelledby="definitions-heading"><h2 id="definitions-heading">Category definitions</h2><dl class="research-facts">${notices.map(key => `<div><dt>${esc(snapshot.categoryLabels?.[key] || key)}</dt><dd>${snapshot.categoryParents?.[key] ? `Part of ${esc(snapshot.categoryLabels?.[snapshot.categoryParents[key]] || snapshot.categoryParents[key])}. ` : ''}${esc(snapshot.categoryNotices?.[key])}</dd></div>`).join('\n')}</dl></section>` : ''}`;
  return {content, csv, references: uniqueReferences([...snapshotReferences(snapshot), ...extraReferences])};
}

export function mapPreview(snapshot) {
  const selected = snapshot.defaultCategory || 'Christian';
  const caption = `${snapshot.categoryLabels?.[selected] || selected} · ${snapshot.label}`;
  const content = Object.values(snapshot.states).sort((a, b) => a.name.localeCompare(b.name, 'en-US')).map(area =>
    `<tr><th scope="row">${esc(area.name)}</th><td>${esc(reportedValue(area.categories?.[selected], snapshot))}</td></tr>`
  ).join('\n');
  return `<section class="research-block">
    <h2 id="map-preview-title">${esc(snapshot.sourceLabel)}</h2>
    <p>${esc(snapshot.period)} · ${esc(snapshot.measure)}</p>
    <div class="table-scroll research-data-table" tabindex="0" role="region" aria-labelledby="map-preview-title"><table>
      <caption>${esc(caption)}</caption>
      <thead><tr><th scope="col">State or district</th><th scope="col">Reported measure</th></tr></thead>
      <tbody>${content}</tbody>
    </table></div>
    <p><a href="${datasetUrl(snapshot.id)}">Read all categories, coverage notes, and the original citation</a></p>
  </section>`;
}
