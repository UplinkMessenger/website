# Uplink website

The public website, help pages and site tests for [Uplink](https://github.com/UplinkMessenger/Uplink). The Flutter browser client lives in the Uplink repository.

- Edit guides in `docs/` and page sources in `src/`.
- `public/` holds the published files, including generated documentation, invitation pages and app link verification files.
- `tool/` builds what the pages carry: the 3D phone and calls pictures, the app's icons and screenshots, the relays' map and the books. Each file says how to run it. The scripts read the app's own sources from the Uplink checkout around this one.
- `test/` checks the website against the Uplink client.

## Local development

Work in the `website` checkout inside Uplink. The documentation generator and shared site tooling live in Uplink. CI tests against the revision in [.github/workflows/check.yml](.github/workflows/check.yml).

Run from the Uplink root with Node.js 24.

```sh
git submodule update --init website
node tool/build-docs.mjs
node tool/build-docs.mjs --check
node --test website/test/*_test.mjs website/src/redesigns/*.test.mjs
```

Commit site changes here first. Once merged, update the `website` pin in a separate Uplink pull request. CI checks the files without deploying them.
