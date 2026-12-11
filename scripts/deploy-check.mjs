#!/usr/bin/env node
import { spawn } from 'node:child_process';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const npmCli = process.env.npm_execpath;
const command = npmCli ? process.execPath : 'npm';
const commandPrefix = npmCli ? [npmCli] : [];

const steps = [
  ['run', 'typecheck'],
  ['run', 'lint'],
  ['run', 'types:check'],
  ['test'],
  ['run', 'test:coverage'],
  ['run', 'audit:prod'],
  ['run', 'deploy:dry-run'],
];

function run(args) {
  return new Promise((resolveStep, rejectStep) => {
    console.log('\n> npm ' + args.join(' '));
    const child = spawn(command, [...commandPrefix, ...args], {
      cwd: root,
      env: process.env,
      stdio: 'inherit',
      shell: !npmCli && process.platform === 'win32',
    });
    child.on('error', rejectStep);
    child.on('exit', (code, signal) => {
      if (signal) {
        rejectStep(new Error('npm ' + args.join(' ') + ' terminated by ' + signal));
        return;
      }
      if (code !== 0) {
        rejectStep(new Error('npm ' + args.join(' ') + ' exited with ' + code));
        return;
      }
      resolveStep();
    });
  });
}

try {
  for (const args of steps) await run(args);
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
}
