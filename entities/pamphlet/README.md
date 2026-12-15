# @brains/pamphlet

Pamphlets for Brain applications: arguments for the public, printed on one to four A4 pages in the brain's own theme, their text filling exactly their pages.

## Usage

The package default-exports a declarative entity package. The canonical brain composes it under the plugin id `pamphlet`:

```typescript
import pamphletPackage from "@brains/pamphlet";
```

A brain enables it through the `publishing` bundle:

```yaml
# brain.yaml
bundles:
  - core
  - publishing
```

## Making a pamphlet

A pamphlet is made from the user's text or from a post or note (`system_create` with `source.kind: "entity"`). Its text is a copy, so the source never changes. Its head is in its frontmatter (`title`, `subtitle`, `author`, `date`), with `pages` for how many pages it fills, and its text is its body.

The text's marks become the design:

| Mark                              | Printed as                                                 |
| --------------------------------- | ---------------------------------------------------------- |
| `## Label`                        | A section label; the first section opens large             |
| `### Title` under a label         | Numbered cards; a code title such as `A1` numbers its card |
| `## Label {.dark}`                | A dark block, its cards in columns                         |
| `## Label {.columns}`             | Its cards as plain labelled columns                        |
| A paragraph in italics alone      | A statement, its bold words in the accent color            |
| A quote ending in a `— Name` line | A quote with its byline                                    |
| `# Title`                         | A new page under a page title                              |

## Its look

The layout is fixed and the look is the brain's: every color and typeface is a role the theme defines (`--color-bg`, `--color-text`, `--color-heading`, `--color-accent-text`, `--color-bg-dark`, `--color-text-on-dark`, `--font-display`, `--font-body`, `--font-label` and the like; see `docs/theming-guide.md`), and the theme's stylesheet brings the fonts. The page asks for no fonts of its own. A Rizom brain prints in the Rizom brand, any other brain in its own. The fitting lays the text out in the same theme, under the same brand label, so what fits is what prints.

## Fitting it to its pages

Making a pamphlet queues `pamphlet:generation`, which fits the text to its pages:

1. The pamphlet's printable page lays the text out in the browser once its fonts have loaded. It splits plain sections between paragraphs or words where a page ends, and moves cards, dark blocks and statements whole.
2. It tries type scales from the largest down and keeps the first that fills exactly `pages` pages, or the page count nearest the text when none is stated, with the last page at least 90% full.
3. When none does, the page refuses with the words to cut or to add. The generation has the AI make the smaller edit, keeping the marks, and lays the text out again, up to three times.
4. A pamphlet that still does not fit keeps its text, marked `failed` with the reason.

Its `printable` attachment renders the pamphlet as a PDF `document`, through `system_generate` with `operation.kind: "attachment"`.
