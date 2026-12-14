# The old form (Apps Script)

This folder holds the original static page that used to be served at the repo root,
`https://papashokry.github.io/ercv-volunteer-form/`. It is kept for two reasons: it is
the page that has been in use since November, and reverting one commit brings it back.

## Files here

| File | What it is |
| --- | --- |
| `Code.gs` | The original `Code.gs` exactly as it was given to us, untouched: the config object, the validation, the review sheet setup, the endpoints, and the original `doGet` that served `Index`. |
| `Code.with-redirect.gs` | The same file with **only** `doGet` replaced, so the public link opens the app on Vercel. Everything else is byte-identical to `Code.gs`. |
| `index.html` | The old front end, for reference. |

`Code.with-redirect.gs` is what to paste into the Apps Script editor if the project's
`Code.gs` has to be restored and the editor's version history is not available.

## What it is

- `index.html`: the Apps Script client. It calls the deployed Apps Script web app
  (`ercvBootstrap`, `ercvBegin`, `ercvSubmit`) and it is not connected to the Vercel app
  in `vercel/`. It does not share sessions, cookies or state with it.
- The Apps Script project itself is untouched and still deployed. This is only the
  static copy of its front end.

## Why it moved

The public link now redirects to the app on Vercel, which is the maintained one:

- https://ercv-volunteer-form-58xi.vercel.app/

The root `index.html` is a redirect page (meta refresh, a canonical link, and a script),
with an Arabic fallback button. It exists so the old link keeps working for anyone who
has it saved, printed, or pasted into a group.

## Reverting

To serve the old form from the root again:

    git revert <the commit that replaced the root index.html>

That restores `index.html` at the root and removes the redirect. Nothing else needs to
change: the Apps Script deployment and this copy are independent of the Vercel app.

## A note on this copy

Served as a plain static file, the page loads, but its calls go to the Apps Script web
app, which is where the form has always sent them. If you only need to look at how the
old form behaved, open it through the Apps Script deployment rather than this copy.
