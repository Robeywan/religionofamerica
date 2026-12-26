// Run on a fresh CI checkout, after the build, HTML tests and browser checks.
// Only omit HTML already present byte for byte in an archive bundle.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {RECORDS_ORIGIN} from '../yearly-index.js';

const dist = fileURLToPath(new URL('../dist/', import.meta.url));
const target = fileURLToPath(new URL('../pages-dist/', import.meta.url));
const check = process.argv.includes('--check');
const assets = path.join(dist, 'assets', 'colonial');
const manifest = JSON.parse(fs.readFileSync(path.join(assets, 'manifest.json'), 'utf8'));
if (manifest.origin !== RECORDS_ORIGIN || !manifest.bundles.sitemap) throw Error('Invalid archive manifest');
const bundled = new Set();
for (const [key, digest] of Object.entries(manifest.bundles)) {
  if (!/^(?:sitemap|1[56]\d\d)$/.test(key) || !/^[a-f0-9]{64}$/.test(digest)) throw Error('Invalid bundle name');
  const file = fs.readFileSync(path.join(assets, key + '-' + digest + '.bin'));
  if (createHash('sha256').update(file).digest('hex') !== digest) throw Error('Bundle mismatch for ' + key);
  if (key === 'sitemap') continue;
  const pages = JSON.parse(gunzipSync(file));
  for (const [address, html] of Object.entries(pages)) {
    if (!new RegExp('^/(milestone|source/citation)/cb' + key + '-[a-f0-9]{14}/$').test(address)) throw Error(address);
    const name = address.slice(1) + 'index.html';
    if (bundled.has(name) || !html.includes('rel="canonical" href="' + RECORDS_ORIGIN + address + '"') ||
        fs.readFileSync(path.join(dist, name), 'utf8') !== html) throw Error('Archive mismatch at ' + address);
    bundled.add(name);
  }
}
const count = bundled.size;
let size = 0;
function publish(relative) {
  if (!check) fs.mkdirSync(path.join(target, relative));
  for (const entry of fs.readdirSync(path.join(dist, relative), {withFileTypes: true})) {
    const name = relative + entry.name;
    if (entry.isDirectory()) {
      if (!bundled.delete(name + '/index.html')) {
        publish(name + '/');
      } else if (fs.readdirSync(path.join(dist, name)).join() !== 'index.html') {
        throw Error('Unexpected additional content in ' + name);
      }
    } else {
      if (!entry.isFile()) throw Error('Unexpected non-file in output ' + name);
      const source = path.join(dist, name);
      size += fs.statSync(source).size;
      if (!check) fs.linkSync(source, path.join(target, name));
    }
  }
}
publish('');
console.log(size + ' bytes on GitHub Pages including bundles for ' + count + ' archived pages');
if (bundled.size || !count || size >= 1_000_000_000) throw Error('Check archive coverage and Pages capacity before publishing');
