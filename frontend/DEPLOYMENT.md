# Cloudflare Workers demo deployment

The frontend is deployed as a Cloudflare Worker with static assets. The Worker proxies `/api/*` to the Render backend so the browser can keep using same-origin requests and authentication cookies.

## Workers Builds settings

- Repository: `supaAnh/DEMO-MUSI-APP`
- Production branch: `main`
- Root directory: `/frontend`
- Build command: `npm run build`
- Deploy command: `npx wrangler deploy`
- Build variable `VITE_GOOGLE_CLIENT_ID`: Google OAuth Web Client ID. Vite embeds this public client ID during the build.
- Build output directory is configured as `./dist` in `wrangler.jsonc`.

`wrangler.jsonc` configures the Worker entrypoint and sends `/api/*` requests to the Worker before static asset handling. `worker.js` validates `API_ORIGIN` and forwards the incoming method, path, query string, headers, body, and response cookies to the backend.

## Backend origin

`API_ORIGIN` is a non-secret runtime variable in `wrangler.jsonc`; it must be an HTTPS origin only, with no path or trailing API route. The demo value is `https://be-musi-app.onrender.com`.

## Verify after deployment

1. Open `https://fe-musi-app.banhangonline170.workers.dev/api/health` and confirm it returns `{"status":"ok"}`.
2. Open the FE login page and submit a valid login.
3. In DevTools Network, confirm `POST /api/auth/login` returns the BE response rather than `405`.

Render Free may take around a minute to wake after inactivity. A cold-start delay is expected; retry after `/api/health` responds. A `405` means the Worker proxy was not deployed or `/api/*` is not routed Worker-first.

## Cloudflare Pages alternative

The repository also retains `functions/api/[[path]].js` for a Pages deployment. If deploying to Pages instead, use build command `npm ci && npm run build`, output directory `dist`, and set `API_ORIGIN` under the Pages project's Production runtime variables. Do not rely on the Pages `functions/` directory for a `workers.dev` static-assets Worker.




