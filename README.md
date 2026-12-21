# Uplink website

The public website, help pages and site tests for [Uplink](https://github.com/UplinkMessenger/Uplink). The Flutter browser client lives in the Uplink repository.

- Edit guides in `docs/` and page sources in `src/`.
- `public/` holds the published files, including generated documentation, invitation pages and app link verification files.
- `test/` checks the website against the Uplink client, extension and Admin app.

## Local development

Work in the `apps/website` checkout inside Uplink. The documentation generator and shared site tooling live in Uplink. CI tests against the revision in [.github/workflows/check.yml](.github/workflows/check.yml).

Run from the Uplink root with Node.js 24.

```sh
git submodule update --init apps/website
node tool/build-docs.mjs
node tool/build-docs.mjs --check
node --test apps/website/test/*_test.mjs apps/website/src/redesigns/*.test.mjs
```

Commit site changes here first. Once merged, update the `apps/website` pin in a separate Uplink pull request. CI checks the files without deploying them.
