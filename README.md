# ADinQ website

Use Node.js 24 LTS (24.15 or newer). Run `nvm use` and `npm ci` before building.
Set the Cloudflare Pages build environment to Node.js 24 as well (`NODE_VERSION=24`).

See [package.json](./package.json) for development and build scripts.

## CMS

The site imports [framecore-cms](https://github.com/ArtMooney/framecore-cms),
pinned to `0.3.3` in `package.json` and `package-lock.json`. The module provides
`/admin`, `/cms/*` and CMS styles. Keep site-specific tables, fields and content
templates in `server/cms.config.ts`. The schema and migrations stay in this repo.
The CMS upgrade requires no database migration for existing content or administrator accounts.

Copy `.env.example` to `.env` for a new checkout and fill in the site's values.
The existing `NUXT_USERNAME` / `NUXT_USERPASS` and matching public variables
remain supported. Set `NUXT_CMS_SESSION_PASSWORD` to a random secret of at least
32 characters, generated with `openssl rand -hex 32`. Keep it stable and private.
Set a separate secret in each Cloudflare Pages production/preview environment
before deploying. The site's middleware removes the old `loginStore` credential
cookie, so administrators must log in again after the upgrade.

Password emails use the existing Mailgun key and sender. The sending domain
defaults to `mg.framecore.se`. Use `NUXT_CMS_MAILGUN_DOMAIN` to change the domain
and `NUXT_CMS_MAILGUN_BASE_URL` to change the API endpoint (default `https://api.eu.mailgun.net`).
Cloudflare must provide the existing `DB` (D1) and `FILES` (R2) bindings.

For local CMS development, run `npm install ../framecore-cms` with the repositories
side by side, then restart the dev server. Before committing or deploying, restore
the released dependency with `npm install "github:ArtMooney/framecore-cms#0.3.3"`
and commit both package files.

## Price picker

The pricing page at `/priser` links to the price picker at `/prisvaljare`. Nitro
calculates prices and checks permissions on the server. Separate D1 tables store
the price catalog, screen occupancy and staff sessions outside the public CMS content.

Keep the client's source files outside the repository. Never run the client's
HTML or scripts to update the site.

### Database setup

Apply each migration **once**, in order, to an existing ADinQ database. If you
have already applied `0006`, run only `0007`. Use Wrangler directly because the
repository does not contain the earlier Drizzle SQL files.

These commands target the local database.

```sh
npx wrangler d1 execute adinq --local --file=migrations/0006_price_picker.sql
npx wrangler d1 execute adinq --local --file=migrations/0007_price_picker_images.sql
```

For production, replace `--local` with `--remote` only for migrations that have
not yet run. Preview and production currently share the same D1 database.
Check the target database before deploying.

### Pricing and occupancy data

The migrations create the tables and populate the initial settings and image
mappings. Each new database also needs two JSON snapshots. Both use the `data`
column of the row with `id = 1`.

| Table | Contents |
| --- | --- |
| `price_picker_catalog` | Locations, production options and pricing rules. Standard and special rates are under `pricing.standardPrices` and `pricing.specialPrices`. |
| `price_picker_occupancy` | Grassfish occupancy by player and date, plus the time of the last update. |

Verify that both snapshots are present before publishing. Scheduled updates
are planned as part of the move to Cloudflare Workers. The nationwide Willys
packages are only available in the prototype and will need a separate data
source when the Excel sync goes live.

For half share of voice on LED screens in Eskilstuna, the price picker follows
the prototype. It applies the configured price factor and rounds the price for
each screen separately.

### CMS settings and staff access

Use the following sections in the ADinQ CMS. The labels match the Swedish interface.

- **Prisväljaren – inställningar** — The first row controls available media,
  the initial view, cover images, discount limits and price tier rules for
  locations that pay commission. Leave discount fields blank to use the Excel
  values. Remove an uploaded cover image to restore the site's default.
- **Prisväljaren – platsbilder** — Add, replace or remove images for large
  screens. Use the location's `MP_ID` from the **Storbild** worksheet in Excel.
  Images are stored under `cms-files/` in R2. Price imports preserve image assignments.
- **Prisväljaren – behörigheter** — Enter each staff member's name, email and
  role. Sales staff and administrators sign in through **Intern inloggning**
  using a one-time code sent by email. Each account allows one active session
  and grants access only to the price picker. Changing the email address or
  role revokes the session.

**Use only images approved for publication.** The CMS deletes the previous
file when you replace an image. Local edits can affect production when both
environments use the same R2 bucket.

### Booking requests and tests

Check `NUXT_EMAIL_FROM`, `NUXT_EMAIL_TO`, `NUXT_MAILGUN_API_KEY` and
`NUXT_CMS_SESSION_PASSWORD` in the target environment. The server recalculates
the price and emails the booking request to ADinQ. The customer receives a
confirmation with a reference number. This flow does not create a booking in Grassfish.

Run the tests with `node --test tests/*.test.js`.
