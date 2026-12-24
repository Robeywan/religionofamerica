import assert from 'node:assert/strict';
import vm from 'node:vm';
import {test} from 'node:test';
import redirect from '../scripts/legacy-domain-redirect.mjs';

test('the legacy domain forwards both hostnames with the original path and query', () => {
  const path = '/year/1943/?revision=one&q=war%20relief';
  for (const origin of [
    'http://religionofamerica.org', 'https://religionofamerica.org',
    'http://www.religionofamerica.org', 'https://www.religionofamerica.org'
  ]) {
    const reply = redirect.fetch(new Request(origin + path, {method: 'HEAD'}));
    assert.equal(reply.status, 301);
    assert.equal(reply.headers.get('location'), 'https://americanreligioushistory.com' + path);
  }

  const reply = redirect.fetch(new Request('https://religionofamerica.org//example.org/path'));
  assert.equal(new URL(reply.headers.get('location')).host, 'americanreligioushistory.com');
});

test('an existing installation can update its worker, follow the alias online and read a cached page offline', async () => {
  const alias = 'https://religionofamerica.org/';
  const reply = redirect.fetch(new Request(alias + 'sw.js'));
  assert.equal(reply.status, 200);
  assert.match(reply.headers.get('content-type'), /^text\/javascript/);

  const callbacks = new Map();
  const cached = new Response('Saved reading page');
  const networkRedirect = Response.redirect('https://americanreligioushistory.com/year/1943/', 301);
  let offline = false;
  vm.runInNewContext(await reply.text(), {
    self: {
      location: new URL(alias),
      registration: {scope: alias},
      addEventListener: (event, callback) => callbacks.set(event, callback)
    },
    URL,
    Response,
    caches: {match: () => cached},
    fetch: async () => {
      if (offline) throw new TypeError('Offline');
      return networkRedirect;
    }
  });

  async function navigate() {
    let response;
    callbacks.get('fetch')({
      request: {url: alias + 'year/1943/', method: 'GET', mode: 'navigate'},
      respondWith: result => { response = result; }
    });
    return response;
  }
  assert.equal(await navigate(), networkRedirect);
  offline = true;
  assert.equal(await navigate(), cached);
});
