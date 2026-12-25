# Uplink's docs

The source of Uplink's user and developer docs, served at https://uplinkmessenger.com/docs/, and of the book
"Uplink: The Complete Guide", at https://uplinkmessenger.com/docs/the_book/ (with an EPUB for Kindle beside it).

- `pages.mjs`: every page, its section, icon, title and summary, in the order the sidebar shows them.
- `pages/*.html`: the pages. Besides plain HTML they use the docs' own tags, which draw the app's screens in its own
  look: `<m-screen>`, `<m-section>`, `<m-row>`, `<m-btn>`, `<m-convo>`, `<m-bubble>`, `<m-menu>`, `<steps>`,
  `<note>`, `<ui>` and others, and icons by the app's names (Lucide's names, drawn from Phosphor's duotone set).
- `api/app-methods.json`: the plugin API reference, written by the app from its own registry.
- `sdk/`: the Uplink SDK's examples, one file per example in each language (`ts`, `rust`, `go`, `dart`), shown on
  the SDK pages by `<sdk-code file="…" region="…"/>`. `node sdk/check.mjs <sdk checkout>` builds every one
  against the libraries, so what a page shows compiles: run it after changing either.
- `widget.css`, `widget.js` enhance the [website chat guide](https://uplinkmessenger.com/docs/sdk/web/).
  The build expands `<widget-script/>` and `<widget-script framework="next"/>` from the verified widget release.
  Use [the rendered Markdown](https://uplinkmessenger.com/docs/sdk/web.md) for complete code examples.
- `docs.css`, `docs.js`: the docs' look and their search, contents, theme switch and the SDK's language switch.
- `measuring-website-chat.md`: how a change to the website chat is released, and how its use is measured.
- `book/`: the book's chapters (Markdown, with the same tags in `<figure>` blocks), the reader's CSS and script, and
  the EPUB's CSS.

## Building

The build reads the app's icons, design tokens and example plugins, so this repository is checked out inside
[Uplink](https://github.com/UplinkMessenger/Uplink), at `website/`:

    git clone https://github.com/UplinkMessenger/Uplink
    cd Uplink
    make parts website
    cd website
    node tool/build-docs.mjs          # docs/ into public/docs/
    node tool/build-docs.mjs --check  # whether public/docs/ is what docs/ makes
    node tool/build-book.mjs          # the book's reader and EPUB, into public/docs/the_book/

When a change to the app changes what a page says, change that page here too. Uplink's `test/site` checks that the two
still agree.

Licensed under the MIT License (`LICENSE`), as Uplink is.
