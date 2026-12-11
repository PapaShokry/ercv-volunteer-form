# Deployment

The app deploys from `main` to Vercel. This is the setup from nothing, plus the
day-to-day operations: pausing the form, checking it, rolling back.

## 1. Google Cloud: a service account

1. Create a project in Google Cloud, enable the **Google Sheets API**.
2. Create a service account and a JSON key for it. Keep the key out of the
   repository, out of chat, and out of any screenshot.
3. Share the spreadsheet with the service-account address as **Editor**. This named
   grant is what the app uses; link sharing is not required and should stay off.
4. Note the spreadsheet id from its URL.

The app needs edit access because it writes the attendance cell and appends review
rows. It does not need Drive access.

## 2. Vercel: the project

1. Import `PapaShokry/ercv-volunteer-form` into Vercel.
2. Set **Root Directory** to `vercel`. Framework preset: none. Node 22.
3. Production branch: `main`. Every push to `main` then deploys.
4. Add the environment variables below for Production, Preview and Development.
   Mark them as secrets in the Vercel UI; the repository never holds their values.

| Variable | Required | Value |
| --- | --- | --- |
| `ERCV_SOURCE_ID` | yes | The spreadsheet id |
| `GOOGLE_SERVICE_ACCOUNT_JSON` | yes | The service-account key, raw JSON or base64 |
| `ERCV_INDEX_SALT` | yes | A long random string, for example from `openssl rand -hex 32` |
| `UPSTASH_REDIS_REST_URL` | no | From the Upstash integration |
| `UPSTASH_REDIS_REST_TOKEN` | no | From the Upstash integration |
| `ERCV_ACCEPTING` | no | `0` pauses registration |
| `ERCV_DIAG_TOKEN` | no | Unlocks detailed health diagnostics |
| `ERCV_STATE_KEY` | no | Defaults to `ERCV_INDEX_SALT` |
| `ERCV_INDEX_TTL` | no | Default 180 seconds |
| `ERCV_RESIDENCE_HMAC_SECRET` | no | Enables the residence prefill |
| `ERCV_AUDIT` | no | `0` turns off the audit tab, logs stay on |
| `ERCV_AUTO_APPLY` | no | `1` or `0` overrides `CORRECTION.AUTO_APPLY` for the deployment. Left unset, the config value wins, and it ships `true`: allow-listed corrections apply themselves |

Environment changes only take effect on a new deployment: redeploy after editing them.

## 3. Verify

```bash
curl -s https://<your-deployment>/api/health
# {"ok":true,"status":"operational","data":"reachable"}
```

`data: reachable` means the function authenticated with the service account, read the
spreadsheet metadata and found the review queue tab with its expected headers. If it
says `unreachable`, the detailed reason is in the function logs.

With `ERCV_DIAG_TOKEN` set, the full report is available to a caller that sends the
token, and it is also logged on every request:

```bash
curl -s -H "x-ercv-diag-token: $ERCV_DIAG_TOKEN" https://<your-deployment>/api/health
```

The report names which caching and session modes are active. `identityHashing: off`
means `ERCV_INDEX_SALT` is missing; `sessions: per-instance-memory` means
`ERCV_STATE_KEY` and `ERCV_INDEX_SALT` are both missing, and sessions will fail at
random across instances.

## 4. Pause registration

Set `ERCV_ACCEPTING=0` and redeploy. The form shows the Arabic pause message, and
`begin` and `submit` refuse new requests. A submission that was already accepted is
still replayable by its request id, so a retry during the pause returns the original
receipt instead of failing.

## 5. Rollback

Vercel keeps every deployment: promote the previous one from the project's Deployments
tab. Rolling back the code does not roll back the sheet, and the sheet is the source
of truth, so a rollback is safe for data.

## 6. Logs and the audit tab

Function logs carry one JSON line per request: stage, step, outcome, reason code,
Google's status, elapsed time and an identity digest. They never carry identity
numbers, phone numbers or payloads. When debugging a failed request, read the response
message the volunteer saw, then the log line, in that order.

The app also appends to a tab named `سجل_التطبيق`, creating it with its header row on
first use. That is the trail to read for "what has been happening": timestamp, request
id, action, outcome, reason code, Google's status, identity digest, detail. If the
append fails, the request still completes and the failure is logged, so the tab can
never take the form down. Do not protect that tab in a way that excludes the service
account.

With `ERCV_DIAG_TOKEN` set, `GET /api/health` with the `x-ercv-diag-token` header
returns `auditTail` (the last ten entries) and `recentFailures` (the last ten that did
not end well), which is usually faster than reading the logs.

## Troubleshooting

| Symptom | Likely cause |
| --- | --- |
| Health says `unreachable`, logs say `setup_required` | `ERCV_SOURCE_ID` or `GOOGLE_SERVICE_ACCOUNT_JSON` is missing on this deployment |
| Health says `unreachable`, logs say `credentials_rejected` | The key is wrong, revoked, or the Sheets API is not enabled |
| Health says `unreachable`, logs say `review_tab_missing` | The review queue tab was renamed, or the sheet is not shared with the service account |
| Health says `unreachable`, logs say `review_headers_changed` | The review queue header row no longer matches the expected 30 columns |
| The form says the service is unavailable | Same causes as above, seen from `bootstrap` |
| Volunteers see "session expired" at random | `ERCV_INDEX_SALT` or `ERCV_STATE_KEY` is not set, so tokens cannot be verified across instances |
| A volunteer's known record is not found | The identity index is up to three minutes old; `submit` always re-reads live, so a second attempt succeeds |
