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

Apply only missing migrations **once**, in order, to an existing ADinQ database.
Use Wrangler directly because the repository lacks the earlier Drizzle SQL
files. Check the actual tables first. Manual SQL migrations do not update
`__drizzle_migrations`. If `price_picker_prices` exists, verify the other four
tables below before proceeding and skip `0008` if it is already complete.

These commands target the local database. Before applying `0009`, verify the
copied data and ensure all active deployments use the five tables below.
Skip `0009` if both legacy tables are already gone.

```sh
npx wrangler d1 execute adinq --local --file=migrations/0006_price_picker.sql
npx wrangler d1 execute adinq --local --file=migrations/0007_price_picker_images.sql
npx wrangler d1 execute adinq --local --file=migrations/0008_price_picker_tables.sql
npx wrangler d1 execute adinq --local --file=migrations/0009_remove_price_picker_snapshots.sql
```

For production, replace `--local` with `--remote` only for migrations that have
not yet run. Preview and production currently share the same D1 database.
Check the target database before deploying.

### Pricing and occupancy data

Migration `0008` copies the existing snapshots from `price_picker_catalog`
and `price_picker_occupancy` (row `id = 1`) into five private tables. Migration
`0009` removes both legacy tables. Older builds that read the snapshots will
no longer work. On a fresh database without snapshots, populate the five
tables from a trusted private source before enabling the picker.

| Table | Contents |
| --- | --- |
| `price_picker_locations` | One row per flow and marketplace ID. Preserve workbook order for multi-screen packages. |
| `price_picker_prices` | One row per category, rate card and tier. Filter by `standardPrices`, `specialPrices`, `storbild` or `willysRiks`. The `rates` column holds a single amount, duration map or package array. |
| `price_picker_materials` | Production options, prices, lead times and access flags. |
| `price_picker_rules` | Shared pricing rules, adjustments and campaigns by key. |
| `price_picker_player_occupancy` | Daily occupancy by player. All rows in an import share the same update timestamp. |

For Storbild imports, keep `materialSpecNote`, `supportsMotion` and the original
`screens` and `totalViewsPerDay` values in the location's `details`. The catalog
counts two faces of an LED or quote-only sign as one physical screen. The
picker halves daily views only for LED screens with half share of voice.

For both flows, import `dailyVisitors` and `footfall` into `details`. They
come from `BUTIKSTV_DATA` and `STORBILD_DATA` in the supplied prototype.
Its Excel importer reads **Besökare (dag)** and multiplies by seven for
weekly visits (`footfall`). Estimated monthly traffic is the sum of weekly
visits multiplied by 4.33, rounded once. Zero or missing counts are flagged.
Visits include repeat visits. Radius search uses the average coordinates of
the visible locations in the selected town.

The quote endpoint calculates the comparison for 12 months, 52 weeks or
365 consecutive days for Willys using the same cards and rules as the order.
Short campaigns under one month show their actual period price. For mixed
LED and indoor campaigns, weekly and monthly rates cover airtime only.
Willys tips compare the next 28- or 70-day package with the current price.

Only signed-in sales staff and administrators can request occupancy. The
server filters locations by role and channel, then aggregates daily readings
in D1. For multiple players at one location, the highest reading each day
counts. The list shows today's reading in Stockholm time. The period view
shows how many days have data and includes the proposed campaign in the
average and peak. Missing days never count as zero.

The picker suggests up to six nearby TV locations with an average below 30%
and a peak below 80% including the proposed ad. Peaks above 100% trigger a
warning without blocking the booking. Occupancy stays out of printouts and
booking emails.

Verify the imported data before publishing. Scheduled updates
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
  Images under `cms-files/` in R2 are public by direct link. The catalog only
  returns image links for locations visible to the current role. Price imports
  preserve image assignments.
- **Prisväljaren – behörigheter** — Enter each staff member's name, email and
  role. Sales staff and administrators sign in through **Intern inloggning**
  using a one-time code sent by email. Each account allows one active session
  and grants access only to the price picker. Changing the email address or
  role revokes the session.

**Use only images approved for publication.** The CMS deletes the previous
file when you replace an image. Local edits can affect production when both
environments use the same R2 bucket.

### Campaign drafts

The user can save one draft per browser and account/role for 30 days.
The server seals the selected campaign inputs using a dedicated key derived
from `NUXT_CMS_SESSION_PASSWORD` and the current identity. The browser stores
the sealed draft in local storage. Contact and billing details, consent and
calculated rates are excluded. Changing the session secret invalidates drafts.
Restoring requires the same role and, for staff, the same signed-in account.
The picker checks access and calculates fresh prices before continuing.

### Booking requests and tests

Check `NUXT_EMAIL_FROM`, `NUXT_EMAIL_TO`, `NUXT_MAILGUN_API_KEY` and
`NUXT_CMS_SESSION_PASSWORD` in the target environment. The server recalculates
the price and emails the booking request to ADinQ. The customer can print the
campaign breakdown from the on-screen confirmation. The email receipt includes
only the reference number and a fixed acknowledgement. This flow does not
create a booking in Grassfish.

Run the tests with `node --test tests/*.test.js`.
