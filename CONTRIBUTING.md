# Contributing

## Before you start

Read `AGENTS.md`. The project must keep its current visual design and framework-free frontend unless a change explicitly asks for a redesign.

## Branches and commits

- Branch from `main`.
- Keep commits focused; do not mix dependency upgrades, API behavior changes, and documentation cleanup in one commit when they can be reviewed independently.
- Use conventional prefixes such as `fix:`, `feat:`, `docs:`, `test:`, and `chore:`.
- Do not force-push `main`.

## Compatibility requirements

- Keep both public domains working independently:
  - `https://ip.nemui.cn`
  - `https://ipv4.4848488.xyz`
- Preserve old compatibility routes:
  - `/?act=xxx` redirects to `/api/legacy?act=xxx`
  - `/api/legacy` dispatches to the matching handler
  - AI analysis requires POST
- Do not change the public API response shapes without updating tests and README.
- Do not change CSP, cache, or CORS behavior without a regression test.
- Do not upgrade `package-lock.json` with npm 11+; use `npx npm@10.9.2`.
- Keep `public/` visual files unchanged unless the task explicitly requests a redesign; never run a formatter across `public/`.

## Verification

Run the commands in `AGENTS.md`. For UI changes, start the app with `npm run dev` and check both desktop and mobile layouts.

## Pull requests

Describe:

- what changed
- why it changed
- verification commands and results
- deployment or rollback notes
- whether either public domain is affected
