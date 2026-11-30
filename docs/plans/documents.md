# Plan: Documents

Last updated: 2026-11-29

## Status

Phases 1 to 4, the Documents page, declared origin, EPUB documents and a book's kept EPUB, are built; phases 5 and 6 are proposed. Documents get the treatment images got in Studio, the brain keeps the EPUBs it makes, and it reads the documents people upload. Six phases, each shippable alone.

## Why

- **Documents have no page.** PDFs arrive from Obsidian, WebDAV, synced folders, Chat and deck carousels, and are stored as `document` entries, but Studio has no document-specific code. Opening one in the editor shows its `asset://sha256/…` reference as the body.
- **The brain makes EPUBs it cannot keep.** Every site build renders each public book to an EPUB beside its title page (`entities/book/src/lib/book-epub-staging.ts`), but the `document` type accepts only `application/pdf` (`documentMimeTypeSchema` is a literal). The EPUB exists only in the build output.
- **Documents are never read.** `document` is registered with `embeddable: false` and `fullTextSearchable: false`. Embeddings and full-text search index an entry's stored `content`, which for a document is the file reference. A PDF attached in Chat is read for that conversation only (`shell/ai-service/src/text-only-messages.ts`), and an upload can be turned into a separate note (`entities/note/src/lib/upload-markdown-import.ts`).

## What is there today

- **Type.** `entities/document`, with metadata in `shared/document/src/schemas/document.ts`: an editable `title`, read-only `mimeType`, `filename`, `pageCount`, `sizeBytes`, `status`, provenance (`sourceEntityType`, `sourceEntityId`, `sourceUpload*`) and `attachmentType`, a free string (`"uploaded"` from uploads, `"carousel"` from the content pipeline). Bytes live in asset rows, at most 25 MB (`DOCUMENT_ASSET_MAX_BYTES`).
- **Arrival.** Studio's `POST /studio/api/upload` already accepts PDFs (the type claims `application/pdf` through `create.fromUpload`), up to Studio's 10 MB upload limit. WebDAV and the Obsidian plugin take a PDF in the `document/` folder, checked with `isPdfBytes` and counted with `countPdfPages` (`plugins/webdav/src/dav-saves.ts`). Directory sync keeps a PDF beside a `.meta.json` sidecar.
- **Rendering.** `document:generate` renders a URL to PDF or asks an attachment provider (the deck carousel). `renderEpub` in `@brains/media-page-composer` writes EPUBs with its own zip writer; there is no zip reader.
- **Extraction.** `extractPdfMarkdown` (`shared/document/src/lib/pdf-markdown.ts`, pdfjs) refuses a PDF over 50 pages or 5 MB rather than cutting it off.
- **Serving.** `createArtifactResponse` serves an artifact inline or as a download with its filename; Studio's image preview and web chat's attachment route use it.
- **References.** Social posts attach documents through `documentIds` in frontmatter. A rendered document names its source through `sourceEntityType` and `sourceEntityId`. There is no body link form for documents.
- **The model to follow.** Studio's Images page: a grid (`studio-images-view.tsx`), upload from the page, a details panel with title, alt text and "Used in" (`editor-image-details.ts`), and alt text the vision model writes in the background without overwriting a person's.

## Decisions

- **The stored type stays `document`.** It is the folder name in WebDAV, Obsidian and directory sync, and part of entry ids that posts reference. Studio calls the page "Documents", and each card names its format ("PDF · 12 pages · 2.4 MB").
- **A document declares where it came from.** A new `origin` field, `uploaded` or `rendered`, set by every path that creates one. `rendered` means a view of another entry, named by `sourceEntityType` and `sourceEntityId`. Rules about documents read `origin`, not the presence of provenance fields.
- **Rendered documents are not read.** Their source is already in the brain; reading them would put every passage in search and Chat twice.
- **Reading is a capability of the entity service, not a second entry.** A type may declare that it is indexed by text read from its file. The document keeps its file; search and Chat find the document itself.
- **Read text is derived data.** It lives in its own table, `entity_read_text`, keyed by the file's hash, with the facts of the reading (pages read, page count, no text found). It is rebuilt from the files, and a document's metadata is not written when it is read.
- **Semantic search reads a document's opening.** An entry has one embedding, cut at the model's input limit, as a long note is today. Full-text search covers everything read.

## Phases

### 1. The Documents page

A page under Library › Media beside Images, for PDFs as they are stored today.

- **List:** `GET /studio/api/document-library` returns title, format, page count, size and date, newest first, read at the caller's visibility.
- **Upload:** from the page, through the existing upload route. The route refuses a request over the largest limit before reading it, then applies the type's own limit (25 MB for documents, 10 MB otherwise).
- **Details:** `GET /studio/api/document?id=` streams the file through `createArtifactResponse`; the panel shows a PDF in the browser's viewer, an editable title, Download, and the facts. "Used in" lists the posts whose `documentIds` name it; "Made from" links a rendered document's source.
- **Editor:** opening a document from Library goes to this panel instead of the raw reference.

Flow: upload → over the largest limit: 413 → type check (not a PDF: 415, says what is accepted) → over the type's limit: 413, says the limit → stored → card appears. Preview fails to load → the panel says so and offers Download.

### 2. Declared origin

- `origin: "uploaded" | "rendered"` on the metadata schema, read-only in Studio.
- Every creation path sets it: upload, WebDAV, Obsidian and directory sync as `uploaded`; `document:generate` as `rendered`.
- Existing documents: read as `rendered` when they name a source entity, otherwise `uploaded`. Files on disk are not rewritten; the next save writes the field.

### 3. EPUB documents

- The type accepts `application/epub+zip` beside PDF: `mimeType` becomes an enum, and an EPUB is checked by its zip signature and its `mimetype` entry.
- A small zip reader in `@brains/document`, on `node:zlib`, so the drive, the synced folder and Studio read an EPUB without depending on the page composer that writes one.
- `pageCount` stays for PDFs; an EPUB records `sectionCount` from its spine.
- Upload, WebDAV, the Obsidian plugin and directory sync take `.epub` in the `document/` folder. The plugin's README and version follow.
- Studio's panel shows an EPUB's table of contents and Download; browsers do not open EPUBs.

Flow: `.epub` saved → not a zip or no `mimetype` entry → refused with the reason (WebDAV 422, the vault keeps the file with a note) → otherwise stored.

### 4. A book's EPUB is kept

- **The book makes its EPUB; the build only carries it.** The book declares its EPUB as an attachment and watches its own changes, as topics and images watch theirs. A change to a public book or one of its sections asks `document:generate` for the EPUB; the queue skips an ask behind a pending one.
- **The job decides whether anything changed.** An attachment provider may name what its output depends on (`key`); the book's names the hashes of the book and its sections. An unchanged key reuses the document; a changed one renders again over the same document, `<book>-epub`.
- **A provider names the media type of what it returns,** and the job counts pages or sections by the bytes.
- **The site build copies the kept EPUB to the book's path and renders nothing.** A book whose EPUB is not kept yet has none in that build, and its page offers no download; saving the EPUB is a content change, so the next build carries it.
- **The document follows its book.** A book the public can no longer read has its EPUB withdrawn from them; a deleted book's EPUB is removed.
- **At startup** every public book is asked for once, which covers books stored before their EPUBs were kept.
- **A brain with books needs the document type.** `book` does not bring it: a brain composed with `book` adds `document` beside it. Without it, books have no EPUB and the brain says so at startup.

Flow: book or section changes → ask queued (skipped behind a pending one) → key unchanged: document reused → key changed: rendered and saved over the same document → the save triggers a site build, which carries it. Render fails → the previous file stays in the document, which shows the failure on the Documents page, and the build goes on carrying the previous EPUB.

### 5. Reading documents

- **Table:** `entity_read_text` (entry, file hash, text, pages read, page count, status), added by a migration that touches no existing table.
- **Declaring:** a type may declare `searchText`. Documents declare it for `origin: "uploaded"`; rendered documents do not.
- **Read job:** storing an uploaded document queues a read, deduplicated by file hash. It extracts PDF text through pdfjs and EPUB text from the spine, up to 25 MB and 200 pages, stopping at the page limit rather than refusing. It stores the row, writes the full-text row and queues the embedding.
- **Saves stay synchronous:** for a declaring type, a save writes the full-text row from the stored text for that file hash, or none when the file is not read yet. A title edit keeps the text; a new file is read again.
- **Search and Chat:** excerpts and the text Chat quotes come from the stored text.
- **Existing documents:** at startup, every uploaded document without a row is queued once.
- **Visibility is unchanged:** search and Chat find a document only for callers who may read it. A public document becomes quotable by the site's guest Ask box.

Flow: document stored → read job → no text layer (a scanned PDF): recorded as "No text to read", nothing indexed → over 200 pages: read to the limit, details say "Read 200 of 340 pages" → read fails: the previous text stays, the job retries, details say the document is not read → otherwise indexed; Chat cites the document with a source chip that opens it.

### 6. A description for each document

- The brain writes a one-line description from the stored text when a read finishes, as the vision model writes alt text, stored as `description` with `descriptionSource: "generated"`.
- A person's edit sets `descriptionSource: "owner"` and is never overwritten.
- The card and the details panel show it; documents without text get none.

## Order and risk

Phases 1 and 2 stand alone and change no stored behavior beyond a field. Phase 3 touches every path that takes a file. Phase 4 moves work from the site build to a job; the book brains must add `document` in the same fleet change that takes it, and each public book's EPUB is checked once after. Phase 5 adds a table and changes how the entity service writes the full-text row and builds excerpts, so it lands behind tests that cover existing types unchanged before documents use it.

## Open questions

- **Public documents in the guest Ask box.** Phase 5 makes a public document's text quotable by site visitors. Default: yes, as with public notes; a document can be made `shared` to keep it out.
- **Image alt text through `searchText`.** The same hook could make images findable by their alt text. Default: a follow-up after phase 5.
