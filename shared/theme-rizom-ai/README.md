# @rizom/theme-rizom-ai

The Rizom theme: the carbon, chalk, vermilion and acid identity of `rizom.ai`, `rizom.work` and `docs.rizom.ai`, for public pages, Studio and print alike. It builds on `@rizom/theme-default`, replaces that theme's fonts with the Rizom brand fonts, and plays every paperstage that names no stage on the Rizom stage.

## Use it

Install it in the brain's directory, beside `@rizom/brain`:

```sh
bun add @rizom/theme-rizom-ai
```

Then name it in `brain.yaml`, here with `@rizom/site-rizom-ai`:

```yaml
site:
  package: "@rizom/site-rizom-ai"
  theme: "@rizom/theme-rizom-ai"
```

`@rizom/site-rizom-work` and `@rizom/site-docs` use it the same way. The brain loads `site.theme` apart from `site.package` and puts the shared base before it.

The package's default export is the full CSS as a string, `themeCSSOnly` is the Rizom layer without the default theme under it, and `FONT_IMPORT_RE` matches the font rules it strips from that default theme:

```ts
import themeCSS, { themeCSSOnly, FONT_IMPORT_RE } from "@rizom/theme-rizom-ai";
```

## License

Apache-2.0. See [LICENSE](LICENSE).
