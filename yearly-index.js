export const ERAS = [
  {name: 'Colonial beginnings', start: 1521, end: 1699},
  {name: 'Awakening & revolution', start: 1700, end: 1775},
  {name: 'A new nation', start: 1776, end: 1849},
  {name: 'Expansion & change', start: 1850, end: 1913},
  {name: 'Faith in modern America', start: 1914, end: 1964},
  {name: 'A changing landscape', start: 1965, end: 2026}
];

export const FIRST_YEAR = ERAS[0].start;
export const LAST_YEAR = ERAS.at(-1).end;
export const HOME_YEAR = 1565;
export const YEARS = Array.from({length: LAST_YEAR - FIRST_YEAR + 1}, (_, index) => FIRST_YEAR + index);
export const YEAR_DIRECTORY = '/year/';
export const MILESTONE_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const esc = value => String(value ?? '').replace(/[&<>"']/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[character]));
export const external = url => /^https:\/\//.test(url) ? esc(url) : '#';
export const traditionName = tradition => tradition === 'Other traditions' ? 'Religious landscape' : tradition;
export const yearHeading = year => `Religion in ${year}`;
export const yearUrl = year => `${YEAR_DIRECTORY}${year}/`;
// Publication location is fixed by the permanent ID, even if a date is corrected.
export const RECORDS_ORIGIN = 'https://records.religionofamerica.org';
const recordHost = id => /^cb1[56]\d\d-[a-f0-9]{14}$/.test(id) ? RECORDS_ORIGIN : '';
export const milestoneUrl = event => `${recordHost(event.id)}/milestone/${event.id}/`;
export const milestoneCitationUrl = event => `${recordHost(event.id)}/source/citation/${event.id}/`;
export const validYear = year => Number.isInteger(year) && year >= FIRST_YEAR && year <= LAST_YEAR;
export const clampYear = year => Math.max(FIRST_YEAR, Math.min(LAST_YEAR, Number(year)));
export const decadeFor = year => Math.floor(year / 10) * 10;
export const eraFor = year => ERAS.find(era => year >= era.start && year <= era.end);
export const eraLabel = year => {
  const era = eraFor(year);
  return `${era.name.toUpperCase()} · ${era.start}–${era.end}`;
};
export const decadeLabel = decade => `${Math.max(decade, FIRST_YEAR)}–${Math.min(decade + 9, LAST_YEAR)}`;
export const entryCount = count => `${count} ${count === 1 ? 'entry' : 'entries'}`;

export function yearFromPath(pathname) {
  const match = /^\/year\/(\d{4})(?:\/(?:index\.html)?)?$/.exec(pathname);
  const year = Number(match?.[1]);
  return validYear(year) ? year : null;
}

export function tag(tradition) {
  return `<span class="tradition-tag" data-tradition="${esc(tradition)}">${esc(traditionName(tradition))}</span>`;
}

export function eraLinks(year, counts) {
  return ERAS.map(era => {
    const selected = era === eraFor(year);
    return `<a class="era-button${selected ? ' active' : ''}" href="${yearUrl(era.start)}" data-era="${era.start}"${selected ? ' aria-current="true"' : ''}>
      <span class="era-name">${esc(era.name)}</span>
      <span class="era-years">
        <span>${era.start}–${era.end}</span>
        <span class="era-count"><span>${counts.get(era.start) ?? 0}</span> <span class="era-count-label">milestones</span></span>
      </span>
    </a>`;
  }).join('');
}

export function yearLinks(year, decade, availableYears) {
  return Array.from({length: 10}, (_, index) => decade + index).map(value => {
    if (!validYear(value)) return `<span class="year-cell unavailable-year" aria-hidden="true">${value}</span>`;
    const selected = value === year;
    const available = availableYears.has(value);
    return `<a class="year-cell${selected ? ' selected' : ''}${available ? ' has-event' : ''}" href="${yearUrl(value)}" data-year="${value}"${selected ? ' aria-current="page"' : ''} aria-label="${value}${available ? ', entry available' : ''}">${value}</a>`;
  }).join('');
}

export function eventCard(event, {standalone = false} = {}) {
  const heading = standalone ? 'h1' : 'h4';
  const title = esc(event.title);
  const id = typeof event.id === 'string' && MILESTONE_ID.test(event.id) ? event.id : null;
  return `<article class="event-card"${id ? ` id="${id}"` : ''}>
    <div class="event-year"><time datetime="${event.year}">${event.year}</time></div>
    <div class="event-body">
      <div class="event-meta">${tag(event.tradition)}<span>Historical milestone</span></div>
      <${heading} class="event-title">${title}</${heading}>
      <p>${esc(event.summary)}</p>
      <div class="event-links">
        <a class="event-source" href="${external(event.sourceUrl)}" target="_blank" rel="noopener noreferrer">${esc(event.sourceLabel)} <span aria-hidden="true">↗</span></a>
        ${!standalone && id ? `<a class="event-source" href="${milestoneUrl(event)}" aria-label="Permanent link for ${title}">Permanent link</a>` : ''}
        ${id ? `<a class="event-source" href="${milestoneCitationUrl(event)}"${standalone ? '' : ` aria-label="Source record for ${title}"`}>Source record</a>` : ''}
      </div>
    </div>
  </article>`;
}

export function nearbyCards(events, year) {
  const firstByYear = new Map();
  for (const event of events) {
    if (event.year !== year && !firstByYear.has(event.year)) firstByYear.set(event.year, event);
  }
  return [...firstByYear.values()]
    .sort((a, b) => Math.abs(a.year - year) - Math.abs(b.year - year) || a.year - b.year)
    .slice(0, 3)
    .sort((a, b) => a.year - b.year)
    .map(event => `<a class="nearby-card" href="${yearUrl(event.year)}" data-year="${event.year}">
      <span class="nearby-year">${event.year}</span><h4>${esc(event.title)}</h4>${tag(event.tradition)}
    </a>`).join('');
}

export function yearWithNoEntries(year) {
  return `No entry has been added for ${year} yet. The index can grow as more sources are verified.`;
}
