// Public archive of already published reading pages. R2 stays private.
// The only upstream inputs are the release manifest and its checksummed bundles.
const PRIMARY = 'https://americanreligioushistory.com';
const SITE = 'https://records.religionofamerica.org';
const ROOT = PRIMARY + '/assets/colonial/';
const INDEX = 'public/manifest.json';
const article = /^\/(?:milestone|source\/citation)\/cb(1[56]\d\d)-[a-f0-9]{14}\/$/;
const primaryPage = /^(?:\/|\/(?:about|map|sources|year|sources\/coverage|sources\/catalog)\/|\/(?:year|sources\/year)\/\d{4}\/)$/;
const linkedAsset = /^\/(?:reading\.css|manifest\.webmanifest|assets\/(?:emblem\.svg|app-icon-192\.png|app-icon-512\.png|christ-the-redeemer-rio\.jpg|navigation-icons\.svg))$/;

async function download(file, limit) {
  const response = await fetch(ROOT + file, {redirect:'error', cf:{cacheTtl: file === 'manifest.json' ? 60 : 86400}});
  if (!response.ok || Number(response.headers.get('content-length')) > limit) throw Error('Archive file unavailable');
  const bytes = await response.arrayBuffer();
  if (bytes.byteLength > limit) throw Error('Unexpected archive size');
  return bytes;
}

async function catalogue(bucket) {
  const old = await bucket.get(INDEX);
  if (old && Date.now() - old.uploaded.getTime() < 600000) return old.json();
  try {
    const bytes = await download('manifest.json', 64000);
    const index = JSON.parse(new TextDecoder().decode(bytes));
    if (index.origin !== SITE || !index.bundles?.sitemap ||
        Object.entries(index.bundles).some(([k,v]) => !/^(sitemap|1[56]\d\d)$/.test(k) || !/^[a-f0-9]{64}$/.test(v))) {
      throw Error('Invalid manifest');
    }
    await bucket.put(INDEX, bytes);
    return index;
  } catch (error) {
    if (old) return old.json();
    throw error;
  }
}

async function bundle(bucket, file, hash) {
  const stored = await bucket.get('public/' + file);
  if (stored) return stored.body;
  const bytes = await download(file, 2000000);
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  const hex = Array.from(digest, n => n.toString(16).padStart(2, '0')).join('');
  if (hash !== hex) throw Error('Invalid bundle');
  await bucket.put('public/' + file, bytes);
  return new Response(bytes).body;
}

function serve(method, text, type, status = 200) {
  return new Response(method === 'HEAD' ? null : text, {status, headers:{
    'Content-Type': type + '; charset=utf-8',
    'X-Content-Type-Options':'nosniff',
    'Cache-Control':status === 200 ? 'public, max-age=300' : 'no-store',
    'Referrer-Policy':'strict-origin-when-cross-origin',
    'Content-Security-Policy':"default-src 'none'; img-src 'self' " + PRIMARY + " data:; style-src 'self' https://fonts.googleapis.com " + PRIMARY + "; manifest-src 'self' " + PRIMARY + "; font-src 'self' https://fonts.gstatic.com " + PRIMARY + " data:; base-uri 'none'; object-src 'none'; form-action 'none'"
  }});
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url), path = url.pathname, {method} = request;
    const missing = () => serve(method, 'Record not found.', 'text/plain', 404);
    if (url.origin !== SITE) return missing();
    if (method !== 'GET' && method !== 'HEAD') return new Response(null, {status:405,headers:{Allow:'GET, HEAD'}});
    if (path === '/robots.txt') return serve(method, 'Sitemap: ' + SITE + '/sitemap.xml\n', 'text/plain');
    if (primaryPage.test(path) || linkedAsset.test(path)) {
      const version = linkedAsset.test(path) && /^\?v=\d+$/.test(url.search) ? url.search : '';
      return Response.redirect(PRIMARY + path + version, 302);
    }
    const key = path === '/sitemap.xml' ? 'sitemap' : article.exec(path)?.[1];
    if (!key) return missing();
    try {
      const index = await catalogue(env.ARCHIVE);
      const hash = index.bundles[key];
      if (!hash) return missing();
      const body = await bundle(env.ARCHIVE, key + '-' + hash + '.bin', hash);
      const text = new Response(body.pipeThrough(new DecompressionStream('gzip')));
      if (key === 'sitemap') return serve(method, await text.text(), 'application/xml');
      const records = await text.json();
      if (!Object.hasOwn(records,path)) return missing();
      return serve(method, records[path], 'text/html');
    } catch {
      return serve(method, 'The archive is temporarily unavailable. Please try again shortly.', 'text/plain', 503);
    }
  }
};
