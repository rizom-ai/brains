# @rizom/theme-books

A reading theme for book brains: paper and ink with one red pencil, a Didone display face, a serif for long reading and a typewriter face for sigla and labels, with a dark mode. It keeps the semantic token names of `@rizom/theme-default`, so shared templates and components render unchanged. It loads its fonts from Google Fonts.

## Use it

Install it in the brain's directory, beside `@rizom/brain`:

```sh
bun add @rizom/theme-books
```

Then name it in `brain.yaml`, here with `@rizom/site-books`:

```yaml
site:
  package: "@rizom/site-books"
  theme: "@rizom/theme-books"
```

The brain loads `site.theme` apart from `site.package` and puts the shared base before it. The package's default export is the theme's CSS as a string:

```ts
import themeCSS from "@rizom/theme-books";
```

## License

Apache-2.0. See [LICENSE](LICENSE).
