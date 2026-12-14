# Apps Script side

Files for the Apps Script project that owns the sheet, kept here so they can be handed
over as links.

| File | What it is |
| --- | --- |
| `ERCV_AutoTransfer.append.gs` | Append-only patch for `ERCV_AutoTransfer.gs`: a one-off backlog run, a five-minute sweep that picks up approved-but-pending rows, and the trigger installer for it. Adds four functions and changes nothing that exists. |
| `../legacy/apps-script-form/Code.gs` | The original `Code.gs`, untouched. |
| `../legacy/apps-script-form/Code.with-redirect.gs` | The same file with only `doGet` replaced, so the public link opens the Vercel app. |

## Why the sweep exists

The transfer module drains at most five rows per approval event, and it only enqueues on
that event. So a block approval transfers five and leaves the rest approved but pending,
and nothing picks them up again. The sweep closes that hole: every five minutes it looks
for rows that are approved and still pending, and pushes them through the module's own
transfer path.
