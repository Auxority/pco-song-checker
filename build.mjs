import { build } from "esbuild";
import { cp, readFile, rm, writeFile } from "node:fs/promises";

const { version } = JSON.parse(await readFile("package.json", "utf8"));
const manifest = JSON.parse(await readFile("manifest.json", "utf8"));
// The Chrome Web Store's public key (not a secret) pins the extension ID everywhere, so the OAuth redirect URL never changes.
const chromePublicKey =
  "MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAqkTCby+0BJZr5i5iznMo39VUB+AdM1BntgPekq+RdTQc2/gsIBH3XmYR2uDvSmMrM6XyZYq4r5uvB7+jGQvvQZNvisz2vruEokfm+UiPT9U1ggKFmiOyRvMLAxtDwPGwn/q/hbC0S0bX86SWd15shyHy+/uAFNjMoSngvyfIpm3nBGcrRrqmS5m7Ra/7WrLjqM6Jx31jUQvMRR1Uj+L+ONYczSjKedXZl/g2NlgWY+8biTd4d+QolCt6trh5baWnotxeTM8T4TYFjLYnSZNPyc/yizbhoxpQNjsb/ROc7dJc6x96zCqvuowtuIkK9Rk0FX5S9o9paJUhjKNuakIS3QIDAQAB"; // gitleaks:allow
const perBrowser = {
  chrome: {
    background: { service_worker: "background.js" },
    key: chromePublicKey,
  },
  // Permanent once uploaded to addons.mozilla.org; Firefox's OAuth redirect URL derives from it.
  firefox: {
    background: { scripts: ["background.js"] },
    browser_specific_settings: {
      gecko: {
        id: "pco-song-checker@kerkdefontein.nl",
        data_collection_permissions: { required: ["none"] },
      },
    },
  },
};

for (const browser of ["chrome", "firefox"]) {
  const out = `dist/${browser}`;
  await rm(out, { recursive: true, force: true });
  await build({
    entryPoints: ["src/content.ts", "src/background.ts"],
    bundle: true,
    outdir: out,
    loader: { ".css": "text" },
  });
  await writeFile(
    `${out}/manifest.json`,
    JSON.stringify({ ...manifest, ...perBrowser[browser], version }, null, 2),
  );
  await cp("_locales", `${out}/_locales`, { recursive: true });
  await cp("icons", `${out}/icons`, {
    recursive: true,
    filter: (f) => !f.endsWith(".svg"),
  });
}

// The mailer for Google Apps Script: one file of plain functions, no modules.
// Apps Script only lists and triggers top-level functions, so the footer adds them.
await rm("dist/mail", { recursive: true, force: true });
await build({
  entryPoints: ["src/mail/main.ts"],
  bundle: true,
  format: "iife",
  globalName: "Mailer",
  // Apps Script's parser rejects newer syntax such as ||= that its V8 runtime would run.
  target: "es2019",
  outfile: "dist/mail/Code.js",
  footer: {
    js: [
      "function run() { return Mailer.run(); }",
      "function preview() { return Mailer.preview(); }",
      "function setUp() { return Mailer.setUp(); }",
    ].join("\n"),
  },
});
await cp("src/mail/appsscript.json", "dist/mail/appsscript.json");
