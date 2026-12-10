# Security

Volunteer records contain national identity numbers and phone numbers. The app is
built so that those values exist in exactly two places: the browser of the person
typing them, and the spreadsheet. Everything in between carries digests, tokens or
nothing at all.

## What lives where

| Place | What it holds |
| --- | --- |
| Repository | Code and configuration only. No ids, no keys, no tokens, no environment values |
| Vercel environment | `ERCV_SOURCE_ID`, `GOOGLE_SERVICE_ACCOUNT_JSON`, `ERCV_INDEX_SALT`, optional cache and diagnostic values |
| Function memory | The current request. Tokens are sealed, not stored |
| Redis | HMAC of an identity, digests of client addresses, header rows, sheet metadata. Never a raw identity, name or phone |
| Spreadsheet | The records themselves, under the organisation's own access control |
| Logs | One JSON line per request: stage, step, outcome, reason code, Google's status, elapsed time, a 12-character identity digest. No identities, phones, names or payloads |
| Audit tab | The same fields, appended to `سجل_التطبيق` in the spreadsheet: append-only, no volunteer data beyond an identity digest |

## Identities never become cache keys

Every cache key derived from an identity is an HMAC-SHA256 with `ERCV_INDEX_SALT` as
the key. The index maps those digests to row numbers, so a dump of the cache shows no
volunteer's document number. Rate limits key on an HMAC of the client address for the
same reason.

With no salt configured the app still runs, but it refuses to write the index to the
shared cache and keeps sessions per instance. `/api/health` reports which mode is
active so this cannot be missed in production.

## Sessions carry digests, not identities

The session token is the state: AES-256-GCM sealed, `s1.<iv|tag|ciphertext>`, with a
30-minute expiry and an authenticated tag, so a tampered token is refused rather than
read. Inside it are digests of the identity fields and the confirmed identity details,
never the fields. `submit` compares a freshly computed digest with the sealed one, so a
session cannot be repointed at a different identity.

The nonce is signed rather than stored, and its age is checked, so an old nonce cannot
be replayed.

## The public surface

Anybody with the link can call these endpoints, so they are written on the assumption
that an attacker is reading:

- `/api/health` publishes whether the app is up and whether it can reach its data.
  Nothing else. No spreadsheet id, title or tab names, because the id is also the URL
  of the sheet: publishing it would be publishing an access link.
- Error responses carry a fixed Arabic message chosen by the handler. Upstream error
  text, stack traces and configuration details never reach a caller; the reason code
  goes to the logs.
- `bootstrap` returns the field lists the form displays, and nothing about the
  spreadsheet.
- `begin` returns only the matched volunteer's own profile, and only to a caller that
  already supplied that volunteer's identity number. It excludes row numbers,
  attendance history and any snapshot of other records.
- Detailed health diagnostics require `x-ercv-diag-token` matching `ERCV_DIAG_TOKEN`.
  Without that variable there is no authenticated path at all.

`test/public-surface.test.js` enforces this: it makes every outbound Google call fail
with a response that carries the id and upstream text, then asserts that none of it
appears in the health, bootstrap, begin or submit bodies.

## Abuse resistance

- Per-address rate limits on `begin` and `submit`, keyed by an HMAC of the address.
- A per-nonce attempt cap, so one page load cannot be used for repeated probing.
- A hidden honeypot field, refused when filled. It is clipped in place rather than
  pushed off screen, because a negative offset in an RTL document widens the page and
  breaks the layout on phones.
- `submit` re-reads the record live and refuses if it changed, so a stale session
  cannot overwrite a supervisor's edit.
- Idempotency by request id: a repeat returns the original receipt, and the same id
  with different data is refused.

## Secrets

- Never in the repository, never in a commit, never in a chat message, never in a
  screenshot. `.gitignore` blocks `.env` and `.env.*` in both the root and `vercel/`.
- The service-account key is stored only as a Vercel environment variable. It needs
  edit access to one spreadsheet and nothing else: no Drive scope, no other project.
- Rotate any credential that has been sent through a chat channel, a screenshot or an
  email, even if nothing suggests it was used. Rotating a service-account key means:
  create a new key, update the Vercel variable, redeploy, confirm
  `/api/health` says `reachable`, then delete the old key in Google Cloud.
- Environment changes take effect on the next deployment. Redeploy after rotating.
- `ERCV_DIAG_TOKEN` is optional. If it is set, treat it as a secret: it unlocks the
  detailed health report.

## Spreadsheet sharing

Required posture:

- The spreadsheet is shared with the service-account address as **Editor**, and with
  the people who actually need it.
- Link sharing is **off**. With link sharing on, anyone holding the URL has the access
  the link grants, and the id is no longer a secret, it is a key. That is why the id
  is kept out of the code and out of every public response.
- No `anyone with the link` grants, in any role, at any level.

Review the sharing settings whenever access changes hands, and check that the
service-account grant exists before turning any link access off, so the app does not
lose its own access.

## What this app does not do

- It does not verify a national ID against the civil registry. The identity details
  are a structural reading of the number, shown to the volunteer to confirm.
- It does not decide approvals. A supervisor decides in the sheet, and the existing
  Apps Script approval module applies the decision.
- It does not store anything about a volunteer beyond what the form and the sheet
  already contain.

## Reporting a problem

If you find a vulnerability, contact the repository owner privately rather than
opening a public issue, and do not include volunteer data in the report.
