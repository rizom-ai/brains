# @rizom/site-paperstage

The site package of `paperstage.tech`. The home page plays the paperstage the brain's content marks as its home, full screen. The gallery at `/paperstages` lists the brain's paperstages, and each one opens full screen at `/paperstages/<slug>`. `/about`, `/pricing` and `/privacy` hold the site's own pages, and the footer offers the newsletter signup once the brain's newsletter has a provider. The paperstages and their bar come from the brain's `paperstage` add-on.

## Use it

Install it in the brain's directory, beside `@rizom/brain`:

```sh
bun add @rizom/site-paperstage
```

Then name it in `brain.yaml`, with the `paperstage` add-on:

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
  - paperstage
site:
  package: "@rizom/site-paperstage"
  theme: "@rizom/theme-default"
```

The pages around the paperstages draw only from the theme's tokens, so any theme works. The `chat` bundle supplies the FAQs on `/about` and the `publishing` bundle the newsletter.

Peer dependencies: `@rizom/brain`, `react` and `react-dom`.

## License

AGPL-3.0-only. See [LICENSE](LICENSE).
