# AGENTS.md — ADinQ Project Reference

## Project Overview

**ADinQ** is the website of a Swedish DOOH (Digital Out of Home) agency, built with **Nuxt 4** and deployed on
**Cloudflare Workers** with **D1** (SQLite) as the database and **R2** for file storage. The site is in Swedish
(`sv-SE`).

---

## Tech Stack

| Layer        | Technology                                       |
|--------------|--------------------------------------------------|
| Framework    | **Nuxt 4** (Vue 3, Nitro)                        |
| Styling      | **Tailwind CSS v4** (via `@tailwindcss/vite`)    |
| State        | **Pinia**                                       |
| CMS          | **framecore-cms 0.6.0** (shared Nuxt module)     |
| Database     | **Cloudflare D1** (SQLite) via **Drizzle ORM**   |
| File storage | **Cloudflare R2**                                |
| Deploy       | **Cloudflare Workers** (`cloudflare_module` preset) |
| Images       | **@nuxt/image** via `/media/` and Weserv         |
| Maps         | **Leaflet** via `@nuxtjs/leaflet`                |
| Icons        | **unplugin-icons** with `@iconify/json`          |
| Formatting   | **Prettier** with `prettier-plugin-tailwindcss`  |
| Email        | **Mailgun** (server-side, raw `fetch`)           |
| Charts       | **Chart.js** via `vue-chartjs` (inside CMS)      |
| Drag & drop  | `vue-draggable-next` (inside CMS)                |
| Video        | **Plyr**                                         |
| Dates        | **date-fns**, **@vuepic/vue-datepicker** (CMS)   |

### Preferences

- **Vue Options API is preferred** for component logic (`data()`, `methods`, `computed`, `watch`, lifecycle hooks).
  Use `<script setup>` only for imports, composables, and other setup-time concerns — keep the main component logic
  in a separate `<script>` block using the Options API.
- **Tailwind CSS 4.2+** is the preferred version. When adding or upgrading dependencies, keep Tailwind on `^4.2`
  or newer.

---

## Frequently Used Commands

### Development

```bash
npm run dev              # Start the Nuxt dev server (with Cloudflare bindings)
npm run build            # Build for production (Cloudflare Workers)
npm run preview          # Preview the production build
npm run generate         # Generate a static site
npm run postinstall      # Runs nuxt prepare (executed automatically after npm install)
```

### Database (Drizzle + D1)

```bash
npm run db:generate          # Generate Drizzle migrations from the schema
npm run db:check             # Verify production schema and migration history without writing
npm run db:check:local       # Verify local D1 and list pending migrations
npm run db:check:dev         # Verify the separate DEV database
npm run db:migrate           # Run migrations against REMOTE (production)
npm run db:migrate:local     # Run migrations against the LOCAL D1 database
npm run db:migrate:dev       # Run migrations against the DEV database
npm run db:studio            # Open Drizzle Studio (remote)
npm run db:studio:local      # Open Drizzle Studio (local)
```

Use the npm migration commands so Drizzle records the SQL it applies. Commit
each numbered SQL file with its snapshot and `migrations/meta/_journal.json`.
The check commands exit nonzero for pending migrations or a mismatch.

### Database Backup & Sync

```bash
npm run db:export            # Export the remote DB to adinq-backup.sql
npm run db:export:local      # Export the local DB to adinq-backup.sql
npm run db:extract           # Export remote + extract INSERT statements
npm run db:extract:local     # Export local + extract INSERT statements
npm run db:import            # Import INSERT statements into remote
npm run db:import:local      # Import INSERT statements into local
npm run db:import:dev        # Import INSERT statements into dev
npm run db:push              # Sync local → remote (extract local + import remote)
npm run db:pull              # Sync remote → local (extract remote + import local)
```

### Single-table export

```bash
./scripts/extract-table.sh <database-name> <table-name> <output-file>
```

---

## Project Structure

```
adinq/
├── app/                          # Nuxt app directory (frontend)
│   ├── app.vue                   # Root component (schema.org JSON-LD)
│   ├── router.options.ts         # Scroll behavior (smooth scroll to hash)
│   ├── assets/
│   │   ├── css/main.css          # Tailwind entry + fonts import
│   │   ├── css/fonts.css         # @font-face (Hanuman, Poppins)
│   │   └── fonts/                # Local TTF files
│   ├── components/               # Vue components
│   │   ├── Navbar.vue            # Main navigation
│   │   ├── Footer.vue            # Footer
│   │   └── ...                   # Other page components
│   ├── composables/              # Vue composables
│   │   ├── useCmsSeo.js          # SEO via CMS static content
│   │   ├── useSimpleSeo.js       # Simple SEO meta
│   │   └── useNoIndexSeo.js      # noindex SEO
│   ├── layouts/
│   │   └── default.vue           # Default layout (Navbar + Footer)
│   ├── mixins/
│   │   └── getBreakpoint.js      # Options API mixin for responsive breakpoints
│   ├── pages/                    # File-based routing
│   │   ├── index.vue             # Home page
│   │   ├── [...slug].vue         # Catch-all route
│   │   └── ...                   # Other pages (Swedish URLs)
│   ├── stores/
│   │   └── static-content.js     # Pinia store for CMS static content
│   └── utils/                    # Helper functions
│       ├── formatText.js
│       ├── emailValidator.js
│       ├── requiredFields.js
│       └── months.js
├── server/                       # Nitro server (backend)
│   ├── api/                      # Public API endpoints (defineEventHandler)
│   │   ├── contact.js            # Contact form → Mailgun
│   │   ├── team.js
│   │   ├── prices.js
│   │   └── ...
│   ├── cms.config.ts             # Site-specific CMS config + schema export
│   ├── db/
│   │   ├── schema.ts             # Drizzle schema (all tables)
│   │   └── client.ts             # useDrizzle() helper
│   └── utils/
│       ├── require-same-origin.js # Form and price picker origin checks
│       └── mailgun/send-email.js # Mailgun integration
├── migrations/                   # Drizzle SQL migrations
├── scripts/
│   └── extract-table.sh          # Export a single table
├── public/                       # Static files (favicons, manifest)
├── nuxt.config.ts                # Nuxt configuration
├── drizzle.config.ts             # Drizzle Kit configuration
├── tailwind.config.js            # Tailwind configuration (base styles, plugins)
├── wrangler.toml                 # Cloudflare Workers configuration
└── .prettierrc                   # Prettier config (tailwindcss-plugin)
```

---

## Database Schema

Defined in `server/db/schema.ts` using Drizzle ORM. All tables have `id`, `sortOrder`, `createdAt`, `updatedAt`.

| Table               | Description                            |
|---------------------|----------------------------------------|
| `users`             | CMS users (email, password)            |
| `mediaproduktioner` | Media productions (title, video, etc.) |
| `medarbetare`       | Team members (name, title, photo)      |
| `kundutlatanden`    | Customer testimonials                  |
| `prisexempel`       | Price examples                         |
| `politisk_reklam`   | Political advertising data             |
| `static_content`    | CMS-managed static content (JSON)      |

CMS configuration lives in `server/cms.config.ts` — it exports the site's schema and defines field types,
labels and static content per page/component. The shared `framecore-cms` module supplies `/admin`,
`/cms/*`, CMS stores and scoped styles. Keep those implementations in the CMS repository.

---

## Code Style & Conventions

### General
- **Prettier** with `prettier-plugin-tailwindcss` for automatic formatting
- No ESLint configured
- **ES Modules** (`"type": "module"` in package.json)
- Double quotes (`"`) by default (Prettier default)

### Vue components
- **Options API is preferred.** Components use a hybrid setup: `<script setup>` for imports/composables, and a
  separate `<script>` block with the Options API (`data()`, `methods`, `computed`, `watch`, `mounted`, etc.) for
  the actual component logic.
- **SFC order**: `<script setup>` → `<template>` → `<script>` (Options API)
- Component names: **PascalCase** (e.g. `ColleagueCard.vue`, `MarketingChannels.vue`)
- Page names: **kebab-case** (e.g. `kontakta-oss.vue`, `media-produktion.vue`)

### Server code
- Server files are mostly **`.js`** (not `.ts`), except for `schema.ts`, `client.ts`, `cms.config.ts`
- Uses Nuxt auto-imports: `defineEventHandler`, `useRuntimeConfig`, `getHeaders`, `readBody`, `readFormData`,
  `createError`
- Cloudflare D1 is accessed via `event.context.cloudflare.env.DB`
- R2 is accessed via `event.context.cloudflare.env.FILES`
- Import paths: `~~/server/...` (tilde prefix)

### Authentication
- Public content APIs and `/cms/static` are accessible without credentials.
- The CMS protects admin operations with an encrypted HttpOnly session cookie.
- CMS login and reset limits use the private `schema.cmsAuthAttempts` table (migration 0017). Keep it out of `cmsTables`.
- The price picker uses separate staff sessions and server-side role checks.
- Contact and unsubscribe forms use same-origin POST and Turnstile when configured.

### Pinia stores
- Defined with `defineStore()` (Options syntax, not Setup syntax)
- Static content is loaded once via `useStaticContentStore` in `app.vue`
- CMS-specific stores are supplied by `framecore-cms`

### Tailwind
- **Tailwind CSS v4** with the Vite plugin (preferred version: **4.2+**)
- Global base styles in `tailwind.config.js` (buttons, inputs, headings, etc.)
- CMS-scoped styles are supplied by `framecore-cms` (under `.cms-admin`)
- `app/assets/css/main.css` exposes the site's heading/body font variables to the CMS
- Fonts: **Hanuman** (headings), **Poppins** (body) — locally hosted
- Color scheme: dark theme (`bg-neutral-900`, `text-white`)

### SEO
- CMS-driven SEO via the `useCmsSeo()` composable
- Simple SEO via `useSimpleSeo()`
- Schema.org JSON-LD in `app.vue` (includes both office locations: Borås and Eskilstuna)
- Robots: blocks indexing on non-main branches
- Sitemap via `@nuxtjs/sitemap`
- SEO and sitemap use the production URL in `shared/site.js`. Campaign and offer
  links preserve the local or ADinQ Worker origin for testing.
- The Worker serves media through `/media/` using the `FILES` binding.

---

## Environment Variables

Configured in `nuxt.config.ts` → `runtimeConfig`:

The sender for CMS password emails, price picker emails and form notifications
comes from `settings.email_from` (id 1) in D1.
The same row's `settings.email_to` receives contact messages, bookings and
advice requests. It also sends contact form confirmations and serves as the
fallback reply address for booking receipts.
Unsubscribe requests go to `settings.unsubscribe_to` on the same row.

### Private (server-only)
- `NUXT_MAILGUN_API_KEY` — Mailgun API key
- `NUXT_DEV_MAIL_TO` — Private test inbox for all site and CMS mail and replies. Leave unset in production.
- `NUXT_MAILGUN_DOMAIN` — Mailgun sending domain (defaults to `mg.framecore.se`)
- `NUXT_MAILGUN_BASE_URL` — Optional Mailgun endpoint (defaults to `https://api.eu.mailgun.net`)
- `NUXT_CMS_SESSION_PASSWORD` — Random secret of at least 32 characters; required locally and in Cloudflare production/preview
- `NUXT_TURNSTILE_SECRET` — Server verification for contact, unsubscribe and the price picker

### Public (exposed to the client)
- `NUXT_TURNSTILE_SITE` — Shared widget sitekey, exposed as `public.turnstileSite`

The Worker uses only the shared Mailgun and Turnstile names. Keep the old
variables in Pages while it serves the previous deployment.

### Drizzle/Cloudflare (used in drizzle.config.ts)
- `NUXT_CLOUDFLARE_ACCOUNT_ID`
- `NUXT_CLOUDFLARE_DATABASE_ID`
- `NUXT_CLOUDFLARE_DATABASE_ID_DEV`
- `NUXT_CLOUDFLARE_D1_TOKEN`

---

## Key Patterns

### Fetch static content in a page
```js
const staticContentStore = useStaticContentStore();
const staticContent = computed(
  () => staticContentStore.getContentByTitle("page - Index").content,
);
```

### SEO in a page
```js
useCmsSeo("SEO page - Index");
```

### Public content API handler
```js
export default defineEventHandler(async (event) => {
  const db = useDrizzle(event.context.cloudflare.env.DB);
  return db.select().from(medarbetare).all();
});
```

### Drizzle DB access
```js
const db = useDrizzle(event.context.cloudflare.env.DB);
const rows = await db.select().from(schema[tableName]).orderBy(asc(column)).all();
```
