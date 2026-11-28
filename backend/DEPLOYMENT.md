# First deployment: Render

## Web service

- Runtime: Node.
- Root directory: /backend.
- Branch: deploy main.
- Build command: `npm ci`.
- Start command: `npm start`.
- Health check path: `/health`.
- Bind address: the service listens on `0.0.0.0` and Render's `PORT`.

The server waits for PostgreSQL and required startup initialization before opening its port. A database startup failure exits the process so Render reports a failed deploy instead of serving a broken API. Startup uses Sequelize `sync()` without `alter`; future production schema changes should use reviewed migrations.

## Required environment variables

Add these through the Render dashboard. Do not commit secrets or place them in a frontend build variable.

| Name | Purpose |
| --- | --- |
| `NODE_ENV` | Set to `production` |
| `POSTGRESQL_URL` | PostgreSQL connection URL, preferably Render PostgreSQL's internal URL when hosted in the same region |
| `JWT_ACCESS_SECRET` | Long, randomly generated private signing secret |
| `LinkFrontEnd` | Exact HTTPS origin of the deployed Cloudflare Pages site, without a trailing path |
| `TRUST_PROXY` | Match the trusted proxy hop/network topology; do not set `true` without verifying the path because forwarded IP headers affect rate limits and security decisions |

The API also reads optional configuration for Cloudinary uploads, YouTube imports, OAuth, email, and Redis. Keep credentials in Render's environment settings. Redis is optional and the current limiter has an in-memory fallback; that fallback does not share limits between multiple instances and resets on restart.

## Email is a deployment blocker for email-based flows on Render Free

The current mailer uses Gmail through SMTP. Render Free blocks outbound SMTP on ports 25, 465, and 587, so registration verification and password reset email delivery will fail on that plan. Choose an email provider with an HTTPS API and update the mailer to use that provider, or use a host/plan that allows the chosen SMTP path. No provider credentials are included here.

## Free plan limits

Render Free web services sleep after inactivity and can take time to wake. Render's free PostgreSQL database has a limited lifetime and no production-grade backup guarantees. Treat this as a beta/demo deployment; plan a persistent database and backups before relying on user data.

## Local checks before creating the service

```sh
npm ci
npm test
node --check server.js
node --check config/database.js
```

The service has not been deployed. GitHub does not include uncommitted working-tree changes; review and push the intended commit before connecting Render to the branch.



