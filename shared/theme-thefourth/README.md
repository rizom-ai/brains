# @rizom/theme-thefourth

The theme of The Fourth, a brand consultancy in Taipei: ink on lightly grained paper, a red keyhole, mint and mustard, Inter Tight for the words and Playfair Display italics for the story. The site has one look, so dark mode keeps the paper. It keeps the semantic token names of `@rizom/theme-default`, so shared templates and components render unchanged, and adds the palette tokens `@rizom/site-thefourth` draws with. It loads its fonts from Google Fonts.

## Use it

Install it in the brain's directory, beside `@rizom/brain`:

```sh
bun add @rizom/theme-thefourth
```

Then name it in `brain.yaml`, with `@rizom/site-thefourth`:

```yaml
site:
  package: "@rizom/site-thefourth"
  theme: "@rizom/theme-thefourth"
```

The brain loads `site.theme` apart from `site.package` and puts the shared base before it. The package's default export is the theme's CSS as a string:

```ts
import themeCSS from "@rizom/theme-thefourth";
```

## License

Apache-2.0. See [LICENSE](LICENSE).
