# @brains/pamphlet

Pamphlets for Brain applications: sustained arguments for the public, printed as folded A5 booklets fitted to their pages.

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

## How a pamphlet is made

A pamphlet is made from the user's text or from a post or note (`system_create` with `source.kind: "entity"`). Its text is a copy, so the source never changes. The title page is in its frontmatter (`title`, `subtitle`, `author`, `date`) and the text is its body.

Making a pamphlet queues `pamphlet:generation`, which fits the text to its pages:

1. The pamphlet's printable page lays the text out in the browser. It splits paragraphs and lists at page ends, keeps headings with their text and quotes whole, and tries type scales from the largest down.
2. It keeps the first scale where cover, text pages and back make a multiple of four pages and the last page is at least half full.
3. When none does, the page refuses with the words to cut or to add. The generation has the AI make the smaller edit and lays the text out again, up to three times.
4. A pamphlet that still does not fit keeps its text, marked `failed` with the reason.

Its `printable` attachment renders the pamphlet as a PDF `document`, through `system_generate` with `operation.kind: "attachment"`.
