# ADinQ website

Use Node.js 24 LTS (24.15 or newer). Run `nvm use` and `npm ci` before building.
Set the Cloudflare Pages build environment to Node.js 24 as well (`NODE_VERSION=24`).

Development and deploy scripts in [package.json](./package.json).

## CMS

The site imports [framecore-cms](https://github.com/ArtMooney/framecore-cms),
pinned to `0.3.3` in `package.json` and `package-lock.json`. The module provides
`/admin`, `/cms/*` and CMS styles. Keep site-specific tables, fields and content
templates in `server/cms.config.ts`; the schema and migrations stay in this repo.
Existing content and administrator accounts need no database migration.

Copy `.env.example` to `.env` for a new checkout and fill in the site's values.
The existing `NUXT_USERNAME` / `NUXT_USERPASS` and matching public variables
remain supported. Set `NUXT_CMS_SESSION_PASSWORD` to a random secret of at least
32 characters, generated with `openssl rand -hex 32`. Keep it stable and private.
Set a separate secret in each Cloudflare Pages production/preview environment
before deploying. Administrators must log in again after this upgrade; the site's
middleware removes the old `loginStore` credential cookie.

Password emails use the existing Mailgun key and sender. The sending domain
defaults to `mg.framecore.se`; override it with `NUXT_CMS_MAILGUN_DOMAIN` and,
if needed, `NUXT_CMS_MAILGUN_BASE_URL` (default `https://api.eu.mailgun.net`).
Cloudflare must provide the existing `DB` (D1) and `FILES` (R2) bindings.

For local CMS development, run `npm install ../framecore-cms` with the repositories
side by side, then restart the dev server. Before committing or deploying, restore
the released dependency with `npm install "github:ArtMooney/framecore-cms#0.3.3"`
and commit both package files.
