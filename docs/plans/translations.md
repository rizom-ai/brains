# Plan: Translations as language versions of an entry

## Status

Proposed and approved 2026-12-02. Phases 1–3 are live, apart from the items listed below, on The Fourth and smoke at 0.2.0-alpha.857 (#1195, #1197): the marks, `translation` versions placed next to their entries, one merge, forms and site-info on versions, Studio's language switch on versions, and the one-time move of both old blocks (`form-translations-block`, `site-info-translations-block`). Versions are deleted with their entry and follow its visibility. As built, the `translation` type is `shared/translation`, in the site bundle. Phase 4 (site copy) is parked and phase 5 (clean-up) waits until every brain has moved its old blocks. It supersedes the storage decisions of [bilingual-sites.md](./bilingual-sites.md) and [forms-plugin.md](./forms-plugin.md) for site-info and forms; site copy keeps its own entry per language.

Not built, though the flows below describe them:

- a version whose original does not exist is never served, but Studio lists it nowhere;
- a version that arrives by file is checked for its name only, so one not in its original's shape is stored: the forms engine leaves out a language whose words break the form's rules, and elsewhere what does not fit is ignored;
- texts the original no longer has are not marked in the editor; those of removed list items are dropped when the version is next saved;
- a form that ships in code gets its translated site page from a translations block in its definition, not from a version file.

## Goal

Translation is one capability of the platform, not a feature each type builds for itself. A type marks which of its fields are translatable. A translation is a language version of one entry: a file next to the original, in the original's shape, holding only translated text. One function lays a language version over its original, for every type. Studio, the site builder and the forms engine all read and write language versions the same way.

## What exists today (fact-check)

Three content models and one code model, each with its own shape and its own code to apply it:

- **Forms** keep a `translations` block in the form's own YAML (`shared/forms/src/definition.ts`, `translationSchema`): copy by key, `steps[]` matched by position, questions by field id, options by value, dimensions and outcomes by id, readings by id. `localizeForm` (`shared/forms/src/localize.ts`) applies it, falling back to the original per text. The engine serves `/<lang>/<path>` for every key of the block.
- **Site-info** keeps `translations: { <lang>: { title, description, copyright, cta } }` in the body of its file (`shared/site-composition/src/metadata.ts`, `plugins/site-info/src/site-info-entity.ts`). A translated `cta` must restate all three required keys, and the builder replaces the whole `cta`. A site is built in a language only when site-info has that language's block (`plugins/site-builder/src/lib/collect-build-routes.ts`).
- **Site copy** keeps one `site-content` entry per language: `site-content/<lang>/<route>/<section>.md`, id `<lang>:<route>:<section>`. A route is built in a language only when every section has saved copy in it. Each language's entry is embedded and full-text indexed as an entry of its own.
- **Route titles** are code: `RouteDefinition.translations` in site packages, and the forms engine generates them for its pages.
- **Studio** edits the first two through a path language declared per type (`.meta({ studioTranslations: { "steps[*].fields[id].options[value].label": "fields.$1.options.$2" } })`, `plugins/studio/ui-react/src/translation-paths.ts`). A field the declaration misses cannot be translated; reading words are already missed this way.
- **Storage** has no notion of a version of an entry. `parseEntityPath` (`shared/entity-placement/src/placement.ts`) maps `form/brand-test.zh-TW.yaml` to a second form with id `brand-test.zh-TW`, which the form codec refuses and the import quarantines.

## Decisions

- **A type marks its translatable fields.** `.meta({ translatable: true })` on a text field of the type's schema. Marks can sit at any depth: a question's label, an option's label, an outcome's body. Nothing else about a type declares translation.
- **Lists are matched by key, never by position.** A list with translatable fields inside declares the key its items are matched by, `.meta({ translationKey: "id" })` (`"value"` for options); records are matched by their keys already. A list without a key cannot hold translatable fields. Form steps gain an `id` for this.
- **A language version is a file next to its original.** `<type>/<id>.<lang>.<ext>`, the language a BCP 47 tag as the site declares it: `form/brand-test.zh-TW.yaml` beside `form/brand-test.yaml`. For a type with translatable fields, placement reads a final `.<tag>` before the extension as the language, not as part of the id, so such a type's ids cannot end in a tag. It holds only translated text, in the original's shape: the same nesting, list items carrying only their key and their translated fields.
- **A language version is stored as its own entry of one generic type.** In the database it is a `translation` entry with id `<type>:<entry id>:<lang>`, visibility following its original's, never embedded, never full-text indexed and never a projection source: the knowledge is the original's, and search already translates queries across languages. It is not listed in Studio's Library; it is reached from its original.
- **One merge for every type.** `localize(entry, version, schema)` walks the schema: a translatable field takes the version's text where the version has one, lists are joined by their key, records by key, everything else is the original's. A text the version gives for a field, item or key the original no longer has is ignored. The same walk gives `missingTexts(entry, version, schema)`, the translatable texts a version does not yet give.
- **Each consumer keeps its own completeness rule.** The forms engine serves a language for every version and falls back to the original per text, as today. The site builder builds a page in a language only when site-info has a version in it and every section on the page has saved copy in it. A site-info version may leave texts out; they stay as the original has them.
- **Studio translates in place, for every type with marks.** The editor's language switch lists the entry's versions and offers to add one. In a language it shows each translatable field with the original above an input; everything else is hidden and lists cannot be restructured. Saving writes the version file. The path declarations, `translation-paths.ts` and the `studioTranslations` meta are removed.
- **Site copy stays its own entry per language.** `site-content/<lang>/<route>/<section>.md` is content written for that language, not the default language's text in other words, so it is no overlay and it is searchable in its own right.
- **Route titles stay in code.** They are the site package's own copy, like its section components. The forms engine's form pages take their titles from the form's versions.
- **Existing translations move once.** A migration writes each form's `translations` block and site-info's block as language versions, gives form steps ids, and removes the old blocks. The old shapes are read until the migration has run on every brain, then deleted, through the legacy-code inventory.

## Flows

**An owner translates an entry in Studio**

1. Opens the entry; the switch shows Original and each language with a version.
2. Picks a language, or adds one by its tag. An invalid tag is refused at the switch.
3. Edits translated texts beside their originals. The count shows the texts still missing.
4. Saves. The version file is written next to the original. A version that fails its schema is refused with the field named, and nothing is written.
5. A version left with no texts is deleted.

**A version arrives by file** (git, the vault, WebDAV)

1. Placement reads `<id>.<lang>.<ext>` as a version of `<id>`.
2. Its original does not exist: the version is kept and listed as orphaned under its type in Studio's Brain section, never served.
3. It names texts the original does not have: those are ignored on merge and marked as stale in the editor.
4. It is not valid YAML or not in the original's shape: it is quarantined like any invalid file.

**The original changes**

1. A translatable text is edited: versions keep their translation of the old text. This plan does not detect outdated translations.
2. A list item is removed: its translations become stale and are dropped the next time the version is saved.
3. The original is deleted: its versions are deleted with it.

**A visitor opens a page in a language**

1. The site builder lays site-info's version over it, and takes each section's copy and each route's titles in that language.
2. Site-info has no version in that language, or a section has no saved copy in it: the page is not built in that language, and the language switch does not offer it.
3. A form page in a language merges the form with its version and falls back per text.

## Phases

1. **Walking skeleton, forms.** The `translatable` and `translationKey` marks; placement of `<id>.<lang>.<ext>` for a type with marks; the `translation` entry; `localize` and `missingTexts`; the form schema's marks and step ids; the forms engine serving languages from versions; the migration of form `translations` blocks. Proof: The Fourth's brand test is served in zh-TW from `form/brand-test.zh-TW.yaml`, with its readings' words translated, and its `translations` block is gone.
2. **Studio.** The language switch on versions, for any type with marks; the path language removed.
3. **Site-info.** Marks on its title, description, copyright and call to action; the builder reading its versions; its `translations` block and body mapping removed.
4. **Site copy: parked.** Planned as marks on section templates with each language's copy laid over the default language's. The Fourth's copy rules that out: of its 35 Chinese sections, 28 have no saved English entry (the English is the site package's default), and Act IV presents a different second case study in Chinese. Language versions would have nothing to sit next to, and an overlay would mix the two. What is missing is in Studio, which edits site copy as a text body: a section with no saved copy cannot be seen or edited there, and nothing shows the default language's text beside a translation. If this is picked up, the first step is showing a page's unsaved sections in Studio, so the default copy can be edited at all; editing sections as fields, side by side by language, comes after, and whether the site builder can give Studio a section's schema and keep its file intact on save is untested.
5. **Clean-up.** Legacy readers deleted once every brain has migrated; docs and the bilingual-sites plan folded into this one's outcome.

## Validation

Each phase lands with its tests, the gate set and a live check on The Fourth, the brain that uses every kind of translation today: the brand test in both languages with a result taken in each (phase 1), editing a translation in Studio and seeing only the version file change (phase 2), the site's Chinese chrome and pages built from versions with the same output as before (phases 3–4), compared page by page against a build from before the migration.
