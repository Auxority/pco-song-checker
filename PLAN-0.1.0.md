# 0.1.0 build plan

0.1.0 is the read-only panel from [REQUIREMENTS.md](REQUIREMENTS.md), in Chrome and Firefox. Inline highlights come in 0.2.0 and fix buttons in 0.3.0. Rules marked *(fix)* show up as findings for now.

## Tooling

- TypeScript, bundled by esbuild from a short `build.mjs`. No Vite, no webpack.
- One build per browser: `dist/chrome` and `dist/firefox`, each with its own manifest from `manifests/`.
- No polyfill. In MV3 both `chrome.*` (Chrome) and `browser.*` (Firefox) return promises, so `globalThis.browser ?? chrome` is enough.
- Tests run with `node --test` (Node runs `.ts` files directly). `tsc --noEmit` only checks types.
- Release: a zip of each `dist` folder, plus `git archive` as the source zip that Firefox review asks for.
- Dev dependencies: `esbuild`, `typescript`, `@types/chrome`. Nothing at runtime.

## Layout

```
src/rules/       song, arrangement, sequence and lyrics rules: song data in, findings out (no browser APIs)
src/pco.ts       loads one song with its arrangements, keys, tags and attachments
src/background.ts  sign-in and API calls
src/content.ts   finds the song on the page, asks the background for data, runs the rules, shows the panel
_locales/en/messages.json
```

## Sign-in

- A Public OAuth app at Planning Center, with PKCE (S256) and scope `services`. [PCO requires PKCE for public apps.](https://developer.planning.center/docs/#/overview/authentication)
- `identity.launchWebAuthFlow` with `identity.getRedirectURL()`. The Chrome and the Firefox redirect URL both go on the OAuth app, so each browser needs a fixed extension ID (`key` in the Chrome manifest, `browser_specific_settings.gecko.id` in Firefox).
- Tokens are kept in `storage.local`. An access token lasts 2 hours, and a refresh token works for up to 90 days.
- The background calls `api.planningcenteronline.com` with a host permission, so CORS is no problem.

## Panel

- Shown on the song page and the arrangement page.
- Lists every rule as passed, warning or error, grouped like REQUIREMENTS.md, with one plain sentence per finding. It also has the SongSelect link and the Opwekking reminder.
- Plain DOM and one CSS file inside a shadow root, so PCS styles don't leak in. No UI framework.
- A "Check again" button, since the data changes while someone edits the song.

## Steps, one PR each

1. Scaffold: build, both manifests, an empty panel that loads in Chrome and Firefox.
2. Rules with tests. Fixtures come from one or two songs you pick.
3. Sign-in and the API client.
4. Panel connected to the rules.
5. Try it on real songs in both browsers, then tag `v0.1.0` and attach the zips.

## Done when

- After signing in, the panel shows on song and arrangement pages in Chrome and Firefox.
- Every rule in REQUIREMENTS.md shows in the panel.
- `npm test` passes.

## To check while building

- Whether refreshing a token works with only the `client_id` (no secret) for a public app.
- Whether PCS swaps pages without a full reload. If it does, the content script has to watch for URL changes.
- How many API calls one song takes against the [rate limit](https://developer.planning.center/docs/#/overview/rate-limiting), and where `include` can cut them.

## Open questions

- Only organisation administrators can create OAuth apps. Who creates it, and in which organisation: De Fontein's or a separate free one?
- Settings: is a fixed set of defaults in code enough for 0.1.0, with the options page coming later?
