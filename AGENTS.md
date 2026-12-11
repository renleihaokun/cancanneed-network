# Project Operating Rules

## Product constraints

- Keep the existing visual design, HTML structure, CSS layout, and Liquid Glass rendering approach unchanged unless a task explicitly requests a redesign.
- The public site is `https://ip.nemui.cn`.
- The public backup mirror is `https://ipv4.4848488.xyz`.
- Both domains must continue to serve the full page and API independently. Do not add a redirect between them.
- The AI analysis feature uses the existing free `GLM-4-Flash-250414` model with no paid fallback. Do not replace the model or add AI rate limiting unless explicitly requested.

## Architecture

- Cloudflare Worker + Hono for APIs and static-asset fallback.
- Static files live in `public/` and are served through the `ASSETS` binding.
- `run_worker_first = true` is intentional: Worker middleware must run before static assets so CSP and security headers apply consistently.
- Keep the application framework-free on the client: native HTML, CSS, and ES modules.

## Tooling

- Use Node.js 24 locally and in CI.
- Run tests through `scripts/run-vitest.mjs`; do not bypass its workspace temp isolation.
- Use npm `10.9.2`; it is pinned in `package.json`.
- Regenerate `package-lock.json` only with `npx npm@10.9.2 install`.
- Generated Worker bindings live in `worker-configuration.d.ts`; regenerate with `npm run types:generate`.
- `@cloudflare/workers-types` is not a direct dependency; runtime globals come from the generated file.
- Do not hand-edit generated Worker types.
- A monitoring task may be marked complete only if its last successful round is within two intervals of the deadline. Post-deadline checks are separate verification, not monitoring coverage.

## Required checks

Before handing off a code change, run:

```bash
npm ci
npm run lint
npm run typecheck
npm run types:check
npm test
npm run test:coverage
npm run audit:prod
npm run deploy:dry-run
```

For UI-facing work, also verify the page in a browser after starting `npm run dev`.

## Repository hygiene

- Do not commit `node_modules`, `.wrangler`, `.wrangler-dry-run-check`, coverage output, local browser profiles, or temporary logs.
- Personal editor/agent configuration belongs in local ignored files, not shared project config.
- Keep current behavior and tests aligned; update docs when an API, domain, cache, security header, or deployment behavior changes.

## Documentation

- `README.md` is the public/API entry point.
- `REFACTORING.md` describes architecture and request flow.
- `TESTING.md` describes test commands and coverage.
- `CODE_REVIEW_FIXES.md` is a historical review log, not the current specification.
- `docs/PRIVACY.md` and `docs/TROUBLESHOOTING.md` are the canonical privacy and troubleshooting pages.
