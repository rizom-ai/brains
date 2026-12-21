# @rizom/site-docs

The site package of a docs brain, the one behind `docs.rizom.ai`. It serves the reference at `/docs`, the guides at `/guides`, setup and development tasks at `/run`, and an Ask page that answers from the handbook above the published FAQs. The layout draws the header and footer from the brain's site info. The docs and guides come from the brain's `docs` and `guides` add-ons.

## Use it

Install it in the brain's directory, beside `@rizom/brain`:

```sh
bun add @rizom/site-docs @rizom/theme-rizom-ai
```

Then name it in `brain.yaml`, with the `docs` and `guides` add-ons:

```yaml
brain: brain
bundleContract: capability-bundles-v1
bundles:
  - core
  - web
  - chat
  - site
  - publishing
add:
  - docs
  - guides
site:
  package: "@rizom/site-docs"
  theme: "@rizom/theme-rizom-ai"
```

Peer dependencies: `@rizom/brain`, `react` and `react-dom`.

## License

AGPL-3.0-only. See [LICENSE](LICENSE).
