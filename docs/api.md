# API

Four JSON endpoints, same origin as the form. All responses are `no-store`. Errors
come back as HTTP 200 with `ok: false` and a fixed Arabic message, because the form
shows the message rather than an HTTP error; only a wrong method returns a 4xx.

Nothing here reveals the spreadsheet's identity. Request and response bodies carry
form values and tokens only.

## POST /api/bootstrap

Also answers `GET`. Returns the field lists, the attendance window for the current
month, and a signed nonce that `begin` requires.

```json
{
  "ok": true,
  "title": "تسجيل المشاركة التطوعية والحضور",
  "version": "2026.12",
  "today": "2026-12-10",
  "minDate": "2026-12-01",
  "maxDate": "2026-12-10",
  "specialties": ["..."],
  "governorates": ["..."],
  "missions": ["..."],
  "nationalities": ["..."],
  "idGovernorates": { "01": "القاهرة" },
  "nonce": "v1.<issued-at>.<random>.<hmac>",
  "logoUrl": "",
  "notice": "..."
}
```

When registration is paused: `{ "ok": true, "paused": true, "title": "...", "message": "..." }`.
When the sheet cannot be read: `{ "ok": false, "message": "النموذج غير متاح مؤقتًا. تواصل مع المشرف." }`,
with `setup: true` added when the cause is missing configuration rather than a
transient failure.

The nonce is self-verifying: an HMAC over its own body plus its issue time. Nothing is
stored server side. Valid for two hours.

## POST /api/begin

Validates the identity, derives the details the volunteer confirms, and looks for
existing records.

```json
{
  "nonce": "v1...",
  "identityType": "NATIONAL_ID",
  "identityNumber": "<national id or passport>",
  "nationality": "مصري",
  "visaValid": "NA",
  "identityDetailsVersion": 1,
  "birthDate": "2000-01-01",
  "sex": "MALE",
  "birthGovernorate": "القاهرة"
}
```

`visaValid` is `NA` for an Egyptian national ID and `YES` or `NO` for a passport.
`honeypot` is accepted and must stay empty.

```json
{
  "ok": true,
  "sessionToken": "s1.<iv|tag|ciphertext>",
  "existing": true,
  "profile": {
    "specialty": "...",
    "fullName": "...",
    "contactPhone": "+201000000000",
    "hasMembership": true,
    "membershipNumber": "...",
    "issuingCenter": "...",
    "currentGovernorate": "...",
    "residenceGovernorate": "...",
    "whatsapp": "+201000000000"
  },
  "identityDetails": { "birthDate": "2000-01-01", "sex": "MALE", "birthGovernorate": "القاهرة" },
  "message": "تمت مطابقة البيانات لإعداد الطلب للمراجعة."
}
```

`profile` is `null` for a first-time volunteer. It deliberately excludes row numbers,
attendance days, totals and any other volunteer's data.

Refusals: `{ "ok": false, "notAccepted": true, "message": "<Arabic reason>" }`. That
covers a bad or expired nonce, a validation failure, too many attempts, and more than
one matching record (which asks the volunteer to contact a supervisor).

## POST /api/submit

```json
{
  "sessionToken": "s1...",
  "requestId": "8-4-4-4-12 lowercase hex uuid",
  "payload": {
    "date": "2026-12-10",
    "specialty": "<one of the specialties returned by bootstrap>",
    "fullName": "...",
    "identityType": "NATIONAL_ID",
    "identityNumber": "...",
    "nationality": "مصري",
    "visaValid": "NA",
    "hasMembership": false,
    "membershipNumber": "",
    "issuingCenter": "",
    "residenceGovernorate": "القاهرة",
    "currentGovernorate": "القاهرة",
    "missionName": "...",
    "whatsapp": "+201000000000",
    "whatsappConfirm": "+201000000000",
    "requestCorrection": false,
    "notes": "",
    "identityDetailsVersion": 1,
    "birthDate": "2000-01-01",
    "sex": "MALE",
    "birthGovernorate": "القاهرة"
  }
}
```

Three successful outcomes:

| Outcome | Body |
| --- | --- |
| Attendance written on an existing row | `{ "ok": true, "status": "recorded", "existing": true, "sheet": "...", "row": 42, "attendance": "2026-12-10", "message": "..." }` |
| Queued for review | `{ "ok": true, "receipt": "ERCV-XXXXXXXXXXXXXXXX", "status": "pending", "message": "..." }` |
| Replay of an accepted request | the original receipt, `status: "pending"`, with the "already received" message |

A correction that changes nothing, or only touches allow-listed fields, comes back in
the `recorded` shape: the attendance day is written and nothing is queued. A correction
that changes a phone, a residence the app cannot compare, or anything else that needs a
supervisor still queues. See [the correction policy](architecture.md#correction-policy).

The receipt is the volunteer's reference number and appears in the review queue.
A replay is matched on `requestId` plus the payload hash: the same id with different
data is refused and nothing is overwritten.

Failures: `{ "ok": false, "notAccepted": true, "message": "..." }` when the input is
the problem, including a changed identity, a changed record, an expired session, or a
date outside the window; `{ "ok": false, "message": "..." }` for a retryable failure
or a server that is not configured.

## GET /api/health

Public, and deliberately small.

```json
{ "ok": true, "status": "operational", "data": "reachable" }
```

| Status | Body |
| --- | --- |
| 200 | `{ "ok": true, "status": "operational", "data": "reachable" }` |
| 503 | `{ "ok": false, "status": "degraded", "data": "unreachable" }` |

No spreadsheet id, title, tab names, error strings or upstream messages, on any path.
The same detail goes to the function logs, and to a caller that sends the
`x-ercv-diag-token` header matching `ERCV_DIAG_TOKEN`:

```json
{
  "ok": true, "status": "operational", "data": "reachable",
  "app": "ercv-volunteer-form",
  "accepting": true,
  "googleCredentials": true,
  "redis": "upstash",
  "identityHashing": "hmac-sha256",
  "indexCache": "shared-redis",
  "sessions": "sealed-token",
  "requestState": "stateless",
  "sourceConfigured": true,
  "sheetTitle": "...",
  "tabs": ["..."],
  "reviewTab": "...",
  "auditTab": "سجل_التطبيق",
  "auditTail": [
    { "at": "...", "req": "...", "action": "review_append", "outcome": "pending", "reason": "OK", "status": "", "ref": "9f2c...", "detail": "receipt=ERCV-..." }
  ],
  "recentFailures": [
    { "at": "...", "req": "...", "action": "error", "outcome": "refused", "reason": "WRITE_REFUSED", "status": "400", "ref": "9f2c...", "detail": "review_append: You are trying to edit a protected cell or object." }
  ]
}
```

`auditTail` is the last ten audit entries and `recentFailures` the last ten that did
not end well, so an operator can see what happened without shell access.

With `ERCV_DIAG_TOKEN` unset there is no authenticated path at all.

## Reason codes

Every refusal, failure and success carries one of these. It is the same value in
the function log, in the audit tab and in the diagnostics endpoint, so a report of
"it said try again" can be traced to a cause.

| Code | Meaning | What the volunteer sees |
| --- | --- | --- |
| `OK` | Success | The receipt, or the recorded confirmation |
| `INPUT_INVALID` | A validation rule refused the input | The specific Arabic validation message |
| `RATE_LIMITED` | Too many attempts from one address or one nonce | Wait a minute and retry |
| `SESSION_EXPIRED` | The nonce or the session token expired or was tampered with | Reload the form |
| `MULTIPLE_MATCHES` | More than one record matches the identity | Contact a supervisor |
| `RECORD_CHANGED` | The stored record or the confirmed identity details changed between stages | Redo the identity stage |
| `REQUEST_CONFLICT` | This request id was already used with different data | Nothing was overwritten |
| `REPLAY` | A repeat of an already accepted request | The original receipt |
| `WRITE_REFUSED` | Google refused the write: a protected range, or no edit permission | The request was not saved, contact a supervisor about file permissions |
| `WRITE_UNVERIFIED` | The write went through but the read-back did not confirm it | Retry with the same request |
| `CONFLICT` | The attendance cell already holds a different value | A supervisor decides |
| `SHEET_NOT_READY` | A required tab or header row is missing or renamed | The service is unavailable |
| `SETUP_REQUIRED` | Configuration is missing on the deployment | The service is unavailable |
| `UPSTREAM_BUSY` | Google rate-limited or was unavailable | Retry |
| `UPSTREAM_ERROR` | Any other Google API failure | Retry, and if it repeats, a supervisor checks the logs |
| `AUTO_APPLY_BLOCKED` | A correction changed a field that needs a supervisor (a phone, residence, the specialty), or one the app could not compare, so it was queued | The pending message |
| `INTERNAL` | Anything unclassified | Retry |

`WRITE_REFUSED` is the one that matters most: retrying cannot fix it, so the form
does not ask the volunteer to retry. It names the supervisor and says nothing was
saved.

## Audit trail

Every `begin` and every `submit` outcome is appended to the tab `سجل_التطبيق` in the
spreadsheet. The app creates the tab with its header row the first time it needs it.
Rows are only ever appended, never rewritten.

| Column | Content |
| --- | --- |
| A | Timestamp, ISO 8601 UTC |
| B | requestId, the same id as the review row's idempotency column, or a per-request id for `begin` |
| C | Action: `begin`, `submit`, `attendance_write`, `review_append`, `correction`, `error` |
| D | Outcome: `new`, `matched`, `pending`, `recorded`, `auto_applied`, `replay`, `refused`, `failed` |
| E | Reason code from the table above |
| F | Google's HTTP status, when the failure came from Google |
| G | A keyed digest of the identity, 12 hex characters. Never the identity |
| H | A short non-identifying detail: a receipt, a row reference, the failing step and Google's message, or for an auto-applied correction the changed field names with a short digest of each before and after value. `marked=false` means the values were written but the colour and note could not be applied |

The audit append is best effort: if the tab cannot be created or the append fails,
the request still completes and the failure is logged with `stage: "audit"`. An audit
trail that can take the form down is worse than no audit trail.

## Rate limits

| Limit | Window | Key |
| --- | --- | --- |
| 60 `begin` calls | 1 minute | HMAC of the client address |
| 30 `submit` calls | 1 minute | HMAC of the client address |
| 20 attempts per nonce | 30 minutes | SHA-256 of the nonce |
| 5 attempts per nonce | 30 minutes | Only when `ERCV_STATE_KEY` and `ERCV_INDEX_SALT` are both unset |

Limits are refusals, not bans: the message asks the volunteer to wait a minute and try
again. The hidden honeypot field refuses automated submissions.
