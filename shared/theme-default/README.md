# @rizom/theme-default

The default theme for brain sites: warm paper surfaces, ink text, a restrained amber accent and a compact editorial type system. It defines the semantic tokens (`--color-*`, `--font-*`, `--text-*`) that shared templates and components render with, and other themes keep those names. Its fonts are served from the brain's own `/fonts`, so no font host is asked. It also carries the `rizom` paperstage stage, which a paperstage on any site can name with `stage: rizom`.

## Use it

`@rizom/brain` already includes this theme. Name it in `brain.yaml`:

```yaml
site:
  package: "@brains/site-default"
  theme: "@rizom/theme-default"
```

The brain loads `site.theme` apart from `site.package` and puts the shared base before it. `site.themeOverride` in `brain.yaml`, or a local `src/theme.css` when there is none, layers on top.

The package's default export is the theme's CSS as a string, and `paperstageStageCSS` is the stage on its own:

```ts
import themeCSS, { paperstageStageCSS } from "@rizom/theme-default";
```

See the [theming guide](https://github.com/rizom-ai/brains/blob/main/docs/theming-guide.md) for the token layers.

## License

Apache-2.0. See [LICENSE](LICENSE).
