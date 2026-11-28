# Musirist API Rate Limit Policy

## Purpose and scope

Every request under `/api` passes through a shared fixed-window limiter before JSON parsing. Higher-cost entry points have an additional endpoint-specific limit. Existing controller quotas remain active as a second guard where they already exist.

Counters are stored through the cache adapter. With `REDIS_URL` configured, counters are atomic Redis counters shared by backend instances. If Redis is unavailable, the adapter falls back to bounded in-process memory to keep the API available; that fallback does not coordinate limits across multiple instances.

## Default policies

| Scope | Default budget | Identity |
| --- | --- | --- |
| All API requests | 900 requests per 15 minutes | Client IP |
| Login, registration, password reset, social login | 30 attempts per 15 minutes | Client IP |
| Account based authentication attempts | 10 attempts per 15 minutes | Normalized email, username, or login identifier |
| OTP request endpoints | 20 requests per hour | Client IP |
| OTP request account | 5 requests per hour | Normalized email, username, or login identifier |
| Search endpoints | 120 requests per minute | Authenticated user, otherwise client IP |
| Uploads and upload signatures | 30 requests per hour | Authenticated user, otherwise client IP |
| YouTube preview and imports | 20 requests per hour | Authenticated user, otherwise client IP |

The controller's existing YouTube song import quota, Cloudinary quota, password reset cooldown, and OTP verification attempt limit continue to apply. The most restrictive matching policy takes effect.

## Response contract

When a budget is exhausted, the API returns HTTP `429` and does not call the controller:

```json
{
  "success": false,
  "code": "RATE_LIMITED",
  "error": "A human-readable message",
  "message": "A human-readable message",
  "retryAfter": 30
}
```

Responses include `Retry-After`, `RateLimit-Limit`, `RateLimit-Remaining`, `RateLimit-Reset`, and `RateLimit-Policy`. CORS exposes these headers to the web client. The frontend response interceptor preserves the error response and adds `error.rateLimit.retryAfter` and `error.rateLimit.message`; it does not retry requests automatically, since a repeated write may not be safe.

## Configuration

Optional environment variables override the defaults. Values must be positive integers and are clamped to a safe maximum.

| Variable | Default |
| --- | ---: |
| `API_RATE_LIMIT_MAX` | 900 |
| `API_RATE_LIMIT_WINDOW_SECONDS` | 900 |
| `AUTH_RATE_LIMIT_IP_MAX` | 30 |
| `AUTH_RATE_LIMIT_ACCOUNT_MAX` | 10 |
| `AUTH_RATE_LIMIT_WINDOW_SECONDS` | 900 |
| `OTP_RATE_LIMIT_IP_MAX` | 20 |
| `OTP_RATE_LIMIT_ACCOUNT_MAX` | 5 |
| `OTP_RATE_LIMIT_WINDOW_SECONDS` | 3600 |
| `SEARCH_RATE_LIMIT_MAX` | 120 |
| `SEARCH_RATE_LIMIT_WINDOW_SECONDS` | 60 |
| `UPLOAD_RATE_LIMIT_MAX` | 30 |
| `UPLOAD_RATE_LIMIT_WINDOW_SECONDS` | 3600 |
| `YOUTUBE_IMPORT_RATE_LIMIT_MAX` | 20 |
| `YOUTUBE_IMPORT_RATE_LIMIT_WINDOW_SECONDS` | 3600 |

Set `REDIS_URL` in deployments with more than one backend process to share counters. `TRUST_PROXY` is disabled by default. When the API is behind a reverse proxy, configure it to the exact trusted proxy hop count or trusted proxy subnet; do not trust arbitrary forwarded headers.

## Operational notes

- Client IP and account identifiers are SHA-256 hashed before they are used as cache keys.
- CORS preflight requests are not counted.
- Rate-limit storage errors use the cache adapter's memory fallback and are logged; the request continues if the adapter itself unexpectedly throws.
- Review request volume and 429 rates after deployment. If normal traffic is limited, adjust the relevant policy instead of increasing every limit globally.
- These controls reduce abuse and accidental bursts. They are not a substitute for request validation, authorization, upload limits, or infrastructure level DDoS protection.

## Verification

Run the focused middleware tests from the backend repository:

```powershell
node --test src/middleware/rate-limit.middleware.test.js
```
