# ADinQ website

Use Node.js 24 LTS (24.15 or newer). Run `nvm use` and `npm ci` before building.
See [package.json](./package.json) for development and build scripts.

## Cloudflare Workers

Use the repository root (`/`) and `NODE_VERSION=24` in both Workers Builds tabs.

| Tab                            | Build command   | Command after build    |
| ------------------------------ | --------------- | ---------------------- |
| Production (`main`)            | `npm run build` | `npx wrangler deploy`  |
| Previews Base (other branches) | `npm run build` | `npx wrangler preview` |

Nitro writes `.wrangler/deploy/config.json` pointing to `.output/server/wrangler.json`.
Run `npx wrangler deploy --dry-run` from the root after building to verify the
bundle locally. This branch builds only for Workers. Only builds from `main`
allow indexing. SEO and the sitemap use the production URL in `shared/site.js`.

Workers serve media under `/media/` on the current hostname through the
`FILES` binding. Weserv fetches original images from this public route.
The browser uses it directly for video, posters and map pins. Add new
static filenames to `siteFiles` in [media.js](./server/handlers/media.js).
Supported images directly under `cms-files/` are public automatically.
Keep private files outside that directory.

Local development uses the same `/media/` route. The browser loads original
images directly because Weserv cannot reach localhost. Wrangler's `FILES`
binding uses `remote = true`, so local development needs Cloudflare access
and local CMS uploads and deletions affect the shared bucket.

Workers can read a private bucket. Keep the public R2 URL enabled while the
old Pages deployment serves the live site. Check for any remaining direct
links before disabling public access to R2.

The site and CMS no longer use the deprecated Basic Auth variables in
`.env.example`. Use separate Worker runtime secrets for mail, CMS
sessions and the price picker in production and Previews Base (see below).

**Previews share production data.** Both `DB` and `FILES` point to `adinq`
in [wrangler.toml](./wrangler.toml). Preview edits, uploads and deletions
affect the live site. Set `NUXT_DEV_MAIL_TO` to a private test inbox for
previews before enabling mail. This redirects mail only.

### API traffic

The Worker allows roughly 600 requests per minute per IP and endpoint under
`/api/` and `/cms/`. Cloudflare counts each location separately. The production
and preview bindings in `wrangler.toml` use separate counters. Requests over
the limit receive HTTP 429 with `Retry-After: 60`. The price picker's stricter
limits on submissions and login attempts still apply.

## Database setup

Use the npm commands below for each database. The commands without a suffix
target **production**, which shares its database with previews. Configure the
Cloudflare account, database ID and token in `.env` for remote access. The
`:dev` commands need a separate `NUXT_CLOUDFLARE_DATABASE_ID_DEV`.

| Target | Check only | Apply pending migrations |
| --- | --- | --- |
| Local D1 | `npm run db:check:local` | `npm run db:migrate:local` |
| Development D1 | `npm run db:check:dev` | `npm run db:migrate:dev` |
| Production D1 | `npm run db:check` | `npm run db:migrate` |

For a fresh local checkout, initialize the D1 file with
`npx wrangler d1 execute adinq --local --command="SELECT 1"`. Then run
`npm run db:migrate:local`. Import the site content and price catalog separately.

1. Edit `server/db/schema.ts` and run `npm run db:generate`. Use
   `npm run db:generate -- --custom --name=your_change` for custom SQL such as triggers.
2. Commit the numbered SQL file, the matching snapshot and `migrations/meta/_journal.json`
   together. Keep applied SQL files unchanged. Drizzle checksums depend on the exact bytes.
3. Check and apply locally, run `node --test tests/*.test.js`, then review the
   pending list for the target database before applying it there.

The check reads the target's schema and Drizzle history and compares them with
the recorded SQL replayed in memory. It exits with status 1 when migrations
are pending or verification fails. Both commands also test the pending SQL
in memory. The apply command runs Drizzle for pending files and checks the
result again. A history gap, a changed checksum or a schema mismatch stops
the command before it changes the target database.

Running numbered SQL files directly with Wrangler bypasses
`__drizzle_migrations`. If an older database has manual changes, compare its
schema and data with the corresponding SQL before reconciling its own history.
In particular, verify the copied price and occupancy data before retiring the
legacy snapshots in `0009`. The data sync commands exclude migration history
because each database tracks its own schema.

## CMS

The site imports [framecore-cms](https://github.com/ArtMooney/framecore-cms),
pinned to `0.6.0` in `package.json` and `package-lock.json`. The module provides
`/admin`, `/cms/*` and CMS styles. Keep site-specific tables, fields and content
templates in `server/cms.config.ts`. The schema and migrations stay in this repo.

Copy `.env.example` to `.env` for a new checkout and fill in the site's values.
`GET /cms/static` returns all static content publicly. Admin operations require
a CMS session. Set `NUXT_CMS_SESSION_PASSWORD` to a random secret of at least
32 characters, generated with `openssl rand -hex 32`. This key protects CMS
sessions. Keep it stable and private.
Set a separate secret in each Cloudflare production/preview environment
before deploying. The site's middleware removes the old `loginStore` credential
cookie, so administrators must log in again after the upgrade.

Apply missing migrations `0014_settings.sql`, `0015_settings_admin.sql` and
`0016_settings_email_to.sql` in order, once per database. In `/admin`, open
**Settings → E-post** and set both addresses on the row with `id = 1`.
Migration 0016 leaves the new recipient blank until configured. When upgrading,
copy the previous recipient into this field before deploying the new code.

Apply [0018_settings_unsubscribe_to.sql](./migrations/0018_settings_unsubscribe_to.sql)
once per database before deploying the unsubscribe change. Set **Mottagare för
avregistreringar** under **Settings → E-post** to the previous
`NUXT_UNSUBSCRIBE_TO` address. The migration leaves the field blank, and the
site requires a valid recipient before sending an unsubscribe request.

- `settings.email_from` sends CMS password emails, price picker emails and
  notifications from the contact and unsubscribe forms.
- `settings.email_to` receives contact messages, booking requests, orders,
  internal copies and advice requests. It also sends contact confirmations
  and receives replies to booking receipts when no ADinQ seller address applies.
- `settings.unsubscribe_to` receives unsubscribe requests.

### CMS authentication limits

Before deploying 0.5.0 or later, use the [database setup](#database-setup)
commands to apply [0017_cms_auth_attempts.sql](./migrations/0017_cms_auth_attempts.sql).
Preview and production share the same remote database and CMS counters.
Keep `schema.cmsAuthAttempts` out of `cmsTables`.

The CMS allows 10 login requests and 5 password reset requests per IP per minute.
Five failed logins for one account in 15 minutes start a 30-second delay that
doubles up to 5 minutes. Each account can receive one reset email every 2
minutes and at most 3 per hour.

### Local email

Set `NUXT_DEV_MAIL_TO` in your local `.env` to one private inbox before starting
Nuxt. All outgoing mail and replies go there, including customer receipts,
seller copies, partner requests, login codes and CMS password resets. The
sender and the addresses stored in D1 stay unchanged. A malformed address
blocks delivery. A missing or blank value sends real mail to the original
recipients. Leave the variable unset in production.

Restart Nuxt after changing the test address. The installed CMS package
uses the same setting as the site.

### Mailgun and CMS development

Set `NUXT_MAILGUN_API_KEY` on the server. All site emails use
`NUXT_MAILGUN_DOMAIN` (default `mg.framecore.se`) and `NUXT_MAILGUN_BASE_URL`
(default `https://api.eu.mailgun.net`). CMS password emails use these settings
from `framecore-cms` 0.6.0 onward. Set the new names in Workers before deploying.
Keep the previous variables in Pages while it still serves the old site.

Cloudflare must provide the existing `DB` (D1) and `FILES` (R2) bindings.

For local CMS development, run `npm install --no-save ../framecore-cms` with the
repositories side by side, then restart the dev server. Run `npm ci` to restore
the published version from the lockfile before verifying a release build.

## Price picker

The pricing page at `/priser` links to the price picker at `/prisvaljare`. Nitro
calculates prices and checks permissions on the server. Separate D1 tables store
the price catalog, screen occupancy and staff sessions outside the public CMS content.

Keep the client's source files outside the repository. Never run the client's
HTML or scripts to update the site. See [the December comparison](docs/price-picker-2026-12-22.md)
for changes to pricing, staff access and the catalog.

Apply migration `0021_picker_office` to the target database before releasing
the updated Worker. The migration adds the private offer series, revision
and order fields and the optional CMS sales window. It also corrects the Tempo
and Rojan Food rows where the old values still match. Keep
`NUXT_PICKER_SECRET` unchanged. Verify the private price catalog separately
in each environment. Migration `0021` contains no campaign prices.

### Price picker secret

Set `NUXT_PICKER_SECRET` in your local `.env` and as an encrypted secret in
Cloudflare **Previews Base** and **Production** before deploying. Run
`openssl rand -hex 32` separately for each environment. Keep each value
private and stable across deployments, including the move to Workers.
The picker never falls back to `NUXT_CMS_SESSION_PASSWORD`.

The secret protects campaign links, offers, drafts, saved profiles and
booking copy tokens. It also powers rate limits and duplicate checks.
A missing key or one shorter than 32 characters causes these operations
and advice submissions to return HTTP 503, even if Turnstile succeeds.
Browsing the catalog and calculating prices still work.

Switching from the old CMS key to a new picker key invalidates existing
links, offers, drafts, profiles and copy tokens. Future CMS key changes
leave picker data intact. Rotating the picker key invalidates data issued
with its previous value.

### Price picker migration notes

Apply migration `0011` before deploying this version. It adds `booking_mode`
and `partner_email` to `price_picker_settings`. Existing rows default to
non-binding enquiries with partner email disabled.
Migration `0012` adds nullable `weeks` to `price_picker_sign_history` for
fixed totals. Existing entries keep their unknown duration.
Apply migration `0013` before deploying the staff phone field. It copies the
phone number from `medarbetare` once if exactly one email matches, ignoring
case. Subsequent edits to `medarbetare` do not affect the price picker.
Migration `0020` updates the staff trigger so that saving a name or phone
number preserves active sessions and pending login codes. Changing the email
address or role, or deleting the account, still revokes both.

Large-screen records in `price_picker_locations.details` can include
`broadcastHours` and `minViewsPerScreen`. Only staff see `fromPrice` with
`timeUnit`, `maxLoopAds` and `sellableSlots`. Import these fields separately
from the private location data. The migration contains no prices.

### Daily database cleanup

Apply [0019_price_picker_cleanup_indexes.sql](./migrations/0019_price_picker_cleanup_indexes.sql)
once per database. It indexes offer expiry, request creation and price history
by staff, location and ID. It does not delete data.

The Worker runs [daily cleanup](./server/plugins/daily-cleanup.js) at 02:00 UTC
using the Cron Trigger in `wrangler.toml`. Keep the schedule in both files in
sync. The job uses the Worker's `DB` binding and requires no HTTP endpoint.
It removes expired offers, requests at least ten minutes old and expired CMS
authentication attempts. A staff session and a login code can share a row.
Cleanup preserves any valid session or code and removes the row once both
have expired. Sign history is removed when the staff email or Storbild
location no longer exists. Keep both tables populated during imports.

The existing cleanup on new offers, reservations, logouts and CMS activity
still runs. Each administrator retains the last 20 prices per sign.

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
picker scales daily views and occupancy by each LED screen's actual share.
Quarter, half, full and double use the standard spot as the base. Custom
percentages refer to the full loop and use the prototype's 0.05–5× bounds.

For both flows, import `dailyVisitors` and `footfall` into `details`. They
come from `BUTIKSTV_DATA` and `STORBILD_DATA` in the supplied prototype.
Its Excel importer reads **Besökare (dag)** and multiplies by seven for
weekly visits (`footfall`). Estimated monthly traffic is the sum of weekly
visits multiplied by 4.33, rounded once. Zero or missing counts are flagged.
Visits include repeat visits. Radius search uses the average coordinates of
the visible locations in the selected town.

The quote endpoint calculates 12-month and 52-week comparisons using
the same cards and rules as the order. Butiks-TV campaigns, including Willys, can
span up to 3,660 days including the start date. Annual billing is available
above 370 days. Willys packages use the 28- and 70-day comparisons below.
Short campaigns under one month show their actual period price. For mixed
LED and indoor campaigns, weekly and monthly rates cover airtime only.
Willys tips compare the next 28- or 70-day package with the current price.
Scattered Willys dates also qualify. Changing to a consecutive package
requires confirmation. Custom schedules and fixed totals skip extensions.
Quote-only signs with a weekly rate are billed for at least one week.
For ordinary interval, weekday and date schedules, the campaign determines
the price tier and the active days determine the charged fraction.

Staff can specify date ranges, weekdays, individual dates and repeating
intervals. The server merges overlapping periods and computes volume
discounts for simultaneous locations in each time interval. A rotation
group uses one slot and splits time among its members. LED end dates can
cover partial weeks and indoor displays can start separately. Willys packages
use the number of selected dates and require complete Monday–Sunday weeks
in weekly mode. The occupancy calculation uses only scheduled days.

Only signed-in sales staff and administrators can request occupancy. The
server filters locations by role and channel, then aggregates daily readings
in D1. For multiple players at one location, the highest reading each day
counts. The list shows today's reading in Stockholm time. The period view
shows how many days have data and includes the proposed campaign in the
average and peak. Missing days never count as zero.

The picker suggests up to six nearby TV locations to administrators with an average below 30%
and a peak below 80% including the proposed ad. Peaks above 100% trigger a
warning without blocking the booking. Occupancy stays out of printouts and
booking emails.

Verify the imported data before publishing. Keep the national Willys
package prices in `willysRiks` during Excel imports. Import `MP_profil` as
`details.profile`. The package includes all accessible Willys profiles and
excludes Power Pictures. Older rows without a profile fall back to the chain.

Administrators can change the Butiks-TV share of voice for ordinary campaigns.
Custom percentages use `butiksTvLoopSeconds` from the private pricing rules.
The controls require a valid loop length.
The price of half the normal share uses the private `butiksTvHalfSovFactor`.
Occupancy uses each player's own loop and the adjusted exposure time.

The six- and twelve-month Butiks-TV plans cover one non-commission store,
five seconds and one supplied 1920 × 1080 image with audio production included.
Each plan must exist in the `campaigns` entry in `price_picker_rules`.
Keep real prices out of migrations, tests and public runtime config.
Custom schedules, price overrides and additional discounts are excluded.
The Butiks-TV Portal accepts 5, 8, 10 or 15 seconds.

For half share of voice on LED screens in Eskilstuna, the price picker follows
the prototype. It applies the configured price factor and rounds the price for
each screen separately.

### CMS settings and staff access

Use the following sections in the ADinQ CMS. The labels match the Swedish interface.

- **Prisväljaren – inställningar** — Edit the single record to set available media,
  the initial view, cover images, discount limits and price tier rules for
  locations that pay commission. **Standard** uses the price tier rule stored
  in the database. Blank discount fields use the stored discount limits.
  Remove an uploaded cover image to restore the site's default.
  The same row controls the booking mode and Power Pictures recipient.
  **Fastpris Butiks-TV från och med** and **till och med** limit the dates
  for issuing both fixed-price offers (inclusive Stockholm dates, YYYY-MM-DD).
  Leave either field blank to omit that bound. Invalid dates disable new
  sales. Previously issued links retain their individual expiry and checks.
  Changes affect both preview and production when they share D1.
- **Prisväljaren – platsbilder** — Add, replace or remove images for large
  screens. Use the location's `MP_ID` from the **Storbild** worksheet in Excel.
  Images under `cms-files/` in R2 are public by direct link. The catalog only
  returns image links for locations visible to the current role. Price imports
  preserve image assignments.
- **Prisväljaren – behörigheter** — Enter each staff member's name, email,
  optional phone number and role. Offers and booking confirmations use the
  phone number from this profile. Sales staff and administrators sign in
  through **Intern inloggning** using a one-time code sent by email. Each
  account allows one active session and grants access only to the price
  picker. Changing the email address or role revokes the session.

**Use only images approved for publication.** The CMS deletes the previous
file when you replace an image. Local edits can affect production when both
environments use the same R2 bucket.

### Pricing and schedules

The first selection defaults to 12 weeks for LED and 12 months for indoor
screens. **Ny kundoffert** resets these to 4 weeks and 6 months. The national
Willys package starts at one day and shows package tips without a monthly rate.
Each LED screen's individual tier choices follow its own rate card. A fixed
discount uses the available allowance on non-commission airtime first.

**Fördela i följd** with **Dela perioden jämnt** splits the selected period
for one medium. With both LED and indoor screens, it splits a full year from
the campaign start, with LED first. Custom schedules show current unit prices
without a full-year comparison.

Starting a rotation with no selected price tier sets the annual rate for that
location until the rotation ends or its own tier is changed. Later changes to
the shared tier leave this choice in place. Commission rules still apply.
The per-location Auto setting follows the campaign duration
even when a global tier is selected. Overlapping date ranges count once and
gaps between separate periods are excluded from the billing interval.

A blank or zero price for a quote-only sign leaves that sign outside the
subtotal. The customer can request a separate quote. Binding orders require
all sign prices to be set. The minimum start is three working days away.
Longer production lead times give a warning and allow the request to proceed.

### Campaign drafts

The picker automatically saves one draft per browser and account/role for
30 days. Users can opt out, update manually and delete the draft. A new
selection requires confirmation before replacing a previous session's draft.
The server seals the selected campaign inputs using a dedicated key derived
from `NUXT_PICKER_SECRET` and the current identity. The browser stores
the sealed draft in local storage. Drafts include the billing interval and,
for staff, the offer expiry date. An expired date must be selected again.
Names, addresses, contact details, notes, consent and calculated rates
are excluded.
Restoring requires the same role and, for staff, the same signed-in account.
The picker checks access and calculates fresh prices before continuing.

Contact and billing details can be saved separately on explicit request.
The encrypted profile uses a separate key and expires after 30 days.
Approval, order notes and payment terms are never restored from it.

### Offers and sharing

A customer can copy or email a link with sealed campaign inputs. It expires
after 30 days. The server generates the link and summary without contact
details or user-supplied messages. Opening the link validates the selection
and refreshes the quote.
Staff can preview a temporary copy of the wizard. Preview edits cannot be
submitted or autosaved. Selecting a different medium keeps the company and
contact fields in memory and clears consent, notes and campaign settings.
A new customer offer clears the current selection and contact form while
retaining the staff session and separately saved profile. Manage the seller's
phone number in **Prisväljaren – behörigheter**. Changes apply to new offers.
Existing offers keep the contact details recorded when they were created.

The staff workspace replaces the site navigation while signed in. **Kundvy**
uses the public layout. The browser remembers the light or dark theme.
Staff can preview and print a preliminary offer without saving it. **Spara ny
offert** issues a number (ADQ-YYYY-NNNN) and link for the current selection.
Offers without materials are provisional. The issuer can use **Uppdatera aktiv**
to revise an unused offer at the same link. A new copy receives a separate
number and link. A seller can search and manage their own **Sparade offerter**.
Administrators see all saved offers and can open a copy of another seller's
offer or delete it. Deletion invalidates the link.

D1 stores a token hash, a sealed offer and a separate sealed list entry.
The public URL uses a random fragment (`#o=`), keeping the key out of HTTP
requests for the page. The picker also accepts `?o=` and older `#offert=`
links. Old links keep their original checks and have no searchable list entry.
Anyone with the link can see the customer-facing document, including the
supplied contact name, company and offered total. Keep these links private.
Internal offer names, the customer's email and organization number stay out
of the public document. The server checks the issuer's role, selected
locations, pricing, expiry and materials before displaying, emailing or
submitting an offer. A revision check rejects stale changes and orders.
Expired entries are removed on subsequent offer creation or by the daily
cleanup, whichever comes first.
Campaign and offer links keep the current origin on localhost and on the
ADinQ Worker, including `<branch>-adinq.framecore.workers.dev` previews.
Other hosts use the production URL in `shared/site.js`.
Admins can save and reuse their last 20 prices
per quote-only screen. Customer offers itemize airtime by medium and include
unit prices and a full-year comparison when applicable. The internal print
view includes the schedule and commission breakdown.

### Booking requests and tests

Check both addresses in **Settings → E-post**, `NUXT_MAILGUN_API_KEY` and
`NUXT_PICKER_SECRET` in the target environment. The server recalculates
the price and sends the full request to ADinQ, a customer-facing campaign
summary and reference to the customer, and a copy to the verified seller
when applicable. Receipt or seller copy failures do not resubmit the order.
Editing a direct booking from its confirmation starts a new copy requiring
fresh consent. It leaves the submitted request intact. A shared offer is
locked on submission. Both orders and enquiries are marked with the reference
and time in the offer list. Staff can open a separate copy. The confirmation
page also allows one extra
internal copy within ten minutes.
It uses the original message and reference, with a sealed token and a
single-use record in `price_picker_requests`. There is no automatic
reservation in Grassfish.

All mail uses Mailgun. Advice requests go to `settings.email_to`, with or
without a campaign selection. Portal text and material links go to ADinQ
Production. The browser cannot override internal or partner recipients.

Enter a verified address in **E-post för förfrågningar till Power Pictures**
to let staff request availability for selected partner locations. An empty
or invalid address hides the button and blocks delivery on the server.
The picker never returns the address to the browser. Partner enquiries
contain only partner locations, dates, duration and seller details.

**Bokningsläge** defaults to **Icke bindande förfrågan**. Select
**Bindande beställning** only after reviewing the customer-supplied terms
in `shared/price-picker/terms.js`. Update `termsVersion` whenever the terms
change. The server checks the version and three confirmations. Internal mail
records the time and version. The customer receives the full terms.
Printouts include the terms as an appendix. Offers and non-binding
enquiries display them for information only. There is no separate
electronic signature provider.

## Turnstile for public forms

The contact form, unsubscribe form and price picker reuse one widget. Select
**Non-interactive** in the [Cloudflare widget settings](https://developers.cloudflare.com/turnstile/get-started/widget-management/dashboard/).
The shared component uses `appearance: "always"` so visitors can see the
verification status without having to interact with the widget.

`NUXT_TURNSTILE_SITE` is the public sitekey and `NUXT_TURNSTILE_SECRET`
is server-only. Set both together in production and preview before deploying.
The Worker ignores the old picker-specific names. Setting just one key blocks
protected submissions. Leaving both empty disables verification for local development.

The server checks the hostname and the expected action before sending mail.
Contact uses `contact`, unsubscribe uses `unsubscribe`, and booking, advice
and campaign link emails use `price_picker`. CMS authentication is separate.

For preview testing, allow the exact branch hostname on the widget, configure
both keys and set `NUXT_DEV_MAIL_TO` to a private test inbox. Without the test
inbox, messages go to real recipients. The price picker also requires
`NUXT_PICKER_SECRET`.

Run `node --test tests/*.test.js` with no keys. The tests use synthetic
contacts, in-memory SQLite and mocked Mailgun and Turnstile responses.
