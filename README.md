<img src="icons/icon.svg" width="96" height="96" alt="">

# PCO Song Checker

A Chrome and Firefox extension that checks songs in Planning Center Services against De Fontein's song rules. See [REQUIREMENTS.md](REQUIREMENTS.md) for the rules.

Works with Planning Center. Not made or endorsed by Planning Center.

## Build

You need Node.js 26 and npm.

```sh
npm ci
npm run build
```

The extension is now in `dist/chrome` and `dist/firefox`. The Firefox build in `dist/firefox` is the add-on as uploaded to addons.mozilla.org.

To run the checks and tests: `npm run format:check`, `npm run lint`, `npm run typecheck` and `npm test`. `npm run format` formats the code with Prettier; `npm run lint -- --fix` fixes what Oxlint can.

## Release

Set the version in `package.json`, merge, and push a tag like `v0.5.0`. CI then makes a GitHub release with the zips. After someone approves the `stores` environment, CI sends the zips to the Chrome Web Store and addons.mozilla.org for review.

The `stores` environment needs:

- `CWS_SERVICE_ACCOUNT_KEY` (secret): the JSON key of a Google Cloud service account. The project has the Chrome Web Store API turned on, and the account's email is added under Account in the Chrome Web Store dashboard.
- `CWS_PUBLISHER_ID` (variable): the publisher ID from the Chrome Web Store dashboard.
- `AMO_JWT_ISSUER` and `AMO_JWT_SECRET` (secrets): an API key from https://addons.mozilla.org/developers/addon/api/key/.

If CI cannot publish after a settings change in the Chrome Web Store dashboard, publish that version once by hand.
