# nfsu2-cfpage

This repo holds the built page for Cloudflare Pages (module-only build) and the small
function that serves `game.wasm` from Backblaze B2.

It has no game data and no `game.wasm`.

## Cloudflare Pages settings

- Framework preset: None
- Build command: leave empty
- Build output directory: `dist`
- Environment variables:
  - `B2_KEY_ID`
  - `B2_APP_KEY`
  - `B2_BUCKET`
  - `B2_ENDPOINT` (only if you use another endpoint)

The `functions/` folder must stay in the repo root (not inside `dist/`).

## On the site

Open `/backup.html` first and load `nfsu2-preload.bin`, then open the game.
Do not press "Preload the game data" here: this build has no `/data/` route.

## Fix in this build

When the game module fails to load, the page now shows the reason, shows the
"Download log" button, and retries fetch the game file fresh (no browser cache).
