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
| `lib/log.js` | Structured JSON log lines and the shared reason codes |
| `lib/audit.js` | Append-only audit tab, with graceful degradation |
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

## Logging and audit

Two layers, because they answer different questions.

**Function logs** answer "what happened to this request". Every request on
`bootstrap`, `begin`, `submit` and `health` writes one JSON line to stdout, which is
what Vercel keeps:

```json
{"ts":"2026-12-10T11:13:22.676Z","app":"ercv","stage":"submit","req":"2222...","step":"review_append",
 "outcome":"pending","reason":"OK","gstatus":"","ms":412,"ref":"c0d18692c2f1","detail":"receipt=ERCV-..."}
```

| Field | Meaning |
| --- | --- |
| `stage` | `bootstrap`, `begin`, `submit`, `health` or `audit` |
| `req` | The client's request id for `submit`, so it matches the review row; a per-request id otherwise |
| `step` | The last step reached: `rate_limit`, `nonce`, `identity`, `match`, `session`, `payload`, `attendance_write`, `review_append`, `readiness`, `idempotency`, `config` |
| `outcome` | `ok`, `new`, `matched`, `pending`, `recorded`, `replay`, `refused`, `failed`, `paused` |
| `reason` | A reason code from the shared list in [api.md](api.md#reason-codes) |
| `gstatus` | Google's HTTP status when the failure came from Google |
| `gmsg` | Google's own message, on failures only |
| `ms` | Elapsed milliseconds for the request |
| `ref` | A 12-character keyed digest of the identity, never the identity |
| `detail` | A short non-identifying note: a receipt, a row reference, the failing step |

The rule is absolute: no national ID, no phone number, no name, no payload, ever. The
identity appears only as `ref`, which is an HMAC keyed with `ERCV_INDEX_SALT`.

**The audit tab** answers "what has this deployment been doing". Every `begin` and
every `submit` outcome is appended to `سجل_التطبيق` with the timestamp, the request
id, the action, the outcome, the reason code, Google's status, the identity digest and
a short detail. Columns and values are in [api.md](api.md#audit-trail).

It is append-only and best effort. If the tab cannot be created or the append fails,
the request still completes and the failure is logged with `stage: "audit"`. The tab
is created on first use with its header row, and it must not be inside a protected
range that excludes the service account.

`ERCV_AUDIT=0` turns the audit tab off and leaves the function logs on.

## Correction policy

A submission that changes nothing is recorded as attendance. A real edit applies
itself, and the owner sees it: the changed cells are coloured and each carries a cell
note with the previous value and the timestamp. Only fields that need a supervisor
reach the review queue.

The rule is one allow-list in `lib/ercv-config.json`, evaluated in one place
(`api/submit.js` -> `core._correctionDiff_` -> `core._correctionDecision_`):

| Key | Meaning |
| --- | --- |
| `AUTO_APPLY` | `true`. `ERCV_AUTO_APPLY=0` turns the policy off for a deployment without a code change |
| `FIELDS` | Fields a correction may write by itself: `fullName`, `hasMembership`, `membershipNumber`, `issuingCenter`, `currentGovernorate` |
| `REVIEW_FIELDS` | Fields that always go to the queue: `contactPhone`, `whatsapp`, `specialty`, `residenceGovernorate` |

The national ID, the passport number and the identity details are not in either list
because they never reach this point: a change to them is refused earlier by the sealed
session check. A field on neither list blocks the correction, so a field added later
fails closed instead of auto-applying by accident.

The decision, in order:

1. Nothing changed and nothing unverified: record the day. No review row, no
   supervisor step, whether the policy is on or off.
2. A changed field on the review list, on no list, or a field that could not be
   compared: queue it, and say which field in the audit row.
3. Otherwise: apply it.

What an auto-applied correction writes, mirroring `_ERCV_AT_applyCorrection_`:

- only the columns the diff names, as text, and only when the cell holds no formula
  (a formula sends the correction to the queue instead);
- the attendance cell for the submitted day, exactly as plain attendance does;
- nothing at all when the submitted profile already equals the stored one.

Every write is read back and verified before success is reported. A conflict (a
formula cell, an attendance cell already holding another value, an ambiguous match)
falls back to the review queue rather than failing the request, because a supervisor
can settle it and the volunteer cannot.

### Seeing an automatic edit in the sheet

Each changed cell gets `backgroundColor` `#FFF2CC` (light yellow 3) and a cell note:

```
قيمة سابقة: <the value before the edit>
2026-12-11 22:05 — تعديل تلقائي من المتطوع
```

The colour and the note are best effort: the values are already written and verified
when they are applied, so a formatting failure is recorded in the audit row
(`marked=false`) rather than failing the volunteer's request.

### Residence

Residence is stored in its own tab, `_ERCV_RESIDENCE_PROFILE_V1`, keyed by an HMAC of
the identity whose secret lives in the Apps Script project, so the app cannot read it
by key. It reads it the long way instead: the transfer module records the review
receipt it came from, so a `TRANSFERRED` review row gives identity -> receipt ->
residence. That map is cached under our own identity HMAC.

When a volunteer's approved residence is unknown, a correction that carries one cannot
be compared, so it goes to the queue rather than being recorded as "no change". That is
deliberate: guessing there would drop the volunteer's edit silently.

## Parity with the Apps Script app

The validation functions were extracted from the deployed `Code.gs` rather than
rewritten, so messages, payload shape and hash match byte for byte. That includes the
hash quirk: `Utilities.computeDigest` hashes US-ASCII, so Arabic characters become
`?`, and the base64url digest keeps its padding. Changing it would orphan the hashes
already stored in the review queue.

The approval module is untouched. It reads the same columns and accepts rows this app
writes.
