# Plan: A site's words live in the brain

## Status

Approved 2026-12-02. Phase 1 is live on The Fourth since 2026-12-03 (brain 0.2.0-alpha.859, #1203, #1204): its five English contact texts are in its content, and the live pages compared before and after are identical. Every other page followed the same day (#1205): all 35 sections have their text in the brain in English and Chinese, and 12 live pages, six in each language, compared before and after are identical. The menu and footer words followed as the layout's own text, `layout:copy` and `zh-tw:layout:copy`, which a site declares as `layoutCopy`, live on The Fourth since 2026-12-05 (#1216, brain 0.2.0-alpha.865, site 0.2.0-alpha.23): the 12 live pages compared before and after are identical; `{email}` still waits. Phase 4: rizom.work (#1229, fleet #432) and rizom.ai (#1230, fleet #433) keep their pages' words in the brain since 2026-12-06, both on brain 0.2.0-alpha.869: rizom.work's eight home sections and rizom.ai's 32 were written once, and the live pages compared before and after are unchanged apart from rizom.work's chrome, which moved with earlier site releases. Their menu and footer words followed (#1236, fleet #434, sites 0.2.0-alpha.313 and 0.2.0-alpha.255): each site's brain holds its own chrome words (`chrome:words`), the links between the two sites stay in the shared chrome, and both sites' live pages are unchanged. Phase 4 then ended with `sites/AGENTS.md` stating the rule and the option removed: every page's words live in the brain by default, and a route that still says `copy: "brain"` loads and ignores it (`route-copy-option` in the legacy inventory). All that remains of the plan is The Fourth's `{email}`, which waits on The Fourth. Phase 3 is built (#1210, #1211 and the count of missing sections): Studio edits each text as the fields of its section, in every language, the section's template writes it back, a translation shows the default language's words under each field, and a page in another language says which sections still have no text there. This is phase 4 of [translations.md](./translations.md), reframed: the words move out of the site's code, not the translation files.

## Goal

A site package holds design: layouts, pages, and each section's fields. The words on the site are the brain's content. The owner can see and edit every text in every language, and a release of the site package never changes or hides them.

## What exists today (fact-check)

- Each section on a route may carry `content`, its default text. A build takes the section's saved `site-content` entry (`<route>:<section>`) when there is one and the default otherwise (`shell/content-service/src/content-service.ts`, `plugins/site-builder/src/lib/content-resolver.ts`).
- A saved text the template cannot read is passed over with a debug log, and the default is shown instead.
- A page in another language is built only from saved text (`collect-build-routes.ts`).
- Five sites keep text in code, in 85 sections: thefourth 35, rizom-ai 32, rizom-work 8, hub 8, docs 2. The Fourth's home page also has saved text for its seven sections; its other 28 English sections exist only in code.
- Text also sits outside sections: menu and footer words in The Fourth's `navigation.ts` and `layout.tsx`, and route titles.
- A section's Zod schema gives its markdown layout. Writing each default and reading it back was tried on all 85: 84 came back identical; `docs-home:doors` could not be read back ("Text in a section belongs to no single field") until a group with more than one text field kept each under its own heading.
- `sites/AGENTS.md` puts site-specific content in site packages.

## Decisions

- **The default is starting text.** On start, a section with no saved text gets its default written once as `site-content/<route>/<section>.md`. From then on the brain's text is the only one a build reads.
- **Written once, and remembered.** The brain keeps which sections it has started. A text the owner deletes is not written again and its section is left out of the page.
- **Every page's words live in the brain.** Pages first opted in with `copy: "brain"` while sites moved one by one; once the last had moved, the option went and every page works this way.
- **An unreadable text fails the build**, naming the section, and the published site stays as it was. It is never replaced by the default.
- **Each language keeps its own entry**, written for that language. The default language's text is shown beside it in Studio for reference and never fills it in.
- **A fact is stated once.** Text names the owner's email as `{email}`, filled from the anchor profile at build time, instead of repeating it.

## Flows

**A brain starts with a page that opted in**

1. Startup content has settled: the content repository is imported.
2. For each section of the page not yet started and with no saved text, the default is written and remembered. A section that has text is remembered as it is.
3. The site is built.
4. The import failed: nothing is written, and the build uses the default for sections not yet started.
5. One default cannot be written: it is logged, the build uses the default, and the next start tries again.

**The owner edits a text**: the entry changes and the site is rebuilt, as today.

**A site release changes a default**: a section already started is unchanged; a new section is started with the new text.

**Language versions and site text are read back from files**: a brain that starts from its content reads both (#1202 fixed the versions next to markdown entries).

**The record of started sections is lost** (a new data volume): sections with text are remembered again; one the owner had deleted is started again.

**Text written to the brain is knowledge like any other**: on The Fourth, the 23 texts led it to derive one new topic and to reword two of its skills, which its public agent card shows. Expect the same when another site moves.

## Phases

1. **The Fourth's contact page.** The option, the writing, the record, and the build without defaults. Proof: the built English and Chinese pages are identical before and after, and the five English sections are in The Fourth's content.
2. **The rest of The Fourth**: the other five pages first (#1205), then the menu and footer words. `{email}` waits: the site shows two contact addresses, which is The Fourth's to settle, and filling one in would change what visitors see.
3. **Studio.** A page's sections as fields from the site's schemas, with the default language beside each translation and missing sections counted.
4. **rizom-ai and rizom-work**; `sites/AGENTS.md` changed; the option removed. The hub and docs sites were deleted instead (2026-12-06): neither brain served them any more.

## Validation

Each phase lands with its tests and the gate set. Each page that moves is compared with its build from before the move, in every language, on a throwaway brain with the site's real content, then checked live.
