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

To run the checks and tests: `npm run typecheck` and `npm test`.
