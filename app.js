'use strict';
const $ = id => document.getElementById(id);
const ERAS = [
  {name:'Colonial beginnings',start:1521,end:1699},
  {name:'Awakening & revolution',start:1700,end:1775},
  {name:'A new nation',start:1776,end:1849},
  {name:'Expansion & change',start:1850,end:1913},
  {name:'Faith in modern America',start:1914,end:1964},
  {name:'A changing landscape',start:1965,end:2026}
];
const HOME_YEAR = 1565;
const state = {year:HOME_YEAR,decade:Math.floor(HOME_YEAR / 10) * 10,tradition:'all',search:'',highlights:false,view:'timeline',mapState:'VA',reportingRegion:null,mapReligion:'Christian',mapPeriod:'2024',mapYear:2024};
let surveyGuide={startYear:2000,endYear:2026,providers:[]};
let pollsByYear = null;
let renderedPollYear = null;
let events=[],snapshots=[],shapes=[],labels=[],researchLeads=[],modernCatalog={records:[]},modernCatalogPage=0;
let researchRequest;
const RESEARCH_FILES = [
  'religion-data.json', 'us-states.json', 'us-state-labels.json', 'historical-religion-data.json',
  'state-year-research.json', 'historical-gss-state-model.json', 'state-records-1975-2000.json',
  'national-religion-data.json', 'modern-state-records.json', 'modern-source-catalog.json',
  'survey-source-guide.json', 'census-expanded-state-records.json',
];
const POLL_FILE = 'yearly-religion-polls.json';
const esc = s => String(s ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const external = url => /^https:\/\//.test(url) ? esc(url) : '#';
const traditionName = t => t === 'Other traditions' ? 'Religious landscape' : t;
const tag = t => `<span class="tradition-tag" data-tradition="${esc(t)}">${esc(traditionName(t))}</span>`;
const additionalQualityLinks = (items,primary) => [...new Map((items||[]).filter(x=>x?.url&&x.url!==primary).map(x=>[x.url,x])).values()].map(x=>`<p><a href="${external(x.url)}" target="_blank" rel="noopener noreferrer">${esc(x.label||'Additional source-quality review')} ↗</a></p>`).join('');
const VIEW_PANELS = {timeline: 'timeline-panel', map: 'map-panel', sources: 'sources', about: 'about'};

function showView(view) {
  state.view = view;
  $('explore').hidden = view !== 'map' && view !== 'timeline';
  for (const [name, id] of Object.entries(VIEW_PANELS)) $(id).hidden = name !== view;
  document.querySelectorAll('.nav-link').forEach(link => {
    const active = link.dataset.view === view;
    link.classList.toggle('active', active);
    if (active) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
}

function viewHash(view) {
  if (view === 'timeline') return `#year/${state.year}`;
  if (view !== 'map') return '#' + view;
  const snapshot = mapSnapshot();
  const year = snapshot && state.mapYear !== snapshot.year ? '/' + state.mapYear : '';
  const geography = snapshot?.reportingRegionsOnly ? selectedMapArea(snapshot).id : state.mapState;
  return `#map/${state.mapPeriod}/${encodeURIComponent(state.mapReligion)}/${geography}${year}`;
}

function updateHash(addHistory = false) {
  const hash = viewHash(state.view);
  if (hash !== location.hash) {
    if (addHistory) history.pushState(null, '', hash);
    else history.replaceState(null, '', hash);
  }
  $('timeline-nav').href = viewHash('timeline');
  $('map-nav').href = viewHash('map');
}

function selectView(view, addHistory = false) {
  showView(view);
  updateHash(addHistory);
  return showResearchView();
}

function restoreLocation(fragment) {
  const [route, period, encodedReligion, region, year] = fragment.split('/');
  const view = {'': 'timeline', '#year': 'timeline', '#map': 'map', '#explore': 'map', '#sources': 'sources', '#about': 'about'}[route];
  if (!view) return;
  showView(view);
  if (view === 'timeline') {
    if (!route) state.year = HOME_YEAR;
    else if (/^\d{4}$/.test(period)) state.year = Math.max(1521, Math.min(2026, Number(period)));
    state.decade = Math.floor(state.year / 10) * 10;
  }
  if (route !== '#map' || !snapshots.length) return;

  const snapshot = snapshots.find(record => record.id === period);
  if (snapshot) {
    state.mapPeriod = snapshot.id;
    state.mapYear = sourceYears(snapshot).includes(Number(year)) ? Number(year) : snapshot.year;
  } else if (/^year-\d{4}$/.test(period) || period === 'historical') {
    state.mapYear = period === 'historical' ? 2026 : Math.max(1521, Math.min(2026, Number(period.slice(5))));
    const choices = sourcesForYear(state.mapYear);
    state.mapPeriod = (choices.find(record => record.provider === 'PRRI') || choices[0])?.id || 'year-' + state.mapYear;
  }
  try {
    const religion = decodeURIComponent(encodedReligion || '');
    if (mapCategories(mapSnapshot()).includes(religion)) state.mapReligion = religion;
  } catch {
    // A malformed fragment leaves the current tradition selected.
  }
  const selected = mapSnapshot();
  if (selected?.reportingRegionsOnly) {
    state.reportingRegion = selected.sourceGroupRecords.some(area => area.id === region) ? region : null;
  } else if (shapes.some(shape => shape.abbr === region)) {
    state.mapState = region;
  } else if (selected?.preferredLocator) {
    state.mapState = selected.preferredLocator;
  }
}

function setYear(year){
  state.year=Math.max(1521,Math.min(2026,Number(year)));
  state.decade=Math.floor(state.year/10)*10;
  state.highlights=false;state.search='';$('history-search').value='';
  renderIndex();updateHash();
}
function matchingEvents(){return events.filter(e=>(state.tradition==='all'||e.tradition===state.tradition)&&(!state.search||`${e.year} ${e.title} ${e.summary} ${e.tradition}`.toLowerCase().includes(state.search.toLowerCase())));}
function eventCard(e){return `<article class="event-card"><div class="event-year">${e.year}</div><div class="event-body"><div class="event-meta">${tag(e.tradition)}<span>Historical milestone</span></div><h4>${esc(e.title)}</h4><p>${esc(e.summary)}</p><a class="event-source" href="${external(e.sourceUrl)}" target="_blank" rel="noopener noreferrer">${esc(e.sourceLabel)} <span aria-hidden="true">↗</span></a></div></article>`;}
function renderIndex(){
  const focused=document.activeElement;
  const restoreFocus=focused?.dataset?.year?`#timeline-panel [data-year="${focused.dataset.year}"]`:focused?.dataset?.era?`[data-era="${focused.dataset.era}"]`:null;
  $('year-select').value=state.year;
  $('previous-year').disabled=state.year===1521;$('next-year').disabled=state.year===2026;
  $('previous-decade').disabled=state.decade<=1520;$('next-decade').disabled=state.decade>=2020;
  const matches=matchingEvents();
  const era=ERAS.find(x=>state.year>=x.start&&state.year<=x.end);
  $('era-list').innerHTML=ERAS.map(e=>{
    const milestoneCount=events.filter(event=>event.year>=e.start&&event.year<=e.end).length;
    return `<button class="era-button ${e===era?'active':''}" data-era="${e.start}" aria-pressed="${e===era}">
      <span class="era-name">${esc(e.name)}</span>
      <span class="era-years">
        <span>${e.start}–${e.end}</span>
        <span class="era-count"><span>${milestoneCount}</span> <span class="era-count-label">milestones</span></span>
      </span>
    </button>`;
  }).join('');
  $('decade-label').textContent=`${Math.max(state.decade,1521)}–${Math.min(state.decade+9,2026)}`;
  $('year-grid').innerHTML=Array.from({length:10},(_,i)=>state.decade+i).map(y=>`<button class="year-cell ${y===state.year?'selected':''} ${matches.some(e=>e.year===y)?'has-event':''}" data-year="${y}" ${y<1521||y>2026?'disabled':''} aria-label="${y}${matches.some(e=>e.year===y)?', entry available':''}" aria-pressed="${y===state.year}">${y}</button>`).join('');
  const results=state.highlights||state.search?matches:matches.filter(e=>e.year===state.year);
  $('result-kicker').textContent=state.search?'ACROSS ALL YEARS':state.highlights?'1521–2026':`${era.name.toUpperCase()} · ${era.start}–${era.end}`;
  $('result-title').textContent=state.search?`Results for “${state.search}”`:state.highlights?'The historical highlights':`In ${state.year}`;
  $('view-year-polls').hidden = Boolean(state.search || state.highlights);
  $('view-year-polls').textContent = 'Religion polls for ' + state.year;
  $('result-count').textContent=`${results.length} ${results.length===1?'entry':'entries'}`;
  $('event-list').innerHTML=results.length?results.map(eventCard).join(''):`<div class="empty-state"><h4>${state.search?'No matching stories yet.':'A year waiting to be explored.'}</h4><p>${state.search?'Try another name, place, or tradition to explore the collection.':state.tradition!=='all'?`No ${esc(traditionName(state.tradition))} entry has been added for ${state.year}. Try a nearby milestone or browse the available highlights.`:`No entry has been added for ${state.year} yet. This growing index leaves room for future research; an empty year does not mean there was no religious history.`}</p><button class="text-button" data-highlights>Browse available highlights →</button></div>`;
  $('nearby-section').hidden=!!(state.highlights||state.search);
  const nearby=matches.filter(e=>e.year!==state.year).sort((a,b)=>Math.abs(a.year-state.year)-Math.abs(b.year-state.year)).filter((e,i,a)=>a.findIndex(x=>x.year===e.year)===i).slice(0,3).sort((a,b)=>a.year-b.year);
  $('nearby-list').innerHTML=nearby.map(e=>`<button class="nearby-card" data-year="${e.year}"><span class="nearby-year">${e.year}</span><h4>${esc(e.title)}</h4>${tag(e.tradition)}</button>`).join('');
  if(!nearby.length)$('nearby-section').hidden=true;
  if(restoreFocus)document.querySelector(restoreFocus)?.focus({preventScroll:true});
}
function sourceYears(snapshot){return snapshot.coverageYears||[snapshot.year||Number(snapshot.id)].filter(Number.isFinite);}
function sourcesForYear(year){
  const list=snapshots.filter(s=>sourceYears(s).includes(Number(year)));
  const preferred=list.findIndex(s=>s.yearDefault);
  if(preferred>0)list.unshift(list.splice(preferred,1)[0]);
  return list;
}
function availableMapYears(){return [...new Set(snapshots.flatMap(sourceYears))].sort((a,b)=>a-b);}
function setResearchYear(year,preferred){
  const next=Math.max(1521,Math.min(2026,Number(year)));
  if(!Number.isInteger(next))return;
  const current=mapSnapshot(),provider=current?.seriesId||current?.provider||current?.sourceLabel;
  const choices=sourcesForYear(next);
  const chosen=choices.find(s=>s.id===preferred)||choices.find(s=>(s.seriesId||s.provider||s.sourceLabel)===provider)||choices.find(s=>s.provider==='PRRI')||choices[0];
  state.mapYear=next;state.mapPeriod=chosen?.id||`year-${next}`;
  selectAvailableLocator(chosen);
  if (snapshots.length) renderMap();
}
function renderYearResearch(){
  const snapshot=mapSnapshot();
  if(snapshot&&!sourceYears(snapshot).includes(state.mapYear))state.mapYear=snapshot.year||sourceYears(snapshot)[0];
  $('map-year').value=state.mapYear;
  $('map-previous-year').disabled=state.mapYear===1521;$('map-next-year').disabled=state.mapYear===2026;
  const choices=sourcesForYear(state.mapYear);
  $('map-period').innerHTML=choices.length?choices.map(s=>`<option value="${esc(s.id)}">${esc(s.label)}</option>`).join(''):`<option value="${esc(state.mapPeriod)}">No dataset added for ${state.mapYear}</option>`;
  $('map-period').disabled=!choices.length;
  $('map-religion').disabled=!snapshot;
  const leads=researchLeads.filter(l=>l.years.includes(state.mapYear));
  $('year-research-status').textContent=choices.length?`${choices.length} ${choices.length===1?'source':'sources'} · ${mapCoverageText(snapshot)} in this source`:leads.length?'Source located · data review pending':'No dataset added for this year';
  $('year-gap-note').hidden=!!snapshot;
  if(!snapshot){
    const years=availableMapYears(),before=years.filter(y=>y<state.mapYear).at(-1),after=years.find(y=>y>state.mapYear);
    $('year-gap-note').innerHTML=`<h3>${state.mapYear}: room for more research.</h3><p>No verified dataset has been added for this year. This collection does not copy a nearby year’s figures into the gap.</p>${leads.map(l=>`<p><strong>Source located:</strong> ${esc(l.note)} <a href="${external(l.sourceUrl)}" target="_blank" rel="noopener noreferrer">${esc(l.sourceLabel)} ↗</a></p>`).join('')}<div>${before?`<button class="text-button" data-map-year="${before}">Explore ${before} ←</button>`:''}${after?`<button class="text-button" data-map-year="${after}">Explore ${after} →</button>`:''}</div>`;
  }
}
function renderResearchAudit(){
  const filter=$('research-audit-filter').value;
  const periods={modern:[2000,2026],'1975-2000':[1975,2000],all:[1521,2026]};
  const [startYear,endYear]=periods[$('research-audit-range').value] || periods.modern;
  const rows=Array.from({length:endYear-startYear+1},(_,i)=>startYear+i).map(year=>{
    const sources=sourcesForYear(year),leads=researchLeads.filter(l=>l.years.includes(year));
    const status=sources.length?'added':leads.length?'located':'missing';
    if(filter!=='all'&&status!==filter)return '';
    const content=sources.length?sources.map(s=>`<a href="${external(s.sourceUrl)}" target="_blank" rel="noopener noreferrer">${esc(s.label)} ↗</a> · ${esc(mapCoverageText(s))}`).join('<br>'):leads.length?leads.map(l=>`<a href="${external(l.sourceUrl)}" target="_blank" rel="noopener noreferrer">${esc(l.sourceLabel)} ↗</a> · ${esc(l.note)}`).join('<br>'):'No dataset has been added to this collection.';
    return `<tr><th scope="row"><button data-map-year="${year}" aria-label="Explore state data for ${year}">${year}</button></th><td><span class="research-tag ${status}">${status==='added'?'Data added':status==='located'?'Source located':'Not added'}</span></td><td>${content}</td></tr>`;
  }).join('');
  $('research-audit-table').innerHTML=rows;
  $('research-audit-caption').textContent=`State religion source coverage · ${startYear}–${endYear}`;
}
function renderModernCatalog(){
  const query=$('modern-source-search').value.trim().toLowerCase(),year=$('modern-source-year').value,status=$('modern-source-status').value;
  const rows=modernCatalog.records.filter(r=>(year==='all'||r.years.includes(Number(year)))&&(status==='all'||(status==='published'?['added','already-covered'].includes(r.status):r.status===status))&&(!query||[r.title,r.family,r.measure,r.note,r.geography,JSON.stringify(r.categoryInventory||[])].join(' ').toLowerCase().includes(query)));
  const names={'added':'New map data','already-covered':'On the map','source-located':'Source located','held':'Not imported','no-release-verified':'Release unverified','review-needed':'Review pending'};
  modernCatalogPage=Math.min(modernCatalogPage,Math.max(0,Math.ceil(rows.length/20)-1));
  const visible=rows.slice(modernCatalogPage*20,(modernCatalogPage+1)*20);
  $('modern-source-count').textContent=rows.length+' of '+modernCatalog.records.length+' source records';
  $('modern-source-page').textContent=rows.length?`Showing ${modernCatalogPage*20+1}–${Math.min(rows.length,(modernCatalogPage+1)*20)} of ${rows.length}`:'No matching records';
  $('modern-source-previous').disabled=modernCatalogPage===0;$('modern-source-next').disabled=(modernCatalogPage+1)*20>=rows.length;
  $('modern-source-table').innerHTML=rows.length?visible.map(r=>'<tr><th scope="row">'+esc(r.title)+'<small>'+esc(r.family)+'</small>'+(r.snapshotId?'<button class="text-button" data-map-source="'+esc(r.snapshotId)+'">Explore map →</button>':'')+'</th><td>'+esc(r.years.length?r.years.join(', '):'Series review')+'</td><td><span class="research-tag '+(['added','already-covered'].includes(r.status)?'added':'located')+'">'+esc(names[r.status])+'</span></td><td>'+esc(r.geography||'See original source')+'<small>'+esc(r.measure||'')+'</small><p>'+esc(r.note||'')+'</p>'+(r.categoryInventory?.length?'<details><summary>Browse '+r.categoryInventory.length+' source categories</summary><p>'+r.categoryInventory.map(x=>esc(typeof x==='string'?x:x.label||x.name)).join(' · ')+'</p></details>':'')+r.links.map(l=>'<a href="'+external(l.url)+'" target="_blank" rel="noopener noreferrer">'+esc(l.label)+' ↗</a>').join(' · ')+'</td></tr>').join(''):'<tr><td colspan="4">No source records match these filters.</td></tr>';
}
function initializeResearchBrowser(){
  $('map-year').innerHTML=Array.from({length:506},(_,i)=>`<option value="${1521+i}">${1521+i}</option>`).join('');
  const years=availableMapYears();
  $('research-audit-count').textContent=`506 years · ${years.length} with data added`;
  renderResearchAudit();
  const sourceYears=[...new Set(modernCatalog.records.flatMap(record=>record.years))].sort((a,b)=>a-b);
  $('modern-source-year').innerHTML='<option value="all">All years</option>'+sourceYears.map(year=>'<option value="'+year+'">'+year+'</option>').join('');
  renderModernCatalog();
}

function mapSnapshot(){return snapshots.find(s=>s.id===state.mapPeriod);}
function mapKind(snapshot){return snapshot?.kind||'survey';}
function isOld(snapshot){return !!snapshot&&mapKind(snapshot)!=='survey';}
function mapCategories(snapshot){return snapshot?.categoryOrder||RELIGIONS;}
function mapRecords(snapshot) {
  return snapshot?.regionType ? snapshot.sourceGroupRecords : Object.values(snapshot?.states || {});
}
function areaForState(snapshot, stateCode) {
  return snapshot?.regionType
    ? snapshot.sourceGroupRecords.find(region => region.stateCodes.includes(stateCode))
    : snapshot?.states[stateCode];
}
function selectAvailableLocator(source) {
  if (!source?.preferredLocator) return;
  const category = mapCategories(source).includes(state.mapReligion) ? state.mapReligion : source.defaultCategory;
  if (!areaForState(source, state.mapState)?.categories?.[category]) state.mapState = source.preferredLocator;
}
function selectedMapArea(snapshot) {
  if (snapshot?.reportingRegionsOnly) {
    const regions = snapshot.sourceGroupRecords;
    return regions.find(region => region.id === state.reportingRegion) || regions[0];
  }
  return areaForState(snapshot, state.mapState);
}
function mapCoverageText(snapshot) {
  const count = mapRecords(snapshot).filter(record => !record.unavailable && Object.keys(record.categories || {}).length).length;
  return snapshot?.regionType
    ? count + ' ' + snapshot.regionType + (count === 1 ? '' : 's')
    : count + ' state or regional records';
}
function categoryLabel(key,snapshot){
  if(key==='Unaffiliated')return 'Religiously unaffiliated';
  for(const record of mapRecords(snapshot)){if(record.categories?.[key]?.label)return record.categories[key].label;}
  return key;
}
function reported(c,snapshot=mapSnapshot()){return c?.display||snapshot?.missingLabel||'Not reported';}
function reportedCountText(category) {
  if (category?.countQualifier && category.display) return category.display;
  const count = typeof category?.count === 'number'
    ? category.count
    : category?.sourceCountOnly ? category.sourceReportedCount : undefined;
  return typeof count === 'number' ? count.toLocaleString() : '—';
}
function modelIntervalText(category){
  return category?.modelInterval?.display ? '95% model interval '+category.modelInterval.display : '';
}
function colorValue(c){
  if(!c)return null;
  if(typeof c.value==='number')return c.value;
  const match=String(c.display||'').match(/^<\s*(\d*\.?\d+)\s*%/);
  const upper=c.upperBound??(match?Number(match[1]):null);
  return typeof upper==='number'&&upper>0?((c.lowerBound||0)+upper)/2:null;
}
function color(n,max){if(n===null)return '#dddeda';const f=Math.min(1,n/max);const a=[238,241,220],b=[40,82,60];return `rgb(${a.map((v,i)=>Math.round(v+(b[i]-v)*f)).join(',')})`;}
const RELIGIONS=['Christian','Evangelical Protestant','Mainline Protestant','Historically Black Protestant','Catholic','Latter-day Saint','Orthodox Christian','Jewish','Muslim','Buddhist','Hindu','Sikh','Unitarian Universalist','Native American religions','Unaffiliated','Other religions'];
function recordName(abbr,snapshot){
  const name=snapshot?.states[abbr]?.name||shapes.find(s=>s.abbr===abbr)?.name||abbr;
  const year=snapshot?.year||sourceYears(snapshot||{})[0];
  return isOld(snapshot)&&snapshot.states[abbr]&&!name.includes(String(year))?`${name} (${year} record)`:name;
}
function syncMapControls(){
  const snapshot=mapSnapshot(),categories=mapCategories(snapshot);
  if(!categories.includes(state.mapReligion))state.mapReligion=snapshot?.defaultCategory||categories[0];
  if(snapshot?.regionType && snapshot.preferredLocator && !selectedMapArea(snapshot)){
    state.mapState=snapshot.preferredLocator;
  }
  $('map-religion').innerHTML=categories.map(k=>`<option value="${esc(k)}">${esc(categoryLabel(k,snapshot))}</option>`).join('');
  const regionType = snapshot?.regionType;
  const area = regionType && selectedMapArea(snapshot);
  $('map-category-label').textContent = snapshot?.categoryControlLabel || 'TRADITION OR DENOMINATION';
  $('map-area-label').textContent = regionType ? 'EXPLORE A ' + regionType.toUpperCase() : 'EXPLORE A STATE OR REGION';
  const options = regionType
    ? snapshot.sourceGroupRecords.filter(region => snapshot.reportingRegionsOnly || region.anchorState).map(region => [region.anchorState || region.id, region.name])
    : [...shapes].sort((a, b) => a.name.localeCompare(b.name)).map(shape => [shape.abbr, recordName(shape.abbr, snapshot)]);
  $('map-state').innerHTML = options.map(([value, name]) => `<option value="${esc(value)}">${esc(name)}</option>`).join('');
  $('map-period').value = state.mapPeriod;
  $('map-religion').value = state.mapReligion;
  $('map-state').value = area?.anchorState || area?.id || state.mapState;
}
function mapHeading(label,measure){
  if(measure.toLowerCase()==='community population estimates'&&/population estimates?$/i.test(label))return label;
  const suffix=' ('+measure.toLowerCase()+')';
  if(label.toLowerCase().endsWith(suffix))return label.slice(0,-suffix.length)+' '+measure;
  return label.toLowerCase().endsWith(' '+measure.toLowerCase())?label:label+' '+measure;
}

function renderSurveyGuide(){
  const section=$('survey-guide'),year=Number(state.mapYear);
  if(!section)return;
  section.hidden=year<surveyGuide.startYear||year>surveyGuide.endYear;
  if(section.hidden)return;
  $('survey-guide-title').textContent='Survey sources for '+year;
  const overview=$('survey-guide-coverage');
  if(overview&&surveyGuide.coverageReview?.summary)overview.textContent=surveyGuide.coverageReview.summary;
  $('survey-provider-list').innerHTML=surveyGuide.providers.map(provider=>{
    const entry=provider.entries.find(e=>e.year===year);
    if(!entry)return '';
    const mapped=(entry.mappedSourceIds||[]).map(id=>snapshots.find(s=>s.id===id)).filter(s=>s&&sourceYears(s).includes(year));
    const links=(entry.links||[]).filter(l=>/^https:\/\//.test(l.url));
    const primary=mapped[0];
    const observed=(entry.observationYears||[]).includes(year);
    const years=entry.observationYears||[];
    const period=years.length===1?String(years[0]):years.length?years[0]+'–'+years.at(-1):'See the original study';
    const periodLabel=primary?.isModeledEstimate?'Modeled year: ':observed?'Survey period: ':'Linked reference period: ';
    const mapButtonLabel = primary?.regionType ? 'View regional data →'
      : primary?.isModeledEstimate ? 'View state model estimates' : 'View state data →';
    const linkHTML=l=>'<a href="'+external(l.url)+'" target="_blank" rel="noopener noreferrer">'+esc(l.label)+' ↗</a>';
    return '<article class="survey-provider" data-provider="'+esc(provider.id)+'"><div class="survey-provider-heading"><h4>'+esc(provider.name)+'</h4><span class="survey-status" data-kind="'+esc(entry.kind)+'">'+esc(entry.statusLabel)+'</span></div><p class="survey-study-title">'+esc(entry.title)+'</p><p class="survey-period">'+periodLabel+esc(period)+'</p><div class="survey-provider-actions">'+(primary?'<button class="survey-map-button" data-survey-source="'+esc(primary.id)+'">'+mapButtonLabel+'</button>':'')+links.slice(0,2).map(linkHTML).join('')+'</div><details class="survey-provider-notes"><summary>Coverage and source notes</summary><p>'+esc(entry.note)+'</p>'+(entry.fieldwork?'<p><strong>Fieldwork:</strong> '+esc(entry.fieldwork)+'</p>':'')+links.slice(2).map(linkHTML).join('')+(mapped.length>1?'<p class="survey-more-label">Other mapped measures for '+year+'</p><ul>'+mapped.slice(1).map(s=>'<li><button class="text-button" data-survey-source="'+esc(s.id)+'">'+esc(s.label)+'</button></li>').join('')+'</ul>':'')+'</details></article>';
  }).join('');
}

function pollCard(poll, year) {
  const source = poll.mapId && snapshots.find(s => s.id === poll.mapId && sourceYears(s).includes(year));
  const figures = (poll.figures || []).map(figure =>
    '<div><dt>' + esc(figure.label) + '</dt><dd>' + esc(figure.display) + '</dd></div>'
  ).join('');
  const mapLabel = source?.regionType ? 'Open regional results' : source?.isModeledEstimate ? 'Open state model' : 'Open state results';
  const locator = poll.mapState ? ' data-map-locator="' + esc(poll.mapState) + '"' : '';
  const stateAction = source ? '<button type="button" class="survey-map-button" data-survey-source="' + esc(source.id) + '"' + locator + '>' +
    esc(poll.mapLabel || mapLabel) + '</button>' : '';
  const coverageLink = poll.coverageSource ? '<a href="' + external(poll.coverageSource.url) +
    '" target="_blank" rel="noopener noreferrer">' + esc(poll.coverageSource.label) + '</a>' : '';
  return '<li class="poll-card"><h4>' + esc(poll.title) + '</h4>' +
    '<p class="poll-fieldwork">' + esc(poll.provider) + ' · ' + esc(poll.period) + '</p>' +
    '<p class="poll-population">' + esc(poll.population) + '</p>' +
    '<p class="poll-measure">' + esc(poll.measure) + '</p>' +
    (figures ? '<dl class="poll-figures">' + figures + '</dl>' : '') +
    (poll.note ? '<p class="poll-note">' + esc(poll.note) + '</p>' : '') +
    (poll.mapNote ? '<p class="poll-note">' + esc(poll.mapNote) + '</p>' : '') +
    '<div class="poll-actions"><a href="' + external(poll.url) + '" target="_blank" rel="noopener noreferrer" aria-label="Original source for ' +
    esc(poll.title + ', ' + poll.period) + '">Original source</a>' + stateAction + coverageLink + '</div></li>';
}

function renderYearPolls() {
  const year = state.mapYear;
  if (renderedPollYear === year) return;
  renderedPollYear = year;
  const heading = $('yearly-polls-heading');
  const status = $('yearly-polls-status');
  const content = $('yearly-polls-content');
  heading.textContent = 'Religion sources for ' + year;
  if (!pollsByYear) {
    status.textContent = '';
    content.textContent = 'The yearly source index could not load. Refresh to try again.';
    return;
  }
  const polls = pollsByYear[year] || [];
  status.textContent = polls.length ? polls.length + (polls.length === 1 ? ' verified source' : ' verified sources') : '';
  if (polls.length) {
    content.innerHTML = '<ol class="poll-list">' + polls.map(poll => pollCard(poll, year)).join('') + '</ol>';
    return;
  }
  const nearest = Object.keys(pollsByYear).map(Number).reduce((best, candidate) =>
    Math.abs(candidate - year) < Math.abs(best - year) ? candidate : best, Infinity);
  const action = Number.isFinite(nearest) ? '<button type="button" class="text-button" data-map-year="' + nearest +
    '">See sources for ' + nearest + '</button>' : '';
  content.innerHTML = '<div class="poll-empty"><p>No verified source is indexed for this year.</p>' + action + '</div>';
}

function mapDrawing(snapshot, selectedLabel, measure, max) {
  if (snapshot?.reportingRegionsOnly) {
    const current = selectedMapArea(snapshot);
    const regions = snapshot.sourceGroupRecords.map(region => {
      const figure = reported(region.categories?.[state.mapReligion]);
      return `<button type="button" data-reporting-region="${esc(region.id)}" aria-pressed="${region === current}"><span>${esc(region.name)}</span><strong>${esc(figure)}</strong></button>`;
    }).join('');
    return `<div class="reporting-region-grid" role="group" aria-label="${esc(selectedLabel)} by reporting region">${regions}</div>`;
  }
  const regionType = snapshot?.regionType;
  const selectedArea = regionType && selectedMapArea(snapshot);
  const mapPaths = shapes.map(shape => {
    const area = areaForState(snapshot, shape.abbr);
    const category = area?.categories?.[state.mapReligion];
    const areaName = regionType ? (area?.name || shape.name) : recordName(shape.abbr, snapshot);
    const selected = regionType ? !!area && area === selectedArea : shape.abbr === state.mapState;
    const label = `${areaName}, ${reported(category)} · ${selectedLabel} · ${measure}`;
    const keyboardTarget = !regionType || shape.abbr === area?.anchorState;
    const interaction = keyboardTarget
      ? `tabindex="0" role="button" aria-label="${esc(label)}" aria-pressed="${selected}"`
      : 'aria-hidden="true"';
    const fill = snapshot?.sourceCountOnly && Number.isFinite(category?.count ?? category?.sourceReportedCount)
      ? '#a5c9ad' : color(colorValue(category), max);
    return `<path d="${shape.path}" data-state="${shape.abbr}" ${interaction} class="${selected ? 'selected' : ''}" fill="${fill}"><title>${esc(label)}</title></path>`;
  }).join('');
  const mapLabels = labels.filter(label => !['DC', 'DE', 'RI', 'CT', 'MD', 'MA', 'NJ'].includes(label.abbr)).map(label => {
    const area = areaForState(snapshot, label.abbr);
    const value = colorValue(area?.categories?.[state.mapReligion]);
    const fill = value !== null && value / max > .6 ? '#fffef2' : '#53664a';
    return `<text x="${label.x}" y="${label.y}" text-anchor="middle" dominant-baseline="central" fill="${fill}" font-family="system-ui,sans-serif" font-size="12">${label.abbr}</text>`;
  }).join('');
  return `<svg viewBox="-60 0 1035 610" role="group" aria-label="Religious history records, ${esc(snapshot?.label || 'other years')}"><g>${mapPaths}</g><g aria-hidden="true" style="pointer-events:none" stroke="none">${mapLabels}</g></svg>`;
}
function renderMapLegend(snapshot, indexScale, max){
  const legend=document.querySelector('.map-legend');
  legend.hidden=!!(snapshot?.sourceCountOnly || snapshot?.reportingRegionsOnly);
  legend.children[0].textContent=indexScale?'0':'0%';
  legend.children[2].textContent=indexScale?String(max):max+'%';
  document.querySelector('.no-data-key').innerHTML=`<i></i> ${esc(snapshot?.missingLabel||'Not reported')}`;
}

function renderMap(){
  renderYearResearch();
  renderSurveyGuide();
  renderYearPolls();
  const snapshot=mapSnapshot(),old=isOld(snapshot),kind=mapKind(snapshot);
  syncMapControls();
  const selectedLabel=categoryLabel(state.mapReligion,snapshot);
  const regionType = snapshot?.regionType;
  const indexScale = snapshot?.measureUnit === 'index';
  const amounts = regionType ? [] : snapshots
    .filter(source => !source.regionType && mapKind(source) === kind)
    .flatMap(source => Object.values(source.states))
    .map(record => colorValue(record.categories?.[state.mapReligion]))
    .filter(value => value !== null);
  const max = regionType ? 100 : indexScale ? 1 : Math.max(5, Math.ceil(Math.max(0, ...amounts) / 10) * 10);
  const measure=snapshot?.measure||'Share of adults who identify with this religion';
  const sourcePeriod=String(snapshot?.period||'').replace(/\.$/,'');
  const shortMeasure=snapshot?.mapNoun||(kind==='congregations'?'congregations':kind==='buildings'?'worship buildings':kind==='membership'?'reported members':kind==='adherents'?'recorded adherents':'affiliation');
  $('map-title').textContent=snapshot?(snapshot.categoryControlLabel ? selectedLabel : mapHeading(selectedLabel,shortMeasure)):`${state.mapYear} · research gap`;
  $('map-subtitle').textContent=snapshot?`${snapshot.label} · ${measure}`:'No verified dataset has been added for this year';
  const typeLabel=snapshot?.typeLabel||(kind==='congregations'?'Scholarly reconstruction':kind==='buildings'?'Historical census of worship buildings':kind==='membership'?'Religious census of members':kind==='adherents'?'Religious census of adherents':snapshot?.provider==='PRRI'?'PRRI annual adult survey':'Modern adult survey');
  $('map-measure').classList.toggle('historical-measure',old);
  $('map-measure').innerHTML=`<span class="measure-type">${esc(snapshot?typeLabel:'Coverage still growing')}</span><strong>${esc(snapshot?measure:'Select a year with a named source to explore available records.')}</strong><p>${esc(!snapshot?'No neighboring-year values are substituted.':kind==='household-population-estimate'?'Historical household estimates include non-Jewish household members. These figures do not count Jewish religious affiliation.':kind==='population-estimate'?`Source period: ${sourcePeriod}. Estimates describe historical Jewish communities; definitions and estimation methods differ from adult religion surveys.`:kind==='membership-population-estimate'?`Source period: ${sourcePeriod}. ${snapshot.membershipDefinition||snapshot.states?.[state.mapState]?.categories?.[state.mapReligion]?.membershipDefinition||'Counts follow the source’s reported membership definition; the denominator covers total residents.'} Membership and population dates can differ. These are administrative records, not adult religious-identity surveys.`:kind==='adherents'?'Adherent counts are linked to participating congregations. Source coverage and definitions vary by year; they do not measure every resident’s religious identity.':old?'Historical regions are identified with modern outline locators. A shaded outline does not depict the region’s historical boundaries or today’s residents.':snapshot.isModeledEstimate?`Model period: ${snapshot.period}.`:`Fieldwork: ${snapshot.period}. Categories and samples follow ${snapshot.provider||'the survey provider'}; source editions retain their original fieldwork dates.`)}</p>${snapshot?.coverageNotice?`<p class="source-scope">${esc(snapshot.coverageNotice)}</p>`:''}${snapshot?.categoryNotices?.[state.mapReligion]?`<p class="source-scope">${esc(typeof snapshot.categoryNotices[state.mapReligion]==='string'?snapshot.categoryNotices[state.mapReligion]:snapshot.categoryNotices[state.mapReligion].note||'')}</p>`:''}`;
  $('us-map').innerHTML = mapDrawing(snapshot, selectedLabel, measure, max);
  renderMapLegend(snapshot, indexScale, max);
  $('map-hint').textContent=snapshot?.reportingRegionsOnly?'Choose a reporting region to compare it with the U.S. figure.':regionType?`Shading represents ${regionType}s. Select a location on the map or choose a ${regionType.toLowerCase()} to see its figures.`:snapshot?.sourceCountOnly?'This source supplies counts without verified percentages. Select a state to read its available record; gray does not mean zero institutions or members.':old?'Modern outlines locate source records; historical borders differed. Gray means no figure in this collection, not zero religious activity.':snapshot?.isModeledEstimate?'Select a state to see the published estimate and its 95% model interval.':snapshot?.sourceGroupRecords?.length?'Open the accessible data table to see results Pew reported for pairs of jurisdictions.':'Select a state to see its survey result. Alaska and Hawaii are shown as insets.';
  $('map-method').textContent=snapshot?`${snapshot.methodology||`${snapshot.sourceLabel}. Fieldwork: ${snapshot.period}. Percentages describe self-identified religious affiliation among adults, not church membership or attendance. Rounded “<1%” estimates use the lowest nonzero color band. The color scale stays fixed within each measure; it does not make different denominators comparable. Methods changed between the earlier telephone studies and 2023–24.`}${snapshot.sourceQualityNote?' '+snapshot.sourceQualityNote:''}${snapshot.sourceDistributionColumnNote?' The source also reports the distribution of the U.S. Jewish compilation across states. That distribution is distinct from the percentage of each state’s resident population. The map uses the latter denominator.':''}`:'Comparable records are not available for every year. Choose a period with a named historical source or survey.';
  $('map-coverage').textContent=snapshot?(snapshot.geographyNote||'The survey covers all 50 states and D.C. Sikh and Unitarian Universalist shares are not separately available here. The provider’s Native American religions category does not capture all Indigenous religious life.'):'Missing records do not imply an absence of religious communities.';
  if(snapshot?.sourceCountOnly && !snapshot.reportingRegionsOnly){
    $('map-hint').textContent='Green marks locations with a recorded figure. Gray means no figure is shown. Select a location to see the amount.';
  }
  $('map-source').href=snapshot?.sourceUrl||'https://www.pewresearch.org/religious-landscape-study/';
  $('map-source').textContent=`${snapshot?.sourceLabel||'Pew Research Center'} ↗`;
  const original=snapshot?.methodologyUrl||snapshot?.originalStudyUrl||snapshot?.originalSourceUrl;
  $('map-original-source').hidden=!original;if(original)$('map-original-source').href=original;
  $('map-original-source').textContent=snapshot?.methodologyUrl?'Survey methodology ↗':'Original publication ↗';
  $('table-caption').textContent=`${selectedLabel} · ${snapshot?.label||'Other years'} · ${measure}`;
  $('table-national-heading').textContent=snapshot?.nationalComparisonLabel ? snapshot.nationalComparisonLabel+' measure' : 'U.S. national measure';
  $('table-area-heading').textContent = regionType || 'Source state or region';
  $('table-value-heading').textContent = regionType ? regionType + ' measure' : 'State measure';
  $('table-count-heading').hidden=!old;$('table-base-heading').hidden=!old;
  $('table-count-heading').textContent=snapshot?.countColumnLabel||(kind==='population-estimate'?'Estimated Jewish population':'Recorded count');
  $('table-base-heading').textContent=snapshot?.denominatorLabel||'Denominator';
  const tableStates = regionType ? [] : [...shapes].sort((a,b)=>a.name.localeCompare(b.name));
  $('state-data-table').innerHTML=tableStates.map(s=>{
    const record=snapshot?.states[s.abbr],c=record?.categories?.[state.mapReligion];
    const n=snapshot?.national?.categories?.[state.mapReligion];
    const interval=modelIntervalText(c);
    return `<tr><th scope="row">${esc(recordName(s.abbr,snapshot))}</th><td>${esc(reported(c))}${interval?`<br><small>${esc(interval)}</small>`:''}</td><td>${n?esc(reported(n)):'—'}</td>${old?`<td>${reportedCountText(c)}</td><td>${typeof record?.denominator==='number'?record.denominator.toLocaleString():'—'}</td>`:''}</tr>`;
  }).join('')+(snapshot?.sourceGroupRecords||[]).map(group=>{
    const c=group.categories?.[state.mapReligion];
    const n=snapshot.national?.categories?.[state.mapReligion];
    const sample=typeof group.sampleSize==='number'?` · ${group.sampleSize.toLocaleString()} respondents`:'';
    const moe=typeof group.marginOfError==='number'?` · ±${group.marginOfError} pp sample margin`:'';
    return `<tr><th scope="row">${esc(group.name)}${regionType?'':old?' (historical reporting area)':' (combined source geography)'}${sample||moe?`<br><small>${esc((sample+moe).replace(/^ · /,''))}</small>`:''}</th><td>${esc(reported(c))}</td><td>${n?esc(reported(n)):'—'}</td>${old?`<td>${reportedCountText(c)}</td><td>${typeof group.denominator==='number'?group.denominator.toLocaleString():'—'}</td>`:''}</tr>`;
  }).join('');
  renderStateDetail();updateHash();
}
function renderStateDetail(){
  const snapshot = mapSnapshot();
  const detail = selectedMapArea(snapshot);
  const old = isOld(snapshot), kind = mapKind(snapshot);
  const areaLabel = snapshot?.regionType || 'State / region';
  const comparisonColumn = snapshot?.regionType || 'State';
  const c=detail?.categories?.[state.mapReligion];
  const national=snapshot?.national,nationalCategory=national?.categories?.[state.mapReligion];
  const nationalUrl=nationalCategory?.sourceUrl||national?.sourceUrl;
  const nationalSource=nationalCategory&&nationalUrl?`<a class="national-source" href="${external(nationalUrl)}" target="_blank" rel="noopener noreferrer">Comparison source ↗</a>`:'';
  const nationalQualityLink=nationalCategory&&national?.sourceQualityUrl?`<p><a href="${external(national.sourceQualityUrl)}" target="_blank" rel="noopener noreferrer">National source-quality review ↗</a></p>`:'';
  const nationalNote=snapshot?.sourceCountOnly?(snapshot.nationalAvailabilityNote||'A matching national count has not been verified; no national total or percentage is inferred.'):nationalCategory?[national.note,nationalCategory.note].filter((v,i,a)=>v&&a.indexOf(v)===i).join(' '):snapshot?.nationalUnavailableReason||'A national percentage matching this source and category has not been verified. No other year or measure is substituted.';
  const stateValue=c?reported(c):'—',nationalValue=nationalCategory?reported(nationalCategory):'—';
  const nationalComparisonLabel=snapshot?.nationalComparisonLabel||'United States';
  const comparison=`<div class="comparison-values" role="group" aria-label="${esc(areaLabel)} and ${esc(nationalComparisonLabel)} comparison"><div><span class="comparison-label">${esc(areaLabel)}</span><div class="state-primary ${stateValue.length>7?'long-value':''}">${esc(stateValue)}</div></div><div><span class="comparison-label">${esc(nationalComparisonLabel)}</span><div class="national-primary ${nationalValue.length>7?'long-value':''}">${esc(nationalValue)}</div></div></div>`;
  const interval=modelIntervalText(c);
  const label=categoryLabel(state.mapReligion,snapshot);
  const broad=snapshot?.summaryCategoryOrder?[...new Set([...snapshot.summaryCategoryOrder,state.mapReligion])]:old||snapshot?.categoryOrder?mapCategories(snapshot):['Christian','Jewish','Muslim','Buddhist','Hindu','Unaffiliated'];
  const sourceLink=detail?`<a href="${external(c?.sourceUrl||detail.sourceUrl||snapshot.sourceUrl)}" target="_blank" rel="noopener noreferrer">${old?'View the census or historical source':`View this source at ${esc(snapshot.provider||'Pew Research Center')}`} ↗</a>`:'';
  const qualityUrl=c?.sourceQualityUrl||detail?.sourceQualityUrl||snapshot?.definitionContextUrl;
  const qualityLink=qualityUrl?`<p><a href="${external(qualityUrl)}" target="_blank" rel="noopener noreferrer">Read the source-quality review ↗</a></p>`:'';
  const populationUrl=detail?.populationSourceUrl||snapshot?.populationSourceUrl;
  const populationLink=populationUrl?`<p><a href="${external(populationUrl)}" target="_blank" rel="noopener noreferrer">View the population denominator ↗</a></p>`:'';
  const regionalSample = typeof detail?.sampleSize === 'number' ? 'Valid responses in this area: ' + detail.sampleSize.toLocaleString() + '. ' : '';
  const sampleNote=snapshot?.regionType?(regionalSample + (snapshot.detailNote || '')):snapshot?.categoryControlLabel?(snapshot.detailNote || ''):old?(snapshot.detailNote||'These figures describe the source’s recorded religious institutions or members. Groups omitted by the source are not assumed to be absent. Historical definitions and coverage differ from modern surveys.'):`${detail?.marginOfError?`State sample margin of error: ±${detail.marginOfError} percentage points. `:''}${detail?.sampleSize?`Sample: ${detail.sampleSize.toLocaleString()} adults. `:''}${typeof detail?.sampleSize==='number'&&detail.sampleSize>0&&detail.sampleSize<100?'This state has fewer than 100 respondents; estimates for small groups are especially uncertain. ':''}${snapshot?.provider==='PRRI'?'PRRI’s original categories are shown. Rounded 0% can represent a small positive estimate; raw weighted values determine the shading. ':''}Smaller religious groups have greater uncertainty. ${snapshot?.detailNote||'Selected categories shown; these are not a complete breakdown. Umbrella categories can overlap their subgroups. Figures may not sum to 100%.'}`;
  const unavailableNotes=[c?.note,detail?.qualityNote,detail?.note,detail?.geographyNote].filter((v,i,a)=>v&&a.indexOf(v)===i);
  const composition=detail&&!detail.unavailable
    ? `<div class="composition-list"><div class="composition-heading"><span>Category</span><span>${esc(comparisonColumn)}</span><span>${esc(snapshot?.nationalComparisonLabel||'U.S.')}</span></div>${broad.filter(k=>detail.categories?.[k]).map(k=>{const x=detail.categories[k],n=national?.categories?.[k];return `<div class="composition-row"><div><span>${esc(categoryLabel(k,snapshot))}</span><b><span class="sr-only">${esc(comparisonColumn)}: </span>${esc(reported(x))}</b><b class="national-cell"><span class="sr-only">${esc(nationalComparisonLabel)}: </span>${n?esc(reported(n)):'—'}</b></div><div class="composition-bar"><span style="width:${colorValue(x)??0}%"></span></div></div>`;}).join('')}</div><p class="margin-note">${esc(sampleNote)}</p>${c?.note&&c.note!==detail.qualityNote?`<p class="margin-note">${esc(c.note)}</p>`:''}${detail.qualityNote?`<p class="margin-note">${esc(detail.qualityNote)}</p>`:''}${detail.note&&detail.note!==detail.qualityNote&&detail.note!==c?.note?`<p class="margin-note">${esc(detail.note)}</p>`:''}${detail.geographyNote?`<p class="margin-note">${esc(detail.geographyNote)}</p>`:''}`
    : unavailableNotes.length?unavailableNotes.map(note=>`<p class="margin-note">${esc(note)}</p>`).join('')
    : `<p class="margin-note">${old?'No verified record for this source region has been included. This does not mean no religion was practiced there.':snapshot?'A verified figure for this state and survey period has not been included. Choose another survey period to view available data.':'Choose a named historical source or survey period for available records.'}</p>`;
  const countUnit=c?.countUnit||snapshot?.countUnit||(kind==='membership'?'reported members':kind==='adherents'?'recorded adherents':kind==='buildings'?'recorded buildings':'recorded congregations');
  const countLine=old&&c&&!c.countQualifier?`<p class="historical-count">${typeof c.count==='number'?`${c.count.toLocaleString()} ${esc(countUnit)}`:typeof c.sourceReportedCount==='number'?`Source-reported count: ${c.sourceReportedCount.toLocaleString()} ${esc(countUnit)} (no percentage calculated). `:''}${typeof detail.denominator==='number'?`${typeof c.count==='number'?' / ':'Denominator: '}${detail.denominator.toLocaleString()} ${esc((detail.denominatorLabel||snapshot.denominatorLabel)?.toLowerCase()||'in the source denominator')}`:''}</p>`:'';
  $('state-detail').innerHTML=`<p class="eyebrow">${snapshot?`${esc(snapshot.label)} · ${snapshot.isModeledEstimate?'PUBLISHED MODEL ESTIMATE':old?'HISTORICAL RECORD':'SURVEY SNAPSHOT'}`:'COVERAGE STILL GROWING'}</p><h3>${esc(detail?.name||shapes.find(s=>s.abbr===state.mapState)?.name||state.mapState)}</h3>${comparison}${interval?`<p class="margin-note">${esc(interval)}</p>`:''}<p class="selected-affiliation">${esc(label)}${c?` · ${esc(snapshot?.measure||'share of adults')}`:` · ${esc((snapshot?.missingLabel||'not reported').toLowerCase())}`}</p><details class="national-method"><summary>About this comparison</summary><p>${esc(nationalNote)}</p>${nationalCategory&&national?.period?`<p>Comparison period: ${esc(national.period)}.</p>`:''}${nationalSource}${nationalQualityLink}${additionalQualityLinks([...(national?.qualitySources||[]),...(nationalCategory?.qualitySources||[])],national?.sourceQualityUrl)}</details>${countLine}${composition}${sourceLink}${populationLink}${qualityLink}${additionalQualityLinks(c?.qualitySources,qualityUrl)}`;
}

function openMapSelection(event) {
  const button = event.target.closest('[data-survey-source], [data-map-source], [data-map-year]');
  if (!button) return;
  const {surveySource, mapSource, mapYear, mapLocator} = button.dataset;
  const sourceId = surveySource || mapSource;
  const source = sourceId && snapshots.find(record => record.id === sourceId);
  if (sourceId && !source) return;
  if (surveySource && !sourceYears(source).includes(state.mapYear)) return;

  if (mapLocator && source && !source.reportingRegionsOnly) {
    const current = areaForState(source, state.mapState);
    const suggested = areaForState(source, mapLocator);
    const category = source.regionType
      ? mapCategories(source).find(key => key === state.mapReligion) || source.defaultCategory
      : null;
    const hasResults = area => !area?.unavailable && (category
      ? Boolean(area?.categories?.[category])
      : Object.keys(area?.categories || {}).length > 0);
    if (!hasResults(current) && hasResults(suggested)) state.mapState = mapLocator;
  }
  const changingView = state.view !== 'map';
  const year = surveySource ? state.mapYear : source?.year ?? Number(mapYear);
  setResearchYear(year, source?.id);
  if (changingView) selectView('map', true);
  if (changingView || source) {
    const title = $('map-title');
    title.focus({preventScroll: true});
    title.scrollIntoView({block: 'start'});
  }
}

function bind(){
  $('year-select').addEventListener('change',e=>setYear(e.target.value));
  $('previous-year').addEventListener('click',()=>setYear(state.year-1));$('next-year').addEventListener('click',()=>setYear(state.year+1));
  $('previous-decade').addEventListener('click',()=>{state.decade=Math.max(1520,state.decade-10);renderIndex();});$('next-decade').addEventListener('click',()=>{state.decade=Math.min(2020,state.decade+10);renderIndex();});
  $('tradition-filter').addEventListener('change',e=>{state.tradition=e.target.value;state.highlights=state.tradition!=='all';renderIndex();});
  $('history-search').addEventListener('input',e=>{state.search=e.target.value.trim();renderIndex();});
  $('show-highlights').addEventListener('click',()=>{state.highlights=true;renderIndex();});
  $('timeline-panel').addEventListener('click',e=>{const year=e.target.closest('[data-year]'),era=e.target.closest('[data-era]');if(year&&!year.disabled)setYear(year.dataset.year);if(era){const range=ERAS.find(r=>r.start===Number(era.dataset.era));const first=matchingEvents().find(x=>x.year>=range.start&&x.year<=range.end);setYear(first?.year||range.start);}if(e.target.closest('[data-highlights]')){state.highlights=true;renderIndex();}});
  $('view-year-polls').addEventListener('click', async () => {
    setResearchYear(state.year);
    if (!await selectView('map', true) || state.view !== 'map') return;
    const heading = $('yearly-polls-heading');
    heading.focus({preventScroll: true});
    heading.scrollIntoView({block: 'start'});
  });
  $('map-period').addEventListener('change',e=>{
    state.mapPeriod=e.target.value;
    selectAvailableLocator(mapSnapshot());
    renderMap();
  });
  $('map-year').addEventListener('change',e=>setResearchYear(e.target.value));
  $('map-previous-year').addEventListener('click',()=>setResearchYear(state.mapYear-1));
  $('map-next-year').addEventListener('click',()=>setResearchYear(state.mapYear+1));
  $('map-panel').addEventListener('click', openMapSelection);
  $('sources').addEventListener('click', openMapSelection);
  $('research-audit-filter').addEventListener('change',renderResearchAudit);
  $('research-audit-range').addEventListener('change',renderResearchAudit);
  const resetCatalog=()=>{modernCatalogPage=0;renderModernCatalog();};
  $('modern-source-search').addEventListener('input',resetCatalog);
  $('modern-source-year').addEventListener('change',resetCatalog);
  $('modern-source-status').addEventListener('change',resetCatalog);
  $('modern-source-previous').addEventListener('click',()=>{modernCatalogPage--;renderModernCatalog();});
  $('modern-source-next').addEventListener('click',()=>{modernCatalogPage++;renderModernCatalog();});
  $('map-religion').addEventListener('change',e=>{state.mapReligion=e.target.value;renderMap();});
  $('map-state').addEventListener('change', event => {
    if (mapSnapshot()?.reportingRegionsOnly) state.reportingRegion = event.target.value;
    else state.mapState = event.target.value;
    renderMap();
  });
  $('us-map').addEventListener('click', event => {
    const region = event.target.closest('[data-reporting-region]');
    if (region) {
      state.reportingRegion = region.dataset.reportingRegion;
      renderMap();
      $('us-map').querySelector('[data-reporting-region][aria-pressed="true"]')?.focus({preventScroll: true});
      return;
    }
    const path = event.target.closest('[data-state]');
    if (path) {
      state.mapState = path.dataset.state;
      renderMap();
    }
  });
  $('us-map').addEventListener('keydown',e=>{if(['Enter',' '].includes(e.key)&&e.target.dataset.state){e.preventDefault();state.mapState=e.target.dataset.state;renderMap();document.querySelector(`#us-map [data-state="${state.mapState}"]`)?.focus();}});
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

  for (const key of Object.keys(value)) {
    value[key] = restoreSnapshotStrings(value[key], strings);
  }
  return value;
}
async function loadSnapshotParts(recordSet, fileStem, read){
  if(!recordSet.snapshotFiles?.length)return;
  const partName=new RegExp('^'+fileStem+'-part-\\d+\\.json$');
  const extraParts=await Promise.all(recordSet.snapshotFiles.map(async file=>{
    if(!partName.test(file))throw new Error('Invalid state-record data part');
    let part = await read(file);
    if (part?.encoding === 'snapshot-strings-v1') {
      if (!Array.isArray(part.strings)) throw new Error('Invalid state-record string table');
      part = restoreSnapshotStrings(part.data, part.strings);
    }
    if (!Array.isArray(part?.snapshots)) throw new Error('Invalid state-record data part');
    return part.snapshots;
  }));
  const completeSnapshots=[...recordSet.snapshots,...extraParts.flat()];
  if(completeSnapshots.length!==recordSet.snapshotCount)throw new Error('Incomplete state-record data');
  recordSet.snapshots=completeSnapshots;
}
async function fetchData(file, signal) {
  const response = await fetch('assets/' + file, {cache: 'no-cache', signal});
  if (!response.ok) throw new Error('Unable to load ' + file);
  return response.json();
}

async function loadResearchData(read) {
  const pollsRequest = read(POLL_FILE).catch(() => null);
  const [modernData,shapeData,labelData,historicalData,yearResearch,historicalModel,lateCenturyRecords,nationalData,modernRecords,catalog,guide,expandedCensusRecords] = await Promise.all(
    RESEARCH_FILES.map(read)
  );
  await Promise.all([
    loadSnapshotParts(yearResearch, 'state-year-research', read),
    loadSnapshotParts(modernRecords, 'modern-state-records', read),
  ]);
  pollsByYear = (await pollsRequest)?.years || null;
  snapshots=[...modernData.snapshots,...historicalData.snapshots,...yearResearch.snapshots,...expandedCensusRecords.snapshots,...historicalModel.snapshots,...lateCenturyRecords.snapshots,...modernRecords.snapshots];modernCatalog=catalog;surveyGuide=guide;researchLeads=yearResearch.researchLeads;shapes=shapeData;labels=labelData;
  snapshots.forEach(s=>{s.national=nationalData.sources[s.id]||s.national;s.year??=Number(s.id);s.coverageYears??=s.id==='2024'?[2023,2024]:[s.year];if(!isOld(s))s.provider??='Pew Research Center';s.seriesId??=mapKind(s)==='adherents'?'religion-census-adherents':s.provider||s.sourceLabel;});
  initializeResearchBrowser();
}

async function loadAvailableResearchData() {
  const saved = typeof offlineResearch === 'undefined' ? null : await offlineResearch.openSaved().catch(() => null);
  const readSaved = file => offlineResearch.readJSON(saved, file);
  if (saved && navigator.onLine === false) return loadResearchData(readSaved);

  const request = new AbortController();
  try {
    await loadResearchData(file => fetchData(file, request.signal));
  } catch (error) {
    request.abort();
    if (!saved) throw error;
    await loadResearchData(readSaved);
  }
}

function ensureResearchData() {
  if (researchRequest) return researchRequest;
  const mapStatus = $('map-load-status');
  const sourcesStatus = $('sources-load-status');
  mapStatus.textContent = 'Loading the state map…';
  sourcesStatus.textContent = 'Loading the research index…';
  researchRequest = loadAvailableResearchData().then(() => {
    mapStatus.hidden = true;
    sourcesStatus.hidden = true;
    $('map-content').hidden = false;
    for (const details of document.querySelectorAll('.modern-research, .research-audit')) details.hidden = false;
    return true;
  }).catch(error => {
    console.error(error);
    mapStatus.textContent = 'The state map could not load. Go online to load it and save it for offline use.';
    sourcesStatus.textContent = 'The Source Index could not load. Go online to load it and save it for offline use.';
    researchRequest = undefined;
    return false;
  });
  return researchRequest;
}

async function showResearchView() {
  if (state.view !== 'map' && state.view !== 'sources') return false;
  if (!await ensureResearchData()) return false;
  if (state.view === 'map') {
    restoreLocation(location.hash);
    renderMap();
  }
  return true;
}

async function setupOfflineResearch() {
  if (typeof offlineResearch === 'undefined' || !offlineResearch.supported) return;
  const controls = [...document.querySelectorAll('[data-offline-research]')].map(panel => ({
    panel, button: panel.querySelector('button'), status: panel.querySelector('[role="status"]'),
  }));
  if (!controls.length) return;

  let saved = Boolean(await offlineResearch.openSaved().catch(() => null));
  let saving = false;
  let message = '';

  function render() {
    const online = navigator.onLine !== false;
    const statusText = message || (saved
      ? 'The state map and Source Index are available offline on this device.'
      : online ? 'Save the state map and Source Index together on this device.'
        : 'Connect to the internet to save the state map and Source Index.');
    for (const control of controls) {
      control.panel.hidden = false;
      control.button.disabled = saving || !online;
      control.button.textContent = saved ? 'Update offline data' : 'Save for offline';
      control.status.textContent = statusText;
    }
  }

  async function save() {
    if (saving) return;
    saving = true;
    message = 'Preparing offline data…';
    render();
    try {
      await offlineResearch.save([...RESEARCH_FILES, POLL_FILE], (completed, total) => {
        message = `Saving offline data · ${completed} of ${total} files`;
        render();
      });
      saved = true;
      message = '';
      void showResearchView();
    } catch (error) {
      console.warn('Could not save offline research.', error);
      message = error.name === 'QuotaExceededError'
        ? 'Free up device storage and try again.'
        : 'The download could not finish. Try again when you’re online.';
      if (saved) message += ' Your previous download is available offline.';
    } finally {
      saving = false;
      render();
    }
  }

  async function download(event) {
    if (!saved || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    const name = event.currentTarget.download;
    try {
      const blob = await offlineResearch.exportBlob(name);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = name;
      link.hidden = true;
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 30000);
    } catch (error) {
      console.warn('Could not open the research download.', error);
      message = 'The file could not be downloaded. Go online to update the offline data, then try again.';
      render();
    }
  }

  for (const {button} of controls) button.addEventListener('click', save);
  for (const link of document.querySelectorAll('a[download]')) {
    if (offlineResearch.exportFiles.includes(link.download)) link.addEventListener('click', download);
  }
  window.addEventListener('online', render);
  window.addEventListener('offline', render);
  render();
}

async function init(){
  bind();
  void showResearchView();
  try{
    events = (await fetchData('events.json')).sort((a,b)=>a.year-b.year);
    const traditions=[...new Set(events.map(e=>e.tradition))].sort();
    $('tradition-filter').insertAdjacentHTML('beforeend',traditions.map(t=>`<option value="${esc(t)}">${esc(traditionName(t))}</option>`).join(''));
    $('year-select').innerHTML=Array.from({length:506},(_,i)=>`<option value="${1521+i}">${1521+i}</option>`).join('');
    $('index-count').textContent=`${events.length} milestones · 506 years to explore`;
    renderIndex();
  }catch(error){console.error(error);$('event-list').innerHTML='<div class="empty-state"><h4>The collection could not be loaded.</h4><p>Please refresh the page to try again.</p></div>';}
}

function setupAppInstall() {
  const button = $('install-app');
  const help = $('install-app-help');
  const helpButton = $('install-app-from-help');
  if (!button || !help || !helpButton) return;

  const standalone = window.matchMedia('(display-mode: standalone)');
  let installPrompt;
  let installed = false;

  function updateControls() {
    button.hidden = installed || standalone.matches || navigator.standalone === true;
    helpButton.hidden = button.hidden || !installPrompt;
    if (button.hidden && help.open) help.close();
  }

  function markInstalled() {
    installed = true;
    installPrompt = undefined;
    updateControls();
  }

  async function install() {
    if (button.disabled) return;
    if (!installPrompt && typeof navigator.install !== 'function') {
      if (!help.open) help.showModal();
      return;
    }

    const prompt = installPrompt;
    installPrompt = undefined;
    updateControls();
    if (help.open) help.close();
    button.disabled = true;
    try {
      if (prompt) {
        const result = await prompt.prompt();
        if (result?.outcome === 'accepted') markInstalled();
      } else {
        await navigator.install();
        markInstalled();
      }
    } catch (error) {
      if (error.name !== 'AbortError' && !button.hidden && !help.open) help.showModal();
    } finally {
      button.disabled = false;
    }
  }

  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    installPrompt = event;
    updateControls();
  });
  window.addEventListener('appinstalled', markInstalled);
  standalone.addEventListener('change', updateControls);
  button.addEventListener('click', install);
  helpButton.addEventListener('click', install);
  updateControls();
}

document.addEventListener('click', event => {
  const link = event.target.closest('a[data-view]');
  if (!link || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  const view = link.dataset.view;
  selectView(view, true);
  if (link.closest('main')) $('source-index-heading').focus({preventScroll: true});
  document.querySelector('.site-header').scrollIntoView({block: 'start'});
});

document.querySelector('.skip-link').addEventListener('click', event => {
  event.preventDefault();
  $('main-content').focus();
});

window.addEventListener('hashchange', () => {
  restoreLocation(location.hash);
  if (state.view === 'timeline') {
    if (events.length) renderIndex();
    updateHash();
  } else if (state.view === 'map' || state.view === 'sources') {
    void showResearchView();
  }
});

window.addEventListener('online', showResearchView);

setupAppInstall();
restoreLocation(location.hash);
void setupOfflineResearch();
init();
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(error => console.warn('Offline setup could not complete.', error));
}
