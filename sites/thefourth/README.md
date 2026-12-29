# @rizom/site-thefourth

The site package of The Fourth, a brand consultancy in Taipei. The home page tells a story in four acts on a paper stage, followed by `/what`, `/who`, `/how`, `/about` and `/work-with-us`. Every page is built in English and in Traditional Chinese (`zh-TW`). The words live in the brain as site content, and each section falls back to the copy this package starts with. The brain's forms are styled to match.

## Use it

Install it in the brain's directory, beside `@rizom/brain`:

```sh
bun add @rizom/site-thefourth @rizom/theme-thefourth
```

Then name it in `brain.yaml`:

```yaml
brain: brain
bundleContract: capability-bundles-v1
bundles:
  - core
  - web
  - site
site:
  package: "@rizom/site-thefourth"
  theme: "@rizom/theme-thefourth"
```

The layout uses the palette tokens of `@rizom/theme-thefourth`, so use that theme. The Chinese pages are built once every section and the site info have copy saved under `site-content/zh-tw/`.

Peer dependencies: `@rizom/brain`, `react` and `react-dom`.

## License

AGPL-3.0-only. See [LICENSE](LICENSE).
