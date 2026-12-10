# Troubleshooting

## Windows / sandboxed environments

### Vitest fails with `EPERM` during rename

`npm test`, `npm run test:watch`, and `npm run test:coverage` run through `scripts/run-vitest.mjs`. The wrapper creates `.test-temp` in the workspace and sets `TEMP`, `TMP`, `TMPDIR`, and `VITE_CACHE_DIR` before starting Vitest. No manual environment setup is required.

### Wrangler logs or startup fail with `EPERM`

Wrangler can try to write under `%USERPROFILE%\.wrangler`. `scripts/run-wrangler.mjs` isolates `HOME`, `USERPROFILE`, logs, cache, and temp directories inside `.typegen-temp` or `.wrangler-dry-run-check` for type generation and dry-run. It also removes Cloudflare API credentials from the child environment so a dry-run cannot accidentally deploy.

### npm ci fails with `EPERM` on Windows

On some restricted Windows mounts npm's default parallel directory creation can fail. Use npm 10.9.2 with a writable cache and shallow install strategy:

```powershell
$cache = Join-Path $PWD '.npm-upgrade-cache'
$env:NPM_CONFIG_CACHE = $cache
New-Item -ItemType Directory -Force -Path $cache | Out-Null
npx --yes npm@10.9.2 ci --install-strategy=shallow
```

This is a local workaround; CI and Cloudflare Workers Builds should use the normal `npm ci` command.

## npm lockfile

Cloudflare Workers Builds uses npm `10.9.2`. The project pins it through `packageManager`. If npm 11 creates or rewrites the lockfile, `npm ci` may fail on Cloudflare. Regenerate it with:

```bash
npx npm@10.9.2 install
```

## Coverage command

`npm run test:coverage` requires the matching `@vitest/coverage-v8` package. Both Vitest and the coverage provider are pinned to `5.1.2`. If the provider version drifts, update both together.
