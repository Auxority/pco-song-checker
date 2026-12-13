# Contributing

Thanks for helping out! This extension checks songs in Planning Center Services against De Fontein's song rules. The rules themselves are in [REQUIREMENTS.md](REQUIREMENTS.md).

## Build it

You need Node.js 26. Then:

```sh
npm ci
npm run build
```

This puts the extension in `dist/chrome` and `dist/firefox`. The Firefox build is exactly the add-on on addons.mozilla.org.

## Try it in your browser

- **Chrome:** open `chrome://extensions`, turn on Developer mode, click "Load unpacked" and pick `dist/chrome`.
- **Firefox:** open `about:debugging`, go to "This Firefox", click "Load Temporary Add-on" and pick `dist/firefox/manifest.json`.

After a new build, click the reload button on the extension and refresh the PCS tab. You can sign in to Planning Center as usual: your own build has the same extension ID as the store version.

## Before you open a pull request

```sh
npm run format
npm run lint
npm run typecheck
npm test
```

CI runs the same checks. `npm run lint -- --fix` fixes most lint errors for you.

A few things to keep in mind:

- Every rule lives in `src/rules/` and has a test. That folder doesn't use browser APIs, so the rules can run outside the extension too.
- All text the user sees goes in `_locales/en/messages.json`.
- Try your change in both Firefox and Chrome.
