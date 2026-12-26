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

## Roles and permissions

Defined in `src/lib/permissions.ts`. Every server function that touches private data
starts with `requirePermission(...)`; hiding a button or page is not enough.

## Changing the database

Edit `src/db/schema.ts`, run `bun run db:generate`, and commit the new file in `drizzle/`.
