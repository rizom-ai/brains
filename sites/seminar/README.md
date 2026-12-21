# @rizom/site-seminar

A site package for a brain that holds seminars with its peers. The home page (`/`) lists the seminars, newest first, and each opens at `/seminars/<id>` as one page read top to bottom. The menu also carries the brain's own notes. `/ask` puts a visitor's question to the brain and names the peers it reaches. The seminars and these pages come from the brain's `seminar` add-on.

## Use it

Install it in the brain's directory, beside `@rizom/brain`:

```sh
bun add @rizom/site-seminar @rizom/theme-books
```

Then name it in `brain.yaml`, with the `seminar` add-on:

```yaml
brain: brain
bundleContract: capability-bundles-v1
bundles:
  - core
  - web
  - chat
  - site
add:
  - seminar
site:
  package: "@rizom/site-seminar"
  theme: "@rizom/theme-books"
```

The layout draws only from the theme's tokens, so another theme works too.

Peer dependencies: `@rizom/brain`, `react` and `react-dom`.

## License

AGPL-3.0-only. See [LICENSE](LICENSE).
