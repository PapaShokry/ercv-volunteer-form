# ERCV volunteer form - Vercel build

Live at https://ercv-volunteer-form-58xi.vercel.app (Vercel project ercv-volunteer-form-58xi, root directory vercel, production branch main). Pushes to main deploy.

The same Arabic RTL volunteer registration form, the same Google Sheet, running on
Vercel instead of Apps Script. Validations, duplicate/identity checks, the review
queue and receipts behave exactly as the Apps Script version: the validation code
was extracted from the deployed Code.gs rather than rewritten, so the messages,
the payload shape and the payload hash are byte-identical.

## How it fits together

| Piece | What it does |
| --- | --- |
| index.html | The form (ported from Index.html); calls /api/* instead of google.script.run |
| api/bootstrap.js | Config lists, current month window, nonce |
| api/begin.js | Identity validation + match against the 7 specialty tabs |
| api/submit.js | Attendance-only write, or append a PENDING row to the review tab |
| api/health.js | Public: whether the app is up and can reach its data, nothing more. Full diagnostics need the `x-ercv-diag-token` header and go to the logs as well. |
| lib/ercv-core.js | The Apps Script validation functions, extracted verbatim |
| lib/store.js | Sheets reads/writes + Redis caching |
| lib/sheets.js | Sheets v4 REST client (service-account JWT, no SDK) |
| lib/redis.js | Upstash REST cache, memory fallback |

Approval is untouched: supervisors still set the decision cell in the review tab and
the existing Apps Script approval module transfers the row. The Vercel app writes the
same 30 columns with the same payload hash, so the module accepts its rows.

## Environment variables

| Name | Needed | Purpose |
| --- | --- | --- |
| ERCV_INDEX_SALT | yes | Long random string, generated in Vercel. Identities are HMAC-SHA256'd with it before they become cache keys and sessions keep a digest instead of the identity. Without it the identity index is not cached in Redis and sessions stay per instance; /api/health shows identityHashing: off. |
| GOOGLE_SERVICE_ACCOUNT_JSON | yes | Service-account key (raw JSON or base64) for the Sheet |
| UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN | no | Shared cache (KV_REST_API_URL / KV_REST_API_TOKEN also work) |
| ERCV_ACCEPTING | no | 0 pauses registration with the Arabic pause message |
| ERCV_DIAG_TOKEN | no | Unlocks the detailed /api/health report via the `x-ercv-diag-token` header. Without it the endpoint is status only. |
| ERCV_SOURCE_ID | yes | The spreadsheet id. Kept out of the repo: the source sheet is link-shared, so a committed id is a committed edit link. |
| ERCV_INDEX_TTL | no | Seconds the identity index stays cached (default 180) |
| ERCV_RESIDENCE_HMAC_SECRET | no | Enables the residence-governorate prefill |

Without Redis the app still runs on a per-instance memory cache.

## Caching

- identity index (id to row, per specialty tab): 180 s, invalidated on every write
- source/review headers and spreadsheet metadata: 15 min
- nonce and session tokens: 30 min
- Redis keys hold a sha256 of the identity, never the national ID itself

## Notes

- _hash_ reproduces an Apps Script quirk: Utilities.computeDigest hashes with
  US-ASCII, so every Arabic character becomes "?". Verified against 9 stored
  payload hashes in the live review sheet.
- A new volunteer row appears in the review queue within seconds; begin may use an
  index up to 3 minutes old, submit always re-reads live.
- Tests: node --test test/flow.test.js (mocked Sheets, no credentials needed).

## Stateless request state

Vercel runs several instances, so the form keeps nothing that has to survive a
round trip in one instance's memory. bootstrap returns a signed nonce
(`v1.<issued-at>.<random>.<hmac>`), and the session token is the state itself,
sealed with AES-256-GCM (`s1.<iv|tag|ciphertext>`, 30 minute expiry). Both keys
are derived from `ERCV_STATE_KEY`, or from `ERCV_INDEX_SALT` when that is the
only secret set. Redis is then a cache for the identity index, not a
requirement: without it the index is rebuilt per request and nothing breaks.
