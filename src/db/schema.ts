import { index, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";

/* ---- Accounts (shape defined by Better Auth) ---- */

export const user = sqliteTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: integer("email_verified", { mode: "boolean" }).notNull().default(false),
  image: text("image"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
});

export const session = sqliteTable(
  "session",
  {
    id: text("id").primaryKey(),
    token: text("token").notNull().unique(),
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
  },
  (t) => [index("session_user_idx").on(t.userId)],
);

export const account = sqliteTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: integer("access_token_expires_at", { mode: "timestamp_ms" }),
    refreshTokenExpiresAt: integer("refresh_token_expires_at", { mode: "timestamp_ms" }),
    scope: text("scope"),
    password: text("password"),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
  },
  (t) => [index("account_user_idx").on(t.userId)],
);

export const verification = sqliteTable(
  "verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
  },
  (t) => [index("verification_identifier_idx").on(t.identifier)],
);

/** Recent tries at a password, by account or by a device that has logged in before. Only hashes are kept. */
export const loginAttempts = sqliteTable("login_attempts", {
  key: text("key").primaryKey(),
  count: integer("count").notNull(),
  lastAt: integer("last_at", { mode: "timestamp_ms" }).notNull(),
});

/* ---- The app ----
 * Distances are metres, volumes millilitres, money thousandths of the
 * currency's main unit, dates YYYY-MM-DD. Units only affect display. */

export const preferences = sqliteTable("preferences", {
  userId: text("user_id").primaryKey().references(() => user.id, { onDelete: "cascade" }),
  distanceUnit: text("distance_unit", { enum: ["mi", "km"] }).notNull().default("mi"),
  volumeUnit: text("volume_unit", { enum: ["gal_us", "gal_uk", "l"] }).notNull().default("gal_us"),
  currency: text("currency").notNull().default("USD"),
  /** Where the person's device last was, such as America/Los_Angeles. Decides what “today” means. */
  timeZone: text("time_zone"),
});

export const vehicles = sqliteTable("vehicles", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  year: integer("year"),
  make: text("make"),
  model: text("model"),
  plate: text("plate"),
  /** How it's drawn. The allowed values are in lib/looks.ts. */
  body: text("body").notNull().default("sedan"),
  paint: text("paint").notNull().default("blue"),
  startDate: text("start_date").notNull(),
  startOdometer: integer("start_odometer").notNull(),
  archived: integer("archived", { mode: "boolean" }).notNull().default(false),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  /** Deleted things can be brought back for 30 days. scripts/backup.mjs removes them after that. */
  deletedAt: integer("deleted_at", { mode: "timestamp_ms" }),
});

export const vehicleMembers = sqliteTable(
  "vehicle_members",
  {
    vehicleId: text("vehicle_id").notNull().references(() => vehicles.id, { onDelete: "cascade" }),
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    role: text("role", { enum: ["owner", "driver"] }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.vehicleId, t.userId] }), index("member_user_idx").on(t.userId)],
);

/** A link that lets one more person into a car. Only a hash of its secret is kept. */
export const invites = sqliteTable(
  "invites",
  {
    id: text("id").primaryKey(),
    tokenHash: text("token_hash").notNull().unique(),
    vehicleId: text("vehicle_id").notNull().references(() => vehicles.id, { onDelete: "cascade" }),
    invitedBy: text("invited_by").notNull().references(() => user.id, { onDelete: "cascade" }),
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
  },
  (t) => [index("invite_vehicle_idx").on(t.vehicleId)],
);

export const categories = sqliteTable(
  "categories",
  {
    id: text("id").primaryKey(),
    /** Null for the built-in categories everyone has. */
    userId: text("user_id").references(() => user.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    sort: integer("sort").notNull().default(100),
    /** Money coming back, such as selling the car. */
    credit: integer("credit", { mode: "boolean" }).notNull().default(false),
    /** Counted in cost per distance before the user touches the filters. */
    onByDefault: integer("on_by_default", { mode: "boolean" }).notNull().default(true),
  },
  (t) => [index("category_user_idx").on(t.userId)],
);

export const imports = sqliteTable(
  "imports",
  {
    id: text("id").primaryKey(),
    vehicleId: text("vehicle_id").notNull().references(() => vehicles.id, { onDelete: "cascade" }),
    fileName: text("file_name").notNull(),
    rowCount: integer("row_count").notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    deletedAt: integer("deleted_at", { mode: "timestamp_ms" }),
    deletedBy: text("deleted_by").references(() => user.id, { onDelete: "set null" }),
  },
  (t) => [index("import_vehicle_idx").on(t.vehicleId)],
);

export const events = sqliteTable(
  "events",
  {
    id: text("id").primaryKey(),
    vehicleId: text("vehicle_id").notNull().references(() => vehicles.id, { onDelete: "cascade" }),
    type: text("type", { enum: ["fuel", "service", "expense"] }).notNull(),
    date: text("date").notNull(),
    odometer: integer("odometer"),
    vendor: text("vendor"),
    notes: text("notes"),
    /** Who logged it, for cars with more than one person. */
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    importId: text("import_id").references(() => imports.id, { onDelete: "cascade" }),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    /** Who last changed it, and when. Null until someone does. */
    updatedBy: text("updated_by").references(() => user.id, { onDelete: "set null" }),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }),
    /** The same moment as its import's, when it went with the whole import. */
    deletedAt: integer("deleted_at", { mode: "timestamp_ms" }),
    deletedBy: text("deleted_by").references(() => user.id, { onDelete: "set null" }),
  },
  (t) => [index("event_vehicle_date_idx").on(t.vehicleId, t.date), index("event_import_idx").on(t.importId)],
);

export const fuelDetails = sqliteTable("fuel_details", {
  eventId: text("event_id").primaryKey().references(() => events.id, { onDelete: "cascade" }),
  volume: integer("volume").notNull(),
  fullTank: integer("full_tank", { mode: "boolean" }).notNull(),
  missedPrevious: integer("missed_previous", { mode: "boolean" }).notNull().default(false),
});

/** Every cost is an item, fuel included, so cost filters work the same for all events. */
export const eventItems = sqliteTable(
  "event_items",
  {
    id: text("id").primaryKey(),
    eventId: text("event_id").notNull().references(() => events.id, { onDelete: "cascade" }),
    categoryId: text("category_id").notNull().references(() => categories.id),
    description: text("description"),
    cost: integer("cost").notNull(),
  },
  (t) => [index("item_event_idx").on(t.eventId), index("item_category_idx").on(t.categoryId)],
);

/** Work that comes round again, by distance, by time, or whichever comes first. */
export const reminders = sqliteTable(
  "reminders",
  {
    id: text("id").primaryKey(),
    vehicleId: text("vehicle_id").notNull().references(() => vehicles.id, { onDelete: "cascade" }),
    /** Also what's looked for in entry descriptions, to know when it was last done. */
    name: text("name").notNull(),
    everyDistance: integer("every_distance"),
    everyMonths: integer("every_months"),
    /** When it was last done, if that isn't in the history. */
    lastDate: text("last_date"),
    lastOdometer: integer("last_odometer"),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  },
  (t) => [index("reminder_vehicle_idx").on(t.vehicleId)],
);

/** What the person said about a reminder when saving an entry: that it was done then, or that it wasn't.
 * With nothing here, the entry's descriptions decide. */
export const reminderEntries = sqliteTable(
  "reminder_entries",
  {
    reminderId: text("reminder_id").notNull().references(() => reminders.id, { onDelete: "cascade" }),
    eventId: text("event_id").notNull().references(() => events.id, { onDelete: "cascade" }),
    done: integer("done", { mode: "boolean" }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.reminderId, t.eventId] }), index("reminder_entry_event_idx").on(t.eventId)],
);
