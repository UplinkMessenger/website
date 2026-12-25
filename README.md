# Uplink website

The public website, help pages and site tests for [Uplink](https://github.com/UplinkMessenger/Uplink). The Flutter browser client lives in the Uplink repository.

- Edit guides in `docs/` and page sources in `src/`.
- `public/` holds the published files, including generated documentation, invitation pages and app link verification files.
- `tool/` builds the docs and what the pages carry: the 3D phone and calls pictures, the app's icons and screenshots, the relays' map and the books. It also serves the site on your computer. Each file says how to run it.
- `test/` checks the website against the Uplink client.

## Local development

The builders read the app's icons, styles and pictures, so work in a checkout inside Uplink, at `website/`. `make website` in Uplink clones this repository there; Uplink itself does not track it. You need Node.js 24.

```sh
git clone https://github.com/UplinkMessenger/Uplink
cd Uplink
make parts website
cd website
node tool/build-docs.mjs
node tool/build-docs.mjs --check
node tool/serve-site.mjs
node --test test/*_test.mjs src/redesigns/*.test.mjs
```

This repository's CI checks each change against the Uplink revision named in [check.yml](.github/workflows/check.yml). Uplink's CI checks the app against this repository's `main`. Neither one deploys the site: Uplink's `tool/release/deploy-site.mjs` does.
