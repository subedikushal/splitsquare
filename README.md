<div align="center">

<img src="public/icon-192.png" width="72" height="72" alt="SplitSquare icon" />

# SplitSquare

**Track your own spending and split costs with friends.**
An installable web app (PWA) built with Next.js. No app store needed.

[Live app](https://split-square.vercel.app) · [Features](#features) · [Run it locally](#run-it-locally) · [Deploy](#deploy-to-vercel) · [Contributing](CONTRIBUTING.md)

![Next.js 16](https://img.shields.io/badge/Next.js-16-black?logo=nextdotjs)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript&logoColor=white)
![Postgres](https://img.shields.io/badge/Neon-Postgres-00e599?logo=postgresql&logoColor=white)
![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)

</div>

<p align="center">
  <img src="docs/screenshots/home.png" width="250" alt="Home: spending this month and recent activity" />
  &nbsp;
  <img src="docs/screenshots/group-balances.png" width="250" alt="A trip group with balances and settle-up payments" />
  &nbsp;
  <img src="docs/screenshots/insights-charts.png" width="250" alt="Insights: income and spending by month, and by category" />
</p>

## Features

**Your own money**
- Log income and expenses in a couple of taps, with categories, notes and dates.
- Name the cards and accounts you pay with (nicknames only, never card numbers) and see spending per card.
- Repeating entries: monthly on the same day, the same weekday or the last day, or yearly.
- Insights: this month against last month, income and spending over 1, 3, 6 or 12 months, where the money went, and which card paid.

**Groups**
- Invite friends by email. They join only after they accept, and until then they stay out of balances.
- Or share an invite link or QR code. The owner can turn the link off, make a new one, and choose whether new people can edit or only view.
- A colour and a currency per group. Archive, restore, leave or delete a group.

**Shared expenses**
- Expenses, incomes and transfers, paid by one person or several.
- Split equally, by shares, by exact amounts, or item by item from a receipt.
- Any currency, converted at today's rate (cached for 12 hours). Rates can be changed for every entry at once.
- Receipt photos, resized in the browser, that you can expand and download.
- Future-dated entries stay out of balances until their day.

**Settling up**
- Fewest payments or direct payments between people.
- Mark a payment as paid, or settle everything at once.
- Remind someone with a push notification.

**Records**
- History of every change, with monthly totals.
- Search and filters by text, person, amount, type, category and date.
- CSV and Excel export, with each person's balance effect for every entry.

**On your phone**
- Installs to the home screen, with shortcuts to add an expense or income.
- Push notifications when someone changes something in your groups, and optional email updates.
- Light and dark themes, plus a profile with your name and a generated avatar.

## Screenshots

| Home | Cards | New entry | Insights |
|:---:|:---:|:---:|:---:|
| <img src="docs/screenshots/home.png" width="200" alt="Home with the Activity tab" /> | <img src="docs/screenshots/home-cards.png" width="200" alt="Home with spending per card" /> | <img src="docs/screenshots/add-expense.png" width="200" alt="Adding an expense" /> | <img src="docs/screenshots/insights-categories.png" width="200" alt="Spending by category and by card" /> |

| Groups | Balances | Entries | Profile |
|:---:|:---:|:---:|:---:|
| <img src="docs/screenshots/groups.png" width="200" alt="List of groups with your balance in each" /> | <img src="docs/screenshots/group-balances.png" width="200" alt="Group balances and who pays whom" /> | <img src="docs/screenshots/group-entries.png" width="200" alt="Group entries with search" /> | <img src="docs/screenshots/profile.png" width="200" alt="Profile with avatar picker" /> |

| Dark theme | Dark theme | Sign in |
|:---:|:---:|:---:|
| <img src="docs/screenshots/home-dark.png" width="200" alt="Home in the dark theme" /> | <img src="docs/screenshots/group-dark.png" width="200" alt="Group in the dark theme" /> | <img src="docs/screenshots/landing.png" width="200" alt="Landing page" /> |

The screenshots use made-up sample data.

## Tech stack

| Part | Choice |
|---|---|
| Framework | [Next.js 16](https://nextjs.org) App Router with Cache Components and Server Actions, React 19 |
| Language | TypeScript (strict) |
| Sign-in | [Clerk](https://clerk.com) with Google |
| Database | [Neon](https://neon.tech) Postgres through [Drizzle ORM](https://orm.drizzle.team) |
| Styling | Tailwind CSS v4 |
| Charts | Recharts |
| Notifications | Web Push (VAPID), email through Gmail SMTP or [Resend](https://resend.com) |
| Hosting | [Vercel](https://vercel.com), with a daily Vercel Cron job for repeating entries |

## Run it locally

You need Node.js 22.18 or newer (the version in [`.nvmrc`](.nvmrc) is recommended), a Neon database and a Clerk application.

1. **Clone and install**

   ```bash
   git clone https://github.com/subedikushal/splitsquare.git
   cd splitsquare
   npm install
   ```

2. **Create the services**
   - A [Neon](https://neon.tech) project. Copy its connection string.
   - A [Clerk](https://dashboard.clerk.com) application with **Google** turned on as a sign-in option. Copy the publishable and secret keys.

3. **Add your settings**

   ```bash
   cp .env.example .env.local
   ```

   Fill in at least `DATABASE_URL`, `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY`. Every variable is described in [`.env.example`](.env.example).

4. **Create the tables**

   ```bash
   npm run db:migrate
   ```

5. **Start the app** at http://localhost:3000

   ```bash
   npm run dev
   ```

### Environment variables

| Variable | Needed for |
|---|---|
| `DATABASE_URL` | **Required.** Neon connection string. `DATABASE_URL_UNPOOLED` is used for migrations when set. |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY` | **Required.** Sign-in. |
| `NEXT_PUBLIC_CLERK_SIGN_IN_URL` | Set to `/sign-in`. |
| `NEXT_PUBLIC_SITE_URL` | Links in emails and notifications. Defaults to the live app. |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | Push notifications. Generate with `npx web-push generate-vapid-keys`. |
| `CRON_SECRET` | The daily job at `/api/cron/recurring` that creates repeating entries. |
| `GMAIL_USER`, `GMAIL_APP_PASSWORD` | Email from Gmail, up to about 500 a day. Use a Google app password. |
| `RESEND_API_KEY`, `EMAIL_FROM` | Email through Resend, used when Gmail isn't set. Without a verified domain, Resend only delivers to your own address. |

Without the optional ones the app still works: notifications and emails are simply turned off.

### Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Development server on port 3000 |
| `npm run build` / `npm start` | Production build and server |
| `npm run check` | Type check, unit tests and lint (the same as CI) |
| `npm test` | Unit tests with the built-in Node test runner |
| `npm run db:generate` | New migration after you change `lib/db/schema.ts` |
| `npm run db:migrate` | Apply migrations to the database in `.env.local` |
| `npm run icons` | Redraw the app icons in `public/` |

## Deploy to Vercel

1. Import the repository in [Vercel](https://vercel.com/new).
2. Add the environment variables above to the project (Neon and Clerk are also available from the Vercel Marketplace, which fills them in for you).
3. Run `npm run db:migrate` once against the production database.
4. Deploy. [`vercel.json`](vercel.json) sets up the daily cron job; set `CRON_SECRET` so only Vercel can call it.

## Project layout

| Path | What it holds |
|---|---|
| `app/(app)/` | Signed-in pages: home, add, insights, groups (overview, entries, people, history, settings), invites, join, profile, settings |
| `app/api/` | Receipt images, CSV/Excel exports and the daily repeat job |
| `app/sign-in/`, `app/page.tsx` | Sign-in and the public landing page |
| `components/` | Forms, charts, navigation and shared UI |
| `lib/splitter.ts` | Splitting engine: exact cents, balances and fewest-payments settle-up |
| `lib/analytics.ts` | Income and spending analytics |
| `lib/recurrence.ts` | Repeat rules and due dates |
| `lib/actions/` | Server Actions. Each one checks the signed-in user and their permission in the group. |
| `lib/data/` | Database reads |
| `lib/db/schema.ts` | Database schema. Migrations live in `drizzle/`. |
| `lib/email.ts`, `lib/push.ts`, `lib/rates.ts` | Email, web push and exchange rates |
| `lib/view/` | Filters, export and form helpers |
| `proxy.ts` | Protects every page except the landing page and sign-in |
| `public/sw.js` | Service worker for offline support and push notifications |

## Contributing

Issues and pull requests are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) to get started, and [SECURITY.md](SECURITY.md) to report a security problem privately.

## License

[MIT](LICENSE)
