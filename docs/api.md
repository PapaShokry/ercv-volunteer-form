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
  "reviewTab": "..."
}
```

With `ERCV_DIAG_TOKEN` unset there is no authenticated path at all.

## Rate limits

| Limit | Window | Key |
| --- | --- | --- |
| 60 `begin` calls | 1 minute | HMAC of the client address |
| 30 `submit` calls | 1 minute | HMAC of the client address |
| 20 attempts per nonce | 30 minutes | SHA-256 of the nonce |
| 5 attempts per nonce | 30 minutes | Only when `ERCV_STATE_KEY` and `ERCV_INDEX_SALT` are both unset |

Limits are refusals, not bans: the message asks the volunteer to wait a minute and try
again. The hidden honeypot field refuses automated submissions.
