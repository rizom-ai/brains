# @rizom/site-books

A reading site for a brain that holds books. The home page (`/`) shows the whole work, each book opens at `/books/<book>`, and each section at `/books/<book>/<order>`, with the arrow keys paging between sections. `/ask` answers questions from the work and cites the sections it used. The books and their pages come from the brain's `book` add-on.

## Use it

Install it in the brain's directory, beside `@rizom/brain`:

```sh
bun add @rizom/site-books @rizom/theme-books
```

Then name it in `brain.yaml`, with the `book` add-on:

```yaml
brain: brain
bundleContract: capability-bundles-v1
bundles:
  - core
  - web
  - chat
  - site
add:
  - book
site:
  package: "@rizom/site-books"
  theme: "@rizom/theme-books"
```

The layout draws only from the theme's tokens, so another theme works too.

Peer dependencies: `@rizom/brain`, `react` and `react-dom`.

## License

AGPL-3.0-only. See [LICENSE](LICENSE).
