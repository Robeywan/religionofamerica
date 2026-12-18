'use strict';

const offlineResearch = (() => {
  const supported = 'caches' in globalThis;
  const gzipSupported = typeof CompressionStream === 'function' && typeof DecompressionStream === 'function';
  const snapshotPrefix = 'religion-of-america-research-v1-';
  const settingsCache = 'religion-of-america-research-settings';
  const snapshotKey = new URL('/offline-research-snapshot', location.origin).href;
  const fileUrl = file => new URL('/assets/' + file, location.origin).href;
  const manifestFiles = ['state-year-research.json', 'modern-state-records.json'];
  const exportFiles = [
    'modern-source-catalog.csv', 'modern-source-catalog.json',
    'research-gap-review.csv', 'research-gap-review.json',
    'survey-source-guide.csv', 'survey-source-guide.json',
  ];

  async function openSaved() {
    if (!supported) return null;
    const marker = await caches.match(snapshotKey, {cacheName: settingsCache});
    const name = await marker?.text();
    if (!name?.startsWith(snapshotPrefix) || !await caches.has(name)) return null;
    return caches.open(name);
  }

  async function requestFile(file) {
    const response = await fetch(fileUrl(file), {cache: 'no-cache'});
    if (!response.ok || !response.body) throw new Error('Unable to save ' + file);
    return response;
  }

  async function saveFile(cache, file, response) {
    const headers = {'Content-Type': response.headers.get('Content-Type') || 'application/octet-stream'};
    let body = response.body;
    if (gzipSupported) {
      body = body.pipeThrough(new CompressionStream('gzip'));
      headers['X-Offline-Compression'] = 'gzip';
    }
    await cache.put(fileUrl(file), new Response(body, {headers}));
  }

  async function readFile(cache, file) {
    const response = await cache.match(fileUrl(file));
    if (!response || response.headers.get('X-Offline-Compression') !== 'gzip') return response;
    return new Response(response.body.pipeThrough(new DecompressionStream('gzip')), {
      headers: {'Content-Type': response.headers.get('Content-Type')},
    });
  }

  async function readJSON(cache, file) {
    const response = await readFile(cache, file);
    if (!response) throw new Error('Offline data is missing ' + file);
    return response.json();
  }

  async function exportBlob(file) {
    if (navigator.onLine !== false) {
      const blob = await requestFile(file).then(response => response.blob()).catch(() => null);
      if (blob) return blob;
    }
    const cache = await openSaved();
    const response = cache && await readFile(cache, file);
    if (!response) throw new Error('Offline download is missing ' + file);
    return response.blob();
  }

  async function discardSnapshots(names, keep) {
    await Promise.all(names.filter(name => name?.startsWith(snapshotPrefix) && name !== keep)
      .map(name => caches.delete(name).catch(() => {})));
  }

  async function saveSnapshot(dataFiles, onProgress, locked) {
    const settings = await caches.open(settingsCache);
    const previous = await (await settings.match(snapshotKey))?.text();
    if (locked) await discardSnapshots(await caches.keys(), previous);

    const name = snapshotPrefix + crypto.randomUUID();
    const cache = await caches.open(name);
    const files = new Set([...dataFiles, ...exportFiles]);
    let completed = 0;

    try {
      for (const file of manifestFiles) {
        const response = await requestFile(file);
        const {snapshotFiles = []} = await response.clone().json();
        const partName = new RegExp('^' + file.slice(0, -5) + '-part-\\d+\\.json$');
        if (!Array.isArray(snapshotFiles) || snapshotFiles.some(part => typeof part !== 'string' || !partName.test(part))) {
          throw new Error('Invalid offline research file list');
        }
        for (const part of snapshotFiles) files.add(part);
        await saveFile(cache, file, response);
        files.delete(file);
        completed++;
      }

      const total = completed + files.size;
      onProgress(completed, total);
      for (const file of files) {
        await saveFile(cache, file, await requestFile(file));
        onProgress(++completed, total);
      }
      // Keep the previous snapshot available until every file in its replacement is saved.
      await settings.put(snapshotKey, new Response(name));
    } catch (error) {
      await caches.delete(name).catch(() => {});
      throw error;
    }

    await discardSnapshots([previous], name);
  }

  function save(dataFiles, onProgress) {
    const locks = navigator.locks;
    return locks
      ? locks.request(settingsCache, () => saveSnapshot(dataFiles, onProgress, true))
      : saveSnapshot(dataFiles, onProgress, false);
  }

  return {supported, exportFiles, openSaved, readJSON, exportBlob, save};
})();
