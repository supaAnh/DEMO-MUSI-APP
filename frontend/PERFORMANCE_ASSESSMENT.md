# Performance Assessment

## Scope and measurement method

This assessment covers the production frontend bundle, the startup request flow, paused playback synchronization, and the Discovery content query path in the backend. Frontend sizes come from Vite production builds and gzip output. Before and after builds used the same workspace and build command.

The app was visible in Brave, but DevTools could not be activated reliably for runtime/network profiling. The configured PostgreSQL service was not exercised. Runtime latency, Core Web Vitals, API p50/p95, and real-device network waterfalls are not reported as measured values.

## Baseline

Measured before these performance changes:

| Artifact | Raw size | Gzip size |
| --- | ---: | ---: |
| Main JavaScript bundle | 938.32 kB | 275.03 kB |
| Main CSS bundle | 372.23 kB | 59.19 kB |
| Vite build duration | 3.70 s | — |

The JavaScript bundle exceeded Vite's 500 kB warning threshold. It included screens and third-party functionality that are not needed to render the current route.

## Changes applied

1. Route and screen code is split by use. Authentication, Home, Admin, Artist, Creator Statistics, UserInfo, and PlayerPage load as separate chunks. Toast code loads only when a toast is actually shown.
2. `ProtectedRoute` now passes its successful verification response to Home. Home reuses it instead of issuing a second `/api/auth/verify` call. The verification promise is cached across React StrictMode effect replay, avoiding duplicate verification during development.
3. Facebook's SDK is no longer inserted into every page through `index.html`. It is initialized from the Facebook login control, so Discovery and other non-authenticated routes do not download this third-party script. The login page still preloads the SDK and retains its Facebook page-view event.
4. Liquid Glass keeps its WebGL refraction. The `html2canvas` module is dynamically imported only for the shared page snapshot, and the snapshot is scheduled for browser idle time. Refraction offsets are now converted from source-image pixels to normalized UVs, preventing viewport-sized sampling jumps across device responses. The CSS glass fallback can render while the snapshot is pending.
5. Playback state is no longer written to the server every ten seconds while paused. The latest state is written once when playback transitions to paused; the ten-second synchronization continues while playing.
6. The Discovery featured-item query now runs alongside the other Discovery content queries rather than after those queries have completed.

## After changes

Measured in the final Vite production build:

| Artifact | Raw size | Gzip size | Loading behavior |
| --- | ---: | ---: | --- |
| Application entry | 335.97 kB | 110.15 kB | Loaded at startup |
| Home route | 235.66 kB | 71.22 kB | Loaded after route verification |
| Home CSS | 212.58 kB | 33.49 kB | Loaded with Home |
| Shared/index CSS | 7.42 kB | 2.25 kB | Loaded at startup |
| Liquid Glass wrapper | 30.70 kB | 9.30 kB | Loaded with player/navigation surfaces |
| `html2canvas` | 199.49 kB | 46.77 kB | Deferred until the browser is idle |
| UserInfoPage | 32.10 kB | 9.89 kB | Loaded when opening a profile |
| PlayerPage | 23.95 kB | 7.97 kB | Loaded when opening PlayerPage |
| Auth page | 26.55 kB | 8.75 kB | Loaded on the login route |
| Vite build duration | 8.89 s | — | One isolated measured build |

The largest emitted JavaScript chunk is now 335.97 kB raw, below the previous 500 kB warning threshold. For the first Home view, the entry, Home, shared runtime, Liquid Glass wrapper, and their required styles total approximately 226.5 kB gzip on a compact viewport, before the deferred snapshot module. This is about 32% below the previous combined main JS+CSS gzip size of 334.22 kB. Desktop additionally loads the RightSideBar chunk when it is rendered.

The isolated build took longer than the 3.70 s baseline (8.89 s in this run); Vite's timing report attributes most of that time to Babel transforms. This is build-time feedback for developers and does not measure page runtime, so it should be profiled separately if build latency matters.

The login route starts with the shared entry and the Auth chunk instead of downloading the entire Home experience. Opening a profile or PlayerPage adds only its screen chunk and styles at that point.

## Network and backend assessment

- A production Home visit previously performed token verification in ProtectedRoute and then repeated it in Home. It now performs one verification call and reuses the returned account details.
- Playback-state writes while paused previously continued at six requests per minute. The revised behavior sends a checkpoint when playback pauses and makes no periodic writes while it remains paused. Active playback retains the existing six-per-minute cadence.
- The Facebook SDK request is absent from non-auth routes; it is requested on the login experience.
- Discovery already caps initial songs, releases, albums, and playlists at ten each. Its later pages also use ten-item limits. The featured record no longer adds a serial database wait after the content queries.
- Backend tests and syntax checks pass, but no database-backed response timing was collected. The local test run also reports that Redis is not configured and uses the in-memory cache fallback. Production API latency and multi-instance cache behavior still require measurement in the deployed environment.

## Validation

- Frontend: `npm run build` passed in 8.89 s; `npm test` passed all 5 tests.
- Backend: `npm test` passed all 6 tests; `node --check src/Search/search.controller.js` passed.
- `git diff --check` passed for the performance changes.
- The final build no longer emits the oversized JavaScript chunk warning.
- Liquid Glass refraction now uses source-image pixel offsets divided by texture dimensions; build and test pass. Runtime shader visual inspection across all three responses remains unverified because browser DevTools could not be activated reliably.

## Remaining performance work

The three actively registered Be Vietnam Pro font files total about 405 kB raw in the build. Converting those font files to WOFF2 and checking actual font usage in a browser is the clearest next asset-size opportunity. This was not changed because a local font conversion tool was unavailable and font rendering was not verified in a browser.

Collect field or browser measurements for LCP, INP, CLS, image transfer, API p50/p95, and the delayed Liquid Glass snapshot before tuning database indexes, cache durations, or image delivery. Current bundle measurements prove reduced and deferred JavaScript transfer; they do not establish a specific real-user page-load time.
