#!/usr/bin/env node
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const bases = [
  process.env.PRIMARY_URL || 'https://ip.nemui.cn',
  process.env.BACKUP_URL || 'https://ipv4.4848488.xyz',
].map((value) => new URL(value));

const root = resolve(import.meta.dirname, '..');

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

const appSource = await readFile(resolve(root, 'src/app.ts'), 'utf8');
assert(appSource.includes('https://static.cloudflareinsights.com'), 'CSP source missing Analytics script origin');
assert(appSource.includes('https://cloudflareinsights.com'), 'CSP source missing Analytics connect origin');

const htmlHeaders = {
  accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
};

function delay(ms) {
  return new Promise((resolveDelay) => setTimeout(resolveDelay, ms));
}

function header(response, name) {
  return response.headers.get(name) || '';
}

async function cancel(response) {
  await response.body?.cancel();
}

async function fetchHomeWithCsp(rootUrl) {
  let lastCsp = '';
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    const home = await fetch(rootUrl, {
      headers: { ...htmlHeaders, 'cache-control': 'no-cache' },
      cache: 'no-store',
    });
    assert(home.status === 200, 'home status ' + home.status);
    assert(header(home, 'content-type').includes('text/html'), 'home content-type');
    const html = (await home.text()).toLowerCase();
    assert(html.includes('static.cloudflareinsights.com'), 'analytics script missing in HTML');

    const liveCsp = header(home, 'content-security-policy');
    const liveScriptSrc = liveCsp.split(';').map((part) => part.trim()).find((part) => part.startsWith('script-src')) || '';
    const liveConnectSrc = liveCsp.split(';').map((part) => part.trim()).find((part) => part.startsWith('connect-src')) || '';
    if (liveScriptSrc.includes('static.cloudflareinsights.com') && liveConnectSrc.includes('cloudflareinsights.com')) {
      console.log('live CSP: Analytics allowed');
      return home;
    }

    lastCsp = liveCsp;
    if (!liveCsp) throw new Error('home is missing Content-Security-Policy');
    if (attempt < 3) await delay(1500);
  }

  throw new Error('live CSP does not allow Analytics: ' + lastCsp);
}

async function checkBase(base) {
  const rootUrl = new URL('/', base);
  console.log('== ' + rootUrl.href + ' ==');

  const home = await fetchHomeWithCsp(rootUrl);
  assert(header(home, 'x-content-type-options') === 'nosniff', 'missing nosniff');
  assert(header(home, 'x-frame-options') === 'DENY', 'missing frame denial');

  const ip = await fetch(new URL('/api/ip', base));
  assert(ip.status === 200, '/api/ip status ' + ip.status);
  assert(header(ip, 'content-type').includes('application/json'), '/api/ip content-type');
  assert(header(ip, 'cache-control').includes('no-store'), '/api/ip cache-control');
  assert(header(ip, 'access-control-allow-origin') === '*', '/api/ip CORS');
  const ipData = await ip.json();
  assert(typeof ipData?.ip === 'string' && ipData.ip.length > 0, '/api/ip shape');

  const ping = await fetch(new URL('/api/ping', base));
  assert(ping.status === 200, '/api/ping status ' + ping.status);
  assert((await ping.text()).trim() === 'pong', '/api/ping body');

  const locationsResponse = await fetch(new URL('/api/speed/locations', base));
  assert(locationsResponse.status === 200, '/api/speed/locations status ' + locationsResponse.status);
  const locations = await locationsResponse.json();
  assert(Array.isArray(locations) && locations.length > 0, '/api/speed/locations shape');
  const location = locations[0];
  for (const field of ['iata', 'lat', 'lon', 'cca2', 'region', 'city']) {
    assert(field in location, '/api/speed/locations missing ' + field);
  }

  const download = await fetch(new URL('/api/speed/download?bytes=1000000', base));
  assert(download.status === 200, '/api/speed/download status ' + download.status);
  assert(header(download, 'cache-control').includes('no-store'), '/api/speed/download cache-control');
  let downloaded = 0;
  if (download.body) {
    for await (const chunk of download.body) downloaded += chunk.byteLength;
  }
  assert(downloaded >= 1_000_000, '/api/speed/download body too small: ' + downloaded);

  let analyze;
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    analyze = await fetch(new URL('/api/analyze', base), {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ connection_ip: '203.0.113.1', isp: '测试' }),
    });
    if (analyze.status === 200) break;
    if (attempt < 3) await delay(1500);
  }
  if (analyze.status !== 200) {
    const errorBody = await analyze.text();
    throw new Error('/api/analyze status ' + analyze.status + ': ' + errorBody.slice(0, 200));
  }
  assert(header(analyze, 'content-type').includes('text/plain'), '/api/analyze content-type');
  assert(header(analyze, 'cache-control').includes('no-store'), '/api/analyze cache-control');
  const analysis = await analyze.text();
  assert(analysis.length > 0, '/api/analyze empty body');

  const unknown = await fetch(new URL('/api/unknown', base));
  assert(unknown.status === 404, '/api/unknown status ' + unknown.status);
  assert(header(unknown, 'content-type').includes('application/json'), '/api/unknown content-type');
  const unknownData = await unknown.json();
  assert(unknownData?.error?.code === 'NOT_FOUND', '/api/unknown JSON error');

  const legacy = await fetch(new URL('/?act=ping', base), { redirect: 'manual' });
  assert(legacy.status === 302, '/?act=ping status ' + legacy.status);
  const locationHeader = header(legacy, 'location');
  assert(locationHeader === new URL('/api/legacy?act=ping', base).href, '/?act=ping location ' + locationHeader);

  const css = await fetch(new URL('/styles.css', base));
  assert(css.status === 200, '/styles.css status ' + css.status);
  assert(header(css, 'content-type').includes('text/css'), '/styles.css content-type');
  assert(header(css, 'cache-control').length > 0, '/styles.css cache-control missing');
  await cancel(css);
}

for (const base of bases) {
  await checkBase(base);
}

console.log('All production smoke tests passed.');
