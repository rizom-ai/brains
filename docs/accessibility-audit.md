# Accessibility audit

This report records what the axe audit checked on the surfaces people use on a live brain, what it found and what was fixed. It is not a conformance claim: axe checks part of WCAG automatically. The checks axe cannot make are under [Manual pass](#manual-pass-7-december-2026).

## Standard

axe-core 4.13 with the tags `wcag2a`, `wcag2aa`, `wcag21aa` and `wcag22aa` (WCAG 2.0–2.2, levels A and AA). Every page is audited at 1280×800 and 390×844. Studio is audited in both climates, instrument (dark) and paper (light). Critical and serious violations are fixed; moderate and minor ones are listed here with a decision each.

## Running it

```sh
bun run a11y:audit -- <url>… [--passkey <file>] [--setup <url>] [--climate instrument|paper] [--json <file>]
```

Studio pages need a signed-in owner. Against a local test app, pass the startup log's `/setup?token=…` link as `--setup` and a file path as `--passkey` on the first run; later runs sign in through `/login` with the saved passkey. The passkey file holds a private key, so keep it out of the repository and use it only with test apps.

CI runs the console visual regression with `--a11y`, which audits every Dashboard and Studio fixture surface, at each width and in both climates, on every push, and the axe helper's own fixture test.

## Surfaces

| Surface             | Where audited                                                                    |
| ------------------- | -------------------------------------------------------------------------------- |
| Studio chat         | `/chat` on the rizom-ai test app, brain 0.2.0-alpha.743, signed in               |
| Studio Library note | `/studio/entities/note/<id>` on the same app, signed in                          |
| Web-chat guest page | https://yeehaa.io/ask, production                                                |
| rizom.ai Ask room   | https://rizom.ai/ask, production; also `/ask` on the test app's production build |

Studio is audited on a test app because production Studio needs the owner's own passkey. The Studio overview (`/studio`) and the sign-in page (`/login`) were audited alongside.

## Baseline, 18 November 2026

Violations as rules (nodes). Moderate and minor: none on any surface.

| Surface             | Climate    | 1280×800      | 390×844       |
| ------------------- | ---------- | ------------- | ------------- |
| Studio chat         | instrument | none          | none          |
| Studio chat         | paper      | 1 serious (1) | none          |
| Studio Library note | instrument | none          | none          |
| Studio Library note | paper      | 1 serious (2) | none          |
| Studio overview     | instrument | none          | none          |
| Studio overview     | paper      | 1 serious (7) | 1 serious (6) |
| Web-chat guest page | site       | none          | none          |
| rizom.ai Ask room   | site       | 1 serious (1) | 1 serious (1) |
| Sign-in page        | site       | none          | none          |

### Findings

1. **`color-contrast`, paper climate: the rail's active section number.** The number on the active rail item ("01", "02") is `#a8821c` on `#f4f0e5`, 3.13:1 at 9px; 4.5:1 is required. Studio chat and every Studio page at desktop width.
2. **`color-contrast`, paper climate: the "required" field marker.** `#876a24` on `#e9e5db`, 4.05:1 at 10px, in the note editor's properties.
3. **`color-contrast`, paper climate: overview timeline tick labels.** `#645f67` on `#e3d9bf`, 4.42:1 at 11px.
4. **`color-contrast`, paper climate: the overview's "published" status value.** `#4ade80` on `#f1ede2`, 1.48:1 at 19px.
5. **`aria-hidden-focus`, rizom.ai Ask room.** The network drawing (`.net-layer`) is `aria-hidden="true"` but holds a focusable link per approved agent (`/agents/<domain>`), so keyboard users reach links that screen readers are told do not exist. The test app does not show it: its agents are discovered, not approved, so the drawing has no links.

Every page also reports `color-contrast` as incomplete for text over gradients or images, which axe cannot measure; those cases belong to the manual pass.

### Every site theme

Studio takes its colors from the brain's site theme, so the rizom-ai findings above are one theme's share of a wider pattern. `scripts/accessibility/studio-themes.test.ts` audits the Studio fixtures (chat, an open entry, the overview) in every shipped theme and both climates. Before the fixes it found serious `color-contrast` violations in four of ten cases:

| Theme     | Climate    | What failed                                                                                     |
| --------- | ---------- | ----------------------------------------------------------------------------------------------- |
| rizom     | paper      | Muted text across the rail, fields, tables and overview (3.5–3.9:1); accent text; success green |
| rizom-ai  | paper      | Findings 1–3; success green in source-editor strings                                            |
| thefourth | instrument | Accent text (3.36:1); the dark mode's pale success and warning inks on its always-light ground  |
| thefourth | paper      | Accent text (3.36:1)                                                                            |

Default and books passed in both climates. The team brain runs the rizom theme.

## Fixes

| Finding                                   | Fix                                                                                                                                                                 | PR    |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- |
| Accent text below 4.5:1 (findings 1, 2)   | Accent-colored text uses `--console-accent-text`, the accent mixed 65% with the text color; it reads at 5:1 or more in every theme and climate.                     | #1001 |
| Faint muted text (finding 3, rizom paper) | rizom paper muted text at 0.72 and 0.65 opacity, rizom-ai paper light text at 0.6.                                                                                  | #1001 |
| Pale success green on paper (finding 4)   | rizom and rizom-ai paper take the base's success ink; thefourth uses the light status colors in both modes.                                                         | #1001 |
| `aria-hidden-focus` on rizom.ai/ask (5)   | Network marks leave the tab order; `/agents` lists the same brains. The marks also linked to `/agents/<domain>`, which 404s, and now link to the agent's page slug. | #1001 |

After the fixes the theme audit passes in all ten cases. CI runs it on every push, beside `visual:console --a11y`.

## After deploy, 19 November 2026

rizom.ai and team.rizom.ai on brain 0.2.0-alpha.745 (rizom.ai site 0.2.0-alpha.287, theme 0.2.0-alpha.236), yeehaa.io on 0.2.0-alpha.746. No violations of any impact:

| Surface                     | Where audited                                   | 1280×800 | 390×844 |
| --------------------------- | ----------------------------------------------- | -------- | ------- |
| rizom.ai Ask room           | https://rizom.ai/ask, production                | none     | none    |
| Web-chat guest page         | https://yeehaa.io/ask, production               | none     | none    |
| Sign-in pages               | yeehaa.io/login and team.rizom.ai/login         | none     | none    |
| Studio chat, note, overview | rizom-ai test app at the release, both climates | none     | none    |

The only remaining axe results are `color-contrast` incompletes for text over images and gradients, left to the manual pass.

## Manual pass, 7 December 2026

These are the checks axe cannot make. Most are now part of `visual:console --a11y`, so CI repeats them on every push. The fixes shipped in #1304.

**Contrast axe leaves undecided.** Text over gradients, maps and images has no single background color, so axe marks it incomplete. `scripts/accessibility/measured-contrast.ts` measures it from the screenshot. It reads each element's color, hides its text, then takes the worst ratio against the pixels behind it. SVG labels are read against their own halo. Text that a card, sheet or scrim covers, even in part, is skipped: it is not what anyone reads at that moment. Across every surface, width and climate, 924 cases were measured and all now pass. Four needed fixes:

- The empty network message was muted text over the map's darker center: it now uses the full text color.
- The topic index's rank numbers (3.72:1) and counts (4.22:1 on the pressed row) now use stronger text colors.
- The network map's key sits over each mark's glow and now uses the stronger dim text.

**Dialog background isolation.** Every dialog the harness opens must shut the page behind it out of the accessibility tree. Only live regions stay exposed, so announcements still arrive. Radix's modal dialogs do this. No dialog failed.

**Focus order and restoration.**

- Dialogs keep Tab and Shift+Tab inside them, and give focus back to what opened them.
- The editor's comparison, details and image preview give focus back to their triggers.
- Collection filters close on Escape and return focus to their trigger.
- Ask now puts the cursor in its message box when it opens (once the box is enabled), and gives focus back to the Ask button when it closes. Moving to another entry with Ask open leaves focus where it is.
- Opening Ask used to rebuild the editor, which dropped focus, the caret, the scroll position and the undo history. The editor now stays in place.

**Announcements.** The editor's save status ("Saving…", "Saved", "Not saved") is a polite live region. Ask's conversation is a live log, and errors are alerts. Each knowledge-map label is now read once, by its `<title>`; it had also carried an `aria-label` with the same words. A dropdown's hint in an entry's fields is now on the page, so its `aria-describedby` reads it.

**Obscured content.** The harness checks that focused content is never hidden behind Studio's chrome, at every width.

## Alt text

Public images are described by the brain's vision model, as soon as they are ready and once at start-up for those already there; covers on brain sites render the description, and Studio's image fields edit it. On yeehaa.io every essay cover now carries one, for example "Three people brace a crumbling classical building amid scattered bricks, gears, a chess knight, an hourglass, and a raven." One description cut mid-clause ("…crowded industrial towns, and") led to #1006, which cuts at a clause and trims such endings at start-up.
