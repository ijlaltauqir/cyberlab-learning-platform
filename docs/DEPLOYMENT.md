# Deployment and operations

## Options considered

| | Vercel with Neon | Render | Railway | Own server |
|---|---|---|---|---|
| HTTPS, secrets | Included | Included | Included | Yours to run |
| PostgreSQL | Neon, serverless, with point-in-time restore | Built in | Built in | Yours to run |
| Fit with Next.js 16 | Best, same vendor | Good | Good | Good |
| Effort | Low | Low | Low | High |

**Choice: Vercel and Neon.** Both have offered free plans that suit a portfolio project. Check their current limits and terms before you rely on them. Nothing in the code depends on either one.

## Steps

1. In Neon, create a project and copy the **pooled** connection string. It ends with `sslmode=require`.
2. In Vercel, import the GitHub repository.
3. Set these before the first deployment, marked as sensitive:

   | Variable | Value |
   |---|---|
   | `DATABASE_URL` | The Neon string |
   | `BETTER_AUTH_SECRET` | A new random value from `openssl rand -base64 32`. Do not reuse the local one |
   | `BETTER_AUTH_URL` | Only for your own domain: `https://` and the domain, without a slash at the end. Without it, the app uses the production address that Vercel provides |

4. Deploy. The build runs the migrations, adds missing content and then builds the app.
5. Register your account on the site, then appoint yourself from your computer. In PowerShell: `$env:DATABASE_URL="<Neon string>"; npm run admin:grant -- you@example.com`
6. Optional: set `RESEND_API_KEY` and `MAIL_FROM` for password reset. New accounts must then confirm their address.

`vercel.json` deploys only the `main` branch, because a preview build would run its migrations on the production database. If you want previews, give them their own Neon branch first. It also runs the app in Singapore (`sin1`), next to the database. Keep both in the same region.

## Check after each deployment

- `/api/health` answers `ok`.
- Register, sign in, pass a knowledge check and solve a lab task.
- `/admin` shows "This page does not exist" to a student.
- The browser console shows no errors, on a phone as well.
- Response headers contain `Content-Security-Policy` and `Strict-Transport-Security`.

## Client addresses and rate limits

The limiter reads the client address from `x-real-ip`, which Vercel sets itself. Behind another proxy, set `TRUSTED_IP_HEADER` to a header that your proxy **overwrites**. Never expose `next start` directly to the internet, because clients could then send that header themselves. The limit for each account works in any case.

## Database rights

Neon's default role owns its database. For stricter separation, run migrations as the owner and give the app a second role:

```sql
create role cyberlab_app login password '...';
grant usage on schema public to cyberlab_app;
grant select, insert, update, delete on all tables in schema public to cyberlab_app;
grant usage, select on all sequences in schema public to cyberlab_app;
revoke update, delete on audit_log from cyberlab_app;
```

## Backups

Neon keeps a history for point-in-time restore, and its length depends on the plan. Also take a weekly copy and store it encrypted:

```bash
pg_dump "$DATABASE_URL" --format=custom --file="cyberlab-$(date +%F).dump"
pg_restore --clean --if-exists --no-owner --dbname "$RESTORE_URL" cyberlab-2026-01-01.dump
```

Test a restore into an empty database before you need one. Dumps contain personal data and password hashes. `.gitignore` excludes `*.dump`.

## Errors and rollback

Server errors are written as JSON lines to the platform log, and unhandled ones also appear under *Administration, Activity*. To roll back, promote the previous deployment in Vercel. Migrations only move forward, so write them to be compatible with the previous version.

## If a secret leaks

1. Create a new `BETTER_AUTH_SECRET`. This signs everyone out.
2. Reset the database password in Neon and update `DATABASE_URL`.
3. Redeploy, then read the audit log and the Neon query history.
