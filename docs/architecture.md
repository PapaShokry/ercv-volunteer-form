# Architecture

The form is a static page and four serverless functions. All the state that matters
lives in the Google Sheet; everything else is either a signed token or a cache.

```mermaid
flowchart TB
  subgraph browser [Browser]
    P[index.html<br/>4 stages, RTL]
  end
  subgraph vercel [Vercel, Node 22]
    BO[api/bootstrap]
    BE[api/begin]
    SU[api/submit]
    HE[api/health]
    CO[lib/ercv-core.js<br/>validation]
    ST[lib/store.js<br/>sheet + cache]
    SH[lib/sheets.js<br/>Sheets v4 REST]
    SS[lib/state.js<br/>nonce + session tokens]
  end
  subgraph google [Google]
    RD[(Redis<br/>optional)]
    GS[(Spreadsheet)]
    AP[Apps Script<br/>approval module]
  end
  P --> BO --> CO
  P --> BE --> CO
  P --> SU --> CO
  CO --> ST
  ST <--> RD
  ST --> SH --> GS
  BO --> SS
  BE --> SS
  SU --> SS
  GS --> AP --> GS
```

## Request flow

1. **bootstrap** returns the field lists, the attendance window for the current month
   and a signed nonce. Nothing is stored server side.
2. **begin** validates the identity, derives the details a volunteer confirms (birth
   date, sex, birth governorate), looks the identity up in the index, and returns a
   sealed session token plus, for a known volunteer, their stored profile.
3. **submit** re-validates everything from scratch, re-reads the identity live,
   verifies that the identity fields and the confirmed details are the same ones the
   session was issued for, then either writes one attendance cell or appends a
   `PENDING` review row. The request id makes retries safe.
4. A supervisor decides on the review row in the sheet. The pre-existing Apps Script
   approval module transfers the row into the specialty tab and writes the day. This
   repository does not touch that path.

## Modules

| File | Responsibility |
| --- | --- |
| `api/bootstrap.js` | Config payload, nonce, pause switch |
| `api/begin.js` | Identity validation, match lookup, session issue |
| `api/submit.js` | Idempotency, live re-read, attendance write or review append |
| `api/health.js` | Public up/reachability status; authenticated diagnostics |
| `lib/ercv-core.js` | The Apps Script validation functions, extracted verbatim: identity, phone, date, payload shape, payload hash, summaries |
| `lib/store.js` | Index build, match lookup, review append, direct attendance, residence prefill |
| `lib/sheets.js` | JWT access token, `getMeta`, `getValues`, `batchGet`, `append`, `update`, retry on 401/429/5xx |
| `lib/redis.js` | Upstash REST cache with a per-instance memory fallback |
| `lib/secrets.js` | HMAC identity keys, digests, IP keys, session store selection |
| `lib/state.js` | Signed nonces, AES-256-GCM session tokens |
| `lib/ercv-config.json` | Field lists, headers, messages, timezone. No ids, no secrets |

## Data in the sheet

- **Specialty tabs**: one row per volunteer. Columns A to H are the profile (serial,
  name, identity, contact phone, membership number, issuing centre, governorate,
  WhatsApp), then 31 day columns, then the total.
- **Review queue tab**: 30 columns per request. Receipt, timestamp, status, supervisor
  decision and note, then the attendance date and every field the volunteer sent, a
  readable summary of the matched records, a JSON snapshot of them, the request id
  (column X, the idempotency key), the payload hash (column Y), the raw payload
  (column Z), the existing-record flag, the WhatsApp confirmation and the match count.
- **Residence prefill tab**: identity HMAC to governorate, used only when
  `ERCV_RESIDENCE_HMAC_SECRET` is set.

## Caching

| Key | TTL | Invalidated by |
| --- | --- | --- |
| Identity index (identity HMAC to row numbers, per tab) | 180 s | Every write |
| Sheet metadata and header rows | 15 min | TTL only |
| Nonce attempt counters | 30 min | TTL only |
| Session state, when `ERCV_STATE_KEY` is absent | 30 min | TTL only |

The index is built with a single `batchGet` over the identity column of every
specialty tab. That call takes its ranges as repeated query parameters: posting a JSON
body to `values:batchGet` returns Google's HTML 400 page, which once broke the
duplicate check for every identity that already had a row.

Rate-limit keys and index keys are HMACs of the address and the identity. A raw
national ID never reaches Redis.

## Concurrency and retries

- `requestId` is the idempotency key. A repeat with the same payload returns the
  original receipt instead of writing a second row; the same id with a different
  payload is refused.
- `submit` reads the identity from the sheet, not from the cache, so a supervisor's
  edit between stage 1 and stage 4 is caught rather than overwritten.
- Direct attendance writes only fill an empty day cell. An existing `1` is treated as
  already recorded, and any other value is a conflict for a supervisor.
- Every write is read back before it is reported as done.

## Parity with the Apps Script app

The validation functions were extracted from the deployed `Code.gs` rather than
rewritten, so messages, payload shape and hash match byte for byte. That includes the
hash quirk: `Utilities.computeDigest` hashes US-ASCII, so Arabic characters become
`?`, and the base64url digest keeps its padding. Changing it would orphan the hashes
already stored in the review queue.

The approval module is untouched. It reads the same columns and accepts rows this app
writes.
