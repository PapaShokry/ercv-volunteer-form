# ERCV Volunteer Registration

[![CI](https://github.com/PapaShokry/ercv-volunteer-form/actions/workflows/ci.yml/badge.svg)](https://github.com/PapaShokry/ercv-volunteer-form/actions/workflows/ci.yml)
[![Live](https://img.shields.io/badge/live-ercv--volunteer--form-000000?logo=vercel&logoColor=white)](https://ercv-volunteer-form-58xi.vercel.app)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Node 22](https://img.shields.io/badge/node-22.x-339933?logo=node.js&logoColor=white)](vercel/package.json)

Arabic, right-to-left volunteer registration form for the Egyptian Red Crescent: a
volunteer records an attendance day, and the app matches the identity against the
existing volunteer records before anything is written.

The form started as a Google Apps Script web app. This repository is the port that
runs on Vercel against the same Google Sheet, with the same validations, the same
review queue and the same receipts, so the existing approval workflow keeps working
without changes.

**Live:** https://ercv-volunteer-form-58xi.vercel.app

The public link that has been shared with volunteers,
`https://papashokry.github.io/ercv-volunteer-form/`, is now a redirect to that address:
the root `index.html` sends the visitor on with a meta refresh, a canonical link and a
script, and carries an Arabic fallback button for anyone whose browser blocks both. The
old Apps Script form is kept unchanged in
[legacy/apps-script-form](legacy/apps-script-form/), and reverting the commit that
replaced the root page restores it.

| Phone (390 x 844) | Laptop (1440 x 900) |
| --- | --- |
| <img src="docs/screenshots/phone-stage-1.png" width="300" alt="Identity stage on a phone: type of identity, national ID field, and a pinned Next button"> | <img src="docs/screenshots/laptop-stage-2.png" width="700" alt="Data stage on a laptop: two-column field grid, date and specialty side by side, right to left"> |

## The four stages

| # | Stage | What happens |
| --- | --- | --- |
| 1 | الهوية | Identity type, number and the details derived from it (birth date, sex, birth governorate) for the volunteer to confirm |
| 2 | البيانات | Attendance date, specialty, name, membership and contact details |
| 3 | المراجعة | A summary to check before sending |
| 4 | الإيصال | The receipt number, and what happens next |

A first-time volunteer's request is queued as `PENDING` for a supervisor. A known
volunteer whose stored details are unchanged has the attendance day written straight
onto their row. A submission that changes nothing is recorded as attendance too. A real
edit applies itself, and the changed cells are coloured with a note holding the previous
value; phones, residence and the identity itself still go to review. See
[docs/architecture.md](docs/architecture.md#correction-policy).

## How it works

```mermaid
flowchart LR
  B[Browser<br/>RTL form] -->|/api/bootstrap<br/>/api/begin<br/>/api/submit| F[Vercel Functions<br/>Node 22]
  F <-->|identity index<br/>optional cache| R[(Redis)]
  F -->|Sheets API v4<br/>service-account JWT| S[(Google Sheet)]
  S --> Q[Review queue tab]
  Q --> A[Existing Apps Script<br/>approval module]
  A --> V[Specialty tab:<br/>attendance days]
```

| Piece | Role |
| --- | --- |
| `vercel/index.html` | The form. Talks to `/api/*` instead of `google.script.run` |
| `vercel/api/bootstrap.js` | Field lists, the current attendance window, a signed nonce |
| `vercel/api/begin.js` | Validates the identity and looks for existing records |
| `vercel/api/submit.js` | Writes the attendance day, or appends a `PENDING` review row |
| `vercel/api/health.js` | Public status only: up, and can it reach its data |
| `vercel/lib/ercv-core.js` | The validation functions, extracted from the deployed Apps Script |
| `vercel/lib/store.js` | Sheet reads and writes, plus the cache in front of the hot lookups |
| `vercel/lib/sheets.js` | Sheets v4 client: service-account JWT, plain REST, no SDK |
| `vercel/lib/state.js` | Signed nonces and sealed session tokens |

More detail in [docs/architecture.md](docs/architecture.md).

## Validation

Every rule comes from the Apps Script version and produces the same Arabic message:

- Egyptian national ID: 14 digits, a real calendar date, not in the future, and a
  known birth-governorate code. Passport numbers are accepted for non-Egyptians.
- Birth date, sex and birth governorate are derived from the national ID and must
  match what the volunteer confirmed; a mismatch sends them back to stage 1.
- Attendance date must fall inside the current month and not be in the future.
- Phone numbers are normalised to `+20` for local numbers, then WhatsApp and the
  confirmation field must be identical.
- Specialty, nationality, governorate, mission and membership answers are checked
  against the same fixed lists the form shows.
- Payload shape and size are bounded, and the payload hash is byte-identical to the
  Apps Script hash, so the approval module accepts rows written here. That includes
  one deliberate quirk: Apps Script hashes as US-ASCII, so Arabic text collapses to
  `?`. It is reproduced exactly rather than fixed, because the stored hashes depend
  on it.

## Duplicate and identity detection

`begin` normalises the identity and looks it up in an index built from the identity
column of every specialty tab: one `batchGet` for all of them, keyed by an HMAC of
the identity, cached for three minutes.

| Matches | What happens |
| --- | --- |
| 0 | A new `PENDING` row in the review queue |
| 1, details unchanged | The attendance day is written on that row directly |
| 1, a correction that changes nothing | The attendance day is written, nothing is queued |
| 1, a correction to an allow-listed field | The edit applies to the row, and the changed cells are coloured with a note holding the previous value |
| 1, a correction to a phone, residence or the specialty | A `PENDING` row carrying the correction for a supervisor |
| 2 or more | The request is refused and the volunteer is asked to contact a supervisor |

`submit` re-reads the identity live rather than trusting the cache, and refuses if the
record changed between the two steps.

## Stateless sessions

Vercel answers a request from any instance, so nothing that has to survive a round
trip lives in one instance's memory:

- The nonce is a signed token, `v1.<issued-at>.<random>.<hmac>`, valid for two hours.
- The session token *is* the state: AES-256-GCM sealed, `s1.<iv|tag|ciphertext>`, with
  a 30-minute expiry. It holds a digest of the identity fields, never the fields.
- Redis is a cache in front of the sheet reads, not a requirement. Without it the
  index is rebuilt per request and the app still works.

## Local development

```bash
cd vercel
npm test                      # 37 tests against a mocked Sheets API, no credentials
node scripts/dev-server.js    # http://localhost:3000
```

The dev server runs the real handlers and serves the form. With no credentials set,
the form loads and the API answers with the Arabic "unavailable" message, which is
also the quickest way to see that error path. To exercise real reads, set
`ERCV_SOURCE_ID` and `GOOGLE_SERVICE_ACCOUNT_JSON` in the environment first. Never
point a local run at the production sheet for a write test.

## Deployment

Pushes to `main` deploy the Vercel project (root directory `vercel`). Setup, the
service-account share, environment variables, pausing the form and rollback are in
[docs/deployment.md](docs/deployment.md).

## Environment variables

Names only, no values, ever. Set them in Vercel, never in the repository.

| Name | Required | Purpose |
| --- | --- | --- |
| `ERCV_SOURCE_ID` | yes | The spreadsheet id. Kept out of the repo on purpose: the sheet is link-shared, so a committed id is a committed edit link |
| `GOOGLE_SERVICE_ACCOUNT_JSON` | yes | Service-account key, raw JSON or base64. Needs edit access to the sheet |
| `ERCV_INDEX_SALT` | yes | Long random string. Identities are HMAC-SHA256'd with it before they become cache keys |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | no | Shared cache. `KV_REST_API_URL` and `KV_REST_API_TOKEN` also work |
| `ERCV_ACCEPTING` | no | `0` pauses registration and shows the Arabic pause message |
| `ERCV_DIAG_TOKEN` | no | Unlocks the detailed `/api/health` report through the `x-ercv-diag-token` header |
| `ERCV_STATE_KEY` | no | Key for nonces and session tokens. Falls back to `ERCV_INDEX_SALT` |
| `ERCV_INDEX_TTL` | no | Seconds the identity index stays cached (default 180) |
| `ERCV_RESIDENCE_HMAC_SECRET` | no | Enables the residence-governorate prefill |
| `ERCV_AUDIT` | no | `0` turns off the audit tab and leaves the function logs on |
| `ERCV_AUTO_APPLY` | no | `1` or `0` overrides the correction policy's `AUTO_APPLY`. Ships on: allow-listed corrections apply themselves |

Without `ERCV_INDEX_SALT` the app still runs, but the index is never written to the
shared cache and sessions stay per instance; `/api/health` reports the mode.

## API

Four endpoints, all same-origin JSON. Shapes, error messages and rate limits are in
[docs/api.md](docs/api.md). The public health check returns exactly this and nothing
else:

```json
{ "ok": true, "status": "operational", "data": "reachable" }
```

## Logging and audit

Every request writes one structured JSON line to the function logs: stage, step,
outcome, a reason code, Google's status when there is one, elapsed time, and a
12-character digest of the identity. No identity, phone, name or payload, ever.

Every `begin` and every `submit` outcome is also appended to the tab `سجل_التطبيق`
in the spreadsheet, append-only, so the people running the form can read what
happened without shell access. A refused write is `WRITE_REFUSED` with Google's
status, and it gets its own Arabic message instead of "try again". Details in
[docs/api.md](docs/api.md#reason-codes) and
[docs/architecture.md](docs/architecture.md#logging-and-audit).

## Security

No volunteer data in the repository, in logs, or in public responses. Identities are
hashed before they reach the cache, sessions carry digests, the form is rate limited
per address, and the public surface publishes no sheet identity. Details, including
the sharing posture the sheet must have, are in [docs/security.md](docs/security.md).
Report a vulnerability privately, as [SECURITY.md](SECURITY.md) describes.

## Repository layout

```
.
├── index.html            Legacy GitHub Pages copy of the Apps Script form, still served
├── vercel/               The app that runs on Vercel
│   ├── api/              bootstrap, begin, submit, health
│   ├── lib/              validation core, sheet store, cache, tokens, config
│   ├── assets/           Self-hosted Amiri Arabic fonts
│   ├── scripts/          Local dev server
│   └── test/             node:test suite against a mocked Sheets API
├── docs/                 Architecture, deployment, API, security
└── .github/              CI workflow, issue and PR templates
```

`index.html` at the root is the old GitHub Pages page and is left working on purpose.
The Vercel app lives entirely in `vercel/`.

## Tests

```bash
cd vercel && npm test
```

Covers the full flow against a mocked Sheets API, the identity and duplicate paths,
the cache never receiving a raw identity, tampered nonces and session tokens, the
public surface of every endpoint, and the page itself.

## License

MIT, see [LICENSE](LICENSE).
