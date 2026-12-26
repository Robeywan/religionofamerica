// WCAG 2.2 Level AA release check. Node 22+, see REVIEW.md.
'use strict';
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),os=require('node:os');
const modules=[__dirname,path.join(os.homedir(),'Codex Projects','Tools','WCAG-2.2-AA','.wcag')]; const dependency=name=>require(require.resolve(name,{paths:modules}));
const {chromium}=dependency('playwright'),axe=dependency('axe-core'),{parse}=dependency('parse5');
const setup=JSON.parse(fs.readFileSync(process.env.WCAG_CONFIG||path.join(__dirname,'config.json'),'utf8'));
const root=fs.realpathSync(process.argv[2]||setup.root);
const report={version:axe.version,html:0,images:0,documents:0,media:0,checks:[],errors:[],warnings:[],findings:{},samples:[]};
const files=[],families=new Map();
const tags=['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa'];
const mime={html:'text/html',htm:'text/html',js:'text/javascript',mjs:'text/javascript',css:'text/css',webmanifest:'application/manifest+json',json:'application/json',svg:'image/svg+xml',png:'image/png',webp:'image/webp',jpg:'image/jpeg',jpeg:'image/jpeg',woff:'font/woff',woff2:'font/woff2',avif:'image/avif',mp3:'audio/mpeg',mp4:'video/mp4',vtt:'text/vtt',wasm:'application/wasm',ico:'image/x-icon'};
function walk(dir=''){
 for(const x of fs.readdirSync(path.join(root,dir),{withFileTypes:true})){
  if(x.name.startsWith('.')||x.isSymbolicLink()||['node_modules','vendor','test-results','playwright-report'].includes(x.name))continue;
  const rel=dir+x.name;
  if(x.isDirectory())walk(rel+'/');
  else if(/\.html?$/i.test(x.name))files.push(rel);
  else if(/\.(pdf|docx?|xlsx?|pptx?|epub)$/i.test(x.name))report.documents++;
  else if(/\.(mp[34]|ogg|webm|m4a|wav|mov)$/i.test(x.name))report.media++;
 }
}
function fault(rule,file){
 report.findings[rule]=(report.findings[rule]||0)+1;
 if(report.samples.length<30)report.samples.push([rule,file]);
}
function structure(file){
 const doc=parse(fs.readFileSync(path.join(root,file),'utf8'));report.html++;
 let hasTitle=false,outline=[],hasH1=false;
 function visit(n){
  const t=n.tagName,a=Object.fromEntries((n.attrs||[]).map(x=>[x.name,x.value]));
  if(t==='html'&&!a.lang?.trim())fault('html-lang',file);
  if(t==='title'&&n.namespaceURI?.endsWith('xhtml')&&n.childNodes.some(c=>c.value?.trim()))hasTitle=true;
  if(t==='h1')hasH1=true;
  if(t==='img'){report.images++;if(a.alt===undefined&&!a['aria-label']&&!a['aria-labelledby']&&!a.title&&!['none','presentation'].includes(a.role)&&a['aria-hidden']!=='true')fault('image-alternative',file)}
  if(t==='meta'&&a.name?.toLowerCase()==='viewport'&&/(?:user-scalable\s*=\s*(no|0)|maximum-scale\s*=\s*(?:0(?:\.\d+)?|1(?:\.\d+)?)(?:\s*[,;]|\s*$))/i.test(a.content))fault('zoom-disabled',file);
  if(t==='input'&&a.type==='image'&&!a.alt&&!a['aria-label']&&!a['aria-labelledby']&&!a.title)fault('image-button-name',file);
  if(['main','h1','nav','form','header','footer','body','article','dialog'].includes(t)&&outline.length<14)outline.push(t+':'+(a.class||'').split(' ')[0]);
  for(const child of n.childNodes||[])if(child.tagName||child.nodeName==='#document')visit(child);
 }
 visit(doc); if(!hasTitle)fault('page-title',file);
 if(!hasH1&&report.warnings.length<40)report.warnings.push(['Review primary heading',file]);
 const parts=file.split('/'),section=parts.length===1?'root':parts.slice(0,-1).slice(0,2).map(s=>s.replace(/[0-9]+/g,'#')).join('/');
 const key=section+'|'+outline.join('|');
 if(!families.has(key))families.set(key,file);
}
const server=http.createServer((req,res)=>{
 try{
  const u=new URL(req.url,'http://localhost'),segments=decodeURIComponent(u.pathname).split('/').filter(Boolean);
  if(segments.some(s=>s.startsWith('.')||s.includes('\\')||s.includes(':')))throw Error();
  let file=path.join(root,...segments);
  if(fs.statSync(file).isDirectory())file=path.join(file,'index.html');
  const relative=path.relative(root,fs.realpathSync(file));
  if(relative.startsWith('..')||path.isAbsolute(relative)||!fs.statSync(file).isFile())throw Error();
  const ext=path.extname(file).slice(1).toLowerCase();
  res.setHeader('Content-Type',(mime[ext]||'application/octet-stream')+(/^(html?|js|mjs|css|json)$/.test(ext)?'; charset=utf-8':''));
  fs.createReadStream(file).on('error',()=>res.destroy()).pipe(res);
 }catch{res.writeHead(404);res.end()}
});
async function test(){
 walk();if(!files.length)throw Error('No HTML in output');
 if(!files.includes('index.html')&&!setup.entry)throw Error('Missing entry page');
 for(const f of files)structure(f);
 const resizeChecks=setup.textResizeChecks||[];
 const pages=new Set([setup.entry||'index.html',...(setup.paths||[]),...resizeChecks.map(check=>check.file),...process.argv.slice(3)]);
 if(files.length<=12)files.forEach(f=>pages.add(f));
 else {
  const sample=[...families.values()];
  for(const file of sample.slice(0,setup.sampleLimit||18))pages.add(file);
  if(sample.length>pages.size)report.warnings.push(['Additional layout groups require review',sample.length]);
 }
 report.layouts=families.size;report.selected=pages.size;
 await new Promise((resolve,reject)=>server.on('error',reject).listen(0,'127.0.0.1',resolve));
 const base='http://127.0.0.1:'+server.address().port+'/';
 const edge=path.join(process.env['ProgramFiles(x86)']||'','Microsoft','Edge','Application','msedge.exe');
 const browser=await chromium.launch({executablePath:process.env.WCAG_BROWSER||(process.platform==='win32'&&fs.existsSync(edge)?edge:undefined)});
 report.browser=browser.version();
 const archiveHost='https://records.religionofamerica.org/';
 const cases=[...pages].flatMap(file=>[1366,320,768].map(width=>({file,width})));
 let nextCase=0, finished=0;
 async function checkPage(file,width){
   const page=await browser.newPage({viewport:{width,height:850},hasTouch:width<1024,serviceWorkers:'block',reducedMotion:'reduce'});
   page.setDefaultTimeout(12000);
   const rec={file,width,states:[],violations:[],review:[],runtime:0};report.checks.push(rec);
   let stage='initial page';
   const url=(/^(?:milestone|source\/citation)\/cb1[56]\d\d-[a-f0-9]{14}\//.test(file)?archiveHost:base)+file.replace(/(^|\/)index\.html$/i,'$1');
   const timeline=file==='index.html'||/^year\/\d{4}\/index\.html$/.test(file);
   const headings=resizeChecks.filter(check=>check.file===file);
   async function indexReady(){
    await page.locator('#index-filters:not([hidden]) #history-search').waitFor({state:'visible',timeout:25000});
   }
   async function openPage(holdingIndex=false){
    const response=await page.goto(url,{waitUntil:'domcontentloaded',timeout:25000});
    if(!response?.ok())throw Error('Page load failed');
    await page.waitForLoadState('load');
    if(setup.ready && file==='index.html') await page.locator(setup.ready).first().waitFor({state:'attached'});
    if(timeline&&!holdingIndex)await indexReady();
    await page.waitForTimeout(setup.settle||400);
   }
   page.on('pageerror',e=>{rec.runtime++; if(process.env.WCAG_DEBUG)console.error(file,e.message.slice(0,120),e.stack?.split('\n')[1])});
   try{
    // Never reach production during a candidate check. Archive bundles are
    // matched byte for byte against these files by the packaging test.
    await page.route('**/*',async r=>{
     const request=r.request().url();
     if(setup.redirect && request===base+'redirect.js')return r.fulfill({contentType:'application/javascript',body:'/* inspect redirect fallback */'});
     if(request.startsWith(base))return r.continue();
     if(request.startsWith(archiveHost)){
      const u=new URL(request);
      const response=await page.request.get(base+u.pathname.slice(1)+u.search);
      if(!response.ok())rec.runtime++;
      return r.fulfill({response});
     }
     return r.abort();
    });
    await page.addInitScript({content:axe.source});
    // Both counts sit directly over the photograph. axe cannot resolve the
    // composite color. Bound the background using the light overlay over black
    // so that a darker crop at another screen width cannot hide the labels.
    async function checkIndexCounts(state) {
     const findings=await page.evaluate(()=>{
      const rgb=value=>value.match(/[\d.]+/g).map(Number);
      const luminance=channels=>channels.reduce((sum,n,i)=>{
       const s=n/255;
       return sum+[.2126,.7152,.0722][i]*(s<=.04045?s/12.92:((s+.055)/1.055)**2.4);
      },0);
      const overlay=getComputedStyle(document.body,'::before');
      const gradient=overlay.backgroundImage.split('), url(')[0];
      const stops=(gradient.match(/rgba?\([^)]+\)/g)||[]).map(rgb);
      if(!gradient.startsWith('linear-gradient(')||stops.length<2||overlay.opacity!=='1'){
       throw Error('Review the index count contrast check for the changed backdrop');
      }
      const darkest=[0,1,2].map(i=>Math.floor(Math.min(...stops.map(stop=>stop[i]*(stop[3]??1)))));
      return ['#index-count','#result-count'].flatMap(selector=>{
       const label=document.querySelector(selector);
       if(!label?.textContent.trim()) throw Error('Missing count: '+selector);
       const style=getComputedStyle(label);
       const color=rgb(style.color);
       const ratio=(luminance(darkest)+.05)/(luminance(color.slice(0,3))+.05);
       return ratio>=4.5&&style.opacity==='1'&&(color[3]??1)===1
        ? [] : [{target:[selector],reason:'Minimum contrast for opaque count text is 4.5 to 1. Computed '+ratio.toFixed(2)}];
      });
     });
     if(findings.length)rec.violations.push({state,id:'index-count-contrast',sc:['wcag143'],count:findings.length,nodes:findings});
    }
    async function scan(state){
     if(timeline&&(state==='initial'||state==='static index'))await checkIndexCounts(state);
     const result=await page.evaluate(async tags=>{
      const a=await window.axe.run(document,{runOnly:{type:'tag',values:tags},resultTypes:['violations','incomplete']});
      return {violations:a.violations.map(v=>({id:v.id,count:v.nodes.length,sc:v.tags.filter(t=>/^wcag\d{3,}$/.test(t)),nodes:v.nodes.slice(0,5).map(n=>({target:n.target,reason:n.failureSummary?.slice(-250)}))})),review:a.incomplete.map(i=>[i.id,i.nodes.length]),passes:a.passes.length,overflow:document.documentElement.scrollWidth-window.innerWidth};
     },tags);
     rec.states.push(state);rec.violations.push(...result.violations.map(v=>({...v,state})));
     rec.review.push(...result.review);rec.passes=result.passes;rec.overflow=Math.max(rec.overflow||0,result.overflow);
     if(result.overflow>1)rec.violations.push({state,id:'horizontal-overflow-review',count:1});
    }
    async function checkHeadings(phase){
     for (const check of headings) {
      const heading = page.locator(check.selector);
      await heading.waitFor({state: 'visible'});
      const fits = await heading.evaluate(element => {
       const previousStyle = element.getAttribute('style');
       element.style.fontSize = Number.parseFloat(getComputedStyle(element).fontSize) * 2 + 'px';
       element.style.lineHeight = '1.5';
       element.style.letterSpacing = '0.12em';
       element.style.wordSpacing = '0.16em';
       const bounds = element.getBoundingClientRect();
       const text = document.createRange();
       text.selectNodeContents(element);
       const lines = [...text.getClientRects()];
       if (previousStyle === null) element.removeAttribute('style');
       else element.setAttribute('style', previousStyle);
       return lines.length > 0 && lines.every(line => line.left >= bounds.left - 1 && line.right <= bounds.right + 1);
      });
      const state = phase + ' 200% heading size with custom text spacing ' + check.selector;
      rec.states.push(state);
      if (!fits) rec.violations.push({state, id: 'resized-heading-overflow', count: 1});
     }
    }
    // Loading the timeline replaces the event cards. Measure the static nodes
    // before allowing that replacement, then scan their interactive versions.
    if(timeline&&headings.length){
     const asset=base+'assets/events.json';
     let release;
     const held=new Promise(resolve=>{release=resolve});
     const hold=async route=>{await held;await route.fallback()};
     await page.route(asset,hold);
     try{
      stage='static index';
      await openPage(true);
      await page.locator('#index-filters[hidden]').waitFor({state:'attached'});
      await scan(stage);
      await checkHeadings(stage);
     }finally{
      release();
      await page.unroute(asset,hold);
     }
     stage='interactive index';
     await indexReady();
    }else await openPage();
    if(!await page.locator('body').innerText().then(t=>t.trim()))throw Error('No readable page content');
    await scan('initial');
    await checkHeadings('initial');
    if(file==='index.html'||/^milestone\/cb1[56]\d\d-/.test(file)){
     const state='200% root font and increased navigation spacing';
     const fits=await page.evaluate(()=>{
      const elements=[document.documentElement,...document.querySelectorAll('.site-header *')];
      const styles=elements.map(el=>el.getAttribute('style'));
      try{
       document.documentElement.style.setProperty('font-size','200%','important');
       for(const el of elements.slice(1)){
        el.style.setProperty('letter-spacing','.12em','important');
        el.style.setProperty('word-spacing','.16em','important');
        el.style.setProperty('line-height','1.5','important');
       }
       return document.documentElement.scrollWidth<=innerWidth+1 &&
        [...document.querySelectorAll('.site-header a, .year-grid .year-cell, .decade-top .text-button, .nearby-card h4')].every(a=>a.scrollWidth<=a.clientWidth+1);
      }finally{
       elements.forEach((el,i)=>styles[i]===null?el.removeAttribute('style'):el.setAttribute('style',styles[i]));
      }
     });
     rec.states.push(state);
     if(!fits)rec.violations.push({state,id:'enlarged-navigation-overflow',count:1});
    }
    await page.keyboard.press('Tab');
    rec.focus=await page.evaluate(()=>{const el=document.activeElement;return el&&el!==document.body?el.tagName:null});
    if(!rec.focus&&await page.locator('a[href]:visible, button:visible:enabled, input:visible:enabled, select:visible:enabled, summary:visible').count())throw Error('First Tab did not reach an interactive element');
    const probes=(setup.probes||[]).filter(p=>p.file===file&&(!p.width||p.width===width));
    for(const [index,probe] of probes.entries()){
     stage=probe.name;
     const asset=probe.holdUntilFocused && new URL(probe.holdUntilFocused,base).href;
     let release, holdAsset;
     if(asset){
      const held=new Promise(resolve=>{release=resolve});
      holdAsset=async route=>{await held;await route.fallback()};
      await page.route(asset,holdAsset);
     }
     const control=page.locator(probe.selector).first();
     try{
      if(index>0||asset){
       await openPage(Boolean(asset));
       await page.keyboard.press('Tab');
      }
      // Large map datasets can still be loading when the static HTML is ready.
      // Only the readiness wait changes. Keep interaction timeouts independent.
      if(probe.ready)await page.locator(probe.ready).first().waitFor({state:'visible',timeout:probe.readyTimeoutMs ?? 12000});
      await control.waitFor({state:'visible'});
      const focused=await control.evaluate(element=>{
       element.focus();
       return element===document.activeElement;
      });
      if(!focused)throw Error('Control did not receive keyboard focus');
      release?.();
      if(probe.text)await page.keyboard.type(probe.text);
      if(probe.key)await page.keyboard.press(probe.key);
      if(probe.destination)await page.waitForURL(new URL(probe.destination,base).href,{waitUntil:'domcontentloaded'});
      await page.waitForTimeout(350);
      if(probe.expect)await page.locator(probe.expect).first().waitFor({state:'visible',timeout:asset?12000:4000});
      if(asset&&!await control.evaluate(element=>element===document.activeElement))throw Error('Control lost keyboard focus while loading the resource');
      await scan(probe.name);
      if(probe.dismiss)await page.keyboard.press(probe.dismiss);
     }finally{
      if(asset){
       release();
       await page.unroute(asset,holdAsset);
      }
     }
    }
    if(rec.runtime)throw Error('Uncaught page error. Check required services and scripts.');
   }catch(e){report.errors.push([file,width,stage,e.message.split('\n')[0].slice(0,160)])}
   finally{await page.close()}
 }
 try{
  const workers=Array.from({length:Math.min(3,os.availableParallelism(),cases.length)},async()=>{
   while(nextCase<cases.length){
    const {file,width}=cases[nextCase++];
    await checkPage(file,width);
    finished++;
    if(finished%100===0)console.log(finished+' of '+cases.length+' browser cases checked');
   }
  });
  for(const result of await Promise.allSettled(workers)){
   if(result.status==='rejected')report.errors.push([result.reason.message.split('\n')[0]]);
  }
 }finally{await browser.close()}
}
test().catch(e=>report.errors.push([e.message.split('\n')[0]])).finally(()=>{
 server.close();
 const issues=report.checks.flatMap(c=>c.violations.map(v=>[c.file,c.width,v.state,v.id,v.count]));
 console.log(report.html+' HTML files, '+report.checks.length+' browser cases, '+issues.length+' rule/state findings, '+report.errors.length+' test errors');
 if(process.env.WCAG_REPORT)fs.writeFileSync(process.env.WCAG_REPORT,JSON.stringify(report,null,2));
 if(issues.length||report.errors.length||Object.keys(report.findings).length||!report.checks.length){
  console.error(report.findings,report.samples.slice(0,6),issues.slice(0,40),report.errors.slice(0,8));process.exitCode=1
 }
 console.log('Review axe incomplete results, visual and assistive technology behavior before release. A passing scan cannot establish conformance.');
})
