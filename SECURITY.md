# Security policy

This repository handles volunteer registration data, so please treat anything that
touches identity numbers, phone numbers or the spreadsheet's access settings as
sensitive.

## Reporting a vulnerability

Report it privately to the repository owner, for example through GitHub's
**Security** tab, **Report a vulnerability**. Please do not open a public issue for a
suspected vulnerability.

In your report, include what you did, what you expected and what happened. Do not
include a real national ID number, a real phone number, a screenshot of volunteer
data, or any key or token. If you need to show a value, use a made-up one.

## What is in scope

- The public endpoints: `bootstrap`, `begin`, `submit`, `health`
- Anything that exposes volunteer data, the spreadsheet's identity, or a credential
- Access control on the spreadsheet that the app relies on
- Rate limits, the honeypot and the session and nonce tokens

## What is out of scope

- The Apps Script approval module, which lives outside this repository
- Denial of service through raw traffic volume
- Reports that require a compromised device, a compromised Google account or an
  already-leaked key

## How the app is built to answer this

[docs/security.md](docs/security.md) describes the design: identities are hashed
before they reach a cache, sessions carry digests instead of fields, the public
surface publishes no sheet identity, and credentials live only in the deployment's
environment.
