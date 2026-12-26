# Chùa Vạn Phật

Task management for the temple: accounts, roles, and the *trực nhà* (house duty) roster.
Built with TanStack Start, Drizzle and PostgreSQL. Uses [Bun](https://bun.sh).

## Run locally

```bash
bun install
cp .env.example .env.local   # then fill it in
bun run db:migrate
bun run dev
```

Sign up at http://localhost:3000/signup, then make that account an admin:

```bash
bun run make-admin you@example.com
```

## Deploy on Dokploy

1. Create an application from this repository with build type **Dockerfile**.
2. Under **Environment**, set the variables listed in `.env.example`. `APP_URL` must be the public `https://` address.
3. Under **Domains**, add the domain with container port **3000** and HTTPS on.
4. Deploy. Pending migrations run each time the container starts.
5. Sign up on the site, then run this in the container's terminal:

   ```bash
   bun scripts/make-admin.js you@example.com
   ```

Run a single replica: rate-limit counters are kept in memory.

## Push notifications

Members turn reminders on for each device from the duty page. Whoever is on duty is
reminded at 18:00 the evening before and at 6:00 that morning, Vietnam time; change
this in `src/server/reminders.server.ts`. The running server sends them itself, but
never in development. Set the `FCM_*` variables to turn the feature on. The site must
use HTTPS, and on iPhones it must first be added to the home screen.

## Swapping duty days

On the swap page (`/swaps`), a member asks for a swap, everyone not marked busy that day
is notified, and helpers answer with a price. Busy days can repeat every week; the rule
for that is in `src/lib/busy.ts`. The steps of a swap are described in `src/lib/swap.ts`.
The site only records what people confirm; it never sees the bank transfer itself.

## Roles and permissions

Defined in `src/lib/permissions.ts`. Every server function that touches private data
starts with `requirePermission(...)` or `requireUser()`; hiding a button or page is not
enough. Pages for signed-in people go in `src/routes/_app/_member/`.

The month calendar at `/duty` is public: anyone with the link sees who is on duty.

## Members and accounts

An administrator can add someone with only a name and put them on the roster right away.
When that person signs up, they pick their name from the list and the account is linked to
it, keeping their duty days. Someone who is not on the list is added as a new member.
Anyone can pick any unlinked name, so if the wrong person did, open **Sửa** on the members
page and choose **Gỡ tài khoản**.

## Changing the database

Edit `src/db/schema.ts`, run `bun run db:generate`, and commit the new file in `drizzle/`.
