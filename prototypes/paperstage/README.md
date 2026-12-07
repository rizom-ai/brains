# Paperstage prototype

Phase 1 of [`docs/plans/paperstage.md`](../../docs/plans/paperstage.md): one page that renders a paperstage from markdown. Plain DOM, CSS 3D transforms and the Web Animations API; no framework, no build.

```sh
bun prototypes/paperstage/serve.js   # http://localhost:4321
```

- `?src=showcase.md`: "How a brain works", roots, a grove and constellations in one continuous scene on the `rizom` stage; `?src=showcase-lantern.md` is the first, lantern version. `&stage=paper` (or `night`, `site`) shows it dressed otherwise.
- `?src=local/pitch-paperstage.md` and `?src=local/rizom-pitch-deck.md&view=deck`: the yardstick, the Rizom pitch as a paperstage and as a deck. `local/` is gitignored because the pitch is restricted; copy `rizom-pitch-deck.md` from rizom-content into it.
- The start page takes pasted markdown or a file, and lists the format.
- `&mode=present` opens presenting mode; reading mode is the default.

Keys: → or space next, ← back, ↓ detail, ↑ or Esc close, 0–9 jump, `p` present, `t` theme, `f` full screen. Touch: swipe. Print renders the outline flat.

| File             | What it does                                                                                        |
| ---------------- | --------------------------------------------------------------------------------------------------- |
| `parse.js`       | Markdown to paperstage model: screens, details, faces, parts, path.                                 |
| `markdown.js`    | A small markdown renderer that escapes raw HTML.                                                    |
| `moves.js`       | Keyframes for the part moves, stepped at about 12 frames a second.                                  |
| `paperstage.js`  | The renderer: screen states, doors, folds, beats, recall, input.                                    |
| `app.js`         | Start page, loading, and the flat deck view for comparison.                                         |
| `cutouts/*.svg`  | The first cut-outs (paper stage). `head.svg` and `lid.svg` share a width.                           |
| `cutouts/rizom/` | The Rizom theatre's silhouette set, drawn by `draw.js`; `rasterize.js` writes the PNGs beside them. |
