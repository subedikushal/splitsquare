import { sql } from 'drizzle-orm';
import { bigint, boolean, customType, date, index, integer, jsonb, pgTable, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';

/** Binary column. Sent as Postgres hex text so it works over Neon's HTTP driver, which may return either form. */
const bytea = customType<{ data: Buffer; driverData: string | Buffer | Uint8Array }>({
  dataType: () => 'bytea',
  toDriver: (value) => `\\x${value.toString('hex')}`,
  fromDriver: (value) =>
    typeof value === 'string' ? Buffer.from(value.startsWith('\\x') ? value.slice(2) : value, value.startsWith('\\x') ? 'hex' : 'base64') : Buffer.from(value),
});

/** One row per person who has signed in. The id is the Clerk user id. */
export const users = pgTable('users', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email'),
  imageUrl: text('image_url'),
  /** Seed for the generated avatar they picked; null shows their Google photo or initials. */
  avatar: text('avatar'),
  currency: text('currency').notNull().default('USD'),
  /** Bank account, UPI id, PayPal, Lightning address… shown to people who owe this user. */
  paymentDetails: text('payment_details').notNull().default(''),
  notify: boolean('notify').notNull().default(true),
  /** Email about changes in their groups. */
  emailNotify: boolean('email_notify').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

/** A card or account the user pays with, stored only as a nickname ("Chase Sapphire", "Visa •4821"). Never a full number. */
export const accounts = pgTable(
  'accounts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    kind: text('kind', { enum: ['credit', 'debit', 'bank', 'cash', 'wallet'] }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('accounts_user_idx').on(t.userId)],
);

/** Personal income and expenses, in the user's own currency. Amounts are whole cents. */
export const entries = pgTable(
  'entries',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    kind: text('kind', { enum: ['expense', 'income'] }).notNull(),
    amount: bigint('amount', { mode: 'number' }).notNull(),
    currency: text('currency').notNull(),
    category: text('category').notNull(),
    note: text('note').notNull().default(''),
    date: date('date', { mode: 'string' }).notNull(),
    recurrenceId: uuid('recurrence_id'),
    /** The card or account it was paid with or paid into. Removing the card keeps the entry. */
    accountId: uuid('account_id').references(() => accounts.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('entries_user_date_idx').on(t.userId, t.date), index('entries_account_idx').on(t.accountId)],
);

export const groups = pgTable('groups', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  currency: text('currency').notNull(),
  color: text('color').notNull().default('slate'),
  minimize: boolean('minimize').notNull().default(true),
  inviteCode: text('invite_code').notNull().unique(),
  inviteActive: boolean('invite_active').notNull().default(true),
  /** Permission given to people who join by link: 10 read-only, 20 can edit. */
  defaultPermission: integer('default_permission').notNull().default(20),
  archivedAt: timestamp('archived_at', { withTimezone: true }),
  createdBy: text('created_by')
    .notNull()
    .references(() => users.id),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const PERMISSION = { read: 10, write: 20, owner: 30 } as const;

/** A person in a group. userId is empty until a friend joins and claims the name; `pending` rows are invitations. */
export const groupMembers = pgTable(
  'group_members',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    groupId: uuid('group_id')
      .notNull()
      .references(() => groups.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    userId: text('user_id').references(() => users.id, { onDelete: 'set null' }),
    /** Default share when splitting, as a decimal string ("2" for a couple). */
    weight: text('weight').notNull().default('1'),
    active: boolean('active').notNull().default(true),
    permission: integer('permission').notNull().default(20),
    paymentDetails: text('payment_details').notNull().default(''),
    /** Lower-case email: required for people added from now on, so they get updates and are matched when they sign in. */
    email: text('email'),
    /** Invited by email and not accepted yet: left out of balances, splits and the people list until they accept. */
    pending: boolean('pending').notNull().default(false),
    /** Who sent the invite. */
    invitedBy: text('invited_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('group_members_group_idx').on(t.groupId),
    uniqueIndex('group_members_group_email_idx')
      .on(t.groupId, t.email)
      .where(sql`${t.email} is not null`),
    index('group_members_email_idx').on(t.email),
    uniqueIndex('group_members_group_user_idx')
      .on(t.groupId, t.userId)
      .where(sql`${t.userId} is not null`),
  ],
);

export type StoredPayment = { memberId: string; amount: number };
export type StoredSplit =
  { mode: 'even'; members: { memberId: string }[] } | { mode: 'shares'; members: { memberId: string; weight: string }[] } | { mode: 'amounts'; members: StoredPayment[] };
/** Itemised receipt lines, kept so the form can show them again; the split holds the result. */
export type StoredItem = { name: string; amount: number; forWhom: string[] };

/** A shared expense, an income, or a transfer when someone pays someone back. */
export const groupTransactions = pgTable(
  'group_transactions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    groupId: uuid('group_id')
      .notNull()
      .references(() => groups.id, { onDelete: 'cascade' }),
    type: text('type', { enum: ['expense', 'income', 'transfer'] }).notNull(),
    purpose: text('purpose').notNull().default(''),
    date: date('date', { mode: 'string' }).notNull(),
    /** In `currency`; converted to the group currency with `rate`. */
    total: bigint('total', { mode: 'number' }).notNull(),
    currency: text('currency').notNull().default('USD'),
    rate: text('rate').notNull().default('1'),
    category: text('category'),
    paidBy: jsonb('paid_by').$type<StoredPayment[]>().notNull(),
    split: jsonb('split').$type<StoredSplit>().notNull(),
    items: jsonb('items').$type<StoredItem[]>(),
    receiptId: uuid('receipt_id'),
    recurrenceId: uuid('recurrence_id'),
    createdBy: text('created_by')
      .notNull()
      .references(() => users.id),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('group_transactions_group_idx').on(t.groupId, t.date)],
);

/** Receipt photos, resized in the browser before upload. */
export const receipts = pgTable('receipts', {
  id: uuid('id').primaryKey().defaultRandom(),
  groupId: uuid('group_id')
    .notNull()
    .references(() => groups.id, { onDelete: 'cascade' }),
  mime: text('mime').notNull(),
  data: bytea('data').notNull(),
  createdBy: text('created_by')
    .notNull()
    .references(() => users.id),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export type RepeatRule = { every: 'month'; on: 'day' } | { every: 'month'; on: 'weekday' } | { every: 'month'; on: 'last' } | { every: 'year' };

/**
 * A repeating group transaction or personal entry. `template` holds the row to copy;
 * `nextDate` is the next date to create. A daily job (and each visit) creates what is due.
 */
export const recurrences = pgTable('recurrences', {
  id: uuid('id').primaryKey().defaultRandom(),
  groupId: uuid('group_id').references(() => groups.id, { onDelete: 'cascade' }),
  userId: text('user_id').references(() => users.id, { onDelete: 'cascade' }),
  rule: jsonb('rule').$type<RepeatRule>().notNull(),
  startDate: date('start_date', { mode: 'string' }).notNull(),
  nextDate: date('next_date', { mode: 'string' }).notNull(),
  template: jsonb('template').$type<Record<string, unknown>>().notNull(),
  createdBy: text('created_by')
    .notNull()
    .references(() => users.id),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

/** Group history: who changed what, for the History screen and notifications. */
export const groupChanges = pgTable(
  'group_changes',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    groupId: uuid('group_id')
      .notNull()
      .references(() => groups.id, { onDelete: 'cascade' }),
    userId: text('user_id').references(() => users.id, { onDelete: 'set null' }),
    action: text('action').notNull(),
    summary: text('summary').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('group_changes_group_idx').on(t.groupId, t.createdAt)],
);

export const pushSubscriptions = pgTable('push_subscriptions', {
  endpoint: text('endpoint').primaryKey(),
  userId: text('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  p256dh: text('p256dh').notNull(),
  auth: text('auth').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

/** Cached exchange rates: units of each currency per 1 USD. */
export const exchangeRates = pgTable('exchange_rates', {
  base: text('base').primaryKey(),
  rates: jsonb('rates').$type<Record<string, number>>().notNull(),
  fetchedAt: timestamp('fetched_at', { withTimezone: true }).notNull().defaultNow(),
});
