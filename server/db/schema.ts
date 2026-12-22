import {
  check,
  customType,
  index,
  sqliteTable,
  integer,
  text,
  real,
  primaryKey,
} from "drizzle-orm/sqlite-core";
import { sql } from "drizzle-orm";

export const users = sqliteTable("users", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  email: text("email").notNull().unique(),
  password: text("password").notNull(),
  resetId: text("reset_id"),
  createdAt: text("created_at")
    .default(sql`CURRENT_TIMESTAMP`)
    .notNull(),
  updatedAt: text("updated_at")
    .default(sql`CURRENT_TIMESTAMP`)
    .$onUpdate(() => sql`CURRENT_TIMESTAMP`)
    .notNull(),
});

// Private login and password reset counters. Keep out of cmsTables.
export const cmsAuthAttempts = sqliteTable(
  "cms_auth_attempts",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    bucket: text("bucket").notNull(),
    expiresAt: integer("expires_at").notNull(),
  },
  (t) => [
    index("cms_auth_bucket_expiry").on(t.bucket, t.expiresAt),
    index("cms_auth_expiry").on(t.expiresAt),
  ],
);

export const mediaproduktioner = sqliteTable("mediaproduktioner", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  title: text("title").notNull(),
  qCardLink: text("qcard_link"),
  screenshot: text("screenshot"),
  filmType: text("film_type"),
  sortOrder: integer("sort_order"),
  createdAt: text("created_at")
    .default(sql`CURRENT_TIMESTAMP`)
    .notNull(),
  updatedAt: text("updated_at")
    .default(sql`CURRENT_TIMESTAMP`)
    .$onUpdate(() => sql`CURRENT_TIMESTAMP`)
    .notNull(),
});

export const medarbetare = sqliteTable("medarbetare", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  title: text("title"),
  phone: text("phone"),
  email: text("email"),
  photo: text("photo"),
  department: text("department"),
  adjustx: real("adjustx"),
  adjusty: real("adjusty"),
  zoom: real("zoom"),
  sortOrder: integer("sort_order"),
  createdAt: text("created_at")
    .default(sql`CURRENT_TIMESTAMP`)
    .notNull(),
  updatedAt: text("updated_at")
    .default(sql`CURRENT_TIMESTAMP`)
    .$onUpdate(() => sql`CURRENT_TIMESTAMP`)
    .notNull(),
});

export const kundutlatanden = sqliteTable("kundutlatanden", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  title: text("title").notNull(),
  text: text("text"),
  att: text("att"),
  logo: text("logo"),
  link: text("link"),
  screenshot: text("screenshot"),
  qCardLink: text("qcard_link"),
  sortOrder: integer("sort_order"),
  createdAt: text("created_at")
    .default(sql`CURRENT_TIMESTAMP`)
    .notNull(),
  updatedAt: text("updated_at")
    .default(sql`CURRENT_TIMESTAMP`)
    .$onUpdate(() => sql`CURRENT_TIMESTAMP`)
    .notNull(),
});

export const prisexempel = sqliteTable("prisexempel", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  title: text("title").notNull(),
  monthly: text("monthly"),
  total: text("total"),
  details: text("details"),
  sortOrder: integer("sort_order"),
  createdAt: text("created_at")
    .default(sql`CURRENT_TIMESTAMP`)
    .notNull(),
  updatedAt: text("updated_at")
    .default(sql`CURRENT_TIMESTAMP`)
    .$onUpdate(() => sql`CURRENT_TIMESTAMP`)
    .notNull(),
});

export const politisk_reklam = sqliteTable("politisk_reklam", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  title: text("title").notNull(),
  rad2: text("rad2"),
  rad3: text("rad3"),
  rad4: text("rad4"),
  rad5: text("rad5"),
  rad6: text("rad6"),
  rad7: text("rad7"),
  rad8: text("rad8"),
  rad9: text("rad9"),
  sortOrder: integer("sort_order"),
  createdAt: text("created_at")
    .default(sql`CURRENT_TIMESTAMP`)
    .notNull(),
  updatedAt: text("updated_at")
    .default(sql`CURRENT_TIMESTAMP`)
    .$onUpdate(() => sql`CURRENT_TIMESTAMP`)
    .notNull(),
});

export const static_content = sqliteTable("static_content", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  title: text("title").notNull(),
  content: text("content", { mode: "json" }),
  sortOrder: integer("sort_order"),
  createdAt: text("created_at")
    .default(sql`CURRENT_TIMESTAMP`)
    .notNull(),
  updatedAt: text("updated_at")
    .default(sql`CURRENT_TIMESTAMP`)
    .$onUpdate(() => sql`CURRENT_TIMESTAMP`)
    .notNull(),
});

// Private workbook data. Keep separate from the editable CMS configuration.
const pickerVisibility = () => ({
  salesOnly: integer("sales_only", { mode: "boolean" }).notNull(),
  adminOnly: integer("admin_only", { mode: "boolean" }).notNull(),
});

export const price_picker_locations = sqliteTable(
  "price_picker_locations",
  {
    flow: text("flow").notNull(),
    id: text("id").notNull(),
    sortOrder: integer("sort_order").notNull(),
    name: text("name").notNull(),
    chain: text("chain").notNull(),
    ...pickerVisibility(),
    details: text("details", { mode: "json" }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.flow, t.id] })],
);

export const price_picker_materials = sqliteTable("price_picker_materials", {
  id: text("id").primaryKey(),
  flow: text("flow").notNull(),
  sortOrder: integer("sort_order").notNull(),
  name: text("name").notNull(),
  price: real("price").notNull(),
  days: integer("days").notNull(),
  ...pickerVisibility(),
  details: text("details", { mode: "json" }).notNull(),
});

export const price_picker_prices = sqliteTable(
  "price_picker_prices",
  {
    category: text("category").notNull(),
    rateCard: text("rate_card").notNull(),
    tier: text("tier").notNull(),
    rates: text("rates", { mode: "json" }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.category, t.rateCard, t.tier] })],
);

export const price_picker_rules = sqliteTable("price_picker_rules", {
  key: text("key").primaryKey(),
  value: text("value", { mode: "json" }).notNull(),
});

export const price_picker_player_occupancy = sqliteTable(
  "price_picker_player_occupancy",
  {
    playerId: text("player_id").primaryKey(),
    updatedAt: text("updated_at").notNull(),
    days: text("days", { mode: "json" }).notNull(),
  },
);

export const price_picker_sessions = sqliteTable("price_picker_sessions", {
  email: text("email").primaryKey(),
  codeHash: text("code_hash"),
  requestedAt: integer("requested_at").notNull(),
  attempts: integer("attempts").notNull().default(0),
  tokenHash: text("token_hash").unique(),
  expiresAt: integer("expires_at"),
});

const pickerFields = () => ({
  id: integer("id").primaryKey({ autoIncrement: true }),
  title: text("title").notNull(),
  sortOrder: integer("sort_order"),
  createdAt: text("created_at")
    .default(sql`CURRENT_TIMESTAMP`)
    .notNull(),
  updatedAt: text("updated_at")
    .default(sql`CURRENT_TIMESTAMP`)
    .$onUpdate(() => sql`CURRENT_TIMESTAMP`)
    .notNull(),
});

export const price_picker_staff = sqliteTable("price_picker_staff", {
  ...pickerFields(),
  email: text("email").notNull().unique(),
  phone: text("phone"),
  role: text("role").notNull(),
});

// The CMS uses the stored value as its option label. Keep older settings selected.
const commissionTierText = customType<{ data: string; driverData: string }>({
  dataType: () => "text",
  fromDriver: (value) => (value === "Excel" ? "Standard" : value),
});

export const price_picker_settings = sqliteTable("price_picker_settings", {
  ...pickerFields(),
  channels: text("channels").notNull(),
  defaultFlow: text("default_flow").notNull(),
  maxDiscount: integer("max_discount"),
  maxCommissionDiscount: integer("max_commission_discount"),
  commissionTier: commissionTierText("commission_tier"),
  butikstvImage: text("butikstv_image"),
  storbildImage: text("storbild_image"),
  bookingMode: text("booking_mode")
    .notNull()
    .default("Icke bindande förfrågan"),
  partnerEmail: text("partner_email"),
  fixedCampaignFrom: text("fixed_campaign_from"),
  fixedCampaignUntil: text("fixed_campaign_until"),
});

export const price_picker_images = sqliteTable("price_picker_images", {
  ...pickerFields(),
  marketplaceId: text("marketplace_id").notNull().unique(),
  photo: text("photo"),
});

export const price_picker_requests = sqliteTable(
  "price_picker_requests",
  {
    ref: text("ref").primaryKey(),
    client: text("client").notNull(),
    fingerprint: text("fingerprint").notNull(),
    createdAt: integer("created_at").notNull(),
  },
  (t) => [index("price_picker_requests_created_at").on(t.createdAt)],
);

// The sequence survives expiry and deletion. Only the encrypted index contains
// the customer link, internal title and searchable customer details.
export const price_picker_offer_numbers = sqliteTable(
  "price_picker_offer_numbers",
  {
    year: integer("year").primaryKey(),
    sequence: integer("sequence").notNull(),
  },
);
export const price_picker_offers = sqliteTable(
  "price_picker_offers",
  {
    tokenHash: text("token_hash").primaryKey(),
    sealed: text("sealed").notNull(),
    owner: text("owner"),
    summary: text("summary"),
    revision: integer("revision").notNull().default(1),
    savedAt: integer("saved_at"),
    orderRef: text("order_ref"),
    orderedAt: integer("ordered_at"),
    orderMode: text("order_mode"),
    expiresAt: integer("expires_at").notNull(),
  },
  (t) => [
    index("price_picker_offers_expires_at").on(t.expiresAt),
    index("price_picker_offers_owner").on(t.owner, t.savedAt),
    index("price_picker_offers_saved_at").on(t.savedAt),
  ],
);
export const price_picker_sign_history = sqliteTable(
  "price_picker_sign_history",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    staffKey: text("staff_key").notNull(),
    location: text("location").notNull(),
    amount: integer("amount").notNull(),
    mode: text("mode").notNull(),
    percent: real("percent"),
    weeks: real("weeks"),
    savedAt: integer("saved_at").notNull(),
  },
  (t) => [
    index("price_picker_history_staff_location_id").on(
      t.staffKey,
      t.location,
      t.id,
    ),
  ],
);

export const settings = sqliteTable(
  "settings",
  {
    id: integer("id").primaryKey(),
    emailFrom: text("email_from").notNull(),
    emailTo: text("email_to").notNull().default(""),
    unsubscribeTo: text("unsubscribe_to").notNull().default(""),
    title: text("title").notNull().default("E-post"),
    sortOrder: integer("sort_order").default(0).notNull(),
    createdAt: text("created_at")
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
    updatedAt: text("updated_at")
      .default(sql`CURRENT_TIMESTAMP`)
      .$onUpdate(() => sql`CURRENT_TIMESTAMP`)
      .notNull(),
  },
  (table) => [check("settings_single_row", sql`${table.id} = 1`)],
);
