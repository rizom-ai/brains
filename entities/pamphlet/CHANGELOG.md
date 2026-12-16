# @brains/pamphlet

## 0.2.0-alpha.1049

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1049
  - @rizom/brain-ui@0.2.0-alpha.1049
  - @brains/media-page-composer@0.2.0-alpha.1049
  - @brains/media-renderer@0.2.0-alpha.1049
  - @brains/utils@0.2.0-alpha.1049

## 0.2.0-alpha.1048

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1048
  - @rizom/brain-ui@0.2.0-alpha.1048
  - @brains/media-page-composer@0.2.0-alpha.1048
  - @brains/media-renderer@0.2.0-alpha.1048
  - @brains/utils@0.2.0-alpha.1048

## 0.2.0-alpha.1047

### Patch Changes

- Updated dependencies [[`5989bc9`](https://github.com/rizom-ai/brains/commit/5989bc94c422c0990e06a233460700ee3e191c99)]:
  - @brains/utils@0.2.0-alpha.1047
  - @brains/sdk@0.2.0-alpha.1047
  - @rizom/brain-ui@0.2.0-alpha.1047
  - @brains/media-page-composer@0.2.0-alpha.1047
  - @brains/media-renderer@0.2.0-alpha.1047

## 0.2.0-alpha.1046

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1046
  - @rizom/brain-ui@0.2.0-alpha.1046
  - @brains/media-page-composer@0.2.0-alpha.1046
  - @brains/media-renderer@0.2.0-alpha.1046
  - @brains/utils@0.2.0-alpha.1046

## 0.2.0-alpha.1045

### Patch Changes

- [#1498](https://github.com/rizom-ai/brains/pull/1498) [`575c93c`](https://github.com/rizom-ai/brains/commit/575c93c0aa8118142e689b20492df7762e285e78) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Adds pamphlets: arguments for the public on one to four A4 pages in the brain's own theme, made from your text or from a post or note without changing the original. The text's marks become the design: section labels, numbered cards, dark blocks, columns, highlight and artwork fields, a large statement, a quote with its byline and page titles, under a masthead with the title and subtitle and a numbered footer. Colors, typefaces and drawings come from the brain's theme: a theme that states its wordmark, mark and pictograms as image roles (`--brand-wordmark`, `--brand-mark`, `--brand-glyph-<name>`) signs the masthead and marks cards with them. The app theme contract gains highlight and artwork colors, derived from the accent unless a theme names its own. Text without marks of its own, such as a post, is laid out by the brain first, keeping every word. Making a pamphlet fits it to exactly its pages, the stated count or the one nearest its text. The layout picks the largest type that fills them; when no type size does, the brain edits the pamphlet's own text shorter or longer by the number of words the layout asks for, up to three times. The media renderer no longer fails to start Chrome for a render that begins just after another finished.
- Updated dependencies [[`575c93c`](https://github.com/rizom-ai/brains/commit/575c93c0aa8118142e689b20492df7762e285e78)]:
  - @brains/media-renderer@0.2.0-alpha.1045
  - @brains/media-page-composer@0.2.0-alpha.1045
  - @brains/sdk@0.2.0-alpha.1045
  - @rizom/brain-ui@0.2.0-alpha.1045
  - @brains/utils@0.2.0-alpha.1045
