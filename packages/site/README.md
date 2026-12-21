# @rizom/site

Build a Rizom Brain site with React layouts and schema-checked sections. The SDK defines the site. The brain resolves plugin templates, selects the theme and builds the pages.

## Start a site

With Bun 1.5.0 or later:

```sh
bun add -g @rizom/brain
brain package create site my-site
cd my-site
bun install
bun run check
bun test
bun run build
```

The starter pins the Site SDK separately from Brain. React and React DOM are peers. Edit `src/index.tsx` and its test together:

1. `defineSection(schema, component, metadata)` infers component props from the schema. Import `z` from `@rizom/site`.
2. `sectionGroup("home", { hero })` gives the section its template name, `home:hero`.
3. `defineSite()` places that template on a route and checks its initial `content.home.hero` against the schema.

The package build emits JavaScript and declarations, not HTML. [Preview on a running brain](https://github.com/rizom-ai/brains/blob/main/docs/external-site-authoring.md#build-and-review-locally) to check template names, theme and output. For reusable components see [@rizom/brain-ui](https://www.npmjs.com/package/@rizom/brain-ui).

The [0.2 API reference](https://github.com/rizom-ai/brains/blob/main/docs/public-release/AUTHORING_API_0.2.md) covers all exports. Use `SiteDefinitionOverrides` for local overrides, `languagePath` for localized links and `SOCIAL_LINK_PLATFORM_LABELS` for default link labels. [Migrating from an alpha?](https://github.com/rizom-ai/brains/blob/main/docs/public-release/AUTHORING_0.2_MIGRATION.md#sites)
