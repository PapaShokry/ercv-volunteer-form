# Apps Script side

Files for the Apps Script project that owns the sheet, kept here so they can be handed
over as links.

## The procedure for this version

1. Run `ERCV_AT_status` and read `queuedCount` and `pausedCount`.
2. Run `ERCV_AT_setup` once. It installs a one-minute trigger on
   `_ERCV_AT_retryApprovedQueue_` and removes duplicate triggers.
3. Leave it alone. The trigger drains 2 to 3 rows a minute on its own, so a backlog of
   about 30 clears in 10 to 15 minutes.
4. Run `ERCV_AT_status` again and expect `queuedCount` 0.

No code needs to be added for this. `ERCV_AT_setup` is the built-in fix.

## Files

| File | What it is |
| --- | --- |
| `ERCV_AutoTransfer.append.gs` | Superseded. An append-only patch with a one-off backlog run and a five-minute sweep. Do not install it: `ERCV_AT_setup` already installs the retry trigger, and this patch's sweep would run a second scheduler on the same queue. Kept for reference only. |
| `../legacy/apps-script-form/Code.gs` | The original `Code.gs`, untouched. |
| `../legacy/apps-script-form/Code.with-redirect.gs` | The same file with only `doGet` replaced, so the public link opens the Vercel app. |

## Why rows get stuck, for reference

The transfer module drains at most five rows per approval event and stops after 45
seconds, so a block approval moves a few rows and leaves the rest approved but pending.
The one-minute retry trigger is what clears them. A row can also fail for good:

- `PAYLOAD_HASH`: a cell was edited after submission, so the row no longer matches its
  stored hash. No retry will ever succeed; it needs a manual transfer or a new request.
- `DATE_INVALID`: the request date must fall between the first of the current month and
  today, so a request from an earlier month cannot be re-transferred.
- Three failed attempts put a row's queue item in the paused state, and nothing retries a
  paused item. Re-pasting `موافقة` into the decision cell gives it three fresh attempts,
  but only helps when the underlying cause is transient.
