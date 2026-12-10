#!/usr/bin/env node
import { mkdirSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const isTypes = process.argv[2] === 'types';
const toolRoot = resolve(root, isTypes ? '.typegen-temp' : '.wrangler-dry-run-check');
const home = resolve(toolRoot, 'home');
const logs = resolve(toolRoot, 'logs');
const cache = resolve(toolRoot, 'cache');
const temp = resolve(toolRoot, 'tmp');
for (const dir of [home, logs, cache, temp]) mkdirSync(dir, { recursive: true });

const env = {
  ...process.env,
  HOME: home,
  USERPROFILE: home,
  XDG_CONFIG_HOME: resolve(home, '.config'),
  XDG_CACHE_HOME: cache,
  WRANGLER_LOG_PATH: logs,
  TEMP: temp,
  TMP: temp,
  TMPDIR: temp,
  WRANGLER_SEND_METRICS: 'false',
};

delete env.CLOUDFLARE_API_TOKEN;
delete env.CLOUDFLARE_API_KEY;
delete env.CLOUDFLARE_EMAIL;

const wranglerBin = resolve(root, 'node_modules', 'wrangler', 'bin', 'wrangler.js');
const child = spawn(process.execPath, [wranglerBin, ...process.argv.slice(2)], {
  cwd: root,
  env,
  stdio: 'inherit',
});

child.on('exit', (code, signal) => {
  if (signal) process.kill(process.pid, signal);
  process.exit(code ?? 1);
});
