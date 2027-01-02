# @brains/entity-service

## 0.2.0-alpha.1360

### Patch Changes

- Updated dependencies [[`84dc45a`](https://github.com/rizom-ai/brains/commit/84dc45a6e9d3d7c903649a8745cd14e3b35bcf2a)]:
  - @brains/contracts@0.2.0-alpha.1360
  - @brains/utils@0.2.0-alpha.1360
  - @brains/operation-context@0.2.0-alpha.1360
  - @brains/job-queue@0.2.0-alpha.1360
  - @brains/messaging-service@0.2.0-alpha.1360
  - @brains/assets@0.2.0-alpha.1360
  - @brains/db@0.2.0-alpha.1360

## 0.2.0-alpha.1359

### Patch Changes

- Updated dependencies [[`d0357e4`](https://github.com/rizom-ai/brains/commit/d0357e44b0a4ae6d525e547ca0719bd0ef230a1f)]:
  - @brains/utils@0.2.0-alpha.1359
  - @brains/assets@0.2.0-alpha.1359
  - @brains/contracts@0.2.0-alpha.1359
  - @brains/db@0.2.0-alpha.1359
  - @brains/job-queue@0.2.0-alpha.1359
  - @brains/messaging-service@0.2.0-alpha.1359
  - @brains/operation-context@0.2.0-alpha.1359

## 0.2.0-alpha.1358

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1358
  - @brains/contracts@0.2.0-alpha.1358
  - @brains/db@0.2.0-alpha.1358
  - @brains/operation-context@0.2.0-alpha.1358
  - @brains/utils@0.2.0-alpha.1358
  - @brains/job-queue@0.2.0-alpha.1358
  - @brains/messaging-service@0.2.0-alpha.1358

## 0.2.0-alpha.1357

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1357
  - @brains/contracts@0.2.0-alpha.1357
  - @brains/db@0.2.0-alpha.1357
  - @brains/operation-context@0.2.0-alpha.1357
  - @brains/utils@0.2.0-alpha.1357
  - @brains/job-queue@0.2.0-alpha.1357
  - @brains/messaging-service@0.2.0-alpha.1357

## 0.2.0-alpha.1356

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1356
  - @brains/contracts@0.2.0-alpha.1356
  - @brains/db@0.2.0-alpha.1356
  - @brains/operation-context@0.2.0-alpha.1356
  - @brains/utils@0.2.0-alpha.1356
  - @brains/job-queue@0.2.0-alpha.1356
  - @brains/messaging-service@0.2.0-alpha.1356

## 0.2.0-alpha.1355

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1355
  - @brains/contracts@0.2.0-alpha.1355
  - @brains/db@0.2.0-alpha.1355
  - @brains/operation-context@0.2.0-alpha.1355
  - @brains/utils@0.2.0-alpha.1355
  - @brains/job-queue@0.2.0-alpha.1355
  - @brains/messaging-service@0.2.0-alpha.1355

## 0.2.0-alpha.1354

### Patch Changes

- Updated dependencies [[`72338be`](https://github.com/rizom-ai/brains/commit/72338bef691707579761359cfc6734948624205f)]:
  - @brains/contracts@0.2.0-alpha.1354
  - @brains/operation-context@0.2.0-alpha.1354
  - @brains/job-queue@0.2.0-alpha.1354
  - @brains/messaging-service@0.2.0-alpha.1354
  - @brains/assets@0.2.0-alpha.1354
  - @brains/db@0.2.0-alpha.1354
  - @brains/utils@0.2.0-alpha.1354

## 0.2.0-alpha.1353

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1353
  - @brains/contracts@0.2.0-alpha.1353
  - @brains/db@0.2.0-alpha.1353
  - @brains/operation-context@0.2.0-alpha.1353
  - @brains/utils@0.2.0-alpha.1353
  - @brains/job-queue@0.2.0-alpha.1353
  - @brains/messaging-service@0.2.0-alpha.1353

## 0.2.0-alpha.1352

### Patch Changes

- [#2239](https://github.com/rizom-ai/brains/pull/2239) [`416f7d9`](https://github.com/rizom-ai/brains/commit/416f7d910e59e3864e3d2e5045667269dfd358e6) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Text with a hidden NUL character is no longer cut off. Text pasted from some programs holds one, and the brain answered that the entry was saved, then showed only what stood before it. Such a save is now refused in Studio, over the drive and when an assistant makes it, and the message says after which words the character stands. What the brain writes itself is kept whole, without the character. A search for text with a NUL works too.
- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1352
  - @brains/contracts@0.2.0-alpha.1352
  - @brains/db@0.2.0-alpha.1352
  - @brains/operation-context@0.2.0-alpha.1352
  - @brains/utils@0.2.0-alpha.1352
  - @brains/job-queue@0.2.0-alpha.1352
  - @brains/messaging-service@0.2.0-alpha.1352

## 0.2.0-alpha.1351

### Patch Changes

- [#2234](https://github.com/rizom-ai/brains/pull/2234) [`2f11df6`](https://github.com/rizom-ai/brains/commit/2f11df663d3e2375f3be36b238586861265da8a4) Thanks [@yeehaa123](https://github.com/yeehaa123)! - An image or PDF you make private stays private when something else was changing it at that moment. A new file arriving over the drive, or a description the brain was writing, could be saved on an older reading of the image and put its earlier visibility back, so that everyone could see it again. Such a save is now refused: the drive answers that the file changed, and the brain reads the image again before it writes. The same holds for an image you took away from a group.
- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1351
  - @brains/contracts@0.2.0-alpha.1351
  - @brains/db@0.2.0-alpha.1351
  - @brains/operation-context@0.2.0-alpha.1351
  - @brains/utils@0.2.0-alpha.1351
  - @brains/job-queue@0.2.0-alpha.1351
  - @brains/messaging-service@0.2.0-alpha.1351

## 0.2.0-alpha.1350

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1350
  - @brains/contracts@0.2.0-alpha.1350
  - @brains/db@0.2.0-alpha.1350
  - @brains/operation-context@0.2.0-alpha.1350
  - @brains/utils@0.2.0-alpha.1350
  - @brains/job-queue@0.2.0-alpha.1350
  - @brains/messaging-service@0.2.0-alpha.1350

## 0.2.0-alpha.1349

### Patch Changes

- [#2232](https://github.com/rizom-ai/brains/pull/2232) [`05a29c9`](https://github.com/rizom-ai/brains/commit/05a29c96b0d9f07ed9a3c9312fd1db70e0b7c5ce) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A brain now keeps who last changed each record. A record's page in Studio says "Last changed by" with the member's name under "Added by", and a document's page lists it among its facts. The name is the last person who changed the record, in Studio, in a conversation, over MCP, or through the drive that Obsidian and Neovim use. The brain's own upkeep, such as tagging and summaries, does not count as a change, so the name stays that of the last person. Only the brain's own members are told: visitors and other brains are not. A record nobody has changed since it was made says nothing, and a change that arrives through the content repository leaves the name as it was.
- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1349
  - @brains/contracts@0.2.0-alpha.1349
  - @brains/db@0.2.0-alpha.1349
  - @brains/operation-context@0.2.0-alpha.1349
  - @brains/utils@0.2.0-alpha.1349
  - @brains/job-queue@0.2.0-alpha.1349
  - @brains/messaging-service@0.2.0-alpha.1349

## 0.2.0-alpha.1348

### Patch Changes

- [#2230](https://github.com/rizom-ai/brains/pull/2230) [`c963bc7`](https://github.com/rizom-ai/brains/commit/c963bc78982b23a3fbef578cb5e3093167944dae) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A brain now keeps who added each record. Until now a decision recorded by hand said only "Recorded by hand", and no note, document or other record said who made it. A record's page in Studio now says "Added by" with the member's name, a document's page lists it among its facts, and the Memory page says "Recorded by Niels" where it said "Recorded by hand". The name comes from whoever was signed in when the record was made, in Studio, in a conversation, over MCP, or through the drive that Obsidian and Neovim use; it is not taken from what the record says of itself, and later changes leave it alone. Only the brain's own members are told: visitors and other brains are not. Records made before this, and files that arrive through the content repository, name nobody.
- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1348
  - @brains/contracts@0.2.0-alpha.1348
  - @brains/db@0.2.0-alpha.1348
  - @brains/operation-context@0.2.0-alpha.1348
  - @brains/utils@0.2.0-alpha.1348
  - @brains/job-queue@0.2.0-alpha.1348
  - @brains/messaging-service@0.2.0-alpha.1348

## 0.2.0-alpha.1347

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1347
  - @brains/contracts@0.2.0-alpha.1347
  - @brains/db@0.2.0-alpha.1347
  - @brains/operation-context@0.2.0-alpha.1347
  - @brains/utils@0.2.0-alpha.1347
  - @brains/job-queue@0.2.0-alpha.1347
  - @brains/messaging-service@0.2.0-alpha.1347

## 0.2.0-alpha.1346

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1346
  - @brains/contracts@0.2.0-alpha.1346
  - @brains/db@0.2.0-alpha.1346
  - @brains/operation-context@0.2.0-alpha.1346
  - @brains/utils@0.2.0-alpha.1346
  - @brains/job-queue@0.2.0-alpha.1346
  - @brains/messaging-service@0.2.0-alpha.1346

## 0.2.0-alpha.1345

### Patch Changes

- Updated dependencies [[`0f62681`](https://github.com/rizom-ai/brains/commit/0f62681098b09a8f371b3fe6dffe70eb7c735926)]:
  - @brains/utils@0.2.0-alpha.1345
  - @brains/assets@0.2.0-alpha.1345
  - @brains/contracts@0.2.0-alpha.1345
  - @brains/db@0.2.0-alpha.1345
  - @brains/job-queue@0.2.0-alpha.1345
  - @brains/messaging-service@0.2.0-alpha.1345
  - @brains/operation-context@0.2.0-alpha.1345

## 0.2.0-alpha.1344

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1344
  - @brains/contracts@0.2.0-alpha.1344
  - @brains/db@0.2.0-alpha.1344
  - @brains/operation-context@0.2.0-alpha.1344
  - @brains/utils@0.2.0-alpha.1344
  - @brains/job-queue@0.2.0-alpha.1344
  - @brains/messaging-service@0.2.0-alpha.1344

## 0.2.0-alpha.1343

### Patch Changes

- [#2225](https://github.com/rizom-ai/brains/pull/2225) [`34cfeab`](https://github.com/rizom-ai/brains/commit/34cfeab0d5d45b949d86c030be33441be25b0e84) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A change that reaches an entry just after it was deleted or renamed is no longer reported as saved. Background work that updates an entry, such as keeping a book's EPUB or a plugin of your own, could write at the moment someone deleted it. The text went nowhere, the answer said it was saved, and the log kept repeating that a file could not be written.

  Such a write now fails with "Entity not found", as it already did when the entry was gone before it began. A plugin that creates or replaces an entry in one call (`upsertEntity`) gets the entry created.

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1343
  - @brains/contracts@0.2.0-alpha.1343
  - @brains/db@0.2.0-alpha.1343
  - @brains/operation-context@0.2.0-alpha.1343
  - @brains/utils@0.2.0-alpha.1343
  - @brains/job-queue@0.2.0-alpha.1343
  - @brains/messaging-service@0.2.0-alpha.1343

## 0.2.0-alpha.1342

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1342
  - @brains/contracts@0.2.0-alpha.1342
  - @brains/db@0.2.0-alpha.1342
  - @brains/operation-context@0.2.0-alpha.1342
  - @brains/utils@0.2.0-alpha.1342
  - @brains/job-queue@0.2.0-alpha.1342
  - @brains/messaging-service@0.2.0-alpha.1342

## 0.2.0-alpha.1341

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1341
  - @brains/contracts@0.2.0-alpha.1341
  - @brains/db@0.2.0-alpha.1341
  - @brains/operation-context@0.2.0-alpha.1341
  - @brains/utils@0.2.0-alpha.1341
  - @brains/job-queue@0.2.0-alpha.1341
  - @brains/messaging-service@0.2.0-alpha.1341

## 0.2.0-alpha.1340

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1340
  - @brains/contracts@0.2.0-alpha.1340
  - @brains/db@0.2.0-alpha.1340
  - @brains/operation-context@0.2.0-alpha.1340
  - @brains/utils@0.2.0-alpha.1340
  - @brains/job-queue@0.2.0-alpha.1340
  - @brains/messaging-service@0.2.0-alpha.1340

## 0.2.0-alpha.1339

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1339
  - @brains/contracts@0.2.0-alpha.1339
  - @brains/db@0.2.0-alpha.1339
  - @brains/operation-context@0.2.0-alpha.1339
  - @brains/utils@0.2.0-alpha.1339
  - @brains/job-queue@0.2.0-alpha.1339
  - @brains/messaging-service@0.2.0-alpha.1339

## 0.2.0-alpha.1338

### Patch Changes

- [#2212](https://github.com/rizom-ai/brains/pull/2212) [`3c906d3`](https://github.com/rizom-ai/brains/commit/3c906d3552eb6341d9e3a396ee40c56e3d4f5923) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The upgrade that writes `visibility: public` into the files of your public events, decisions and insights now changes nothing else. Each file gains that one line and keeps its quotes, blank lines, comments, time zones, line endings and your own fields as you wrote them. The entries keep their dates, and nothing that follows a changed entry, such as a site build, runs because of it. Before, a file written by hand was written again in the brain's own layout, its entry got a new date, and the change was announced as an edit.

  A file that already said `visibility: public` is left alone. A header written in braces or as JSON takes no added line: its entry stays public, its file stays as written, and **Settings → Sync** in Studio lists it with what to add.

  A header field the brain does not keep, such as `decidedByAliases` on a decision that names nobody under `decidedBy`, now stays in its file. The next export used to remove it, right after the import had said the file is left as written. This holds for every entity type. When the brain has a newer version of the entry, your file is kept as a conflict in the Inbox first, as it already was for text a type has no place for.

- Updated dependencies [[`3c906d3`](https://github.com/rizom-ai/brains/commit/3c906d3552eb6341d9e3a396ee40c56e3d4f5923)]:
  - @brains/utils@0.2.0-alpha.1338
  - @brains/assets@0.2.0-alpha.1338
  - @brains/contracts@0.2.0-alpha.1338
  - @brains/db@0.2.0-alpha.1338
  - @brains/job-queue@0.2.0-alpha.1338
  - @brains/messaging-service@0.2.0-alpha.1338
  - @brains/operation-context@0.2.0-alpha.1338

## 0.2.0-alpha.1337

### Patch Changes

- [#2211](https://github.com/rizom-ai/brains/pull/2211) [`d6a5ff8`](https://github.com/rizom-ai/brains/commit/d6a5ff8dd772eb3ec5dd0567cc4491e17d99966c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A save never drops what was written. Before, a sentence under **Material** in a new guide was answered with "created" and was gone, and so was text in the wrong place in every other type with fixed sections.

  - A paragraph in a list of texts, such as a skill's **Examples** or a style guide's traits, is kept as an item.
  - Any other text a type has no place for refuses the save. The message quotes the text, names the heading it is under and says what that section takes. It is the same in Studio, over the drive, and for an assistant.
  - A synced file with such text stays on disk as its author wrote it, and the sync reports the text. Before, the next export replaced the file without it. When the entry has changed too, the file's text is kept as a conflict in the Inbox. Comments and a title above the sections stay in the file as well, and are not reported.
  - Changing only a field of an entry keeps the text an earlier release stored with it.
  - What the brain writes itself, such as a seminar's turns, is still fitted to the type. A model's stray remark or comment is left out and logged, and the job succeeds.
  - A topic keeps a **Sources** section a person wrote. Only the source lists of old topics are left out.

  Package authors: this also holds for your own types. A write is refused when `encode` leaves out words of the body it was given. Words it moves to the header count as kept. A generation's text is the brain's own and is fitted, unless its result says `bodyWrittenBy: "person"`. `entities.create` and `entities.update` take `bodyWrittenBy: "brain"` for content no person wrote.

- Updated dependencies [[`d6a5ff8`](https://github.com/rizom-ai/brains/commit/d6a5ff8dd772eb3ec5dd0567cc4491e17d99966c)]:
  - @brains/utils@0.2.0-alpha.1337
  - @brains/contracts@0.2.0-alpha.1337
  - @brains/assets@0.2.0-alpha.1337
  - @brains/db@0.2.0-alpha.1337
  - @brains/job-queue@0.2.0-alpha.1337
  - @brains/messaging-service@0.2.0-alpha.1337
  - @brains/operation-context@0.2.0-alpha.1337

## 0.2.0-alpha.1336

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1336
  - @brains/contracts@0.2.0-alpha.1336
  - @brains/db@0.2.0-alpha.1336
  - @brains/operation-context@0.2.0-alpha.1336
  - @brains/utils@0.2.0-alpha.1336
  - @brains/job-queue@0.2.0-alpha.1336
  - @brains/messaging-service@0.2.0-alpha.1336

## 0.2.0-alpha.1335

### Patch Changes

- [#2190](https://github.com/rizom-ai/brains/pull/2190) [`2d489d1`](https://github.com/rizom-ai/brains/commit/2d489d140dcf5a7e165014896bfbaff9df57c73d) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A new event is Restricted until someone opens it, however it is made. Studio's editor, a file put on the drive and an imported file that names no audience made it Public, so it was in the public calendar at `/calendar/public.ics` for anyone. An entity type now says where its new entries start (`defaultVisibility`), and Studio, the drive, the importer and `system_create` all start there.

  Opportunities are always Restricted. Studio leaves out the audience selector, and a request to store an opportunity at another level explains why it was refused. Decisions and insights start Shared, and nobody can make a new one Public.

  Entries you already have keep the audience they have. To find events that became public this way, open **Library → Events** in Studio and set the visibility filter to Public. The files of public events, decisions and insights now say `visibility: public`. The brain adds that line to the files it has when it starts, and the audience stays the same.

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1335
  - @brains/contracts@0.2.0-alpha.1335
  - @brains/db@0.2.0-alpha.1335
  - @brains/operation-context@0.2.0-alpha.1335
  - @brains/utils@0.2.0-alpha.1335
  - @brains/job-queue@0.2.0-alpha.1335
  - @brains/messaging-service@0.2.0-alpha.1335

## 0.2.0-alpha.1334

### Patch Changes

- [#2189](https://github.com/rizom-ai/brains/pull/2189) [`304ea7b`](https://github.com/rizom-ai/brains/commit/304ea7bedb31b8b6152d47628dcd43412e73fe1d) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A picture, PDF, social image or translation that came from an entry is no longer readable by someone who cannot read the entry. Until now an image fetched for a private note was public, with the note's title and the image's address. The PDF of a post stayed downloadable for the team after the post was made private, and so did a picture uploaded into a private note. An entry with an emoji in its id left its translations public.

  These files now follow their entry wherever they are listed, searched, opened or downloaded. A file that came from several entries is readable by anyone who can read one of them. When the entry is made public again, its files are readable again. A group that an entry is kept for can read them too.

  A file of its own, such as a library picture, a logo or a profile picture, keeps its own audience whichever entries show it. A file made from an entry that no longer exists is readable by Admins only.

  PDFs, social images, generated pictures and most fetched images from before this release follow their entry too. Pictures uploaded into an entry and stock photos from before this release keep the audience they have, because the brain did not record where they came from. An Admin can find them in Studio under Library → Images, with the Visibility filter on Public.

- Updated dependencies [[`2fe6fd8`](https://github.com/rizom-ai/brains/commit/2fe6fd8a0ffade0382524023be055b1325f1e768), [`6919c88`](https://github.com/rizom-ai/brains/commit/6919c885131914f44b615586d0f0b46f3dfb2cda)]:
  - @brains/contracts@0.2.0-alpha.1334
  - @brains/utils@0.2.0-alpha.1334
  - @brains/operation-context@0.2.0-alpha.1334
  - @brains/job-queue@0.2.0-alpha.1334
  - @brains/messaging-service@0.2.0-alpha.1334
  - @brains/assets@0.2.0-alpha.1334
  - @brains/db@0.2.0-alpha.1334

## 0.2.0-alpha.1333

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1333
  - @brains/contracts@0.2.0-alpha.1333
  - @brains/db@0.2.0-alpha.1333
  - @brains/operation-context@0.2.0-alpha.1333
  - @brains/utils@0.2.0-alpha.1333
  - @brains/job-queue@0.2.0-alpha.1333
  - @brains/messaging-service@0.2.0-alpha.1333

## 0.2.0-alpha.1332

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1332
  - @brains/contracts@0.2.0-alpha.1332
  - @brains/db@0.2.0-alpha.1332
  - @brains/operation-context@0.2.0-alpha.1332
  - @brains/utils@0.2.0-alpha.1332
  - @brains/job-queue@0.2.0-alpha.1332
  - @brains/messaging-service@0.2.0-alpha.1332

## 0.2.0-alpha.1331

### Patch Changes

- [#2187](https://github.com/rizom-ai/brains/pull/2187) [`3d0feee`](https://github.com/rizom-ai/brains/commit/3d0feee3ccbf26c2e31f19a5a67a9159676bf253) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Importing a file no longer takes out what its author wrote. A note with a header field the brain does not accept, such as `status: done` from Obsidian, keeps its title and that field; where a type would put its own value there instead, the file is left untouched and an issue names the file and the field. An edit no longer changes what the other header values say (`01234` stays `01234`, not `668`) and keeps the comments above them, a header under a blank first line is read, so its `visibility: restricted` counts, and a private or group note keeps the indentation of its first line.
- Updated dependencies [[`3d0feee`](https://github.com/rizom-ai/brains/commit/3d0feee3ccbf26c2e31f19a5a67a9159676bf253)]:
  - @brains/utils@0.2.0-alpha.1331
  - @brains/job-queue@0.2.0-alpha.1331
  - @brains/assets@0.2.0-alpha.1331
  - @brains/contracts@0.2.0-alpha.1331
  - @brains/db@0.2.0-alpha.1331
  - @brains/messaging-service@0.2.0-alpha.1331
  - @brains/operation-context@0.2.0-alpha.1331

## 0.2.0-alpha.1330

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1330
  - @brains/contracts@0.2.0-alpha.1330
  - @brains/db@0.2.0-alpha.1330
  - @brains/operation-context@0.2.0-alpha.1330
  - @brains/utils@0.2.0-alpha.1330
  - @brains/job-queue@0.2.0-alpha.1330
  - @brains/messaging-service@0.2.0-alpha.1330

## 0.2.0-alpha.1329

### Patch Changes

- Updated dependencies [[`4d1b89d`](https://github.com/rizom-ai/brains/commit/4d1b89dcc0a89a1088b561afbb20a8554ddb71ba)]:
  - @brains/contracts@0.2.0-alpha.1329
  - @brains/utils@0.2.0-alpha.1329
  - @brains/operation-context@0.2.0-alpha.1329
  - @brains/job-queue@0.2.0-alpha.1329
  - @brains/messaging-service@0.2.0-alpha.1329
  - @brains/assets@0.2.0-alpha.1329
  - @brains/db@0.2.0-alpha.1329

## 0.2.0-alpha.1328

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1328
  - @brains/contracts@0.2.0-alpha.1328
  - @brains/db@0.2.0-alpha.1328
  - @brains/operation-context@0.2.0-alpha.1328
  - @brains/utils@0.2.0-alpha.1328
  - @brains/job-queue@0.2.0-alpha.1328
  - @brains/messaging-service@0.2.0-alpha.1328

## 0.2.0-alpha.1327

### Patch Changes

- Updated dependencies [[`90e364f`](https://github.com/rizom-ai/brains/commit/90e364f323e6aecf3e1e1720e57646ad4d92dcb5)]:
  - @brains/utils@0.2.0-alpha.1327
  - @brains/contracts@0.2.0-alpha.1327
  - @brains/assets@0.2.0-alpha.1327
  - @brains/db@0.2.0-alpha.1327
  - @brains/job-queue@0.2.0-alpha.1327
  - @brains/messaging-service@0.2.0-alpha.1327
  - @brains/operation-context@0.2.0-alpha.1327

## 0.2.0-alpha.1326

### Patch Changes

- Updated dependencies [[`49c0851`](https://github.com/rizom-ai/brains/commit/49c0851032ecbc048f08aa3975628b7d7dedf709)]:
  - @brains/contracts@0.2.0-alpha.1326
  - @brains/utils@0.2.0-alpha.1326
  - @brains/operation-context@0.2.0-alpha.1326
  - @brains/job-queue@0.2.0-alpha.1326
  - @brains/messaging-service@0.2.0-alpha.1326
  - @brains/assets@0.2.0-alpha.1326
  - @brains/db@0.2.0-alpha.1326

## 0.2.0-alpha.1325

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1325
  - @brains/contracts@0.2.0-alpha.1325
  - @brains/db@0.2.0-alpha.1325
  - @brains/operation-context@0.2.0-alpha.1325
  - @brains/utils@0.2.0-alpha.1325
  - @brains/job-queue@0.2.0-alpha.1325
  - @brains/messaging-service@0.2.0-alpha.1325

## 0.2.0-alpha.1324

### Patch Changes

- [#2182](https://github.com/rizom-ai/brains/pull/2182) [`f99a013`](https://github.com/rizom-ai/brains/commit/f99a0135cf977ec6b1efe80c6f89eda0b086102e) Thanks [@yeehaa123](https://github.com/yeehaa123)! - An entry the brain derives stays as a person left it. Before, a series, skill, SWOT or social post that its owner made private was public again, with new AI text over theirs, as soon as something it is derived from changed. A skill written by hand was overwritten the same way.

  - Once somebody edits a derived entry, or changes who may read it, the brain no longer rewrites it, reopens it or deletes it. An entry made by hand is never rewritten.
  - To have the brain derive such a skill or SWOT again, delete it: a new one comes at the next change it is derived from.
  - A series without public posts is still removed, also when its text was edited, except a private one that was made by hand or still has posts.
  - A topic made private no longer stops the brain from finding new topics.
  - No model is asked for a SWOT or a social post that would not be kept.

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1324
  - @brains/contracts@0.2.0-alpha.1324
  - @brains/db@0.2.0-alpha.1324
  - @brains/operation-context@0.2.0-alpha.1324
  - @brains/utils@0.2.0-alpha.1324
  - @brains/job-queue@0.2.0-alpha.1324
  - @brains/messaging-service@0.2.0-alpha.1324

## 0.2.0-alpha.1323

### Patch Changes

- Updated dependencies [[`01a0985`](https://github.com/rizom-ai/brains/commit/01a0985dcca0b01918c8580e0570ee6055d5594a)]:
  - @brains/utils@0.2.0-alpha.1323
  - @brains/assets@0.2.0-alpha.1323
  - @brains/contracts@0.2.0-alpha.1323
  - @brains/db@0.2.0-alpha.1323
  - @brains/job-queue@0.2.0-alpha.1323
  - @brains/messaging-service@0.2.0-alpha.1323
  - @brains/operation-context@0.2.0-alpha.1323

## 0.2.0-alpha.1322

### Patch Changes

- Updated dependencies [[`4cacfeb`](https://github.com/rizom-ai/brains/commit/4cacfeb94af485d090f28feb1dd3defc75a1796c)]:
  - @brains/contracts@0.2.0-alpha.1322
  - @brains/operation-context@0.2.0-alpha.1322
  - @brains/job-queue@0.2.0-alpha.1322
  - @brains/messaging-service@0.2.0-alpha.1322
  - @brains/assets@0.2.0-alpha.1322
  - @brains/db@0.2.0-alpha.1322
  - @brains/utils@0.2.0-alpha.1322

## 0.2.0-alpha.1321

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1321
  - @brains/contracts@0.2.0-alpha.1321
  - @brains/db@0.2.0-alpha.1321
  - @brains/operation-context@0.2.0-alpha.1321
  - @brains/utils@0.2.0-alpha.1321
  - @brains/job-queue@0.2.0-alpha.1321
  - @brains/messaging-service@0.2.0-alpha.1321

## 0.2.0-alpha.1320

### Patch Changes

- [#2174](https://github.com/rizom-ai/brains/pull/2174) [`60c240f`](https://github.com/rizom-ai/brains/commit/60c240f8b06287ff8020d63e2dac8a04768d5fcc) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Hybrid search computes each eligible document's cosine distance once and fetches document content for the requested page. Keyword and hybrid search share access, publication and history filters.

- [#2174](https://github.com/rizom-ai/brains/pull/2174) [`9985f8d`](https://github.com/rizom-ai/brains/commit/9985f8d4f5610d96407bcda981a32b306a8aead4) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Studio opens Home with less JavaScript. Library, workspace views and the editor load when opened. The browser and the entity service share grouping validation without pulling server dependencies into Studio. A failed panel download offers a reload with a warning about unsaved edits.

- [#2174](https://github.com/rizom-ai/brains/pull/2174) [`82cabaf`](https://github.com/rizom-ai/brains/commit/82cabafa11d9e9f0a01c3d996ec31611e67d7cb3) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Studio looks up topic members through a persistent index and checks their latest votes and visibility before counting and paging. Topic scans use an ID cursor, and popular topics no longer copy the whole member list for each new entry.
- Updated dependencies [[`82cabaf`](https://github.com/rizom-ai/brains/commit/82cabafa11d9e9f0a01c3d996ec31611e67d7cb3), [`9985f8d`](https://github.com/rizom-ai/brains/commit/9985f8d4f5610d96407bcda981a32b306a8aead4)]:
  - @brains/contracts@0.2.0-alpha.1320
  - @brains/operation-context@0.2.0-alpha.1320
  - @brains/job-queue@0.2.0-alpha.1320
  - @brains/messaging-service@0.2.0-alpha.1320
  - @brains/assets@0.2.0-alpha.1320
  - @brains/db@0.2.0-alpha.1320
  - @brains/utils@0.2.0-alpha.1320

## 0.2.0-alpha.1319

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1319
  - @brains/contracts@0.2.0-alpha.1319
  - @brains/db@0.2.0-alpha.1319
  - @brains/operation-context@0.2.0-alpha.1319
  - @brains/utils@0.2.0-alpha.1319
  - @brains/job-queue@0.2.0-alpha.1319
  - @brains/messaging-service@0.2.0-alpha.1319

## 0.2.0-alpha.1318

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1318
  - @brains/contracts@0.2.0-alpha.1318
  - @brains/db@0.2.0-alpha.1318
  - @brains/operation-context@0.2.0-alpha.1318
  - @brains/utils@0.2.0-alpha.1318
  - @brains/job-queue@0.2.0-alpha.1318
  - @brains/messaging-service@0.2.0-alpha.1318

## 0.2.0-alpha.1317

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1317
  - @brains/contracts@0.2.0-alpha.1317
  - @brains/db@0.2.0-alpha.1317
  - @brains/operation-context@0.2.0-alpha.1317
  - @brains/utils@0.2.0-alpha.1317
  - @brains/job-queue@0.2.0-alpha.1317
  - @brains/messaging-service@0.2.0-alpha.1317

## 0.2.0-alpha.1316

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1316
  - @brains/contracts@0.2.0-alpha.1316
  - @brains/db@0.2.0-alpha.1316
  - @brains/operation-context@0.2.0-alpha.1316
  - @brains/utils@0.2.0-alpha.1316
  - @brains/job-queue@0.2.0-alpha.1316
  - @brains/messaging-service@0.2.0-alpha.1316

## 0.2.0-alpha.1315

### Patch Changes

- Updated dependencies [[`dbe53e1`](https://github.com/rizom-ai/brains/commit/dbe53e1299791408fe4fef9c7865b2bb249e0967), [`dbe53e1`](https://github.com/rizom-ai/brains/commit/dbe53e1299791408fe4fef9c7865b2bb249e0967), [`b1e3b74`](https://github.com/rizom-ai/brains/commit/b1e3b74a77c1a1de39275dc2bc25e15484f551f6), [`3d41b1b`](https://github.com/rizom-ai/brains/commit/3d41b1bc4e2dfcde946fb50e47779cbd41af63f4)]:
  - @brains/job-queue@0.2.0-alpha.1315
  - @brains/utils@0.2.0-alpha.1315
  - @brains/assets@0.2.0-alpha.1315
  - @brains/contracts@0.2.0-alpha.1315
  - @brains/db@0.2.0-alpha.1315
  - @brains/messaging-service@0.2.0-alpha.1315
  - @brains/operation-context@0.2.0-alpha.1315

## 0.2.0-alpha.1314

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1314
  - @brains/contracts@0.2.0-alpha.1314
  - @brains/db@0.2.0-alpha.1314
  - @brains/operation-context@0.2.0-alpha.1314
  - @brains/utils@0.2.0-alpha.1314
  - @brains/job-queue@0.2.0-alpha.1314
  - @brains/messaging-service@0.2.0-alpha.1314

## 0.2.0-alpha.1313

### Patch Changes

- Updated dependencies [[`6d7061f`](https://github.com/rizom-ai/brains/commit/6d7061f8be7c784564d94672f662d7e24dd60f9b)]:
  - @brains/contracts@0.2.0-alpha.1313
  - @brains/utils@0.2.0-alpha.1313
  - @brains/operation-context@0.2.0-alpha.1313
  - @brains/job-queue@0.2.0-alpha.1313
  - @brains/messaging-service@0.2.0-alpha.1313
  - @brains/assets@0.2.0-alpha.1313
  - @brains/db@0.2.0-alpha.1313

## 0.2.0-alpha.1312

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1312
  - @brains/contracts@0.2.0-alpha.1312
  - @brains/db@0.2.0-alpha.1312
  - @brains/operation-context@0.2.0-alpha.1312
  - @brains/utils@0.2.0-alpha.1312
  - @brains/job-queue@0.2.0-alpha.1312
  - @brains/messaging-service@0.2.0-alpha.1312

## 0.2.0-alpha.1311

### Patch Changes

- Updated dependencies [[`83d1988`](https://github.com/rizom-ai/brains/commit/83d198857027cb15f0bf7c8dd5bb4e492b35c471)]:
  - @brains/contracts@0.2.0-alpha.1311
  - @brains/operation-context@0.2.0-alpha.1311
  - @brains/job-queue@0.2.0-alpha.1311
  - @brains/messaging-service@0.2.0-alpha.1311
  - @brains/assets@0.2.0-alpha.1311
  - @brains/db@0.2.0-alpha.1311
  - @brains/utils@0.2.0-alpha.1311

## 0.2.0-alpha.1310

### Patch Changes

- Updated dependencies [[`4883bd5`](https://github.com/rizom-ai/brains/commit/4883bd52b121bbce395a25c53772196e601fe549)]:
  - @brains/contracts@0.2.0-alpha.1310
  - @brains/operation-context@0.2.0-alpha.1310
  - @brains/job-queue@0.2.0-alpha.1310
  - @brains/messaging-service@0.2.0-alpha.1310
  - @brains/assets@0.2.0-alpha.1310
  - @brains/db@0.2.0-alpha.1310
  - @brains/utils@0.2.0-alpha.1310

## 0.2.0-alpha.1309

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1309
  - @brains/contracts@0.2.0-alpha.1309
  - @brains/db@0.2.0-alpha.1309
  - @brains/operation-context@0.2.0-alpha.1309
  - @brains/utils@0.2.0-alpha.1309
  - @brains/job-queue@0.2.0-alpha.1309
  - @brains/messaging-service@0.2.0-alpha.1309

## 0.2.0-alpha.1308

### Patch Changes

- Updated dependencies [[`f589503`](https://github.com/rizom-ai/brains/commit/f58950393173b1b89e565fbda95d849191b7e72a)]:
  - @brains/job-queue@0.2.0-alpha.1308
  - @brains/assets@0.2.0-alpha.1308
  - @brains/contracts@0.2.0-alpha.1308
  - @brains/db@0.2.0-alpha.1308
  - @brains/operation-context@0.2.0-alpha.1308
  - @brains/utils@0.2.0-alpha.1308
  - @brains/messaging-service@0.2.0-alpha.1308

## 0.2.0-alpha.1307

### Patch Changes

- [#2155](https://github.com/rizom-ai/brains/pull/2155) [`0b76a80`](https://github.com/rizom-ai/brains/commit/0b76a803cc953060d04506654327b6c482106841) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Studio says when a public note is not on the site. When the brain could not write a note you asked for and you write it yourself, it stays off the site, so nothing you typed is shown to everyone by accident. The note now says so under its title, and how to show it: set Visibility to Shared and save, then to Public and save again. The same goes for refined notes.

  The other lines about an entry, that it is frozen, superseded or read by others too, also stand under its title now. They were below the save bar, partly off the screen.

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1307
  - @brains/contracts@0.2.0-alpha.1307
  - @brains/db@0.2.0-alpha.1307
  - @brains/operation-context@0.2.0-alpha.1307
  - @brains/utils@0.2.0-alpha.1307
  - @brains/job-queue@0.2.0-alpha.1307
  - @brains/messaging-service@0.2.0-alpha.1307

## 0.2.0-alpha.1306

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1306
  - @brains/contracts@0.2.0-alpha.1306
  - @brains/db@0.2.0-alpha.1306
  - @brains/operation-context@0.2.0-alpha.1306
  - @brains/utils@0.2.0-alpha.1306
  - @brains/job-queue@0.2.0-alpha.1306
  - @brains/messaging-service@0.2.0-alpha.1306

## 0.2.0-alpha.1305

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1305
  - @brains/contracts@0.2.0-alpha.1305
  - @brains/db@0.2.0-alpha.1305
  - @brains/operation-context@0.2.0-alpha.1305
  - @brains/utils@0.2.0-alpha.1305
  - @brains/job-queue@0.2.0-alpha.1305
  - @brains/messaging-service@0.2.0-alpha.1305

## 0.2.0-alpha.1304

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1304
  - @brains/contracts@0.2.0-alpha.1304
  - @brains/db@0.2.0-alpha.1304
  - @brains/operation-context@0.2.0-alpha.1304
  - @brains/utils@0.2.0-alpha.1304
  - @brains/job-queue@0.2.0-alpha.1304
  - @brains/messaging-service@0.2.0-alpha.1304

## 0.2.0-alpha.1303

### Patch Changes

- Updated dependencies [[`c712559`](https://github.com/rizom-ai/brains/commit/c7125598aac4b58bbd33fe6da9a620a7ecb16fb1)]:
  - @brains/contracts@0.2.0-alpha.1303
  - @brains/utils@0.2.0-alpha.1303
  - @brains/operation-context@0.2.0-alpha.1303
  - @brains/job-queue@0.2.0-alpha.1303
  - @brains/messaging-service@0.2.0-alpha.1303
  - @brains/assets@0.2.0-alpha.1303
  - @brains/db@0.2.0-alpha.1303

## 0.2.0-alpha.1302

### Patch Changes

- Updated dependencies [[`71cb95b`](https://github.com/rizom-ai/brains/commit/71cb95b9e2ac5a6eccc5fcea46a6cba5fcaed13b)]:
  - @brains/contracts@0.2.0-alpha.1302
  - @brains/operation-context@0.2.0-alpha.1302
  - @brains/job-queue@0.2.0-alpha.1302
  - @brains/messaging-service@0.2.0-alpha.1302
  - @brains/assets@0.2.0-alpha.1302
  - @brains/db@0.2.0-alpha.1302
  - @brains/utils@0.2.0-alpha.1302

## 0.2.0-alpha.1301

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1301
  - @brains/contracts@0.2.0-alpha.1301
  - @brains/db@0.2.0-alpha.1301
  - @brains/operation-context@0.2.0-alpha.1301
  - @brains/utils@0.2.0-alpha.1301
  - @brains/job-queue@0.2.0-alpha.1301
  - @brains/messaging-service@0.2.0-alpha.1301

## 0.2.0-alpha.1300

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1300
  - @brains/contracts@0.2.0-alpha.1300
  - @brains/db@0.2.0-alpha.1300
  - @brains/operation-context@0.2.0-alpha.1300
  - @brains/utils@0.2.0-alpha.1300
  - @brains/job-queue@0.2.0-alpha.1300
  - @brains/messaging-service@0.2.0-alpha.1300

## 0.2.0-alpha.1299

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1299
  - @brains/contracts@0.2.0-alpha.1299
  - @brains/db@0.2.0-alpha.1299
  - @brains/operation-context@0.2.0-alpha.1299
  - @brains/utils@0.2.0-alpha.1299
  - @brains/job-queue@0.2.0-alpha.1299
  - @brains/messaging-service@0.2.0-alpha.1299

## 0.2.0-alpha.1298

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1298
  - @brains/contracts@0.2.0-alpha.1298
  - @brains/db@0.2.0-alpha.1298
  - @brains/operation-context@0.2.0-alpha.1298
  - @brains/utils@0.2.0-alpha.1298
  - @brains/job-queue@0.2.0-alpha.1298
  - @brains/messaging-service@0.2.0-alpha.1298

## 0.2.0-alpha.1297

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1297
  - @brains/contracts@0.2.0-alpha.1297
  - @brains/db@0.2.0-alpha.1297
  - @brains/operation-context@0.2.0-alpha.1297
  - @brains/utils@0.2.0-alpha.1297
  - @brains/job-queue@0.2.0-alpha.1297
  - @brains/messaging-service@0.2.0-alpha.1297

## 0.2.0-alpha.1296

### Patch Changes

- Updated dependencies [[`ac1949a`](https://github.com/rizom-ai/brains/commit/ac1949aa065dd8dd138d0485baf54bc1985b3dea)]:
  - @brains/contracts@0.2.0-alpha.1296
  - @brains/operation-context@0.2.0-alpha.1296
  - @brains/job-queue@0.2.0-alpha.1296
  - @brains/messaging-service@0.2.0-alpha.1296
  - @brains/assets@0.2.0-alpha.1296
  - @brains/db@0.2.0-alpha.1296
  - @brains/utils@0.2.0-alpha.1296

## 0.2.0-alpha.1295

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1295
  - @brains/contracts@0.2.0-alpha.1295
  - @brains/db@0.2.0-alpha.1295
  - @brains/operation-context@0.2.0-alpha.1295
  - @brains/utils@0.2.0-alpha.1295
  - @brains/job-queue@0.2.0-alpha.1295
  - @brains/messaging-service@0.2.0-alpha.1295

## 0.2.0-alpha.1294

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1294
  - @brains/contracts@0.2.0-alpha.1294
  - @brains/db@0.2.0-alpha.1294
  - @brains/operation-context@0.2.0-alpha.1294
  - @brains/utils@0.2.0-alpha.1294
  - @brains/job-queue@0.2.0-alpha.1294
  - @brains/messaging-service@0.2.0-alpha.1294

## 0.2.0-alpha.1293

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1293
  - @brains/contracts@0.2.0-alpha.1293
  - @brains/db@0.2.0-alpha.1293
  - @brains/operation-context@0.2.0-alpha.1293
  - @brains/utils@0.2.0-alpha.1293
  - @brains/job-queue@0.2.0-alpha.1293
  - @brains/messaging-service@0.2.0-alpha.1293

## 0.2.0-alpha.1292

### Patch Changes

- Updated dependencies [[`1de49c2`](https://github.com/rizom-ai/brains/commit/1de49c221bbcbf3472504c9ac41b0c4e52e04164)]:
  - @brains/contracts@0.2.0-alpha.1292
  - @brains/operation-context@0.2.0-alpha.1292
  - @brains/job-queue@0.2.0-alpha.1292
  - @brains/messaging-service@0.2.0-alpha.1292
  - @brains/assets@0.2.0-alpha.1292
  - @brains/db@0.2.0-alpha.1292
  - @brains/utils@0.2.0-alpha.1292

## 0.2.0-alpha.1291

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1291
  - @brains/contracts@0.2.0-alpha.1291
  - @brains/db@0.2.0-alpha.1291
  - @brains/operation-context@0.2.0-alpha.1291
  - @brains/utils@0.2.0-alpha.1291
  - @brains/job-queue@0.2.0-alpha.1291
  - @brains/messaging-service@0.2.0-alpha.1291

## 0.2.0-alpha.1290

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1290
  - @brains/contracts@0.2.0-alpha.1290
  - @brains/db@0.2.0-alpha.1290
  - @brains/operation-context@0.2.0-alpha.1290
  - @brains/utils@0.2.0-alpha.1290
  - @brains/job-queue@0.2.0-alpha.1290
  - @brains/messaging-service@0.2.0-alpha.1290

## 0.2.0-alpha.1289

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1289
  - @brains/contracts@0.2.0-alpha.1289
  - @brains/db@0.2.0-alpha.1289
  - @brains/operation-context@0.2.0-alpha.1289
  - @brains/utils@0.2.0-alpha.1289
  - @brains/job-queue@0.2.0-alpha.1289
  - @brains/messaging-service@0.2.0-alpha.1289

## 0.2.0-alpha.1288

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1288
  - @brains/contracts@0.2.0-alpha.1288
  - @brains/db@0.2.0-alpha.1288
  - @brains/operation-context@0.2.0-alpha.1288
  - @brains/utils@0.2.0-alpha.1288
  - @brains/job-queue@0.2.0-alpha.1288
  - @brains/messaging-service@0.2.0-alpha.1288

## 0.2.0-alpha.1287

### Patch Changes

- [#2117](https://github.com/rizom-ai/brains/pull/2117) [`50aa052`](https://github.com/rizom-ai/brains/commit/50aa0521376485f6407057d279c0eb9193195f6c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Work the brain does in the background no longer passes over what you did meanwhile, or stays unfinished without saying so:

  - A chat message you ask the brain to forget is forgotten in an ordinary reading of the conversation too.
  - A contact set back to discovered in its file can no longer be contacted. Before, its approval stayed. A contact whose entry already says discovered loses a leftover approval when the brain starts; approve it again to contact it.
  - A copy of a peer's entry that you drop while it is being refreshed stays dropped.
  - A peer's new card is applied by the next check when saving it failed.
  - A link you publish or delete while it is being captured stays as you left it. A link that could not be captured now says `failed` instead of `pending`; ask for it again to try again.
  - An entry, image or document whose generation never started is marked failed instead of generating forever, and a good image or document draft stays a draft when a later step fails.
  - You can approve an action for the whole fifteen minutes its request is shown.
  - A guide that comes back to an earlier step checks that step again.
  - A question from another brain is answered once when it is delivered twice, and one that ran out of time stays failed.
  - Declining a captured question from an old Inbox view no longer deletes it when it was published since.

- [#2113](https://github.com/rizom-ai/brains/pull/2113) [`5590e4a`](https://github.com/rizom-ai/brains/commit/5590e4a81d83bd80de4b7d859a66d1edd3079009) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Background work recovers better when something goes wrong halfway.

  - A batch of jobs whose start broke off reports that it failed. Before, its progress could stay open forever.
  - Topics, summaries and other derived entries no longer restart from scratch when the brain checks on them at the moment one finishes.
  - A sync that could not queue all its files stops holding derived entries back at once, instead of after half a minute.
  - The health page shows a derivation that was stopped for repeating itself as soon as it is stopped, not after a restart.
  - A brain that was frozen for over a minute registers its database again when it wakes. If a maintenance command took the database meanwhile, the brain stops instead of writing alongside it.
  - A git process that keeps crashing is restarted after ever longer waits, and after three restarts within an hour the brain exits so its host can restart it whole.
  - Stopping the brain also stops a recurring check that was still waiting to be queued.

- Updated dependencies [[`5590e4a`](https://github.com/rizom-ai/brains/commit/5590e4a81d83bd80de4b7d859a66d1edd3079009)]:
  - @brains/job-queue@0.2.0-alpha.1287
  - @brains/assets@0.2.0-alpha.1287
  - @brains/contracts@0.2.0-alpha.1287
  - @brains/db@0.2.0-alpha.1287
  - @brains/operation-context@0.2.0-alpha.1287
  - @brains/utils@0.2.0-alpha.1287
  - @brains/messaging-service@0.2.0-alpha.1287

## 0.2.0-alpha.1286

### Patch Changes

- [#2109](https://github.com/rizom-ai/brains/pull/2109) [`89ca9a3`](https://github.com/rizom-ai/brains/commit/89ca9a32b6029312f379b8fe18e97a775693a1f1) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Protect separate Studio drafts across tabs and interruptions, check missing save confirmations without repeating writes, and hide entries when access is withdrawn. Undo now catches up with saved work, Library matches accented letters across case, and save and recovery notices are easier to read.
- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1286
  - @brains/contracts@0.2.0-alpha.1286
  - @brains/db@0.2.0-alpha.1286
  - @brains/operation-context@0.2.0-alpha.1286
  - @brains/utils@0.2.0-alpha.1286
  - @brains/job-queue@0.2.0-alpha.1286
  - @brains/messaging-service@0.2.0-alpha.1286

## 0.2.0-alpha.1285

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1285
  - @brains/contracts@0.2.0-alpha.1285
  - @brains/db@0.2.0-alpha.1285
  - @brains/operation-context@0.2.0-alpha.1285
  - @brains/utils@0.2.0-alpha.1285
  - @brains/job-queue@0.2.0-alpha.1285
  - @brains/messaging-service@0.2.0-alpha.1285

## 0.2.0-alpha.1284

### Patch Changes

- Updated dependencies [[`c501c01`](https://github.com/rizom-ai/brains/commit/c501c01f3e7bed44797a0ea54e23b144a3a2fafb)]:
  - @brains/utils@0.2.0-alpha.1284
  - @brains/assets@0.2.0-alpha.1284
  - @brains/contracts@0.2.0-alpha.1284
  - @brains/db@0.2.0-alpha.1284
  - @brains/job-queue@0.2.0-alpha.1284
  - @brains/messaging-service@0.2.0-alpha.1284
  - @brains/operation-context@0.2.0-alpha.1284

## 0.2.0-alpha.1283

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1283
  - @brains/contracts@0.2.0-alpha.1283
  - @brains/db@0.2.0-alpha.1283
  - @brains/operation-context@0.2.0-alpha.1283
  - @brains/utils@0.2.0-alpha.1283
  - @brains/job-queue@0.2.0-alpha.1283
  - @brains/messaging-service@0.2.0-alpha.1283

## 0.2.0-alpha.1282

### Patch Changes

- Updated dependencies [[`d3f2822`](https://github.com/rizom-ai/brains/commit/d3f2822882a16960deb769309fd81e555c1fe812)]:
  - @brains/contracts@0.2.0-alpha.1282
  - @brains/operation-context@0.2.0-alpha.1282
  - @brains/job-queue@0.2.0-alpha.1282
  - @brains/messaging-service@0.2.0-alpha.1282
  - @brains/assets@0.2.0-alpha.1282
  - @brains/db@0.2.0-alpha.1282
  - @brains/utils@0.2.0-alpha.1282

## 0.2.0-alpha.1281

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1281
  - @brains/contracts@0.2.0-alpha.1281
  - @brains/db@0.2.0-alpha.1281
  - @brains/operation-context@0.2.0-alpha.1281
  - @brains/utils@0.2.0-alpha.1281
  - @brains/job-queue@0.2.0-alpha.1281
  - @brains/messaging-service@0.2.0-alpha.1281

## 0.2.0-alpha.1280

### Patch Changes

- Updated dependencies [[`dae4710`](https://github.com/rizom-ai/brains/commit/dae47107f43bea8127ea9c5a7cdfe7059edc0d8c)]:
  - @brains/contracts@0.2.0-alpha.1280
  - @brains/operation-context@0.2.0-alpha.1280
  - @brains/job-queue@0.2.0-alpha.1280
  - @brains/messaging-service@0.2.0-alpha.1280
  - @brains/assets@0.2.0-alpha.1280
  - @brains/db@0.2.0-alpha.1280
  - @brains/utils@0.2.0-alpha.1280

## 0.2.0-alpha.1279

### Patch Changes

- Updated dependencies []:
  - @brains/job-queue@0.2.0-alpha.1279
  - @brains/messaging-service@0.2.0-alpha.1279
  - @brains/assets@0.2.0-alpha.1279
  - @brains/contracts@0.2.0-alpha.1279
  - @brains/db@0.2.0-alpha.1279
  - @brains/operation-context@0.2.0-alpha.1279
  - @brains/utils@0.2.0-alpha.1279

## 0.2.0-alpha.1278

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1278
  - @brains/contracts@0.2.0-alpha.1278
  - @brains/db@0.2.0-alpha.1278
  - @brains/operation-context@0.2.0-alpha.1278
  - @brains/utils@0.2.0-alpha.1278
  - @brains/job-queue@0.2.0-alpha.1278
  - @brains/messaging-service@0.2.0-alpha.1278

## 0.2.0-alpha.1277

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1277
  - @brains/contracts@0.2.0-alpha.1277
  - @brains/db@0.2.0-alpha.1277
  - @brains/operation-context@0.2.0-alpha.1277
  - @brains/utils@0.2.0-alpha.1277
  - @brains/job-queue@0.2.0-alpha.1277
  - @brains/messaging-service@0.2.0-alpha.1277

## 0.2.0-alpha.1276

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1276
  - @brains/contracts@0.2.0-alpha.1276
  - @brains/db@0.2.0-alpha.1276
  - @brains/operation-context@0.2.0-alpha.1276
  - @brains/utils@0.2.0-alpha.1276
  - @brains/job-queue@0.2.0-alpha.1276
  - @brains/messaging-service@0.2.0-alpha.1276

## 0.2.0-alpha.1275

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1275
  - @brains/contracts@0.2.0-alpha.1275
  - @brains/db@0.2.0-alpha.1275
  - @brains/operation-context@0.2.0-alpha.1275
  - @brains/utils@0.2.0-alpha.1275
  - @brains/job-queue@0.2.0-alpha.1275
  - @brains/messaging-service@0.2.0-alpha.1275

## 0.2.0-alpha.1274

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1274
  - @brains/contracts@0.2.0-alpha.1274
  - @brains/db@0.2.0-alpha.1274
  - @brains/operation-context@0.2.0-alpha.1274
  - @brains/utils@0.2.0-alpha.1274
  - @brains/job-queue@0.2.0-alpha.1274
  - @brains/messaging-service@0.2.0-alpha.1274

## 0.2.0-alpha.1273

### Patch Changes

- Updated dependencies [[`01914a6`](https://github.com/rizom-ai/brains/commit/01914a6b14396b94c8421a632471cc5c2414d741)]:
  - @brains/contracts@0.2.0-alpha.1273
  - @brains/operation-context@0.2.0-alpha.1273
  - @brains/job-queue@0.2.0-alpha.1273
  - @brains/messaging-service@0.2.0-alpha.1273
  - @brains/assets@0.2.0-alpha.1273
  - @brains/db@0.2.0-alpha.1273
  - @brains/utils@0.2.0-alpha.1273

## 0.2.0-alpha.1272

### Patch Changes

- [#2078](https://github.com/rizom-ai/brains/pull/2078) [`3238f9e`](https://github.com/rizom-ai/brains/commit/3238f9ea8195218d8c68476f7a409e9edd0ae918) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Studio Cleanup and automatic cleanup now keep an older generated file or empty failed attempt if a saved chat or active job starts using it after review but before deletion. Private messages and job details stay private.
- Updated dependencies [[`3238f9e`](https://github.com/rizom-ai/brains/commit/3238f9ea8195218d8c68476f7a409e9edd0ae918)]:
  - @brains/job-queue@0.2.0-alpha.1272
  - @brains/db@0.2.0-alpha.1272
  - @brains/assets@0.2.0-alpha.1272
  - @brains/contracts@0.2.0-alpha.1272
  - @brains/operation-context@0.2.0-alpha.1272
  - @brains/utils@0.2.0-alpha.1272
  - @brains/messaging-service@0.2.0-alpha.1272

## 0.2.0-alpha.1271

### Patch Changes

- Updated dependencies [[`5fab596`](https://github.com/rizom-ai/brains/commit/5fab596504979290360ac4f17f8cc21118beea8a), [`38fb9c8`](https://github.com/rizom-ai/brains/commit/38fb9c871d0f5462c6da10dfaee828c4bce47cb3)]:
  - @brains/contracts@0.2.0-alpha.1271
  - @brains/utils@0.2.0-alpha.1271
  - @brains/operation-context@0.2.0-alpha.1271
  - @brains/job-queue@0.2.0-alpha.1271
  - @brains/messaging-service@0.2.0-alpha.1271
  - @brains/assets@0.2.0-alpha.1271
  - @brains/db@0.2.0-alpha.1271

## 0.2.0-alpha.1270

### Patch Changes

- [#2075](https://github.com/rizom-ai/brains/pull/2075) [`4f6d4ca`](https://github.com/rizom-ai/brains/commit/4f6d4ca25808d292818f755a64e71070fd103755) Thanks [@yeehaa123](https://github.com/yeehaa123)! - In Studio Cleanup, **See where used** now lets admins show more than five readable references per file. Drafts on later pages have the same attachment review as the first five. Loading more keeps earlier entries and selections in place.
- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1270
  - @brains/contracts@0.2.0-alpha.1270
  - @brains/db@0.2.0-alpha.1270
  - @brains/operation-context@0.2.0-alpha.1270
  - @brains/utils@0.2.0-alpha.1270
  - @brains/job-queue@0.2.0-alpha.1270
  - @brains/messaging-service@0.2.0-alpha.1270

## 0.2.0-alpha.1269

### Patch Changes

- Updated dependencies [[`2ead0d0`](https://github.com/rizom-ai/brains/commit/2ead0d024242effe14bad40ce68f3263f81f5b20)]:
  - @brains/contracts@0.2.0-alpha.1269
  - @brains/operation-context@0.2.0-alpha.1269
  - @brains/job-queue@0.2.0-alpha.1269
  - @brains/messaging-service@0.2.0-alpha.1269
  - @brains/assets@0.2.0-alpha.1269
  - @brains/db@0.2.0-alpha.1269
  - @brains/utils@0.2.0-alpha.1269

## 0.2.0-alpha.1268

### Patch Changes

- [#2067](https://github.com/rizom-ai/brains/pull/2067) [`1930b86`](https://github.com/rizom-ai/brains/commit/1930b868b0775ad18ef17321408e0c6e026b34d0) Thanks [@yeehaa123](https://github.com/yeehaa123)! - In Studio → Brain → Upkeep → Cleanup, admins can compare an older attachment with a newer copy and confirm the change for one social post draft. Both files stay. Published posts and other references are untouched. If the draft or either file changes, review them again.
- Updated dependencies [[`1930b86`](https://github.com/rizom-ai/brains/commit/1930b868b0775ad18ef17321408e0c6e026b34d0)]:
  - @brains/contracts@0.2.0-alpha.1268
  - @brains/operation-context@0.2.0-alpha.1268
  - @brains/job-queue@0.2.0-alpha.1268
  - @brains/messaging-service@0.2.0-alpha.1268
  - @brains/assets@0.2.0-alpha.1268
  - @brains/db@0.2.0-alpha.1268
  - @brains/utils@0.2.0-alpha.1268

## 0.2.0-alpha.1267

### Patch Changes

- [#2069](https://github.com/rizom-ai/brains/pull/2069) [`8c5c688`](https://github.com/rizom-ai/brains/commit/8c5c688a2675fb5bdc134175da030e0e088126f9) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Tasks also shows the next step of each opportunity you pursue, under To do, to whoever may read that opportunity; choosing it opens the opportunity. A project started from an opportunity no longer gets that step a second time as a task. Home counts a blocked task once: for whoever has an Inbox it is in the Inbox line, which now says what it holds. An entity type can declare `nextStep` to have its entries' next steps shown in Tasks, and a dashboard widget can name the Inbox source that holds what it counts with `attentionInInbox`.

  The `globalShortcut` setting of a Studio workspace is gone, with the row of buttons on Home and Projects it filled; the menu leads to the same pages.

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1267
  - @brains/contracts@0.2.0-alpha.1267
  - @brains/db@0.2.0-alpha.1267
  - @brains/operation-context@0.2.0-alpha.1267
  - @brains/utils@0.2.0-alpha.1267
  - @brains/job-queue@0.2.0-alpha.1267
  - @brains/messaging-service@0.2.0-alpha.1267

## 0.2.0-alpha.1266

### Patch Changes

- Updated dependencies [[`48feaed`](https://github.com/rizom-ai/brains/commit/48feaed2260a46a3cda68e48af26f0d0cb110226)]:
  - @brains/contracts@0.2.0-alpha.1266
  - @brains/utils@0.2.0-alpha.1266
  - @brains/operation-context@0.2.0-alpha.1266
  - @brains/job-queue@0.2.0-alpha.1266
  - @brains/messaging-service@0.2.0-alpha.1266
  - @brains/assets@0.2.0-alpha.1266
  - @brains/db@0.2.0-alpha.1266

## 0.2.0-alpha.1265

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1265
  - @brains/contracts@0.2.0-alpha.1265
  - @brains/db@0.2.0-alpha.1265
  - @brains/operation-context@0.2.0-alpha.1265
  - @brains/utils@0.2.0-alpha.1265
  - @brains/job-queue@0.2.0-alpha.1265
  - @brains/messaging-service@0.2.0-alpha.1265

## 0.2.0-alpha.1264

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1264
  - @brains/contracts@0.2.0-alpha.1264
  - @brains/db@0.2.0-alpha.1264
  - @brains/operation-context@0.2.0-alpha.1264
  - @brains/utils@0.2.0-alpha.1264
  - @brains/job-queue@0.2.0-alpha.1264
  - @brains/messaging-service@0.2.0-alpha.1264

## 0.2.0-alpha.1263

### Patch Changes

- [#2062](https://github.com/rizom-ai/brains/pull/2062) [`a9d90a1`](https://github.com/rizom-ai/brains/commit/a9d90a165e2febf39c750ad97b3cfa6ed11b0fb6) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The Calendar shows everything that has a day. Next to events you now see when cards and assignments are due, the deadlines and decision days of opportunities, and the targets of milestones, each marked when it is overdue. Choose one to open it on its own page. **Month** and **List** are two ways to see the same days, and you can show everything, only events or only deadlines. A project's Calendar shows the same for that project.

  You see a deadline when you may read its entry, and a card kept for a group shows to that group only. Deadlines never go to calendars outside the brain.

  A month shows whole titles where there is room, and a full day opens in place. The list can go to another month.

  A plugin's type of entry can put its own dates on the Calendar with `dates`.

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1263
  - @brains/contracts@0.2.0-alpha.1263
  - @brains/db@0.2.0-alpha.1263
  - @brains/operation-context@0.2.0-alpha.1263
  - @brains/utils@0.2.0-alpha.1263
  - @brains/job-queue@0.2.0-alpha.1263
  - @brains/messaging-service@0.2.0-alpha.1263

## 0.2.0-alpha.1262

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1262
  - @brains/contracts@0.2.0-alpha.1262
  - @brains/db@0.2.0-alpha.1262
  - @brains/operation-context@0.2.0-alpha.1262
  - @brains/utils@0.2.0-alpha.1262
  - @brains/job-queue@0.2.0-alpha.1262
  - @brains/messaging-service@0.2.0-alpha.1262

## 0.2.0-alpha.1261

### Patch Changes

- Updated dependencies [[`6337b44`](https://github.com/rizom-ai/brains/commit/6337b441292c78843f4bbf587b24e483fbd5178c)]:
  - @brains/utils@0.2.0-alpha.1261
  - @brains/assets@0.2.0-alpha.1261
  - @brains/contracts@0.2.0-alpha.1261
  - @brains/db@0.2.0-alpha.1261
  - @brains/job-queue@0.2.0-alpha.1261
  - @brains/messaging-service@0.2.0-alpha.1261
  - @brains/operation-context@0.2.0-alpha.1261

## 0.2.0-alpha.1260

### Patch Changes

- Updated dependencies [[`cfeac43`](https://github.com/rizom-ai/brains/commit/cfeac436d4cf4c4d0f76afa8deccc2a80ddd81c8)]:
  - @brains/contracts@0.2.0-alpha.1260
  - @brains/job-queue@0.2.0-alpha.1260
  - @brains/operation-context@0.2.0-alpha.1260
  - @brains/messaging-service@0.2.0-alpha.1260
  - @brains/assets@0.2.0-alpha.1260
  - @brains/db@0.2.0-alpha.1260
  - @brains/utils@0.2.0-alpha.1260

## 0.2.0-alpha.1259

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1259
  - @brains/contracts@0.2.0-alpha.1259
  - @brains/db@0.2.0-alpha.1259
  - @brains/operation-context@0.2.0-alpha.1259
  - @brains/utils@0.2.0-alpha.1259
  - @brains/job-queue@0.2.0-alpha.1259
  - @brains/messaging-service@0.2.0-alpha.1259

## 0.2.0-alpha.1258

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1258
  - @brains/contracts@0.2.0-alpha.1258
  - @brains/db@0.2.0-alpha.1258
  - @brains/operation-context@0.2.0-alpha.1258
  - @brains/utils@0.2.0-alpha.1258
  - @brains/job-queue@0.2.0-alpha.1258
  - @brains/messaging-service@0.2.0-alpha.1258

## 0.2.0-alpha.1257

### Patch Changes

- Updated dependencies [[`243a4e0`](https://github.com/rizom-ai/brains/commit/243a4e0a2648ded52e107c97d03df4512b2b5a13)]:
  - @brains/contracts@0.2.0-alpha.1257
  - @brains/operation-context@0.2.0-alpha.1257
  - @brains/job-queue@0.2.0-alpha.1257
  - @brains/messaging-service@0.2.0-alpha.1257
  - @brains/assets@0.2.0-alpha.1257
  - @brains/db@0.2.0-alpha.1257
  - @brains/utils@0.2.0-alpha.1257

## 0.2.0-alpha.1256

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1256
  - @brains/contracts@0.2.0-alpha.1256
  - @brains/db@0.2.0-alpha.1256
  - @brains/operation-context@0.2.0-alpha.1256
  - @brains/utils@0.2.0-alpha.1256
  - @brains/job-queue@0.2.0-alpha.1256
  - @brains/messaging-service@0.2.0-alpha.1256

## 0.2.0-alpha.1255

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1255
  - @brains/contracts@0.2.0-alpha.1255
  - @brains/db@0.2.0-alpha.1255
  - @brains/operation-context@0.2.0-alpha.1255
  - @brains/utils@0.2.0-alpha.1255
  - @brains/job-queue@0.2.0-alpha.1255
  - @brains/messaging-service@0.2.0-alpha.1255

## 0.2.0-alpha.1254

### Patch Changes

- [#2052](https://github.com/rizom-ai/brains/pull/2052) [`73cd91a`](https://github.com/rizom-ai/brains/commit/73cd91a4e108e1e8e2c5cff5a6dee1029e7a0713) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Browse a project's action items and opportunities in the Library without losing the project when switching views. Open a card on its project Board to act on it, then return to the same selection. Unavailable project links no longer open an unfiltered Board.
- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1254
  - @brains/contracts@0.2.0-alpha.1254
  - @brains/db@0.2.0-alpha.1254
  - @brains/operation-context@0.2.0-alpha.1254
  - @brains/utils@0.2.0-alpha.1254
  - @brains/job-queue@0.2.0-alpha.1254
  - @brains/messaging-service@0.2.0-alpha.1254

## 0.2.0-alpha.1253

### Patch Changes

- Updated dependencies [[`d841daf`](https://github.com/rizom-ai/brains/commit/d841dafd75d5d2fbb69c5abb770778531a271277)]:
  - @brains/contracts@0.2.0-alpha.1253
  - @brains/operation-context@0.2.0-alpha.1253
  - @brains/job-queue@0.2.0-alpha.1253
  - @brains/messaging-service@0.2.0-alpha.1253
  - @brains/assets@0.2.0-alpha.1253
  - @brains/db@0.2.0-alpha.1253
  - @brains/utils@0.2.0-alpha.1253

## 0.2.0-alpha.1252

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1252
  - @brains/contracts@0.2.0-alpha.1252
  - @brains/db@0.2.0-alpha.1252
  - @brains/operation-context@0.2.0-alpha.1252
  - @brains/utils@0.2.0-alpha.1252
  - @brains/job-queue@0.2.0-alpha.1252
  - @brains/messaging-service@0.2.0-alpha.1252

## 0.2.0-alpha.1251

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1251
  - @brains/contracts@0.2.0-alpha.1251
  - @brains/db@0.2.0-alpha.1251
  - @brains/operation-context@0.2.0-alpha.1251
  - @brains/utils@0.2.0-alpha.1251
  - @brains/job-queue@0.2.0-alpha.1251
  - @brains/messaging-service@0.2.0-alpha.1251

## 0.2.0-alpha.1250

### Patch Changes

- Updated dependencies [[`2b6b5e0`](https://github.com/rizom-ai/brains/commit/2b6b5e022d4f2d47862c78a1b19f5dee095f3540)]:
  - @brains/contracts@0.2.0-alpha.1250
  - @brains/operation-context@0.2.0-alpha.1250
  - @brains/job-queue@0.2.0-alpha.1250
  - @brains/messaging-service@0.2.0-alpha.1250
  - @brains/assets@0.2.0-alpha.1250
  - @brains/db@0.2.0-alpha.1250
  - @brains/utils@0.2.0-alpha.1250

## 0.2.0-alpha.1249

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.1249
  - @brains/operation-context@0.2.0-alpha.1249
  - @brains/job-queue@0.2.0-alpha.1249
  - @brains/messaging-service@0.2.0-alpha.1249
  - @brains/assets@0.2.0-alpha.1249
  - @brains/db@0.2.0-alpha.1249
  - @brains/utils@0.2.0-alpha.1249

## 0.2.0-alpha.1248

### Patch Changes

- Updated dependencies [[`e15463e`](https://github.com/rizom-ai/brains/commit/e15463eebf0c6ab220ba76f1ca5b7c1bb1eadf22)]:
  - @brains/job-queue@0.2.0-alpha.1248
  - @brains/assets@0.2.0-alpha.1248
  - @brains/contracts@0.2.0-alpha.1248
  - @brains/db@0.2.0-alpha.1248
  - @brains/operation-context@0.2.0-alpha.1248
  - @brains/utils@0.2.0-alpha.1248
  - @brains/messaging-service@0.2.0-alpha.1248

## 0.2.0-alpha.1247

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1247
  - @brains/contracts@0.2.0-alpha.1247
  - @brains/db@0.2.0-alpha.1247
  - @brains/operation-context@0.2.0-alpha.1247
  - @brains/utils@0.2.0-alpha.1247
  - @brains/job-queue@0.2.0-alpha.1247
  - @brains/messaging-service@0.2.0-alpha.1247

## 0.2.0-alpha.1246

### Patch Changes

- [#2044](https://github.com/rizom-ai/brains/pull/2044) [`1a97837`](https://github.com/rizom-ai/brains/commit/1a97837a0b77c861bd998974f5cbdd6bc3d157c3) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Admins can compare older generated files in Studio → Brain → Operations → Cleanup, confirm removal of selected unused copies and see why other files are kept. Cleanup rechecks each file before removal and leaves draft and published links alone.

  Remove verified empty generation attempts without waiting 30 days, or retry eligible recent Studio refinements after a fresh confirmation. Saved history and submitted work no longer appear in Cleanup.

- Updated dependencies [[`1a97837`](https://github.com/rizom-ai/brains/commit/1a97837a0b77c861bd998974f5cbdd6bc3d157c3)]:
  - @brains/contracts@0.2.0-alpha.1246
  - @brains/job-queue@0.2.0-alpha.1246
  - @brains/operation-context@0.2.0-alpha.1246
  - @brains/messaging-service@0.2.0-alpha.1246
  - @brains/assets@0.2.0-alpha.1246
  - @brains/db@0.2.0-alpha.1246
  - @brains/utils@0.2.0-alpha.1246

## 0.2.0-alpha.1245

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1245
  - @brains/contracts@0.2.0-alpha.1245
  - @brains/db@0.2.0-alpha.1245
  - @brains/operation-context@0.2.0-alpha.1245
  - @brains/utils@0.2.0-alpha.1245
  - @brains/job-queue@0.2.0-alpha.1245
  - @brains/messaging-service@0.2.0-alpha.1245

## 0.2.0-alpha.1244

### Patch Changes

- Updated dependencies [[`a305067`](https://github.com/rizom-ai/brains/commit/a3050675012185e7a9f93b1a8400903337c80a33)]:
  - @brains/utils@0.2.0-alpha.1244
  - @brains/assets@0.2.0-alpha.1244
  - @brains/contracts@0.2.0-alpha.1244
  - @brains/db@0.2.0-alpha.1244
  - @brains/job-queue@0.2.0-alpha.1244
  - @brains/messaging-service@0.2.0-alpha.1244
  - @brains/operation-context@0.2.0-alpha.1244

## 0.2.0-alpha.1243

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1243
  - @brains/contracts@0.2.0-alpha.1243
  - @brains/db@0.2.0-alpha.1243
  - @brains/operation-context@0.2.0-alpha.1243
  - @brains/utils@0.2.0-alpha.1243
  - @brains/job-queue@0.2.0-alpha.1243
  - @brains/messaging-service@0.2.0-alpha.1243

## 0.2.0-alpha.1242

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1242
  - @brains/contracts@0.2.0-alpha.1242
  - @brains/db@0.2.0-alpha.1242
  - @brains/operation-context@0.2.0-alpha.1242
  - @brains/utils@0.2.0-alpha.1242
  - @brains/job-queue@0.2.0-alpha.1242
  - @brains/messaging-service@0.2.0-alpha.1242

## 0.2.0-alpha.1241

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1241
  - @brains/contracts@0.2.0-alpha.1241
  - @brains/db@0.2.0-alpha.1241
  - @brains/operation-context@0.2.0-alpha.1241
  - @brains/utils@0.2.0-alpha.1241
  - @brains/job-queue@0.2.0-alpha.1241
  - @brains/messaging-service@0.2.0-alpha.1241

## 0.2.0-alpha.1240

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1240
  - @brains/contracts@0.2.0-alpha.1240
  - @brains/db@0.2.0-alpha.1240
  - @brains/operation-context@0.2.0-alpha.1240
  - @brains/utils@0.2.0-alpha.1240
  - @brains/job-queue@0.2.0-alpha.1240
  - @brains/messaging-service@0.2.0-alpha.1240

## 0.2.0-alpha.1239

### Patch Changes

- Updated dependencies [[`cbd4d5a`](https://github.com/rizom-ai/brains/commit/cbd4d5a0952fe53e34b12e1fac46843106495f4f)]:
  - @brains/job-queue@0.2.0-alpha.1239
  - @brains/utils@0.2.0-alpha.1239
  - @brains/assets@0.2.0-alpha.1239
  - @brains/contracts@0.2.0-alpha.1239
  - @brains/db@0.2.0-alpha.1239
  - @brains/messaging-service@0.2.0-alpha.1239
  - @brains/operation-context@0.2.0-alpha.1239

## 0.2.0-alpha.1238

### Patch Changes

- Updated dependencies [[`3d25131`](https://github.com/rizom-ai/brains/commit/3d25131b83074cf4707c304b8d4b7e68870234a3)]:
  - @brains/utils@0.2.0-alpha.1238
  - @brains/assets@0.2.0-alpha.1238
  - @brains/contracts@0.2.0-alpha.1238
  - @brains/db@0.2.0-alpha.1238
  - @brains/job-queue@0.2.0-alpha.1238
  - @brains/messaging-service@0.2.0-alpha.1238
  - @brains/operation-context@0.2.0-alpha.1238

## 0.2.0-alpha.1237

### Patch Changes

- [#2021](https://github.com/rizom-ai/brains/pull/2021) [`a150aa4`](https://github.com/rizom-ai/brains/commit/a150aa4a29a3b76193ad691e29ea8d5b99a8e348) Thanks [@yeehaa123](https://github.com/yeehaa123)! - An entry the brain writes from what another brain shared now stays in this brain. This protection follows what the brain reads and writes; it is not a guarantee about text. It covers an entry created, changed or generated after reading a shared copy, a peer's text or a peer's answer, one written from such an entry, a comment or a lost edit that quotes one, and an answer put into an entry from Studio's Ask panel. A write that only sets a link, a flag or a status marks nothing, so a post keeps its place on the site when its cover is made or it is published. Your own people read it as before; other brains, public pages, feeds, published posts and topics do not get it, whatever its visibility. The entry names the brains it came from in its `fromBrains` header, Studio shows them, and an admin can choose Allow sharing for that entry, which the audit log records. Before a public entry would leave the site for this, the approval says so and names the brains; a direct tool call is refused until it passes `keepHere`. Nothing else takes a public entry off the site: a job, a file saved from a drive or any other write that would is refused, writes nothing and says why. Studio and the Inbox ask an Admin before a lost edit that would is applied, and a FAQ kept here is not merged into a public one that asks the same. A site build warns about a section text it leaves out. The brain's own profile, character and site details cannot be written from another brain's content. A tool result that used such content names the brains, and an outside assistant passes them on as `writtenFrom`, which takes contacts of this brain only and needs an Admin on an entry that is public already. Not covered: text a person types or pastes, an answer the brain repeats after the last read has left the conversation's 50 messages, titles, and what a question to another brain says. Entries written before this update are not marked.
- Updated dependencies [[`a150aa4`](https://github.com/rizom-ai/brains/commit/a150aa4a29a3b76193ad691e29ea8d5b99a8e348)]:
  - @brains/contracts@0.2.0-alpha.1237
  - @brains/job-queue@0.2.0-alpha.1237
  - @brains/messaging-service@0.2.0-alpha.1237
  - @brains/operation-context@0.2.0-alpha.1237
  - @brains/assets@0.2.0-alpha.1237
  - @brains/db@0.2.0-alpha.1237
  - @brains/utils@0.2.0-alpha.1237

## 0.2.0-alpha.1236

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1236
  - @brains/contracts@0.2.0-alpha.1236
  - @brains/db@0.2.0-alpha.1236
  - @brains/utils@0.2.0-alpha.1236
  - @brains/job-queue@0.2.0-alpha.1236
  - @brains/messaging-service@0.2.0-alpha.1236

## 0.2.0-alpha.1235

### Patch Changes

- Updated dependencies [[`2897cec`](https://github.com/rizom-ai/brains/commit/2897cec266fa6c849ebbbf5cd258bac26e6cd799)]:
  - @brains/contracts@0.2.0-alpha.1235
  - @brains/job-queue@0.2.0-alpha.1235
  - @brains/messaging-service@0.2.0-alpha.1235
  - @brains/assets@0.2.0-alpha.1235
  - @brains/db@0.2.0-alpha.1235
  - @brains/utils@0.2.0-alpha.1235

## 0.2.0-alpha.1234

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1234
  - @brains/contracts@0.2.0-alpha.1234
  - @brains/db@0.2.0-alpha.1234
  - @brains/utils@0.2.0-alpha.1234
  - @brains/job-queue@0.2.0-alpha.1234
  - @brains/messaging-service@0.2.0-alpha.1234

## 0.2.0-alpha.1233

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1233
  - @brains/contracts@0.2.0-alpha.1233
  - @brains/db@0.2.0-alpha.1233
  - @brains/utils@0.2.0-alpha.1233
  - @brains/job-queue@0.2.0-alpha.1233
  - @brains/messaging-service@0.2.0-alpha.1233

## 0.2.0-alpha.1232

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1232
  - @brains/contracts@0.2.0-alpha.1232
  - @brains/db@0.2.0-alpha.1232
  - @brains/utils@0.2.0-alpha.1232
  - @brains/job-queue@0.2.0-alpha.1232
  - @brains/messaging-service@0.2.0-alpha.1232

## 0.2.0-alpha.1231

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1231
  - @brains/contracts@0.2.0-alpha.1231
  - @brains/db@0.2.0-alpha.1231
  - @brains/utils@0.2.0-alpha.1231
  - @brains/job-queue@0.2.0-alpha.1231
  - @brains/messaging-service@0.2.0-alpha.1231

## 0.2.0-alpha.1230

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1230
  - @brains/contracts@0.2.0-alpha.1230
  - @brains/db@0.2.0-alpha.1230
  - @brains/utils@0.2.0-alpha.1230
  - @brains/job-queue@0.2.0-alpha.1230
  - @brains/messaging-service@0.2.0-alpha.1230

## 0.2.0-alpha.1229

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1229
  - @brains/contracts@0.2.0-alpha.1229
  - @brains/db@0.2.0-alpha.1229
  - @brains/utils@0.2.0-alpha.1229
  - @brains/job-queue@0.2.0-alpha.1229
  - @brains/messaging-service@0.2.0-alpha.1229

## 0.2.0-alpha.1228

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1228
  - @brains/contracts@0.2.0-alpha.1228
  - @brains/db@0.2.0-alpha.1228
  - @brains/utils@0.2.0-alpha.1228
  - @brains/job-queue@0.2.0-alpha.1228
  - @brains/messaging-service@0.2.0-alpha.1228

## 0.2.0-alpha.1227

### Patch Changes

- [#2011](https://github.com/rizom-ai/brains/pull/2011) [`3554ee1`](https://github.com/rizom-ai/brains/commit/3554ee11a4d77ce51548dec37c2b3ecf9018ebce) Thanks [@yeehaa123](https://github.com/yeehaa123)! - What another brain shared with this one no longer reaches a third brain through channel memory. When the brain answers in a chat space from a copy of another brain's entry, that answer and the ones among the next 50 messages of the conversation are left out when decisions, insights and action items are picked up. What people wrote themselves is picked up as before. Answers given before this update are not marked.
- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1227
  - @brains/contracts@0.2.0-alpha.1227
  - @brains/db@0.2.0-alpha.1227
  - @brains/utils@0.2.0-alpha.1227
  - @brains/job-queue@0.2.0-alpha.1227
  - @brains/messaging-service@0.2.0-alpha.1227

## 0.2.0-alpha.1226

### Patch Changes

- [#2019](https://github.com/rizom-ai/brains/pull/2019) [`d673e7f`](https://github.com/rizom-ai/brains/commit/d673e7fe641893df0f50567fd75d3a0dbf92f40a) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Someone with a Public account who is in a people group, such as an advisor or a partner, now reads the records kept for that group when they ask the brain over MCP or in a direct message, beside what is public. What is shared with everyone invited in stays out of their reach, and nothing changes for a Public account in no group or a visitor. Rights a brain grants a group through `permissions.groupActions` now hold for such a member too; without them they only read. Studio's editor, Studio Chat and the drive still need a Trusted account.
- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1226
  - @brains/contracts@0.2.0-alpha.1226
  - @brains/db@0.2.0-alpha.1226
  - @brains/utils@0.2.0-alpha.1226
  - @brains/job-queue@0.2.0-alpha.1226
  - @brains/messaging-service@0.2.0-alpha.1226

## 0.2.0-alpha.1225

### Patch Changes

- [#2020](https://github.com/rizom-ai/brains/pull/2020) [`e934570`](https://github.com/rizom-ai/brains/commit/e93457061fed259f8256bf2a77e065b171c1d3f0) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Who carries a project, and who asked to, now changes only through the carrier actions: asking, and an Admin's decision. Before, a Trusted member could name themselves by saving the brief on the drive. Any other save keeps the carrier as it was, and a new brief made on the drive has none. The brief's file in the content folder still holds the carrier, so a brain restored from its files keeps it, and an operator who edits that file still changes it.

  A member of a group can take a Board card that is kept for their group, from the project's page. The Board now lists, opens and counts such a card for them too, and lets them move it, plan it, write a note on it and change its project if they may edit cards. Nobody outside the group sees or counts it, and the assistant's Board tools leave it out. Take, and asking to carry a project, now need the right to edit cards or projects, by role or through a group, and are shown only to people who have it.

  On a project's page, a card added with **Review as card** appears at once. **Review as card** is offered only where the card can be linked: for an active decision shared with the team, on a Board whose cards are shared. A card assigned to someone without an account counts as theirs, not as unclaimed or to take.

  On the Board, a project's Done count is every finished card rather than at most 20, the project's counts and blocked cards stay those of the whole project while **Assigned to me** is on, and an empty Done column no longer speaks of the last 14 days. A card whose title is too long for its heading keeps the whole title in its text.

- [#2020](https://github.com/rizom-ai/brains/pull/2020) [`a9d457e`](https://github.com/rizom-ai/brains/commit/a9d457e472a1bf1eb62de518983cf9815ac7beaa) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Guides and reviews in chat:

  - With a review paused, another guide in the same chat now moves on when you save what it asked for, and Studio shows that guide's progress again. Before, the save could count for the review instead, and the guide stayed stuck.
  - Asked for in a shared chat or channel, a review now says that it needs a private chat. Before, it reported that it had started and could never finish.
  - When you edit a guide while it is running, its status now says that the guide changed, and starting it again begins fresh with the edited version. Before, the old run stayed open and could not be completed.
  - A short answer to the brain's own question, such as "Two hours", now lets a review finish, and "Yes" to "Shall I run it again?" starts a new one. The checks before a Board note, a card move (also from the Inbox) and an expected decision date read what the brain said just before too, so "Yes" to such an offer counts there as well. Approvals are unchanged.
  - After a repeat review that you closed halfway, the next one again shows what changed since the last completed review.
  - In a chat that others can read, a guide written for admins no longer appears in their answers, and their questions no longer complete it.

- Updated dependencies [[`e934570`](https://github.com/rizom-ai/brains/commit/e93457061fed259f8256bf2a77e065b171c1d3f0), [`a9d457e`](https://github.com/rizom-ai/brains/commit/a9d457e472a1bf1eb62de518983cf9815ac7beaa), [`3ee6d24`](https://github.com/rizom-ai/brains/commit/3ee6d24d506ea81520f6337481157659bde7c903)]:
  - @brains/contracts@0.2.0-alpha.1225
  - @brains/job-queue@0.2.0-alpha.1225
  - @brains/messaging-service@0.2.0-alpha.1225
  - @brains/assets@0.2.0-alpha.1225
  - @brains/db@0.2.0-alpha.1225
  - @brains/utils@0.2.0-alpha.1225

## 0.2.0-alpha.1224

### Patch Changes

- [#2014](https://github.com/rizom-ai/brains/pull/2014) [`d3144a1`](https://github.com/rizom-ai/brains/commit/d3144a1573eb34ab00e63e44180083f9a8002e33) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Admins can review earlier renders, failed placeholders and superseded records in Studio → Brain → Operations → Cleanup. The list is read-only.

  The brain removes unused generation placeholders 30 days after failure, only when it can verify they were never edited. Older unverified failures, uploads and finished work whose publication failed stay in place.

  Refine keeps the original notes as history. Existing links still work, and Studio links to the refined note when it can. Search and agent listings omit superseded entries and frozen applications unless you ask for history.

  Local notes and refined notes linked as applications are read-only while their opportunity is submitted, won or lost. Make a copy for revisions. References to other brains are unaffected.

  After a successful render, the brain removes unused older versions of the same attachment. Files referenced in saved entries or chat, shared directly, or kept under a fixed name stay in place. Rendering does not change a published post's attachments.

- Updated dependencies [[`d3144a1`](https://github.com/rizom-ai/brains/commit/d3144a1573eb34ab00e63e44180083f9a8002e33)]:
  - @brains/contracts@0.2.0-alpha.1224
  - @brains/job-queue@0.2.0-alpha.1224
  - @brains/messaging-service@0.2.0-alpha.1224
  - @brains/assets@0.2.0-alpha.1224
  - @brains/db@0.2.0-alpha.1224
  - @brains/utils@0.2.0-alpha.1224

## 0.2.0-alpha.1223

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1223
  - @brains/contracts@0.2.0-alpha.1223
  - @brains/db@0.2.0-alpha.1223
  - @brains/utils@0.2.0-alpha.1223
  - @brains/job-queue@0.2.0-alpha.1223
  - @brains/messaging-service@0.2.0-alpha.1223

## 0.2.0-alpha.1222

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1222
  - @brains/contracts@0.2.0-alpha.1222
  - @brains/db@0.2.0-alpha.1222
  - @brains/utils@0.2.0-alpha.1222
  - @brains/job-queue@0.2.0-alpha.1222
  - @brains/messaging-service@0.2.0-alpha.1222

## 0.2.0-alpha.1221

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1221
  - @brains/contracts@0.2.0-alpha.1221
  - @brains/db@0.2.0-alpha.1221
  - @brains/utils@0.2.0-alpha.1221
  - @brains/job-queue@0.2.0-alpha.1221
  - @brains/messaging-service@0.2.0-alpha.1221

## 0.2.0-alpha.1220

### Patch Changes

- Updated dependencies [[`6597fdd`](https://github.com/rizom-ai/brains/commit/6597fdd9c58684dd53fe208aaa666aea85f81656), [`de78a6e`](https://github.com/rizom-ai/brains/commit/de78a6e2a79621aef3c6955e745d0c5fe2f130b3)]:
  - @brains/contracts@0.2.0-alpha.1220
  - @brains/utils@0.2.0-alpha.1220
  - @brains/job-queue@0.2.0-alpha.1220
  - @brains/messaging-service@0.2.0-alpha.1220
  - @brains/assets@0.2.0-alpha.1220
  - @brains/db@0.2.0-alpha.1220

## 0.2.0-alpha.1219

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1219
  - @brains/contracts@0.2.0-alpha.1219
  - @brains/db@0.2.0-alpha.1219
  - @brains/utils@0.2.0-alpha.1219
  - @brains/job-queue@0.2.0-alpha.1219
  - @brains/messaging-service@0.2.0-alpha.1219

## 0.2.0-alpha.1218

### Patch Changes

- Updated dependencies [[`9373eb9`](https://github.com/rizom-ai/brains/commit/9373eb975b00a69391cc91720cccd8d26a4b194c)]:
  - @brains/utils@0.2.0-alpha.1218
  - @brains/assets@0.2.0-alpha.1218
  - @brains/contracts@0.2.0-alpha.1218
  - @brains/db@0.2.0-alpha.1218
  - @brains/job-queue@0.2.0-alpha.1218
  - @brains/messaging-service@0.2.0-alpha.1218

## 0.2.0-alpha.1217

### Patch Changes

- Updated dependencies [[`11fc963`](https://github.com/rizom-ai/brains/commit/11fc96353b60baad22721fa74f4f55fd82ccfab2)]:
  - @brains/contracts@0.2.0-alpha.1217
  - @brains/job-queue@0.2.0-alpha.1217
  - @brains/messaging-service@0.2.0-alpha.1217
  - @brains/assets@0.2.0-alpha.1217
  - @brains/db@0.2.0-alpha.1217
  - @brains/utils@0.2.0-alpha.1217

## 0.2.0-alpha.1216

### Patch Changes

- Updated dependencies [[`46b3c97`](https://github.com/rizom-ai/brains/commit/46b3c979433de0f9a076d8b27b10f186638debf3)]:
  - @brains/contracts@0.2.0-alpha.1216
  - @brains/job-queue@0.2.0-alpha.1216
  - @brains/messaging-service@0.2.0-alpha.1216
  - @brains/assets@0.2.0-alpha.1216
  - @brains/db@0.2.0-alpha.1216
  - @brains/utils@0.2.0-alpha.1216

## 0.2.0-alpha.1215

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1215
  - @brains/contracts@0.2.0-alpha.1215
  - @brains/db@0.2.0-alpha.1215
  - @brains/utils@0.2.0-alpha.1215
  - @brains/job-queue@0.2.0-alpha.1215
  - @brains/messaging-service@0.2.0-alpha.1215

## 0.2.0-alpha.1214

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1214
  - @brains/contracts@0.2.0-alpha.1214
  - @brains/db@0.2.0-alpha.1214
  - @brains/utils@0.2.0-alpha.1214
  - @brains/job-queue@0.2.0-alpha.1214
  - @brains/messaging-service@0.2.0-alpha.1214

## 0.2.0-alpha.1213

### Patch Changes

- [#1984](https://github.com/rizom-ai/brains/pull/1984) [`16cf9e3`](https://github.com/rizom-ai/brains/commit/16cf9e39486b24f73f1f06e7cf93199cf4834e91) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A brain you trust is no longer answered from the copies you took of a third brain's shared entries: its questions are answered without them, while your own people read them as before. Two shared entries of one peer whose ids differ only in punctuation, such as `a.b` and `a-b`, now get a copy each instead of overwriting one another; copies you already hold keep their place.
- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1213
  - @brains/contracts@0.2.0-alpha.1213
  - @brains/db@0.2.0-alpha.1213
  - @brains/utils@0.2.0-alpha.1213
  - @brains/job-queue@0.2.0-alpha.1213
  - @brains/messaging-service@0.2.0-alpha.1213

## 0.2.0-alpha.1212

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1212
  - @brains/contracts@0.2.0-alpha.1212
  - @brains/db@0.2.0-alpha.1212
  - @brains/utils@0.2.0-alpha.1212
  - @brains/job-queue@0.2.0-alpha.1212
  - @brains/messaging-service@0.2.0-alpha.1212

## 0.2.0-alpha.1211

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1211
  - @brains/contracts@0.2.0-alpha.1211
  - @brains/db@0.2.0-alpha.1211
  - @brains/utils@0.2.0-alpha.1211
  - @brains/job-queue@0.2.0-alpha.1211
  - @brains/messaging-service@0.2.0-alpha.1211

## 0.2.0-alpha.1210

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1210
  - @brains/contracts@0.2.0-alpha.1210
  - @brains/db@0.2.0-alpha.1210
  - @brains/utils@0.2.0-alpha.1210
  - @brains/job-queue@0.2.0-alpha.1210
  - @brains/messaging-service@0.2.0-alpha.1210

## 0.2.0-alpha.1209

### Patch Changes

- Updated dependencies [[`b981ead`](https://github.com/rizom-ai/brains/commit/b981ead656ce702293aeee686945a95a5c23b507), [`d449229`](https://github.com/rizom-ai/brains/commit/d44922915f6fd935979de1084d472337866f52e1), [`e7004bb`](https://github.com/rizom-ai/brains/commit/e7004bb103ace89107aed2d3c8b2bde005a3441e)]:
  - @brains/utils@0.2.0-alpha.1209
  - @brains/contracts@0.2.0-alpha.1209
  - @brains/assets@0.2.0-alpha.1209
  - @brains/db@0.2.0-alpha.1209
  - @brains/job-queue@0.2.0-alpha.1209
  - @brains/messaging-service@0.2.0-alpha.1209

## 0.2.0-alpha.1208

### Patch Changes

- Updated dependencies [[`3017966`](https://github.com/rizom-ai/brains/commit/301796612877418df759158f8ddac70731c80eee)]:
  - @brains/utils@0.2.0-alpha.1208
  - @brains/assets@0.2.0-alpha.1208
  - @brains/contracts@0.2.0-alpha.1208
  - @brains/db@0.2.0-alpha.1208
  - @brains/job-queue@0.2.0-alpha.1208
  - @brains/messaging-service@0.2.0-alpha.1208

## 0.2.0-alpha.1207

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1207
  - @brains/contracts@0.2.0-alpha.1207
  - @brains/db@0.2.0-alpha.1207
  - @brains/utils@0.2.0-alpha.1207
  - @brains/job-queue@0.2.0-alpha.1207
  - @brains/messaging-service@0.2.0-alpha.1207

## 0.2.0-alpha.1206

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1206
  - @brains/contracts@0.2.0-alpha.1206
  - @brains/db@0.2.0-alpha.1206
  - @brains/utils@0.2.0-alpha.1206
  - @brains/job-queue@0.2.0-alpha.1206
  - @brains/messaging-service@0.2.0-alpha.1206

## 0.2.0-alpha.1205

### Patch Changes

- [#1977](https://github.com/rizom-ai/brains/pull/1977) [`0e391cb`](https://github.com/rizom-ai/brains/commit/0e391cb129ffcc1ac467eb378979346da15fbd63) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A record kept for a group stays with it. Its file names the group in `groups`, beside `visibility`, so an edit outside Studio, a rename or a rebuild from the content repository no longer ends the group's access. An Admin places many records at once by writing `groups` in their files. A member cannot change it. Images keep their group through edits in the brain, but not through a rebuild from files, which cannot name one.
- Updated dependencies [[`0e391cb`](https://github.com/rizom-ai/brains/commit/0e391cb129ffcc1ac467eb378979346da15fbd63)]:
  - @brains/contracts@0.2.0-alpha.1205
  - @brains/job-queue@0.2.0-alpha.1205
  - @brains/messaging-service@0.2.0-alpha.1205
  - @brains/assets@0.2.0-alpha.1205
  - @brains/db@0.2.0-alpha.1205
  - @brains/utils@0.2.0-alpha.1205

## 0.2.0-alpha.1204

### Patch Changes

- [#1972](https://github.com/rizom-ai/brains/pull/1972) [`4763cdd`](https://github.com/rizom-ai/brains/commit/4763cddbaa69c5ae18eb07bd7d806c020c7d5e64) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The actions a brain grants a people group under `permissions.groupActions` now apply to its members in Studio, through the brain's own tools and on the drive, and a member can move a group's entry to Shared in Studio. Making an entry public now takes the right to publish its type: a Trusted person without it saves new entries as shared, and is told to ask an Admin.
- Updated dependencies []:
  - @brains/messaging-service@0.2.0-alpha.1204
  - @brains/job-queue@0.2.0-alpha.1204
  - @brains/assets@0.2.0-alpha.1204
  - @brains/contracts@0.2.0-alpha.1204
  - @brains/db@0.2.0-alpha.1204
  - @brains/utils@0.2.0-alpha.1204

## 0.2.0-alpha.1203

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1203
  - @brains/contracts@0.2.0-alpha.1203
  - @brains/db@0.2.0-alpha.1203
  - @brains/utils@0.2.0-alpha.1203
  - @brains/job-queue@0.2.0-alpha.1203
  - @brains/messaging-service@0.2.0-alpha.1203

## 0.2.0-alpha.1202

### Patch Changes

- Updated dependencies [[`f322445`](https://github.com/rizom-ai/brains/commit/f3224458ade1eda6a6e19d945e5b4c933910e2f4), [`2e9beb4`](https://github.com/rizom-ai/brains/commit/2e9beb4fb7dbbf7f019cafe9ae2f44ed944e4d87)]:
  - @brains/contracts@0.2.0-alpha.1202
  - @brains/utils@0.2.0-alpha.1202
  - @brains/job-queue@0.2.0-alpha.1202
  - @brains/messaging-service@0.2.0-alpha.1202
  - @brains/assets@0.2.0-alpha.1202
  - @brains/db@0.2.0-alpha.1202

## 0.2.0-alpha.1201

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1201
  - @brains/contracts@0.2.0-alpha.1201
  - @brains/db@0.2.0-alpha.1201
  - @brains/utils@0.2.0-alpha.1201
  - @brains/job-queue@0.2.0-alpha.1201
  - @brains/messaging-service@0.2.0-alpha.1201

## 0.2.0-alpha.1200

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1200
  - @brains/contracts@0.2.0-alpha.1200
  - @brains/db@0.2.0-alpha.1200
  - @brains/utils@0.2.0-alpha.1200
  - @brains/job-queue@0.2.0-alpha.1200
  - @brains/messaging-service@0.2.0-alpha.1200

## 0.2.0-alpha.1199

### Patch Changes

- Updated dependencies [[`adb4260`](https://github.com/rizom-ai/brains/commit/adb4260db07b4565f5fdeb73b6cf034a3b6ef35d)]:
  - @brains/contracts@0.2.0-alpha.1199
  - @brains/job-queue@0.2.0-alpha.1199
  - @brains/messaging-service@0.2.0-alpha.1199
  - @brains/assets@0.2.0-alpha.1199
  - @brains/db@0.2.0-alpha.1199
  - @brains/utils@0.2.0-alpha.1199

## 0.2.0-alpha.1198

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1198
  - @brains/contracts@0.2.0-alpha.1198
  - @brains/db@0.2.0-alpha.1198
  - @brains/utils@0.2.0-alpha.1198
  - @brains/job-queue@0.2.0-alpha.1198
  - @brains/messaging-service@0.2.0-alpha.1198

## 0.2.0-alpha.1197

### Patch Changes

- Updated dependencies [[`b85dd62`](https://github.com/rizom-ai/brains/commit/b85dd620b03c5b724ff3f9ad51acc4b90d6d0647)]:
  - @brains/contracts@0.2.0-alpha.1197
  - @brains/job-queue@0.2.0-alpha.1197
  - @brains/messaging-service@0.2.0-alpha.1197
  - @brains/assets@0.2.0-alpha.1197
  - @brains/db@0.2.0-alpha.1197
  - @brains/utils@0.2.0-alpha.1197

## 0.2.0-alpha.1196

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1196
  - @brains/contracts@0.2.0-alpha.1196
  - @brains/db@0.2.0-alpha.1196
  - @brains/utils@0.2.0-alpha.1196
  - @brains/job-queue@0.2.0-alpha.1196
  - @brains/messaging-service@0.2.0-alpha.1196

## 0.2.0-alpha.1195

### Patch Changes

- Updated dependencies [[`23b1085`](https://github.com/rizom-ai/brains/commit/23b1085581c0705f0cd04c60262a76ccef5486e7), [`8e4bafd`](https://github.com/rizom-ai/brains/commit/8e4bafd3bd679250feef454e2ae155435b3343ab), [`cd1a4b6`](https://github.com/rizom-ai/brains/commit/cd1a4b6ddc9a0e4869cd8075f6f7118fdbfa4dd5)]:
  - @brains/contracts@0.2.0-alpha.1195
  - @brains/job-queue@0.2.0-alpha.1195
  - @brains/messaging-service@0.2.0-alpha.1195
  - @brains/assets@0.2.0-alpha.1195
  - @brains/db@0.2.0-alpha.1195
  - @brains/utils@0.2.0-alpha.1195

## 0.2.0-alpha.1194

### Patch Changes

- Updated dependencies [[`3c64e6b`](https://github.com/rizom-ai/brains/commit/3c64e6b67126529558824658dbbfaedea4be1bb2), [`8778dfa`](https://github.com/rizom-ai/brains/commit/8778dfa3ba839467a823f823fe647b0a3a791829), [`2cbd04e`](https://github.com/rizom-ai/brains/commit/2cbd04e1daf5cd3c14a2c5c724492b421d739e3e), [`eef6bca`](https://github.com/rizom-ai/brains/commit/eef6bcae218846d2edd27305e24d80d8d52aa3df)]:
  - @brains/contracts@0.2.0-alpha.1194
  - @brains/utils@0.2.0-alpha.1194
  - @brains/job-queue@0.2.0-alpha.1194
  - @brains/messaging-service@0.2.0-alpha.1194
  - @brains/assets@0.2.0-alpha.1194
  - @brains/db@0.2.0-alpha.1194

## 0.2.0-alpha.1193

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1193
  - @brains/contracts@0.2.0-alpha.1193
  - @brains/db@0.2.0-alpha.1193
  - @brains/utils@0.2.0-alpha.1193
  - @brains/job-queue@0.2.0-alpha.1193
  - @brains/messaging-service@0.2.0-alpha.1193

## 0.2.0-alpha.1192

### Patch Changes

- Updated dependencies [[`d7d725c`](https://github.com/rizom-ai/brains/commit/d7d725c5c1079f31bdd590dfa8b24b875a733c34)]:
  - @brains/contracts@0.2.0-alpha.1192
  - @brains/job-queue@0.2.0-alpha.1192
  - @brains/messaging-service@0.2.0-alpha.1192
  - @brains/assets@0.2.0-alpha.1192
  - @brains/db@0.2.0-alpha.1192
  - @brains/utils@0.2.0-alpha.1192

## 0.2.0-alpha.1191

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1191
  - @brains/contracts@0.2.0-alpha.1191
  - @brains/db@0.2.0-alpha.1191
  - @brains/utils@0.2.0-alpha.1191
  - @brains/job-queue@0.2.0-alpha.1191
  - @brains/messaging-service@0.2.0-alpha.1191

## 0.2.0-alpha.1190

### Patch Changes

- Updated dependencies [[`b61d2b9`](https://github.com/rizom-ai/brains/commit/b61d2b9e52fee08251882a73d85497a521f2f43b)]:
  - @brains/contracts@0.2.0-alpha.1190
  - @brains/job-queue@0.2.0-alpha.1190
  - @brains/messaging-service@0.2.0-alpha.1190
  - @brains/assets@0.2.0-alpha.1190
  - @brains/db@0.2.0-alpha.1190
  - @brains/utils@0.2.0-alpha.1190

## 0.2.0-alpha.1189

### Patch Changes

- Updated dependencies [[`8b5e2f3`](https://github.com/rizom-ai/brains/commit/8b5e2f321154042370fcea27f5b18231ff8cfc45)]:
  - @brains/contracts@0.2.0-alpha.1189
  - @brains/job-queue@0.2.0-alpha.1189
  - @brains/messaging-service@0.2.0-alpha.1189
  - @brains/assets@0.2.0-alpha.1189
  - @brains/db@0.2.0-alpha.1189
  - @brains/utils@0.2.0-alpha.1189

## 0.2.0-alpha.1188

### Patch Changes

- Updated dependencies [[`7552b5f`](https://github.com/rizom-ai/brains/commit/7552b5fadf8d6b330a7ac6e41d10534d2b8a14f6)]:
  - @brains/contracts@0.2.0-alpha.1188
  - @brains/job-queue@0.2.0-alpha.1188
  - @brains/messaging-service@0.2.0-alpha.1188
  - @brains/assets@0.2.0-alpha.1188
  - @brains/db@0.2.0-alpha.1188
  - @brains/utils@0.2.0-alpha.1188

## 0.2.0-alpha.1187

### Patch Changes

- Updated dependencies [[`d8aaab0`](https://github.com/rizom-ai/brains/commit/d8aaab0e7d9adda94218c1287c190425116644e0)]:
  - @brains/contracts@0.2.0-alpha.1187
  - @brains/job-queue@0.2.0-alpha.1187
  - @brains/messaging-service@0.2.0-alpha.1187
  - @brains/assets@0.2.0-alpha.1187
  - @brains/db@0.2.0-alpha.1187
  - @brains/utils@0.2.0-alpha.1187

## 0.2.0-alpha.1186

### Patch Changes

- Updated dependencies [[`2ccf956`](https://github.com/rizom-ai/brains/commit/2ccf9569923ef1893f7f75337e15019e7909803b)]:
  - @brains/utils@0.2.0-alpha.1186
  - @brains/assets@0.2.0-alpha.1186
  - @brains/contracts@0.2.0-alpha.1186
  - @brains/db@0.2.0-alpha.1186
  - @brains/job-queue@0.2.0-alpha.1186
  - @brains/messaging-service@0.2.0-alpha.1186

## 0.2.0-alpha.1185

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1185
  - @brains/contracts@0.2.0-alpha.1185
  - @brains/db@0.2.0-alpha.1185
  - @brains/utils@0.2.0-alpha.1185
  - @brains/job-queue@0.2.0-alpha.1185
  - @brains/messaging-service@0.2.0-alpha.1185

## 0.2.0-alpha.1184

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.1184
  - @brains/job-queue@0.2.0-alpha.1184
  - @brains/messaging-service@0.2.0-alpha.1184
  - @brains/assets@0.2.0-alpha.1184
  - @brains/db@0.2.0-alpha.1184
  - @brains/utils@0.2.0-alpha.1184

## 0.2.0-alpha.1183

### Patch Changes

- Updated dependencies []:
  - @brains/job-queue@0.2.0-alpha.1183
  - @brains/assets@0.2.0-alpha.1183
  - @brains/contracts@0.2.0-alpha.1183
  - @brains/db@0.2.0-alpha.1183
  - @brains/utils@0.2.0-alpha.1183
  - @brains/messaging-service@0.2.0-alpha.1183

## 0.2.0-alpha.1182

### Patch Changes

- Updated dependencies [[`84bd71b`](https://github.com/rizom-ai/brains/commit/84bd71b0de75a05e6a2b8094f3c06e540cc77782)]:
  - @brains/contracts@0.2.0-alpha.1182
  - @brains/job-queue@0.2.0-alpha.1182
  - @brains/messaging-service@0.2.0-alpha.1182
  - @brains/assets@0.2.0-alpha.1182
  - @brains/db@0.2.0-alpha.1182
  - @brains/utils@0.2.0-alpha.1182

## 0.2.0-alpha.1181

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1181
  - @brains/contracts@0.2.0-alpha.1181
  - @brains/db@0.2.0-alpha.1181
  - @brains/utils@0.2.0-alpha.1181
  - @brains/job-queue@0.2.0-alpha.1181
  - @brains/messaging-service@0.2.0-alpha.1181

## 0.2.0-alpha.1180

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1180
  - @brains/contracts@0.2.0-alpha.1180
  - @brains/db@0.2.0-alpha.1180
  - @brains/utils@0.2.0-alpha.1180
  - @brains/job-queue@0.2.0-alpha.1180
  - @brains/messaging-service@0.2.0-alpha.1180

## 0.2.0-alpha.1179

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1179
  - @brains/contracts@0.2.0-alpha.1179
  - @brains/db@0.2.0-alpha.1179
  - @brains/utils@0.2.0-alpha.1179
  - @brains/job-queue@0.2.0-alpha.1179
  - @brains/messaging-service@0.2.0-alpha.1179

## 0.2.0-alpha.1178

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1178
  - @brains/contracts@0.2.0-alpha.1178
  - @brains/db@0.2.0-alpha.1178
  - @brains/utils@0.2.0-alpha.1178
  - @brains/job-queue@0.2.0-alpha.1178
  - @brains/messaging-service@0.2.0-alpha.1178

## 0.2.0-alpha.1177

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1177
  - @brains/contracts@0.2.0-alpha.1177
  - @brains/db@0.2.0-alpha.1177
  - @brains/utils@0.2.0-alpha.1177
  - @brains/job-queue@0.2.0-alpha.1177
  - @brains/messaging-service@0.2.0-alpha.1177

## 0.2.0-alpha.1176

### Patch Changes

- Updated dependencies [[`79e3545`](https://github.com/rizom-ai/brains/commit/79e35456c0ba8121942c209e10422f7845d89cac)]:
  - @brains/contracts@0.2.0-alpha.1176
  - @brains/job-queue@0.2.0-alpha.1176
  - @brains/messaging-service@0.2.0-alpha.1176
  - @brains/assets@0.2.0-alpha.1176
  - @brains/db@0.2.0-alpha.1176
  - @brains/utils@0.2.0-alpha.1176

## 0.2.0-alpha.1175

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1175
  - @brains/contracts@0.2.0-alpha.1175
  - @brains/db@0.2.0-alpha.1175
  - @brains/utils@0.2.0-alpha.1175
  - @brains/job-queue@0.2.0-alpha.1175
  - @brains/messaging-service@0.2.0-alpha.1175

## 0.2.0-alpha.1174

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1174
  - @brains/contracts@0.2.0-alpha.1174
  - @brains/db@0.2.0-alpha.1174
  - @brains/utils@0.2.0-alpha.1174
  - @brains/job-queue@0.2.0-alpha.1174
  - @brains/messaging-service@0.2.0-alpha.1174

## 0.2.0-alpha.1173

### Patch Changes

- Updated dependencies [[`09430c3`](https://github.com/rizom-ai/brains/commit/09430c3e0a644babb7812055643bb8e08f7b873a), [`54ac68a`](https://github.com/rizom-ai/brains/commit/54ac68a06f48ce8c4e63133f9ef09e7af2fd8bb5)]:
  - @brains/utils@0.2.0-alpha.1173
  - @brains/contracts@0.2.0-alpha.1173
  - @brains/assets@0.2.0-alpha.1173
  - @brains/db@0.2.0-alpha.1173
  - @brains/job-queue@0.2.0-alpha.1173
  - @brains/messaging-service@0.2.0-alpha.1173

## 0.2.0-alpha.1172

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1172
  - @brains/contracts@0.2.0-alpha.1172
  - @brains/db@0.2.0-alpha.1172
  - @brains/utils@0.2.0-alpha.1172
  - @brains/job-queue@0.2.0-alpha.1172
  - @brains/messaging-service@0.2.0-alpha.1172

## 0.2.0-alpha.1171

### Patch Changes

- [#1853](https://github.com/rizom-ai/brains/pull/1853) [`e2b12cb`](https://github.com/rizom-ai/brains/commit/e2b12cbb0d32d9537d9c5dd9c2dff821fc22f29f) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Rename the portfolio entity to `case-study` and move existing portfolio rows and search indexes without rewriting their bodies. Before upgrading a content checkout, move `project/` to `case-study/` and update typed references. Sites can set the `case-study` display to `label: Project` and `pluralName: projects` to keep existing public paths. This does not rename the Board's `projects` grouping or the published AT Protocol collection.
- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1171
  - @brains/contracts@0.2.0-alpha.1171
  - @brains/db@0.2.0-alpha.1171
  - @brains/utils@0.2.0-alpha.1171
  - @brains/job-queue@0.2.0-alpha.1171
  - @brains/messaging-service@0.2.0-alpha.1171

## 0.2.0-alpha.1170

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1170
  - @brains/contracts@0.2.0-alpha.1170
  - @brains/db@0.2.0-alpha.1170
  - @brains/utils@0.2.0-alpha.1170
  - @brains/job-queue@0.2.0-alpha.1170
  - @brains/messaging-service@0.2.0-alpha.1170

## 0.2.0-alpha.1169

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1169
  - @brains/contracts@0.2.0-alpha.1169
  - @brains/db@0.2.0-alpha.1169
  - @brains/utils@0.2.0-alpha.1169
  - @brains/job-queue@0.2.0-alpha.1169
  - @brains/messaging-service@0.2.0-alpha.1169

## 0.2.0-alpha.1168

### Patch Changes

- Updated dependencies [[`6efcee2`](https://github.com/rizom-ai/brains/commit/6efcee2bff413db77f45147a5fc3dc30dbfe61d6), [`52cbc87`](https://github.com/rizom-ai/brains/commit/52cbc87e80e8da297fceebad43ba5625f3730fda)]:
  - @brains/contracts@0.2.0-alpha.1168
  - @brains/utils@0.2.0-alpha.1168
  - @brains/job-queue@0.2.0-alpha.1168
  - @brains/messaging-service@0.2.0-alpha.1168
  - @brains/assets@0.2.0-alpha.1168
  - @brains/db@0.2.0-alpha.1168

## 0.2.0-alpha.1167

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1167
  - @brains/contracts@0.2.0-alpha.1167
  - @brains/db@0.2.0-alpha.1167
  - @brains/utils@0.2.0-alpha.1167
  - @brains/job-queue@0.2.0-alpha.1167
  - @brains/messaging-service@0.2.0-alpha.1167

## 0.2.0-alpha.1166

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1166
  - @brains/contracts@0.2.0-alpha.1166
  - @brains/db@0.2.0-alpha.1166
  - @brains/utils@0.2.0-alpha.1166
  - @brains/job-queue@0.2.0-alpha.1166
  - @brains/messaging-service@0.2.0-alpha.1166

## 0.2.0-alpha.1165

### Patch Changes

- Updated dependencies [[`7a5a795`](https://github.com/rizom-ai/brains/commit/7a5a7953dbb8f0212fdbc6a2189a72071afa4212)]:
  - @brains/contracts@0.2.0-alpha.1165
  - @brains/job-queue@0.2.0-alpha.1165
  - @brains/messaging-service@0.2.0-alpha.1165
  - @brains/assets@0.2.0-alpha.1165
  - @brains/db@0.2.0-alpha.1165
  - @brains/utils@0.2.0-alpha.1165

## 0.2.0-alpha.1164

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1164
  - @brains/contracts@0.2.0-alpha.1164
  - @brains/db@0.2.0-alpha.1164
  - @brains/utils@0.2.0-alpha.1164
  - @brains/job-queue@0.2.0-alpha.1164
  - @brains/messaging-service@0.2.0-alpha.1164

## 0.2.0-alpha.1163

### Patch Changes

- Updated dependencies [[`73707b2`](https://github.com/rizom-ai/brains/commit/73707b2391673b8e778e191cea4f32d602857d03)]:
  - @brains/contracts@0.2.0-alpha.1163
  - @brains/job-queue@0.2.0-alpha.1163
  - @brains/messaging-service@0.2.0-alpha.1163
  - @brains/assets@0.2.0-alpha.1163
  - @brains/db@0.2.0-alpha.1163
  - @brains/utils@0.2.0-alpha.1163

## 0.2.0-alpha.1162

### Patch Changes

- Updated dependencies [[`0ab7739`](https://github.com/rizom-ai/brains/commit/0ab77395c6168312a1d9008cea940bd318ee0e76)]:
  - @brains/contracts@0.2.0-alpha.1162
  - @brains/job-queue@0.2.0-alpha.1162
  - @brains/messaging-service@0.2.0-alpha.1162
  - @brains/assets@0.2.0-alpha.1162
  - @brains/db@0.2.0-alpha.1162
  - @brains/utils@0.2.0-alpha.1162

## 0.2.0-alpha.1161

### Patch Changes

- [#1843](https://github.com/rizom-ai/brains/pull/1843) [`a166ff7`](https://github.com/rizom-ai/brains/commit/a166ff7ce2944883ae588ea9bfb6688737b37501) Thanks [@yeehaa123](https://github.com/yeehaa123)! - In a Discord or Slack channel or a Matrix room, the brain now keeps to what everyone there may see, whoever asks. Restricted content no longer appears in any shared place, only in a direct message.

  What teams will notice: in a channel that is not one of the brain's configured spaces, the brain uses public content only, for admins too. It no longer brings back earlier uploads there, and approvals for anything above the channel's level move to a direct message. Memory kept as restricted, the default outside the team bundle, is recalled in direct messages only. Playbook guidance for admins appears in direct messages only. In a Matrix room the level follows from the members: one person the brain does not know, even if only invited, makes the room public.

  What an admin can set: **Studio → Brain → Connections → Team channel IDs** (or `teamChannels` on the Discord or Slack adapter) lists the channels only the team can read, where shared content may be used. Left empty, the configured spaces count as the team's. Keep direct messages on so people can ask there for what a channel may not show.

- Updated dependencies [[`a166ff7`](https://github.com/rizom-ai/brains/commit/a166ff7ce2944883ae588ea9bfb6688737b37501)]:
  - @brains/contracts@0.2.0-alpha.1161
  - @brains/job-queue@0.2.0-alpha.1161
  - @brains/messaging-service@0.2.0-alpha.1161
  - @brains/assets@0.2.0-alpha.1161
  - @brains/db@0.2.0-alpha.1161
  - @brains/utils@0.2.0-alpha.1161

## 0.2.0-alpha.1160

### Patch Changes

- Updated dependencies [[`e29e759`](https://github.com/rizom-ai/brains/commit/e29e7596905e368abd145a07da2863355c7ec213)]:
  - @brains/contracts@0.2.0-alpha.1160
  - @brains/job-queue@0.2.0-alpha.1160
  - @brains/messaging-service@0.2.0-alpha.1160
  - @brains/assets@0.2.0-alpha.1160
  - @brains/db@0.2.0-alpha.1160
  - @brains/utils@0.2.0-alpha.1160

## 0.2.0-alpha.1159

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1159
  - @brains/contracts@0.2.0-alpha.1159
  - @brains/db@0.2.0-alpha.1159
  - @brains/utils@0.2.0-alpha.1159
  - @brains/job-queue@0.2.0-alpha.1159
  - @brains/messaging-service@0.2.0-alpha.1159

## 0.2.0-alpha.1158

### Patch Changes

- Updated dependencies [[`cd0f4b8`](https://github.com/rizom-ai/brains/commit/cd0f4b89a6353f67e75a15d5ae52a9f4bc7e96a5)]:
  - @brains/contracts@0.2.0-alpha.1158
  - @brains/job-queue@0.2.0-alpha.1158
  - @brains/messaging-service@0.2.0-alpha.1158
  - @brains/assets@0.2.0-alpha.1158
  - @brains/db@0.2.0-alpha.1158
  - @brains/utils@0.2.0-alpha.1158

## 0.2.0-alpha.1157

### Patch Changes

- Updated dependencies [[`4646e0d`](https://github.com/rizom-ai/brains/commit/4646e0d034feb054d1bb72472a33c5d6391599e8)]:
  - @brains/utils@0.2.0-alpha.1157
  - @brains/assets@0.2.0-alpha.1157
  - @brains/contracts@0.2.0-alpha.1157
  - @brains/db@0.2.0-alpha.1157
  - @brains/job-queue@0.2.0-alpha.1157
  - @brains/messaging-service@0.2.0-alpha.1157

## 0.2.0-alpha.1156

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1156
  - @brains/contracts@0.2.0-alpha.1156
  - @brains/db@0.2.0-alpha.1156
  - @brains/utils@0.2.0-alpha.1156
  - @brains/job-queue@0.2.0-alpha.1156
  - @brains/messaging-service@0.2.0-alpha.1156

## 0.2.0-alpha.1155

### Patch Changes

- Updated dependencies [[`df9e349`](https://github.com/rizom-ai/brains/commit/df9e349f3cb9951c72f1e43c932d72c1ed696bb3), [`6e0fe03`](https://github.com/rizom-ai/brains/commit/6e0fe030802edf1f045296e187b50584aa3bfb9b)]:
  - @brains/contracts@0.2.0-alpha.1155
  - @brains/job-queue@0.2.0-alpha.1155
  - @brains/messaging-service@0.2.0-alpha.1155
  - @brains/assets@0.2.0-alpha.1155
  - @brains/db@0.2.0-alpha.1155
  - @brains/utils@0.2.0-alpha.1155

## 0.2.0-alpha.1154

### Patch Changes

- Updated dependencies [[`48f574a`](https://github.com/rizom-ai/brains/commit/48f574acc80d018643d21594943331578a47d79c)]:
  - @brains/contracts@0.2.0-alpha.1154
  - @brains/job-queue@0.2.0-alpha.1154
  - @brains/messaging-service@0.2.0-alpha.1154
  - @brains/assets@0.2.0-alpha.1154
  - @brains/db@0.2.0-alpha.1154
  - @brains/utils@0.2.0-alpha.1154

## 0.2.0-alpha.1153

### Patch Changes

- Updated dependencies [[`d668be6`](https://github.com/rizom-ai/brains/commit/d668be68fc590862c52c0966ca1c7cf93e6a9f3a), [`6e15aac`](https://github.com/rizom-ai/brains/commit/6e15aace95c190464b0c43e8c500871d18c94acc)]:
  - @brains/contracts@0.2.0-alpha.1153
  - @brains/job-queue@0.2.0-alpha.1153
  - @brains/messaging-service@0.2.0-alpha.1153
  - @brains/assets@0.2.0-alpha.1153
  - @brains/db@0.2.0-alpha.1153
  - @brains/utils@0.2.0-alpha.1153

## 0.2.0-alpha.1152

### Patch Changes

- Updated dependencies [[`baa9006`](https://github.com/rizom-ai/brains/commit/baa90060913e39ca0e3c22d5fd45ca5cf7ecc504)]:
  - @brains/contracts@0.2.0-alpha.1152
  - @brains/job-queue@0.2.0-alpha.1152
  - @brains/messaging-service@0.2.0-alpha.1152
  - @brains/assets@0.2.0-alpha.1152
  - @brains/db@0.2.0-alpha.1152
  - @brains/utils@0.2.0-alpha.1152

## 0.2.0-alpha.1151

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1151
  - @brains/contracts@0.2.0-alpha.1151
  - @brains/db@0.2.0-alpha.1151
  - @brains/utils@0.2.0-alpha.1151
  - @brains/job-queue@0.2.0-alpha.1151
  - @brains/messaging-service@0.2.0-alpha.1151

## 0.2.0-alpha.1150

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1150
  - @brains/contracts@0.2.0-alpha.1150
  - @brains/db@0.2.0-alpha.1150
  - @brains/utils@0.2.0-alpha.1150
  - @brains/job-queue@0.2.0-alpha.1150
  - @brains/messaging-service@0.2.0-alpha.1150

## 0.2.0-alpha.1149

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1149
  - @brains/contracts@0.2.0-alpha.1149
  - @brains/db@0.2.0-alpha.1149
  - @brains/utils@0.2.0-alpha.1149
  - @brains/job-queue@0.2.0-alpha.1149
  - @brains/messaging-service@0.2.0-alpha.1149

## 0.2.0-alpha.1148

### Patch Changes

- Updated dependencies [[`979c660`](https://github.com/rizom-ai/brains/commit/979c66062670b581cc20c549046a3f5a6351f0ec)]:
  - @brains/utils@0.2.0-alpha.1148
  - @brains/assets@0.2.0-alpha.1148
  - @brains/contracts@0.2.0-alpha.1148
  - @brains/db@0.2.0-alpha.1148
  - @brains/job-queue@0.2.0-alpha.1148
  - @brains/messaging-service@0.2.0-alpha.1148

## 0.2.0-alpha.1147

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1147
  - @brains/contracts@0.2.0-alpha.1147
  - @brains/db@0.2.0-alpha.1147
  - @brains/utils@0.2.0-alpha.1147
  - @brains/job-queue@0.2.0-alpha.1147
  - @brains/messaging-service@0.2.0-alpha.1147

## 0.2.0-alpha.1146

### Patch Changes

- Updated dependencies [[`064180b`](https://github.com/rizom-ai/brains/commit/064180b2b55ce1e43399b332ae72113368d71f14), [`1bf335e`](https://github.com/rizom-ai/brains/commit/1bf335ed94d2b253519abe30e638ad5eb28bc3e0)]:
  - @brains/utils@0.2.0-alpha.1146
  - @brains/assets@0.2.0-alpha.1146
  - @brains/contracts@0.2.0-alpha.1146
  - @brains/db@0.2.0-alpha.1146
  - @brains/job-queue@0.2.0-alpha.1146
  - @brains/messaging-service@0.2.0-alpha.1146

## 0.2.0-alpha.1145

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1145
  - @brains/contracts@0.2.0-alpha.1145
  - @brains/db@0.2.0-alpha.1145
  - @brains/utils@0.2.0-alpha.1145
  - @brains/job-queue@0.2.0-alpha.1145
  - @brains/messaging-service@0.2.0-alpha.1145

## 0.2.0-alpha.1144

### Patch Changes

- [#1810](https://github.com/rizom-ai/brains/pull/1810) [`e08f5a2`](https://github.com/rizom-ai/brains/commit/e08f5a23ca1aa388abe0d5caa09ccb215ba2d848) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A body that opens with a `---` line is no longer read for a header in the last places that still looked for one. A site page takes its cover and Open Graph images from an entry's fields, not from a block its body opens with. `system_create` of a paperstage from written text or from a deck keeps a body's opening block as text unless the caller says the content is a whole document. Memory excerpts and the action-item and claim lists no longer cut the text between two horizontal rules. A generated note whose body opens with a block of `key: value` lines or a rule keeps it as its text. Interface and projection entity reads now offer `getEntityReadForm`, so the web chat's Ask copy and series descriptions read the style guide in the form its type's reads hold it. The unused `shell:base-entity-display` template is removed.
- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1144
  - @brains/contracts@0.2.0-alpha.1144
  - @brains/db@0.2.0-alpha.1144
  - @brains/utils@0.2.0-alpha.1144
  - @brains/job-queue@0.2.0-alpha.1144
  - @brains/messaging-service@0.2.0-alpha.1144

## 0.2.0-alpha.1143

### Patch Changes

- [#1809](https://github.com/rizom-ai/brains/pull/1809) [`2cde43a`](https://github.com/rizom-ai/brains/commit/2cde43af9e53561d2d02474bc5ce5ff372b39c60) Thanks [@yeehaa123](https://github.com/yeehaa123)! - An entry whose body opens with a `---` line (a block of `key: value` lines, a horizontal rule, a `---js` line or an empty `---` pair) is no longer read for a header when it is read as its body. Before, `system_create` from an entry, search excerpts, cited answers and Studio cards cut that block; its `title:` named the entry in embeddings, wiki links, related entries, Studio's Home and History and the site's page titles; and a `---js` line made embedding, link conversion, route generation, an Open Graph image, the starter character and saving a field throw. A refined note whose body was updated alone, or a generated record filling a placed stub, is no longer refused for losing its project, and a filled stub keeps the order of its fields. `entityTitle` takes the form of the entry it is handed.
- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1143
  - @brains/content-formatters@0.2.0-alpha.1143
  - @brains/contracts@0.2.0-alpha.1143
  - @brains/db@0.2.0-alpha.1143
  - @brains/utils@0.2.0-alpha.1143
  - @brains/job-queue@0.2.0-alpha.1143
  - @brains/messaging-service@0.2.0-alpha.1143

## 0.2.0-alpha.1142

### Patch Changes

- Updated dependencies [[`1ae8c96`](https://github.com/rizom-ai/brains/commit/1ae8c962fcdfe7eecd76daf680d12cd0471e4f7b)]:
  - @brains/contracts@0.2.0-alpha.1142
  - @brains/content-formatters@0.2.0-alpha.1142
  - @brains/job-queue@0.2.0-alpha.1142
  - @brains/messaging-service@0.2.0-alpha.1142
  - @brains/assets@0.2.0-alpha.1142
  - @brains/db@0.2.0-alpha.1142
  - @brains/utils@0.2.0-alpha.1142

## 0.2.0-alpha.1141

### Patch Changes

- Updated dependencies [[`c036206`](https://github.com/rizom-ai/brains/commit/c03620658bbe190cc79be72d94ac5dfda12305be)]:
  - @brains/contracts@0.2.0-alpha.1141
  - @brains/content-formatters@0.2.0-alpha.1141
  - @brains/job-queue@0.2.0-alpha.1141
  - @brains/messaging-service@0.2.0-alpha.1141
  - @brains/assets@0.2.0-alpha.1141
  - @brains/db@0.2.0-alpha.1141
  - @brains/utils@0.2.0-alpha.1141

## 0.2.0-alpha.1140

### Patch Changes

- Updated dependencies [[`ef2aeec`](https://github.com/rizom-ai/brains/commit/ef2aeecb58c6eb2c6e28ea728ebebd8e1fecbae1)]:
  - @brains/content-formatters@0.2.0-alpha.1140
  - @brains/messaging-service@0.2.0-alpha.1140
  - @brains/job-queue@0.2.0-alpha.1140
  - @brains/assets@0.2.0-alpha.1140
  - @brains/contracts@0.2.0-alpha.1140
  - @brains/db@0.2.0-alpha.1140
  - @brains/utils@0.2.0-alpha.1140

## 0.2.0-alpha.1139

### Patch Changes

- [#1765](https://github.com/rizom-ai/brains/pull/1765) [`74531c2`](https://github.com/rizom-ai/brains/commit/74531c2e8065435f03fc8485cc1593c53a71ee8e) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A post, doc, link or other entry whose text opens with a `---` block keeps that block when its text is created or replaced, and when it is published. Before, a line naming a field the type no longer uses was dropped from such a block, text that opened with a horizontal rule and held a second one could not be updated, and a published post went out without the block.
- Updated dependencies [[`74531c2`](https://github.com/rizom-ai/brains/commit/74531c2e8065435f03fc8485cc1593c53a71ee8e), [`6bdcc2d`](https://github.com/rizom-ai/brains/commit/6bdcc2dc6ac248182b6610d8e1aae7e7fef21427)]:
  - @brains/contracts@0.2.0-alpha.1139
  - @brains/utils@0.2.0-alpha.1139
  - @brains/content-formatters@0.2.0-alpha.1139
  - @brains/job-queue@0.2.0-alpha.1139
  - @brains/messaging-service@0.2.0-alpha.1139
  - @brains/assets@0.2.0-alpha.1139
  - @brains/db@0.2.0-alpha.1139

## 0.2.0-alpha.1138

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1138
  - @brains/content-formatters@0.2.0-alpha.1138
  - @brains/contracts@0.2.0-alpha.1138
  - @brains/db@0.2.0-alpha.1138
  - @brains/utils@0.2.0-alpha.1138
  - @brains/job-queue@0.2.0-alpha.1138
  - @brains/messaging-service@0.2.0-alpha.1138

## 0.2.0-alpha.1137

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1137
  - @brains/content-formatters@0.2.0-alpha.1137
  - @brains/contracts@0.2.0-alpha.1137
  - @brains/db@0.2.0-alpha.1137
  - @brains/utils@0.2.0-alpha.1137
  - @brains/job-queue@0.2.0-alpha.1137
  - @brains/messaging-service@0.2.0-alpha.1137

## 0.2.0-alpha.1136

### Patch Changes

- Updated dependencies [[`1c1efd4`](https://github.com/rizom-ai/brains/commit/1c1efd4f76e2bfc6f198cee0447dddd9df067ea6)]:
  - @brains/contracts@0.2.0-alpha.1136
  - @brains/content-formatters@0.2.0-alpha.1136
  - @brains/job-queue@0.2.0-alpha.1136
  - @brains/messaging-service@0.2.0-alpha.1136
  - @brains/assets@0.2.0-alpha.1136
  - @brains/db@0.2.0-alpha.1136
  - @brains/utils@0.2.0-alpha.1136

## 0.2.0-alpha.1135

### Patch Changes

- Updated dependencies [[`354aefd`](https://github.com/rizom-ai/brains/commit/354aefdd72cb9d89e828a57803dbcb3344bbb357)]:
  - @brains/contracts@0.2.0-alpha.1135
  - @brains/content-formatters@0.2.0-alpha.1135
  - @brains/job-queue@0.2.0-alpha.1135
  - @brains/messaging-service@0.2.0-alpha.1135
  - @brains/assets@0.2.0-alpha.1135
  - @brains/db@0.2.0-alpha.1135
  - @brains/utils@0.2.0-alpha.1135

## 0.2.0-alpha.1134

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1134
  - @brains/content-formatters@0.2.0-alpha.1134
  - @brains/contracts@0.2.0-alpha.1134
  - @brains/db@0.2.0-alpha.1134
  - @brains/utils@0.2.0-alpha.1134
  - @brains/job-queue@0.2.0-alpha.1134
  - @brains/messaging-service@0.2.0-alpha.1134

## 0.2.0-alpha.1133

### Patch Changes

- [#1790](https://github.com/rizom-ai/brains/pull/1790) [`0a740b1`](https://github.com/rizom-ai/brains/commit/0a740b14fb70cdc63250a2a1ab050757c90c4c61) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `system_update` now leaves the fields the brain owns as stored in every operation. A fields operation already refused one; an `edits`, `content`, `document` or `source` operation is now refused too when the text it would store changes a field a schema marks as provenance or hidden, in the frontmatter or in a body read as fields, such as an agent's about and skills. The refusal names the fields and nothing is written. An update that leaves them as stored, such as a rewrite of an agent's notes, is saved as before.
- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1133
  - @brains/content-formatters@0.2.0-alpha.1133
  - @brains/contracts@0.2.0-alpha.1133
  - @brains/db@0.2.0-alpha.1133
  - @brains/utils@0.2.0-alpha.1133
  - @brains/job-queue@0.2.0-alpha.1133
  - @brains/messaging-service@0.2.0-alpha.1133

## 0.2.0-alpha.1132

### Patch Changes

- [#1786](https://github.com/rizom-ai/brains/pull/1786) [`1c08192`](https://github.com/rizom-ai/brains/commit/1c08192d9e5f5352ed79292cda8455b145042a3a) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A saved agent's about and skills now come only from that brain's verified card. Studio edits an agent's body as three fields instead of markdown text: it shows about and skills read-only, keeps their stored values on save whatever the request carries, and leaves your notes yours to edit.
- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1132
  - @brains/content-formatters@0.2.0-alpha.1132
  - @brains/contracts@0.2.0-alpha.1132
  - @brains/db@0.2.0-alpha.1132
  - @brains/utils@0.2.0-alpha.1132
  - @brains/job-queue@0.2.0-alpha.1132
  - @brains/messaging-service@0.2.0-alpha.1132

## 0.2.0-alpha.1131

### Patch Changes

- Updated dependencies [[`8577cc7`](https://github.com/rizom-ai/brains/commit/8577cc7dccc17516011e4a1dfd5b5c2db7216f54), [`fc15364`](https://github.com/rizom-ai/brains/commit/fc15364400d7064c7dee6750833197b5d54dbfbe), [`4390df3`](https://github.com/rizom-ai/brains/commit/4390df39df87dd07ee33bfa26535d443b5ea4d49)]:
  - @brains/utils@0.2.0-alpha.1131
  - @brains/contracts@0.2.0-alpha.1131
  - @brains/assets@0.2.0-alpha.1131
  - @brains/content-formatters@0.2.0-alpha.1131
  - @brains/db@0.2.0-alpha.1131
  - @brains/job-queue@0.2.0-alpha.1131
  - @brains/messaging-service@0.2.0-alpha.1131

## 0.2.0-alpha.1130

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1130
  - @brains/content-formatters@0.2.0-alpha.1130
  - @brains/contracts@0.2.0-alpha.1130
  - @brains/db@0.2.0-alpha.1130
  - @brains/utils@0.2.0-alpha.1130
  - @brains/job-queue@0.2.0-alpha.1130
  - @brains/messaging-service@0.2.0-alpha.1130

## 0.2.0-alpha.1129

### Patch Changes

- [#1751](https://github.com/rizom-ai/brains/pull/1751) [`8fa17ec`](https://github.com/rizom-ai/brains/commit/8fa17ec9e1ac7a1069534746719f9eccc976285d) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Choose **Save only** to keep a side note separate, or **Save for** the named guide to check the saved record against its requirements. If the record falls short, it stays saved and the guide stays open. Authors can opt in by adding outcome bullets after a write condition. A write condition on its own still advances without an AI check.
- Updated dependencies [[`8fa17ec`](https://github.com/rizom-ai/brains/commit/8fa17ec9e1ac7a1069534746719f9eccc976285d)]:
  - @brains/contracts@0.2.0-alpha.1129
  - @brains/content-formatters@0.2.0-alpha.1129
  - @brains/job-queue@0.2.0-alpha.1129
  - @brains/messaging-service@0.2.0-alpha.1129
  - @brains/assets@0.2.0-alpha.1129
  - @brains/db@0.2.0-alpha.1129
  - @brains/utils@0.2.0-alpha.1129

## 0.2.0-alpha.1128

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1128
  - @brains/content-formatters@0.2.0-alpha.1128
  - @brains/contracts@0.2.0-alpha.1128
  - @brains/db@0.2.0-alpha.1128
  - @brains/utils@0.2.0-alpha.1128
  - @brains/job-queue@0.2.0-alpha.1128
  - @brains/messaging-service@0.2.0-alpha.1128

## 0.2.0-alpha.1127

### Patch Changes

- [#1757](https://github.com/rizom-ai/brains/pull/1757) [`62e82c3`](https://github.com/rizom-ai/brains/commit/62e82c3e9f373e29f7fa914806a7c6b47712d8c7) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The public Dashboard now shows visitors only what the production site publishes. Drafts and other unpublished records no longer appear on the knowledge map or in the record counts, and the Agent Network and proximity map name approved contacts only. Contacts under review, archived contacts and sightings stay out. Top Wishes still lists every public wish except declined ones, by title, request count, priority and status, never what was asked in full. Signed-in operators see the same as before in Studio. The production site's knowledge map and topic neighbours also leave out unpublished records.
- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1127
  - @brains/content-formatters@0.2.0-alpha.1127
  - @brains/contracts@0.2.0-alpha.1127
  - @brains/db@0.2.0-alpha.1127
  - @brains/utils@0.2.0-alpha.1127
  - @brains/job-queue@0.2.0-alpha.1127
  - @brains/messaging-service@0.2.0-alpha.1127

## 0.2.0-alpha.1126

### Patch Changes

- Updated dependencies [[`1efdb89`](https://github.com/rizom-ai/brains/commit/1efdb894973da76825f1fc0af3404fef9701b201)]:
  - @brains/contracts@0.2.0-alpha.1126
  - @brains/content-formatters@0.2.0-alpha.1126
  - @brains/job-queue@0.2.0-alpha.1126
  - @brains/messaging-service@0.2.0-alpha.1126
  - @brains/assets@0.2.0-alpha.1126
  - @brains/db@0.2.0-alpha.1126
  - @brains/utils@0.2.0-alpha.1126

## 0.2.0-alpha.1125

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1125
  - @brains/content-formatters@0.2.0-alpha.1125
  - @brains/contracts@0.2.0-alpha.1125
  - @brains/db@0.2.0-alpha.1125
  - @brains/utils@0.2.0-alpha.1125
  - @brains/job-queue@0.2.0-alpha.1125
  - @brains/messaging-service@0.2.0-alpha.1125

## 0.2.0-alpha.1124

### Patch Changes

- Updated dependencies [[`bd301a3`](https://github.com/rizom-ai/brains/commit/bd301a3972aceadedcbd3199222e8019c200555b)]:
  - @brains/contracts@0.2.0-alpha.1124
  - @brains/content-formatters@0.2.0-alpha.1124
  - @brains/job-queue@0.2.0-alpha.1124
  - @brains/messaging-service@0.2.0-alpha.1124
  - @brains/assets@0.2.0-alpha.1124
  - @brains/db@0.2.0-alpha.1124
  - @brains/utils@0.2.0-alpha.1124

## 0.2.0-alpha.1123

### Patch Changes

- Updated dependencies [[`040b21f`](https://github.com/rizom-ai/brains/commit/040b21f4a609c1513a5e55ceb37b23b522d54549)]:
  - @brains/contracts@0.2.0-alpha.1123
  - @brains/content-formatters@0.2.0-alpha.1123
  - @brains/job-queue@0.2.0-alpha.1123
  - @brains/messaging-service@0.2.0-alpha.1123
  - @brains/assets@0.2.0-alpha.1123
  - @brains/db@0.2.0-alpha.1123
  - @brains/utils@0.2.0-alpha.1123

## 0.2.0-alpha.1122

### Patch Changes

- Updated dependencies [[`143a1f9`](https://github.com/rizom-ai/brains/commit/143a1f9712905c54aa6e147626777ff6cbc6033b)]:
  - @brains/contracts@0.2.0-alpha.1122
  - @brains/content-formatters@0.2.0-alpha.1122
  - @brains/job-queue@0.2.0-alpha.1122
  - @brains/messaging-service@0.2.0-alpha.1122
  - @brains/assets@0.2.0-alpha.1122
  - @brains/db@0.2.0-alpha.1122
  - @brains/utils@0.2.0-alpha.1122

## 0.2.0-alpha.1121

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1121
  - @brains/content-formatters@0.2.0-alpha.1121
  - @brains/contracts@0.2.0-alpha.1121
  - @brains/db@0.2.0-alpha.1121
  - @brains/utils@0.2.0-alpha.1121
  - @brains/job-queue@0.2.0-alpha.1121
  - @brains/messaging-service@0.2.0-alpha.1121

## 0.2.0-alpha.1120

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1120
  - @brains/content-formatters@0.2.0-alpha.1120
  - @brains/contracts@0.2.0-alpha.1120
  - @brains/db@0.2.0-alpha.1120
  - @brains/utils@0.2.0-alpha.1120
  - @brains/job-queue@0.2.0-alpha.1120
  - @brains/messaging-service@0.2.0-alpha.1120

## 0.2.0-alpha.1119

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1119
  - @brains/content-formatters@0.2.0-alpha.1119
  - @brains/contracts@0.2.0-alpha.1119
  - @brains/db@0.2.0-alpha.1119
  - @brains/utils@0.2.0-alpha.1119
  - @brains/job-queue@0.2.0-alpha.1119
  - @brains/messaging-service@0.2.0-alpha.1119

## 0.2.0-alpha.1118

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1118
  - @brains/content-formatters@0.2.0-alpha.1118
  - @brains/contracts@0.2.0-alpha.1118
  - @brains/db@0.2.0-alpha.1118
  - @brains/utils@0.2.0-alpha.1118
  - @brains/job-queue@0.2.0-alpha.1118
  - @brains/messaging-service@0.2.0-alpha.1118

## 0.2.0-alpha.1117

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1117
  - @brains/content-formatters@0.2.0-alpha.1117
  - @brains/contracts@0.2.0-alpha.1117
  - @brains/db@0.2.0-alpha.1117
  - @brains/utils@0.2.0-alpha.1117
  - @brains/job-queue@0.2.0-alpha.1117
  - @brains/messaging-service@0.2.0-alpha.1117

## 0.2.0-alpha.1116

### Patch Changes

- Updated dependencies [[`74c4996`](https://github.com/rizom-ai/brains/commit/74c49968932f9957858d3a8c3e9c32e7704ae0ec)]:
  - @brains/contracts@0.2.0-alpha.1116
  - @brains/content-formatters@0.2.0-alpha.1116
  - @brains/job-queue@0.2.0-alpha.1116
  - @brains/messaging-service@0.2.0-alpha.1116
  - @brains/assets@0.2.0-alpha.1116
  - @brains/db@0.2.0-alpha.1116
  - @brains/utils@0.2.0-alpha.1116

## 0.2.0-alpha.1115

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1115
  - @brains/content-formatters@0.2.0-alpha.1115
  - @brains/contracts@0.2.0-alpha.1115
  - @brains/db@0.2.0-alpha.1115
  - @brains/utils@0.2.0-alpha.1115
  - @brains/job-queue@0.2.0-alpha.1115
  - @brains/messaging-service@0.2.0-alpha.1115

## 0.2.0-alpha.1114

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1114
  - @brains/content-formatters@0.2.0-alpha.1114
  - @brains/contracts@0.2.0-alpha.1114
  - @brains/db@0.2.0-alpha.1114
  - @brains/utils@0.2.0-alpha.1114
  - @brains/job-queue@0.2.0-alpha.1114
  - @brains/messaging-service@0.2.0-alpha.1114

## 0.2.0-alpha.1113

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1113
  - @brains/content-formatters@0.2.0-alpha.1113
  - @brains/contracts@0.2.0-alpha.1113
  - @brains/db@0.2.0-alpha.1113
  - @brains/utils@0.2.0-alpha.1113
  - @brains/job-queue@0.2.0-alpha.1113
  - @brains/messaging-service@0.2.0-alpha.1113

## 0.2.0-alpha.1112

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1112
  - @brains/content-formatters@0.2.0-alpha.1112
  - @brains/contracts@0.2.0-alpha.1112
  - @brains/db@0.2.0-alpha.1112
  - @brains/utils@0.2.0-alpha.1112
  - @brains/job-queue@0.2.0-alpha.1112
  - @brains/messaging-service@0.2.0-alpha.1112

## 0.2.0-alpha.1111

### Patch Changes

- [#1572](https://github.com/rizom-ai/brains/pull/1572) [`c5ce6a8`](https://github.com/rizom-ai/brains/commit/c5ce6a845245433ae7298adecf2a6edf5172beec) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Publishing an entry, changing its queue status or setting a cover or social image now leaves a block of example fields at the start of the body untouched. Only the entry's own fields change.
- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1111
  - @brains/content-formatters@0.2.0-alpha.1111
  - @brains/contracts@0.2.0-alpha.1111
  - @brains/db@0.2.0-alpha.1111
  - @brains/utils@0.2.0-alpha.1111
  - @brains/job-queue@0.2.0-alpha.1111
  - @brains/messaging-service@0.2.0-alpha.1111

## 0.2.0-alpha.1110

### Patch Changes

- [#1569](https://github.com/rizom-ai/brains/pull/1569) [`ef5b9b7`](https://github.com/rizom-ai/brains/commit/ef5b9b7415a4cd4d1c86e43d59f6842a1f579a90) Thanks [@yeehaa123](https://github.com/yeehaa123)! - If an entry changes after you read or review it, the Brain asks you to review the new version instead of applying a stale edit or deletion. A failed deletion leaves the entry's contents, translations and search index intact.
- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1110
  - @brains/content-formatters@0.2.0-alpha.1110
  - @brains/contracts@0.2.0-alpha.1110
  - @brains/db@0.2.0-alpha.1110
  - @brains/utils@0.2.0-alpha.1110
  - @brains/job-queue@0.2.0-alpha.1110
  - @brains/messaging-service@0.2.0-alpha.1110

## 0.2.0-alpha.1109

### Patch Changes

- [#1589](https://github.com/rizom-ai/brains/pull/1589) [`6982937`](https://github.com/rizom-ai/brains/commit/69829371a0474cd402d24dcfa1eba6a6797a25e4) Thanks [@yeehaa123](https://github.com/yeehaa123)! - When an AI provider rejects a key, the brain logs one actionable warning, backs off requests using that credential, and reports degraded operational health without taking the site offline. A replacement key can be used immediately, and a successful retry clears the warning.
- Updated dependencies [[`6982937`](https://github.com/rizom-ai/brains/commit/69829371a0474cd402d24dcfa1eba6a6797a25e4)]:
  - @brains/job-queue@0.2.0-alpha.1109
  - @brains/utils@0.2.0-alpha.1109
  - @brains/assets@0.2.0-alpha.1109
  - @brains/content-formatters@0.2.0-alpha.1109
  - @brains/contracts@0.2.0-alpha.1109
  - @brains/db@0.2.0-alpha.1109
  - @brains/messaging-service@0.2.0-alpha.1109

## 0.2.0-alpha.1108

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1108
  - @brains/content-formatters@0.2.0-alpha.1108
  - @brains/contracts@0.2.0-alpha.1108
  - @brains/db@0.2.0-alpha.1108
  - @brains/utils@0.2.0-alpha.1108
  - @brains/job-queue@0.2.0-alpha.1108
  - @brains/messaging-service@0.2.0-alpha.1108

## 0.2.0-alpha.1107

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1107
  - @brains/content-formatters@0.2.0-alpha.1107
  - @brains/contracts@0.2.0-alpha.1107
  - @brains/db@0.2.0-alpha.1107
  - @brains/utils@0.2.0-alpha.1107
  - @brains/job-queue@0.2.0-alpha.1107
  - @brains/messaging-service@0.2.0-alpha.1107

## 0.2.0-alpha.1106

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1106
  - @brains/content-formatters@0.2.0-alpha.1106
  - @brains/contracts@0.2.0-alpha.1106
  - @brains/db@0.2.0-alpha.1106
  - @brains/utils@0.2.0-alpha.1106
  - @brains/job-queue@0.2.0-alpha.1106
  - @brains/messaging-service@0.2.0-alpha.1106

## 0.2.0-alpha.1105

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1105
  - @brains/content-formatters@0.2.0-alpha.1105
  - @brains/contracts@0.2.0-alpha.1105
  - @brains/db@0.2.0-alpha.1105
  - @brains/utils@0.2.0-alpha.1105
  - @brains/job-queue@0.2.0-alpha.1105
  - @brains/messaging-service@0.2.0-alpha.1105

## 0.2.0-alpha.1104

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1104
  - @brains/content-formatters@0.2.0-alpha.1104
  - @brains/contracts@0.2.0-alpha.1104
  - @brains/db@0.2.0-alpha.1104
  - @brains/utils@0.2.0-alpha.1104
  - @brains/job-queue@0.2.0-alpha.1104
  - @brains/messaging-service@0.2.0-alpha.1104

## 0.2.0-alpha.1103

### Patch Changes

- [#1634](https://github.com/rizom-ai/brains/pull/1634) [`2ebdae5`](https://github.com/rizom-ai/brains/commit/2ebdae567dee2d60291ef300987225b18503512e) Thanks [@yeehaa123](https://github.com/yeehaa123)! - "Assigned to me" on the Board now reads only the member's cards, one query per column, instead of paging through every card of each status. Entity list and count filters gain `metadataIncludes`: array metadata fields holding an element whose fields all equal the given values, such as `{ assignedTo: { id } }`.
- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1103
  - @brains/content-formatters@0.2.0-alpha.1103
  - @brains/contracts@0.2.0-alpha.1103
  - @brains/db@0.2.0-alpha.1103
  - @brains/utils@0.2.0-alpha.1103
  - @brains/job-queue@0.2.0-alpha.1103
  - @brains/messaging-service@0.2.0-alpha.1103

## 0.2.0-alpha.1102

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1102
  - @brains/content-formatters@0.2.0-alpha.1102
  - @brains/contracts@0.2.0-alpha.1102
  - @brains/db@0.2.0-alpha.1102
  - @brains/utils@0.2.0-alpha.1102
  - @brains/job-queue@0.2.0-alpha.1102
  - @brains/messaging-service@0.2.0-alpha.1102

## 0.2.0-alpha.1101

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1101
  - @brains/content-formatters@0.2.0-alpha.1101
  - @brains/contracts@0.2.0-alpha.1101
  - @brains/db@0.2.0-alpha.1101
  - @brains/utils@0.2.0-alpha.1101
  - @brains/job-queue@0.2.0-alpha.1101
  - @brains/messaging-service@0.2.0-alpha.1101

## 0.2.0-alpha.1100

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1100
  - @brains/content-formatters@0.2.0-alpha.1100
  - @brains/contracts@0.2.0-alpha.1100
  - @brains/db@0.2.0-alpha.1100
  - @brains/utils@0.2.0-alpha.1100
  - @brains/job-queue@0.2.0-alpha.1100
  - @brains/messaging-service@0.2.0-alpha.1100

## 0.2.0-alpha.1099

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1099
  - @brains/content-formatters@0.2.0-alpha.1099
  - @brains/contracts@0.2.0-alpha.1099
  - @brains/db@0.2.0-alpha.1099
  - @brains/utils@0.2.0-alpha.1099
  - @brains/job-queue@0.2.0-alpha.1099
  - @brains/messaging-service@0.2.0-alpha.1099

## 0.2.0-alpha.1098

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1098
  - @brains/content-formatters@0.2.0-alpha.1098
  - @brains/contracts@0.2.0-alpha.1098
  - @brains/db@0.2.0-alpha.1098
  - @brains/utils@0.2.0-alpha.1098
  - @brains/job-queue@0.2.0-alpha.1098
  - @brains/messaging-service@0.2.0-alpha.1098

## 0.2.0-alpha.1097

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1097
  - @brains/content-formatters@0.2.0-alpha.1097
  - @brains/contracts@0.2.0-alpha.1097
  - @brains/db@0.2.0-alpha.1097
  - @brains/utils@0.2.0-alpha.1097
  - @brains/job-queue@0.2.0-alpha.1097
  - @brains/messaging-service@0.2.0-alpha.1097

## 0.2.0-alpha.1096

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1096
  - @brains/content-formatters@0.2.0-alpha.1096
  - @brains/contracts@0.2.0-alpha.1096
  - @brains/db@0.2.0-alpha.1096
  - @brains/utils@0.2.0-alpha.1096
  - @brains/job-queue@0.2.0-alpha.1096
  - @brains/messaging-service@0.2.0-alpha.1096

## 0.2.0-alpha.1095

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1095
  - @brains/content-formatters@0.2.0-alpha.1095
  - @brains/contracts@0.2.0-alpha.1095
  - @brains/db@0.2.0-alpha.1095
  - @brains/utils@0.2.0-alpha.1095
  - @brains/job-queue@0.2.0-alpha.1095
  - @brains/messaging-service@0.2.0-alpha.1095

## 0.2.0-alpha.1094

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1094
  - @brains/content-formatters@0.2.0-alpha.1094
  - @brains/contracts@0.2.0-alpha.1094
  - @brains/db@0.2.0-alpha.1094
  - @brains/utils@0.2.0-alpha.1094
  - @brains/job-queue@0.2.0-alpha.1094
  - @brains/messaging-service@0.2.0-alpha.1094

## 0.2.0-alpha.1093

### Patch Changes

- Updated dependencies []:
  - @brains/job-queue@0.2.0-alpha.1093
  - @brains/assets@0.2.0-alpha.1093
  - @brains/content-formatters@0.2.0-alpha.1093
  - @brains/contracts@0.2.0-alpha.1093
  - @brains/db@0.2.0-alpha.1093
  - @brains/utils@0.2.0-alpha.1093
  - @brains/messaging-service@0.2.0-alpha.1093

## 0.2.0-alpha.1092

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1092
  - @brains/content-formatters@0.2.0-alpha.1092
  - @brains/contracts@0.2.0-alpha.1092
  - @brains/db@0.2.0-alpha.1092
  - @brains/utils@0.2.0-alpha.1092
  - @brains/job-queue@0.2.0-alpha.1092
  - @brains/messaging-service@0.2.0-alpha.1092

## 0.2.0-alpha.1091

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1091
  - @brains/content-formatters@0.2.0-alpha.1091
  - @brains/contracts@0.2.0-alpha.1091
  - @brains/db@0.2.0-alpha.1091
  - @brains/utils@0.2.0-alpha.1091
  - @brains/job-queue@0.2.0-alpha.1091
  - @brains/messaging-service@0.2.0-alpha.1091

## 0.2.0-alpha.1090

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1090
  - @brains/content-formatters@0.2.0-alpha.1090
  - @brains/contracts@0.2.0-alpha.1090
  - @brains/db@0.2.0-alpha.1090
  - @brains/utils@0.2.0-alpha.1090
  - @brains/job-queue@0.2.0-alpha.1090
  - @brains/messaging-service@0.2.0-alpha.1090

## 0.2.0-alpha.1089

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1089
  - @brains/content-formatters@0.2.0-alpha.1089
  - @brains/contracts@0.2.0-alpha.1089
  - @brains/db@0.2.0-alpha.1089
  - @brains/utils@0.2.0-alpha.1089
  - @brains/job-queue@0.2.0-alpha.1089
  - @brains/messaging-service@0.2.0-alpha.1089

## 0.2.0-alpha.1088

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1088
  - @brains/content-formatters@0.2.0-alpha.1088
  - @brains/contracts@0.2.0-alpha.1088
  - @brains/db@0.2.0-alpha.1088
  - @brains/utils@0.2.0-alpha.1088
  - @brains/job-queue@0.2.0-alpha.1088
  - @brains/messaging-service@0.2.0-alpha.1088

## 0.2.0-alpha.1087

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1087
  - @brains/content-formatters@0.2.0-alpha.1087
  - @brains/contracts@0.2.0-alpha.1087
  - @brains/db@0.2.0-alpha.1087
  - @brains/utils@0.2.0-alpha.1087
  - @brains/job-queue@0.2.0-alpha.1087
  - @brains/messaging-service@0.2.0-alpha.1087

## 0.2.0-alpha.1086

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1086
  - @brains/content-formatters@0.2.0-alpha.1086
  - @brains/contracts@0.2.0-alpha.1086
  - @brains/db@0.2.0-alpha.1086
  - @brains/utils@0.2.0-alpha.1086
  - @brains/job-queue@0.2.0-alpha.1086
  - @brains/messaging-service@0.2.0-alpha.1086

## 0.2.0-alpha.1085

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1085
  - @brains/content-formatters@0.2.0-alpha.1085
  - @brains/contracts@0.2.0-alpha.1085
  - @brains/db@0.2.0-alpha.1085
  - @brains/utils@0.2.0-alpha.1085
  - @brains/job-queue@0.2.0-alpha.1085
  - @brains/messaging-service@0.2.0-alpha.1085

## 0.2.0-alpha.1084

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1084
  - @brains/content-formatters@0.2.0-alpha.1084
  - @brains/contracts@0.2.0-alpha.1084
  - @brains/db@0.2.0-alpha.1084
  - @brains/utils@0.2.0-alpha.1084
  - @brains/job-queue@0.2.0-alpha.1084
  - @brains/messaging-service@0.2.0-alpha.1084

## 0.2.0-alpha.1083

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1083
  - @brains/content-formatters@0.2.0-alpha.1083
  - @brains/contracts@0.2.0-alpha.1083
  - @brains/db@0.2.0-alpha.1083
  - @brains/utils@0.2.0-alpha.1083
  - @brains/job-queue@0.2.0-alpha.1083
  - @brains/messaging-service@0.2.0-alpha.1083

## 0.2.0-alpha.1082

### Patch Changes

- [#1605](https://github.com/rizom-ai/brains/pull/1605) [`1f17b89`](https://github.com/rizom-ai/brains/commit/1f17b8915c79a253386e1b5e748605dcf6c07117) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Admins can share a note, reference page, PDF or EPUB with an individual reader without changing the reader’s role or the item’s visibility. Readers can open and search those items in **Account → Shared with me**. Readers who already have Chat access can ask about selected items in a separate private conversation when encryption is configured. Revoking access also hides replies and summaries that depended on it.
- Updated dependencies [[`1f17b89`](https://github.com/rizom-ai/brains/commit/1f17b8915c79a253386e1b5e748605dcf6c07117)]:
  - @brains/contracts@0.2.0-alpha.1082
  - @brains/content-formatters@0.2.0-alpha.1082
  - @brains/job-queue@0.2.0-alpha.1082
  - @brains/messaging-service@0.2.0-alpha.1082
  - @brains/assets@0.2.0-alpha.1082
  - @brains/db@0.2.0-alpha.1082
  - @brains/utils@0.2.0-alpha.1082

## 0.2.0-alpha.1081

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1081
  - @brains/content-formatters@0.2.0-alpha.1081
  - @brains/contracts@0.2.0-alpha.1081
  - @brains/db@0.2.0-alpha.1081
  - @brains/utils@0.2.0-alpha.1081
  - @brains/job-queue@0.2.0-alpha.1081
  - @brains/messaging-service@0.2.0-alpha.1081

## 0.2.0-alpha.1080

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1080
  - @brains/content-formatters@0.2.0-alpha.1080
  - @brains/contracts@0.2.0-alpha.1080
  - @brains/db@0.2.0-alpha.1080
  - @brains/utils@0.2.0-alpha.1080
  - @brains/job-queue@0.2.0-alpha.1080
  - @brains/messaging-service@0.2.0-alpha.1080

## 0.2.0-alpha.1079

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1079
  - @brains/content-formatters@0.2.0-alpha.1079
  - @brains/contracts@0.2.0-alpha.1079
  - @brains/db@0.2.0-alpha.1079
  - @brains/utils@0.2.0-alpha.1079
  - @brains/job-queue@0.2.0-alpha.1079
  - @brains/messaging-service@0.2.0-alpha.1079

## 0.2.0-alpha.1078

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1078
  - @brains/content-formatters@0.2.0-alpha.1078
  - @brains/contracts@0.2.0-alpha.1078
  - @brains/db@0.2.0-alpha.1078
  - @brains/utils@0.2.0-alpha.1078
  - @brains/job-queue@0.2.0-alpha.1078
  - @brains/messaging-service@0.2.0-alpha.1078

## 0.2.0-alpha.1077

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1077
  - @brains/content-formatters@0.2.0-alpha.1077
  - @brains/contracts@0.2.0-alpha.1077
  - @brains/db@0.2.0-alpha.1077
  - @brains/utils@0.2.0-alpha.1077
  - @brains/job-queue@0.2.0-alpha.1077
  - @brains/messaging-service@0.2.0-alpha.1077

## 0.2.0-alpha.1076

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1076
  - @brains/content-formatters@0.2.0-alpha.1076
  - @brains/contracts@0.2.0-alpha.1076
  - @brains/db@0.2.0-alpha.1076
  - @brains/utils@0.2.0-alpha.1076
  - @brains/job-queue@0.2.0-alpha.1076
  - @brains/messaging-service@0.2.0-alpha.1076

## 0.2.0-alpha.1075

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1075
  - @brains/content-formatters@0.2.0-alpha.1075
  - @brains/contracts@0.2.0-alpha.1075
  - @brains/db@0.2.0-alpha.1075
  - @brains/utils@0.2.0-alpha.1075
  - @brains/job-queue@0.2.0-alpha.1075
  - @brains/messaging-service@0.2.0-alpha.1075

## 0.2.0-alpha.1074

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1074
  - @brains/content-formatters@0.2.0-alpha.1074
  - @brains/contracts@0.2.0-alpha.1074
  - @brains/db@0.2.0-alpha.1074
  - @brains/utils@0.2.0-alpha.1074
  - @brains/job-queue@0.2.0-alpha.1074
  - @brains/messaging-service@0.2.0-alpha.1074

## 0.2.0-alpha.1073

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1073
  - @brains/content-formatters@0.2.0-alpha.1073
  - @brains/contracts@0.2.0-alpha.1073
  - @brains/db@0.2.0-alpha.1073
  - @brains/utils@0.2.0-alpha.1073
  - @brains/job-queue@0.2.0-alpha.1073
  - @brains/messaging-service@0.2.0-alpha.1073

## 0.2.0-alpha.1072

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1072
  - @brains/content-formatters@0.2.0-alpha.1072
  - @brains/contracts@0.2.0-alpha.1072
  - @brains/db@0.2.0-alpha.1072
  - @brains/utils@0.2.0-alpha.1072
  - @brains/job-queue@0.2.0-alpha.1072
  - @brains/messaging-service@0.2.0-alpha.1072

## 0.2.0-alpha.1071

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1071
  - @brains/content-formatters@0.2.0-alpha.1071
  - @brains/contracts@0.2.0-alpha.1071
  - @brains/db@0.2.0-alpha.1071
  - @brains/utils@0.2.0-alpha.1071
  - @brains/job-queue@0.2.0-alpha.1071
  - @brains/messaging-service@0.2.0-alpha.1071

## 0.2.0-alpha.1070

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1070
  - @brains/content-formatters@0.2.0-alpha.1070
  - @brains/contracts@0.2.0-alpha.1070
  - @brains/db@0.2.0-alpha.1070
  - @brains/utils@0.2.0-alpha.1070
  - @brains/job-queue@0.2.0-alpha.1070
  - @brains/messaging-service@0.2.0-alpha.1070

## 0.2.0-alpha.1069

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1069
  - @brains/content-formatters@0.2.0-alpha.1069
  - @brains/contracts@0.2.0-alpha.1069
  - @brains/db@0.2.0-alpha.1069
  - @brains/utils@0.2.0-alpha.1069
  - @brains/job-queue@0.2.0-alpha.1069
  - @brains/messaging-service@0.2.0-alpha.1069

## 0.2.0-alpha.1068

### Patch Changes

- Updated dependencies [[`ce22989`](https://github.com/rizom-ai/brains/commit/ce22989793927184f25e0b755df7cb52dfb73d7a)]:
  - @brains/contracts@0.2.0-alpha.1068
  - @brains/content-formatters@0.2.0-alpha.1068
  - @brains/job-queue@0.2.0-alpha.1068
  - @brains/messaging-service@0.2.0-alpha.1068
  - @brains/assets@0.2.0-alpha.1068
  - @brains/db@0.2.0-alpha.1068
  - @brains/utils@0.2.0-alpha.1068

## 0.2.0-alpha.1067

### Patch Changes

- [#1543](https://github.com/rizom-ai/brains/pull/1543) [`09dfc66`](https://github.com/rizom-ai/brains/commit/09dfc66a3d460d4b3f63595ba8aa53ad40a44edc) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A brain now starts even when one stored entity cannot be rewritten without its retired fields. That entity is skipped and named in the log, keeps reading as before, and the rest are rewritten; the brain logs how many were skipped. A failure while bringing stored entities to their current form after startup content is in place is also logged without holding the brain back: its defaults are still created and the site, onboarding and other plugins that wait for startup content start as usual.
- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1067
  - @brains/content-formatters@0.2.0-alpha.1067
  - @brains/contracts@0.2.0-alpha.1067
  - @brains/db@0.2.0-alpha.1067
  - @brains/utils@0.2.0-alpha.1067
  - @brains/job-queue@0.2.0-alpha.1067
  - @brains/messaging-service@0.2.0-alpha.1067

## 0.2.0-alpha.1066

### Patch Changes

- [#1547](https://github.com/rizom-ai/brains/pull/1547) [`f21ca58`](https://github.com/rizom-ai/brains/commit/f21ca589fe5219ef5e0850f33c6175e955716353) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A note, post, link, project, deck or any other entry whose text opens with a horizontal rule (`---`) is now saved exactly as written, including text that opens with a block of `key: value` lines between two rules. Before, that opening block was read as the entry's frontmatter: it disappeared from the body, turned into stray header fields, could change the entry's status or visibility, and a lone opening rule could make the save fail.

  **Breaking for anyone driving a brain through MCP or the tool API:** a whole file (frontmatter and body) sent as `content` to `system_update`, or as a `text` source to `system_create`, is now stored as body text, its frontmatter included. Send it with the document form instead: the `document` operation on `system_update`, or `source.kind: "document"` on `system_create`.

  This changes what a write means. Every write now says whether it hands in a body or a whole document, and the brain no longer guesses from the text:

  - `system_create` with `source.kind: "text"` and `system_update` with the `content` operation take a body. It is stored under the entry's own header and is never read for frontmatter.
  - To write a complete markdown document, frontmatter included, use `source.kind: "document"` on `system_create` or the new `document` operation on `system_update`. An assistant or script that sent a full document as `content` or as `text` must switch to these, or its frontmatter is stored as body text. A pasted message is read as a document only when it is selected with `boundaryMode: "frontmatter"`.
  - Plugin code that writes a complete file passes `contentForm: "document"`: in the options of `createEntity`, `updateEntity` and `upsertEntity`, beside `content` in `entities.create` and `entities.update`, and in a create route's `create` answer. Content written without it is a body. A read with `source: true` returns a whole document, so writing it back needs `contentForm: "document"` too.
  - Files are always whole documents: directory sync, `brain vault`, the Obsidian and Neovim plugins and every other WebDAV client keep working unchanged, because the brain treats what they save as a document on its side. Studio's editor does the same.

  An entry that states no fields and opens with a rule is stored under an empty header (`---`, `{}`, `---`), so a file synced to disk gains those three lines; an entry with no fields and an ordinary body is still stored with no header at all. In a stored file, a leading block that holds prose, a list or a single value rather than fields, or that no second rule closes, is read as body text instead of as a malformed header.

- Updated dependencies [[`f21ca58`](https://github.com/rizom-ai/brains/commit/f21ca589fe5219ef5e0850f33c6175e955716353)]:
  - @brains/utils@0.2.0-alpha.1066
  - @brains/assets@0.2.0-alpha.1066
  - @brains/content-formatters@0.2.0-alpha.1066
  - @brains/contracts@0.2.0-alpha.1066
  - @brains/db@0.2.0-alpha.1066
  - @brains/job-queue@0.2.0-alpha.1066
  - @brains/messaging-service@0.2.0-alpha.1066

## 0.2.0-alpha.1065

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1065
  - @brains/content-formatters@0.2.0-alpha.1065
  - @brains/contracts@0.2.0-alpha.1065
  - @brains/db@0.2.0-alpha.1065
  - @brains/utils@0.2.0-alpha.1065
  - @brains/job-queue@0.2.0-alpha.1065
  - @brains/messaging-service@0.2.0-alpha.1065

## 0.2.0-alpha.1064

### Patch Changes

- Updated dependencies [[`fe26752`](https://github.com/rizom-ai/brains/commit/fe267520aa91cd58c9c52c692aed36bd878e714b)]:
  - @brains/utils@0.2.0-alpha.1064
  - @brains/assets@0.2.0-alpha.1064
  - @brains/content-formatters@0.2.0-alpha.1064
  - @brains/contracts@0.2.0-alpha.1064
  - @brains/db@0.2.0-alpha.1064
  - @brains/job-queue@0.2.0-alpha.1064
  - @brains/messaging-service@0.2.0-alpha.1064

## 0.2.0-alpha.1063

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1063
  - @brains/content-formatters@0.2.0-alpha.1063
  - @brains/contracts@0.2.0-alpha.1063
  - @brains/db@0.2.0-alpha.1063
  - @brains/utils@0.2.0-alpha.1063
  - @brains/job-queue@0.2.0-alpha.1063
  - @brains/messaging-service@0.2.0-alpha.1063

## 0.2.0-alpha.1062

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1062
  - @brains/content-formatters@0.2.0-alpha.1062
  - @brains/contracts@0.2.0-alpha.1062
  - @brains/db@0.2.0-alpha.1062
  - @brains/utils@0.2.0-alpha.1062
  - @brains/job-queue@0.2.0-alpha.1062
  - @brains/messaging-service@0.2.0-alpha.1062

## 0.2.0-alpha.1061

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1061
  - @brains/content-formatters@0.2.0-alpha.1061
  - @brains/contracts@0.2.0-alpha.1061
  - @brains/db@0.2.0-alpha.1061
  - @brains/utils@0.2.0-alpha.1061
  - @brains/job-queue@0.2.0-alpha.1061
  - @brains/messaging-service@0.2.0-alpha.1061

## 0.2.0-alpha.1060

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1060
  - @brains/content-formatters@0.2.0-alpha.1060
  - @brains/contracts@0.2.0-alpha.1060
  - @brains/db@0.2.0-alpha.1060
  - @brains/utils@0.2.0-alpha.1060
  - @brains/job-queue@0.2.0-alpha.1060
  - @brains/messaging-service@0.2.0-alpha.1060

## 0.2.0-alpha.1059

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1059
  - @brains/content-formatters@0.2.0-alpha.1059
  - @brains/contracts@0.2.0-alpha.1059
  - @brains/db@0.2.0-alpha.1059
  - @brains/utils@0.2.0-alpha.1059
  - @brains/job-queue@0.2.0-alpha.1059
  - @brains/messaging-service@0.2.0-alpha.1059

## 0.2.0-alpha.1058

### Patch Changes

- Updated dependencies [[`1bbfe78`](https://github.com/rizom-ai/brains/commit/1bbfe7852ee4d3d3b847453387a2695fdaf594bf)]:
  - @brains/contracts@0.2.0-alpha.1058
  - @brains/content-formatters@0.2.0-alpha.1058
  - @brains/job-queue@0.2.0-alpha.1058
  - @brains/messaging-service@0.2.0-alpha.1058
  - @brains/assets@0.2.0-alpha.1058
  - @brains/db@0.2.0-alpha.1058
  - @brains/utils@0.2.0-alpha.1058

## 0.2.0-alpha.1057

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1057
  - @brains/content-formatters@0.2.0-alpha.1057
  - @brains/contracts@0.2.0-alpha.1057
  - @brains/db@0.2.0-alpha.1057
  - @brains/utils@0.2.0-alpha.1057
  - @brains/job-queue@0.2.0-alpha.1057
  - @brains/messaging-service@0.2.0-alpha.1057

## 0.2.0-alpha.1056

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1056
  - @brains/content-formatters@0.2.0-alpha.1056
  - @brains/contracts@0.2.0-alpha.1056
  - @brains/db@0.2.0-alpha.1056
  - @brains/utils@0.2.0-alpha.1056
  - @brains/job-queue@0.2.0-alpha.1056
  - @brains/messaging-service@0.2.0-alpha.1056

## 0.2.0-alpha.1055

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1055
  - @brains/content-formatters@0.2.0-alpha.1055
  - @brains/contracts@0.2.0-alpha.1055
  - @brains/db@0.2.0-alpha.1055
  - @brains/utils@0.2.0-alpha.1055
  - @brains/job-queue@0.2.0-alpha.1055
  - @brains/messaging-service@0.2.0-alpha.1055

## 0.2.0-alpha.1054

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1054
  - @brains/content-formatters@0.2.0-alpha.1054
  - @brains/contracts@0.2.0-alpha.1054
  - @brains/db@0.2.0-alpha.1054
  - @brains/utils@0.2.0-alpha.1054
  - @brains/job-queue@0.2.0-alpha.1054
  - @brains/messaging-service@0.2.0-alpha.1054

## 0.2.0-alpha.1053

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1053
  - @brains/content-formatters@0.2.0-alpha.1053
  - @brains/contracts@0.2.0-alpha.1053
  - @brains/db@0.2.0-alpha.1053
  - @brains/utils@0.2.0-alpha.1053
  - @brains/job-queue@0.2.0-alpha.1053
  - @brains/messaging-service@0.2.0-alpha.1053

## 0.2.0-alpha.1052

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1052
  - @brains/content-formatters@0.2.0-alpha.1052
  - @brains/contracts@0.2.0-alpha.1052
  - @brains/db@0.2.0-alpha.1052
  - @brains/utils@0.2.0-alpha.1052
  - @brains/job-queue@0.2.0-alpha.1052
  - @brains/messaging-service@0.2.0-alpha.1052

## 0.2.0-alpha.1051

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1051
  - @brains/content-formatters@0.2.0-alpha.1051
  - @brains/contracts@0.2.0-alpha.1051
  - @brains/db@0.2.0-alpha.1051
  - @brains/utils@0.2.0-alpha.1051
  - @brains/job-queue@0.2.0-alpha.1051
  - @brains/messaging-service@0.2.0-alpha.1051

## 0.2.0-alpha.1050

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1050
  - @brains/content-formatters@0.2.0-alpha.1050
  - @brains/contracts@0.2.0-alpha.1050
  - @brains/db@0.2.0-alpha.1050
  - @brains/utils@0.2.0-alpha.1050
  - @brains/job-queue@0.2.0-alpha.1050
  - @brains/messaging-service@0.2.0-alpha.1050

## 0.2.0-alpha.1049

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1049
  - @brains/content-formatters@0.2.0-alpha.1049
  - @brains/contracts@0.2.0-alpha.1049
  - @brains/db@0.2.0-alpha.1049
  - @brains/utils@0.2.0-alpha.1049
  - @brains/job-queue@0.2.0-alpha.1049
  - @brains/messaging-service@0.2.0-alpha.1049

## 0.2.0-alpha.1048

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1048
  - @brains/content-formatters@0.2.0-alpha.1048
  - @brains/contracts@0.2.0-alpha.1048
  - @brains/db@0.2.0-alpha.1048
  - @brains/utils@0.2.0-alpha.1048
  - @brains/job-queue@0.2.0-alpha.1048
  - @brains/messaging-service@0.2.0-alpha.1048

## 0.2.0-alpha.1047

### Patch Changes

- Updated dependencies [[`5989bc9`](https://github.com/rizom-ai/brains/commit/5989bc94c422c0990e06a233460700ee3e191c99)]:
  - @brains/utils@0.2.0-alpha.1047
  - @brains/assets@0.2.0-alpha.1047
  - @brains/content-formatters@0.2.0-alpha.1047
  - @brains/contracts@0.2.0-alpha.1047
  - @brains/db@0.2.0-alpha.1047
  - @brains/job-queue@0.2.0-alpha.1047
  - @brains/messaging-service@0.2.0-alpha.1047

## 0.2.0-alpha.1046

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1046
  - @brains/content-formatters@0.2.0-alpha.1046
  - @brains/contracts@0.2.0-alpha.1046
  - @brains/db@0.2.0-alpha.1046
  - @brains/utils@0.2.0-alpha.1046
  - @brains/job-queue@0.2.0-alpha.1046
  - @brains/messaging-service@0.2.0-alpha.1046

## 0.2.0-alpha.1045

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1045
  - @brains/content-formatters@0.2.0-alpha.1045
  - @brains/contracts@0.2.0-alpha.1045
  - @brains/db@0.2.0-alpha.1045
  - @brains/utils@0.2.0-alpha.1045
  - @brains/job-queue@0.2.0-alpha.1045
  - @brains/messaging-service@0.2.0-alpha.1045

## 0.2.0-alpha.1044

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1044
  - @brains/content-formatters@0.2.0-alpha.1044
  - @brains/contracts@0.2.0-alpha.1044
  - @brains/db@0.2.0-alpha.1044
  - @brains/utils@0.2.0-alpha.1044
  - @brains/job-queue@0.2.0-alpha.1044
  - @brains/messaging-service@0.2.0-alpha.1044

## 0.2.0-alpha.1043

### Patch Changes

- Updated dependencies [[`a48b5fb`](https://github.com/rizom-ai/brains/commit/a48b5fb00680c1c259ef1bb4f8233b6fde8f4604)]:
  - @brains/contracts@0.2.0-alpha.1043
  - @brains/content-formatters@0.2.0-alpha.1043
  - @brains/job-queue@0.2.0-alpha.1043
  - @brains/messaging-service@0.2.0-alpha.1043
  - @brains/assets@0.2.0-alpha.1043
  - @brains/db@0.2.0-alpha.1043
  - @brains/utils@0.2.0-alpha.1043

## 0.2.0-alpha.1042

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1042
  - @brains/content-formatters@0.2.0-alpha.1042
  - @brains/contracts@0.2.0-alpha.1042
  - @brains/db@0.2.0-alpha.1042
  - @brains/utils@0.2.0-alpha.1042
  - @brains/job-queue@0.2.0-alpha.1042
  - @brains/messaging-service@0.2.0-alpha.1042

## 0.2.0-alpha.1041

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1041
  - @brains/content-formatters@0.2.0-alpha.1041
  - @brains/contracts@0.2.0-alpha.1041
  - @brains/db@0.2.0-alpha.1041
  - @brains/utils@0.2.0-alpha.1041
  - @brains/job-queue@0.2.0-alpha.1041
  - @brains/messaging-service@0.2.0-alpha.1041

## 0.2.0-alpha.1040

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1040
  - @brains/content-formatters@0.2.0-alpha.1040
  - @brains/contracts@0.2.0-alpha.1040
  - @brains/db@0.2.0-alpha.1040
  - @brains/utils@0.2.0-alpha.1040
  - @brains/job-queue@0.2.0-alpha.1040
  - @brains/messaging-service@0.2.0-alpha.1040

## 0.2.0-alpha.1039

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1039
  - @brains/content-formatters@0.2.0-alpha.1039
  - @brains/contracts@0.2.0-alpha.1039
  - @brains/db@0.2.0-alpha.1039
  - @brains/utils@0.2.0-alpha.1039
  - @brains/job-queue@0.2.0-alpha.1039
  - @brains/messaging-service@0.2.0-alpha.1039

## 0.2.0-alpha.1038

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1038
  - @brains/content-formatters@0.2.0-alpha.1038
  - @brains/contracts@0.2.0-alpha.1038
  - @brains/db@0.2.0-alpha.1038
  - @brains/utils@0.2.0-alpha.1038
  - @brains/job-queue@0.2.0-alpha.1038
  - @brains/messaging-service@0.2.0-alpha.1038

## 0.2.0-alpha.1037

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1037
  - @brains/content-formatters@0.2.0-alpha.1037
  - @brains/contracts@0.2.0-alpha.1037
  - @brains/db@0.2.0-alpha.1037
  - @brains/utils@0.2.0-alpha.1037
  - @brains/job-queue@0.2.0-alpha.1037
  - @brains/messaging-service@0.2.0-alpha.1037

## 0.2.0-alpha.1036

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1036
  - @brains/content-formatters@0.2.0-alpha.1036
  - @brains/contracts@0.2.0-alpha.1036
  - @brains/db@0.2.0-alpha.1036
  - @brains/utils@0.2.0-alpha.1036
  - @brains/job-queue@0.2.0-alpha.1036
  - @brains/messaging-service@0.2.0-alpha.1036

## 0.2.0-alpha.1035

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1035
  - @brains/content-formatters@0.2.0-alpha.1035
  - @brains/contracts@0.2.0-alpha.1035
  - @brains/db@0.2.0-alpha.1035
  - @brains/utils@0.2.0-alpha.1035
  - @brains/job-queue@0.2.0-alpha.1035
  - @brains/messaging-service@0.2.0-alpha.1035

## 0.2.0-alpha.1034

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1034
  - @brains/content-formatters@0.2.0-alpha.1034
  - @brains/contracts@0.2.0-alpha.1034
  - @brains/db@0.2.0-alpha.1034
  - @brains/utils@0.2.0-alpha.1034
  - @brains/job-queue@0.2.0-alpha.1034
  - @brains/messaging-service@0.2.0-alpha.1034

## 0.2.0-alpha.1033

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1033
  - @brains/content-formatters@0.2.0-alpha.1033
  - @brains/contracts@0.2.0-alpha.1033
  - @brains/db@0.2.0-alpha.1033
  - @brains/utils@0.2.0-alpha.1033
  - @brains/job-queue@0.2.0-alpha.1033
  - @brains/messaging-service@0.2.0-alpha.1033

## 0.2.0-alpha.1032

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1032
  - @brains/content-formatters@0.2.0-alpha.1032
  - @brains/contracts@0.2.0-alpha.1032
  - @brains/db@0.2.0-alpha.1032
  - @brains/utils@0.2.0-alpha.1032
  - @brains/job-queue@0.2.0-alpha.1032
  - @brains/messaging-service@0.2.0-alpha.1032

## 0.2.0-alpha.1031

### Patch Changes

- [#1503](https://github.com/rizom-ai/brains/pull/1503) [`33902d7`](https://github.com/rizom-ai/brains/commit/33902d7a5d79dbd4dfca7d92087719bd343195cd) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Keep comments, quoted values and inline lists in a note's YAML when importing it or editing its prose without changing its metadata. A changed audience still takes precedence over the file header.
- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1031
  - @brains/content-formatters@0.2.0-alpha.1031
  - @brains/contracts@0.2.0-alpha.1031
  - @brains/db@0.2.0-alpha.1031
  - @brains/utils@0.2.0-alpha.1031
  - @brains/job-queue@0.2.0-alpha.1031
  - @brains/messaging-service@0.2.0-alpha.1031

## 0.2.0-alpha.1030

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1030
  - @brains/content-formatters@0.2.0-alpha.1030
  - @brains/contracts@0.2.0-alpha.1030
  - @brains/db@0.2.0-alpha.1030
  - @brains/utils@0.2.0-alpha.1030
  - @brains/job-queue@0.2.0-alpha.1030
  - @brains/messaging-service@0.2.0-alpha.1030

## 0.2.0-alpha.1029

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1029
  - @brains/content-formatters@0.2.0-alpha.1029
  - @brains/contracts@0.2.0-alpha.1029
  - @brains/db@0.2.0-alpha.1029
  - @brains/utils@0.2.0-alpha.1029
  - @brains/job-queue@0.2.0-alpha.1029
  - @brains/messaging-service@0.2.0-alpha.1029

## 0.2.0-alpha.1028

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1028
  - @brains/content-formatters@0.2.0-alpha.1028
  - @brains/contracts@0.2.0-alpha.1028
  - @brains/db@0.2.0-alpha.1028
  - @brains/utils@0.2.0-alpha.1028
  - @brains/job-queue@0.2.0-alpha.1028
  - @brains/messaging-service@0.2.0-alpha.1028

## 0.2.0-alpha.1027

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1027
  - @brains/content-formatters@0.2.0-alpha.1027
  - @brains/contracts@0.2.0-alpha.1027
  - @brains/db@0.2.0-alpha.1027
  - @brains/utils@0.2.0-alpha.1027
  - @brains/job-queue@0.2.0-alpha.1027
  - @brains/messaging-service@0.2.0-alpha.1027

## 0.2.0-alpha.1026

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1026
  - @brains/content-formatters@0.2.0-alpha.1026
  - @brains/contracts@0.2.0-alpha.1026
  - @brains/db@0.2.0-alpha.1026
  - @brains/utils@0.2.0-alpha.1026
  - @brains/job-queue@0.2.0-alpha.1026
  - @brains/messaging-service@0.2.0-alpha.1026

## 0.2.0-alpha.1025

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1025
  - @brains/content-formatters@0.2.0-alpha.1025
  - @brains/contracts@0.2.0-alpha.1025
  - @brains/db@0.2.0-alpha.1025
  - @brains/utils@0.2.0-alpha.1025
  - @brains/job-queue@0.2.0-alpha.1025
  - @brains/messaging-service@0.2.0-alpha.1025

## 0.2.0-alpha.1024

### Patch Changes

- Updated dependencies [[`9b9302f`](https://github.com/rizom-ai/brains/commit/9b9302f552afc2f80387ec3e162d425e4d287b54)]:
  - @brains/contracts@0.2.0-alpha.1024
  - @brains/content-formatters@0.2.0-alpha.1024
  - @brains/job-queue@0.2.0-alpha.1024
  - @brains/messaging-service@0.2.0-alpha.1024
  - @brains/assets@0.2.0-alpha.1024
  - @brains/db@0.2.0-alpha.1024
  - @brains/utils@0.2.0-alpha.1024

## 0.2.0-alpha.1023

### Patch Changes

- Updated dependencies [[`46eec78`](https://github.com/rizom-ai/brains/commit/46eec78f15d95e670f33b5970236c292dc768b50)]:
  - @brains/contracts@0.2.0-alpha.1023
  - @brains/content-formatters@0.2.0-alpha.1023
  - @brains/job-queue@0.2.0-alpha.1023
  - @brains/messaging-service@0.2.0-alpha.1023
  - @brains/assets@0.2.0-alpha.1023
  - @brains/db@0.2.0-alpha.1023
  - @brains/utils@0.2.0-alpha.1023

## 0.2.0-alpha.1022

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1022
  - @brains/content-formatters@0.2.0-alpha.1022
  - @brains/contracts@0.2.0-alpha.1022
  - @brains/db@0.2.0-alpha.1022
  - @brains/utils@0.2.0-alpha.1022
  - @brains/job-queue@0.2.0-alpha.1022
  - @brains/messaging-service@0.2.0-alpha.1022

## 0.2.0-alpha.1021

### Patch Changes

- [#1486](https://github.com/rizom-ai/brains/pull/1486) [`3987c2c`](https://github.com/rizom-ai/brains/commit/3987c2c7143f1f9190dd14085ef73e2675d47918) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Connect AI providers in Studio and select operator-approved models for the next full restart. Model changes are shared by the web process and its workers. Embedding changes require explicit confirmation and show search indexing progress.
- Updated dependencies [[`3987c2c`](https://github.com/rizom-ai/brains/commit/3987c2c7143f1f9190dd14085ef73e2675d47918)]:
  - @brains/contracts@0.2.0-alpha.1021
  - @brains/content-formatters@0.2.0-alpha.1021
  - @brains/job-queue@0.2.0-alpha.1021
  - @brains/messaging-service@0.2.0-alpha.1021
  - @brains/assets@0.2.0-alpha.1021
  - @brains/db@0.2.0-alpha.1021
  - @brains/utils@0.2.0-alpha.1021

## 0.2.0-alpha.1020

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1020
  - @brains/content-formatters@0.2.0-alpha.1020
  - @brains/contracts@0.2.0-alpha.1020
  - @brains/db@0.2.0-alpha.1020
  - @brains/utils@0.2.0-alpha.1020
  - @brains/job-queue@0.2.0-alpha.1020
  - @brains/messaging-service@0.2.0-alpha.1020

## 0.2.0-alpha.1019

### Patch Changes

- Updated dependencies [[`69f451a`](https://github.com/rizom-ai/brains/commit/69f451abdf85faa4e62784b3d98be576de990dee)]:
  - @brains/contracts@0.2.0-alpha.1019
  - @brains/content-formatters@0.2.0-alpha.1019
  - @brains/job-queue@0.2.0-alpha.1019
  - @brains/messaging-service@0.2.0-alpha.1019
  - @brains/assets@0.2.0-alpha.1019
  - @brains/db@0.2.0-alpha.1019
  - @brains/utils@0.2.0-alpha.1019

## 0.2.0-alpha.1018

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1018
  - @brains/content-formatters@0.2.0-alpha.1018
  - @brains/contracts@0.2.0-alpha.1018
  - @brains/db@0.2.0-alpha.1018
  - @brains/utils@0.2.0-alpha.1018
  - @brains/job-queue@0.2.0-alpha.1018
  - @brains/messaging-service@0.2.0-alpha.1018

## 0.2.0-alpha.1017

### Patch Changes

- Updated dependencies [[`e30222b`](https://github.com/rizom-ai/brains/commit/e30222bd3016aec284cdc161a3117bacede3914c)]:
  - @brains/contracts@0.2.0-alpha.1017
  - @brains/content-formatters@0.2.0-alpha.1017
  - @brains/job-queue@0.2.0-alpha.1017
  - @brains/messaging-service@0.2.0-alpha.1017
  - @brains/assets@0.2.0-alpha.1017
  - @brains/db@0.2.0-alpha.1017
  - @brains/utils@0.2.0-alpha.1017

## 0.2.0-alpha.1016

### Patch Changes

- [#1477](https://github.com/rizom-ai/brains/pull/1477) [`6bb1f13`](https://github.com/rizom-ai/brains/commit/6bb1f135db047e369057e4d1e77bf71e4bc1a866) Thanks [@yeehaa123](https://github.com/yeehaa123)! - An entity type can declare `deletedHistory: "purged"`: a deleted record's file then leaves the content repo's history too, not only its last commit. Directory sync takes every deleted file of such a type out of every commit of the branch and force-pushes over the remote head it has merged, once one was deleted `historyPurgeDelay` hours ago (24 by default), so a day's deletions are one rewrite. The reconciliation checkpoint is carried onto the rewritten commits, and the checkout's unreachable objects are pruned. Paperstage talks, the pictures drawn for them and claims purge their deleted history, and a deleted talk takes the drawings no other talk or set shows.
- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1016
  - @brains/content-formatters@0.2.0-alpha.1016
  - @brains/contracts@0.2.0-alpha.1016
  - @brains/db@0.2.0-alpha.1016
  - @brains/utils@0.2.0-alpha.1016
  - @brains/job-queue@0.2.0-alpha.1016
  - @brains/messaging-service@0.2.0-alpha.1016

## 0.2.0-alpha.1015

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1015
  - @brains/content-formatters@0.2.0-alpha.1015
  - @brains/contracts@0.2.0-alpha.1015
  - @brains/db@0.2.0-alpha.1015
  - @brains/utils@0.2.0-alpha.1015
  - @brains/job-queue@0.2.0-alpha.1015
  - @brains/messaging-service@0.2.0-alpha.1015

## 0.2.0-alpha.1014

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1014
  - @brains/content-formatters@0.2.0-alpha.1014
  - @brains/contracts@0.2.0-alpha.1014
  - @brains/db@0.2.0-alpha.1014
  - @brains/utils@0.2.0-alpha.1014
  - @brains/job-queue@0.2.0-alpha.1014
  - @brains/messaging-service@0.2.0-alpha.1014

## 0.2.0-alpha.1013

### Patch Changes

- Updated dependencies [[`a1107a0`](https://github.com/rizom-ai/brains/commit/a1107a0b7fbb1ff9f70f9c654732113c8a589f16)]:
  - @brains/contracts@0.2.0-alpha.1013
  - @brains/content-formatters@0.2.0-alpha.1013
  - @brains/job-queue@0.2.0-alpha.1013
  - @brains/messaging-service@0.2.0-alpha.1013
  - @brains/assets@0.2.0-alpha.1013
  - @brains/db@0.2.0-alpha.1013
  - @brains/utils@0.2.0-alpha.1013

## 0.2.0-alpha.1012

### Patch Changes

- Updated dependencies [[`c375c00`](https://github.com/rizom-ai/brains/commit/c375c006135f3d1e87b65e7f3334de9b4721d415)]:
  - @brains/contracts@0.2.0-alpha.1012
  - @brains/content-formatters@0.2.0-alpha.1012
  - @brains/job-queue@0.2.0-alpha.1012
  - @brains/messaging-service@0.2.0-alpha.1012
  - @brains/assets@0.2.0-alpha.1012
  - @brains/db@0.2.0-alpha.1012
  - @brains/utils@0.2.0-alpha.1012

## 0.2.0-alpha.1011

### Patch Changes

- Updated dependencies [[`e98aa6c`](https://github.com/rizom-ai/brains/commit/e98aa6c6724196355561fb802abb6d4419844c7a)]:
  - @brains/utils@0.2.0-alpha.1011
  - @brains/assets@0.2.0-alpha.1011
  - @brains/content-formatters@0.2.0-alpha.1011
  - @brains/contracts@0.2.0-alpha.1011
  - @brains/db@0.2.0-alpha.1011
  - @brains/job-queue@0.2.0-alpha.1011
  - @brains/messaging-service@0.2.0-alpha.1011

## 0.2.0-alpha.1010

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1010
  - @brains/content-formatters@0.2.0-alpha.1010
  - @brains/contracts@0.2.0-alpha.1010
  - @brains/db@0.2.0-alpha.1010
  - @brains/utils@0.2.0-alpha.1010
  - @brains/job-queue@0.2.0-alpha.1010
  - @brains/messaging-service@0.2.0-alpha.1010

## 0.2.0-alpha.1009

### Patch Changes

- Updated dependencies [[`04ff979`](https://github.com/rizom-ai/brains/commit/04ff979c91c7d27c02f775d86623f58515f59264), [`f0350f4`](https://github.com/rizom-ai/brains/commit/f0350f4cd30eccdacbb04fb72e34359884c1206d)]:
  - @brains/contracts@0.2.0-alpha.1009
  - @brains/utils@0.2.0-alpha.1009
  - @brains/content-formatters@0.2.0-alpha.1009
  - @brains/job-queue@0.2.0-alpha.1009
  - @brains/messaging-service@0.2.0-alpha.1009
  - @brains/assets@0.2.0-alpha.1009
  - @brains/db@0.2.0-alpha.1009

## 0.2.0-alpha.1008

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1008
  - @brains/content-formatters@0.2.0-alpha.1008
  - @brains/contracts@0.2.0-alpha.1008
  - @brains/db@0.2.0-alpha.1008
  - @brains/utils@0.2.0-alpha.1008
  - @brains/job-queue@0.2.0-alpha.1008
  - @brains/messaging-service@0.2.0-alpha.1008

## 0.2.0-alpha.1007

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1007
  - @brains/content-formatters@0.2.0-alpha.1007
  - @brains/contracts@0.2.0-alpha.1007
  - @brains/db@0.2.0-alpha.1007
  - @brains/utils@0.2.0-alpha.1007
  - @brains/job-queue@0.2.0-alpha.1007
  - @brains/messaging-service@0.2.0-alpha.1007

## 0.2.0-alpha.1006

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1006
  - @brains/content-formatters@0.2.0-alpha.1006
  - @brains/contracts@0.2.0-alpha.1006
  - @brains/db@0.2.0-alpha.1006
  - @brains/utils@0.2.0-alpha.1006
  - @brains/job-queue@0.2.0-alpha.1006
  - @brains/messaging-service@0.2.0-alpha.1006

## 0.2.0-alpha.1005

### Patch Changes

- Updated dependencies [[`841b5b3`](https://github.com/rizom-ai/brains/commit/841b5b384dc7c0d8e66898d3ed51060bc9235292), [`4a30f40`](https://github.com/rizom-ai/brains/commit/4a30f40e7a3ace0af2d7b2a7bc0a1a9e6d948ca4)]:
  - @brains/contracts@0.2.0-alpha.1005
  - @brains/content-formatters@0.2.0-alpha.1005
  - @brains/job-queue@0.2.0-alpha.1005
  - @brains/messaging-service@0.2.0-alpha.1005
  - @brains/assets@0.2.0-alpha.1005
  - @brains/db@0.2.0-alpha.1005
  - @brains/utils@0.2.0-alpha.1005

## 0.2.0-alpha.1004

### Patch Changes

- Updated dependencies [[`c10e3b5`](https://github.com/rizom-ai/brains/commit/c10e3b57b4c195c067ad8988cf9534a93d9f6d83)]:
  - @brains/contracts@0.2.0-alpha.1004
  - @brains/content-formatters@0.2.0-alpha.1004
  - @brains/job-queue@0.2.0-alpha.1004
  - @brains/messaging-service@0.2.0-alpha.1004
  - @brains/assets@0.2.0-alpha.1004
  - @brains/db@0.2.0-alpha.1004
  - @brains/utils@0.2.0-alpha.1004

## 0.2.0-alpha.1003

### Patch Changes

- Updated dependencies [[`5efb898`](https://github.com/rizom-ai/brains/commit/5efb898864de78b70f194505b2c14475d4e3dbb2)]:
  - @brains/utils@0.2.0-alpha.1003
  - @brains/assets@0.2.0-alpha.1003
  - @brains/content-formatters@0.2.0-alpha.1003
  - @brains/contracts@0.2.0-alpha.1003
  - @brains/db@0.2.0-alpha.1003
  - @brains/job-queue@0.2.0-alpha.1003
  - @brains/messaging-service@0.2.0-alpha.1003

## 0.2.0-alpha.1002

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1002
  - @brains/content-formatters@0.2.0-alpha.1002
  - @brains/contracts@0.2.0-alpha.1002
  - @brains/db@0.2.0-alpha.1002
  - @brains/utils@0.2.0-alpha.1002
  - @brains/job-queue@0.2.0-alpha.1002
  - @brains/messaging-service@0.2.0-alpha.1002

## 0.2.0-alpha.1001

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1001
  - @brains/content-formatters@0.2.0-alpha.1001
  - @brains/contracts@0.2.0-alpha.1001
  - @brains/db@0.2.0-alpha.1001
  - @brains/utils@0.2.0-alpha.1001
  - @brains/job-queue@0.2.0-alpha.1001
  - @brains/messaging-service@0.2.0-alpha.1001

## 0.2.0-alpha.1000

### Patch Changes

- Updated dependencies []:
  - @brains/job-queue@0.2.0-alpha.1000
  - @brains/assets@0.2.0-alpha.1000
  - @brains/content-formatters@0.2.0-alpha.1000
  - @brains/contracts@0.2.0-alpha.1000
  - @brains/db@0.2.0-alpha.1000
  - @brains/utils@0.2.0-alpha.1000
  - @brains/messaging-service@0.2.0-alpha.1000

## 0.2.0-alpha.999

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.999
  - @brains/content-formatters@0.2.0-alpha.999
  - @brains/contracts@0.2.0-alpha.999
  - @brains/db@0.2.0-alpha.999
  - @brains/utils@0.2.0-alpha.999
  - @brains/job-queue@0.2.0-alpha.999
  - @brains/messaging-service@0.2.0-alpha.999

## 0.2.0-alpha.998

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.998
  - @brains/content-formatters@0.2.0-alpha.998
  - @brains/contracts@0.2.0-alpha.998
  - @brains/db@0.2.0-alpha.998
  - @brains/utils@0.2.0-alpha.998
  - @brains/job-queue@0.2.0-alpha.998
  - @brains/messaging-service@0.2.0-alpha.998

## 0.2.0-alpha.997

### Patch Changes

- Updated dependencies []:
  - @brains/job-queue@0.2.0-alpha.997
  - @brains/assets@0.2.0-alpha.997
  - @brains/content-formatters@0.2.0-alpha.997
  - @brains/contracts@0.2.0-alpha.997
  - @brains/db@0.2.0-alpha.997
  - @brains/utils@0.2.0-alpha.997
  - @brains/messaging-service@0.2.0-alpha.997

## 0.2.0-alpha.996

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.996
  - @brains/content-formatters@0.2.0-alpha.996
  - @brains/contracts@0.2.0-alpha.996
  - @brains/db@0.2.0-alpha.996
  - @brains/utils@0.2.0-alpha.996
  - @brains/job-queue@0.2.0-alpha.996
  - @brains/messaging-service@0.2.0-alpha.996

## 0.2.0-alpha.995

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.995
  - @brains/content-formatters@0.2.0-alpha.995
  - @brains/contracts@0.2.0-alpha.995
  - @brains/db@0.2.0-alpha.995
  - @brains/utils@0.2.0-alpha.995
  - @brains/job-queue@0.2.0-alpha.995
  - @brains/messaging-service@0.2.0-alpha.995

## 0.2.0-alpha.994

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.994
  - @brains/content-formatters@0.2.0-alpha.994
  - @brains/contracts@0.2.0-alpha.994
  - @brains/db@0.2.0-alpha.994
  - @brains/utils@0.2.0-alpha.994
  - @brains/job-queue@0.2.0-alpha.994
  - @brains/messaging-service@0.2.0-alpha.994

## 0.2.0-alpha.993

### Patch Changes

- Updated dependencies [[`8743e07`](https://github.com/rizom-ai/brains/commit/8743e07d117a54ec3c028251510741c5cf1c4790)]:
  - @brains/job-queue@0.2.0-alpha.993
  - @brains/assets@0.2.0-alpha.993
  - @brains/content-formatters@0.2.0-alpha.993
  - @brains/contracts@0.2.0-alpha.993
  - @brains/db@0.2.0-alpha.993
  - @brains/utils@0.2.0-alpha.993
  - @brains/messaging-service@0.2.0-alpha.993

## 0.2.0-alpha.992

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.992
  - @brains/content-formatters@0.2.0-alpha.992
  - @brains/contracts@0.2.0-alpha.992
  - @brains/db@0.2.0-alpha.992
  - @brains/utils@0.2.0-alpha.992
  - @brains/job-queue@0.2.0-alpha.992
  - @brains/messaging-service@0.2.0-alpha.992

## 0.2.0-alpha.991

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.991
  - @brains/content-formatters@0.2.0-alpha.991
  - @brains/contracts@0.2.0-alpha.991
  - @brains/db@0.2.0-alpha.991
  - @brains/utils@0.2.0-alpha.991
  - @brains/job-queue@0.2.0-alpha.991
  - @brains/messaging-service@0.2.0-alpha.991

## 0.2.0-alpha.990

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.990
  - @brains/content-formatters@0.2.0-alpha.990
  - @brains/contracts@0.2.0-alpha.990
  - @brains/db@0.2.0-alpha.990
  - @brains/utils@0.2.0-alpha.990
  - @brains/job-queue@0.2.0-alpha.990
  - @brains/messaging-service@0.2.0-alpha.990

## 0.2.0-alpha.989

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.989
  - @brains/content-formatters@0.2.0-alpha.989
  - @brains/contracts@0.2.0-alpha.989
  - @brains/db@0.2.0-alpha.989
  - @brains/utils@0.2.0-alpha.989
  - @brains/job-queue@0.2.0-alpha.989
  - @brains/messaging-service@0.2.0-alpha.989

## 0.2.0-alpha.988

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.988
  - @brains/content-formatters@0.2.0-alpha.988
  - @brains/contracts@0.2.0-alpha.988
  - @brains/db@0.2.0-alpha.988
  - @brains/utils@0.2.0-alpha.988
  - @brains/job-queue@0.2.0-alpha.988
  - @brains/messaging-service@0.2.0-alpha.988

## 0.2.0-alpha.987

### Patch Changes

- Updated dependencies [[`98c0e60`](https://github.com/rizom-ai/brains/commit/98c0e6062f0ab8a6c87b40c2788f970e9be8f62b)]:
  - @brains/job-queue@0.2.0-alpha.987
  - @brains/assets@0.2.0-alpha.987
  - @brains/content-formatters@0.2.0-alpha.987
  - @brains/contracts@0.2.0-alpha.987
  - @brains/db@0.2.0-alpha.987
  - @brains/utils@0.2.0-alpha.987
  - @brains/messaging-service@0.2.0-alpha.987

## 0.2.0-alpha.986

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.986
  - @brains/content-formatters@0.2.0-alpha.986
  - @brains/contracts@0.2.0-alpha.986
  - @brains/db@0.2.0-alpha.986
  - @brains/utils@0.2.0-alpha.986
  - @brains/job-queue@0.2.0-alpha.986
  - @brains/messaging-service@0.2.0-alpha.986

## 0.2.0-alpha.985

### Patch Changes

- Updated dependencies [[`1e2c9bc`](https://github.com/rizom-ai/brains/commit/1e2c9bcac911ea8fe9fc5e155f75be3c9be00973)]:
  - @brains/job-queue@0.2.0-alpha.985
  - @brains/assets@0.2.0-alpha.985
  - @brains/content-formatters@0.2.0-alpha.985
  - @brains/contracts@0.2.0-alpha.985
  - @brains/db@0.2.0-alpha.985
  - @brains/utils@0.2.0-alpha.985
  - @brains/messaging-service@0.2.0-alpha.985

## 0.2.0-alpha.984

### Patch Changes

- Updated dependencies [[`1ff557c`](https://github.com/rizom-ai/brains/commit/1ff557cc5b244ee0a1ab6bfe926b3ca7827952a5)]:
  - @brains/job-queue@0.2.0-alpha.984
  - @brains/assets@0.2.0-alpha.984
  - @brains/content-formatters@0.2.0-alpha.984
  - @brains/contracts@0.2.0-alpha.984
  - @brains/db@0.2.0-alpha.984
  - @brains/utils@0.2.0-alpha.984
  - @brains/messaging-service@0.2.0-alpha.984

## 0.2.0-alpha.983

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.983
  - @brains/content-formatters@0.2.0-alpha.983
  - @brains/contracts@0.2.0-alpha.983
  - @brains/db@0.2.0-alpha.983
  - @brains/utils@0.2.0-alpha.983
  - @brains/job-queue@0.2.0-alpha.983
  - @brains/messaging-service@0.2.0-alpha.983

## 0.2.0-alpha.982

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.982
  - @brains/content-formatters@0.2.0-alpha.982
  - @brains/contracts@0.2.0-alpha.982
  - @brains/db@0.2.0-alpha.982
  - @brains/utils@0.2.0-alpha.982
  - @brains/job-queue@0.2.0-alpha.982
  - @brains/messaging-service@0.2.0-alpha.982

## 0.2.0-alpha.981

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.981
  - @brains/content-formatters@0.2.0-alpha.981
  - @brains/contracts@0.2.0-alpha.981
  - @brains/db@0.2.0-alpha.981
  - @brains/utils@0.2.0-alpha.981
  - @brains/job-queue@0.2.0-alpha.981
  - @brains/messaging-service@0.2.0-alpha.981

## 0.2.0-alpha.980

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.980
  - @brains/content-formatters@0.2.0-alpha.980
  - @brains/contracts@0.2.0-alpha.980
  - @brains/db@0.2.0-alpha.980
  - @brains/utils@0.2.0-alpha.980
  - @brains/job-queue@0.2.0-alpha.980
  - @brains/messaging-service@0.2.0-alpha.980

## 0.2.0-alpha.979

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.979
  - @brains/content-formatters@0.2.0-alpha.979
  - @brains/contracts@0.2.0-alpha.979
  - @brains/db@0.2.0-alpha.979
  - @brains/utils@0.2.0-alpha.979
  - @brains/job-queue@0.2.0-alpha.979
  - @brains/messaging-service@0.2.0-alpha.979

## 0.2.0-alpha.978

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.978
  - @brains/content-formatters@0.2.0-alpha.978
  - @brains/contracts@0.2.0-alpha.978
  - @brains/db@0.2.0-alpha.978
  - @brains/utils@0.2.0-alpha.978
  - @brains/job-queue@0.2.0-alpha.978
  - @brains/messaging-service@0.2.0-alpha.978

## 0.2.0-alpha.977

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.977
  - @brains/content-formatters@0.2.0-alpha.977
  - @brains/contracts@0.2.0-alpha.977
  - @brains/db@0.2.0-alpha.977
  - @brains/utils@0.2.0-alpha.977
  - @brains/job-queue@0.2.0-alpha.977
  - @brains/messaging-service@0.2.0-alpha.977

## 0.2.0-alpha.976

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.976
  - @brains/content-formatters@0.2.0-alpha.976
  - @brains/contracts@0.2.0-alpha.976
  - @brains/db@0.2.0-alpha.976
  - @brains/utils@0.2.0-alpha.976
  - @brains/job-queue@0.2.0-alpha.976
  - @brains/messaging-service@0.2.0-alpha.976

## 0.2.0-alpha.975

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.975
  - @brains/content-formatters@0.2.0-alpha.975
  - @brains/contracts@0.2.0-alpha.975
  - @brains/db@0.2.0-alpha.975
  - @brains/utils@0.2.0-alpha.975
  - @brains/job-queue@0.2.0-alpha.975
  - @brains/messaging-service@0.2.0-alpha.975

## 0.2.0-alpha.974

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.974
  - @brains/content-formatters@0.2.0-alpha.974
  - @brains/contracts@0.2.0-alpha.974
  - @brains/db@0.2.0-alpha.974
  - @brains/utils@0.2.0-alpha.974
  - @brains/job-queue@0.2.0-alpha.974
  - @brains/messaging-service@0.2.0-alpha.974

## 0.2.0-alpha.973

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.973
  - @brains/content-formatters@0.2.0-alpha.973
  - @brains/contracts@0.2.0-alpha.973
  - @brains/db@0.2.0-alpha.973
  - @brains/utils@0.2.0-alpha.973
  - @brains/job-queue@0.2.0-alpha.973
  - @brains/messaging-service@0.2.0-alpha.973

## 0.2.0-alpha.972

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.972
  - @brains/content-formatters@0.2.0-alpha.972
  - @brains/contracts@0.2.0-alpha.972
  - @brains/db@0.2.0-alpha.972
  - @brains/utils@0.2.0-alpha.972
  - @brains/job-queue@0.2.0-alpha.972
  - @brains/messaging-service@0.2.0-alpha.972

## 0.2.0-alpha.971

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.971
  - @brains/content-formatters@0.2.0-alpha.971
  - @brains/contracts@0.2.0-alpha.971
  - @brains/db@0.2.0-alpha.971
  - @brains/utils@0.2.0-alpha.971
  - @brains/job-queue@0.2.0-alpha.971
  - @brains/messaging-service@0.2.0-alpha.971

## 0.2.0-alpha.970

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.970
  - @brains/content-formatters@0.2.0-alpha.970
  - @brains/contracts@0.2.0-alpha.970
  - @brains/db@0.2.0-alpha.970
  - @brains/utils@0.2.0-alpha.970
  - @brains/job-queue@0.2.0-alpha.970
  - @brains/messaging-service@0.2.0-alpha.970

## 0.2.0-alpha.969

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.969
  - @brains/content-formatters@0.2.0-alpha.969
  - @brains/contracts@0.2.0-alpha.969
  - @brains/db@0.2.0-alpha.969
  - @brains/utils@0.2.0-alpha.969
  - @brains/job-queue@0.2.0-alpha.969
  - @brains/messaging-service@0.2.0-alpha.969

## 0.2.0-alpha.968

### Patch Changes

- Updated dependencies [[`b4ab387`](https://github.com/rizom-ai/brains/commit/b4ab3878d5847ed051638c1a74632505a46d7bd1)]:
  - @brains/job-queue@0.2.0-alpha.968
  - @brains/assets@0.2.0-alpha.968
  - @brains/content-formatters@0.2.0-alpha.968
  - @brains/contracts@0.2.0-alpha.968
  - @brains/db@0.2.0-alpha.968
  - @brains/utils@0.2.0-alpha.968
  - @brains/messaging-service@0.2.0-alpha.968

## 0.2.0-alpha.967

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.967
  - @brains/content-formatters@0.2.0-alpha.967
  - @brains/contracts@0.2.0-alpha.967
  - @brains/db@0.2.0-alpha.967
  - @brains/utils@0.2.0-alpha.967
  - @brains/job-queue@0.2.0-alpha.967
  - @brains/messaging-service@0.2.0-alpha.967

## 0.2.0-alpha.966

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.966
  - @brains/content-formatters@0.2.0-alpha.966
  - @brains/contracts@0.2.0-alpha.966
  - @brains/db@0.2.0-alpha.966
  - @brains/utils@0.2.0-alpha.966
  - @brains/job-queue@0.2.0-alpha.966
  - @brains/messaging-service@0.2.0-alpha.966

## 0.2.0-alpha.965

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.965
  - @brains/content-formatters@0.2.0-alpha.965
  - @brains/contracts@0.2.0-alpha.965
  - @brains/db@0.2.0-alpha.965
  - @brains/utils@0.2.0-alpha.965
  - @brains/job-queue@0.2.0-alpha.965
  - @brains/messaging-service@0.2.0-alpha.965

## 0.2.0-alpha.964

### Patch Changes

- Updated dependencies [[`5d6b22d`](https://github.com/rizom-ai/brains/commit/5d6b22db490292a703dbf9cb70bc241010d1674b)]:
  - @brains/contracts@0.2.0-alpha.964
  - @brains/content-formatters@0.2.0-alpha.964
  - @brains/job-queue@0.2.0-alpha.964
  - @brains/messaging-service@0.2.0-alpha.964
  - @brains/assets@0.2.0-alpha.964
  - @brains/db@0.2.0-alpha.964
  - @brains/utils@0.2.0-alpha.964

## 0.2.0-alpha.963

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.963
  - @brains/content-formatters@0.2.0-alpha.963
  - @brains/contracts@0.2.0-alpha.963
  - @brains/db@0.2.0-alpha.963
  - @brains/utils@0.2.0-alpha.963
  - @brains/job-queue@0.2.0-alpha.963
  - @brains/messaging-service@0.2.0-alpha.963

## 0.2.0-alpha.962

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.962
  - @brains/content-formatters@0.2.0-alpha.962
  - @brains/contracts@0.2.0-alpha.962
  - @brains/db@0.2.0-alpha.962
  - @brains/utils@0.2.0-alpha.962
  - @brains/job-queue@0.2.0-alpha.962
  - @brains/messaging-service@0.2.0-alpha.962

## 0.2.0-alpha.961

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.961
  - @brains/content-formatters@0.2.0-alpha.961
  - @brains/contracts@0.2.0-alpha.961
  - @brains/db@0.2.0-alpha.961
  - @brains/utils@0.2.0-alpha.961
  - @brains/job-queue@0.2.0-alpha.961
  - @brains/messaging-service@0.2.0-alpha.961

## 0.2.0-alpha.960

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.960
  - @brains/content-formatters@0.2.0-alpha.960
  - @brains/contracts@0.2.0-alpha.960
  - @brains/db@0.2.0-alpha.960
  - @brains/utils@0.2.0-alpha.960
  - @brains/job-queue@0.2.0-alpha.960
  - @brains/messaging-service@0.2.0-alpha.960

## 0.2.0-alpha.959

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.959
  - @brains/content-formatters@0.2.0-alpha.959
  - @brains/contracts@0.2.0-alpha.959
  - @brains/db@0.2.0-alpha.959
  - @brains/utils@0.2.0-alpha.959
  - @brains/job-queue@0.2.0-alpha.959
  - @brains/messaging-service@0.2.0-alpha.959

## 0.2.0-alpha.958

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.958
  - @brains/content-formatters@0.2.0-alpha.958
  - @brains/contracts@0.2.0-alpha.958
  - @brains/db@0.2.0-alpha.958
  - @brains/utils@0.2.0-alpha.958
  - @brains/job-queue@0.2.0-alpha.958
  - @brains/messaging-service@0.2.0-alpha.958

## 0.2.0-alpha.957

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.957
  - @brains/content-formatters@0.2.0-alpha.957
  - @brains/contracts@0.2.0-alpha.957
  - @brains/db@0.2.0-alpha.957
  - @brains/utils@0.2.0-alpha.957
  - @brains/job-queue@0.2.0-alpha.957
  - @brains/messaging-service@0.2.0-alpha.957

## 0.2.0-alpha.956

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.956
  - @brains/content-formatters@0.2.0-alpha.956
  - @brains/contracts@0.2.0-alpha.956
  - @brains/db@0.2.0-alpha.956
  - @brains/utils@0.2.0-alpha.956
  - @brains/job-queue@0.2.0-alpha.956
  - @brains/messaging-service@0.2.0-alpha.956

## 0.2.0-alpha.955

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.955
  - @brains/content-formatters@0.2.0-alpha.955
  - @brains/contracts@0.2.0-alpha.955
  - @brains/db@0.2.0-alpha.955
  - @brains/utils@0.2.0-alpha.955
  - @brains/job-queue@0.2.0-alpha.955
  - @brains/messaging-service@0.2.0-alpha.955

## 0.2.0-alpha.954

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.954
  - @brains/content-formatters@0.2.0-alpha.954
  - @brains/contracts@0.2.0-alpha.954
  - @brains/db@0.2.0-alpha.954
  - @brains/utils@0.2.0-alpha.954
  - @brains/job-queue@0.2.0-alpha.954
  - @brains/messaging-service@0.2.0-alpha.954

## 0.2.0-alpha.953

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.953
  - @brains/content-formatters@0.2.0-alpha.953
  - @brains/contracts@0.2.0-alpha.953
  - @brains/db@0.2.0-alpha.953
  - @brains/utils@0.2.0-alpha.953
  - @brains/job-queue@0.2.0-alpha.953
  - @brains/messaging-service@0.2.0-alpha.953

## 0.2.0-alpha.952

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.952
  - @brains/content-formatters@0.2.0-alpha.952
  - @brains/contracts@0.2.0-alpha.952
  - @brains/db@0.2.0-alpha.952
  - @brains/utils@0.2.0-alpha.952
  - @brains/job-queue@0.2.0-alpha.952
  - @brains/messaging-service@0.2.0-alpha.952

## 0.2.0-alpha.951

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.951
  - @brains/content-formatters@0.2.0-alpha.951
  - @brains/contracts@0.2.0-alpha.951
  - @brains/db@0.2.0-alpha.951
  - @brains/utils@0.2.0-alpha.951
  - @brains/job-queue@0.2.0-alpha.951
  - @brains/messaging-service@0.2.0-alpha.951

## 0.2.0-alpha.950

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.950
  - @brains/content-formatters@0.2.0-alpha.950
  - @brains/contracts@0.2.0-alpha.950
  - @brains/db@0.2.0-alpha.950
  - @brains/utils@0.2.0-alpha.950
  - @brains/job-queue@0.2.0-alpha.950
  - @brains/messaging-service@0.2.0-alpha.950

## 0.2.0-alpha.949

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.949
  - @brains/content-formatters@0.2.0-alpha.949
  - @brains/contracts@0.2.0-alpha.949
  - @brains/db@0.2.0-alpha.949
  - @brains/utils@0.2.0-alpha.949
  - @brains/job-queue@0.2.0-alpha.949
  - @brains/messaging-service@0.2.0-alpha.949

## 0.2.0-alpha.948

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.948
  - @brains/content-formatters@0.2.0-alpha.948
  - @brains/contracts@0.2.0-alpha.948
  - @brains/db@0.2.0-alpha.948
  - @brains/utils@0.2.0-alpha.948
  - @brains/job-queue@0.2.0-alpha.948
  - @brains/messaging-service@0.2.0-alpha.948

## 0.2.0-alpha.947

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.947
  - @brains/content-formatters@0.2.0-alpha.947
  - @brains/contracts@0.2.0-alpha.947
  - @brains/db@0.2.0-alpha.947
  - @brains/utils@0.2.0-alpha.947
  - @brains/job-queue@0.2.0-alpha.947
  - @brains/messaging-service@0.2.0-alpha.947

## 0.2.0-alpha.946

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.946
  - @brains/content-formatters@0.2.0-alpha.946
  - @brains/contracts@0.2.0-alpha.946
  - @brains/db@0.2.0-alpha.946
  - @brains/utils@0.2.0-alpha.946
  - @brains/job-queue@0.2.0-alpha.946
  - @brains/messaging-service@0.2.0-alpha.946

## 0.2.0-alpha.945

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.945
  - @brains/content-formatters@0.2.0-alpha.945
  - @brains/contracts@0.2.0-alpha.945
  - @brains/db@0.2.0-alpha.945
  - @brains/utils@0.2.0-alpha.945
  - @brains/job-queue@0.2.0-alpha.945
  - @brains/messaging-service@0.2.0-alpha.945

## 0.2.0-alpha.944

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.944
  - @brains/content-formatters@0.2.0-alpha.944
  - @brains/contracts@0.2.0-alpha.944
  - @brains/db@0.2.0-alpha.944
  - @brains/utils@0.2.0-alpha.944
  - @brains/job-queue@0.2.0-alpha.944
  - @brains/messaging-service@0.2.0-alpha.944

## 0.2.0-alpha.943

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.943
  - @brains/content-formatters@0.2.0-alpha.943
  - @brains/contracts@0.2.0-alpha.943
  - @brains/db@0.2.0-alpha.943
  - @brains/utils@0.2.0-alpha.943
  - @brains/job-queue@0.2.0-alpha.943
  - @brains/messaging-service@0.2.0-alpha.943

## 0.2.0-alpha.942

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.942
  - @brains/content-formatters@0.2.0-alpha.942
  - @brains/contracts@0.2.0-alpha.942
  - @brains/db@0.2.0-alpha.942
  - @brains/utils@0.2.0-alpha.942
  - @brains/job-queue@0.2.0-alpha.942
  - @brains/messaging-service@0.2.0-alpha.942

## 0.2.0-alpha.941

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.941
  - @brains/content-formatters@0.2.0-alpha.941
  - @brains/contracts@0.2.0-alpha.941
  - @brains/db@0.2.0-alpha.941
  - @brains/utils@0.2.0-alpha.941
  - @brains/job-queue@0.2.0-alpha.941
  - @brains/messaging-service@0.2.0-alpha.941

## 0.2.0-alpha.940

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.940
  - @brains/content-formatters@0.2.0-alpha.940
  - @brains/contracts@0.2.0-alpha.940
  - @brains/db@0.2.0-alpha.940
  - @brains/utils@0.2.0-alpha.940
  - @brains/job-queue@0.2.0-alpha.940
  - @brains/messaging-service@0.2.0-alpha.940

## 0.2.0-alpha.939

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.939
  - @brains/content-formatters@0.2.0-alpha.939
  - @brains/contracts@0.2.0-alpha.939
  - @brains/db@0.2.0-alpha.939
  - @brains/utils@0.2.0-alpha.939
  - @brains/job-queue@0.2.0-alpha.939
  - @brains/messaging-service@0.2.0-alpha.939

## 0.2.0-alpha.938

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.938
  - @brains/content-formatters@0.2.0-alpha.938
  - @brains/contracts@0.2.0-alpha.938
  - @brains/db@0.2.0-alpha.938
  - @brains/utils@0.2.0-alpha.938
  - @brains/job-queue@0.2.0-alpha.938
  - @brains/messaging-service@0.2.0-alpha.938

## 0.2.0-alpha.937

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.937
  - @brains/content-formatters@0.2.0-alpha.937
  - @brains/contracts@0.2.0-alpha.937
  - @brains/db@0.2.0-alpha.937
  - @brains/utils@0.2.0-alpha.937
  - @brains/job-queue@0.2.0-alpha.937
  - @brains/messaging-service@0.2.0-alpha.937

## 0.2.0-alpha.936

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.936
  - @brains/content-formatters@0.2.0-alpha.936
  - @brains/contracts@0.2.0-alpha.936
  - @brains/db@0.2.0-alpha.936
  - @brains/utils@0.2.0-alpha.936
  - @brains/job-queue@0.2.0-alpha.936
  - @brains/messaging-service@0.2.0-alpha.936

## 0.2.0-alpha.935

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.935
  - @brains/content-formatters@0.2.0-alpha.935
  - @brains/contracts@0.2.0-alpha.935
  - @brains/db@0.2.0-alpha.935
  - @brains/utils@0.2.0-alpha.935
  - @brains/job-queue@0.2.0-alpha.935
  - @brains/messaging-service@0.2.0-alpha.935

## 0.2.0-alpha.934

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.934
  - @brains/content-formatters@0.2.0-alpha.934
  - @brains/contracts@0.2.0-alpha.934
  - @brains/db@0.2.0-alpha.934
  - @brains/utils@0.2.0-alpha.934
  - @brains/job-queue@0.2.0-alpha.934
  - @brains/messaging-service@0.2.0-alpha.934

## 0.2.0-alpha.933

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.933
  - @brains/content-formatters@0.2.0-alpha.933
  - @brains/contracts@0.2.0-alpha.933
  - @brains/db@0.2.0-alpha.933
  - @brains/utils@0.2.0-alpha.933
  - @brains/job-queue@0.2.0-alpha.933
  - @brains/messaging-service@0.2.0-alpha.933

## 0.2.0-alpha.932

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.932
  - @brains/content-formatters@0.2.0-alpha.932
  - @brains/contracts@0.2.0-alpha.932
  - @brains/db@0.2.0-alpha.932
  - @brains/utils@0.2.0-alpha.932
  - @brains/job-queue@0.2.0-alpha.932
  - @brains/messaging-service@0.2.0-alpha.932

## 0.2.0-alpha.931

### Patch Changes

- Updated dependencies [[`3cf043c`](https://github.com/rizom-ai/brains/commit/3cf043c60185e58aeb478b449903af4ad6a804f0)]:
  - @brains/contracts@0.2.0-alpha.931
  - @brains/content-formatters@0.2.0-alpha.931
  - @brains/job-queue@0.2.0-alpha.931
  - @brains/messaging-service@0.2.0-alpha.931
  - @brains/assets@0.2.0-alpha.931
  - @brains/db@0.2.0-alpha.931
  - @brains/utils@0.2.0-alpha.931

## 0.2.0-alpha.930

### Patch Changes

- Updated dependencies [[`fe692e7`](https://github.com/rizom-ai/brains/commit/fe692e7ad571a1ebf608480c7cb02cd95c0c7944)]:
  - @brains/utils@0.2.0-alpha.930
  - @brains/contracts@0.2.0-alpha.930
  - @brains/assets@0.2.0-alpha.930
  - @brains/content-formatters@0.2.0-alpha.930
  - @brains/db@0.2.0-alpha.930
  - @brains/job-queue@0.2.0-alpha.930
  - @brains/messaging-service@0.2.0-alpha.930

## 0.2.0-alpha.929

### Patch Changes

- Updated dependencies [[`5577ad7`](https://github.com/rizom-ai/brains/commit/5577ad76cc46eec0a5209dbbcb7f7201a5c299c8)]:
  - @brains/contracts@0.2.0-alpha.929
  - @brains/content-formatters@0.2.0-alpha.929
  - @brains/job-queue@0.2.0-alpha.929
  - @brains/messaging-service@0.2.0-alpha.929
  - @brains/assets@0.2.0-alpha.929
  - @brains/db@0.2.0-alpha.929
  - @brains/utils@0.2.0-alpha.929

## 0.2.0-alpha.928

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.928
  - @brains/content-formatters@0.2.0-alpha.928
  - @brains/contracts@0.2.0-alpha.928
  - @brains/db@0.2.0-alpha.928
  - @brains/utils@0.2.0-alpha.928
  - @brains/job-queue@0.2.0-alpha.928
  - @brains/messaging-service@0.2.0-alpha.928

## 0.2.0-alpha.927

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.927
  - @brains/content-formatters@0.2.0-alpha.927
  - @brains/contracts@0.2.0-alpha.927
  - @brains/db@0.2.0-alpha.927
  - @brains/utils@0.2.0-alpha.927
  - @brains/job-queue@0.2.0-alpha.927
  - @brains/messaging-service@0.2.0-alpha.927

## 0.2.0-alpha.926

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.926
  - @brains/content-formatters@0.2.0-alpha.926
  - @brains/contracts@0.2.0-alpha.926
  - @brains/db@0.2.0-alpha.926
  - @brains/utils@0.2.0-alpha.926
  - @brains/job-queue@0.2.0-alpha.926
  - @brains/messaging-service@0.2.0-alpha.926

## 0.2.0-alpha.925

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.925
  - @brains/content-formatters@0.2.0-alpha.925
  - @brains/contracts@0.2.0-alpha.925
  - @brains/db@0.2.0-alpha.925
  - @brains/utils@0.2.0-alpha.925
  - @brains/job-queue@0.2.0-alpha.925
  - @brains/messaging-service@0.2.0-alpha.925

## 0.2.0-alpha.924

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.924
  - @brains/content-formatters@0.2.0-alpha.924
  - @brains/contracts@0.2.0-alpha.924
  - @brains/db@0.2.0-alpha.924
  - @brains/utils@0.2.0-alpha.924
  - @brains/job-queue@0.2.0-alpha.924
  - @brains/messaging-service@0.2.0-alpha.924

## 0.2.0-alpha.923

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.923
  - @brains/content-formatters@0.2.0-alpha.923
  - @brains/contracts@0.2.0-alpha.923
  - @brains/db@0.2.0-alpha.923
  - @brains/utils@0.2.0-alpha.923
  - @brains/job-queue@0.2.0-alpha.923
  - @brains/messaging-service@0.2.0-alpha.923

## 0.2.0-alpha.922

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.922
  - @brains/content-formatters@0.2.0-alpha.922
  - @brains/contracts@0.2.0-alpha.922
  - @brains/db@0.2.0-alpha.922
  - @brains/utils@0.2.0-alpha.922
  - @brains/job-queue@0.2.0-alpha.922
  - @brains/messaging-service@0.2.0-alpha.922

## 0.2.0-alpha.921

### Patch Changes

- [#1309](https://github.com/rizom-ai/brains/pull/1309) [`b37a06c`](https://github.com/rizom-ai/brains/commit/b37a06c5f4564d78e836d79186fa8201f0a50aac) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Searching connected brains costs the brains you ask less: when both brains use the same embedding model, the brain asked compares meaning directly instead of embedding your words again.

  - Your brain embeds your words once per search across brains, and only when at least one brain will be asked. It sends that vector beside the words to every brain it asks.
  - The vector is of exactly the words sent, at most 500 characters: what you typed, or for Related across brains the note's title and opening. It is never the stored meaning of a whole note.
  - A brain on the same model, size and prompt revision compares the vector and makes no embedding call of its own. Any other brain, including one from before this release, searches your words as it did.
  - The brain asked still sets its own limits: 60 searches an hour from one brain, the daily budget, and `busy` past either.
  - If embedding fails or is slow, your brain sends the words alone, and the search goes on.

- Updated dependencies [[`8e790b1`](https://github.com/rizom-ai/brains/commit/8e790b13f6921d899f6e989fc705932e6959329d), [`b37a06c`](https://github.com/rizom-ai/brains/commit/b37a06c5f4564d78e836d79186fa8201f0a50aac)]:
  - @brains/utils@0.2.0-alpha.921
  - @brains/contracts@0.2.0-alpha.921
  - @brains/assets@0.2.0-alpha.921
  - @brains/content-formatters@0.2.0-alpha.921
  - @brains/db@0.2.0-alpha.921
  - @brains/job-queue@0.2.0-alpha.921
  - @brains/messaging-service@0.2.0-alpha.921

## 0.2.0-alpha.920

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.920
  - @brains/content-formatters@0.2.0-alpha.920
  - @brains/contracts@0.2.0-alpha.920
  - @brains/db@0.2.0-alpha.920
  - @brains/utils@0.2.0-alpha.920
  - @brains/job-queue@0.2.0-alpha.920
  - @brains/messaging-service@0.2.0-alpha.920

## 0.2.0-alpha.919

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.919
  - @brains/content-formatters@0.2.0-alpha.919
  - @brains/contracts@0.2.0-alpha.919
  - @brains/db@0.2.0-alpha.919
  - @brains/utils@0.2.0-alpha.919
  - @brains/job-queue@0.2.0-alpha.919
  - @brains/messaging-service@0.2.0-alpha.919

## 0.2.0-alpha.918

### Patch Changes

- Updated dependencies [[`19122c2`](https://github.com/rizom-ai/brains/commit/19122c27d0473ac7363131f02daeb9b8e4291cdc)]:
  - @brains/contracts@0.2.0-alpha.918
  - @brains/content-formatters@0.2.0-alpha.918
  - @brains/job-queue@0.2.0-alpha.918
  - @brains/messaging-service@0.2.0-alpha.918
  - @brains/assets@0.2.0-alpha.918
  - @brains/db@0.2.0-alpha.918
  - @brains/utils@0.2.0-alpha.918

## 0.2.0-alpha.917

### Patch Changes

- Updated dependencies [[`f9c463e`](https://github.com/rizom-ai/brains/commit/f9c463ea0e8609c0912f941c0fe5ba7306f64cc2)]:
  - @brains/contracts@0.2.0-alpha.917
  - @brains/content-formatters@0.2.0-alpha.917
  - @brains/job-queue@0.2.0-alpha.917
  - @brains/messaging-service@0.2.0-alpha.917
  - @brains/assets@0.2.0-alpha.917
  - @brains/db@0.2.0-alpha.917
  - @brains/utils@0.2.0-alpha.917

## 0.2.0-alpha.916

### Patch Changes

- Updated dependencies [[`db7735f`](https://github.com/rizom-ai/brains/commit/db7735f58704c5b911775c6e31f5799203036fdf)]:
  - @brains/contracts@0.2.0-alpha.916
  - @brains/content-formatters@0.2.0-alpha.916
  - @brains/job-queue@0.2.0-alpha.916
  - @brains/messaging-service@0.2.0-alpha.916
  - @brains/assets@0.2.0-alpha.916
  - @brains/db@0.2.0-alpha.916
  - @brains/utils@0.2.0-alpha.916

## 0.2.0-alpha.915

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.915
  - @brains/content-formatters@0.2.0-alpha.915
  - @brains/contracts@0.2.0-alpha.915
  - @brains/db@0.2.0-alpha.915
  - @brains/utils@0.2.0-alpha.915
  - @brains/job-queue@0.2.0-alpha.915
  - @brains/messaging-service@0.2.0-alpha.915

## 0.2.0-alpha.914

### Patch Changes

- Updated dependencies [[`1afee20`](https://github.com/rizom-ai/brains/commit/1afee20a470570468962b7dc922215e0d53ee551)]:
  - @brains/contracts@0.2.0-alpha.914
  - @brains/content-formatters@0.2.0-alpha.914
  - @brains/job-queue@0.2.0-alpha.914
  - @brains/messaging-service@0.2.0-alpha.914
  - @brains/assets@0.2.0-alpha.914
  - @brains/db@0.2.0-alpha.914
  - @brains/utils@0.2.0-alpha.914

## 0.2.0-alpha.913

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.913
  - @brains/content-formatters@0.2.0-alpha.913
  - @brains/contracts@0.2.0-alpha.913
  - @brains/db@0.2.0-alpha.913
  - @brains/utils@0.2.0-alpha.913
  - @brains/job-queue@0.2.0-alpha.913
  - @brains/messaging-service@0.2.0-alpha.913

## 0.2.0-alpha.912

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.912
  - @brains/content-formatters@0.2.0-alpha.912
  - @brains/contracts@0.2.0-alpha.912
  - @brains/db@0.2.0-alpha.912
  - @brains/utils@0.2.0-alpha.912
  - @brains/job-queue@0.2.0-alpha.912
  - @brains/messaging-service@0.2.0-alpha.912

## 0.2.0-alpha.911

### Patch Changes

- Updated dependencies [[`7606608`](https://github.com/rizom-ai/brains/commit/76066082b68edb22bd50ec9c4d0441424247b8e2)]:
  - @brains/contracts@0.2.0-alpha.911
  - @brains/content-formatters@0.2.0-alpha.911
  - @brains/job-queue@0.2.0-alpha.911
  - @brains/messaging-service@0.2.0-alpha.911
  - @brains/assets@0.2.0-alpha.911
  - @brains/db@0.2.0-alpha.911
  - @brains/utils@0.2.0-alpha.911

## 0.2.0-alpha.910

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.910
  - @brains/content-formatters@0.2.0-alpha.910
  - @brains/contracts@0.2.0-alpha.910
  - @brains/db@0.2.0-alpha.910
  - @brains/utils@0.2.0-alpha.910
  - @brains/job-queue@0.2.0-alpha.910
  - @brains/messaging-service@0.2.0-alpha.910

## 0.2.0-alpha.909

### Patch Changes

- Updated dependencies [[`ad7eec6`](https://github.com/rizom-ai/brains/commit/ad7eec601ed0f88066c6fa6cc128b4ebf87b0753)]:
  - @brains/contracts@0.2.0-alpha.909
  - @brains/content-formatters@0.2.0-alpha.909
  - @brains/job-queue@0.2.0-alpha.909
  - @brains/messaging-service@0.2.0-alpha.909
  - @brains/assets@0.2.0-alpha.909
  - @brains/db@0.2.0-alpha.909
  - @brains/utils@0.2.0-alpha.909

## 0.2.0-alpha.908

### Patch Changes

- [#1295](https://github.com/rizom-ai/brains/pull/1295) [`c267c1e`](https://github.com/rizom-ai/brains/commit/c267c1e8df267d8c8f2dc3e1df0913a8ebe2ad5d) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A note can link to another brain's entry, and the site links to that entry's page.

  - Write the link as `[[@yeehaa.io/post/scale-without-a-center|words]]`: the brain's domain after `@`, then the entry's type and id, as a link to your own brain's entry is written.
  - When an entry with such a link is saved, your brain asks that brain where the entry is, and asks again every day. The site links the words to the entry's page there once that brain answers. An entry that brain does not show publicly stays as its words, never a dead link.
  - Any brain may ask yours where one of your public, published entries is. It gets the title and the page, never the text, and no AI model runs to answer.
  - Studio shows such a link as its words for now.
  - A type name is lowercase letters, digits and dashes, starting with a letter, so it is never mistaken for a brain's domain. A plugin registering any other name is refused.

- Updated dependencies [[`c267c1e`](https://github.com/rizom-ai/brains/commit/c267c1e8df267d8c8f2dc3e1df0913a8ebe2ad5d)]:
  - @brains/utils@0.2.0-alpha.908
  - @brains/contracts@0.2.0-alpha.908
  - @brains/assets@0.2.0-alpha.908
  - @brains/content-formatters@0.2.0-alpha.908
  - @brains/db@0.2.0-alpha.908
  - @brains/job-queue@0.2.0-alpha.908
  - @brains/messaging-service@0.2.0-alpha.908

## 0.2.0-alpha.907

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.907
  - @brains/content-formatters@0.2.0-alpha.907
  - @brains/contracts@0.2.0-alpha.907
  - @brains/db@0.2.0-alpha.907
  - @brains/utils@0.2.0-alpha.907
  - @brains/job-queue@0.2.0-alpha.907
  - @brains/messaging-service@0.2.0-alpha.907

## 0.2.0-alpha.906

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.906
  - @brains/content-formatters@0.2.0-alpha.906
  - @brains/contracts@0.2.0-alpha.906
  - @brains/db@0.2.0-alpha.906
  - @brains/utils@0.2.0-alpha.906
  - @brains/job-queue@0.2.0-alpha.906
  - @brains/messaging-service@0.2.0-alpha.906

## 0.2.0-alpha.905

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.905
  - @brains/content-formatters@0.2.0-alpha.905
  - @brains/contracts@0.2.0-alpha.905
  - @brains/db@0.2.0-alpha.905
  - @brains/utils@0.2.0-alpha.905
  - @brains/job-queue@0.2.0-alpha.905
  - @brains/messaging-service@0.2.0-alpha.905

## 0.2.0-alpha.904

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.904
  - @brains/content-formatters@0.2.0-alpha.904
  - @brains/contracts@0.2.0-alpha.904
  - @brains/db@0.2.0-alpha.904
  - @brains/utils@0.2.0-alpha.904
  - @brains/job-queue@0.2.0-alpha.904
  - @brains/messaging-service@0.2.0-alpha.904

## 0.2.0-alpha.903

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.903
  - @brains/content-formatters@0.2.0-alpha.903
  - @brains/contracts@0.2.0-alpha.903
  - @brains/db@0.2.0-alpha.903
  - @brains/utils@0.2.0-alpha.903
  - @brains/job-queue@0.2.0-alpha.903
  - @brains/messaging-service@0.2.0-alpha.903

## 0.2.0-alpha.902

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.902
  - @brains/content-formatters@0.2.0-alpha.902
  - @brains/contracts@0.2.0-alpha.902
  - @brains/db@0.2.0-alpha.902
  - @brains/utils@0.2.0-alpha.902
  - @brains/job-queue@0.2.0-alpha.902
  - @brains/messaging-service@0.2.0-alpha.902

## 0.2.0-alpha.901

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.901
  - @brains/content-formatters@0.2.0-alpha.901
  - @brains/contracts@0.2.0-alpha.901
  - @brains/db@0.2.0-alpha.901
  - @brains/utils@0.2.0-alpha.901
  - @brains/job-queue@0.2.0-alpha.901
  - @brains/messaging-service@0.2.0-alpha.901

## 0.2.0-alpha.900

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.900
  - @brains/content-formatters@0.2.0-alpha.900
  - @brains/contracts@0.2.0-alpha.900
  - @brains/db@0.2.0-alpha.900
  - @brains/utils@0.2.0-alpha.900
  - @brains/job-queue@0.2.0-alpha.900
  - @brains/messaging-service@0.2.0-alpha.900

## 0.2.0-alpha.899

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.899
  - @brains/content-formatters@0.2.0-alpha.899
  - @brains/contracts@0.2.0-alpha.899
  - @brains/db@0.2.0-alpha.899
  - @brains/utils@0.2.0-alpha.899
  - @brains/job-queue@0.2.0-alpha.899
  - @brains/messaging-service@0.2.0-alpha.899

## 0.2.0-alpha.898

### Patch Changes

- Updated dependencies [[`cf08c46`](https://github.com/rizom-ai/brains/commit/cf08c46051d6499bb3331d0b2ae4716079f8e0d4)]:
  - @brains/contracts@0.2.0-alpha.898
  - @brains/content-formatters@0.2.0-alpha.898
  - @brains/job-queue@0.2.0-alpha.898
  - @brains/messaging-service@0.2.0-alpha.898
  - @brains/assets@0.2.0-alpha.898
  - @brains/db@0.2.0-alpha.898
  - @brains/utils@0.2.0-alpha.898

## 0.2.0-alpha.897

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.897
  - @brains/content-formatters@0.2.0-alpha.897
  - @brains/contracts@0.2.0-alpha.897
  - @brains/db@0.2.0-alpha.897
  - @brains/utils@0.2.0-alpha.897
  - @brains/job-queue@0.2.0-alpha.897
  - @brains/messaging-service@0.2.0-alpha.897

## 0.2.0-alpha.896

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.896
  - @brains/content-formatters@0.2.0-alpha.896
  - @brains/contracts@0.2.0-alpha.896
  - @brains/db@0.2.0-alpha.896
  - @brains/utils@0.2.0-alpha.896
  - @brains/job-queue@0.2.0-alpha.896
  - @brains/messaging-service@0.2.0-alpha.896

## 0.2.0-alpha.895

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.895
  - @brains/content-formatters@0.2.0-alpha.895
  - @brains/contracts@0.2.0-alpha.895
  - @brains/db@0.2.0-alpha.895
  - @brains/utils@0.2.0-alpha.895
  - @brains/job-queue@0.2.0-alpha.895
  - @brains/messaging-service@0.2.0-alpha.895

## 0.2.0-alpha.894

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.894
  - @brains/content-formatters@0.2.0-alpha.894
  - @brains/contracts@0.2.0-alpha.894
  - @brains/db@0.2.0-alpha.894
  - @brains/utils@0.2.0-alpha.894
  - @brains/job-queue@0.2.0-alpha.894
  - @brains/messaging-service@0.2.0-alpha.894

## 0.2.0-alpha.893

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.893
  - @brains/content-formatters@0.2.0-alpha.893
  - @brains/contracts@0.2.0-alpha.893
  - @brains/db@0.2.0-alpha.893
  - @brains/utils@0.2.0-alpha.893
  - @brains/job-queue@0.2.0-alpha.893
  - @brains/messaging-service@0.2.0-alpha.893

## 0.2.0-alpha.892

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.892
  - @brains/content-formatters@0.2.0-alpha.892
  - @brains/contracts@0.2.0-alpha.892
  - @brains/db@0.2.0-alpha.892
  - @brains/utils@0.2.0-alpha.892
  - @brains/job-queue@0.2.0-alpha.892
  - @brains/messaging-service@0.2.0-alpha.892

## 0.2.0-alpha.891

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.891
  - @brains/content-formatters@0.2.0-alpha.891
  - @brains/contracts@0.2.0-alpha.891
  - @brains/db@0.2.0-alpha.891
  - @brains/utils@0.2.0-alpha.891
  - @brains/job-queue@0.2.0-alpha.891
  - @brains/messaging-service@0.2.0-alpha.891

## 0.2.0-alpha.890

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.890
  - @brains/content-formatters@0.2.0-alpha.890
  - @brains/contracts@0.2.0-alpha.890
  - @brains/db@0.2.0-alpha.890
  - @brains/utils@0.2.0-alpha.890
  - @brains/job-queue@0.2.0-alpha.890
  - @brains/messaging-service@0.2.0-alpha.890

## 0.2.0-alpha.889

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.889
  - @brains/content-formatters@0.2.0-alpha.889
  - @brains/contracts@0.2.0-alpha.889
  - @brains/db@0.2.0-alpha.889
  - @brains/utils@0.2.0-alpha.889
  - @brains/job-queue@0.2.0-alpha.889
  - @brains/messaging-service@0.2.0-alpha.889

## 0.2.0-alpha.888

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.888
  - @brains/content-formatters@0.2.0-alpha.888
  - @brains/contracts@0.2.0-alpha.888
  - @brains/db@0.2.0-alpha.888
  - @brains/utils@0.2.0-alpha.888
  - @brains/job-queue@0.2.0-alpha.888
  - @brains/messaging-service@0.2.0-alpha.888

## 0.2.0-alpha.887

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.887
  - @brains/content-formatters@0.2.0-alpha.887
  - @brains/contracts@0.2.0-alpha.887
  - @brains/db@0.2.0-alpha.887
  - @brains/utils@0.2.0-alpha.887
  - @brains/job-queue@0.2.0-alpha.887
  - @brains/messaging-service@0.2.0-alpha.887

## 0.2.0-alpha.886

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.886
  - @brains/content-formatters@0.2.0-alpha.886
  - @brains/contracts@0.2.0-alpha.886
  - @brains/db@0.2.0-alpha.886
  - @brains/utils@0.2.0-alpha.886
  - @brains/job-queue@0.2.0-alpha.886
  - @brains/messaging-service@0.2.0-alpha.886

## 0.2.0-alpha.885

### Patch Changes

- Updated dependencies [[`fa887ff`](https://github.com/rizom-ai/brains/commit/fa887ff3af9052cd4d6f7d5ff1803b1be93ad9e1)]:
  - @brains/contracts@0.2.0-alpha.885
  - @brains/content-formatters@0.2.0-alpha.885
  - @brains/job-queue@0.2.0-alpha.885
  - @brains/messaging-service@0.2.0-alpha.885
  - @brains/assets@0.2.0-alpha.885
  - @brains/db@0.2.0-alpha.885
  - @brains/utils@0.2.0-alpha.885

## 0.2.0-alpha.884

### Patch Changes

- Updated dependencies [[`a147aaf`](https://github.com/rizom-ai/brains/commit/a147aafb11ad32ec8bfa53fd8e1845bac803aefd)]:
  - @brains/contracts@0.2.0-alpha.884
  - @brains/content-formatters@0.2.0-alpha.884
  - @brains/job-queue@0.2.0-alpha.884
  - @brains/messaging-service@0.2.0-alpha.884
  - @brains/assets@0.2.0-alpha.884
  - @brains/db@0.2.0-alpha.884
  - @brains/utils@0.2.0-alpha.884

## 0.2.0-alpha.883

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.883
  - @brains/content-formatters@0.2.0-alpha.883
  - @brains/contracts@0.2.0-alpha.883
  - @brains/db@0.2.0-alpha.883
  - @brains/utils@0.2.0-alpha.883
  - @brains/job-queue@0.2.0-alpha.883
  - @brains/messaging-service@0.2.0-alpha.883

## 0.2.0-alpha.882

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.882
  - @brains/content-formatters@0.2.0-alpha.882
  - @brains/contracts@0.2.0-alpha.882
  - @brains/db@0.2.0-alpha.882
  - @brains/utils@0.2.0-alpha.882
  - @brains/job-queue@0.2.0-alpha.882
  - @brains/messaging-service@0.2.0-alpha.882

## 0.2.0-alpha.881

### Patch Changes

- Updated dependencies [[`f567749`](https://github.com/rizom-ai/brains/commit/f567749b865fc1c1d6b91274b039e24cac15e704)]:
  - @brains/contracts@0.2.0-alpha.881
  - @brains/content-formatters@0.2.0-alpha.881
  - @brains/job-queue@0.2.0-alpha.881
  - @brains/messaging-service@0.2.0-alpha.881
  - @brains/assets@0.2.0-alpha.881
  - @brains/db@0.2.0-alpha.881
  - @brains/utils@0.2.0-alpha.881

## 0.2.0-alpha.880

### Patch Changes

- Updated dependencies [[`39e18a1`](https://github.com/rizom-ai/brains/commit/39e18a11d87bb343645f7112684561335d64e5af)]:
  - @brains/contracts@0.2.0-alpha.880
  - @brains/content-formatters@0.2.0-alpha.880
  - @brains/job-queue@0.2.0-alpha.880
  - @brains/messaging-service@0.2.0-alpha.880
  - @brains/assets@0.2.0-alpha.880
  - @brains/db@0.2.0-alpha.880
  - @brains/utils@0.2.0-alpha.880

## 0.2.0-alpha.879

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.879
  - @brains/content-formatters@0.2.0-alpha.879
  - @brains/contracts@0.2.0-alpha.879
  - @brains/db@0.2.0-alpha.879
  - @brains/utils@0.2.0-alpha.879
  - @brains/job-queue@0.2.0-alpha.879
  - @brains/messaging-service@0.2.0-alpha.879

## 0.2.0-alpha.878

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.878
  - @brains/content-formatters@0.2.0-alpha.878
  - @brains/contracts@0.2.0-alpha.878
  - @brains/db@0.2.0-alpha.878
  - @brains/utils@0.2.0-alpha.878
  - @brains/job-queue@0.2.0-alpha.878
  - @brains/messaging-service@0.2.0-alpha.878

## 0.2.0-alpha.877

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.877
  - @brains/content-formatters@0.2.0-alpha.877
  - @brains/contracts@0.2.0-alpha.877
  - @brains/db@0.2.0-alpha.877
  - @brains/utils@0.2.0-alpha.877
  - @brains/job-queue@0.2.0-alpha.877
  - @brains/messaging-service@0.2.0-alpha.877

## 0.2.0-alpha.876

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.876
  - @brains/content-formatters@0.2.0-alpha.876
  - @brains/contracts@0.2.0-alpha.876
  - @brains/db@0.2.0-alpha.876
  - @brains/utils@0.2.0-alpha.876
  - @brains/job-queue@0.2.0-alpha.876
  - @brains/messaging-service@0.2.0-alpha.876

## 0.2.0-alpha.875

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.875
  - @brains/content-formatters@0.2.0-alpha.875
  - @brains/contracts@0.2.0-alpha.875
  - @brains/db@0.2.0-alpha.875
  - @brains/utils@0.2.0-alpha.875
  - @brains/job-queue@0.2.0-alpha.875
  - @brains/messaging-service@0.2.0-alpha.875

## 0.2.0-alpha.874

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.874
  - @brains/content-formatters@0.2.0-alpha.874
  - @brains/contracts@0.2.0-alpha.874
  - @brains/db@0.2.0-alpha.874
  - @brains/utils@0.2.0-alpha.874
  - @brains/job-queue@0.2.0-alpha.874
  - @brains/messaging-service@0.2.0-alpha.874

## 0.2.0-alpha.873

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.873
  - @brains/content-formatters@0.2.0-alpha.873
  - @brains/contracts@0.2.0-alpha.873
  - @brains/db@0.2.0-alpha.873
  - @brains/utils@0.2.0-alpha.873
  - @brains/job-queue@0.2.0-alpha.873
  - @brains/messaging-service@0.2.0-alpha.873

## 0.2.0-alpha.872

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.872
  - @brains/content-formatters@0.2.0-alpha.872
  - @brains/contracts@0.2.0-alpha.872
  - @brains/db@0.2.0-alpha.872
  - @brains/utils@0.2.0-alpha.872
  - @brains/job-queue@0.2.0-alpha.872
  - @brains/messaging-service@0.2.0-alpha.872

## 0.2.0-alpha.871

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.871
  - @brains/content-formatters@0.2.0-alpha.871
  - @brains/contracts@0.2.0-alpha.871
  - @brains/db@0.2.0-alpha.871
  - @brains/utils@0.2.0-alpha.871
  - @brains/job-queue@0.2.0-alpha.871
  - @brains/messaging-service@0.2.0-alpha.871

## 0.2.0-alpha.870

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.870
  - @brains/content-formatters@0.2.0-alpha.870
  - @brains/contracts@0.2.0-alpha.870
  - @brains/db@0.2.0-alpha.870
  - @brains/utils@0.2.0-alpha.870
  - @brains/job-queue@0.2.0-alpha.870
  - @brains/messaging-service@0.2.0-alpha.870

## 0.2.0-alpha.869

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.869
  - @brains/content-formatters@0.2.0-alpha.869
  - @brains/contracts@0.2.0-alpha.869
  - @brains/db@0.2.0-alpha.869
  - @brains/utils@0.2.0-alpha.869
  - @brains/job-queue@0.2.0-alpha.869
  - @brains/messaging-service@0.2.0-alpha.869

## 0.2.0-alpha.868

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.868
  - @brains/content-formatters@0.2.0-alpha.868
  - @brains/contracts@0.2.0-alpha.868
  - @brains/db@0.2.0-alpha.868
  - @brains/utils@0.2.0-alpha.868
  - @brains/job-queue@0.2.0-alpha.868
  - @brains/messaging-service@0.2.0-alpha.868

## 0.2.0-alpha.867

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.867
  - @brains/content-formatters@0.2.0-alpha.867
  - @brains/contracts@0.2.0-alpha.867
  - @brains/db@0.2.0-alpha.867
  - @brains/utils@0.2.0-alpha.867
  - @brains/job-queue@0.2.0-alpha.867
  - @brains/messaging-service@0.2.0-alpha.867

## 0.2.0-alpha.866

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.866
  - @brains/content-formatters@0.2.0-alpha.866
  - @brains/contracts@0.2.0-alpha.866
  - @brains/db@0.2.0-alpha.866
  - @brains/utils@0.2.0-alpha.866
  - @brains/job-queue@0.2.0-alpha.866
  - @brains/messaging-service@0.2.0-alpha.866

## 0.2.0-alpha.865

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.865
  - @brains/content-formatters@0.2.0-alpha.865
  - @brains/contracts@0.2.0-alpha.865
  - @brains/db@0.2.0-alpha.865
  - @brains/utils@0.2.0-alpha.865
  - @brains/job-queue@0.2.0-alpha.865
  - @brains/messaging-service@0.2.0-alpha.865

## 0.2.0-alpha.864

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.864
  - @brains/content-formatters@0.2.0-alpha.864
  - @brains/contracts@0.2.0-alpha.864
  - @brains/db@0.2.0-alpha.864
  - @brains/utils@0.2.0-alpha.864
  - @brains/job-queue@0.2.0-alpha.864
  - @brains/messaging-service@0.2.0-alpha.864

## 0.2.0-alpha.863

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.863
  - @brains/content-formatters@0.2.0-alpha.863
  - @brains/contracts@0.2.0-alpha.863
  - @brains/db@0.2.0-alpha.863
  - @brains/utils@0.2.0-alpha.863
  - @brains/job-queue@0.2.0-alpha.863
  - @brains/messaging-service@0.2.0-alpha.863

## 0.2.0-alpha.862

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.862
  - @brains/content-formatters@0.2.0-alpha.862
  - @brains/contracts@0.2.0-alpha.862
  - @brains/db@0.2.0-alpha.862
  - @brains/utils@0.2.0-alpha.862
  - @brains/job-queue@0.2.0-alpha.862
  - @brains/messaging-service@0.2.0-alpha.862

## 0.2.0-alpha.861

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.861
  - @brains/content-formatters@0.2.0-alpha.861
  - @brains/contracts@0.2.0-alpha.861
  - @brains/db@0.2.0-alpha.861
  - @brains/utils@0.2.0-alpha.861
  - @brains/job-queue@0.2.0-alpha.861
  - @brains/messaging-service@0.2.0-alpha.861

## 0.2.0-alpha.860

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.860
  - @brains/content-formatters@0.2.0-alpha.860
  - @brains/contracts@0.2.0-alpha.860
  - @brains/db@0.2.0-alpha.860
  - @brains/utils@0.2.0-alpha.860
  - @brains/job-queue@0.2.0-alpha.860
  - @brains/messaging-service@0.2.0-alpha.860

## 0.2.0-alpha.859

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.859
  - @brains/content-formatters@0.2.0-alpha.859
  - @brains/contracts@0.2.0-alpha.859
  - @brains/db@0.2.0-alpha.859
  - @brains/utils@0.2.0-alpha.859
  - @brains/job-queue@0.2.0-alpha.859
  - @brains/messaging-service@0.2.0-alpha.859

## 0.2.0-alpha.858

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.858
  - @brains/content-formatters@0.2.0-alpha.858
  - @brains/contracts@0.2.0-alpha.858
  - @brains/db@0.2.0-alpha.858
  - @brains/utils@0.2.0-alpha.858
  - @brains/job-queue@0.2.0-alpha.858
  - @brains/messaging-service@0.2.0-alpha.858

## 0.2.0-alpha.857

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.857
  - @brains/content-formatters@0.2.0-alpha.857
  - @brains/contracts@0.2.0-alpha.857
  - @brains/db@0.2.0-alpha.857
  - @brains/utils@0.2.0-alpha.857
  - @brains/job-queue@0.2.0-alpha.857
  - @brains/messaging-service@0.2.0-alpha.857

## 0.2.0-alpha.856

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.856
  - @brains/content-formatters@0.2.0-alpha.856
  - @brains/contracts@0.2.0-alpha.856
  - @brains/db@0.2.0-alpha.856
  - @brains/utils@0.2.0-alpha.856
  - @brains/job-queue@0.2.0-alpha.856
  - @brains/messaging-service@0.2.0-alpha.856

## 0.2.0-alpha.855

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.855
  - @brains/content-formatters@0.2.0-alpha.855
  - @brains/contracts@0.2.0-alpha.855
  - @brains/db@0.2.0-alpha.855
  - @brains/utils@0.2.0-alpha.855
  - @brains/job-queue@0.2.0-alpha.855
  - @brains/messaging-service@0.2.0-alpha.855

## 0.2.0-alpha.854

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.854
  - @brains/content-formatters@0.2.0-alpha.854
  - @brains/contracts@0.2.0-alpha.854
  - @brains/db@0.2.0-alpha.854
  - @brains/utils@0.2.0-alpha.854
  - @brains/job-queue@0.2.0-alpha.854
  - @brains/messaging-service@0.2.0-alpha.854

## 0.2.0-alpha.853

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.853
  - @brains/content-formatters@0.2.0-alpha.853
  - @brains/contracts@0.2.0-alpha.853
  - @brains/db@0.2.0-alpha.853
  - @brains/utils@0.2.0-alpha.853
  - @brains/job-queue@0.2.0-alpha.853
  - @brains/messaging-service@0.2.0-alpha.853

## 0.2.0-alpha.852

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.852
  - @brains/content-formatters@0.2.0-alpha.852
  - @brains/contracts@0.2.0-alpha.852
  - @brains/db@0.2.0-alpha.852
  - @brains/utils@0.2.0-alpha.852
  - @brains/job-queue@0.2.0-alpha.852
  - @brains/messaging-service@0.2.0-alpha.852

## 0.2.0-alpha.851

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.851
  - @brains/content-formatters@0.2.0-alpha.851
  - @brains/contracts@0.2.0-alpha.851
  - @brains/db@0.2.0-alpha.851
  - @brains/utils@0.2.0-alpha.851
  - @brains/job-queue@0.2.0-alpha.851
  - @brains/messaging-service@0.2.0-alpha.851

## 0.2.0-alpha.850

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.850
  - @brains/content-formatters@0.2.0-alpha.850
  - @brains/contracts@0.2.0-alpha.850
  - @brains/db@0.2.0-alpha.850
  - @brains/utils@0.2.0-alpha.850
  - @brains/job-queue@0.2.0-alpha.850
  - @brains/messaging-service@0.2.0-alpha.850

## 0.2.0-alpha.849

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.849
  - @brains/content-formatters@0.2.0-alpha.849
  - @brains/contracts@0.2.0-alpha.849
  - @brains/db@0.2.0-alpha.849
  - @brains/utils@0.2.0-alpha.849
  - @brains/job-queue@0.2.0-alpha.849
  - @brains/messaging-service@0.2.0-alpha.849

## 0.2.0-alpha.848

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.848
  - @brains/content-formatters@0.2.0-alpha.848
  - @brains/contracts@0.2.0-alpha.848
  - @brains/db@0.2.0-alpha.848
  - @brains/utils@0.2.0-alpha.848
  - @brains/job-queue@0.2.0-alpha.848
  - @brains/messaging-service@0.2.0-alpha.848

## 0.2.0-alpha.847

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.847
  - @brains/content-formatters@0.2.0-alpha.847
  - @brains/contracts@0.2.0-alpha.847
  - @brains/db@0.2.0-alpha.847
  - @brains/utils@0.2.0-alpha.847
  - @brains/job-queue@0.2.0-alpha.847
  - @brains/messaging-service@0.2.0-alpha.847

## 0.2.0-alpha.846

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.846
  - @brains/content-formatters@0.2.0-alpha.846
  - @brains/contracts@0.2.0-alpha.846
  - @brains/db@0.2.0-alpha.846
  - @brains/utils@0.2.0-alpha.846
  - @brains/job-queue@0.2.0-alpha.846
  - @brains/messaging-service@0.2.0-alpha.846

## 0.2.0-alpha.845

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.845
  - @brains/content-formatters@0.2.0-alpha.845
  - @brains/contracts@0.2.0-alpha.845
  - @brains/db@0.2.0-alpha.845
  - @brains/utils@0.2.0-alpha.845
  - @brains/job-queue@0.2.0-alpha.845
  - @brains/messaging-service@0.2.0-alpha.845

## 0.2.0-alpha.844

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.844
  - @brains/content-formatters@0.2.0-alpha.844
  - @brains/contracts@0.2.0-alpha.844
  - @brains/db@0.2.0-alpha.844
  - @brains/utils@0.2.0-alpha.844
  - @brains/job-queue@0.2.0-alpha.844
  - @brains/messaging-service@0.2.0-alpha.844

## 0.2.0-alpha.843

### Patch Changes

- Updated dependencies [[`19896e0`](https://github.com/rizom-ai/brains/commit/19896e02417d44a40fb954ad2a67ffa23493e95b)]:
  - @brains/contracts@0.2.0-alpha.843
  - @brains/content-formatters@0.2.0-alpha.843
  - @brains/job-queue@0.2.0-alpha.843
  - @brains/messaging-service@0.2.0-alpha.843
  - @brains/assets@0.2.0-alpha.843
  - @brains/db@0.2.0-alpha.843
  - @brains/utils@0.2.0-alpha.843

## 0.2.0-alpha.842

### Patch Changes

- Updated dependencies [[`9537af7`](https://github.com/rizom-ai/brains/commit/9537af7ec22a3dc90cb4d302982788bc9c625192)]:
  - @brains/utils@0.2.0-alpha.842
  - @brains/assets@0.2.0-alpha.842
  - @brains/content-formatters@0.2.0-alpha.842
  - @brains/contracts@0.2.0-alpha.842
  - @brains/db@0.2.0-alpha.842
  - @brains/job-queue@0.2.0-alpha.842
  - @brains/messaging-service@0.2.0-alpha.842

## 0.2.0-alpha.841

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.841
  - @brains/content-formatters@0.2.0-alpha.841
  - @brains/contracts@0.2.0-alpha.841
  - @brains/db@0.2.0-alpha.841
  - @brains/utils@0.2.0-alpha.841
  - @brains/job-queue@0.2.0-alpha.841
  - @brains/messaging-service@0.2.0-alpha.841

## 0.2.0-alpha.840

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.840
  - @brains/content-formatters@0.2.0-alpha.840
  - @brains/contracts@0.2.0-alpha.840
  - @brains/db@0.2.0-alpha.840
  - @brains/utils@0.2.0-alpha.840
  - @brains/job-queue@0.2.0-alpha.840
  - @brains/messaging-service@0.2.0-alpha.840

## 0.2.0-alpha.839

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.839
  - @brains/content-formatters@0.2.0-alpha.839
  - @brains/contracts@0.2.0-alpha.839
  - @brains/db@0.2.0-alpha.839
  - @brains/utils@0.2.0-alpha.839
  - @brains/job-queue@0.2.0-alpha.839
  - @brains/messaging-service@0.2.0-alpha.839

## 0.2.0-alpha.838

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.838
  - @brains/content-formatters@0.2.0-alpha.838
  - @brains/contracts@0.2.0-alpha.838
  - @brains/db@0.2.0-alpha.838
  - @brains/utils@0.2.0-alpha.838
  - @brains/job-queue@0.2.0-alpha.838
  - @brains/messaging-service@0.2.0-alpha.838

## 0.2.0-alpha.837

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.837
  - @brains/content-formatters@0.2.0-alpha.837
  - @brains/contracts@0.2.0-alpha.837
  - @brains/db@0.2.0-alpha.837
  - @brains/utils@0.2.0-alpha.837
  - @brains/job-queue@0.2.0-alpha.837
  - @brains/messaging-service@0.2.0-alpha.837

## 0.2.0-alpha.836

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.836
  - @brains/content-formatters@0.2.0-alpha.836
  - @brains/contracts@0.2.0-alpha.836
  - @brains/db@0.2.0-alpha.836
  - @brains/utils@0.2.0-alpha.836
  - @brains/job-queue@0.2.0-alpha.836
  - @brains/messaging-service@0.2.0-alpha.836

## 0.2.0-alpha.835

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.835
  - @brains/content-formatters@0.2.0-alpha.835
  - @brains/contracts@0.2.0-alpha.835
  - @brains/db@0.2.0-alpha.835
  - @brains/utils@0.2.0-alpha.835
  - @brains/job-queue@0.2.0-alpha.835
  - @brains/messaging-service@0.2.0-alpha.835

## 0.2.0-alpha.834

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.834
  - @brains/content-formatters@0.2.0-alpha.834
  - @brains/contracts@0.2.0-alpha.834
  - @brains/db@0.2.0-alpha.834
  - @brains/utils@0.2.0-alpha.834
  - @brains/job-queue@0.2.0-alpha.834
  - @brains/messaging-service@0.2.0-alpha.834

## 0.2.0-alpha.833

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.833
  - @brains/content-formatters@0.2.0-alpha.833
  - @brains/contracts@0.2.0-alpha.833
  - @brains/db@0.2.0-alpha.833
  - @brains/utils@0.2.0-alpha.833
  - @brains/job-queue@0.2.0-alpha.833
  - @brains/messaging-service@0.2.0-alpha.833

## 0.2.0-alpha.832

### Patch Changes

- Updated dependencies [[`6d12a5d`](https://github.com/rizom-ai/brains/commit/6d12a5d3938c48f47957e2f85ab8c4209e20c973)]:
  - @brains/contracts@0.2.0-alpha.832
  - @brains/content-formatters@0.2.0-alpha.832
  - @brains/job-queue@0.2.0-alpha.832
  - @brains/messaging-service@0.2.0-alpha.832
  - @brains/assets@0.2.0-alpha.832
  - @brains/db@0.2.0-alpha.832
  - @brains/utils@0.2.0-alpha.832

## 0.2.0-alpha.831

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.831
  - @brains/content-formatters@0.2.0-alpha.831
  - @brains/contracts@0.2.0-alpha.831
  - @brains/db@0.2.0-alpha.831
  - @brains/utils@0.2.0-alpha.831
  - @brains/job-queue@0.2.0-alpha.831
  - @brains/messaging-service@0.2.0-alpha.831

## 0.2.0-alpha.830

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.830
  - @brains/content-formatters@0.2.0-alpha.830
  - @brains/contracts@0.2.0-alpha.830
  - @brains/db@0.2.0-alpha.830
  - @brains/utils@0.2.0-alpha.830
  - @brains/job-queue@0.2.0-alpha.830
  - @brains/messaging-service@0.2.0-alpha.830

## 0.2.0-alpha.829

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.829
  - @brains/content-formatters@0.2.0-alpha.829
  - @brains/contracts@0.2.0-alpha.829
  - @brains/db@0.2.0-alpha.829
  - @brains/utils@0.2.0-alpha.829
  - @brains/job-queue@0.2.0-alpha.829
  - @brains/messaging-service@0.2.0-alpha.829

## 0.2.0-alpha.828

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.828
  - @brains/content-formatters@0.2.0-alpha.828
  - @brains/contracts@0.2.0-alpha.828
  - @brains/db@0.2.0-alpha.828
  - @brains/utils@0.2.0-alpha.828
  - @brains/job-queue@0.2.0-alpha.828
  - @brains/messaging-service@0.2.0-alpha.828

## 0.2.0-alpha.827

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.827
  - @brains/content-formatters@0.2.0-alpha.827
  - @brains/contracts@0.2.0-alpha.827
  - @brains/db@0.2.0-alpha.827
  - @brains/utils@0.2.0-alpha.827
  - @brains/job-queue@0.2.0-alpha.827
  - @brains/messaging-service@0.2.0-alpha.827

## 0.2.0-alpha.826

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.826
  - @brains/content-formatters@0.2.0-alpha.826
  - @brains/contracts@0.2.0-alpha.826
  - @brains/db@0.2.0-alpha.826
  - @brains/utils@0.2.0-alpha.826
  - @brains/job-queue@0.2.0-alpha.826
  - @brains/messaging-service@0.2.0-alpha.826

## 0.2.0-alpha.825

### Minor Changes

- [#1129](https://github.com/rizom-ai/brains/pull/1129) [`ff3596f`](https://github.com/rizom-ai/brains/commit/ff3596f31013f1b0a2da9670f640255f967b0f5d) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Studio has a Documents page under Library › Media: the brain's PDFs as a list, upload from the page, and each one opened with its file, an editable title, its facts, the posts that attach it and the entry it was made from. A document's address opens there instead of the editor. Uploads take up to 25 MB for documents, record their page count, and an entity's `create.fromUpload` may name its own `maxBytes`.

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.825
  - @brains/content-formatters@0.2.0-alpha.825
  - @brains/contracts@0.2.0-alpha.825
  - @brains/db@0.2.0-alpha.825
  - @brains/utils@0.2.0-alpha.825
  - @brains/job-queue@0.2.0-alpha.825
  - @brains/messaging-service@0.2.0-alpha.825

## 0.2.0-alpha.824

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.824
  - @brains/content-formatters@0.2.0-alpha.824
  - @brains/contracts@0.2.0-alpha.824
  - @brains/db@0.2.0-alpha.824
  - @brains/utils@0.2.0-alpha.824
  - @brains/job-queue@0.2.0-alpha.824
  - @brains/messaging-service@0.2.0-alpha.824

## 0.2.0-alpha.823

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.823
  - @brains/content-formatters@0.2.0-alpha.823
  - @brains/contracts@0.2.0-alpha.823
  - @brains/db@0.2.0-alpha.823
  - @brains/utils@0.2.0-alpha.823
  - @brains/job-queue@0.2.0-alpha.823
  - @brains/messaging-service@0.2.0-alpha.823

## 0.2.0-alpha.822

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.822
  - @brains/content-formatters@0.2.0-alpha.822
  - @brains/contracts@0.2.0-alpha.822
  - @brains/db@0.2.0-alpha.822
  - @brains/utils@0.2.0-alpha.822
  - @brains/job-queue@0.2.0-alpha.822
  - @brains/messaging-service@0.2.0-alpha.822

## 0.2.0-alpha.821

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.821
  - @brains/content-formatters@0.2.0-alpha.821
  - @brains/contracts@0.2.0-alpha.821
  - @brains/db@0.2.0-alpha.821
  - @brains/utils@0.2.0-alpha.821
  - @brains/job-queue@0.2.0-alpha.821
  - @brains/messaging-service@0.2.0-alpha.821

## 0.2.0-alpha.820

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.820
  - @brains/content-formatters@0.2.0-alpha.820
  - @brains/contracts@0.2.0-alpha.820
  - @brains/db@0.2.0-alpha.820
  - @brains/utils@0.2.0-alpha.820
  - @brains/job-queue@0.2.0-alpha.820
  - @brains/messaging-service@0.2.0-alpha.820

## 0.2.0-alpha.819

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.819
  - @brains/content-formatters@0.2.0-alpha.819
  - @brains/contracts@0.2.0-alpha.819
  - @brains/db@0.2.0-alpha.819
  - @brains/utils@0.2.0-alpha.819
  - @brains/job-queue@0.2.0-alpha.819
  - @brains/messaging-service@0.2.0-alpha.819

## 0.2.0-alpha.818

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.818
  - @brains/content-formatters@0.2.0-alpha.818
  - @brains/contracts@0.2.0-alpha.818
  - @brains/db@0.2.0-alpha.818
  - @brains/utils@0.2.0-alpha.818
  - @brains/job-queue@0.2.0-alpha.818
  - @brains/messaging-service@0.2.0-alpha.818

## 0.2.0-alpha.817

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.817
  - @brains/content-formatters@0.2.0-alpha.817
  - @brains/contracts@0.2.0-alpha.817
  - @brains/db@0.2.0-alpha.817
  - @brains/utils@0.2.0-alpha.817
  - @brains/job-queue@0.2.0-alpha.817
  - @brains/messaging-service@0.2.0-alpha.817

## 0.2.0-alpha.816

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.816
  - @brains/content-formatters@0.2.0-alpha.816
  - @brains/contracts@0.2.0-alpha.816
  - @brains/db@0.2.0-alpha.816
  - @brains/utils@0.2.0-alpha.816
  - @brains/job-queue@0.2.0-alpha.816
  - @brains/messaging-service@0.2.0-alpha.816

## 0.2.0-alpha.815

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.815
  - @brains/content-formatters@0.2.0-alpha.815
  - @brains/contracts@0.2.0-alpha.815
  - @brains/db@0.2.0-alpha.815
  - @brains/utils@0.2.0-alpha.815
  - @brains/job-queue@0.2.0-alpha.815
  - @brains/messaging-service@0.2.0-alpha.815

## 0.2.0-alpha.814

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.814
  - @brains/content-formatters@0.2.0-alpha.814
  - @brains/contracts@0.2.0-alpha.814
  - @brains/db@0.2.0-alpha.814
  - @brains/utils@0.2.0-alpha.814
  - @brains/job-queue@0.2.0-alpha.814
  - @brains/messaging-service@0.2.0-alpha.814

## 0.2.0-alpha.813

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.813
  - @brains/content-formatters@0.2.0-alpha.813
  - @brains/contracts@0.2.0-alpha.813
  - @brains/db@0.2.0-alpha.813
  - @brains/utils@0.2.0-alpha.813
  - @brains/job-queue@0.2.0-alpha.813
  - @brains/messaging-service@0.2.0-alpha.813

## 0.2.0-alpha.812

### Patch Changes

- Updated dependencies [[`bcc97a0`](https://github.com/rizom-ai/brains/commit/bcc97a0dec23b6c283bbec9ffe365490c4ef2662), [`d23cae4`](https://github.com/rizom-ai/brains/commit/d23cae458380fee94c98efd06f25c297f5b86635)]:
  - @brains/contracts@0.2.0-alpha.812
  - @brains/content-formatters@0.2.0-alpha.812
  - @brains/job-queue@0.2.0-alpha.812
  - @brains/messaging-service@0.2.0-alpha.812
  - @brains/assets@0.2.0-alpha.812
  - @brains/db@0.2.0-alpha.812
  - @brains/utils@0.2.0-alpha.812

## 0.2.0-alpha.811

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.811
  - @brains/content-formatters@0.2.0-alpha.811
  - @brains/contracts@0.2.0-alpha.811
  - @brains/db@0.2.0-alpha.811
  - @brains/utils@0.2.0-alpha.811
  - @brains/job-queue@0.2.0-alpha.811
  - @brains/messaging-service@0.2.0-alpha.811

## 0.2.0-alpha.810

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.810
  - @brains/content-formatters@0.2.0-alpha.810
  - @brains/contracts@0.2.0-alpha.810
  - @brains/db@0.2.0-alpha.810
  - @brains/utils@0.2.0-alpha.810
  - @brains/job-queue@0.2.0-alpha.810
  - @brains/messaging-service@0.2.0-alpha.810

## 0.2.0-alpha.809

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.809
  - @brains/content-formatters@0.2.0-alpha.809
  - @brains/contracts@0.2.0-alpha.809
  - @brains/db@0.2.0-alpha.809
  - @brains/utils@0.2.0-alpha.809
  - @brains/job-queue@0.2.0-alpha.809
  - @brains/messaging-service@0.2.0-alpha.809

## 0.2.0-alpha.808

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.808
  - @brains/content-formatters@0.2.0-alpha.808
  - @brains/contracts@0.2.0-alpha.808
  - @brains/db@0.2.0-alpha.808
  - @brains/utils@0.2.0-alpha.808
  - @brains/job-queue@0.2.0-alpha.808
  - @brains/messaging-service@0.2.0-alpha.808

## 0.2.0-alpha.807

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.807
  - @brains/content-formatters@0.2.0-alpha.807
  - @brains/contracts@0.2.0-alpha.807
  - @brains/db@0.2.0-alpha.807
  - @brains/utils@0.2.0-alpha.807
  - @brains/job-queue@0.2.0-alpha.807
  - @brains/messaging-service@0.2.0-alpha.807

## 0.2.0-alpha.806

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.806
  - @brains/content-formatters@0.2.0-alpha.806
  - @brains/contracts@0.2.0-alpha.806
  - @brains/db@0.2.0-alpha.806
  - @brains/utils@0.2.0-alpha.806
  - @brains/job-queue@0.2.0-alpha.806
  - @brains/messaging-service@0.2.0-alpha.806

## 0.2.0-alpha.805

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.805
  - @brains/content-formatters@0.2.0-alpha.805
  - @brains/contracts@0.2.0-alpha.805
  - @brains/db@0.2.0-alpha.805
  - @brains/utils@0.2.0-alpha.805
  - @brains/job-queue@0.2.0-alpha.805
  - @brains/messaging-service@0.2.0-alpha.805

## 0.2.0-alpha.804

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.804
  - @brains/content-formatters@0.2.0-alpha.804
  - @brains/contracts@0.2.0-alpha.804
  - @brains/db@0.2.0-alpha.804
  - @brains/utils@0.2.0-alpha.804
  - @brains/job-queue@0.2.0-alpha.804
  - @brains/messaging-service@0.2.0-alpha.804

## 0.2.0-alpha.803

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.803
  - @brains/content-formatters@0.2.0-alpha.803
  - @brains/contracts@0.2.0-alpha.803
  - @brains/db@0.2.0-alpha.803
  - @brains/utils@0.2.0-alpha.803
  - @brains/job-queue@0.2.0-alpha.803
  - @brains/messaging-service@0.2.0-alpha.803

## 0.2.0-alpha.802

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.802
  - @brains/content-formatters@0.2.0-alpha.802
  - @brains/contracts@0.2.0-alpha.802
  - @brains/db@0.2.0-alpha.802
  - @brains/utils@0.2.0-alpha.802
  - @brains/job-queue@0.2.0-alpha.802
  - @brains/messaging-service@0.2.0-alpha.802

## 0.2.0-alpha.801

### Patch Changes

- Updated dependencies [[`5e2c373`](https://github.com/rizom-ai/brains/commit/5e2c3736ff82b900ecfb6f689fe067b94cb4766c)]:
  - @brains/contracts@0.2.0-alpha.801
  - @brains/content-formatters@0.2.0-alpha.801
  - @brains/job-queue@0.2.0-alpha.801
  - @brains/messaging-service@0.2.0-alpha.801
  - @brains/assets@0.2.0-alpha.801
  - @brains/db@0.2.0-alpha.801
  - @brains/utils@0.2.0-alpha.801

## 0.2.0-alpha.800

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.800
  - @brains/content-formatters@0.2.0-alpha.800
  - @brains/contracts@0.2.0-alpha.800
  - @brains/db@0.2.0-alpha.800
  - @brains/utils@0.2.0-alpha.800
  - @brains/job-queue@0.2.0-alpha.800
  - @brains/messaging-service@0.2.0-alpha.800

## 0.2.0-alpha.799

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.799
  - @brains/content-formatters@0.2.0-alpha.799
  - @brains/contracts@0.2.0-alpha.799
  - @brains/db@0.2.0-alpha.799
  - @brains/utils@0.2.0-alpha.799
  - @brains/job-queue@0.2.0-alpha.799
  - @brains/messaging-service@0.2.0-alpha.799

## 0.2.0-alpha.798

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.798
  - @brains/content-formatters@0.2.0-alpha.798
  - @brains/contracts@0.2.0-alpha.798
  - @brains/db@0.2.0-alpha.798
  - @brains/utils@0.2.0-alpha.798
  - @brains/job-queue@0.2.0-alpha.798
  - @brains/messaging-service@0.2.0-alpha.798

## 0.2.0-alpha.797

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.797
  - @brains/content-formatters@0.2.0-alpha.797
  - @brains/contracts@0.2.0-alpha.797
  - @brains/db@0.2.0-alpha.797
  - @brains/utils@0.2.0-alpha.797
  - @brains/job-queue@0.2.0-alpha.797
  - @brains/messaging-service@0.2.0-alpha.797

## 0.2.0-alpha.796

### Minor Changes

- [#1077](https://github.com/rizom-ai/brains/pull/1077) [`bc2a12d`](https://github.com/rizom-ai/brains/commit/bc2a12dd42e5b90b532d2212f1b5ca92e23ca5d8) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Publishing is one board, a post starts as a draft, and Site leads with the site itself.

  - Studio starts a new entry of a publishable type as a draft, and leaves the fields its type needs to publish empty instead of required, so creating a post asks only for its title and body. Stored posts are read as before.
  - An entity type's `publish` declaration can name `requiredFields`. Posts name excerpt and author. content-pipeline refuses to queue or publish an entry until those are filled, saying what to add ("Add excerpt and author before publishing.").
  - In Studio the status field is read-only for types a publishing workspace handles: the publish control moves it. That control names what a draft still needs, and keeps Queue and Publish unavailable until it is filled.
  - Publishing is a board: Drafts, Queued, Published and Failed. A card moves on by its button or by dragging it to the next column: a draft is queued, a queued entry goes back to drafts, and a failure is retried. Each card shows its type and destination, a draft shows what it still needs, and a publication shows when it went out. The pipeline snapshot lists recent drafts and publications instead of only counting them.
  - Site leads with one sentence on how the preview stands against the live site, the links to open either, and Build preview and Publish site. Build details, routes and automation follow under Technical.

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.796
  - @brains/content-formatters@0.2.0-alpha.796
  - @brains/contracts@0.2.0-alpha.796
  - @brains/db@0.2.0-alpha.796
  - @brains/utils@0.2.0-alpha.796
  - @brains/job-queue@0.2.0-alpha.796
  - @brains/messaging-service@0.2.0-alpha.796

## 0.2.0-alpha.795

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.795
  - @brains/content-formatters@0.2.0-alpha.795
  - @brains/contracts@0.2.0-alpha.795
  - @brains/db@0.2.0-alpha.795
  - @brains/utils@0.2.0-alpha.795
  - @brains/job-queue@0.2.0-alpha.795
  - @brains/messaging-service@0.2.0-alpha.795

## 0.2.0-alpha.794

### Patch Changes

- Updated dependencies [[`6cf28c6`](https://github.com/rizom-ai/brains/commit/6cf28c6fe5e38b4569b4ff0dc9b328cff20c0205)]:
  - @brains/contracts@0.2.0-alpha.794
  - @brains/content-formatters@0.2.0-alpha.794
  - @brains/job-queue@0.2.0-alpha.794
  - @brains/messaging-service@0.2.0-alpha.794
  - @brains/assets@0.2.0-alpha.794
  - @brains/db@0.2.0-alpha.794
  - @brains/utils@0.2.0-alpha.794

## 0.2.0-alpha.793

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.793
  - @brains/content-formatters@0.2.0-alpha.793
  - @brains/contracts@0.2.0-alpha.793
  - @brains/db@0.2.0-alpha.793
  - @brains/utils@0.2.0-alpha.793
  - @brains/job-queue@0.2.0-alpha.793
  - @brains/messaging-service@0.2.0-alpha.793

## 0.2.0-alpha.792

### Patch Changes

- Updated dependencies [[`a52afd8`](https://github.com/rizom-ai/brains/commit/a52afd851a87a7333c51dfec485d59136dbf418e)]:
  - @brains/contracts@0.2.0-alpha.792
  - @brains/content-formatters@0.2.0-alpha.792
  - @brains/job-queue@0.2.0-alpha.792
  - @brains/messaging-service@0.2.0-alpha.792
  - @brains/assets@0.2.0-alpha.792
  - @brains/db@0.2.0-alpha.792
  - @brains/utils@0.2.0-alpha.792

## 0.2.0-alpha.791

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.791
  - @brains/content-formatters@0.2.0-alpha.791
  - @brains/contracts@0.2.0-alpha.791
  - @brains/db@0.2.0-alpha.791
  - @brains/utils@0.2.0-alpha.791
  - @brains/job-queue@0.2.0-alpha.791
  - @brains/messaging-service@0.2.0-alpha.791

## 0.2.0-alpha.790

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.790
  - @brains/content-formatters@0.2.0-alpha.790
  - @brains/contracts@0.2.0-alpha.790
  - @brains/db@0.2.0-alpha.790
  - @brains/utils@0.2.0-alpha.790
  - @brains/job-queue@0.2.0-alpha.790
  - @brains/messaging-service@0.2.0-alpha.790

## 0.2.0-alpha.789

### Minor Changes

- [#1070](https://github.com/rizom-ai/brains/pull/1070) [`a5be1aa`](https://github.com/rizom-ai/brains/commit/a5be1aa11f9f800c98551ee091ac3ef6fb397158) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A post joins a series through the Series group.

  - A post holds `series`, a list of one series name, in place of `seriesName` and `seriesIndex`. Content with the old fields must be converted: `seriesName: X` becomes `series: [X]`, and `seriesIndex` is removed. The old fields are no longer read.
  - A post's place in its series is worked out, not stored: published posts in order of publication, then drafts in the order they were made. The series page, "Part X of N", the blog lists and the Bluesky record all use this order.
  - A collection type can bring its own group with `memberGroup`. The series type brings Series, offered over the types that declare `series` as a list of names, so Studio lists each series with its member count, and choosing a post's series is the same as choosing any group.
  - A type's `list` view can read other entries, so a listed post knows its place in its series.

### Patch Changes

- Updated dependencies [[`a5be1aa`](https://github.com/rizom-ai/brains/commit/a5be1aa11f9f800c98551ee091ac3ef6fb397158)]:
  - @brains/contracts@0.2.0-alpha.789
  - @brains/content-formatters@0.2.0-alpha.789
  - @brains/job-queue@0.2.0-alpha.789
  - @brains/messaging-service@0.2.0-alpha.789
  - @brains/assets@0.2.0-alpha.789
  - @brains/db@0.2.0-alpha.789
  - @brains/utils@0.2.0-alpha.789

## 0.2.0-alpha.788

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.788
  - @brains/content-formatters@0.2.0-alpha.788
  - @brains/contracts@0.2.0-alpha.788
  - @brains/db@0.2.0-alpha.788
  - @brains/utils@0.2.0-alpha.788
  - @brains/job-queue@0.2.0-alpha.788
  - @brains/messaging-service@0.2.0-alpha.788

## 0.2.0-alpha.787

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.787
  - @brains/content-formatters@0.2.0-alpha.787
  - @brains/contracts@0.2.0-alpha.787
  - @brains/db@0.2.0-alpha.787
  - @brains/utils@0.2.0-alpha.787
  - @brains/job-queue@0.2.0-alpha.787
  - @brains/messaging-service@0.2.0-alpha.787

## 0.2.0-alpha.786

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.786
  - @brains/content-formatters@0.2.0-alpha.786
  - @brains/contracts@0.2.0-alpha.786
  - @brains/db@0.2.0-alpha.786
  - @brains/utils@0.2.0-alpha.786
  - @brains/job-queue@0.2.0-alpha.786
  - @brains/messaging-service@0.2.0-alpha.786

## 0.2.0-alpha.785

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.785
  - @brains/content-formatters@0.2.0-alpha.785
  - @brains/contracts@0.2.0-alpha.785
  - @brains/db@0.2.0-alpha.785
  - @brains/utils@0.2.0-alpha.785
  - @brains/job-queue@0.2.0-alpha.785
  - @brains/messaging-service@0.2.0-alpha.785

## 0.2.0-alpha.784

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.784
  - @brains/content-formatters@0.2.0-alpha.784
  - @brains/contracts@0.2.0-alpha.784
  - @brains/db@0.2.0-alpha.784
  - @brains/utils@0.2.0-alpha.784
  - @brains/job-queue@0.2.0-alpha.784
  - @brains/messaging-service@0.2.0-alpha.784

## 0.2.0-alpha.783

### Patch Changes

- [#1063](https://github.com/rizom-ai/brains/pull/1063) [`375b33c`](https://github.com/rizom-ai/brains/commit/375b33c14e11cbef1e3caef02fced51f2fd6039b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Permission to publish is no longer permission to edit. A write that moves a record into one of its publish statuses, or writes a record already in one, needed only the `publish` action, so it could change the record's body or other fields on a type whose `update` was refused. Such a write now needs `update` as well when it changes anything besides the status, on every path: `system_update`, a Studio save, a save on the drive, a conflict resolution and a generation over a published destination. A type nobody may update is published as it stands.
- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.783
  - @brains/content-formatters@0.2.0-alpha.783
  - @brains/contracts@0.2.0-alpha.783
  - @brains/db@0.2.0-alpha.783
  - @brains/utils@0.2.0-alpha.783
  - @brains/job-queue@0.2.0-alpha.783
  - @brains/messaging-service@0.2.0-alpha.783

## 0.2.0-alpha.782

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.782
  - @brains/content-formatters@0.2.0-alpha.782
  - @brains/contracts@0.2.0-alpha.782
  - @brains/db@0.2.0-alpha.782
  - @brains/utils@0.2.0-alpha.782
  - @brains/job-queue@0.2.0-alpha.782
  - @brains/messaging-service@0.2.0-alpha.782

## 0.2.0-alpha.781

### Patch Changes

- Updated dependencies [[`b1b08de`](https://github.com/rizom-ai/brains/commit/b1b08de76f5779cbb32b6f0d0e5e5f20a798f7ab)]:
  - @brains/contracts@0.2.0-alpha.781
  - @brains/content-formatters@0.2.0-alpha.781
  - @brains/job-queue@0.2.0-alpha.781
  - @brains/messaging-service@0.2.0-alpha.781
  - @brains/assets@0.2.0-alpha.781
  - @brains/db@0.2.0-alpha.781
  - @brains/utils@0.2.0-alpha.781

## 0.2.0-alpha.780

### Patch Changes

- Updated dependencies [[`f9aae55`](https://github.com/rizom-ai/brains/commit/f9aae553b12c1de03839ef758e1321cf6b86c5cc)]:
  - @brains/contracts@0.2.0-alpha.780
  - @brains/content-formatters@0.2.0-alpha.780
  - @brains/job-queue@0.2.0-alpha.780
  - @brains/messaging-service@0.2.0-alpha.780
  - @brains/assets@0.2.0-alpha.780
  - @brains/db@0.2.0-alpha.780
  - @brains/utils@0.2.0-alpha.780

## 0.2.0-alpha.779

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.779
  - @brains/content-formatters@0.2.0-alpha.779
  - @brains/contracts@0.2.0-alpha.779
  - @brains/db@0.2.0-alpha.779
  - @brains/utils@0.2.0-alpha.779
  - @brains/job-queue@0.2.0-alpha.779
  - @brains/messaging-service@0.2.0-alpha.779

## 0.2.0-alpha.778

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.778
  - @brains/content-formatters@0.2.0-alpha.778
  - @brains/contracts@0.2.0-alpha.778
  - @brains/db@0.2.0-alpha.778
  - @brains/utils@0.2.0-alpha.778
  - @brains/job-queue@0.2.0-alpha.778
  - @brains/messaging-service@0.2.0-alpha.778

## 0.2.0-alpha.777

### Patch Changes

- Updated dependencies [[`0a8b563`](https://github.com/rizom-ai/brains/commit/0a8b5632c175ac618101aed5ae9fa727a6408743)]:
  - @brains/contracts@0.2.0-alpha.777
  - @brains/content-formatters@0.2.0-alpha.777
  - @brains/job-queue@0.2.0-alpha.777
  - @brains/messaging-service@0.2.0-alpha.777
  - @brains/assets@0.2.0-alpha.777
  - @brains/db@0.2.0-alpha.777
  - @brains/utils@0.2.0-alpha.777

## 0.2.0-alpha.776

### Patch Changes

- Updated dependencies [[`fab1f73`](https://github.com/rizom-ai/brains/commit/fab1f73985b8fc7f63f332f252d233b20c5f4be5)]:
  - @brains/contracts@0.2.0-alpha.776
  - @brains/content-formatters@0.2.0-alpha.776
  - @brains/job-queue@0.2.0-alpha.776
  - @brains/messaging-service@0.2.0-alpha.776
  - @brains/assets@0.2.0-alpha.776
  - @brains/db@0.2.0-alpha.776
  - @brains/utils@0.2.0-alpha.776

## 0.2.0-alpha.775

### Patch Changes

- Updated dependencies [[`8158b6a`](https://github.com/rizom-ai/brains/commit/8158b6a3d2153258161cc3781a5fe31de74e94a2)]:
  - @brains/contracts@0.2.0-alpha.775
  - @brains/content-formatters@0.2.0-alpha.775
  - @brains/job-queue@0.2.0-alpha.775
  - @brains/messaging-service@0.2.0-alpha.775
  - @brains/assets@0.2.0-alpha.775
  - @brains/db@0.2.0-alpha.775
  - @brains/utils@0.2.0-alpha.775

## 0.2.0-alpha.774

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.774
  - @brains/content-formatters@0.2.0-alpha.774
  - @brains/contracts@0.2.0-alpha.774
  - @brains/db@0.2.0-alpha.774
  - @brains/utils@0.2.0-alpha.774
  - @brains/job-queue@0.2.0-alpha.774
  - @brains/messaging-service@0.2.0-alpha.774

## 0.2.0-alpha.773

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.773
  - @brains/content-formatters@0.2.0-alpha.773
  - @brains/contracts@0.2.0-alpha.773
  - @brains/db@0.2.0-alpha.773
  - @brains/utils@0.2.0-alpha.773
  - @brains/job-queue@0.2.0-alpha.773
  - @brains/messaging-service@0.2.0-alpha.773

## 0.2.0-alpha.772

### Patch Changes

- [#1048](https://github.com/rizom-ai/brains/pull/1048) [`cb6fc29`](https://github.com/rizom-ai/brains/commit/cb6fc29dd5bed47a6d619d5e0eaeb477110d7fb3) Thanks [@yeehaa123](https://github.com/yeehaa123)! - An entity type can declare `contentRepo: false` when its records must never leave the database. No file write is queued for such a record, directory sync writes it no file and reads no file as one, and its having no file is never taken as a deletion.
- Updated dependencies [[`08e8ee5`](https://github.com/rizom-ai/brains/commit/08e8ee536d674ee23a1abb5fd0d0a8205a12a3d4), [`74901a1`](https://github.com/rizom-ai/brains/commit/74901a1e43935e5e64ecaab090c0824689bf0631)]:
  - @brains/contracts@0.2.0-alpha.772
  - @brains/content-formatters@0.2.0-alpha.772
  - @brains/job-queue@0.2.0-alpha.772
  - @brains/messaging-service@0.2.0-alpha.772
  - @brains/assets@0.2.0-alpha.772
  - @brains/db@0.2.0-alpha.772
  - @brains/utils@0.2.0-alpha.772

## 0.2.0-alpha.771

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.771
  - @brains/content-formatters@0.2.0-alpha.771
  - @brains/contracts@0.2.0-alpha.771
  - @brains/db@0.2.0-alpha.771
  - @brains/utils@0.2.0-alpha.771
  - @brains/job-queue@0.2.0-alpha.771
  - @brains/messaging-service@0.2.0-alpha.771

## 0.2.0-alpha.770

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.770
  - @brains/content-formatters@0.2.0-alpha.770
  - @brains/contracts@0.2.0-alpha.770
  - @brains/db@0.2.0-alpha.770
  - @brains/utils@0.2.0-alpha.770
  - @brains/job-queue@0.2.0-alpha.770
  - @brains/messaging-service@0.2.0-alpha.770

## 0.2.0-alpha.769

### Patch Changes

- [#1028](https://github.com/rizom-ai/brains/pull/1028) [`f388015`](https://github.com/rizom-ai/brains/commit/f3880158840d002dfd99e8f776302f36b63b2a76) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A brain mounted as a drive and opened as an Obsidian vault keeps the vault's settings. Obsidian's `.obsidian` folder was a temporary item like any other hidden folder, gone ten minutes after its last use and on every restart, so the vault forgot its open tabs, settings and plugins. It is now stored per person with the brain's runtime state, 32 MiB at most, and is there after a restart and from that person's other devices. Other hidden folders stay temporary.

  Renaming a note's file on the drive renames the note. The brain had no rename: a file name was an id fixed at creation, and the drive refused the request, which left a mount showing a name the brain did not have. A note is now renamed in one step that keeps its text, metadata, visibility, creation date and embedding, announced as `entity:renamed` rather than as a delete and a create. Its file in `brain-data/` moves with it. Other types keep their names.

- Updated dependencies [[`f388015`](https://github.com/rizom-ai/brains/commit/f3880158840d002dfd99e8f776302f36b63b2a76)]:
  - @brains/contracts@0.2.0-alpha.769
  - @brains/content-formatters@0.2.0-alpha.769
  - @brains/job-queue@0.2.0-alpha.769
  - @brains/messaging-service@0.2.0-alpha.769
  - @brains/assets@0.2.0-alpha.769
  - @brains/db@0.2.0-alpha.769
  - @brains/utils@0.2.0-alpha.769

## 0.2.0-alpha.768

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.768
  - @brains/content-formatters@0.2.0-alpha.768
  - @brains/contracts@0.2.0-alpha.768
  - @brains/db@0.2.0-alpha.768
  - @brains/utils@0.2.0-alpha.768
  - @brains/job-queue@0.2.0-alpha.768
  - @brains/messaging-service@0.2.0-alpha.768

## 0.2.0-alpha.767

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.767
  - @brains/content-formatters@0.2.0-alpha.767
  - @brains/contracts@0.2.0-alpha.767
  - @brains/db@0.2.0-alpha.767
  - @brains/utils@0.2.0-alpha.767
  - @brains/job-queue@0.2.0-alpha.767
  - @brains/messaging-service@0.2.0-alpha.767

## 0.2.0-alpha.766

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.766
  - @brains/content-formatters@0.2.0-alpha.766
  - @brains/contracts@0.2.0-alpha.766
  - @brains/db@0.2.0-alpha.766
  - @brains/utils@0.2.0-alpha.766
  - @brains/job-queue@0.2.0-alpha.766
  - @brains/messaging-service@0.2.0-alpha.766

## 0.2.0-alpha.765

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.765
  - @brains/content-formatters@0.2.0-alpha.765
  - @brains/contracts@0.2.0-alpha.765
  - @brains/db@0.2.0-alpha.765
  - @brains/utils@0.2.0-alpha.765
  - @brains/job-queue@0.2.0-alpha.765
  - @brains/messaging-service@0.2.0-alpha.765

## 0.2.0-alpha.764

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.764
  - @brains/content-formatters@0.2.0-alpha.764
  - @brains/contracts@0.2.0-alpha.764
  - @brains/db@0.2.0-alpha.764
  - @brains/utils@0.2.0-alpha.764
  - @brains/job-queue@0.2.0-alpha.764
  - @brains/messaging-service@0.2.0-alpha.764

## 0.2.0-alpha.763

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.763
  - @brains/content-formatters@0.2.0-alpha.763
  - @brains/contracts@0.2.0-alpha.763
  - @brains/db@0.2.0-alpha.763
  - @brains/utils@0.2.0-alpha.763
  - @brains/job-queue@0.2.0-alpha.763
  - @brains/messaging-service@0.2.0-alpha.763

## 0.2.0-alpha.762

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.762
  - @brains/content-formatters@0.2.0-alpha.762
  - @brains/contracts@0.2.0-alpha.762
  - @brains/db@0.2.0-alpha.762
  - @brains/utils@0.2.0-alpha.762
  - @brains/job-queue@0.2.0-alpha.762
  - @brains/messaging-service@0.2.0-alpha.762

## 0.2.0-alpha.761

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.761
  - @brains/content-formatters@0.2.0-alpha.761
  - @brains/contracts@0.2.0-alpha.761
  - @brains/db@0.2.0-alpha.761
  - @brains/utils@0.2.0-alpha.761
  - @brains/job-queue@0.2.0-alpha.761
  - @brains/messaging-service@0.2.0-alpha.761

## 0.2.0-alpha.760

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.760
  - @brains/content-formatters@0.2.0-alpha.760
  - @brains/contracts@0.2.0-alpha.760
  - @brains/db@0.2.0-alpha.760
  - @brains/utils@0.2.0-alpha.760
  - @brains/job-queue@0.2.0-alpha.760
  - @brains/messaging-service@0.2.0-alpha.760

## 0.2.0-alpha.759

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.759
  - @brains/content-formatters@0.2.0-alpha.759
  - @brains/contracts@0.2.0-alpha.759
  - @brains/db@0.2.0-alpha.759
  - @brains/utils@0.2.0-alpha.759
  - @brains/job-queue@0.2.0-alpha.759
  - @brains/messaging-service@0.2.0-alpha.759

## 0.2.0-alpha.758

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.758
  - @brains/content-formatters@0.2.0-alpha.758
  - @brains/contracts@0.2.0-alpha.758
  - @brains/db@0.2.0-alpha.758
  - @brains/utils@0.2.0-alpha.758
  - @brains/job-queue@0.2.0-alpha.758
  - @brains/messaging-service@0.2.0-alpha.758

## 0.2.0-alpha.757

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.757
  - @brains/content-formatters@0.2.0-alpha.757
  - @brains/contracts@0.2.0-alpha.757
  - @brains/db@0.2.0-alpha.757
  - @brains/utils@0.2.0-alpha.757
  - @brains/job-queue@0.2.0-alpha.757
  - @brains/messaging-service@0.2.0-alpha.757

## 0.2.0-alpha.756

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.756
  - @brains/content-formatters@0.2.0-alpha.756
  - @brains/contracts@0.2.0-alpha.756
  - @brains/db@0.2.0-alpha.756
  - @brains/utils@0.2.0-alpha.756
  - @brains/job-queue@0.2.0-alpha.756
  - @brains/messaging-service@0.2.0-alpha.756

## 0.2.0-alpha.755

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.755
  - @brains/content-formatters@0.2.0-alpha.755
  - @brains/contracts@0.2.0-alpha.755
  - @brains/db@0.2.0-alpha.755
  - @brains/utils@0.2.0-alpha.755
  - @brains/job-queue@0.2.0-alpha.755
  - @brains/messaging-service@0.2.0-alpha.755

## 0.2.0-alpha.754

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.754
  - @brains/content-formatters@0.2.0-alpha.754
  - @brains/contracts@0.2.0-alpha.754
  - @brains/db@0.2.0-alpha.754
  - @brains/utils@0.2.0-alpha.754
  - @brains/job-queue@0.2.0-alpha.754
  - @brains/messaging-service@0.2.0-alpha.754

## 0.2.0-alpha.753

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.753
  - @brains/content-formatters@0.2.0-alpha.753
  - @brains/contracts@0.2.0-alpha.753
  - @brains/db@0.2.0-alpha.753
  - @brains/utils@0.2.0-alpha.753
  - @brains/job-queue@0.2.0-alpha.753
  - @brains/messaging-service@0.2.0-alpha.753

## 0.2.0-alpha.752

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.752
  - @brains/content-formatters@0.2.0-alpha.752
  - @brains/contracts@0.2.0-alpha.752
  - @brains/db@0.2.0-alpha.752
  - @brains/utils@0.2.0-alpha.752
  - @brains/job-queue@0.2.0-alpha.752
  - @brains/messaging-service@0.2.0-alpha.752

## 0.2.0-alpha.751

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.751
  - @brains/content-formatters@0.2.0-alpha.751
  - @brains/contracts@0.2.0-alpha.751
  - @brains/db@0.2.0-alpha.751
  - @brains/utils@0.2.0-alpha.751
  - @brains/job-queue@0.2.0-alpha.751
  - @brains/messaging-service@0.2.0-alpha.751

## 0.2.0-alpha.750

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.750
  - @brains/content-formatters@0.2.0-alpha.750
  - @brains/contracts@0.2.0-alpha.750
  - @brains/db@0.2.0-alpha.750
  - @brains/utils@0.2.0-alpha.750
  - @brains/job-queue@0.2.0-alpha.750
  - @brains/messaging-service@0.2.0-alpha.750

## 0.2.0-alpha.749

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.749
  - @brains/content-formatters@0.2.0-alpha.749
  - @brains/contracts@0.2.0-alpha.749
  - @brains/db@0.2.0-alpha.749
  - @brains/utils@0.2.0-alpha.749
  - @brains/job-queue@0.2.0-alpha.749
  - @brains/messaging-service@0.2.0-alpha.749

## 0.2.0-alpha.748

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.748
  - @brains/content-formatters@0.2.0-alpha.748
  - @brains/contracts@0.2.0-alpha.748
  - @brains/db@0.2.0-alpha.748
  - @brains/utils@0.2.0-alpha.748
  - @brains/job-queue@0.2.0-alpha.748
  - @brains/messaging-service@0.2.0-alpha.748

## 0.2.0-alpha.747

### Patch Changes

- Updated dependencies [[`2aaa9d1`](https://github.com/rizom-ai/brains/commit/2aaa9d14fb6facf57d4767663729d8e983428f9a)]:
  - @brains/contracts@0.2.0-alpha.747
  - @brains/utils@0.2.0-alpha.747
  - @brains/content-formatters@0.2.0-alpha.747
  - @brains/job-queue@0.2.0-alpha.747
  - @brains/messaging-service@0.2.0-alpha.747
  - @brains/assets@0.2.0-alpha.747
  - @brains/db@0.2.0-alpha.747

## 0.2.0-alpha.746

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.746
  - @brains/content-formatters@0.2.0-alpha.746
  - @brains/contracts@0.2.0-alpha.746
  - @brains/db@0.2.0-alpha.746
  - @brains/utils@0.2.0-alpha.746
  - @brains/job-queue@0.2.0-alpha.746
  - @brains/messaging-service@0.2.0-alpha.746

## 0.2.0-alpha.745

### Patch Changes

- Updated dependencies [[`0875c14`](https://github.com/rizom-ai/brains/commit/0875c14c126c95e76cc5c9df7401a44412a4ef9b)]:
  - @brains/contracts@0.2.0-alpha.745
  - @brains/content-formatters@0.2.0-alpha.745
  - @brains/job-queue@0.2.0-alpha.745
  - @brains/messaging-service@0.2.0-alpha.745
  - @brains/assets@0.2.0-alpha.745
  - @brains/db@0.2.0-alpha.745
  - @brains/utils@0.2.0-alpha.745

## 0.2.0-alpha.744

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.744
  - @brains/content-formatters@0.2.0-alpha.744
  - @brains/contracts@0.2.0-alpha.744
  - @brains/db@0.2.0-alpha.744
  - @brains/utils@0.2.0-alpha.744
  - @brains/job-queue@0.2.0-alpha.744
  - @brains/messaging-service@0.2.0-alpha.744

## 0.2.0-alpha.743

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.743
  - @brains/content-formatters@0.2.0-alpha.743
  - @brains/contracts@0.2.0-alpha.743
  - @brains/db@0.2.0-alpha.743
  - @brains/utils@0.2.0-alpha.743
  - @brains/job-queue@0.2.0-alpha.743
  - @brains/messaging-service@0.2.0-alpha.743

## 0.2.0-alpha.742

### Patch Changes

- [#1000](https://github.com/rizom-ai/brains/pull/1000) [`5e26114`](https://github.com/rizom-ai/brains/commit/5e2611450d45c0aeb09865ec7757362b6b761f40) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A field update to a type read as written now persists. Approving or archiving a saved agent with system_update reported "Updated agent." but stored nothing: the agent's read hands back its header as stored, and the update laid that unchanged header back over the new status. Only the header fields an update changes against the stored document now count as written, so a field change reaches storage and a header an editor rewrites still wins. Forms, topics, SWOT assessments and conversation summaries, also read as written, were affected the same way.
- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.742
  - @brains/content-formatters@0.2.0-alpha.742
  - @brains/contracts@0.2.0-alpha.742
  - @brains/db@0.2.0-alpha.742
  - @brains/utils@0.2.0-alpha.742
  - @brains/job-queue@0.2.0-alpha.742
  - @brains/messaging-service@0.2.0-alpha.742

## 0.2.0-alpha.741

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.741
  - @brains/content-formatters@0.2.0-alpha.741
  - @brains/contracts@0.2.0-alpha.741
  - @brains/db@0.2.0-alpha.741
  - @brains/utils@0.2.0-alpha.741
  - @brains/job-queue@0.2.0-alpha.741
  - @brains/messaging-service@0.2.0-alpha.741

## 0.2.0-alpha.740

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.740
  - @brains/content-formatters@0.2.0-alpha.740
  - @brains/contracts@0.2.0-alpha.740
  - @brains/db@0.2.0-alpha.740
  - @brains/utils@0.2.0-alpha.740
  - @brains/job-queue@0.2.0-alpha.740
  - @brains/messaging-service@0.2.0-alpha.740

## 0.2.0-alpha.739

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.739
  - @brains/content-formatters@0.2.0-alpha.739
  - @brains/contracts@0.2.0-alpha.739
  - @brains/db@0.2.0-alpha.739
  - @brains/utils@0.2.0-alpha.739
  - @brains/job-queue@0.2.0-alpha.739
  - @brains/messaging-service@0.2.0-alpha.739

## 0.2.0-alpha.738

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.738
  - @brains/content-formatters@0.2.0-alpha.738
  - @brains/contracts@0.2.0-alpha.738
  - @brains/db@0.2.0-alpha.738
  - @brains/utils@0.2.0-alpha.738
  - @brains/job-queue@0.2.0-alpha.738
  - @brains/messaging-service@0.2.0-alpha.738

## 0.2.0-alpha.737

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.737
  - @brains/content-formatters@0.2.0-alpha.737
  - @brains/contracts@0.2.0-alpha.737
  - @brains/db@0.2.0-alpha.737
  - @brains/utils@0.2.0-alpha.737
  - @brains/job-queue@0.2.0-alpha.737
  - @brains/messaging-service@0.2.0-alpha.737

## 0.2.0-alpha.736

### Patch Changes

- Updated dependencies [[`1692317`](https://github.com/rizom-ai/brains/commit/16923178f2424787d96961720f56f0a0ebaa1ab2)]:
  - @brains/contracts@0.2.0-alpha.736
  - @brains/content-formatters@0.2.0-alpha.736
  - @brains/job-queue@0.2.0-alpha.736
  - @brains/messaging-service@0.2.0-alpha.736
  - @brains/assets@0.2.0-alpha.736
  - @brains/db@0.2.0-alpha.736
  - @brains/utils@0.2.0-alpha.736

## 0.2.0-alpha.735

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.735
  - @brains/content-formatters@0.2.0-alpha.735
  - @brains/contracts@0.2.0-alpha.735
  - @brains/db@0.2.0-alpha.735
  - @brains/utils@0.2.0-alpha.735
  - @brains/job-queue@0.2.0-alpha.735
  - @brains/messaging-service@0.2.0-alpha.735

## 0.2.0-alpha.734

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.734
  - @brains/content-formatters@0.2.0-alpha.734
  - @brains/contracts@0.2.0-alpha.734
  - @brains/db@0.2.0-alpha.734
  - @brains/utils@0.2.0-alpha.734
  - @brains/job-queue@0.2.0-alpha.734
  - @brains/messaging-service@0.2.0-alpha.734

## 0.2.0-alpha.733

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.733
  - @brains/content-formatters@0.2.0-alpha.733
  - @brains/contracts@0.2.0-alpha.733
  - @brains/db@0.2.0-alpha.733
  - @brains/utils@0.2.0-alpha.733
  - @brains/job-queue@0.2.0-alpha.733
  - @brains/messaging-service@0.2.0-alpha.733

## 0.2.0-alpha.732

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.732
  - @brains/content-formatters@0.2.0-alpha.732
  - @brains/contracts@0.2.0-alpha.732
  - @brains/db@0.2.0-alpha.732
  - @brains/utils@0.2.0-alpha.732
  - @brains/job-queue@0.2.0-alpha.732
  - @brains/messaging-service@0.2.0-alpha.732

## 0.2.0-alpha.731

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.731
  - @brains/content-formatters@0.2.0-alpha.731
  - @brains/contracts@0.2.0-alpha.731
  - @brains/db@0.2.0-alpha.731
  - @brains/utils@0.2.0-alpha.731
  - @brains/job-queue@0.2.0-alpha.731
  - @brains/messaging-service@0.2.0-alpha.731

## 0.2.0-alpha.730

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.730
  - @brains/content-formatters@0.2.0-alpha.730
  - @brains/contracts@0.2.0-alpha.730
  - @brains/db@0.2.0-alpha.730
  - @brains/utils@0.2.0-alpha.730
  - @brains/job-queue@0.2.0-alpha.730
  - @brains/messaging-service@0.2.0-alpha.730

## 0.2.0-alpha.729

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.729
  - @brains/content-formatters@0.2.0-alpha.729
  - @brains/contracts@0.2.0-alpha.729
  - @brains/db@0.2.0-alpha.729
  - @brains/utils@0.2.0-alpha.729
  - @brains/job-queue@0.2.0-alpha.729
  - @brains/messaging-service@0.2.0-alpha.729

## 0.2.0-alpha.728

### Patch Changes

- [#984](https://github.com/rizom-ai/brains/pull/984) [`4d0991c`](https://github.com/rizom-ai/brains/commit/4d0991c3a4f921fe4fadc942d9532c10740710a8) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A running brain removes leftover database leases. A brain removed expired lease rows only when it started, so a row left by a container killed while its lease was fresh outlived the next start and stayed until another one, and the offline asset commands kept finding a stale lease to refuse or skip. Each renewal of a brain's lease, every 10 seconds, now also deletes rows that have expired, other than its own, so such a row is gone within about one renewal of expiring. Fresh rows, including a maintenance command's, are left alone.
- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.728
  - @brains/content-formatters@0.2.0-alpha.728
  - @brains/contracts@0.2.0-alpha.728
  - @brains/db@0.2.0-alpha.728
  - @brains/utils@0.2.0-alpha.728
  - @brains/job-queue@0.2.0-alpha.728
  - @brains/messaging-service@0.2.0-alpha.728

## 0.2.0-alpha.727

### Patch Changes

- [#966](https://github.com/rizom-ai/brains/pull/966) [`a57b365`](https://github.com/rizom-ai/brains/commit/a57b365b06adc462b6c4323d17e7046119f0a90b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Notes come in two levels. A `refined-note` is one worked-out note written from one or more plain notes, which it replaces: `system_generate` with `prompt-from-source`, `entityType: "refined-note"` and the note as source writes a title, a one-sentence summary and a body from the note's text, saves it under `refined-note/`, no more visibly than the note, and then deletes the note. The confirmation names the note and says it will be removed; a caller who may not delete notes gets the delete permission error, and a failed generation keeps the note. A refined note must state its `title` and `summary`. It is in the `core` bundle; on a team brain creating and updating one needs Trusted, deleting one Admin, as for a note.

  `prompt` is optional on `prompt-from-source` for every type: without it the entity is written from the source alone, and its id is taken from the source's id. A type that uses its sources up is named after its first source with a prompt too, since there the prompt directs the writing and names nothing. The operation also takes `additionalSourceIds`, further sources of the same type, so one entity can be written from several: one refined note from three notes, with one confirmation that names all three.

  A type declares the source types its generation uses up with `config.consumesSources`. The runtime deletes those sources after the generated entity is saved, as the requester and under their delete policy, and `system_generate` refuses a source of any other type for it. A source that could not be deleted fails the job, which keeps what it wrote and names the source.

  A type declares that its records must belong somewhere with `config.requiresGroupingMembership`. Where at least one grouping applies to the type, every create and update is refused unless the file states a value in one of them; a brain with no grouping for the type asks nothing more, and a generation's placeholder is exempt. A generation of such a type that states no membership is placed by the runtime: the brain chooses one grouping and one value, from the values a closed grouping allows or the values an open one holds. A refined note declares it. A grouping in the registry now carries `multiple` and `values`, which Studio publishes from its definitions.

  Studio's library refines by hand. In a collection whose entries can be refined, each row's number is the mark it is picked with; while entries are picked the page's action is Refine instead of New, and one confirmation lists the picked entries, takes an optional direction and says they will be removed. Studio then moves to where the refined entry is written and says so until it is, and a refusal is shown in the brain's words with nothing changed. `POST /studio/api/refine` carries it, and the type list states `refinesInto` for a collection the signed-in person may refine. The system answers `generate:from-sources` on the bus with the same confirmation and refusals as `system_generate`; an approval runs only the request it was given for, so a direction stated after the confirmation opened is asked for again before it runs.

  An entity named by the name it was saved under is found when that name survives only as its id: `system_get`, `system_update`, `system_delete` and a generation's source resolve "Dashboard drop-off" to the plain note `dashboard-drop-off`, whose file states no title. An entry titled exactly so still wins.

- Updated dependencies [[`a57b365`](https://github.com/rizom-ai/brains/commit/a57b365b06adc462b6c4323d17e7046119f0a90b)]:
  - @brains/contracts@0.2.0-alpha.727
  - @brains/content-formatters@0.2.0-alpha.727
  - @brains/job-queue@0.2.0-alpha.727
  - @brains/messaging-service@0.2.0-alpha.727
  - @brains/assets@0.2.0-alpha.727
  - @brains/db@0.2.0-alpha.727
  - @brains/utils@0.2.0-alpha.727

## 0.2.0-alpha.726

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.726
  - @brains/content-formatters@0.2.0-alpha.726
  - @brains/contracts@0.2.0-alpha.726
  - @brains/db@0.2.0-alpha.726
  - @brains/utils@0.2.0-alpha.726
  - @brains/job-queue@0.2.0-alpha.726
  - @brains/messaging-service@0.2.0-alpha.726

## 0.2.0-alpha.725

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.725
  - @brains/content-formatters@0.2.0-alpha.725
  - @brains/contracts@0.2.0-alpha.725
  - @brains/db@0.2.0-alpha.725
  - @brains/utils@0.2.0-alpha.725
  - @brains/job-queue@0.2.0-alpha.725
  - @brains/messaging-service@0.2.0-alpha.725

## 0.2.0-alpha.724

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.724
  - @brains/content-formatters@0.2.0-alpha.724
  - @brains/contracts@0.2.0-alpha.724
  - @brains/db@0.2.0-alpha.724
  - @brains/utils@0.2.0-alpha.724
  - @brains/job-queue@0.2.0-alpha.724
  - @brains/messaging-service@0.2.0-alpha.724

## 0.2.0-alpha.723

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.723
  - @brains/content-formatters@0.2.0-alpha.723
  - @brains/contracts@0.2.0-alpha.723
  - @brains/db@0.2.0-alpha.723
  - @brains/utils@0.2.0-alpha.723
  - @brains/job-queue@0.2.0-alpha.723
  - @brains/messaging-service@0.2.0-alpha.723

## 0.2.0-alpha.722

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.722
  - @brains/content-formatters@0.2.0-alpha.722
  - @brains/contracts@0.2.0-alpha.722
  - @brains/db@0.2.0-alpha.722
  - @brains/utils@0.2.0-alpha.722
  - @brains/job-queue@0.2.0-alpha.722
  - @brains/messaging-service@0.2.0-alpha.722

## 0.2.0-alpha.721

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.721
  - @brains/content-formatters@0.2.0-alpha.721
  - @brains/contracts@0.2.0-alpha.721
  - @brains/db@0.2.0-alpha.721
  - @brains/utils@0.2.0-alpha.721
  - @brains/job-queue@0.2.0-alpha.721
  - @brains/messaging-service@0.2.0-alpha.721

## 0.2.0-alpha.720

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.720
  - @brains/content-formatters@0.2.0-alpha.720
  - @brains/contracts@0.2.0-alpha.720
  - @brains/db@0.2.0-alpha.720
  - @brains/utils@0.2.0-alpha.720
  - @brains/job-queue@0.2.0-alpha.720
  - @brains/messaging-service@0.2.0-alpha.720

## 0.2.0-alpha.719

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.719
  - @brains/content-formatters@0.2.0-alpha.719
  - @brains/contracts@0.2.0-alpha.719
  - @brains/db@0.2.0-alpha.719
  - @brains/utils@0.2.0-alpha.719
  - @brains/job-queue@0.2.0-alpha.719
  - @brains/messaging-service@0.2.0-alpha.719

## 0.2.0-alpha.718

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.718
  - @brains/content-formatters@0.2.0-alpha.718
  - @brains/contracts@0.2.0-alpha.718
  - @brains/db@0.2.0-alpha.718
  - @brains/utils@0.2.0-alpha.718
  - @brains/job-queue@0.2.0-alpha.718
  - @brains/messaging-service@0.2.0-alpha.718

## 0.2.0-alpha.717

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.717
  - @brains/content-formatters@0.2.0-alpha.717
  - @brains/contracts@0.2.0-alpha.717
  - @brains/db@0.2.0-alpha.717
  - @brains/utils@0.2.0-alpha.717
  - @brains/job-queue@0.2.0-alpha.717
  - @brains/messaging-service@0.2.0-alpha.717

## 0.2.0-alpha.716

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.716
  - @brains/content-formatters@0.2.0-alpha.716
  - @brains/contracts@0.2.0-alpha.716
  - @brains/db@0.2.0-alpha.716
  - @brains/utils@0.2.0-alpha.716
  - @brains/job-queue@0.2.0-alpha.716
  - @brains/messaging-service@0.2.0-alpha.716

## 0.2.0-alpha.715

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.715
  - @brains/content-formatters@0.2.0-alpha.715
  - @brains/contracts@0.2.0-alpha.715
  - @brains/db@0.2.0-alpha.715
  - @brains/utils@0.2.0-alpha.715
  - @brains/job-queue@0.2.0-alpha.715
  - @brains/messaging-service@0.2.0-alpha.715

## 0.2.0-alpha.714

### Patch Changes

- [#954](https://github.com/rizom-ai/brains/pull/954) [`5b12579`](https://github.com/rizom-ai/brains/commit/5b12579dd395a093fc5b4d140a054eaa0321730b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Offline tools move images stored as inline data URLs into durable assets. Each runs only against a local entity database no other process holds open, detected from open file handles, and never takes a lock.

  - `brain assets:migrate --dry-run` decodes every inline image one row at a time and classifies it as ready, or blocked as SVG, malformed, double-encoded, unsupported or oversized, reporting distinct and duplicate bytes, the full-text rows and content hashes that change, and the peak disk the migration needs. It fails while anything is blocked.
  - `brain assets:migrate` brings the entity schema forward, refuses while anything is blocked, then migrates one row at a time: the bytes are staged in committed chunks and published with the row's new reference, binary metadata and content hash, and its full-text row is removed. Identity, visibility and timestamps are kept; a markdown seed's stored newline is tolerated; a rerun skips migrated rows; the placeholder a pending or failed image held is cleared, while a completed image with the same bytes migrates as any other. Each run is appended to a manifest that never holds bytes.
  - `brain assets:verify` checks that every reference resolves to an intact asset, that no inline image or image full-text row remains and, with `--brain-data`, that each mirrored file holds the stored bytes, a markdown image file compared by the bytes it decodes to.
  - `brain assets:reconcile` restores absent rows and lost assets from `brain-data`, repairs inline rows whose bytes were lost from their file, and reports references that disagree with their file without changing them.

  The pre-deploy backup verifies the image assets in its `brain.db` snapshot, every referenced asset intact and hashing to its digest, or the backup fails and blocks the deploy; it records the asset inventory and orphan uploads beside the snapshot. Regenerate `deploy/scripts/create-predeploy-backup.ts` in existing deployments to adopt it.

- [#954](https://github.com/rizom-ai/brains/pull/954) [`0741d0b`](https://github.com/rizom-ai/brains/commit/0741d0bf34ec3f086221ced6f212b57256fc4ca8) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `EntityReader.readBytes(definition, id)` reads the bytes of a record of a type that declares `binaryStorage`, through the record the reader can see: an `EntityBytes` of `bytes`, `mediaType` and `sizeBytes`, or `null` when the record is not visible to the reader or holds no bytes yet. A type without `binaryStorage` is refused with `invalid_input`. `EntityBytes` is stable in `@rizom/brain/entities`. An asset-backed record's `content` is the opaque `asset://sha256/<hex>` reference to its bytes; until the data-URL compatibility is removed, reads still return a data URL in its place.

- [#954](https://github.com/rizom-ai/brains/pull/954) [`9bd95ad`](https://github.com/rizom-ai/brains/commit/9bd95ade782101ba4ead0e9686ba866c80c91bd9) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Image readers read stored references and load bytes explicitly, only for a record read at the caller's scope. Chat delivery, the Studio preview, the ATProto and social cover, site image preparation, OG composition and entity-reference expansion read the image's reference and then its bytes; a restricted image is never served through another image that shares its bytes. Studio previews stream from storage into object URLs, and its image field offers only PNG, JPEG, GIF and WebP. System reads, listings and insights that mask or ignore content no longer load image bytes.

  Directory sync exports an asset-backed image by streaming its chunks to a temporary file renamed into place, and leaves a file that already holds those bytes untouched. A markdown image file stays the image's only file: left byte for byte when it decodes to the stored bytes, rewritten as a data URL only when they change. An image awaiting its bytes writes no file, and content that is not a base64 data URL is refused instead of being decoded into a corrupt file.

- [#954](https://github.com/rizom-ai/brains/pull/954) [`59f52a5`](https://github.com/rizom-ai/brains/commit/59f52a55f6c8940265a4b66e25525be22bf62e23) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Store asset bytes as staged 1 MiB chunks: each chunk commits on its own and yields to the event loop, and the entity mutation publishes the asset header with its reference in one small transaction. Reads stream chunk by chunk and check the digest, withholding the final chunk of bytes that no longer match their reference. Unpublished uploads are discarded after their mutation and swept at startup, and the empty single-BLOB `assets` table is replaced.

- [#954](https://github.com/rizom-ai/brains/pull/954) [`3e82a18`](https://github.com/rizom-ai/brains/commit/3e82a18e9850f3257ba1683919e877110d75bdcc) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Store uploaded images as staged assets instead of data URLs. Image entities switch to asset-backed storage and leave full-text search; an upload is staged, then published with its image, and its format, media type, size and dimensions come from the bytes (25 MiB limit). A pending or failed image holds no payload. Only PNG, JPEG, GIF and WebP uploads become images.

  Entity reads take a `binaryContent` mode: the default materializes an asset reference back into the data URL inline storage returned, counted by read surface and entity type, while `"reference"` returns the stored reference. Updates and deletes through the system tools, and owned writes, read the stored reference, so they never write bytes back inline. The web chat image route reads the image at the caller's scope and streams only that image's stored chunks, and directory sync no longer re-imports an image whose file matches its stored asset.

- Updated dependencies [[`59f52a5`](https://github.com/rizom-ai/brains/commit/59f52a55f6c8940265a4b66e25525be22bf62e23)]:
  - @brains/assets@0.2.0-alpha.714
  - @brains/content-formatters@0.2.0-alpha.714
  - @brains/contracts@0.2.0-alpha.714
  - @brains/db@0.2.0-alpha.714
  - @brains/utils@0.2.0-alpha.714
  - @brains/job-queue@0.2.0-alpha.714
  - @brains/messaging-service@0.2.0-alpha.714

## 0.2.0-alpha.713

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.713
  - @brains/content-formatters@0.2.0-alpha.713
  - @brains/contracts@0.2.0-alpha.713
  - @brains/db@0.2.0-alpha.713
  - @brains/utils@0.2.0-alpha.713
  - @brains/job-queue@0.2.0-alpha.713
  - @brains/messaging-service@0.2.0-alpha.713

## 0.2.0-alpha.712

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.712
  - @brains/content-formatters@0.2.0-alpha.712
  - @brains/contracts@0.2.0-alpha.712
  - @brains/db@0.2.0-alpha.712
  - @brains/utils@0.2.0-alpha.712
  - @brains/job-queue@0.2.0-alpha.712
  - @brains/messaging-service@0.2.0-alpha.712

## 0.2.0-alpha.711

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.711
  - @brains/content-formatters@0.2.0-alpha.711
  - @brains/contracts@0.2.0-alpha.711
  - @brains/db@0.2.0-alpha.711
  - @brains/utils@0.2.0-alpha.711
  - @brains/job-queue@0.2.0-alpha.711
  - @brains/messaging-service@0.2.0-alpha.711

## 0.2.0-alpha.710

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.710
  - @brains/content-formatters@0.2.0-alpha.710
  - @brains/contracts@0.2.0-alpha.710
  - @brains/db@0.2.0-alpha.710
  - @brains/utils@0.2.0-alpha.710
  - @brains/job-queue@0.2.0-alpha.710
  - @brains/messaging-service@0.2.0-alpha.710

## 0.2.0-alpha.709

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.709
  - @brains/content-formatters@0.2.0-alpha.709
  - @brains/contracts@0.2.0-alpha.709
  - @brains/db@0.2.0-alpha.709
  - @brains/utils@0.2.0-alpha.709
  - @brains/job-queue@0.2.0-alpha.709
  - @brains/messaging-service@0.2.0-alpha.709

## 0.2.0-alpha.708

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.708
  - @brains/content-formatters@0.2.0-alpha.708
  - @brains/contracts@0.2.0-alpha.708
  - @brains/db@0.2.0-alpha.708
  - @brains/utils@0.2.0-alpha.708
  - @brains/job-queue@0.2.0-alpha.708
  - @brains/messaging-service@0.2.0-alpha.708

## 0.2.0-alpha.707

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.707
  - @brains/content-formatters@0.2.0-alpha.707
  - @brains/contracts@0.2.0-alpha.707
  - @brains/db@0.2.0-alpha.707
  - @brains/utils@0.2.0-alpha.707
  - @brains/job-queue@0.2.0-alpha.707
  - @brains/messaging-service@0.2.0-alpha.707

## 0.2.0-alpha.706

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.706
  - @brains/content-formatters@0.2.0-alpha.706
  - @brains/contracts@0.2.0-alpha.706
  - @brains/db@0.2.0-alpha.706
  - @brains/utils@0.2.0-alpha.706
  - @brains/job-queue@0.2.0-alpha.706
  - @brains/messaging-service@0.2.0-alpha.706

## 0.2.0-alpha.705

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.705
  - @brains/content-formatters@0.2.0-alpha.705
  - @brains/contracts@0.2.0-alpha.705
  - @brains/db@0.2.0-alpha.705
  - @brains/utils@0.2.0-alpha.705
  - @brains/job-queue@0.2.0-alpha.705
  - @brains/messaging-service@0.2.0-alpha.705

## 0.2.0-alpha.704

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.704
  - @brains/content-formatters@0.2.0-alpha.704
  - @brains/contracts@0.2.0-alpha.704
  - @brains/db@0.2.0-alpha.704
  - @brains/utils@0.2.0-alpha.704
  - @brains/job-queue@0.2.0-alpha.704
  - @brains/messaging-service@0.2.0-alpha.704

## 0.2.0-alpha.703

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.703
  - @brains/content-formatters@0.2.0-alpha.703
  - @brains/contracts@0.2.0-alpha.703
  - @brains/db@0.2.0-alpha.703
  - @brains/utils@0.2.0-alpha.703
  - @brains/job-queue@0.2.0-alpha.703
  - @brains/messaging-service@0.2.0-alpha.703

## 0.2.0-alpha.702

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.702
  - @brains/content-formatters@0.2.0-alpha.702
  - @brains/contracts@0.2.0-alpha.702
  - @brains/db@0.2.0-alpha.702
  - @brains/utils@0.2.0-alpha.702
  - @brains/job-queue@0.2.0-alpha.702
  - @brains/messaging-service@0.2.0-alpha.702

## 0.2.0-alpha.701

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.701
  - @brains/content-formatters@0.2.0-alpha.701
  - @brains/contracts@0.2.0-alpha.701
  - @brains/db@0.2.0-alpha.701
  - @brains/utils@0.2.0-alpha.701
  - @brains/job-queue@0.2.0-alpha.701
  - @brains/messaging-service@0.2.0-alpha.701

## 0.2.0-alpha.700

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.700
  - @brains/content-formatters@0.2.0-alpha.700
  - @brains/contracts@0.2.0-alpha.700
  - @brains/db@0.2.0-alpha.700
  - @brains/utils@0.2.0-alpha.700
  - @brains/job-queue@0.2.0-alpha.700
  - @brains/messaging-service@0.2.0-alpha.700

## 0.2.0-alpha.699

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.699
  - @brains/content-formatters@0.2.0-alpha.699
  - @brains/contracts@0.2.0-alpha.699
  - @brains/db@0.2.0-alpha.699
  - @brains/utils@0.2.0-alpha.699
  - @brains/job-queue@0.2.0-alpha.699
  - @brains/messaging-service@0.2.0-alpha.699

## 0.2.0-alpha.698

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.698
  - @brains/content-formatters@0.2.0-alpha.698
  - @brains/contracts@0.2.0-alpha.698
  - @brains/db@0.2.0-alpha.698
  - @brains/utils@0.2.0-alpha.698
  - @brains/job-queue@0.2.0-alpha.698
  - @brains/messaging-service@0.2.0-alpha.698

## 0.2.0-alpha.697

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.697
  - @brains/content-formatters@0.2.0-alpha.697
  - @brains/contracts@0.2.0-alpha.697
  - @brains/db@0.2.0-alpha.697
  - @brains/utils@0.2.0-alpha.697
  - @brains/job-queue@0.2.0-alpha.697
  - @brains/messaging-service@0.2.0-alpha.697

## 0.2.0-alpha.696

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.696
  - @brains/content-formatters@0.2.0-alpha.696
  - @brains/contracts@0.2.0-alpha.696
  - @brains/db@0.2.0-alpha.696
  - @brains/utils@0.2.0-alpha.696
  - @brains/job-queue@0.2.0-alpha.696
  - @brains/messaging-service@0.2.0-alpha.696

## 0.2.0-alpha.695

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.695
  - @brains/content-formatters@0.2.0-alpha.695
  - @brains/contracts@0.2.0-alpha.695
  - @brains/db@0.2.0-alpha.695
  - @brains/utils@0.2.0-alpha.695
  - @brains/job-queue@0.2.0-alpha.695
  - @brains/messaging-service@0.2.0-alpha.695

## 0.2.0-alpha.694

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.694
  - @brains/content-formatters@0.2.0-alpha.694
  - @brains/contracts@0.2.0-alpha.694
  - @brains/db@0.2.0-alpha.694
  - @brains/utils@0.2.0-alpha.694
  - @brains/job-queue@0.2.0-alpha.694
  - @brains/messaging-service@0.2.0-alpha.694

## 0.2.0-alpha.693

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.693
  - @brains/content-formatters@0.2.0-alpha.693
  - @brains/contracts@0.2.0-alpha.693
  - @brains/db@0.2.0-alpha.693
  - @brains/utils@0.2.0-alpha.693
  - @brains/job-queue@0.2.0-alpha.693
  - @brains/messaging-service@0.2.0-alpha.693

## 0.2.0-alpha.692

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.692
  - @brains/content-formatters@0.2.0-alpha.692
  - @brains/contracts@0.2.0-alpha.692
  - @brains/db@0.2.0-alpha.692
  - @brains/utils@0.2.0-alpha.692
  - @brains/job-queue@0.2.0-alpha.692
  - @brains/messaging-service@0.2.0-alpha.692

## 0.2.0-alpha.691

### Patch Changes

- Updated dependencies [[`dd6b1c7`](https://github.com/rizom-ai/brains/commit/dd6b1c722f7502a7fcfb2915a35dbf578a136298)]:
  - @brains/contracts@0.2.0-alpha.691
  - @brains/content-formatters@0.2.0-alpha.691
  - @brains/job-queue@0.2.0-alpha.691
  - @brains/messaging-service@0.2.0-alpha.691
  - @brains/assets@0.2.0-alpha.691
  - @brains/db@0.2.0-alpha.691
  - @brains/utils@0.2.0-alpha.691

## 0.2.0-alpha.690

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.690
  - @brains/content-formatters@0.2.0-alpha.690
  - @brains/contracts@0.2.0-alpha.690
  - @brains/db@0.2.0-alpha.690
  - @brains/utils@0.2.0-alpha.690
  - @brains/job-queue@0.2.0-alpha.690
  - @brains/messaging-service@0.2.0-alpha.690

## 0.2.0-alpha.689

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.689
  - @brains/content-formatters@0.2.0-alpha.689
  - @brains/contracts@0.2.0-alpha.689
  - @brains/db@0.2.0-alpha.689
  - @brains/utils@0.2.0-alpha.689
  - @brains/job-queue@0.2.0-alpha.689
  - @brains/messaging-service@0.2.0-alpha.689

## 0.2.0-alpha.688

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.688
  - @brains/content-formatters@0.2.0-alpha.688
  - @brains/contracts@0.2.0-alpha.688
  - @brains/db@0.2.0-alpha.688
  - @brains/utils@0.2.0-alpha.688
  - @brains/job-queue@0.2.0-alpha.688
  - @brains/messaging-service@0.2.0-alpha.688

## 0.2.0-alpha.687

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.687
  - @brains/content-formatters@0.2.0-alpha.687
  - @brains/contracts@0.2.0-alpha.687
  - @brains/db@0.2.0-alpha.687
  - @brains/utils@0.2.0-alpha.687
  - @brains/job-queue@0.2.0-alpha.687
  - @brains/messaging-service@0.2.0-alpha.687

## 0.2.0-alpha.686

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.686
  - @brains/content-formatters@0.2.0-alpha.686
  - @brains/contracts@0.2.0-alpha.686
  - @brains/db@0.2.0-alpha.686
  - @brains/utils@0.2.0-alpha.686
  - @brains/job-queue@0.2.0-alpha.686
  - @brains/messaging-service@0.2.0-alpha.686

## 0.2.0-alpha.685

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.685
  - @brains/content-formatters@0.2.0-alpha.685
  - @brains/contracts@0.2.0-alpha.685
  - @brains/db@0.2.0-alpha.685
  - @brains/utils@0.2.0-alpha.685
  - @brains/job-queue@0.2.0-alpha.685
  - @brains/messaging-service@0.2.0-alpha.685

## 0.2.0-alpha.684

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.684
  - @brains/content-formatters@0.2.0-alpha.684
  - @brains/contracts@0.2.0-alpha.684
  - @brains/db@0.2.0-alpha.684
  - @brains/utils@0.2.0-alpha.684
  - @brains/job-queue@0.2.0-alpha.684
  - @brains/messaging-service@0.2.0-alpha.684

## 0.2.0-alpha.683

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.683
  - @brains/content-formatters@0.2.0-alpha.683
  - @brains/contracts@0.2.0-alpha.683
  - @brains/db@0.2.0-alpha.683
  - @brains/utils@0.2.0-alpha.683
  - @brains/job-queue@0.2.0-alpha.683
  - @brains/messaging-service@0.2.0-alpha.683

## 0.2.0-alpha.682

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.682
  - @brains/content-formatters@0.2.0-alpha.682
  - @brains/contracts@0.2.0-alpha.682
  - @brains/db@0.2.0-alpha.682
  - @brains/utils@0.2.0-alpha.682
  - @brains/job-queue@0.2.0-alpha.682
  - @brains/messaging-service@0.2.0-alpha.682

## 0.2.0-alpha.681

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.681
  - @brains/content-formatters@0.2.0-alpha.681
  - @brains/contracts@0.2.0-alpha.681
  - @brains/db@0.2.0-alpha.681
  - @brains/utils@0.2.0-alpha.681
  - @brains/job-queue@0.2.0-alpha.681
  - @brains/messaging-service@0.2.0-alpha.681

## 0.2.0-alpha.680

### Patch Changes

- [#786](https://github.com/rizom-ai/brains/pull/786) [`212e346`](https://github.com/rizom-ai/brains/commit/212e34652bb525cab2a0f9eb0812f9caa288f413) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `brain.yaml` takes `embeddingModel` to choose the model that builds the semantic index: `openai:text-embedding-3-small` (the default) or `openai:text-embedding-3-large`. The index records the model, dimensions and prompt revision it was built with; at the next start after `embeddingModel` changes, the brain drops the index, re-embeds every entity with the new model, and holds chat until the rebuilt index is ready. Existing indexes are read as `text-embedding-3-small` and are kept. A `provider:` prefix on `model` is now kept, and a text or embedding model of an unknown provider, or an embedding model without a profile, fails config validation instead of falling back to Anthropic. Guest pricing covers `text-embedding-3-large`, and embedding usage is logged under the configured model.

  An embedding that failed for good, for example during a provider outage longer than the job retries, is retried at the next start instead of being skipped until its content changes; restarting the brain after an outage completes its index.

- [#786](https://github.com/rizom-ai/brains/pull/786) [`b499285`](https://github.com/rizom-ai/brains/commit/b499285fb57de69674e99ab49617297ea6a0b381) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Embedding jobs are claimed ahead of default-priority jobs, so slow derivations such as FAQ or topic passes no longer hold the search index, and with it chat, behind them.

- [#786](https://github.com/rizom-ai/brains/pull/786) [`b0cc6e4`](https://github.com/rizom-ai/brains/commit/b0cc6e41d1e84468bd3c8536796bc95a2fdea856) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `embeddingModel: local:embeddinggemma-2:270m` indexes with Google's EmbeddingGemma 2 from a model runtime next to the brain: any server with the OpenAI-compatible `/v1/embeddings` API at `modelRuntime.url` in `brain.yaml`, such as Ollama (`ollama pull embeddinggemma-2:270m`). Queries and documents are framed with the model's retrieval prompts, documents carry their title, and long documents are chunked within the runtime's default 2,048-token context. A `local:` model without `modelRuntime.url` fails config validation. Bare `llama`, `mistral`, `phi-` and `qwen` model names now resolve to the `local` provider.

  Guest turns price embeddings from the local model runtime at zero.

  `local:nomic-embed-text:v1.5` is also supported, with its `search_query:`/`search_document:` prefixes.

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.680
  - @brains/content-formatters@0.2.0-alpha.680
  - @brains/contracts@0.2.0-alpha.680
  - @brains/db@0.2.0-alpha.680
  - @brains/utils@0.2.0-alpha.680
  - @brains/job-queue@0.2.0-alpha.680
  - @brains/messaging-service@0.2.0-alpha.680

## 0.2.0-alpha.679

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.679
  - @brains/content-formatters@0.2.0-alpha.679
  - @brains/contracts@0.2.0-alpha.679
  - @brains/db@0.2.0-alpha.679
  - @brains/utils@0.2.0-alpha.679
  - @brains/job-queue@0.2.0-alpha.679
  - @brains/messaging-service@0.2.0-alpha.679

## 0.2.0-alpha.678

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.678
  - @brains/content-formatters@0.2.0-alpha.678
  - @brains/contracts@0.2.0-alpha.678
  - @brains/db@0.2.0-alpha.678
  - @brains/utils@0.2.0-alpha.678
  - @brains/job-queue@0.2.0-alpha.678
  - @brains/messaging-service@0.2.0-alpha.678

## 0.2.0-alpha.677

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.677
  - @brains/content-formatters@0.2.0-alpha.677
  - @brains/contracts@0.2.0-alpha.677
  - @brains/db@0.2.0-alpha.677
  - @brains/utils@0.2.0-alpha.677
  - @brains/job-queue@0.2.0-alpha.677
  - @brains/messaging-service@0.2.0-alpha.677

## 0.2.0-alpha.676

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.676
  - @brains/content-formatters@0.2.0-alpha.676
  - @brains/contracts@0.2.0-alpha.676
  - @brains/db@0.2.0-alpha.676
  - @brains/utils@0.2.0-alpha.676
  - @brains/job-queue@0.2.0-alpha.676
  - @brains/messaging-service@0.2.0-alpha.676

## 0.2.0-alpha.675

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.675
  - @brains/content-formatters@0.2.0-alpha.675
  - @brains/contracts@0.2.0-alpha.675
  - @brains/db@0.2.0-alpha.675
  - @brains/utils@0.2.0-alpha.675
  - @brains/job-queue@0.2.0-alpha.675

## 0.2.0-alpha.674

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.674
  - @brains/content-formatters@0.2.0-alpha.674
  - @brains/contracts@0.2.0-alpha.674
  - @brains/db@0.2.0-alpha.674
  - @brains/utils@0.2.0-alpha.674
  - @brains/job-queue@0.2.0-alpha.674

## 0.2.0-alpha.673

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.673
  - @brains/content-formatters@0.2.0-alpha.673
  - @brains/contracts@0.2.0-alpha.673
  - @brains/db@0.2.0-alpha.673
  - @brains/utils@0.2.0-alpha.673
  - @brains/job-queue@0.2.0-alpha.673

## 0.2.0-alpha.672

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.672
  - @brains/content-formatters@0.2.0-alpha.672
  - @brains/contracts@0.2.0-alpha.672
  - @brains/db@0.2.0-alpha.672
  - @brains/utils@0.2.0-alpha.672
  - @brains/job-queue@0.2.0-alpha.672

## 0.2.0-alpha.671

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.671
  - @brains/content-formatters@0.2.0-alpha.671
  - @brains/contracts@0.2.0-alpha.671
  - @brains/db@0.2.0-alpha.671
  - @brains/utils@0.2.0-alpha.671
  - @brains/job-queue@0.2.0-alpha.671

## 0.2.0-alpha.670

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.670
  - @brains/content-formatters@0.2.0-alpha.670
  - @brains/contracts@0.2.0-alpha.670
  - @brains/db@0.2.0-alpha.670
  - @brains/utils@0.2.0-alpha.670
  - @brains/job-queue@0.2.0-alpha.670

## 0.2.0-alpha.669

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.669
  - @brains/content-formatters@0.2.0-alpha.669
  - @brains/contracts@0.2.0-alpha.669
  - @brains/db@0.2.0-alpha.669
  - @brains/utils@0.2.0-alpha.669
  - @brains/job-queue@0.2.0-alpha.669

## 0.2.0-alpha.668

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.668
  - @brains/content-formatters@0.2.0-alpha.668
  - @brains/contracts@0.2.0-alpha.668
  - @brains/db@0.2.0-alpha.668
  - @brains/utils@0.2.0-alpha.668
  - @brains/job-queue@0.2.0-alpha.668

## 0.2.0-alpha.667

### Patch Changes

- [#813](https://github.com/rizom-ai/brains/pull/813) [`d726625`](https://github.com/rizom-ai/brains/commit/d72662546b43ab95f286ca2a408bc85ab677e309) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A brain whose plugin set changed while a projection wave was still running now starts. Before, the next boot failed with `Projection wave "…" graph fingerprint does not match the finalized graph` and the web process exited before it was ready. The unfinished wave is now superseded: its inputs go back to the pending queue and a fresh wave plans them against the new plugin set. Jobs the old wave had queued for a removed plugin's rules finish as superseded instead of failing through their retries, including a job that a worker on the new plugin set picks up before any sweep has superseded the wave: that job supersedes the wave itself. In a brain with separate web and worker processes, the projection sweep no longer logs `Cannot claim projection wave while "…" is running` when the other process claimed the next wave first; it leaves that wave to the process that claimed it.
- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.667
  - @brains/content-formatters@0.2.0-alpha.667
  - @brains/contracts@0.2.0-alpha.667
  - @brains/db@0.2.0-alpha.667
  - @brains/utils@0.2.0-alpha.667
  - @brains/job-queue@0.2.0-alpha.667

## 0.2.0-alpha.666

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.666
  - @brains/content-formatters@0.2.0-alpha.666
  - @brains/contracts@0.2.0-alpha.666
  - @brains/db@0.2.0-alpha.666
  - @brains/utils@0.2.0-alpha.666
  - @brains/job-queue@0.2.0-alpha.666

## 0.2.0-alpha.665

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.665
  - @brains/content-formatters@0.2.0-alpha.665
  - @brains/contracts@0.2.0-alpha.665
  - @brains/db@0.2.0-alpha.665
  - @brains/utils@0.2.0-alpha.665
  - @brains/job-queue@0.2.0-alpha.665

## 0.2.0-alpha.664

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.664
  - @brains/content-formatters@0.2.0-alpha.664
  - @brains/contracts@0.2.0-alpha.664
  - @brains/db@0.2.0-alpha.664
  - @brains/utils@0.2.0-alpha.664
  - @brains/job-queue@0.2.0-alpha.664

## 0.2.0-alpha.663

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.663
  - @brains/content-formatters@0.2.0-alpha.663
  - @brains/contracts@0.2.0-alpha.663
  - @brains/db@0.2.0-alpha.663
  - @brains/utils@0.2.0-alpha.663
  - @brains/job-queue@0.2.0-alpha.663

## 0.2.0-alpha.662

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.662
  - @brains/content-formatters@0.2.0-alpha.662
  - @brains/contracts@0.2.0-alpha.662
  - @brains/db@0.2.0-alpha.662
  - @brains/utils@0.2.0-alpha.662
  - @brains/job-queue@0.2.0-alpha.662

## 0.2.0-alpha.661

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.661
  - @brains/content-formatters@0.2.0-alpha.661
  - @brains/contracts@0.2.0-alpha.661
  - @brains/db@0.2.0-alpha.661
  - @brains/utils@0.2.0-alpha.661
  - @brains/job-queue@0.2.0-alpha.661

## 0.2.0-alpha.660

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.660
  - @brains/content-formatters@0.2.0-alpha.660
  - @brains/contracts@0.2.0-alpha.660
  - @brains/db@0.2.0-alpha.660
  - @brains/utils@0.2.0-alpha.660
  - @brains/job-queue@0.2.0-alpha.660

## 0.2.0-alpha.659

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.659
  - @brains/content-formatters@0.2.0-alpha.659
  - @brains/contracts@0.2.0-alpha.659
  - @brains/db@0.2.0-alpha.659
  - @brains/utils@0.2.0-alpha.659
  - @brains/job-queue@0.2.0-alpha.659

## 0.2.0-alpha.658

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.658
  - @brains/content-formatters@0.2.0-alpha.658
  - @brains/contracts@0.2.0-alpha.658
  - @brains/db@0.2.0-alpha.658
  - @brains/utils@0.2.0-alpha.658
  - @brains/job-queue@0.2.0-alpha.658

## 0.2.0-alpha.657

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.657
  - @brains/content-formatters@0.2.0-alpha.657
  - @brains/contracts@0.2.0-alpha.657
  - @brains/db@0.2.0-alpha.657
  - @brains/utils@0.2.0-alpha.657
  - @brains/job-queue@0.2.0-alpha.657

## 0.2.0-alpha.656

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.656
  - @brains/content-formatters@0.2.0-alpha.656
  - @brains/contracts@0.2.0-alpha.656
  - @brains/db@0.2.0-alpha.656
  - @brains/utils@0.2.0-alpha.656
  - @brains/job-queue@0.2.0-alpha.656

## 0.2.0-alpha.655

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.655
  - @brains/content-formatters@0.2.0-alpha.655
  - @brains/contracts@0.2.0-alpha.655
  - @brains/db@0.2.0-alpha.655
  - @brains/utils@0.2.0-alpha.655
  - @brains/job-queue@0.2.0-alpha.655

## 0.2.0-alpha.654

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.654
  - @brains/content-formatters@0.2.0-alpha.654
  - @brains/contracts@0.2.0-alpha.654
  - @brains/db@0.2.0-alpha.654
  - @brains/utils@0.2.0-alpha.654
  - @brains/job-queue@0.2.0-alpha.654

## 0.2.0-alpha.653

### Patch Changes

- Updated dependencies [[`2260166`](https://github.com/rizom-ai/brains/commit/226016664a9c4d82759ce864b23a6371eb827856)]:
  - @brains/db@0.2.0-alpha.653
  - @brains/job-queue@0.2.0-alpha.653
  - @brains/assets@0.2.0-alpha.653
  - @brains/content-formatters@0.2.0-alpha.653
  - @brains/contracts@0.2.0-alpha.653
  - @brains/utils@0.2.0-alpha.653

## 0.2.0-alpha.652

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.652
  - @brains/content-formatters@0.2.0-alpha.652
  - @brains/contracts@0.2.0-alpha.652
  - @brains/db@0.2.0-alpha.652
  - @brains/utils@0.2.0-alpha.652
  - @brains/job-queue@0.2.0-alpha.652

## 0.2.0-alpha.651

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.651
  - @brains/content-formatters@0.2.0-alpha.651
  - @brains/contracts@0.2.0-alpha.651
  - @brains/db@0.2.0-alpha.651
  - @brains/utils@0.2.0-alpha.651
  - @brains/job-queue@0.2.0-alpha.651

## 0.2.0-alpha.650

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.650
  - @brains/content-formatters@0.2.0-alpha.650
  - @brains/contracts@0.2.0-alpha.650
  - @brains/db@0.2.0-alpha.650
  - @brains/utils@0.2.0-alpha.650
  - @brains/job-queue@0.2.0-alpha.650

## 0.2.0-alpha.649

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.649
  - @brains/content-formatters@0.2.0-alpha.649
  - @brains/contracts@0.2.0-alpha.649
  - @brains/db@0.2.0-alpha.649
  - @brains/utils@0.2.0-alpha.649
  - @brains/job-queue@0.2.0-alpha.649

## 0.2.0-alpha.648

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.648
  - @brains/content-formatters@0.2.0-alpha.648
  - @brains/contracts@0.2.0-alpha.648
  - @brains/db@0.2.0-alpha.648
  - @brains/utils@0.2.0-alpha.648
  - @brains/job-queue@0.2.0-alpha.648

## 0.2.0-alpha.647

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.647
  - @brains/content-formatters@0.2.0-alpha.647
  - @brains/contracts@0.2.0-alpha.647
  - @brains/db@0.2.0-alpha.647
  - @brains/utils@0.2.0-alpha.647
  - @brains/job-queue@0.2.0-alpha.647

## 0.2.0-alpha.646

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.646
  - @brains/content-formatters@0.2.0-alpha.646
  - @brains/contracts@0.2.0-alpha.646
  - @brains/db@0.2.0-alpha.646
  - @brains/utils@0.2.0-alpha.646
  - @brains/job-queue@0.2.0-alpha.646

## 0.2.0-alpha.645

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.645
  - @brains/content-formatters@0.2.0-alpha.645
  - @brains/contracts@0.2.0-alpha.645
  - @brains/db@0.2.0-alpha.645
  - @brains/utils@0.2.0-alpha.645
  - @brains/job-queue@0.2.0-alpha.645

## 0.2.0-alpha.644

### Patch Changes

- [#840](https://github.com/rizom-ai/brains/pull/840) [`309fed6`](https://github.com/rizom-ai/brains/commit/309fed693c3ae04ad23a279d06bca8058c1d480b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A definition-typed record is read as stored: its body decoded by the type's codec, with image references left as `entity://image/{id}` references instead of resolved to the image's data. `EntityReader.get` used to resolve them while `list` did not, so the two returned different content for one record, and a record read and written back, through an Inbox action, a create route's update or a service's owned writes, could store the image's data in place of its reference. A record written back unchanged is now stored byte for byte. A generation's `linkInto` on a declared target now reads and writes the target's metadata, which is its frontmatter, instead of the body, so extending a list keeps the entries already on it. The read-only entity service that analytics reports are given gains `getEntityRaw`.
- Updated dependencies [[`916c62b`](https://github.com/rizom-ai/brains/commit/916c62b52017fe7c34a1ee46bd7d07f3d3d28763), [`8d9a2e1`](https://github.com/rizom-ai/brains/commit/8d9a2e1dcd4135d25c71763af4d5587e9e825c98), [`d697803`](https://github.com/rizom-ai/brains/commit/d697803dd88bad270aeca682009b91e3ba678fcd), [`7963f25`](https://github.com/rizom-ai/brains/commit/7963f256c4c11009fd333643bffc805a0e9119d8), [`4a8d3c7`](https://github.com/rizom-ai/brains/commit/4a8d3c708b793f738f7fb95d29b7d9254ccacee6), [`4f8e07e`](https://github.com/rizom-ai/brains/commit/4f8e07ea9afdd7aea384403373287698ae4371e0)]:
  - @brains/contracts@0.2.0-alpha.644
  - @brains/job-queue@0.2.0-alpha.644
  - @brains/utils@0.2.0-alpha.644
  - @brains/content-formatters@0.2.0-alpha.644
  - @brains/assets@0.2.0-alpha.644
  - @brains/db@0.2.0-alpha.644

## 0.2.0-alpha.643

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.643
  - @brains/content-formatters@0.2.0-alpha.643
  - @brains/contracts@0.2.0-alpha.643
  - @brains/db@0.2.0-alpha.643
  - @brains/utils@0.2.0-alpha.643
  - @brains/job-queue@0.2.0-alpha.643

## 0.2.0-alpha.642

### Patch Changes

- [#833](https://github.com/rizom-ai/brains/pull/833) [`fa7dd0e`](https://github.com/rizom-ai/brains/commit/fa7dd0e07df1d9d4fd74c8e9d9255220a5cfb628) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `defineEntity` now accepts `create` routing and `attachments`, and `@rizom/brain/entities` exports `EntityCreateRouting`, `EntityCreateRoute`, `EntityCreateResolution`, `EntityCreateContext`, `EntityCreateUploadReader`, `EntityCreateAttachment`, `EntityCreateCheck`, `EntityAttachmentDeclaration`, `MediaAttachmentContext` and `AttachmentProvider`. A declared type decides how `system_create` treats uploads, attachments, content and prompts: it can check a request before the user confirms it, then create, reuse, update or refuse, and the runtime performs the write with the caller's visibility and attribution. A route can also claim upload media types from the upload endpoint. Declared attachment providers are built from a frozen, read-only media context that only reads public records, and `@brains/media-page-composer` providers accept that same context.

- [#833](https://github.com/rizom-ai/brains/pull/833) [`2e10c13`](https://github.com/rizom-ai/brains/commit/2e10c1388c32a44d301dbf115dd169a4328b5acf) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `defineEntity` now accepts the basic entity slots and seeds, and `@rizom/brain/entities` exports `EntityDefinitionConfig`, `EntitySeedDefinition` and `EntitySeedTrigger`. A declared entity can set its entity-type settings through `config` (search, projection sourcing, binary storage, default sort, Markdown import, retired and translated fields, containment, its minimum action policy and publish statuses), migrate stored metadata with `metadataFrom`, be a `singleton`, declare `hasBody`, `coverImage` and a `displayTitle`, enforce a persistence invariant with `validatePersist`, set its own action rule with `actions`, and plant a default record with `seed` once startup content settles, never overwriting an existing one. The retired-field registration check now also applies to a type whose metadata schema migrates stored values.
- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.642
  - @brains/content-formatters@0.2.0-alpha.642
  - @brains/contracts@0.2.0-alpha.642
  - @brains/db@0.2.0-alpha.642
  - @brains/utils@0.2.0-alpha.642
  - @brains/job-queue@0.2.0-alpha.642

## 0.2.0-alpha.641

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.641
  - @brains/content-formatters@0.2.0-alpha.641
  - @brains/contracts@0.2.0-alpha.641
  - @brains/db@0.2.0-alpha.641
  - @brains/utils@0.2.0-alpha.641
  - @brains/job-queue@0.2.0-alpha.641

## 0.2.0-alpha.640

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.640
  - @brains/content-formatters@0.2.0-alpha.640
  - @brains/contracts@0.2.0-alpha.640
  - @brains/db@0.2.0-alpha.640
  - @brains/utils@0.2.0-alpha.640
  - @brains/job-queue@0.2.0-alpha.640

## 0.2.0-alpha.639

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.639
  - @brains/content-formatters@0.2.0-alpha.639
  - @brains/contracts@0.2.0-alpha.639
  - @brains/db@0.2.0-alpha.639
  - @brains/utils@0.2.0-alpha.639
  - @brains/job-queue@0.2.0-alpha.639

## 0.2.0-alpha.638

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.638
  - @brains/content-formatters@0.2.0-alpha.638
  - @brains/contracts@0.2.0-alpha.638
  - @brains/db@0.2.0-alpha.638
  - @brains/utils@0.2.0-alpha.638
  - @brains/job-queue@0.2.0-alpha.638

## 0.2.0-alpha.637

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.637
  - @brains/content-formatters@0.2.0-alpha.637
  - @brains/contracts@0.2.0-alpha.637
  - @brains/db@0.2.0-alpha.637
  - @brains/utils@0.2.0-alpha.637
  - @brains/job-queue@0.2.0-alpha.637

## 0.2.0-alpha.636

### Patch Changes

- Updated dependencies [[`11b7280`](https://github.com/rizom-ai/brains/commit/11b72805aacd377e1ea1db3b36109c57c541eca5)]:
  - @brains/contracts@0.2.0-alpha.636
  - @brains/content-formatters@0.2.0-alpha.636
  - @brains/job-queue@0.2.0-alpha.636
  - @brains/assets@0.2.0-alpha.636
  - @brains/db@0.2.0-alpha.636
  - @brains/utils@0.2.0-alpha.636

## 0.2.0-alpha.635

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.635
  - @brains/content-formatters@0.2.0-alpha.635
  - @brains/contracts@0.2.0-alpha.635
  - @brains/db@0.2.0-alpha.635
  - @brains/utils@0.2.0-alpha.635
  - @brains/job-queue@0.2.0-alpha.635

## 0.2.0-alpha.634

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.634
  - @brains/content-formatters@0.2.0-alpha.634
  - @brains/contracts@0.2.0-alpha.634
  - @brains/db@0.2.0-alpha.634
  - @brains/utils@0.2.0-alpha.634
  - @brains/job-queue@0.2.0-alpha.634

## 0.2.0-alpha.633

### Patch Changes

- Updated dependencies [[`a449334`](https://github.com/rizom-ai/brains/commit/a449334d9d2fd31f95a161444008e3ab5b959891)]:
  - @brains/contracts@0.2.0-alpha.633
  - @brains/utils@0.2.0-alpha.633
  - @brains/content-formatters@0.2.0-alpha.633
  - @brains/job-queue@0.2.0-alpha.633
  - @brains/assets@0.2.0-alpha.633
  - @brains/db@0.2.0-alpha.633

## 0.2.0-alpha.632

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.632
  - @brains/content-formatters@0.2.0-alpha.632
  - @brains/contracts@0.2.0-alpha.632
  - @brains/db@0.2.0-alpha.632
  - @brains/utils@0.2.0-alpha.632
  - @brains/job-queue@0.2.0-alpha.632

## 0.2.0-alpha.631

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.631
  - @brains/content-formatters@0.2.0-alpha.631
  - @brains/contracts@0.2.0-alpha.631
  - @brains/db@0.2.0-alpha.631
  - @brains/utils@0.2.0-alpha.631
  - @brains/job-queue@0.2.0-alpha.631

## 0.2.0-alpha.630

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.630
  - @brains/content-formatters@0.2.0-alpha.630
  - @brains/contracts@0.2.0-alpha.630
  - @brains/db@0.2.0-alpha.630
  - @brains/utils@0.2.0-alpha.630
  - @brains/job-queue@0.2.0-alpha.630

## 0.2.0-alpha.629

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.629
  - @brains/content-formatters@0.2.0-alpha.629
  - @brains/contracts@0.2.0-alpha.629
  - @brains/db@0.2.0-alpha.629
  - @brains/utils@0.2.0-alpha.629
  - @brains/job-queue@0.2.0-alpha.629

## 0.2.0-alpha.628

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.628
  - @brains/content-formatters@0.2.0-alpha.628
  - @brains/contracts@0.2.0-alpha.628
  - @brains/db@0.2.0-alpha.628
  - @brains/utils@0.2.0-alpha.628
  - @brains/job-queue@0.2.0-alpha.628

## 0.2.0-alpha.627

### Patch Changes

- Updated dependencies [[`bfbef10`](https://github.com/rizom-ai/brains/commit/bfbef100edddb555772581f62f748cca16c309a2)]:
  - @brains/job-queue@0.2.0-alpha.627
  - @brains/assets@0.2.0-alpha.627
  - @brains/content-formatters@0.2.0-alpha.627
  - @brains/contracts@0.2.0-alpha.627
  - @brains/db@0.2.0-alpha.627
  - @brains/utils@0.2.0-alpha.627

## 0.2.0-alpha.626

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.626
  - @brains/content-formatters@0.2.0-alpha.626
  - @brains/contracts@0.2.0-alpha.626
  - @brains/db@0.2.0-alpha.626
  - @brains/utils@0.2.0-alpha.626
  - @brains/job-queue@0.2.0-alpha.626

## 0.2.0-alpha.625

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.625
  - @brains/content-formatters@0.2.0-alpha.625
  - @brains/contracts@0.2.0-alpha.625
  - @brains/db@0.2.0-alpha.625
  - @brains/utils@0.2.0-alpha.625
  - @brains/job-queue@0.2.0-alpha.625

## 0.2.0-alpha.624

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.624
  - @brains/content-formatters@0.2.0-alpha.624
  - @brains/contracts@0.2.0-alpha.624
  - @brains/db@0.2.0-alpha.624
  - @brains/utils@0.2.0-alpha.624
  - @brains/job-queue@0.2.0-alpha.624

## 0.2.0-alpha.623

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.623
  - @brains/content-formatters@0.2.0-alpha.623
  - @brains/contracts@0.2.0-alpha.623
  - @brains/db@0.2.0-alpha.623
  - @brains/utils@0.2.0-alpha.623
  - @brains/job-queue@0.2.0-alpha.623

## 0.2.0-alpha.622

### Patch Changes

- [#799](https://github.com/rizom-ai/brains/pull/799) [`adb2416`](https://github.com/rizom-ai/brains/commit/adb241616ff6bcc28b92a00d9538c6a2668fb8ad) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Saving pasted text as a portfolio project, a deck, a doc or a post now asks for a missing year, section, title or slide break before the brain asks you to approve the save, in plain words. You answer, then approve once, and the approval shows the complete save: the title and the description, year or section the brain filled in. Approving no longer ends in "Failed: Create" with instructions meant for the agent, and you no longer approve twice. Entity plugins check a create before it is confirmed by overriding `checkCreate`.
- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.622
  - @brains/content-formatters@0.2.0-alpha.622
  - @brains/contracts@0.2.0-alpha.622
  - @brains/db@0.2.0-alpha.622
  - @brains/utils@0.2.0-alpha.622
  - @brains/job-queue@0.2.0-alpha.622

## 0.2.0-alpha.621

### Patch Changes

- Updated dependencies [[`16a68c4`](https://github.com/rizom-ai/brains/commit/16a68c4dd12f75c316ebcc9d62d43d9df8bb3534)]:
  - @brains/job-queue@0.2.0-alpha.621
  - @brains/assets@0.2.0-alpha.621
  - @brains/content-formatters@0.2.0-alpha.621
  - @brains/contracts@0.2.0-alpha.621
  - @brains/db@0.2.0-alpha.621
  - @brains/utils@0.2.0-alpha.621

## 0.2.0-alpha.620

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.620
  - @brains/content-formatters@0.2.0-alpha.620
  - @brains/contracts@0.2.0-alpha.620
  - @brains/db@0.2.0-alpha.620
  - @brains/utils@0.2.0-alpha.620
  - @brains/job-queue@0.2.0-alpha.620

## 0.2.0-alpha.619

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.619
  - @brains/content-formatters@0.2.0-alpha.619
  - @brains/contracts@0.2.0-alpha.619
  - @brains/db@0.2.0-alpha.619
  - @brains/utils@0.2.0-alpha.619
  - @brains/job-queue@0.2.0-alpha.619

## 0.2.0-alpha.618

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.618
  - @brains/content-formatters@0.2.0-alpha.618
  - @brains/contracts@0.2.0-alpha.618
  - @brains/db@0.2.0-alpha.618
  - @brains/utils@0.2.0-alpha.618
  - @brains/job-queue@0.2.0-alpha.618

## 0.2.0-alpha.617

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.617
  - @brains/content-formatters@0.2.0-alpha.617
  - @brains/contracts@0.2.0-alpha.617
  - @brains/db@0.2.0-alpha.617
  - @brains/utils@0.2.0-alpha.617
  - @brains/job-queue@0.2.0-alpha.617

## 0.2.0-alpha.616

### Patch Changes

- Updated dependencies []:
  - @brains/job-queue@0.2.0-alpha.616
  - @brains/assets@0.2.0-alpha.616
  - @brains/content-formatters@0.2.0-alpha.616
  - @brains/contracts@0.2.0-alpha.616
  - @brains/db@0.2.0-alpha.616
  - @brains/utils@0.2.0-alpha.616

## 0.2.0-alpha.615

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.615
  - @brains/content-formatters@0.2.0-alpha.615
  - @brains/contracts@0.2.0-alpha.615
  - @brains/db@0.2.0-alpha.615
  - @brains/utils@0.2.0-alpha.615
  - @brains/job-queue@0.2.0-alpha.615

## 0.2.0-alpha.614

### Patch Changes

- [#788](https://github.com/rizom-ai/brains/pull/788) [`e32ef03`](https://github.com/rizom-ai/brains/commit/e32ef03b11da06ded05a1a039be2ad64dd715706) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Text pasted to be saved as a portfolio project, a deck or a doc is kept as written, the way posts are. A leading `# Title` heading becomes the title, and the brain fills in what the type needs: a project gets a card description and the year the text names, saved as a draft; a deck is split into slides on its headings when the text has no `---` separators, keeps its first heading as the title slide, and gets a description; a doc goes after the last page, in the docs' only section or the one the user names. When the year, the section, the title or the slide breaks cannot be derived, the brain asks once, and the save after the answer stores the originally pasted text unchanged, whatever the agent resends; a deck can take a slide per paragraph. A project page shows a body written outside the case-study sections, and listing projects shows each one's description. Generating a deck from a prompt works again: its placeholder kept no slide and failed every generation. A new deck without slide separators gets a validation message in Studio instead of a server error.
- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.614
  - @brains/content-formatters@0.2.0-alpha.614
  - @brains/contracts@0.2.0-alpha.614
  - @brains/db@0.2.0-alpha.614
  - @brains/utils@0.2.0-alpha.614
  - @brains/job-queue@0.2.0-alpha.614

## 0.2.0-alpha.613

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.613
  - @brains/content-formatters@0.2.0-alpha.613
  - @brains/contracts@0.2.0-alpha.613
  - @brains/db@0.2.0-alpha.613
  - @brains/utils@0.2.0-alpha.613
  - @brains/job-queue@0.2.0-alpha.613

## 0.2.0-alpha.612

### Patch Changes

- Updated dependencies []:
  - @brains/job-queue@0.2.0-alpha.612
  - @brains/assets@0.2.0-alpha.612
  - @brains/content-formatters@0.2.0-alpha.612
  - @brains/contracts@0.2.0-alpha.612
  - @brains/db@0.2.0-alpha.612
  - @brains/utils@0.2.0-alpha.612

## 0.2.0-alpha.611

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.611
  - @brains/content-formatters@0.2.0-alpha.611
  - @brains/contracts@0.2.0-alpha.611
  - @brains/db@0.2.0-alpha.611
  - @brains/utils@0.2.0-alpha.611
  - @brains/job-queue@0.2.0-alpha.611

## 0.2.0-alpha.610

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.610
  - @brains/content-formatters@0.2.0-alpha.610
  - @brains/contracts@0.2.0-alpha.610
  - @brains/db@0.2.0-alpha.610
  - @brains/utils@0.2.0-alpha.610
  - @brains/job-queue@0.2.0-alpha.610

## 0.2.0-alpha.609

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.609
  - @brains/content-formatters@0.2.0-alpha.609
  - @brains/contracts@0.2.0-alpha.609
  - @brains/db@0.2.0-alpha.609
  - @brains/utils@0.2.0-alpha.609
  - @brains/job-queue@0.2.0-alpha.609

## 0.2.0-alpha.608

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.608
  - @brains/content-formatters@0.2.0-alpha.608
  - @brains/contracts@0.2.0-alpha.608
  - @brains/db@0.2.0-alpha.608
  - @brains/utils@0.2.0-alpha.608
  - @brains/job-queue@0.2.0-alpha.608

## 0.2.0-alpha.607

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.607
  - @brains/content-formatters@0.2.0-alpha.607
  - @brains/contracts@0.2.0-alpha.607
  - @brains/db@0.2.0-alpha.607
  - @brains/utils@0.2.0-alpha.607
  - @brains/job-queue@0.2.0-alpha.607

## 0.2.0-alpha.606

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.606
  - @brains/content-formatters@0.2.0-alpha.606
  - @brains/contracts@0.2.0-alpha.606
  - @brains/db@0.2.0-alpha.606
  - @brains/utils@0.2.0-alpha.606
  - @brains/job-queue@0.2.0-alpha.606

## 0.2.0-alpha.605

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.605
  - @brains/content-formatters@0.2.0-alpha.605
  - @brains/contracts@0.2.0-alpha.605
  - @brains/db@0.2.0-alpha.605
  - @brains/utils@0.2.0-alpha.605
  - @brains/job-queue@0.2.0-alpha.605

## 0.2.0-alpha.604

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.604
  - @brains/content-formatters@0.2.0-alpha.604
  - @brains/contracts@0.2.0-alpha.604
  - @brains/db@0.2.0-alpha.604
  - @brains/utils@0.2.0-alpha.604
  - @brains/job-queue@0.2.0-alpha.604

## 0.2.0-alpha.603

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.603
  - @brains/content-formatters@0.2.0-alpha.603
  - @brains/contracts@0.2.0-alpha.603
  - @brains/db@0.2.0-alpha.603
  - @brains/utils@0.2.0-alpha.603
  - @brains/job-queue@0.2.0-alpha.603

## 0.2.0-alpha.602

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.602
  - @brains/content-formatters@0.2.0-alpha.602
  - @brains/contracts@0.2.0-alpha.602
  - @brains/db@0.2.0-alpha.602
  - @brains/utils@0.2.0-alpha.602
  - @brains/job-queue@0.2.0-alpha.602

## 0.2.0-alpha.601

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.601
  - @brains/content-formatters@0.2.0-alpha.601
  - @brains/contracts@0.2.0-alpha.601
  - @brains/db@0.2.0-alpha.601
  - @brains/utils@0.2.0-alpha.601
  - @brains/job-queue@0.2.0-alpha.601

## 0.2.0-alpha.600

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.600
  - @brains/content-formatters@0.2.0-alpha.600
  - @brains/contracts@0.2.0-alpha.600
  - @brains/db@0.2.0-alpha.600
  - @brains/utils@0.2.0-alpha.600
  - @brains/job-queue@0.2.0-alpha.600

## 0.2.0-alpha.599

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.599
  - @brains/content-formatters@0.2.0-alpha.599
  - @brains/contracts@0.2.0-alpha.599
  - @brains/db@0.2.0-alpha.599
  - @brains/utils@0.2.0-alpha.599
  - @brains/job-queue@0.2.0-alpha.599

## 0.2.0-alpha.598

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.598
  - @brains/content-formatters@0.2.0-alpha.598
  - @brains/contracts@0.2.0-alpha.598
  - @brains/db@0.2.0-alpha.598
  - @brains/utils@0.2.0-alpha.598
  - @brains/job-queue@0.2.0-alpha.598

## 0.2.0-alpha.597

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.597
  - @brains/content-formatters@0.2.0-alpha.597
  - @brains/contracts@0.2.0-alpha.597
  - @brains/db@0.2.0-alpha.597
  - @brains/utils@0.2.0-alpha.597
  - @brains/job-queue@0.2.0-alpha.597

## 0.2.0-alpha.596

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.596
  - @brains/content-formatters@0.2.0-alpha.596
  - @brains/contracts@0.2.0-alpha.596
  - @brains/db@0.2.0-alpha.596
  - @brains/utils@0.2.0-alpha.596
  - @brains/job-queue@0.2.0-alpha.596

## 0.2.0-alpha.595

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.595
  - @brains/content-formatters@0.2.0-alpha.595
  - @brains/contracts@0.2.0-alpha.595
  - @brains/db@0.2.0-alpha.595
  - @brains/utils@0.2.0-alpha.595
  - @brains/job-queue@0.2.0-alpha.595

## 0.2.0-alpha.594

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.594
  - @brains/content-formatters@0.2.0-alpha.594
  - @brains/contracts@0.2.0-alpha.594
  - @brains/db@0.2.0-alpha.594
  - @brains/utils@0.2.0-alpha.594
  - @brains/job-queue@0.2.0-alpha.594

## 0.2.0-alpha.593

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.593
  - @brains/content-formatters@0.2.0-alpha.593
  - @brains/contracts@0.2.0-alpha.593
  - @brains/db@0.2.0-alpha.593
  - @brains/utils@0.2.0-alpha.593
  - @brains/job-queue@0.2.0-alpha.593

## 0.2.0-alpha.592

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.592
  - @brains/content-formatters@0.2.0-alpha.592
  - @brains/contracts@0.2.0-alpha.592
  - @brains/db@0.2.0-alpha.592
  - @brains/utils@0.2.0-alpha.592
  - @brains/job-queue@0.2.0-alpha.592

## 0.2.0-alpha.591

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.591
  - @brains/content-formatters@0.2.0-alpha.591
  - @brains/contracts@0.2.0-alpha.591
  - @brains/db@0.2.0-alpha.591
  - @brains/utils@0.2.0-alpha.591
  - @brains/job-queue@0.2.0-alpha.591

## 0.2.0-alpha.590

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.590
  - @brains/content-formatters@0.2.0-alpha.590
  - @brains/contracts@0.2.0-alpha.590
  - @brains/db@0.2.0-alpha.590
  - @brains/utils@0.2.0-alpha.590
  - @brains/job-queue@0.2.0-alpha.590

## 0.2.0-alpha.589

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.589
  - @brains/content-formatters@0.2.0-alpha.589
  - @brains/contracts@0.2.0-alpha.589
  - @brains/db@0.2.0-alpha.589
  - @brains/utils@0.2.0-alpha.589
  - @brains/job-queue@0.2.0-alpha.589

## 0.2.0-alpha.588

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.588
  - @brains/content-formatters@0.2.0-alpha.588
  - @brains/contracts@0.2.0-alpha.588
  - @brains/db@0.2.0-alpha.588
  - @brains/utils@0.2.0-alpha.588
  - @brains/job-queue@0.2.0-alpha.588

## 0.2.0-alpha.587

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.587
  - @brains/content-formatters@0.2.0-alpha.587
  - @brains/contracts@0.2.0-alpha.587
  - @brains/db@0.2.0-alpha.587
  - @brains/utils@0.2.0-alpha.587
  - @brains/job-queue@0.2.0-alpha.587

## 0.2.0-alpha.586

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.586
  - @brains/content-formatters@0.2.0-alpha.586
  - @brains/contracts@0.2.0-alpha.586
  - @brains/db@0.2.0-alpha.586
  - @brains/utils@0.2.0-alpha.586
  - @brains/job-queue@0.2.0-alpha.586

## 0.2.0-alpha.585

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.585
  - @brains/content-formatters@0.2.0-alpha.585
  - @brains/contracts@0.2.0-alpha.585
  - @brains/db@0.2.0-alpha.585
  - @brains/utils@0.2.0-alpha.585
  - @brains/job-queue@0.2.0-alpha.585

## 0.2.0-alpha.584

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.584
  - @brains/content-formatters@0.2.0-alpha.584
  - @brains/contracts@0.2.0-alpha.584
  - @brains/db@0.2.0-alpha.584
  - @brains/utils@0.2.0-alpha.584
  - @brains/job-queue@0.2.0-alpha.584

## 0.2.0-alpha.583

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.583
  - @brains/content-formatters@0.2.0-alpha.583
  - @brains/contracts@0.2.0-alpha.583
  - @brains/db@0.2.0-alpha.583
  - @brains/utils@0.2.0-alpha.583
  - @brains/job-queue@0.2.0-alpha.583

## 0.2.0-alpha.582

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.582
  - @brains/content-formatters@0.2.0-alpha.582
  - @brains/contracts@0.2.0-alpha.582
  - @brains/db@0.2.0-alpha.582
  - @brains/utils@0.2.0-alpha.582
  - @brains/job-queue@0.2.0-alpha.582

## 0.2.0-alpha.581

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.581
  - @brains/content-formatters@0.2.0-alpha.581
  - @brains/contracts@0.2.0-alpha.581
  - @brains/db@0.2.0-alpha.581
  - @brains/utils@0.2.0-alpha.581
  - @brains/job-queue@0.2.0-alpha.581

## 0.2.0-alpha.580

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.580
  - @brains/content-formatters@0.2.0-alpha.580
  - @brains/contracts@0.2.0-alpha.580
  - @brains/db@0.2.0-alpha.580
  - @brains/utils@0.2.0-alpha.580
  - @brains/job-queue@0.2.0-alpha.580

## 0.2.0-alpha.579

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.579
  - @brains/content-formatters@0.2.0-alpha.579
  - @brains/contracts@0.2.0-alpha.579
  - @brains/db@0.2.0-alpha.579
  - @brains/utils@0.2.0-alpha.579
  - @brains/job-queue@0.2.0-alpha.579

## 0.2.0-alpha.578

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.578
  - @brains/content-formatters@0.2.0-alpha.578
  - @brains/contracts@0.2.0-alpha.578
  - @brains/db@0.2.0-alpha.578
  - @brains/utils@0.2.0-alpha.578
  - @brains/job-queue@0.2.0-alpha.578

## 0.2.0-alpha.577

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.577
  - @brains/content-formatters@0.2.0-alpha.577
  - @brains/contracts@0.2.0-alpha.577
  - @brains/db@0.2.0-alpha.577
  - @brains/utils@0.2.0-alpha.577
  - @brains/job-queue@0.2.0-alpha.577

## 0.2.0-alpha.576

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.576
  - @brains/content-formatters@0.2.0-alpha.576
  - @brains/contracts@0.2.0-alpha.576
  - @brains/db@0.2.0-alpha.576
  - @brains/utils@0.2.0-alpha.576
  - @brains/job-queue@0.2.0-alpha.576

## 0.2.0-alpha.575

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.575
  - @brains/content-formatters@0.2.0-alpha.575
  - @brains/contracts@0.2.0-alpha.575
  - @brains/db@0.2.0-alpha.575
  - @brains/utils@0.2.0-alpha.575
  - @brains/job-queue@0.2.0-alpha.575

## 0.2.0-alpha.574

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.574
  - @brains/content-formatters@0.2.0-alpha.574
  - @brains/contracts@0.2.0-alpha.574
  - @brains/db@0.2.0-alpha.574
  - @brains/utils@0.2.0-alpha.574
  - @brains/job-queue@0.2.0-alpha.574

## 0.2.0-alpha.573

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.573
  - @brains/content-formatters@0.2.0-alpha.573
  - @brains/contracts@0.2.0-alpha.573
  - @brains/db@0.2.0-alpha.573
  - @brains/utils@0.2.0-alpha.573
  - @brains/job-queue@0.2.0-alpha.573

## 0.2.0-alpha.572

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.572
  - @brains/content-formatters@0.2.0-alpha.572
  - @brains/contracts@0.2.0-alpha.572
  - @brains/db@0.2.0-alpha.572
  - @brains/utils@0.2.0-alpha.572
  - @brains/job-queue@0.2.0-alpha.572

## 0.2.0-alpha.571

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.571
  - @brains/content-formatters@0.2.0-alpha.571
  - @brains/contracts@0.2.0-alpha.571
  - @brains/db@0.2.0-alpha.571
  - @brains/utils@0.2.0-alpha.571
  - @brains/job-queue@0.2.0-alpha.571

## 0.2.0-alpha.570

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.570
  - @brains/content-formatters@0.2.0-alpha.570
  - @brains/contracts@0.2.0-alpha.570
  - @brains/db@0.2.0-alpha.570
  - @brains/utils@0.2.0-alpha.570
  - @brains/job-queue@0.2.0-alpha.570

## 0.2.0-alpha.569

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.569
  - @brains/content-formatters@0.2.0-alpha.569
  - @brains/contracts@0.2.0-alpha.569
  - @brains/db@0.2.0-alpha.569
  - @brains/utils@0.2.0-alpha.569
  - @brains/job-queue@0.2.0-alpha.569

## 0.2.0-alpha.568

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.568
  - @brains/content-formatters@0.2.0-alpha.568
  - @brains/contracts@0.2.0-alpha.568
  - @brains/db@0.2.0-alpha.568
  - @brains/utils@0.2.0-alpha.568
  - @brains/job-queue@0.2.0-alpha.568

## 0.2.0-alpha.567

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.567
  - @brains/content-formatters@0.2.0-alpha.567
  - @brains/contracts@0.2.0-alpha.567
  - @brains/db@0.2.0-alpha.567
  - @brains/utils@0.2.0-alpha.567
  - @brains/job-queue@0.2.0-alpha.567

## 0.2.0-alpha.566

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.566
  - @brains/content-formatters@0.2.0-alpha.566
  - @brains/contracts@0.2.0-alpha.566
  - @brains/db@0.2.0-alpha.566
  - @brains/utils@0.2.0-alpha.566
  - @brains/job-queue@0.2.0-alpha.566

## 0.2.0-alpha.565

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.565
  - @brains/content-formatters@0.2.0-alpha.565
  - @brains/contracts@0.2.0-alpha.565
  - @brains/db@0.2.0-alpha.565
  - @brains/utils@0.2.0-alpha.565
  - @brains/job-queue@0.2.0-alpha.565

## 0.2.0-alpha.564

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.564
  - @brains/content-formatters@0.2.0-alpha.564
  - @brains/contracts@0.2.0-alpha.564
  - @brains/db@0.2.0-alpha.564
  - @brains/utils@0.2.0-alpha.564
  - @brains/job-queue@0.2.0-alpha.564

## 0.2.0-alpha.563

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.563
  - @brains/content-formatters@0.2.0-alpha.563
  - @brains/contracts@0.2.0-alpha.563
  - @brains/db@0.2.0-alpha.563
  - @brains/utils@0.2.0-alpha.563
  - @brains/job-queue@0.2.0-alpha.563

## 0.2.0-alpha.562

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.562
  - @brains/content-formatters@0.2.0-alpha.562
  - @brains/contracts@0.2.0-alpha.562
  - @brains/db@0.2.0-alpha.562
  - @brains/utils@0.2.0-alpha.562
  - @brains/job-queue@0.2.0-alpha.562

## 0.2.0-alpha.561

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.561
  - @brains/content-formatters@0.2.0-alpha.561
  - @brains/contracts@0.2.0-alpha.561
  - @brains/db@0.2.0-alpha.561
  - @brains/utils@0.2.0-alpha.561
  - @brains/job-queue@0.2.0-alpha.561

## 0.2.0-alpha.560

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.560
  - @brains/content-formatters@0.2.0-alpha.560
  - @brains/contracts@0.2.0-alpha.560
  - @brains/db@0.2.0-alpha.560
  - @brains/utils@0.2.0-alpha.560
  - @brains/job-queue@0.2.0-alpha.560

## 0.2.0-alpha.559

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.559
  - @brains/content-formatters@0.2.0-alpha.559
  - @brains/contracts@0.2.0-alpha.559
  - @brains/db@0.2.0-alpha.559
  - @brains/utils@0.2.0-alpha.559
  - @brains/job-queue@0.2.0-alpha.559

## 0.2.0-alpha.558

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.558
  - @brains/content-formatters@0.2.0-alpha.558
  - @brains/contracts@0.2.0-alpha.558
  - @brains/db@0.2.0-alpha.558
  - @brains/utils@0.2.0-alpha.558
  - @brains/job-queue@0.2.0-alpha.558

## 0.2.0-alpha.557

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.557
  - @brains/content-formatters@0.2.0-alpha.557
  - @brains/contracts@0.2.0-alpha.557
  - @brains/db@0.2.0-alpha.557
  - @brains/utils@0.2.0-alpha.557
  - @brains/job-queue@0.2.0-alpha.557

## 0.2.0-alpha.556

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.556
  - @brains/content-formatters@0.2.0-alpha.556
  - @brains/contracts@0.2.0-alpha.556
  - @brains/db@0.2.0-alpha.556
  - @brains/utils@0.2.0-alpha.556
  - @brains/job-queue@0.2.0-alpha.556

## 0.2.0-alpha.555

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.555
  - @brains/content-formatters@0.2.0-alpha.555
  - @brains/contracts@0.2.0-alpha.555
  - @brains/db@0.2.0-alpha.555
  - @brains/utils@0.2.0-alpha.555
  - @brains/job-queue@0.2.0-alpha.555

## 0.2.0-alpha.554

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.554
  - @brains/content-formatters@0.2.0-alpha.554
  - @brains/contracts@0.2.0-alpha.554
  - @brains/db@0.2.0-alpha.554
  - @brains/utils@0.2.0-alpha.554
  - @brains/job-queue@0.2.0-alpha.554

## 0.2.0-alpha.553

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.553
  - @brains/content-formatters@0.2.0-alpha.553
  - @brains/contracts@0.2.0-alpha.553
  - @brains/db@0.2.0-alpha.553
  - @brains/utils@0.2.0-alpha.553
  - @brains/job-queue@0.2.0-alpha.553

## 0.2.0-alpha.552

### Patch Changes

- [#632](https://github.com/rizom-ai/brains/pull/632) [`fc9c13a`](https://github.com/rizom-ai/brains/commit/fc9c13abe1c72c6c132c0e3c95ffe745f4930333) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Replace gray-matter's legacy YAML dependency chain with the existing maintained YAML 4 parser, removing sprintf-js from the runtime dependency graph. Preserve YAML/JSON frontmatter, existing octal/base-60 numeric meanings, custom fields, visibility handling, dates, binary values, and publishing-required colon-string quoting through an explicitly owned frontmatter schema.

  Executable JavaScript frontmatter headers are now rejected, including empty executable-language blocks. Parsing is stateless, so document reads do not retain raw content or share mutable parsed objects. Regenerated YAML may use equivalent quoting or binary-tag notation; values and body text remain covered by old-reader round-trip controls.

  This change does not ship downstream application overrides or establish published/deployed consumer adoption.

- Updated dependencies [[`fc9c13a`](https://github.com/rizom-ai/brains/commit/fc9c13abe1c72c6c132c0e3c95ffe745f4930333)]:
  - @brains/utils@0.2.0-alpha.552
  - @brains/assets@0.2.0-alpha.552
  - @brains/content-formatters@0.2.0-alpha.552
  - @brains/contracts@0.2.0-alpha.552
  - @brains/db@0.2.0-alpha.552
  - @brains/job-queue@0.2.0-alpha.552

## 0.2.0-alpha.551

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.551
  - @brains/content-formatters@0.2.0-alpha.551
  - @brains/contracts@0.2.0-alpha.551
  - @brains/db@0.2.0-alpha.551
  - @brains/utils@0.2.0-alpha.551
  - @brains/job-queue@0.2.0-alpha.551

## 0.2.0-alpha.550

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.550
  - @brains/content-formatters@0.2.0-alpha.550
  - @brains/contracts@0.2.0-alpha.550
  - @brains/db@0.2.0-alpha.550
  - @brains/utils@0.2.0-alpha.550
  - @brains/job-queue@0.2.0-alpha.550

## 0.2.0-alpha.549

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.549
  - @brains/content-formatters@0.2.0-alpha.549
  - @brains/contracts@0.2.0-alpha.549
  - @brains/db@0.2.0-alpha.549
  - @brains/utils@0.2.0-alpha.549
  - @brains/job-queue@0.2.0-alpha.549

## 0.2.0-alpha.548

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.548
  - @brains/content-formatters@0.2.0-alpha.548
  - @brains/contracts@0.2.0-alpha.548
  - @brains/db@0.2.0-alpha.548
  - @brains/utils@0.2.0-alpha.548
  - @brains/job-queue@0.2.0-alpha.548

## 0.2.0-alpha.547

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.547
  - @brains/content-formatters@0.2.0-alpha.547
  - @brains/contracts@0.2.0-alpha.547
  - @brains/db@0.2.0-alpha.547
  - @brains/utils@0.2.0-alpha.547
  - @brains/job-queue@0.2.0-alpha.547

## 0.2.0-alpha.546

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.546
  - @brains/content-formatters@0.2.0-alpha.546
  - @brains/contracts@0.2.0-alpha.546
  - @brains/db@0.2.0-alpha.546
  - @brains/utils@0.2.0-alpha.546
  - @brains/job-queue@0.2.0-alpha.546

## 0.2.0-alpha.545

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.545
  - @brains/content-formatters@0.2.0-alpha.545
  - @brains/contracts@0.2.0-alpha.545
  - @brains/db@0.2.0-alpha.545
  - @brains/utils@0.2.0-alpha.545
  - @brains/job-queue@0.2.0-alpha.545

## 0.2.0-alpha.544

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.544
  - @brains/content-formatters@0.2.0-alpha.544
  - @brains/contracts@0.2.0-alpha.544
  - @brains/db@0.2.0-alpha.544
  - @brains/utils@0.2.0-alpha.544
  - @brains/job-queue@0.2.0-alpha.544

## 0.2.0-alpha.543

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.543
  - @brains/content-formatters@0.2.0-alpha.543
  - @brains/contracts@0.2.0-alpha.543
  - @brains/db@0.2.0-alpha.543
  - @brains/utils@0.2.0-alpha.543
  - @brains/job-queue@0.2.0-alpha.543

## 0.2.0-alpha.542

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.542
  - @brains/content-formatters@0.2.0-alpha.542
  - @brains/contracts@0.2.0-alpha.542
  - @brains/db@0.2.0-alpha.542
  - @brains/utils@0.2.0-alpha.542
  - @brains/job-queue@0.2.0-alpha.542

## 0.2.0-alpha.541

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.541
  - @brains/content-formatters@0.2.0-alpha.541
  - @brains/contracts@0.2.0-alpha.541
  - @brains/db@0.2.0-alpha.541
  - @brains/utils@0.2.0-alpha.541
  - @brains/job-queue@0.2.0-alpha.541

## 0.2.0-alpha.540

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.540
  - @brains/content-formatters@0.2.0-alpha.540
  - @brains/contracts@0.2.0-alpha.540
  - @brains/db@0.2.0-alpha.540
  - @brains/utils@0.2.0-alpha.540
  - @brains/job-queue@0.2.0-alpha.540

## 0.2.0-alpha.539

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.539
  - @brains/content-formatters@0.2.0-alpha.539
  - @brains/contracts@0.2.0-alpha.539
  - @brains/db@0.2.0-alpha.539
  - @brains/utils@0.2.0-alpha.539
  - @brains/job-queue@0.2.0-alpha.539

## 0.2.0-alpha.538

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.538
  - @brains/content-formatters@0.2.0-alpha.538
  - @brains/contracts@0.2.0-alpha.538
  - @brains/db@0.2.0-alpha.538
  - @brains/utils@0.2.0-alpha.538
  - @brains/job-queue@0.2.0-alpha.538

## 0.2.0-alpha.537

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.537
  - @brains/content-formatters@0.2.0-alpha.537
  - @brains/contracts@0.2.0-alpha.537
  - @brains/db@0.2.0-alpha.537
  - @brains/utils@0.2.0-alpha.537
  - @brains/job-queue@0.2.0-alpha.537

## 0.2.0-alpha.536

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.536
  - @brains/content-formatters@0.2.0-alpha.536
  - @brains/contracts@0.2.0-alpha.536
  - @brains/db@0.2.0-alpha.536
  - @brains/utils@0.2.0-alpha.536
  - @brains/job-queue@0.2.0-alpha.536

## 0.2.0-alpha.535

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.535
  - @brains/content-formatters@0.2.0-alpha.535
  - @brains/contracts@0.2.0-alpha.535
  - @brains/db@0.2.0-alpha.535
  - @brains/utils@0.2.0-alpha.535
  - @brains/job-queue@0.2.0-alpha.535

## 0.2.0-alpha.534

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.534
  - @brains/content-formatters@0.2.0-alpha.534
  - @brains/contracts@0.2.0-alpha.534
  - @brains/db@0.2.0-alpha.534
  - @brains/utils@0.2.0-alpha.534
  - @brains/job-queue@0.2.0-alpha.534

## 0.2.0-alpha.533

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.533
  - @brains/content-formatters@0.2.0-alpha.533
  - @brains/contracts@0.2.0-alpha.533
  - @brains/db@0.2.0-alpha.533
  - @brains/utils@0.2.0-alpha.533
  - @brains/job-queue@0.2.0-alpha.533

## 0.2.0-alpha.532

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.532
  - @brains/content-formatters@0.2.0-alpha.532
  - @brains/contracts@0.2.0-alpha.532
  - @brains/db@0.2.0-alpha.532
  - @brains/utils@0.2.0-alpha.532
  - @brains/job-queue@0.2.0-alpha.532

## 0.2.0-alpha.531

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.531
  - @brains/content-formatters@0.2.0-alpha.531
  - @brains/contracts@0.2.0-alpha.531
  - @brains/db@0.2.0-alpha.531
  - @brains/utils@0.2.0-alpha.531
  - @brains/job-queue@0.2.0-alpha.531

## 0.2.0-alpha.530

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.530
  - @brains/content-formatters@0.2.0-alpha.530
  - @brains/contracts@0.2.0-alpha.530
  - @brains/db@0.2.0-alpha.530
  - @brains/utils@0.2.0-alpha.530
  - @brains/job-queue@0.2.0-alpha.530

## 0.2.0-alpha.529

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.529
  - @brains/content-formatters@0.2.0-alpha.529
  - @brains/contracts@0.2.0-alpha.529
  - @brains/db@0.2.0-alpha.529
  - @brains/utils@0.2.0-alpha.529
  - @brains/job-queue@0.2.0-alpha.529

## 0.2.0-alpha.528

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.528
  - @brains/content-formatters@0.2.0-alpha.528
  - @brains/contracts@0.2.0-alpha.528
  - @brains/db@0.2.0-alpha.528
  - @brains/utils@0.2.0-alpha.528
  - @brains/job-queue@0.2.0-alpha.528

## 0.2.0-alpha.527

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.527
  - @brains/content-formatters@0.2.0-alpha.527
  - @brains/contracts@0.2.0-alpha.527
  - @brains/db@0.2.0-alpha.527
  - @brains/utils@0.2.0-alpha.527
  - @brains/job-queue@0.2.0-alpha.527

## 0.2.0-alpha.526

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.526
  - @brains/content-formatters@0.2.0-alpha.526
  - @brains/contracts@0.2.0-alpha.526
  - @brains/db@0.2.0-alpha.526
  - @brains/utils@0.2.0-alpha.526
  - @brains/job-queue@0.2.0-alpha.526

## 0.2.0-alpha.525

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.525
  - @brains/content-formatters@0.2.0-alpha.525
  - @brains/contracts@0.2.0-alpha.525
  - @brains/db@0.2.0-alpha.525
  - @brains/utils@0.2.0-alpha.525
  - @brains/job-queue@0.2.0-alpha.525

## 0.2.0-alpha.524

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.524
  - @brains/content-formatters@0.2.0-alpha.524
  - @brains/contracts@0.2.0-alpha.524
  - @brains/db@0.2.0-alpha.524
  - @brains/utils@0.2.0-alpha.524
  - @brains/job-queue@0.2.0-alpha.524

## 0.2.0-alpha.523

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.523
  - @brains/content-formatters@0.2.0-alpha.523
  - @brains/contracts@0.2.0-alpha.523
  - @brains/db@0.2.0-alpha.523
  - @brains/utils@0.2.0-alpha.523
  - @brains/job-queue@0.2.0-alpha.523

## 0.2.0-alpha.522

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.522
  - @brains/content-formatters@0.2.0-alpha.522
  - @brains/contracts@0.2.0-alpha.522
  - @brains/db@0.2.0-alpha.522
  - @brains/utils@0.2.0-alpha.522
  - @brains/job-queue@0.2.0-alpha.522

## 0.2.0-alpha.521

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.521
  - @brains/content-formatters@0.2.0-alpha.521
  - @brains/contracts@0.2.0-alpha.521
  - @brains/db@0.2.0-alpha.521
  - @brains/utils@0.2.0-alpha.521
  - @brains/job-queue@0.2.0-alpha.521

## 0.2.0-alpha.520

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.520
  - @brains/content-formatters@0.2.0-alpha.520
  - @brains/contracts@0.2.0-alpha.520
  - @brains/db@0.2.0-alpha.520
  - @brains/utils@0.2.0-alpha.520
  - @brains/job-queue@0.2.0-alpha.520

## 0.2.0-alpha.519

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.519
  - @brains/content-formatters@0.2.0-alpha.519
  - @brains/contracts@0.2.0-alpha.519
  - @brains/db@0.2.0-alpha.519
  - @brains/utils@0.2.0-alpha.519
  - @brains/job-queue@0.2.0-alpha.519

## 0.2.0-alpha.518

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.518
  - @brains/content-formatters@0.2.0-alpha.518
  - @brains/contracts@0.2.0-alpha.518
  - @brains/db@0.2.0-alpha.518
  - @brains/utils@0.2.0-alpha.518
  - @brains/job-queue@0.2.0-alpha.518

## 0.2.0-alpha.517

### Patch Changes

- Updated dependencies [[`3e65a69`](https://github.com/rizom-ai/brains/commit/3e65a693af743469a11a12e493f8ee5e3f8092fb)]:
  - @brains/contracts@0.2.0-alpha.517
  - @brains/content-formatters@0.2.0-alpha.517
  - @brains/job-queue@0.2.0-alpha.517
  - @brains/assets@0.2.0-alpha.517
  - @brains/db@0.2.0-alpha.517
  - @brains/utils@0.2.0-alpha.517

## 0.2.0-alpha.516

### Patch Changes

- Updated dependencies []:
  - @brains/job-queue@0.2.0-alpha.516
  - @brains/assets@0.2.0-alpha.516
  - @brains/content-formatters@0.2.0-alpha.516
  - @brains/contracts@0.2.0-alpha.516
  - @brains/db@0.2.0-alpha.516
  - @brains/utils@0.2.0-alpha.516

## 0.2.0-alpha.515

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.515
  - @brains/content-formatters@0.2.0-alpha.515
  - @brains/contracts@0.2.0-alpha.515
  - @brains/db@0.2.0-alpha.515
  - @brains/utils@0.2.0-alpha.515
  - @brains/job-queue@0.2.0-alpha.515

## 0.2.0-alpha.514

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.514
  - @brains/content-formatters@0.2.0-alpha.514
  - @brains/contracts@0.2.0-alpha.514
  - @brains/db@0.2.0-alpha.514
  - @brains/utils@0.2.0-alpha.514
  - @brains/job-queue@0.2.0-alpha.514

## 0.2.0-alpha.513

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.513
  - @brains/content-formatters@0.2.0-alpha.513
  - @brains/contracts@0.2.0-alpha.513
  - @brains/db@0.2.0-alpha.513
  - @brains/utils@0.2.0-alpha.513
  - @brains/job-queue@0.2.0-alpha.513

## 0.2.0-alpha.512

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.512
  - @brains/content-formatters@0.2.0-alpha.512
  - @brains/contracts@0.2.0-alpha.512
  - @brains/db@0.2.0-alpha.512
  - @brains/utils@0.2.0-alpha.512
  - @brains/job-queue@0.2.0-alpha.512

## 0.2.0-alpha.511

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.511
  - @brains/content-formatters@0.2.0-alpha.511
  - @brains/contracts@0.2.0-alpha.511
  - @brains/db@0.2.0-alpha.511
  - @brains/utils@0.2.0-alpha.511
  - @brains/job-queue@0.2.0-alpha.511

## 0.2.0-alpha.510

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.510
  - @brains/content-formatters@0.2.0-alpha.510
  - @brains/contracts@0.2.0-alpha.510
  - @brains/db@0.2.0-alpha.510
  - @brains/utils@0.2.0-alpha.510
  - @brains/job-queue@0.2.0-alpha.510

## 0.2.0-alpha.509

### Patch Changes

- Updated dependencies [[`010d171`](https://github.com/rizom-ai/brains/commit/010d1713adba894a2151af948016a2073f0cc72c)]:
  - @brains/content-formatters@0.2.0-alpha.509
  - @brains/utils@0.2.0-alpha.509
  - @brains/assets@0.2.0-alpha.509
  - @brains/contracts@0.2.0-alpha.509
  - @brains/db@0.2.0-alpha.509
  - @brains/job-queue@0.2.0-alpha.509

## 0.2.0-alpha.508

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.508
  - @brains/content-formatters@0.2.0-alpha.508
  - @brains/contracts@0.2.0-alpha.508
  - @brains/db@0.2.0-alpha.508
  - @brains/utils@0.2.0-alpha.508
  - @brains/job-queue@0.2.0-alpha.508

## 0.2.0-alpha.507

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.507
  - @brains/content-formatters@0.2.0-alpha.507
  - @brains/contracts@0.2.0-alpha.507
  - @brains/db@0.2.0-alpha.507
  - @brains/utils@0.2.0-alpha.507
  - @brains/job-queue@0.2.0-alpha.507

## 0.2.0-alpha.506

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.506
  - @brains/content-formatters@0.2.0-alpha.506
  - @brains/contracts@0.2.0-alpha.506
  - @brains/db@0.2.0-alpha.506
  - @brains/utils@0.2.0-alpha.506
  - @brains/job-queue@0.2.0-alpha.506

## 0.2.0-alpha.505

### Patch Changes

- Updated dependencies [[`44addbc`](https://github.com/rizom-ai/brains/commit/44addbc8095c8be96762f7eabeadd291c00a253b)]:
  - @brains/contracts@0.2.0-alpha.505
  - @brains/content-formatters@0.2.0-alpha.505
  - @brains/job-queue@0.2.0-alpha.505
  - @brains/assets@0.2.0-alpha.505
  - @brains/db@0.2.0-alpha.505
  - @brains/utils@0.2.0-alpha.505

## 0.2.0-alpha.504

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.504
  - @brains/content-formatters@0.2.0-alpha.504
  - @brains/contracts@0.2.0-alpha.504
  - @brains/db@0.2.0-alpha.504
  - @brains/utils@0.2.0-alpha.504
  - @brains/job-queue@0.2.0-alpha.504

## 0.2.0-alpha.503

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.503
  - @brains/content-formatters@0.2.0-alpha.503
  - @brains/contracts@0.2.0-alpha.503
  - @brains/db@0.2.0-alpha.503
  - @brains/utils@0.2.0-alpha.503
  - @brains/job-queue@0.2.0-alpha.503

## 0.2.0-alpha.502

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.502
  - @brains/content-formatters@0.2.0-alpha.502
  - @brains/contracts@0.2.0-alpha.502
  - @brains/db@0.2.0-alpha.502
  - @brains/utils@0.2.0-alpha.502
  - @brains/job-queue@0.2.0-alpha.502

## 0.2.0-alpha.501

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.501
  - @brains/content-formatters@0.2.0-alpha.501
  - @brains/contracts@0.2.0-alpha.501
  - @brains/db@0.2.0-alpha.501
  - @brains/utils@0.2.0-alpha.501
  - @brains/job-queue@0.2.0-alpha.501

## 0.2.0-alpha.500

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.500
  - @brains/content-formatters@0.2.0-alpha.500
  - @brains/contracts@0.2.0-alpha.500
  - @brains/db@0.2.0-alpha.500
  - @brains/utils@0.2.0-alpha.500
  - @brains/job-queue@0.2.0-alpha.500

## 0.2.0-alpha.499

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.499
  - @brains/content-formatters@0.2.0-alpha.499
  - @brains/contracts@0.2.0-alpha.499
  - @brains/db@0.2.0-alpha.499
  - @brains/utils@0.2.0-alpha.499
  - @brains/job-queue@0.2.0-alpha.499

## 0.2.0-alpha.498

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.498
  - @brains/content-formatters@0.2.0-alpha.498
  - @brains/contracts@0.2.0-alpha.498
  - @brains/db@0.2.0-alpha.498
  - @brains/utils@0.2.0-alpha.498
  - @brains/job-queue@0.2.0-alpha.498

## 0.2.0-alpha.497

### Patch Changes

- [#549](https://github.com/rizom-ai/brains/pull/549) [`769c063`](https://github.com/rizom-ai/brains/commit/769c063b4f2fa550a6f63548df8bbfe8e98630f5) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Replace full-corpus topic projection waves with bounded, resumable per-source voting jobs and role-weighted topic selection. Stronger challengers can replace weak topics at the cap once every source has been read, while unchanged sources avoid AI calls. A failing source is retried alone and abstains after repeated failures instead of blocking extraction. Forward job cancellation through template generation, heal stale votes on settled startup, and release retired topic projection ownership without deleting existing content.

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.497
  - @brains/content-formatters@0.2.0-alpha.497
  - @brains/contracts@0.2.0-alpha.497
  - @brains/db@0.2.0-alpha.497
  - @brains/utils@0.2.0-alpha.497
  - @brains/job-queue@0.2.0-alpha.497

## 0.2.0-alpha.496

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.496
  - @brains/content-formatters@0.2.0-alpha.496
  - @brains/contracts@0.2.0-alpha.496
  - @brains/db@0.2.0-alpha.496
  - @brains/utils@0.2.0-alpha.496
  - @brains/job-queue@0.2.0-alpha.496

## 0.2.0-alpha.495

### Patch Changes

- Updated dependencies [[`a3f4b3d`](https://github.com/rizom-ai/brains/commit/a3f4b3de998dd79d4dc58f0c4bc3956960c42892), [`7d956d4`](https://github.com/rizom-ai/brains/commit/7d956d4310615b3b04d005ff11281e897731efde)]:
  - @brains/utils@0.2.0-alpha.495
  - @brains/assets@0.2.0-alpha.495
  - @brains/content-formatters@0.2.0-alpha.495
  - @brains/contracts@0.2.0-alpha.495
  - @brains/db@0.2.0-alpha.495
  - @brains/job-queue@0.2.0-alpha.495

## 0.2.0-alpha.494

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.494
  - @brains/content-formatters@0.2.0-alpha.494
  - @brains/contracts@0.2.0-alpha.494
  - @brains/db@0.2.0-alpha.494
  - @brains/utils@0.2.0-alpha.494
  - @brains/job-queue@0.2.0-alpha.494

## 0.2.0-alpha.493

### Patch Changes

- Updated dependencies [[`3995f49`](https://github.com/rizom-ai/brains/commit/3995f49ca6d7fa9e3459da20e3725018b998939e)]:
  - @brains/job-queue@0.2.0-alpha.493
  - @brains/assets@0.2.0-alpha.493
  - @brains/content-formatters@0.2.0-alpha.493
  - @brains/contracts@0.2.0-alpha.493
  - @brains/db@0.2.0-alpha.493
  - @brains/utils@0.2.0-alpha.493

## 0.2.0-alpha.492

### Patch Changes

- Updated dependencies [[`f3d28c7`](https://github.com/rizom-ai/brains/commit/f3d28c7e7a42182edef83b05780b16c4713e7b3a)]:
  - @brains/contracts@0.2.0-alpha.492
  - @brains/content-formatters@0.2.0-alpha.492
  - @brains/job-queue@0.2.0-alpha.492
  - @brains/assets@0.2.0-alpha.492
  - @brains/db@0.2.0-alpha.492
  - @brains/utils@0.2.0-alpha.492

## 0.2.0-alpha.491

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.491
  - @brains/content-formatters@0.2.0-alpha.491
  - @brains/contracts@0.2.0-alpha.491
  - @brains/db@0.2.0-alpha.491
  - @brains/utils@0.2.0-alpha.491
  - @brains/job-queue@0.2.0-alpha.491

## 0.2.0-alpha.490

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.490
  - @brains/content-formatters@0.2.0-alpha.490
  - @brains/contracts@0.2.0-alpha.490
  - @brains/db@0.2.0-alpha.490
  - @brains/utils@0.2.0-alpha.490
  - @brains/job-queue@0.2.0-alpha.490

## 0.2.0-alpha.489

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.489
  - @brains/content-formatters@0.2.0-alpha.489
  - @brains/contracts@0.2.0-alpha.489
  - @brains/db@0.2.0-alpha.489
  - @brains/utils@0.2.0-alpha.489
  - @brains/job-queue@0.2.0-alpha.489

## 0.2.0-alpha.488

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.488
  - @brains/content-formatters@0.2.0-alpha.488
  - @brains/contracts@0.2.0-alpha.488
  - @brains/db@0.2.0-alpha.488
  - @brains/utils@0.2.0-alpha.488
  - @brains/job-queue@0.2.0-alpha.488

## 0.2.0-alpha.487

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.487
  - @brains/content-formatters@0.2.0-alpha.487
  - @brains/contracts@0.2.0-alpha.487
  - @brains/db@0.2.0-alpha.487
  - @brains/utils@0.2.0-alpha.487
  - @brains/job-queue@0.2.0-alpha.487

## 0.2.0-alpha.486

### Patch Changes

- Updated dependencies [[`284bc37`](https://github.com/rizom-ai/brains/commit/284bc3738665e4e452fabb6af41d161292cd8a76), [`f513b77`](https://github.com/rizom-ai/brains/commit/f513b779dfcbba13ff48bec3f0ba373855f030e3)]:
  - @brains/contracts@0.2.0-alpha.486
  - @brains/content-formatters@0.2.0-alpha.486
  - @brains/job-queue@0.2.0-alpha.486
  - @brains/assets@0.2.0-alpha.486
  - @brains/db@0.2.0-alpha.486
  - @brains/utils@0.2.0-alpha.486

## 0.2.0-alpha.485

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.485
  - @brains/content-formatters@0.2.0-alpha.485
  - @brains/contracts@0.2.0-alpha.485
  - @brains/db@0.2.0-alpha.485
  - @brains/utils@0.2.0-alpha.485
  - @brains/job-queue@0.2.0-alpha.485

## 0.2.0-alpha.484

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.484
  - @brains/content-formatters@0.2.0-alpha.484
  - @brains/contracts@0.2.0-alpha.484
  - @brains/db@0.2.0-alpha.484
  - @brains/utils@0.2.0-alpha.484
  - @brains/job-queue@0.2.0-alpha.484

## 0.2.0-alpha.483

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.483
  - @brains/content-formatters@0.2.0-alpha.483
  - @brains/contracts@0.2.0-alpha.483
  - @brains/db@0.2.0-alpha.483
  - @brains/utils@0.2.0-alpha.483
  - @brains/job-queue@0.2.0-alpha.483

## 0.2.0-alpha.482

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.482
  - @brains/content-formatters@0.2.0-alpha.482
  - @brains/contracts@0.2.0-alpha.482
  - @brains/db@0.2.0-alpha.482
  - @brains/utils@0.2.0-alpha.482
  - @brains/job-queue@0.2.0-alpha.482

## 0.2.0-alpha.481

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.481
  - @brains/content-formatters@0.2.0-alpha.481
  - @brains/contracts@0.2.0-alpha.481
  - @brains/db@0.2.0-alpha.481
  - @brains/utils@0.2.0-alpha.481
  - @brains/job-queue@0.2.0-alpha.481

## 0.2.0-alpha.480

### Patch Changes

- [#498](https://github.com/rizom-ai/brains/pull/498) [`6b1190b`](https://github.com/rizom-ai/brains/commit/6b1190b3b7f5f7274d54e4255a50a45d85fbeb78) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Local SQLite clients wait out a briefly held lock on every write path, not only when starting a transaction. Since connections stopped waiting on locks natively, a single statement, a batch or a migration that met another connection's write lock failed at once with `SQLITE_BUSY`; in production, embedding writes failed this way and the semantic index came up degraded. Standalone statements, batches and migrations now retry asynchronously under the same policy as transactions, and the retry budget is 5 seconds, as long as the native busy timeout it replaced. Statements inside an open transaction and multi-statement scripts are still never retried.

  A refused batch or migration now reopens its connection, as a refused transaction start already did, so the client stays usable for later commits. The job queue keeps its own transaction-level retries as its only contention policy: its client sets `contentionRetryBudgetMs: 0` and surfaces each refusal at once. The entity service's separate write retry is removed; its writes rely on the client's.

- Updated dependencies [[`6b1190b`](https://github.com/rizom-ai/brains/commit/6b1190b3b7f5f7274d54e4255a50a45d85fbeb78)]:
  - @brains/db@0.2.0-alpha.480
  - @brains/job-queue@0.2.0-alpha.480
  - @brains/assets@0.2.0-alpha.480
  - @brains/content-formatters@0.2.0-alpha.480
  - @brains/contracts@0.2.0-alpha.480
  - @brains/utils@0.2.0-alpha.480

## 0.2.0-alpha.479

### Patch Changes

- [#495](https://github.com/rizom-ai/brains/pull/495) [`17991cc`](https://github.com/rizom-ai/brains/commit/17991cc010e1d0b647e636d4714fc7dede69717a) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Entity lookups by id, slug or title return stored content. The id lookup used a read that resolves `entity://image/...` references into data URLs, and its callers write the entity back: setting a generated or rendered image on a post, or a `system_update`, replaced an inline image reference in the post body with its bytes, in the database and in the synced Markdown file, and embedding then failed on the oversized body. `system_get` and `system_generate` now see a body's image references rather than its inlined bytes.

- Updated dependencies [[`48e2464`](https://github.com/rizom-ai/brains/commit/48e2464c5531d6b9b9ee9e3b69b44f1c5df5805c)]:
  - @brains/db@0.2.0-alpha.479
  - @brains/job-queue@0.2.0-alpha.479
  - @brains/assets@0.2.0-alpha.479
  - @brains/content-formatters@0.2.0-alpha.479
  - @brains/contracts@0.2.0-alpha.479
  - @brains/utils@0.2.0-alpha.479

## 0.2.0-alpha.478

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.478
  - @brains/content-formatters@0.2.0-alpha.478
  - @brains/contracts@0.2.0-alpha.478
  - @brains/db@0.2.0-alpha.478
  - @brains/utils@0.2.0-alpha.478
  - @brains/job-queue@0.2.0-alpha.478

## 0.2.0-alpha.477

### Patch Changes

- [#472](https://github.com/rizom-ai/brains/pull/472) [`aa0b1a6`](https://github.com/rizom-ai/brains/commit/aa0b1a65c0da59cbbbc597d6ed4b4e10153f1f8b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Stop creating the unused libSQL vector index and drop it idempotently when existing embedding databases initialize. Keep embedding rows, primary-key constraints and cosine-distance search unchanged; remove the obsolete index-creation helper.

- [#471](https://github.com/rizom-ai/brains/pull/471) [`93832d8`](https://github.com/rizom-ai/brains/commit/93832d829d34bf719587b10c3d3d206cfb020b49) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Disable native SQLite busy waiting on application-thread connections, including local auth replicas. Retry refused BEGIN acquisition asynchronously for non-replica local clients within a two-second budget, covering auth, conversation and entity transactions without replaying callbacks or commits. Reset only refused local BEGIN connections so libSQL's retained failed statements cannot poison a later commit. Embedded replicas retain SDK-owned transaction acquisition and reconnect behavior. Route formerly unguarded export acknowledgements and projection-rule scheduling writes through BEGIN-only transaction retries, avoiding libSQL's retained stale snapshots after refused implicit writes. Preserve foreign keys, FULL synchronization, automatic checkpoints and replica configuration.

- Updated dependencies [[`e1f56b3`](https://github.com/rizom-ai/brains/commit/e1f56b35ff11affce5dee81584121147e3889125), [`93832d8`](https://github.com/rizom-ai/brains/commit/93832d829d34bf719587b10c3d3d206cfb020b49)]:
  - @brains/job-queue@0.2.0-alpha.477
  - @brains/db@0.2.0-alpha.477
  - @brains/assets@0.2.0-alpha.477
  - @brains/content-formatters@0.2.0-alpha.477
  - @brains/contracts@0.2.0-alpha.477
  - @brains/utils@0.2.0-alpha.477

## 0.2.0-alpha.476

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.476
  - @brains/content-formatters@0.2.0-alpha.476
  - @brains/contracts@0.2.0-alpha.476
  - @brains/db@0.2.0-alpha.476
  - @brains/utils@0.2.0-alpha.476
  - @brains/job-queue@0.2.0-alpha.476

## 0.2.0-alpha.475

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.475
  - @brains/content-formatters@0.2.0-alpha.475
  - @brains/contracts@0.2.0-alpha.475
  - @brains/db@0.2.0-alpha.475
  - @brains/utils@0.2.0-alpha.475
  - @brains/job-queue@0.2.0-alpha.475

## 0.2.0-alpha.474

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.474
  - @brains/content-formatters@0.2.0-alpha.474
  - @brains/contracts@0.2.0-alpha.474
  - @brains/db@0.2.0-alpha.474
  - @brains/utils@0.2.0-alpha.474
  - @brains/job-queue@0.2.0-alpha.474

## 0.2.0-alpha.473

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.473
  - @brains/content-formatters@0.2.0-alpha.473
  - @brains/contracts@0.2.0-alpha.473
  - @brains/db@0.2.0-alpha.473
  - @brains/utils@0.2.0-alpha.473
  - @brains/job-queue@0.2.0-alpha.473

## 0.2.0-alpha.472

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.472
  - @brains/content-formatters@0.2.0-alpha.472
  - @brains/contracts@0.2.0-alpha.472
  - @brains/db@0.2.0-alpha.472
  - @brains/utils@0.2.0-alpha.472
  - @brains/job-queue@0.2.0-alpha.472

## 0.2.0-alpha.471

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.471
  - @brains/content-formatters@0.2.0-alpha.471
  - @brains/contracts@0.2.0-alpha.471
  - @brains/db@0.2.0-alpha.471
  - @brains/utils@0.2.0-alpha.471
  - @brains/job-queue@0.2.0-alpha.471

## 0.2.0-alpha.470

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.470
  - @brains/content-formatters@0.2.0-alpha.470
  - @brains/contracts@0.2.0-alpha.470
  - @brains/db@0.2.0-alpha.470
  - @brains/utils@0.2.0-alpha.470
  - @brains/job-queue@0.2.0-alpha.470

## 0.2.0-alpha.469

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.469
  - @brains/content-formatters@0.2.0-alpha.469
  - @brains/contracts@0.2.0-alpha.469
  - @brains/db@0.2.0-alpha.469
  - @brains/utils@0.2.0-alpha.469
  - @brains/job-queue@0.2.0-alpha.469

## 0.2.0-alpha.468

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.468
  - @brains/content-formatters@0.2.0-alpha.468
  - @brains/contracts@0.2.0-alpha.468
  - @brains/db@0.2.0-alpha.468
  - @brains/utils@0.2.0-alpha.468
  - @brains/job-queue@0.2.0-alpha.468

## 0.2.0-alpha.467

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.467
  - @brains/content-formatters@0.2.0-alpha.467
  - @brains/contracts@0.2.0-alpha.467
  - @brains/db@0.2.0-alpha.467
  - @brains/utils@0.2.0-alpha.467
  - @brains/job-queue@0.2.0-alpha.467

## 0.2.0-alpha.466

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.466
  - @brains/content-formatters@0.2.0-alpha.466
  - @brains/contracts@0.2.0-alpha.466
  - @brains/db@0.2.0-alpha.466
  - @brains/utils@0.2.0-alpha.466
  - @brains/job-queue@0.2.0-alpha.466

## 0.2.0-alpha.465

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.465
  - @brains/content-formatters@0.2.0-alpha.465
  - @brains/contracts@0.2.0-alpha.465
  - @brains/db@0.2.0-alpha.465
  - @brains/utils@0.2.0-alpha.465
  - @brains/job-queue@0.2.0-alpha.465

## 0.2.0-alpha.464

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.464
  - @brains/content-formatters@0.2.0-alpha.464
  - @brains/contracts@0.2.0-alpha.464
  - @brains/db@0.2.0-alpha.464
  - @brains/utils@0.2.0-alpha.464
  - @brains/job-queue@0.2.0-alpha.464

## 0.2.0-alpha.463

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.463
  - @brains/content-formatters@0.2.0-alpha.463
  - @brains/contracts@0.2.0-alpha.463
  - @brains/db@0.2.0-alpha.463
  - @brains/utils@0.2.0-alpha.463
  - @brains/job-queue@0.2.0-alpha.463

## 0.2.0-alpha.462

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.462
  - @brains/content-formatters@0.2.0-alpha.462
  - @brains/contracts@0.2.0-alpha.462
  - @brains/db@0.2.0-alpha.462
  - @brains/utils@0.2.0-alpha.462
  - @brains/job-queue@0.2.0-alpha.462

## 0.2.0-alpha.461

### Patch Changes

- Updated dependencies [[`a294aa5`](https://github.com/rizom-ai/brains/commit/a294aa5756acd7a44d55971e30c62becf15708e0)]:
  - @brains/job-queue@0.2.0-alpha.461
  - @brains/utils@0.2.0-alpha.461
  - @brains/assets@0.2.0-alpha.461
  - @brains/content-formatters@0.2.0-alpha.461
  - @brains/contracts@0.2.0-alpha.461
  - @brains/db@0.2.0-alpha.461

## 0.2.0-alpha.460

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.460
  - @brains/content-formatters@0.2.0-alpha.460
  - @brains/contracts@0.2.0-alpha.460
  - @brains/db@0.2.0-alpha.460
  - @brains/utils@0.2.0-alpha.460
  - @brains/job-queue@0.2.0-alpha.460

## 0.2.0-alpha.459

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.459
  - @brains/content-formatters@0.2.0-alpha.459
  - @brains/contracts@0.2.0-alpha.459
  - @brains/db@0.2.0-alpha.459
  - @brains/utils@0.2.0-alpha.459
  - @brains/job-queue@0.2.0-alpha.459

## 0.2.0-alpha.458

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.458
  - @brains/content-formatters@0.2.0-alpha.458
  - @brains/contracts@0.2.0-alpha.458
  - @brains/db@0.2.0-alpha.458
  - @brains/utils@0.2.0-alpha.458
  - @brains/job-queue@0.2.0-alpha.458

## 0.2.0-alpha.457

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.457
  - @brains/content-formatters@0.2.0-alpha.457
  - @brains/contracts@0.2.0-alpha.457
  - @brains/db@0.2.0-alpha.457
  - @brains/utils@0.2.0-alpha.457
  - @brains/job-queue@0.2.0-alpha.457

## 0.2.0-alpha.456

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.456
  - @brains/content-formatters@0.2.0-alpha.456
  - @brains/contracts@0.2.0-alpha.456
  - @brains/db@0.2.0-alpha.456
  - @brains/utils@0.2.0-alpha.456
  - @brains/job-queue@0.2.0-alpha.456

## 0.2.0-alpha.455

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.455
  - @brains/content-formatters@0.2.0-alpha.455
  - @brains/contracts@0.2.0-alpha.455
  - @brains/db@0.2.0-alpha.455
  - @brains/utils@0.2.0-alpha.455
  - @brains/job-queue@0.2.0-alpha.455

## 0.2.0-alpha.454

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.454
  - @brains/content-formatters@0.2.0-alpha.454
  - @brains/contracts@0.2.0-alpha.454
  - @brains/db@0.2.0-alpha.454
  - @brains/utils@0.2.0-alpha.454
  - @brains/job-queue@0.2.0-alpha.454

## 0.2.0-alpha.453

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.453
  - @brains/content-formatters@0.2.0-alpha.453
  - @brains/contracts@0.2.0-alpha.453
  - @brains/db@0.2.0-alpha.453
  - @brains/utils@0.2.0-alpha.453
  - @brains/job-queue@0.2.0-alpha.453

## 0.2.0-alpha.452

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.452
  - @brains/content-formatters@0.2.0-alpha.452
  - @brains/contracts@0.2.0-alpha.452
  - @brains/db@0.2.0-alpha.452
  - @brains/utils@0.2.0-alpha.452
  - @brains/job-queue@0.2.0-alpha.452

## 0.2.0-alpha.451

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.451
  - @brains/content-formatters@0.2.0-alpha.451
  - @brains/contracts@0.2.0-alpha.451
  - @brains/db@0.2.0-alpha.451
  - @brains/utils@0.2.0-alpha.451
  - @brains/job-queue@0.2.0-alpha.451

## 0.2.0-alpha.450

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.450
  - @brains/content-formatters@0.2.0-alpha.450
  - @brains/contracts@0.2.0-alpha.450
  - @brains/db@0.2.0-alpha.450
  - @brains/utils@0.2.0-alpha.450
  - @brains/job-queue@0.2.0-alpha.450

## 0.2.0-alpha.449

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.449
  - @brains/content-formatters@0.2.0-alpha.449
  - @brains/contracts@0.2.0-alpha.449
  - @brains/db@0.2.0-alpha.449
  - @brains/utils@0.2.0-alpha.449
  - @brains/job-queue@0.2.0-alpha.449

## 0.2.0-alpha.448

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.448
  - @brains/content-formatters@0.2.0-alpha.448
  - @brains/contracts@0.2.0-alpha.448
  - @brains/db@0.2.0-alpha.448
  - @brains/utils@0.2.0-alpha.448
  - @brains/job-queue@0.2.0-alpha.448

## 0.2.0-alpha.447

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.447
  - @brains/content-formatters@0.2.0-alpha.447
  - @brains/contracts@0.2.0-alpha.447
  - @brains/db@0.2.0-alpha.447
  - @brains/utils@0.2.0-alpha.447
  - @brains/job-queue@0.2.0-alpha.447

## 0.2.0-alpha.446

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.446
  - @brains/content-formatters@0.2.0-alpha.446
  - @brains/contracts@0.2.0-alpha.446
  - @brains/db@0.2.0-alpha.446
  - @brains/utils@0.2.0-alpha.446
  - @brains/job-queue@0.2.0-alpha.446

## 0.2.0-alpha.445

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.445
  - @brains/content-formatters@0.2.0-alpha.445
  - @brains/contracts@0.2.0-alpha.445
  - @brains/db@0.2.0-alpha.445
  - @brains/utils@0.2.0-alpha.445
  - @brains/job-queue@0.2.0-alpha.445

## 0.2.0-alpha.444

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.444
  - @brains/content-formatters@0.2.0-alpha.444
  - @brains/contracts@0.2.0-alpha.444
  - @brains/db@0.2.0-alpha.444
  - @brains/utils@0.2.0-alpha.444
  - @brains/job-queue@0.2.0-alpha.444

## 0.2.0-alpha.443

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.443
  - @brains/content-formatters@0.2.0-alpha.443
  - @brains/contracts@0.2.0-alpha.443
  - @brains/db@0.2.0-alpha.443
  - @brains/utils@0.2.0-alpha.443
  - @brains/job-queue@0.2.0-alpha.443

## 0.2.0-alpha.442

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.442
  - @brains/content-formatters@0.2.0-alpha.442
  - @brains/contracts@0.2.0-alpha.442
  - @brains/db@0.2.0-alpha.442
  - @brains/utils@0.2.0-alpha.442
  - @brains/job-queue@0.2.0-alpha.442

## 0.2.0-alpha.441

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.441
  - @brains/content-formatters@0.2.0-alpha.441
  - @brains/contracts@0.2.0-alpha.441
  - @brains/db@0.2.0-alpha.441
  - @brains/utils@0.2.0-alpha.441
  - @brains/job-queue@0.2.0-alpha.441

## 0.2.0-alpha.440

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.440
  - @brains/content-formatters@0.2.0-alpha.440
  - @brains/contracts@0.2.0-alpha.440
  - @brains/db@0.2.0-alpha.440
  - @brains/utils@0.2.0-alpha.440
  - @brains/job-queue@0.2.0-alpha.440

## 0.2.0-alpha.439

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.439
  - @brains/content-formatters@0.2.0-alpha.439
  - @brains/contracts@0.2.0-alpha.439
  - @brains/db@0.2.0-alpha.439
  - @brains/utils@0.2.0-alpha.439
  - @brains/job-queue@0.2.0-alpha.439

## 0.2.0-alpha.438

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.438
  - @brains/content-formatters@0.2.0-alpha.438
  - @brains/contracts@0.2.0-alpha.438
  - @brains/db@0.2.0-alpha.438
  - @brains/utils@0.2.0-alpha.438
  - @brains/job-queue@0.2.0-alpha.438

## 0.2.0-alpha.437

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.437
  - @brains/content-formatters@0.2.0-alpha.437
  - @brains/contracts@0.2.0-alpha.437
  - @brains/db@0.2.0-alpha.437
  - @brains/utils@0.2.0-alpha.437
  - @brains/job-queue@0.2.0-alpha.437

## 0.2.0-alpha.436

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.436
  - @brains/content-formatters@0.2.0-alpha.436
  - @brains/contracts@0.2.0-alpha.436
  - @brains/db@0.2.0-alpha.436
  - @brains/utils@0.2.0-alpha.436
  - @brains/job-queue@0.2.0-alpha.436

## 0.2.0-alpha.435

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.435
  - @brains/content-formatters@0.2.0-alpha.435
  - @brains/contracts@0.2.0-alpha.435
  - @brains/db@0.2.0-alpha.435
  - @brains/utils@0.2.0-alpha.435
  - @brains/job-queue@0.2.0-alpha.435

## 0.2.0-alpha.434

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.434
  - @brains/content-formatters@0.2.0-alpha.434
  - @brains/contracts@0.2.0-alpha.434
  - @brains/db@0.2.0-alpha.434
  - @brains/utils@0.2.0-alpha.434
  - @brains/job-queue@0.2.0-alpha.434

## 0.2.0-alpha.433

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.433
  - @brains/content-formatters@0.2.0-alpha.433
  - @brains/contracts@0.2.0-alpha.433
  - @brains/db@0.2.0-alpha.433
  - @brains/utils@0.2.0-alpha.433
  - @brains/job-queue@0.2.0-alpha.433

## 0.2.0-alpha.432

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.432
  - @brains/content-formatters@0.2.0-alpha.432
  - @brains/contracts@0.2.0-alpha.432
  - @brains/db@0.2.0-alpha.432
  - @brains/utils@0.2.0-alpha.432
  - @brains/job-queue@0.2.0-alpha.432

## 0.2.0-alpha.431

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.431
  - @brains/content-formatters@0.2.0-alpha.431
  - @brains/contracts@0.2.0-alpha.431
  - @brains/db@0.2.0-alpha.431
  - @brains/utils@0.2.0-alpha.431
  - @brains/job-queue@0.2.0-alpha.431

## 0.2.0-alpha.430

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.430
  - @brains/content-formatters@0.2.0-alpha.430
  - @brains/contracts@0.2.0-alpha.430
  - @brains/db@0.2.0-alpha.430
  - @brains/utils@0.2.0-alpha.430
  - @brains/job-queue@0.2.0-alpha.430

## 0.2.0-alpha.429

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.429
  - @brains/content-formatters@0.2.0-alpha.429
  - @brains/contracts@0.2.0-alpha.429
  - @brains/db@0.2.0-alpha.429
  - @brains/utils@0.2.0-alpha.429
  - @brains/job-queue@0.2.0-alpha.429

## 0.2.0-alpha.428

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.428
  - @brains/content-formatters@0.2.0-alpha.428
  - @brains/contracts@0.2.0-alpha.428
  - @brains/db@0.2.0-alpha.428
  - @brains/utils@0.2.0-alpha.428
  - @brains/job-queue@0.2.0-alpha.428

## 0.2.0-alpha.427

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.427
  - @brains/content-formatters@0.2.0-alpha.427
  - @brains/contracts@0.2.0-alpha.427
  - @brains/db@0.2.0-alpha.427
  - @brains/utils@0.2.0-alpha.427
  - @brains/job-queue@0.2.0-alpha.427

## 0.2.0-alpha.426

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.426
  - @brains/content-formatters@0.2.0-alpha.426
  - @brains/contracts@0.2.0-alpha.426
  - @brains/db@0.2.0-alpha.426
  - @brains/utils@0.2.0-alpha.426
  - @brains/job-queue@0.2.0-alpha.426

## 0.2.0-alpha.425

### Patch Changes

- [#383](https://github.com/rizom-ai/brains/pull/383) [`fb6d178`](https://github.com/rizom-ai/brains/commit/fb6d178aebdfde6ab0544bd97ac1fc425e0ba937) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Activate the shared Groupings document after contributor registration. Derive Studio labels, contributor descriptors and all four open/closed and one/several membership modes from its source. Refresh current rules after refused saves without discarding local drafts.

  Reject the removed Studio `groupings` configuration and competing static declarations. Remove the vocabulary entity and runtime readers, and update canonical permissions to `grouping-definitions`. There is no compatibility reader, alias, dual write or startup conversion. The old feature is used only on the smoke test site; its test setup will use the new document directly, without a legacy converter or conversion rehearsal.

  Check schema-admitted entities when probing field-tool persistence. Source-only definition fields must not appear to save when validation would strip them: use full Markdown replacement instead. Cover source activation through real plugin/session/editor integration and the exact packed Brain CLI, including refused writes and unchanged drafts/source. Smoke deployment and running-app acceptance remain separate from this code change.

- [#383](https://github.com/rizom-ai/brains/pull/383) [`125d96f`](https://github.com/rizom-ai/brains/commit/125d96f90cf388ab7e5eaef26d341c40bd4b0f1c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add read-only grouping-source refresh hooks before persistence, projection and grouping-dependent reads, and provide Studio's document-backed definitions contract with independent cardinality and list validation. Refresh failures refuse operations rather than use stale policy; uncached frontmatter parsing keeps repeated malformed-document reads repairable.

  These hooks underpin Studio's document-owned groupings and process-local reprojection readiness. The old configured groupings are used only on the smoke test site. Its test setup will use the new document directly; no legacy converter or automatic conversion is introduced.

- [#383](https://github.com/rizom-ai/brains/pull/383) [`c55e0ea`](https://github.com/rizom-ai/brains/commit/c55e0ea460cf0c5a605b1adaf61061a910d8f4b2) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add grouping usage reads with distinct entry totals and bounded, exact-value counts, including zero counts for unused values. One SQL statement applies admitted contributor types and visibility to every aggregate; duplicate and overlapping memberships do not inflate entry totals.

  Expose the read through Studio's trusted-session API and typed client, retaining cancellation, source refresh and initializing/retry behavior. No durable state or content changes are introduced. Mounting usage data in the reviewed Groupings page and activating the replacement document source remain pending.

- [#383](https://github.com/rizom-ai/brains/pull/383) [`6c9ccfb`](https://github.com/rizom-ai/brains/commit/6c9ccfbf70b0ae49cd038a0ebba41527b56ccf8f) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Reproject added grouping type/field pairs after definition writes, using the existing bounded metadata-only scan. Keep pending work and readiness entirely in memory: Studio returns initializing during scans, failed scans remain retryable without misreporting saved definitions, and startup reconstructs progress from source.

  Guard ordinary entity commits against a definition change after preparation. Stale writes, including no-op updates, are refused for retry before committing source or exports, using an in-memory publication revision and the existing write transaction.

  Independent processes conservatively verify their own projections on observed definition changes, including remove/re-add cycles detected through existing document timestamps. No database tables, migrations or persistent status records are added. The new definitions registration module remains an internal implementation checkpoint, not yet activated by StudioPlugin.

- [#383](https://github.com/rizom-ai/brains/pull/383) [`89a70c1`](https://github.com/rizom-ai/brains/commit/89a70c1f048aa9d1ba9e895e837a4dfb6764ac5f) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add atomic replacement of an entity registry's complete grouping set through `replaceGroupings`. Grouping-owned schema extensions are kept separate from permanent plugin extensions, so removing a grouping preserves owner/plugin fields and their refinements. Invalid replacements leave the active set unchanged; authored memberships and file identities are never rewritten.

  `validateGroupings` now preflights a complete replacement set. Studio's existing registration path includes already-registered declarations in that preflight. These registry primitives do not load a definitions document, coordinate readiness or automatically reproject stored content; their caller still owns those steps.

- Updated dependencies [[`125d96f`](https://github.com/rizom-ai/brains/commit/125d96f90cf388ab7e5eaef26d341c40bd4b0f1c)]:
  - @brains/utils@0.2.0-alpha.425
  - @brains/assets@0.2.0-alpha.425
  - @brains/content-formatters@0.2.0-alpha.425
  - @brains/contracts@0.2.0-alpha.425
  - @brains/db@0.2.0-alpha.425
  - @brains/job-queue@0.2.0-alpha.425

## 0.2.0-alpha.424

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.424
  - @brains/content-formatters@0.2.0-alpha.424
  - @brains/contracts@0.2.0-alpha.424
  - @brains/db@0.2.0-alpha.424
  - @brains/utils@0.2.0-alpha.424
  - @brains/job-queue@0.2.0-alpha.424

## 0.2.0-alpha.423

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.423
  - @brains/content-formatters@0.2.0-alpha.423
  - @brains/contracts@0.2.0-alpha.423
  - @brains/db@0.2.0-alpha.423
  - @brains/utils@0.2.0-alpha.423
  - @brains/job-queue@0.2.0-alpha.423

## 0.2.0-alpha.422

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.422
  - @brains/content-formatters@0.2.0-alpha.422
  - @brains/contracts@0.2.0-alpha.422
  - @brains/db@0.2.0-alpha.422
  - @brains/utils@0.2.0-alpha.422
  - @brains/job-queue@0.2.0-alpha.422

## 0.2.0-alpha.421

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.421
  - @brains/content-formatters@0.2.0-alpha.421
  - @brains/contracts@0.2.0-alpha.421
  - @brains/db@0.2.0-alpha.421
  - @brains/utils@0.2.0-alpha.421
  - @brains/job-queue@0.2.0-alpha.421

## 0.2.0-alpha.420

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.420
  - @brains/content-formatters@0.2.0-alpha.420
  - @brains/contracts@0.2.0-alpha.420
  - @brains/db@0.2.0-alpha.420
  - @brains/utils@0.2.0-alpha.420
  - @brains/job-queue@0.2.0-alpha.420

## 0.2.0-alpha.419

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.419
  - @brains/content-formatters@0.2.0-alpha.419
  - @brains/contracts@0.2.0-alpha.419
  - @brains/db@0.2.0-alpha.419
  - @brains/utils@0.2.0-alpha.419
  - @brains/job-queue@0.2.0-alpha.419

## 0.2.0-alpha.418

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.418
  - @brains/content-formatters@0.2.0-alpha.418
  - @brains/contracts@0.2.0-alpha.418
  - @brains/db@0.2.0-alpha.418
  - @brains/utils@0.2.0-alpha.418
  - @brains/job-queue@0.2.0-alpha.418

## 0.2.0-alpha.417

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.417
  - @brains/content-formatters@0.2.0-alpha.417
  - @brains/contracts@0.2.0-alpha.417
  - @brains/db@0.2.0-alpha.417
  - @brains/utils@0.2.0-alpha.417
  - @brains/job-queue@0.2.0-alpha.417

## 0.2.0-alpha.416

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.416
  - @brains/content-formatters@0.2.0-alpha.416
  - @brains/contracts@0.2.0-alpha.416
  - @brains/db@0.2.0-alpha.416
  - @brains/utils@0.2.0-alpha.416
  - @brains/job-queue@0.2.0-alpha.416

## 0.2.0-alpha.415

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.415
  - @brains/content-formatters@0.2.0-alpha.415
  - @brains/contracts@0.2.0-alpha.415
  - @brains/db@0.2.0-alpha.415
  - @brains/utils@0.2.0-alpha.415
  - @brains/job-queue@0.2.0-alpha.415

## 0.2.0-alpha.414

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.414
  - @brains/content-formatters@0.2.0-alpha.414
  - @brains/contracts@0.2.0-alpha.414
  - @brains/db@0.2.0-alpha.414
  - @brains/utils@0.2.0-alpha.414
  - @brains/job-queue@0.2.0-alpha.414

## 0.2.0-alpha.413

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.413
  - @brains/content-formatters@0.2.0-alpha.413
  - @brains/contracts@0.2.0-alpha.413
  - @brains/db@0.2.0-alpha.413
  - @brains/utils@0.2.0-alpha.413
  - @brains/job-queue@0.2.0-alpha.413

## 0.2.0-alpha.412

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.412
  - @brains/content-formatters@0.2.0-alpha.412
  - @brains/contracts@0.2.0-alpha.412
  - @brains/db@0.2.0-alpha.412
  - @brains/utils@0.2.0-alpha.412
  - @brains/job-queue@0.2.0-alpha.412

## 0.2.0-alpha.411

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.411
  - @brains/content-formatters@0.2.0-alpha.411
  - @brains/contracts@0.2.0-alpha.411
  - @brains/db@0.2.0-alpha.411
  - @brains/utils@0.2.0-alpha.411
  - @brains/job-queue@0.2.0-alpha.411

## 0.2.0-alpha.410

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.410
  - @brains/content-formatters@0.2.0-alpha.410
  - @brains/contracts@0.2.0-alpha.410
  - @brains/db@0.2.0-alpha.410
  - @brains/utils@0.2.0-alpha.410
  - @brains/job-queue@0.2.0-alpha.410

## 0.2.0-alpha.409

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.409
  - @brains/content-formatters@0.2.0-alpha.409
  - @brains/contracts@0.2.0-alpha.409
  - @brains/db@0.2.0-alpha.409
  - @brains/utils@0.2.0-alpha.409
  - @brains/job-queue@0.2.0-alpha.409

## 0.2.0-alpha.408

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.408
  - @brains/content-formatters@0.2.0-alpha.408
  - @brains/contracts@0.2.0-alpha.408
  - @brains/db@0.2.0-alpha.408
  - @brains/utils@0.2.0-alpha.408
  - @brains/job-queue@0.2.0-alpha.408

## 0.2.0-alpha.407

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.407
  - @brains/content-formatters@0.2.0-alpha.407
  - @brains/contracts@0.2.0-alpha.407
  - @brains/db@0.2.0-alpha.407
  - @brains/utils@0.2.0-alpha.407
  - @brains/job-queue@0.2.0-alpha.407

## 0.2.0-alpha.406

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.406
  - @brains/content-formatters@0.2.0-alpha.406
  - @brains/contracts@0.2.0-alpha.406
  - @brains/db@0.2.0-alpha.406
  - @brains/utils@0.2.0-alpha.406
  - @brains/job-queue@0.2.0-alpha.406

## 0.2.0-alpha.405

### Patch Changes

- Updated dependencies [[`eef433e`](https://github.com/rizom-ai/brains/commit/eef433e436770aca170136cb5b2e79b304ae2c55)]:
  - @brains/job-queue@0.2.0-alpha.405
  - @brains/assets@0.2.0-alpha.405
  - @brains/content-formatters@0.2.0-alpha.405
  - @brains/contracts@0.2.0-alpha.405
  - @brains/db@0.2.0-alpha.405
  - @brains/utils@0.2.0-alpha.405

## 0.2.0-alpha.404

### Patch Changes

- Give every unbounded loop an explicit shape. Schema unwrapping, workspace version resolution, redirect following, job-drain polling, SQLite write retries and atomic enqueue retries now recurse once per step, so each step's exit condition sits in its own signature. Stream reading and checkpoint draining keep a loop, but one with a real condition in its head rather than an open `for (;;)` and an interior break.

  Behaviour is unchanged: the same retry budgets, backoff, redirect limits and cursor advancement apply. The atomic enqueue retry now closes its failed transaction before opening the next one rather than after, which was already the intent.

- [#302](https://github.com/rizom-ai/brains/pull/302) [`18f2586`](https://github.com/rizom-ai/brains/commit/18f2586ba20a15400402d34d4289d6035c6f9e3b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Fix admitted shared and restricted entity deletions silently returning a lookup miss. The internal deletion transaction now loads its prior row across visibility tiers; caller-side authentication, visibility checks, and action permissions remain unchanged. This also removes the deleted entity from virtual-collection counts and membership immediately.

- [#302](https://github.com/rizom-ai/brains/pull/302) [`18f2586`](https://github.com/rizom-ai/brains/commit/18f2586ba20a15400402d34d4289d6035c6f9e3b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A registered entity type can now carry its own `actionPolicy` floor, so an admin-only type stays admin-only in a brain assembled without the bundle carrying its rule. Each action preserves the stricter of the type's minimum and the wildcard policy, including `never`; an explicit per-type entry still overrides the result. Primary buttons keep a visible hover cue when motion is reduced. System forms omit empty field sections, including the Groupings reader's empty Access section.

  Add admin-managed grouping vocabularies in Studio's System → Structure area. Admins can close a grouping to an exact list of values and choose single or multiple membership without restarting. Trusted editors choose from dropdowns or checkboxes; open groupings keep literal input. The vocabulary is always shared so the editors it constrains can read it. Create/update persistence enforces closed lists across Studio, tools, MCP and imports.

  **Derived projection upserts are now validated.** They previously wrote without owner validation or persist validators; they now reconstruct the adapter's fields, project membership from the full source, and run both inside the admitted rule transaction. A rule can no longer write an entity its own type would reject, and supplied metadata cannot invent membership the source does not carry. A refusal rolls back the entire rule result, including export intents and ownership claims, and completed rule reports stay idempotent. Queued directory imports and cleanup retain their durable batch identity through the active-service facade rather than attempting to open unrelated nested batches. Policy-refused imports fail without quarantining valid source. Existing out-of-list values stay visible and marked, never rewritten. Persist validators compose with owner constraints instead of replacing them. Validation field issues survive separate runtime/plugin module copies. Primary buttons retain their contrast-tested colors on hover, and membership warnings stay visible on phones.

  Add configurable, visibility-scoped virtual collections across entity types, with source-authoritative frontmatter membership, startup reprojection, and Studio browsing and editor return navigation. Multiple grouping fields and multiple values per field are supported without copying entities or changing file placement.

  Notes use the normal frontmatter/Properties editor while their type participates in any registered grouping, including Notes with no membership. Notes without a grouping retain whole-document Markdown editing. Removing configuration preserves authored fields. Grouping inputs preserve literal commas and whitespace with explicit Enter/Add submission, mark spaces a reader could not otherwise see, and offer the values that already exist so exact matching does not fragment one group into several. Ordinary tag inputs and stored memberships are unchanged.

  **Behaviour change for every frontmatter entity type:** ordinary frontmatter-form saves and entity exports now preserve existing unclaimed, non-policy frontmatter keys instead of dropping them, including inactive grouping fields. Preservation does not authorize arbitrary new form fields, and explicit full-source replacement remains authoritative. Field-update tools author registered extension fields in Markdown and show their actual previous source values in confirmation previews.

  Each registered field is validated against its own schema entry, so frontmatter the entity owner rejects elsewhere in the document no longer removes an entity from its collections. The bounded startup pass runs on each serving start, including after register-only writes with grouping disabled or changed field constraints. It commits metadata updates in bounded 200-row pages instead of one transaction per entity, retaining per-row source/revision checks, bounded conflict retries, and no-resurrection guarantees. Reusable owner fields are compared conservatively without dropping runtime checks. Failed suggestion refetches discard previously readable values, and the empty-value display marker cannot collide with a literal authored name.

- Updated dependencies [[`18f2586`](https://github.com/rizom-ai/brains/commit/18f2586ba20a15400402d34d4289d6035c6f9e3b)]:
  - @brains/utils@0.2.0-alpha.404
  - @brains/contracts@0.2.0-alpha.404
  - @brains/job-queue@0.2.0-alpha.404
  - @brains/assets@0.2.0-alpha.404
  - @brains/content-formatters@0.2.0-alpha.404
  - @brains/db@0.2.0-alpha.404

## 0.2.0-alpha.403

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.403
  - @brains/content-formatters@0.2.0-alpha.403
  - @brains/contracts@0.2.0-alpha.403
  - @brains/db@0.2.0-alpha.403
  - @brains/utils@0.2.0-alpha.403
  - @brains/job-queue@0.2.0-alpha.403

## 0.2.0-alpha.402

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.402
  - @brains/content-formatters@0.2.0-alpha.402
  - @brains/contracts@0.2.0-alpha.402
  - @brains/db@0.2.0-alpha.402
  - @brains/utils@0.2.0-alpha.402
  - @brains/job-queue@0.2.0-alpha.402

## 0.2.0-alpha.401

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.401
  - @brains/content-formatters@0.2.0-alpha.401
  - @brains/contracts@0.2.0-alpha.401
  - @brains/db@0.2.0-alpha.401
  - @brains/utils@0.2.0-alpha.401
  - @brains/job-queue@0.2.0-alpha.401

## 0.2.0-alpha.400

### Patch Changes

- Updated dependencies []:
  - @brains/job-queue@0.2.0-alpha.400
  - @brains/assets@0.2.0-alpha.400
  - @brains/content-formatters@0.2.0-alpha.400
  - @brains/contracts@0.2.0-alpha.400
  - @brains/db@0.2.0-alpha.400
  - @brains/utils@0.2.0-alpha.400

## 0.2.0-alpha.399

### Patch Changes

- Updated dependencies []:
  - @brains/job-queue@0.2.0-alpha.399
  - @brains/assets@0.2.0-alpha.399
  - @brains/content-formatters@0.2.0-alpha.399
  - @brains/contracts@0.2.0-alpha.399
  - @brains/db@0.2.0-alpha.399
  - @brains/utils@0.2.0-alpha.399

## 0.2.0-alpha.398

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.398
  - @brains/content-formatters@0.2.0-alpha.398
  - @brains/contracts@0.2.0-alpha.398
  - @brains/db@0.2.0-alpha.398
  - @brains/utils@0.2.0-alpha.398
  - @brains/job-queue@0.2.0-alpha.398

## 0.2.0-alpha.397

### Patch Changes

- Updated dependencies []:
  - @brains/job-queue@0.2.0-alpha.397
  - @brains/assets@0.2.0-alpha.397
  - @brains/content-formatters@0.2.0-alpha.397
  - @brains/contracts@0.2.0-alpha.397
  - @brains/db@0.2.0-alpha.397
  - @brains/utils@0.2.0-alpha.397

## 0.2.0-alpha.396

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.396
  - @brains/content-formatters@0.2.0-alpha.396
  - @brains/contracts@0.2.0-alpha.396
  - @brains/db@0.2.0-alpha.396
  - @brains/utils@0.2.0-alpha.396
  - @brains/job-queue@0.2.0-alpha.396

## 0.2.0-alpha.395

### Patch Changes

- [#305](https://github.com/rizom-ai/brains/pull/305) [`5d0a6fa`](https://github.com/rizom-ai/brains/commit/5d0a6faf3dfc5b5adbda3038862e2c665194b762) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Separate projection-batch admission, fencing, recovery, and diagnostics from projection-wave persistence while preserving their shared serialized transaction boundary.

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.395
  - @brains/content-formatters@0.2.0-alpha.395
  - @brains/contracts@0.2.0-alpha.395
  - @brains/db@0.2.0-alpha.395
  - @brains/utils@0.2.0-alpha.395
  - @brains/job-queue@0.2.0-alpha.395

## 0.2.0-alpha.394

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.394
  - @brains/content-formatters@0.2.0-alpha.394
  - @brains/contracts@0.2.0-alpha.394
  - @brains/db@0.2.0-alpha.394
  - @brains/utils@0.2.0-alpha.394
  - @brains/job-queue@0.2.0-alpha.394

## 0.2.0-alpha.393

### Patch Changes

- [`0010eb2`](https://github.com/rizom-ai/brains/commit/0010eb2834335a8a0a88a66a96c2c6267b29d2df) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Separate recoverable embedding persistence, queueing, backfill, and readiness statistics from the core entity mutation pipeline while preserving its public service surface.

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.393
  - @brains/content-formatters@0.2.0-alpha.393
  - @brains/contracts@0.2.0-alpha.393
  - @brains/db@0.2.0-alpha.393
  - @brains/utils@0.2.0-alpha.393
  - @brains/job-queue@0.2.0-alpha.393

## 0.2.0-alpha.392

### Patch Changes

- [`384bac5`](https://github.com/rizom-ai/brains/commit/384bac51f68f6f11d255d61f1a78dacd78fc9abe) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Centralize projection-batch contracts and terminal transitions, enforce nested batch identity, and isolate projection write-intent application without changing persistence boundaries.

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.392
  - @brains/content-formatters@0.2.0-alpha.392
  - @brains/contracts@0.2.0-alpha.392
  - @brains/db@0.2.0-alpha.392
  - @brains/utils@0.2.0-alpha.392
  - @brains/job-queue@0.2.0-alpha.392

## 0.2.0-alpha.391

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.391
  - @brains/content-formatters@0.2.0-alpha.391
  - @brains/contracts@0.2.0-alpha.391
  - @brains/db@0.2.0-alpha.391
  - @brains/utils@0.2.0-alpha.391
  - @brains/job-queue@0.2.0-alpha.391

## 0.2.0-alpha.390

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.390
  - @brains/content-formatters@0.2.0-alpha.390
  - @brains/contracts@0.2.0-alpha.390
  - @brains/db@0.2.0-alpha.390
  - @brains/utils@0.2.0-alpha.390
  - @brains/job-queue@0.2.0-alpha.390

## 0.2.0-alpha.389

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.389
  - @brains/content-formatters@0.2.0-alpha.389
  - @brains/contracts@0.2.0-alpha.389
  - @brains/db@0.2.0-alpha.389
  - @brains/utils@0.2.0-alpha.389
  - @brains/job-queue@0.2.0-alpha.389

## 0.2.0-alpha.388

### Patch Changes

- Use the shared entity-path codec for directory-sync ID interpretation without changing existing filesystem placement. Decode stored IDs losslessly while retaining strict validation for newly authored paths. Permit only the named codec functions through the entity-service package import boundary.

- Add a visibility-scoped hierarchy query to the existing entity-service client. Derive immediate folders and counts in SQLite, page direct entries independently, and keep stored IDs intact. Prefix queries use the existing ID index and the shared codec; no database migration is required.

- Preserve complete historical entity IDs in detail reads and revision snapshots, including embedded NUL characters and leading BOMs. Match the hierarchy query's byte-based ID decoding so opening and editing an entry cannot target its truncated ID. Stored IDs, filesystem placement, and database schemas are unchanged.

- Add Studio virtual-folder navigation, explicit folder/collection search, and folder-aware creation with server-encoded IDs and conditional writes. Preserve direct entity links, history, permissions, and ordinary singleton/capture flows.

  Directory-sync supplies read-only destination previews and creates missing parent directories for nested notes without changing placement. No folder entities, ID rewrites, file moves, or database migrations are introduced.

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.388
  - @brains/assets@0.2.0-alpha.388
  - @brains/content-formatters@0.2.0-alpha.388
  - @brains/db@0.2.0-alpha.388
  - @brains/utils@0.2.0-alpha.388
  - @brains/job-queue@0.2.0-alpha.388

## 0.2.0-alpha.387

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.387
  - @brains/content-formatters@0.2.0-alpha.387
  - @brains/contracts@0.2.0-alpha.387
  - @brains/db@0.2.0-alpha.387
  - @brains/utils@0.2.0-alpha.387
  - @brains/job-queue@0.2.0-alpha.387

## 0.2.0-alpha.386

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.386
  - @brains/content-formatters@0.2.0-alpha.386
  - @brains/contracts@0.2.0-alpha.386
  - @brains/db@0.2.0-alpha.386
  - @brains/utils@0.2.0-alpha.386
  - @brains/job-queue@0.2.0-alpha.386

## 0.2.0-alpha.385

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.385
  - @brains/content-formatters@0.2.0-alpha.385
  - @brains/contracts@0.2.0-alpha.385
  - @brains/db@0.2.0-alpha.385
  - @brains/utils@0.2.0-alpha.385
  - @brains/job-queue@0.2.0-alpha.385

## 0.2.0-alpha.384

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.384
  - @brains/content-formatters@0.2.0-alpha.384
  - @brains/contracts@0.2.0-alpha.384
  - @brains/db@0.2.0-alpha.384
  - @brains/utils@0.2.0-alpha.384
  - @brains/job-queue@0.2.0-alpha.384

## 0.2.0-alpha.383

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.383
  - @brains/content-formatters@0.2.0-alpha.383
  - @brains/contracts@0.2.0-alpha.383
  - @brains/db@0.2.0-alpha.383
  - @brains/utils@0.2.0-alpha.383
  - @brains/job-queue@0.2.0-alpha.383

## 0.2.0-alpha.382

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.382
  - @brains/content-formatters@0.2.0-alpha.382
  - @brains/contracts@0.2.0-alpha.382
  - @brains/db@0.2.0-alpha.382
  - @brains/utils@0.2.0-alpha.382
  - @brains/job-queue@0.2.0-alpha.382

## 0.2.0-alpha.381

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.381
  - @brains/content-formatters@0.2.0-alpha.381
  - @brains/contracts@0.2.0-alpha.381
  - @brains/db@0.2.0-alpha.381
  - @brains/utils@0.2.0-alpha.381
  - @brains/job-queue@0.2.0-alpha.381

## 0.2.0-alpha.380

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.380
  - @brains/content-formatters@0.2.0-alpha.380
  - @brains/contracts@0.2.0-alpha.380
  - @brains/db@0.2.0-alpha.380
  - @brains/utils@0.2.0-alpha.380
  - @brains/job-queue@0.2.0-alpha.380

## 0.2.0-alpha.379

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.379
  - @brains/content-formatters@0.2.0-alpha.379
  - @brains/contracts@0.2.0-alpha.379
  - @brains/db@0.2.0-alpha.379
  - @brains/utils@0.2.0-alpha.379
  - @brains/job-queue@0.2.0-alpha.379

## 0.2.0-alpha.378

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.378
  - @brains/content-formatters@0.2.0-alpha.378
  - @brains/contracts@0.2.0-alpha.378
  - @brains/db@0.2.0-alpha.378
  - @brains/utils@0.2.0-alpha.378
  - @brains/job-queue@0.2.0-alpha.378

## 0.2.0-alpha.377

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.377
  - @brains/content-formatters@0.2.0-alpha.377
  - @brains/contracts@0.2.0-alpha.377
  - @brains/db@0.2.0-alpha.377
  - @brains/utils@0.2.0-alpha.377
  - @brains/job-queue@0.2.0-alpha.377

## 0.2.0-alpha.376

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.376
  - @brains/content-formatters@0.2.0-alpha.376
  - @brains/contracts@0.2.0-alpha.376
  - @brains/db@0.2.0-alpha.376
  - @brains/utils@0.2.0-alpha.376
  - @brains/job-queue@0.2.0-alpha.376

## 0.2.0-alpha.375

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.375
  - @brains/content-formatters@0.2.0-alpha.375
  - @brains/contracts@0.2.0-alpha.375
  - @brains/db@0.2.0-alpha.375
  - @brains/utils@0.2.0-alpha.375
  - @brains/job-queue@0.2.0-alpha.375

## 0.2.0-alpha.374

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.374
  - @brains/content-formatters@0.2.0-alpha.374
  - @brains/contracts@0.2.0-alpha.374
  - @brains/db@0.2.0-alpha.374
  - @brains/utils@0.2.0-alpha.374
  - @brains/job-queue@0.2.0-alpha.374

## 0.2.0-alpha.373

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.373
  - @brains/content-formatters@0.2.0-alpha.373
  - @brains/contracts@0.2.0-alpha.373
  - @brains/db@0.2.0-alpha.373
  - @brains/utils@0.2.0-alpha.373
  - @brains/job-queue@0.2.0-alpha.373

## 0.2.0-alpha.372

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.372
  - @brains/content-formatters@0.2.0-alpha.372
  - @brains/contracts@0.2.0-alpha.372
  - @brains/db@0.2.0-alpha.372
  - @brains/utils@0.2.0-alpha.372
  - @brains/job-queue@0.2.0-alpha.372

## 0.2.0-alpha.371

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.371
  - @brains/content-formatters@0.2.0-alpha.371
  - @brains/contracts@0.2.0-alpha.371
  - @brains/db@0.2.0-alpha.371
  - @brains/utils@0.2.0-alpha.371
  - @brains/job-queue@0.2.0-alpha.371

## 0.2.0-alpha.370

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.370
  - @brains/content-formatters@0.2.0-alpha.370
  - @brains/contracts@0.2.0-alpha.370
  - @brains/db@0.2.0-alpha.370
  - @brains/utils@0.2.0-alpha.370
  - @brains/job-queue@0.2.0-alpha.370

## 0.2.0-alpha.369

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.369
  - @brains/content-formatters@0.2.0-alpha.369
  - @brains/contracts@0.2.0-alpha.369
  - @brains/db@0.2.0-alpha.369
  - @brains/utils@0.2.0-alpha.369
  - @brains/job-queue@0.2.0-alpha.369

## 0.2.0-alpha.368

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.368
  - @brains/content-formatters@0.2.0-alpha.368
  - @brains/contracts@0.2.0-alpha.368
  - @brains/db@0.2.0-alpha.368
  - @brains/utils@0.2.0-alpha.368
  - @brains/job-queue@0.2.0-alpha.368

## 0.2.0-alpha.367

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.367
  - @brains/content-formatters@0.2.0-alpha.367
  - @brains/contracts@0.2.0-alpha.367
  - @brains/db@0.2.0-alpha.367
  - @brains/utils@0.2.0-alpha.367
  - @brains/job-queue@0.2.0-alpha.367

## 0.2.0-alpha.366

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.366
  - @brains/content-formatters@0.2.0-alpha.366
  - @brains/contracts@0.2.0-alpha.366
  - @brains/db@0.2.0-alpha.366
  - @brains/utils@0.2.0-alpha.366
  - @brains/job-queue@0.2.0-alpha.366

## 0.2.0-alpha.365

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.365
  - @brains/content-formatters@0.2.0-alpha.365
  - @brains/contracts@0.2.0-alpha.365
  - @brains/db@0.2.0-alpha.365
  - @brains/utils@0.2.0-alpha.365
  - @brains/job-queue@0.2.0-alpha.365

## 0.2.0-alpha.364

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.364
  - @brains/content-formatters@0.2.0-alpha.364
  - @brains/contracts@0.2.0-alpha.364
  - @brains/db@0.2.0-alpha.364
  - @brains/utils@0.2.0-alpha.364
  - @brains/job-queue@0.2.0-alpha.364

## 0.2.0-alpha.363

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.363
  - @brains/content-formatters@0.2.0-alpha.363
  - @brains/contracts@0.2.0-alpha.363
  - @brains/db@0.2.0-alpha.363
  - @brains/utils@0.2.0-alpha.363
  - @brains/job-queue@0.2.0-alpha.363

## 0.2.0-alpha.362

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.362
  - @brains/content-formatters@0.2.0-alpha.362
  - @brains/contracts@0.2.0-alpha.362
  - @brains/db@0.2.0-alpha.362
  - @brains/utils@0.2.0-alpha.362
  - @brains/job-queue@0.2.0-alpha.362

## 0.2.0-alpha.361

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.361
  - @brains/content-formatters@0.2.0-alpha.361
  - @brains/contracts@0.2.0-alpha.361
  - @brains/db@0.2.0-alpha.361
  - @brains/utils@0.2.0-alpha.361
  - @brains/job-queue@0.2.0-alpha.361

## 0.2.0-alpha.360

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.360
  - @brains/content-formatters@0.2.0-alpha.360
  - @brains/contracts@0.2.0-alpha.360
  - @brains/db@0.2.0-alpha.360
  - @brains/utils@0.2.0-alpha.360
  - @brains/job-queue@0.2.0-alpha.360

## 0.2.0-alpha.359

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.359
  - @brains/content-formatters@0.2.0-alpha.359
  - @brains/contracts@0.2.0-alpha.359
  - @brains/db@0.2.0-alpha.359
  - @brains/utils@0.2.0-alpha.359
  - @brains/job-queue@0.2.0-alpha.359

## 0.2.0-alpha.358

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.358
  - @brains/content-formatters@0.2.0-alpha.358
  - @brains/contracts@0.2.0-alpha.358
  - @brains/db@0.2.0-alpha.358
  - @brains/utils@0.2.0-alpha.358
  - @brains/job-queue@0.2.0-alpha.358

## 0.2.0-alpha.357

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.357
  - @brains/content-formatters@0.2.0-alpha.357
  - @brains/contracts@0.2.0-alpha.357
  - @brains/db@0.2.0-alpha.357
  - @brains/utils@0.2.0-alpha.357
  - @brains/job-queue@0.2.0-alpha.357

## 0.2.0-alpha.356

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.356
  - @brains/content-formatters@0.2.0-alpha.356
  - @brains/contracts@0.2.0-alpha.356
  - @brains/db@0.2.0-alpha.356
  - @brains/utils@0.2.0-alpha.356
  - @brains/job-queue@0.2.0-alpha.356

## 0.2.0-alpha.355

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.355
  - @brains/content-formatters@0.2.0-alpha.355
  - @brains/contracts@0.2.0-alpha.355
  - @brains/db@0.2.0-alpha.355
  - @brains/utils@0.2.0-alpha.355
  - @brains/job-queue@0.2.0-alpha.355

## 0.2.0-alpha.354

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.354
  - @brains/content-formatters@0.2.0-alpha.354
  - @brains/contracts@0.2.0-alpha.354
  - @brains/db@0.2.0-alpha.354
  - @brains/utils@0.2.0-alpha.354
  - @brains/job-queue@0.2.0-alpha.354

## 0.2.0-alpha.353

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.353
  - @brains/content-formatters@0.2.0-alpha.353
  - @brains/contracts@0.2.0-alpha.353
  - @brains/db@0.2.0-alpha.353
  - @brains/utils@0.2.0-alpha.353
  - @brains/job-queue@0.2.0-alpha.353

## 0.2.0-alpha.352

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.352
  - @brains/content-formatters@0.2.0-alpha.352
  - @brains/contracts@0.2.0-alpha.352
  - @brains/db@0.2.0-alpha.352
  - @brains/utils@0.2.0-alpha.352
  - @brains/job-queue@0.2.0-alpha.352

## 0.2.0-alpha.351

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.351
  - @brains/content-formatters@0.2.0-alpha.351
  - @brains/contracts@0.2.0-alpha.351
  - @brains/db@0.2.0-alpha.351
  - @brains/utils@0.2.0-alpha.351
  - @brains/job-queue@0.2.0-alpha.351

## 0.2.0-alpha.350

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.350
  - @brains/content-formatters@0.2.0-alpha.350
  - @brains/contracts@0.2.0-alpha.350
  - @brains/db@0.2.0-alpha.350
  - @brains/utils@0.2.0-alpha.350
  - @brains/job-queue@0.2.0-alpha.350

## 0.2.0-alpha.349

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.349
  - @brains/content-formatters@0.2.0-alpha.349
  - @brains/contracts@0.2.0-alpha.349
  - @brains/db@0.2.0-alpha.349
  - @brains/utils@0.2.0-alpha.349
  - @brains/job-queue@0.2.0-alpha.349

## 0.2.0-alpha.348

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.348
  - @brains/content-formatters@0.2.0-alpha.348
  - @brains/contracts@0.2.0-alpha.348
  - @brains/db@0.2.0-alpha.348
  - @brains/utils@0.2.0-alpha.348
  - @brains/job-queue@0.2.0-alpha.348

## 0.2.0-alpha.347

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.347
  - @brains/content-formatters@0.2.0-alpha.347
  - @brains/contracts@0.2.0-alpha.347
  - @brains/db@0.2.0-alpha.347
  - @brains/utils@0.2.0-alpha.347
  - @brains/job-queue@0.2.0-alpha.347

## 0.2.0-alpha.346

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.346
  - @brains/content-formatters@0.2.0-alpha.346
  - @brains/contracts@0.2.0-alpha.346
  - @brains/db@0.2.0-alpha.346
  - @brains/utils@0.2.0-alpha.346
  - @brains/job-queue@0.2.0-alpha.346

## 0.2.0-alpha.345

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.345
  - @brains/content-formatters@0.2.0-alpha.345
  - @brains/contracts@0.2.0-alpha.345
  - @brains/db@0.2.0-alpha.345
  - @brains/utils@0.2.0-alpha.345
  - @brains/job-queue@0.2.0-alpha.345

## 0.2.0-alpha.344

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.344
  - @brains/content-formatters@0.2.0-alpha.344
  - @brains/contracts@0.2.0-alpha.344
  - @brains/db@0.2.0-alpha.344
  - @brains/utils@0.2.0-alpha.344
  - @brains/job-queue@0.2.0-alpha.344

## 0.2.0-alpha.343

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.343
  - @brains/content-formatters@0.2.0-alpha.343
  - @brains/contracts@0.2.0-alpha.343
  - @brains/db@0.2.0-alpha.343
  - @brains/utils@0.2.0-alpha.343
  - @brains/job-queue@0.2.0-alpha.343

## 0.2.0-alpha.342

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.342
  - @brains/content-formatters@0.2.0-alpha.342
  - @brains/contracts@0.2.0-alpha.342
  - @brains/db@0.2.0-alpha.342
  - @brains/utils@0.2.0-alpha.342
  - @brains/job-queue@0.2.0-alpha.342

## 0.2.0-alpha.341

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.341
  - @brains/content-formatters@0.2.0-alpha.341
  - @brains/contracts@0.2.0-alpha.341
  - @brains/db@0.2.0-alpha.341
  - @brains/utils@0.2.0-alpha.341
  - @brains/job-queue@0.2.0-alpha.341

## 0.2.0-alpha.340

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.340
  - @brains/content-formatters@0.2.0-alpha.340
  - @brains/contracts@0.2.0-alpha.340
  - @brains/db@0.2.0-alpha.340
  - @brains/utils@0.2.0-alpha.340
  - @brains/job-queue@0.2.0-alpha.340

## 0.2.0-alpha.339

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.339
  - @brains/content-formatters@0.2.0-alpha.339
  - @brains/contracts@0.2.0-alpha.339
  - @brains/db@0.2.0-alpha.339
  - @brains/utils@0.2.0-alpha.339
  - @brains/job-queue@0.2.0-alpha.339

## 0.2.0-alpha.338

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.338
  - @brains/content-formatters@0.2.0-alpha.338
  - @brains/contracts@0.2.0-alpha.338
  - @brains/db@0.2.0-alpha.338
  - @brains/utils@0.2.0-alpha.338
  - @brains/job-queue@0.2.0-alpha.338

## 0.2.0-alpha.337

### Patch Changes

- [#187](https://github.com/rizom-ai/brains/pull/187) [`a7396a4`](https://github.com/rizom-ai/brains/commit/a7396a4a8896361c8fe4228528e3ff846e5bec56) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add content-addressed asset contracts and same-database SQLite BLOB persistence with atomic entity mutations, explicit reads, independent FTS policy, and verified snapshot restore coverage.

- Updated dependencies [[`a7396a4`](https://github.com/rizom-ai/brains/commit/a7396a4a8896361c8fe4228528e3ff846e5bec56)]:
  - @brains/assets@0.2.0-alpha.337
  - @brains/db@0.2.0-alpha.337
  - @brains/job-queue@0.2.0-alpha.337
  - @brains/content-formatters@0.2.0-alpha.337
  - @brains/contracts@0.2.0-alpha.337
  - @brains/utils@0.2.0-alpha.337

## 0.2.0-alpha.336

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.336
  - @brains/contracts@0.2.0-alpha.336
  - @brains/db@0.2.0-alpha.336
  - @brains/utils@0.2.0-alpha.336
  - @brains/job-queue@0.2.0-alpha.336

## 0.2.0-alpha.335

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.335
  - @brains/contracts@0.2.0-alpha.335
  - @brains/db@0.2.0-alpha.335
  - @brains/utils@0.2.0-alpha.335
  - @brains/job-queue@0.2.0-alpha.335

## 0.2.0-alpha.334

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.334
  - @brains/contracts@0.2.0-alpha.334
  - @brains/db@0.2.0-alpha.334
  - @brains/utils@0.2.0-alpha.334
  - @brains/job-queue@0.2.0-alpha.334

## 0.2.0-alpha.333

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.333
  - @brains/contracts@0.2.0-alpha.333
  - @brains/db@0.2.0-alpha.333
  - @brains/utils@0.2.0-alpha.333
  - @brains/job-queue@0.2.0-alpha.333

## 0.2.0-alpha.332

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.332
  - @brains/contracts@0.2.0-alpha.332
  - @brains/db@0.2.0-alpha.332
  - @brains/utils@0.2.0-alpha.332
  - @brains/job-queue@0.2.0-alpha.332

## 0.2.0-alpha.331

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.331
  - @brains/contracts@0.2.0-alpha.331
  - @brains/db@0.2.0-alpha.331
  - @brains/utils@0.2.0-alpha.331
  - @brains/job-queue@0.2.0-alpha.331

## 0.2.0-alpha.330

### Patch Changes

- Updated dependencies [[`64f112e`](https://github.com/rizom-ai/brains/commit/64f112e170ca39f36764eadfba69421d6fc50bdb)]:
  - @brains/db@0.2.0-alpha.330
  - @brains/job-queue@0.2.0-alpha.330
  - @brains/content-formatters@0.2.0-alpha.330
  - @brains/contracts@0.2.0-alpha.330
  - @brains/utils@0.2.0-alpha.330

## 0.2.0-alpha.329

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.329
  - @brains/contracts@0.2.0-alpha.329
  - @brains/db@0.2.0-alpha.329
  - @brains/utils@0.2.0-alpha.329
  - @brains/job-queue@0.2.0-alpha.329

## 0.2.0-alpha.328

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.328
  - @brains/contracts@0.2.0-alpha.328
  - @brains/db@0.2.0-alpha.328
  - @brains/utils@0.2.0-alpha.328
  - @brains/job-queue@0.2.0-alpha.328

## 0.2.0-alpha.327

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.327
  - @brains/contracts@0.2.0-alpha.327
  - @brains/db@0.2.0-alpha.327
  - @brains/utils@0.2.0-alpha.327
  - @brains/job-queue@0.2.0-alpha.327

## 0.2.0-alpha.326

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.326
  - @brains/contracts@0.2.0-alpha.326
  - @brains/db@0.2.0-alpha.326
  - @brains/utils@0.2.0-alpha.326
  - @brains/job-queue@0.2.0-alpha.326

## 0.2.0-alpha.325

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.325
  - @brains/contracts@0.2.0-alpha.325
  - @brains/db@0.2.0-alpha.325
  - @brains/utils@0.2.0-alpha.325
  - @brains/job-queue@0.2.0-alpha.325

## 0.2.0-alpha.324

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.324
  - @brains/contracts@0.2.0-alpha.324
  - @brains/db@0.2.0-alpha.324
  - @brains/utils@0.2.0-alpha.324
  - @brains/job-queue@0.2.0-alpha.324

## 0.2.0-alpha.323

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.323
  - @brains/contracts@0.2.0-alpha.323
  - @brains/db@0.2.0-alpha.323
  - @brains/utils@0.2.0-alpha.323
  - @brains/job-queue@0.2.0-alpha.323

## 0.2.0-alpha.322

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.322
  - @brains/contracts@0.2.0-alpha.322
  - @brains/db@0.2.0-alpha.322
  - @brains/utils@0.2.0-alpha.322
  - @brains/job-queue@0.2.0-alpha.322

## 0.2.0-alpha.321

### Patch Changes

- [#163](https://github.com/rizom-ai/brains/pull/163) [`f9bd1c6`](https://github.com/rizom-ai/brains/commit/f9bd1c6291f560a5bb679357d199f1af29005d63) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Persist entity-to-directory export intents atomically with entity mutations, recover and checkpoint them through Git before acknowledgement, and block destructive cleanup while exports remain unsettled.

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.321
  - @brains/contracts@0.2.0-alpha.321
  - @brains/db@0.2.0-alpha.321
  - @brains/utils@0.2.0-alpha.321
  - @brains/job-queue@0.2.0-alpha.321

## 0.2.0-alpha.320

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.320
  - @brains/contracts@0.2.0-alpha.320
  - @brains/db@0.2.0-alpha.320
  - @brains/utils@0.2.0-alpha.320
  - @brains/job-queue@0.2.0-alpha.320

## 0.2.0-alpha.319

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.319
  - @brains/contracts@0.2.0-alpha.319
  - @brains/db@0.2.0-alpha.319
  - @brains/utils@0.2.0-alpha.319
  - @brains/job-queue@0.2.0-alpha.319

## 0.2.0-alpha.318

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.318
  - @brains/contracts@0.2.0-alpha.318
  - @brains/db@0.2.0-alpha.318
  - @brains/utils@0.2.0-alpha.318
  - @brains/job-queue@0.2.0-alpha.318

## 0.2.0-alpha.317

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.317
  - @brains/contracts@0.2.0-alpha.317
  - @brains/db@0.2.0-alpha.317
  - @brains/utils@0.2.0-alpha.317
  - @brains/job-queue@0.2.0-alpha.317

## 0.2.0-alpha.316

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.316
  - @brains/contracts@0.2.0-alpha.316
  - @brains/db@0.2.0-alpha.316
  - @brains/utils@0.2.0-alpha.316
  - @brains/job-queue@0.2.0-alpha.316

## 0.2.0-alpha.315

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.315
  - @brains/contracts@0.2.0-alpha.315
  - @brains/db@0.2.0-alpha.315
  - @brains/utils@0.2.0-alpha.315
  - @brains/job-queue@0.2.0-alpha.315

## 0.2.0-alpha.314

### Patch Changes

- [`fd2855e`](https://github.com/rizom-ai/brains/commit/fd2855ea09d880ebf4268ce6f9a53d4cb9289c07) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Declare the drizzle column-annotation aliases once, in `@brains/db`.

  `isolatedDeclarations` makes exported tables carry explicit column types, and
  five packages had each hand-written the same sixteen-key `SQLiteColumn` config
  literal per column kind — ~420 lines of identical type machinery across seven
  schema files, drifting on which axes they exposed. The literals now live once in
  `@brains/db` (`SqliteTextColumn`, `SqliteIntegerColumn`, `SqliteJsonColumn`,
  `SqliteBooleanColumn`, `SqliteTable`) with every axis the schemas vary on as a
  parameter; schema files keep one-line local aliases that bind their table name.

- Updated dependencies [[`9bd1925`](https://github.com/rizom-ai/brains/commit/9bd192562923351e62909c7a0662eeeb46453303), [`d339319`](https://github.com/rizom-ai/brains/commit/d339319dabea7f856b69c829e46d3937254880d3), [`ae06107`](https://github.com/rizom-ai/brains/commit/ae06107694a825378e23183c26261c91166edfdf), [`9636536`](https://github.com/rizom-ai/brains/commit/9636536389923425cbf6ee21c3063e35eed9b5e6), [`17507e8`](https://github.com/rizom-ai/brains/commit/17507e806efc5fde1c30496700de74b53575d350), [`fd2855e`](https://github.com/rizom-ai/brains/commit/fd2855ea09d880ebf4268ce6f9a53d4cb9289c07), [`b1263e7`](https://github.com/rizom-ai/brains/commit/b1263e72c9448cbff519732cf001a0cd1c2203ec), [`497fbc0`](https://github.com/rizom-ai/brains/commit/497fbc0f6d672e23afd5263a519c4e73a740c2c5)]:
  - @brains/contracts@0.2.0-alpha.314
  - @brains/job-queue@0.2.0-alpha.314
  - @brains/db@0.2.0-alpha.314
  - @brains/content-formatters@0.2.0-alpha.314
  - @brains/utils@0.2.0-alpha.314

## 0.2.0-alpha.313

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.313
  - @brains/contracts@0.2.0-alpha.313
  - @brains/db@0.2.0-alpha.313
  - @brains/utils@0.2.0-alpha.313
  - @brains/job-queue@0.2.0-alpha.313

## 0.2.0-alpha.312

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.312
  - @brains/contracts@0.2.0-alpha.312
  - @brains/db@0.2.0-alpha.312
  - @brains/utils@0.2.0-alpha.312
  - @brains/job-queue@0.2.0-alpha.312

## 0.2.0-alpha.311

### Patch Changes

- Updated dependencies [[`0b4d2bc`](https://github.com/rizom-ai/brains/commit/0b4d2bca39b83d60183c0040f63f4bb9c2f9d029)]:
  - @brains/utils@0.2.0-alpha.311
  - @brains/content-formatters@0.2.0-alpha.311
  - @brains/contracts@0.2.0-alpha.311
  - @brains/db@0.2.0-alpha.311
  - @brains/job-queue@0.2.0-alpha.311

## 0.2.0-alpha.310

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.310
  - @brains/contracts@0.2.0-alpha.310
  - @brains/db@0.2.0-alpha.310
  - @brains/utils@0.2.0-alpha.310
  - @brains/job-queue@0.2.0-alpha.310

## 0.2.0-alpha.309

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.309
  - @brains/contracts@0.2.0-alpha.309
  - @brains/db@0.2.0-alpha.309
  - @brains/utils@0.2.0-alpha.309
  - @brains/job-queue@0.2.0-alpha.309

## 0.2.0-alpha.308

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.308
  - @brains/contracts@0.2.0-alpha.308
  - @brains/db@0.2.0-alpha.308
  - @brains/utils@0.2.0-alpha.308
  - @brains/job-queue@0.2.0-alpha.308

## 0.2.0-alpha.307

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.307
  - @brains/contracts@0.2.0-alpha.307
  - @brains/db@0.2.0-alpha.307
  - @brains/utils@0.2.0-alpha.307
  - @brains/job-queue@0.2.0-alpha.307

## 0.2.0-alpha.306

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.306
  - @brains/contracts@0.2.0-alpha.306
  - @brains/db@0.2.0-alpha.306
  - @brains/utils@0.2.0-alpha.306
  - @brains/job-queue@0.2.0-alpha.306

## 0.2.0-alpha.305

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.305
  - @brains/contracts@0.2.0-alpha.305
  - @brains/db@0.2.0-alpha.305
  - @brains/utils@0.2.0-alpha.305
  - @brains/job-queue@0.2.0-alpha.305

## 0.2.0-alpha.304

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.304
  - @brains/contracts@0.2.0-alpha.304
  - @brains/db@0.2.0-alpha.304
  - @brains/utils@0.2.0-alpha.304
  - @brains/job-queue@0.2.0-alpha.304

## 0.2.0-alpha.303

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.303
  - @brains/contracts@0.2.0-alpha.303
  - @brains/db@0.2.0-alpha.303
  - @brains/utils@0.2.0-alpha.303
  - @brains/job-queue@0.2.0-alpha.303

## 0.2.0-alpha.302

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.302
  - @brains/contracts@0.2.0-alpha.302
  - @brains/db@0.2.0-alpha.302
  - @brains/utils@0.2.0-alpha.302
  - @brains/job-queue@0.2.0-alpha.302

## 0.2.0-alpha.301

### Patch Changes

- [`b2fd00c`](https://github.com/rizom-ai/brains/commit/b2fd00c1550e0b9a386484e07a53546106f793ce) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Narrow service dependencies to the members their consumers actually call, so a
  stand-in can be checked against them rather than asserted into place.

  Most of this is additive or loosening: a function that asked for a whole
  `IEntityService`, `IConversationService`, `IJobQueueService`, `PasskeyService`
  or `SimpleGit` now asks for the two or three methods it uses, which accepts
  strictly more than before. Several constructors dropped a lone overload that
  hid a `runtimeOptions` parameter their implementations already accepted, and a
  few internals became module-level exports.

  One change narrows rather than widens: `IRuntimeUploadsNamespace.scoped()`
  returns `ScopedRuntimeUploadStore` — the seven methods the store offers —
  instead of the concrete `RuntimeUploadStore` class. Code calling those methods
  is unaffected; code reaching into the class's private fields is not, which was
  the point.

  `shell/ai-evaluation` also drops an `eval` script that pointed at a directory
  with no eval config and so could never run. The canonical entry point,
  `cd packages/brain-cli && bun run eval`, is unchanged.

- Updated dependencies [[`b2fd00c`](https://github.com/rizom-ai/brains/commit/b2fd00c1550e0b9a386484e07a53546106f793ce)]:
  - @brains/job-queue@0.2.0-alpha.301
  - @brains/content-formatters@0.2.0-alpha.301
  - @brains/contracts@0.2.0-alpha.301
  - @brains/db@0.2.0-alpha.301
  - @brains/utils@0.2.0-alpha.301

## 0.2.0-alpha.300

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.300
  - @brains/contracts@0.2.0-alpha.300
  - @brains/db@0.2.0-alpha.300
  - @brains/utils@0.2.0-alpha.300
  - @brains/job-queue@0.2.0-alpha.300

## 0.2.0-alpha.299

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.299
  - @brains/contracts@0.2.0-alpha.299
  - @brains/db@0.2.0-alpha.299
  - @brains/utils@0.2.0-alpha.299
  - @brains/job-queue@0.2.0-alpha.299

## 0.2.0-alpha.298

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.298
  - @brains/contracts@0.2.0-alpha.298
  - @brains/db@0.2.0-alpha.298
  - @brains/utils@0.2.0-alpha.298
  - @brains/job-queue@0.2.0-alpha.298

## 0.2.0-alpha.297

### Patch Changes

- Updated dependencies [[`f6d93c7`](https://github.com/rizom-ai/brains/commit/f6d93c7aa49acccd691b049b090a7fdbbe7b6a1a)]:
  - @brains/contracts@0.2.0-alpha.297
  - @brains/content-formatters@0.2.0-alpha.297
  - @brains/job-queue@0.2.0-alpha.297
  - @brains/db@0.2.0-alpha.297
  - @brains/utils@0.2.0-alpha.297

## 0.2.0-alpha.296

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.296
  - @brains/contracts@0.2.0-alpha.296
  - @brains/db@0.2.0-alpha.296
  - @brains/utils@0.2.0-alpha.296
  - @brains/job-queue@0.2.0-alpha.296

## 0.2.0-alpha.295

### Patch Changes

- Updated dependencies [[`476dfe2`](https://github.com/rizom-ai/brains/commit/476dfe27107d5bf39008dd4eb2cfba86396270aa)]:
  - @brains/job-queue@0.2.0-alpha.295
  - @brains/content-formatters@0.2.0-alpha.295
  - @brains/contracts@0.2.0-alpha.295
  - @brains/db@0.2.0-alpha.295
  - @brains/utils@0.2.0-alpha.295

## 0.2.0-alpha.294

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.294
  - @brains/contracts@0.2.0-alpha.294
  - @brains/db@0.2.0-alpha.294
  - @brains/utils@0.2.0-alpha.294
  - @brains/job-queue@0.2.0-alpha.294

## 0.2.0-alpha.293

### Patch Changes

- Updated dependencies []:
  - @brains/job-queue@0.2.0-alpha.293
  - @brains/content-formatters@0.2.0-alpha.293
  - @brains/contracts@0.2.0-alpha.293
  - @brains/db@0.2.0-alpha.293
  - @brains/utils@0.2.0-alpha.293

## 0.2.0-alpha.292

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.292
  - @brains/contracts@0.2.0-alpha.292
  - @brains/db@0.2.0-alpha.292
  - @brains/utils@0.2.0-alpha.292
  - @brains/job-queue@0.2.0-alpha.292

## 0.2.0-alpha.291

### Patch Changes

- Updated dependencies [[`3ed9cfe`](https://github.com/rizom-ai/brains/commit/3ed9cfe0636ee55dac9bf74506d743a6a84eb6f8)]:
  - @brains/job-queue@0.2.0-alpha.291
  - @brains/content-formatters@0.2.0-alpha.291
  - @brains/contracts@0.2.0-alpha.291
  - @brains/db@0.2.0-alpha.291
  - @brains/utils@0.2.0-alpha.291

## 0.2.0-alpha.290

### Patch Changes

- Updated dependencies [[`878b6e2`](https://github.com/rizom-ai/brains/commit/878b6e227b26f3c59996a9042080c37598b5ffdf)]:
  - @brains/job-queue@0.2.0-alpha.290
  - @brains/content-formatters@0.2.0-alpha.290
  - @brains/contracts@0.2.0-alpha.290
  - @brains/db@0.2.0-alpha.290
  - @brains/utils@0.2.0-alpha.290

## 0.2.0-alpha.289

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.289
  - @brains/contracts@0.2.0-alpha.289
  - @brains/db@0.2.0-alpha.289
  - @brains/utils@0.2.0-alpha.289
  - @brains/job-queue@0.2.0-alpha.289

## 0.2.0-alpha.288

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.288
  - @brains/contracts@0.2.0-alpha.288
  - @brains/db@0.2.0-alpha.288
  - @brains/utils@0.2.0-alpha.288
  - @brains/job-queue@0.2.0-alpha.288

## 0.2.0-alpha.287

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.287
  - @brains/contracts@0.2.0-alpha.287
  - @brains/db@0.2.0-alpha.287
  - @brains/utils@0.2.0-alpha.287
  - @brains/job-queue@0.2.0-alpha.287

## 0.2.0-alpha.286

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.286
  - @brains/contracts@0.2.0-alpha.286
  - @brains/db@0.2.0-alpha.286
  - @brains/utils@0.2.0-alpha.286
  - @brains/job-queue@0.2.0-alpha.286

## 0.2.0-alpha.285

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.285
  - @brains/contracts@0.2.0-alpha.285
  - @brains/db@0.2.0-alpha.285
  - @brains/utils@0.2.0-alpha.285
  - @brains/job-queue@0.2.0-alpha.285

## 0.2.0-alpha.284

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.284
  - @brains/contracts@0.2.0-alpha.284
  - @brains/db@0.2.0-alpha.284
  - @brains/utils@0.2.0-alpha.284
  - @brains/job-queue@0.2.0-alpha.284

## 0.2.0-alpha.283

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.283
  - @brains/contracts@0.2.0-alpha.283
  - @brains/db@0.2.0-alpha.283
  - @brains/utils@0.2.0-alpha.283
  - @brains/job-queue@0.2.0-alpha.283

## 0.2.0-alpha.282

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.282
  - @brains/contracts@0.2.0-alpha.282
  - @brains/db@0.2.0-alpha.282
  - @brains/utils@0.2.0-alpha.282
  - @brains/job-queue@0.2.0-alpha.282

## 0.2.0-alpha.281

### Patch Changes

- [#114](https://github.com/rizom-ai/brains/pull/114) [`c6b44ae`](https://github.com/rizom-ai/brains/commit/c6b44ae420bc0c4c92c2081bfbc320c00987db79) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add migration-gated email thread ordinals with deterministic indexed ordering, concurrency-safe ingress assignment, directory round-trip preservation, and Inbox-only “message N in thread” rendering.

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.281
  - @brains/contracts@0.2.0-alpha.281
  - @brains/db@0.2.0-alpha.281
  - @brains/utils@0.2.0-alpha.281
  - @brains/job-queue@0.2.0-alpha.281

## 0.2.0-alpha.280

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.280
  - @brains/contracts@0.2.0-alpha.280
  - @brains/db@0.2.0-alpha.280
  - @brains/utils@0.2.0-alpha.280
  - @brains/job-queue@0.2.0-alpha.280

## 0.2.0-alpha.279

### Patch Changes

- [#111](https://github.com/rizom-ai/brains/pull/111) [`bd1eb47`](https://github.com/rizom-ai/brains/commit/bd1eb4768ee154570f5ba144f59a145c7f00aa51) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Harden provider boundaries and the entity round-trip against failures visible
  with live transports. Entity adapters strip the system-injected `visibility`
  frontmatter key before domain validation, so strict adapters accept their own
  exported files on re-import, and both directory-sync deletion paths treat a
  quarantined (`.invalid`) file as ours, not a user deletion — together these
  stop restricted entities from being quarantined and then destroyed moments
  after creation. Optional email transport settings and the notifications
  default recipient treat empty env interpolations as absent so inbound-only
  postures boot as documented. The email-triage classifier sends a flat wire
  schema (OpenAI strict structured outputs reject root-level unions) and maps it
  onto the unchanged domain decision union.
- Updated dependencies [[`bd1eb47`](https://github.com/rizom-ai/brains/commit/bd1eb4768ee154570f5ba144f59a145c7f00aa51)]:
  - @brains/contracts@0.2.0-alpha.279
  - @brains/content-formatters@0.2.0-alpha.279
  - @brains/job-queue@0.2.0-alpha.279
  - @brains/db@0.2.0-alpha.279
  - @brains/utils@0.2.0-alpha.279

## 0.2.0-alpha.278

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.278
  - @brains/contracts@0.2.0-alpha.278
  - @brains/db@0.2.0-alpha.278
  - @brains/utils@0.2.0-alpha.278
  - @brains/job-queue@0.2.0-alpha.278

## 0.2.0-alpha.277

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.277
  - @brains/contracts@0.2.0-alpha.277
  - @brains/db@0.2.0-alpha.277
  - @brains/utils@0.2.0-alpha.277
  - @brains/job-queue@0.2.0-alpha.277

## 0.2.0-alpha.276

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.276
  - @brains/contracts@0.2.0-alpha.276
  - @brains/db@0.2.0-alpha.276
  - @brains/utils@0.2.0-alpha.276
  - @brains/job-queue@0.2.0-alpha.276

## 0.2.0-alpha.275

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.275
  - @brains/contracts@0.2.0-alpha.275
  - @brains/db@0.2.0-alpha.275
  - @brains/utils@0.2.0-alpha.275
  - @brains/job-queue@0.2.0-alpha.275

## 0.2.0-alpha.274

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.274
  - @brains/contracts@0.2.0-alpha.274
  - @brains/db@0.2.0-alpha.274
  - @brains/utils@0.2.0-alpha.274
  - @brains/job-queue@0.2.0-alpha.274

## 0.2.0-alpha.273

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.273
  - @brains/contracts@0.2.0-alpha.273
  - @brains/db@0.2.0-alpha.273
  - @brains/utils@0.2.0-alpha.273
  - @brains/job-queue@0.2.0-alpha.273

## 0.2.0-alpha.272

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.272
  - @brains/contracts@0.2.0-alpha.272
  - @brains/db@0.2.0-alpha.272
  - @brains/utils@0.2.0-alpha.272
  - @brains/job-queue@0.2.0-alpha.272

## 0.2.0-alpha.271

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.271
  - @brains/contracts@0.2.0-alpha.271
  - @brains/db@0.2.0-alpha.271
  - @brains/utils@0.2.0-alpha.271
  - @brains/job-queue@0.2.0-alpha.271

## 0.2.0-alpha.270

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.270
  - @brains/contracts@0.2.0-alpha.270
  - @brains/db@0.2.0-alpha.270
  - @brains/utils@0.2.0-alpha.270
  - @brains/job-queue@0.2.0-alpha.270

## 0.2.0-alpha.269

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.269
  - @brains/contracts@0.2.0-alpha.269
  - @brains/db@0.2.0-alpha.269
  - @brains/utils@0.2.0-alpha.269
  - @brains/job-queue@0.2.0-alpha.269

## 0.2.0-alpha.268

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.268
  - @brains/contracts@0.2.0-alpha.268
  - @brains/db@0.2.0-alpha.268
  - @brains/utils@0.2.0-alpha.268
  - @brains/job-queue@0.2.0-alpha.268

## 0.2.0-alpha.267

### Patch Changes

- Updated dependencies []:
  - @brains/job-queue@0.2.0-alpha.267
  - @brains/content-formatters@0.2.0-alpha.267
  - @brains/contracts@0.2.0-alpha.267
  - @brains/db@0.2.0-alpha.267
  - @brains/utils@0.2.0-alpha.267

## 0.2.0-alpha.266

### Patch Changes

- [`e70ab12`](https://github.com/rizom-ai/brains/commit/e70ab12745c6cf757f685389f4cd6de8991de95f) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Behavior-preserving quality refactors: shared SerialQueue/KeyedSerialQueue primitive in @brains/utils replacing five hand-rolled promise-tail mutexes; directory-sync stress system split into command runner, git checkout, and health monitor modules; job-queue worker heartbeat/deadline/error-callback dedup and table-generic schema column helpers; consolidated pilot starter staleness detection; single-pass HTTP route registry views; projection wave planning simplification with indexed graph edges.

- Updated dependencies [[`e70ab12`](https://github.com/rizom-ai/brains/commit/e70ab12745c6cf757f685389f4cd6de8991de95f)]:
  - @brains/utils@0.2.0-alpha.266
  - @brains/job-queue@0.2.0-alpha.266
  - @brains/content-formatters@0.2.0-alpha.266
  - @brains/contracts@0.2.0-alpha.266
  - @brains/db@0.2.0-alpha.266

## 0.2.0-alpha.265

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.265
  - @brains/contracts@0.2.0-alpha.265
  - @brains/db@0.2.0-alpha.265
  - @brains/utils@0.2.0-alpha.265
  - @brains/job-queue@0.2.0-alpha.265

## 0.2.0-alpha.264

### Patch Changes

- Updated dependencies [[`f096118`](https://github.com/rizom-ai/brains/commit/f096118a902af6921546c748f8418964135d3645)]:
  - @brains/job-queue@0.2.0-alpha.264
  - @brains/content-formatters@0.2.0-alpha.264
  - @brains/contracts@0.2.0-alpha.264
  - @brains/db@0.2.0-alpha.264
  - @brains/utils@0.2.0-alpha.264

## 0.2.0-alpha.263

### Patch Changes

- Updated dependencies [[`cfbec3b`](https://github.com/rizom-ai/brains/commit/cfbec3b4dcafc5d67f7f905d2c4fd3bf082df600)]:
  - @brains/job-queue@0.2.0-alpha.263
  - @brains/content-formatters@0.2.0-alpha.263
  - @brains/contracts@0.2.0-alpha.263
  - @brains/db@0.2.0-alpha.263
  - @brains/utils@0.2.0-alpha.263

## 0.2.0-alpha.262

### Patch Changes

- Updated dependencies [[`3c4ac3a`](https://github.com/rizom-ai/brains/commit/3c4ac3afd69e300ac1bb1aeebe25210fe87255c9)]:
  - @brains/job-queue@0.2.0-alpha.262
  - @brains/content-formatters@0.2.0-alpha.262
  - @brains/contracts@0.2.0-alpha.262
  - @brains/db@0.2.0-alpha.262
  - @brains/utils@0.2.0-alpha.262

## 0.2.0-alpha.261

### Patch Changes

- Updated dependencies [[`58b614a`](https://github.com/rizom-ai/brains/commit/58b614a7f0dfc47b80ebaa63bc337bc9eef20676)]:
  - @brains/job-queue@0.2.0-alpha.261
  - @brains/content-formatters@0.2.0-alpha.261
  - @brains/contracts@0.2.0-alpha.261
  - @brains/db@0.2.0-alpha.261
  - @brains/utils@0.2.0-alpha.261

## 0.2.0-alpha.260

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.260
  - @brains/contracts@0.2.0-alpha.260
  - @brains/db@0.2.0-alpha.260
  - @brains/utils@0.2.0-alpha.260
  - @brains/job-queue@0.2.0-alpha.260

## 0.2.0-alpha.259

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.259
  - @brains/contracts@0.2.0-alpha.259
  - @brains/db@0.2.0-alpha.259
  - @brains/utils@0.2.0-alpha.259
  - @brains/job-queue@0.2.0-alpha.259

## 0.2.0-alpha.258

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.258
  - @brains/contracts@0.2.0-alpha.258
  - @brains/db@0.2.0-alpha.258
  - @brains/utils@0.2.0-alpha.258
  - @brains/job-queue@0.2.0-alpha.258

## 0.2.0-alpha.257

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.257
  - @brains/contracts@0.2.0-alpha.257
  - @brains/db@0.2.0-alpha.257
  - @brains/utils@0.2.0-alpha.257
  - @brains/job-queue@0.2.0-alpha.257

## 0.2.0-alpha.256

### Patch Changes

- Updated dependencies [[`b155d93`](https://github.com/rizom-ai/brains/commit/b155d938c240bcc9500c2395f11763ab49a017c9), [`1e45eca`](https://github.com/rizom-ai/brains/commit/1e45ecaaed5351964cbf8a0754a301507b15c298), [`b155d93`](https://github.com/rizom-ai/brains/commit/b155d938c240bcc9500c2395f11763ab49a017c9), [`b155d93`](https://github.com/rizom-ai/brains/commit/b155d938c240bcc9500c2395f11763ab49a017c9), [`b155d93`](https://github.com/rizom-ai/brains/commit/b155d938c240bcc9500c2395f11763ab49a017c9)]:
  - @brains/job-queue@0.2.0-alpha.256
  - @brains/utils@0.2.0-alpha.256
  - @brains/content-formatters@0.2.0-alpha.256
  - @brains/contracts@0.2.0-alpha.256
  - @brains/db@0.2.0-alpha.256

## 0.2.0-alpha.255

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.255
  - @brains/contracts@0.2.0-alpha.255
  - @brains/db@0.2.0-alpha.255
  - @brains/utils@0.2.0-alpha.255
  - @brains/job-queue@0.2.0-alpha.255

## 0.2.0-alpha.254

### Patch Changes

- [`a7e1a8f`](https://github.com/rizom-ai/brains/commit/a7e1a8f9d467ad7d04aafa5c49b50aa4cae2ca99) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Stop silently publishing restricted entities when replacement content omits `visibility`.

  `extractVisibilityFromMarkdown` used to collapse "the file declares no visibility" into `"public"`. Because export deliberately omits the key for public entities, absence is the ordinary shape of content rather than a demotion request — so any write path that merged parsed markdown over an existing entity would reset a restricted entity to public. It now returns `undefined` when the key is absent, and `deserializeEntity` leaves `visibility` unset in that case.

  Directory-sync import and `system_update` content replacement both keep the stored visibility when the file declares none. Moving an entity between tiers now requires an explicit `visibility:` value in frontmatter; entities created from markdown with no visibility still default to public.

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.254
  - @brains/contracts@0.2.0-alpha.254
  - @brains/db@0.2.0-alpha.254
  - @brains/utils@0.2.0-alpha.254
  - @brains/job-queue@0.2.0-alpha.254

## 0.2.0-alpha.253

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.253
  - @brains/contracts@0.2.0-alpha.253
  - @brains/db@0.2.0-alpha.253
  - @brains/utils@0.2.0-alpha.253
  - @brains/job-queue@0.2.0-alpha.253

## 0.2.0-alpha.252

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.252
  - @brains/contracts@0.2.0-alpha.252
  - @brains/db@0.2.0-alpha.252
  - @brains/utils@0.2.0-alpha.252
  - @brains/job-queue@0.2.0-alpha.252

## 0.2.0-alpha.251

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.251
  - @brains/contracts@0.2.0-alpha.251
  - @brains/db@0.2.0-alpha.251
  - @brains/utils@0.2.0-alpha.251
  - @brains/job-queue@0.2.0-alpha.251

## 0.2.0-alpha.250

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.250
  - @brains/contracts@0.2.0-alpha.250
  - @brains/db@0.2.0-alpha.250
  - @brains/utils@0.2.0-alpha.250
  - @brains/job-queue@0.2.0-alpha.250

## 0.2.0-alpha.249

### Patch Changes

- Updated dependencies [[`84dca8c`](https://github.com/rizom-ai/brains/commit/84dca8c9ddf83fcf01784f54da479e2229eba09c)]:
  - @brains/contracts@0.2.0-alpha.249
  - @brains/content-formatters@0.2.0-alpha.249
  - @brains/job-queue@0.2.0-alpha.249
  - @brains/db@0.2.0-alpha.249
  - @brains/utils@0.2.0-alpha.249

## 0.2.0-alpha.248

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.248
  - @brains/contracts@0.2.0-alpha.248
  - @brains/db@0.2.0-alpha.248
  - @brains/utils@0.2.0-alpha.248
  - @brains/job-queue@0.2.0-alpha.248

## 0.2.0-alpha.247

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.247
  - @brains/contracts@0.2.0-alpha.247
  - @brains/db@0.2.0-alpha.247
  - @brains/utils@0.2.0-alpha.247
  - @brains/job-queue@0.2.0-alpha.247

## 0.2.0-alpha.246

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.246
  - @brains/contracts@0.2.0-alpha.246
  - @brains/db@0.2.0-alpha.246
  - @brains/utils@0.2.0-alpha.246
  - @brains/job-queue@0.2.0-alpha.246

## 0.2.0-alpha.245

### Patch Changes

- Updated dependencies [[`e2fa886`](https://github.com/rizom-ai/brains/commit/e2fa886134594d834582c5b55704e893fcb0988a)]:
  - @brains/contracts@0.2.0-alpha.245
  - @brains/content-formatters@0.2.0-alpha.245
  - @brains/job-queue@0.2.0-alpha.245
  - @brains/db@0.2.0-alpha.245
  - @brains/utils@0.2.0-alpha.245

## 0.2.0-alpha.244

### Patch Changes

- Updated dependencies []:
  - @brains/job-queue@0.2.0-alpha.244
  - @brains/content-formatters@0.2.0-alpha.244
  - @brains/contracts@0.2.0-alpha.244
  - @brains/db@0.2.0-alpha.244
  - @brains/utils@0.2.0-alpha.244

## 0.2.0-alpha.243

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.243
  - @brains/contracts@0.2.0-alpha.243
  - @brains/db@0.2.0-alpha.243
  - @brains/utils@0.2.0-alpha.243
  - @brains/job-queue@0.2.0-alpha.243

## 0.2.0-alpha.242

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.242
  - @brains/contracts@0.2.0-alpha.242
  - @brains/db@0.2.0-alpha.242
  - @brains/utils@0.2.0-alpha.242
  - @brains/job-queue@0.2.0-alpha.242

## 0.2.0-alpha.241

### Patch Changes

- Updated dependencies [[`7f5c45f`](https://github.com/rizom-ai/brains/commit/7f5c45f4cac4556fdd2abcb939b48f1a76adbe62)]:
  - @brains/contracts@0.2.0-alpha.241
  - @brains/content-formatters@0.2.0-alpha.241
  - @brains/job-queue@0.2.0-alpha.241
  - @brains/db@0.2.0-alpha.241
  - @brains/utils@0.2.0-alpha.241

## 0.2.0-alpha.240

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.240
  - @brains/contracts@0.2.0-alpha.240
  - @brains/utils@0.2.0-alpha.240
  - @brains/job-queue@0.2.0-alpha.240

## 0.2.0-alpha.239

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.239
  - @brains/contracts@0.2.0-alpha.239
  - @brains/utils@0.2.0-alpha.239
  - @brains/job-queue@0.2.0-alpha.239

## 0.2.0-alpha.238

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.238
  - @brains/contracts@0.2.0-alpha.238
  - @brains/utils@0.2.0-alpha.238
  - @brains/job-queue@0.2.0-alpha.238

## 0.2.0-alpha.237

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.237
  - @brains/contracts@0.2.0-alpha.237
  - @brains/utils@0.2.0-alpha.237
  - @brains/job-queue@0.2.0-alpha.237

## 0.2.0-alpha.236

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.236
  - @brains/contracts@0.2.0-alpha.236
  - @brains/utils@0.2.0-alpha.236
  - @brains/job-queue@0.2.0-alpha.236

## 0.2.0-alpha.235

### Patch Changes

- Updated dependencies [[`31e732a`](https://github.com/rizom-ai/brains/commit/31e732a79a394a4e385ce7b25015c3daa8bf0afd)]:
  - @brains/contracts@0.2.0-alpha.235
  - @brains/content-formatters@0.2.0-alpha.235
  - @brains/job-queue@0.2.0-alpha.235
  - @brains/utils@0.2.0-alpha.235

## 0.2.0-alpha.234

### Patch Changes

- [#72](https://github.com/rizom-ai/brains/pull/72) [`afa5cf4`](https://github.com/rizom-ai/brains/commit/afa5cf4cbdf75400b180d4bb89ed46dd4e6097cc) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Allow active Trusted principals to use the first-party CMS with principal-scoped reads, server-derived capabilities, policy-enforced writes, uploads, assists, and workspaces, authenticated actor attribution, and visibility-safe publication views while preserving Admin-only operational boundaries.

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.234
  - @brains/contracts@0.2.0-alpha.234
  - @brains/utils@0.2.0-alpha.234
  - @brains/job-queue@0.2.0-alpha.234

## 0.2.0-alpha.233

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.233
  - @brains/contracts@0.2.0-alpha.233
  - @brains/utils@0.2.0-alpha.233
  - @brains/job-queue@0.2.0-alpha.233

## 0.2.0-alpha.232

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.232
  - @brains/contracts@0.2.0-alpha.232
  - @brains/utils@0.2.0-alpha.232
  - @brains/job-queue@0.2.0-alpha.232

## 0.2.0-alpha.231

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.231
  - @brains/contracts@0.2.0-alpha.231
  - @brains/utils@0.2.0-alpha.231
  - @brains/job-queue@0.2.0-alpha.231

## 0.2.0-alpha.230

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.230
  - @brains/contracts@0.2.0-alpha.230
  - @brains/utils@0.2.0-alpha.230
  - @brains/job-queue@0.2.0-alpha.230

## 0.2.0-alpha.229

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.229
  - @brains/contracts@0.2.0-alpha.229
  - @brains/utils@0.2.0-alpha.229
  - @brains/job-queue@0.2.0-alpha.229

## 0.2.0-alpha.228

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.228
  - @brains/contracts@0.2.0-alpha.228
  - @brains/utils@0.2.0-alpha.228
  - @brains/job-queue@0.2.0-alpha.228

## 0.2.0-alpha.227

### Minor Changes

- [`500a6dc`](https://github.com/rizom-ai/brains/commit/500a6dc284a590e1e9bb6af9fa0995332eeb8c58) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Replace ambiguous flattened actor identifiers with a discriminated `ActorRef` model for authenticated users, opaque external identities, agents, and services. Require `ActorRef` through tool execution, MCP routing, AI call options, create interceptors, tool events, and job provenance; remove flattened `userId` and `canonicalId` tool-context fields rather than deprecating them. Jobs retain every requester as `requestedByActor` and project `requestedByUserId` only through the centralized authenticated-user policy. New messages and durable memory use the new model, while legacy persisted actor metadata is normalized at read boundaries.

### Patch Changes

- Updated dependencies [[`500a6dc`](https://github.com/rizom-ai/brains/commit/500a6dc284a590e1e9bb6af9fa0995332eeb8c58), [`f7b3500`](https://github.com/rizom-ai/brains/commit/f7b350042c5bbcd6c5a43016d25e95e35ea3bfed), [`fa8e4eb`](https://github.com/rizom-ai/brains/commit/fa8e4eb3a237aaec54eeeb815f68e792d3a1715b), [`5c1bed1`](https://github.com/rizom-ai/brains/commit/5c1bed1134f92701f4ead9b25a6f432cd208ac29)]:
  - @brains/contracts@0.2.0-alpha.227
  - @brains/job-queue@0.2.0-alpha.227
  - @brains/utils@0.2.0-alpha.227
  - @brains/content-formatters@0.2.0-alpha.227

## 0.2.0-alpha.226

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.226
  - @brains/contracts@0.2.0-alpha.226
  - @brains/utils@0.2.0-alpha.226
  - @brains/job-queue@0.2.0-alpha.226

## 0.2.0-alpha.225

### Patch Changes

- [`b0001fb`](https://github.com/rizom-ai/brains/commit/b0001fb102c030855586d92c4abef67004ae7987) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Move optional semantic profile kind selection into `brain.yaml`, derive a closed structural category through an app-scoped finalized registry, validate profile persistence with the selected kind schema, and publish the new `{ kind, category }` A2A and ATProto card contract.

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.225
  - @brains/contracts@0.2.0-alpha.225
  - @brains/utils@0.2.0-alpha.225
  - @brains/job-queue@0.2.0-alpha.225

## 0.2.0-alpha.224

### Patch Changes

- Updated dependencies [[`b7c5df6`](https://github.com/rizom-ai/brains/commit/b7c5df61ebe0aa44f6b786695f16daa7ee151e61)]:
  - @brains/utils@0.2.0-alpha.224
  - @brains/content-formatters@0.2.0-alpha.224
  - @brains/contracts@0.2.0-alpha.224
  - @brains/job-queue@0.2.0-alpha.224

## 0.2.0-alpha.223

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.223
  - @brains/contracts@0.2.0-alpha.223
  - @brains/utils@0.2.0-alpha.223
  - @brains/job-queue@0.2.0-alpha.223

## 0.2.0-alpha.222

### Patch Changes

- Updated dependencies [[`4943d79`](https://github.com/rizom-ai/brains/commit/4943d79ecf4abefd4cf79a38a526e203ea32064a)]:
  - @brains/contracts@0.2.0-alpha.222
  - @brains/content-formatters@0.2.0-alpha.222
  - @brains/job-queue@0.2.0-alpha.222
  - @brains/utils@0.2.0-alpha.222

## 0.2.0-alpha.221

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.221
  - @brains/contracts@0.2.0-alpha.221
  - @brains/utils@0.2.0-alpha.221
  - @brains/job-queue@0.2.0-alpha.221

## 0.2.0-alpha.220

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.220
  - @brains/contracts@0.2.0-alpha.220
  - @brains/utils@0.2.0-alpha.220
  - @brains/job-queue@0.2.0-alpha.220

## 0.2.0-alpha.219

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.219
  - @brains/contracts@0.2.0-alpha.219
  - @brains/utils@0.2.0-alpha.219
  - @brains/job-queue@0.2.0-alpha.219

## 0.2.0-alpha.218

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.218
  - @brains/contracts@0.2.0-alpha.218
  - @brains/utils@0.2.0-alpha.218
  - @brains/job-queue@0.2.0-alpha.218

## 0.2.0-alpha.217

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.217
  - @brains/contracts@0.2.0-alpha.217
  - @brains/utils@0.2.0-alpha.217
  - @brains/job-queue@0.2.0-alpha.217

## 0.2.0-alpha.216

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.216
  - @brains/contracts@0.2.0-alpha.216
  - @brains/utils@0.2.0-alpha.216
  - @brains/job-queue@0.2.0-alpha.216

## 0.2.0-alpha.215

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.215
  - @brains/contracts@0.2.0-alpha.215
  - @brains/utils@0.2.0-alpha.215
  - @brains/job-queue@0.2.0-alpha.215

## 0.2.0-alpha.214

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.214
  - @brains/contracts@0.2.0-alpha.214
  - @brains/utils@0.2.0-alpha.214
  - @brains/job-queue@0.2.0-alpha.214

## 0.2.0-alpha.213

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.213
  - @brains/contracts@0.2.0-alpha.213
  - @brains/utils@0.2.0-alpha.213
  - @brains/job-queue@0.2.0-alpha.213

## 0.2.0-alpha.212

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.212
  - @brains/contracts@0.2.0-alpha.212
  - @brains/utils@0.2.0-alpha.212
  - @brains/job-queue@0.2.0-alpha.212

## 0.2.0-alpha.211

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.211
  - @brains/contracts@0.2.0-alpha.211
  - @brains/utils@0.2.0-alpha.211
  - @brains/job-queue@0.2.0-alpha.211

## 0.2.0-alpha.210

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.210
  - @brains/contracts@0.2.0-alpha.210
  - @brains/utils@0.2.0-alpha.210
  - @brains/job-queue@0.2.0-alpha.210

## 0.2.0-alpha.209

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.209
  - @brains/contracts@0.2.0-alpha.209
  - @brains/utils@0.2.0-alpha.209
  - @brains/job-queue@0.2.0-alpha.209

## 0.2.0-alpha.208

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.208
  - @brains/contracts@0.2.0-alpha.208
  - @brains/utils@0.2.0-alpha.208
  - @brains/job-queue@0.2.0-alpha.208

## 0.2.0-alpha.207

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.207
  - @brains/contracts@0.2.0-alpha.207
  - @brains/utils@0.2.0-alpha.207
  - @brains/job-queue@0.2.0-alpha.207

## 0.2.0-alpha.206

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.206
  - @brains/contracts@0.2.0-alpha.206
  - @brains/utils@0.2.0-alpha.206
  - @brains/job-queue@0.2.0-alpha.206

## 0.2.0-alpha.205

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.205
  - @brains/contracts@0.2.0-alpha.205
  - @brains/utils@0.2.0-alpha.205
  - @brains/job-queue@0.2.0-alpha.205

## 0.2.0-alpha.204

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.204
  - @brains/contracts@0.2.0-alpha.204
  - @brains/utils@0.2.0-alpha.204
  - @brains/job-queue@0.2.0-alpha.204

## 0.2.0-alpha.203

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.203
  - @brains/contracts@0.2.0-alpha.203
  - @brains/utils@0.2.0-alpha.203
  - @brains/job-queue@0.2.0-alpha.203

## 0.2.0-alpha.202

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.202
  - @brains/contracts@0.2.0-alpha.202
  - @brains/utils@0.2.0-alpha.202
  - @brains/job-queue@0.2.0-alpha.202

## 0.2.0-alpha.201

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.201
  - @brains/contracts@0.2.0-alpha.201
  - @brains/utils@0.2.0-alpha.201
  - @brains/job-queue@0.2.0-alpha.201

## 0.2.0-alpha.200

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.200
  - @brains/contracts@0.2.0-alpha.200
  - @brains/utils@0.2.0-alpha.200
  - @brains/job-queue@0.2.0-alpha.200

## 0.2.0-alpha.199

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.199
  - @brains/contracts@0.2.0-alpha.199
  - @brains/utils@0.2.0-alpha.199
  - @brains/job-queue@0.2.0-alpha.199

## 0.2.0-alpha.198

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.198
  - @brains/contracts@0.2.0-alpha.198
  - @brains/utils@0.2.0-alpha.198
  - @brains/job-queue@0.2.0-alpha.198

## 0.2.0-alpha.197

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.197
  - @brains/contracts@0.2.0-alpha.197
  - @brains/utils@0.2.0-alpha.197
  - @brains/job-queue@0.2.0-alpha.197

## 0.2.0-alpha.196

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.196
  - @brains/contracts@0.2.0-alpha.196
  - @brains/utils@0.2.0-alpha.196
  - @brains/job-queue@0.2.0-alpha.196

## 0.2.0-alpha.195

### Patch Changes

- Updated dependencies [[`1ece871`](https://github.com/rizom-ai/brains/commit/1ece871c78c950ff91033cb62e34fe89987cfd2c)]:
  - @brains/job-queue@0.2.0-alpha.195
  - @brains/content-formatters@0.2.0-alpha.195
  - @brains/contracts@0.2.0-alpha.195
  - @brains/utils@0.2.0-alpha.195

## 0.2.0-alpha.194

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.194
  - @brains/contracts@0.2.0-alpha.194
  - @brains/utils@0.2.0-alpha.194
  - @brains/job-queue@0.2.0-alpha.194

## 0.2.0-alpha.193

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.193
  - @brains/contracts@0.2.0-alpha.193
  - @brains/utils@0.2.0-alpha.193
  - @brains/job-queue@0.2.0-alpha.193

## 0.2.0-alpha.192

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.192
  - @brains/contracts@0.2.0-alpha.192
  - @brains/utils@0.2.0-alpha.192
  - @brains/job-queue@0.2.0-alpha.192

## 0.2.0-alpha.191

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.191
  - @brains/contracts@0.2.0-alpha.191
  - @brains/utils@0.2.0-alpha.191
  - @brains/job-queue@0.2.0-alpha.191

## 0.2.0-alpha.190

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.190
  - @brains/contracts@0.2.0-alpha.190
  - @brains/utils@0.2.0-alpha.190
  - @brains/job-queue@0.2.0-alpha.190

## 0.2.0-alpha.189

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.189
  - @brains/contracts@0.2.0-alpha.189
  - @brains/utils@0.2.0-alpha.189
  - @brains/job-queue@0.2.0-alpha.189

## 0.2.0-alpha.188

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.188
  - @brains/contracts@0.2.0-alpha.188
  - @brains/utils@0.2.0-alpha.188
  - @brains/job-queue@0.2.0-alpha.188

## 0.2.0-alpha.187

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.187
  - @brains/contracts@0.2.0-alpha.187
  - @brains/utils@0.2.0-alpha.187
  - @brains/job-queue@0.2.0-alpha.187

## 0.2.0-alpha.186

### Patch Changes

- [`143788b`](https://github.com/rizom-ai/brains/commit/143788beb9544649f3d1bac16bcea605c36cd94a) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Preserve user edits made while markdown uploads are still importing, and guide Rover to update the imported note instead of creating duplicate copies.

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.186
  - @brains/contracts@0.2.0-alpha.186
  - @brains/utils@0.2.0-alpha.186
  - @brains/job-queue@0.2.0-alpha.186

## 0.2.0-alpha.185

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.185
  - @brains/contracts@0.2.0-alpha.185
  - @brains/utils@0.2.0-alpha.185
  - @brains/job-queue@0.2.0-alpha.185

## 0.2.0-alpha.184

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.184
  - @brains/contracts@0.2.0-alpha.184
  - @brains/utils@0.2.0-alpha.184
  - @brains/job-queue@0.2.0-alpha.184

## 0.2.0-alpha.183

### Patch Changes

- [`197cc09`](https://github.com/rizom-ai/brains/commit/197cc0988a47f80e3e21b5f4adf034003ea3527e) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Roll back recurring-check daemon/job registrations and entity embedding handlers when shell construction fails, while preserving normal shutdown order and exact-once cleanup.

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.183
  - @brains/contracts@0.2.0-alpha.183
  - @brains/utils@0.2.0-alpha.183
  - @brains/job-queue@0.2.0-alpha.183

## 0.2.0-alpha.182

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.182
  - @brains/contracts@0.2.0-alpha.182
  - @brains/utils@0.2.0-alpha.182
  - @brains/job-queue@0.2.0-alpha.182

## 0.2.0-alpha.181

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.181
  - @brains/contracts@0.2.0-alpha.181
  - @brains/utils@0.2.0-alpha.181
  - @brains/job-queue@0.2.0-alpha.181

## 0.2.0-alpha.180

### Patch Changes

- [`3a7bb4a`](https://github.com/rizom-ai/brains/commit/3a7bb4a6bce7789d4bf82e151aee1e35c66ac184) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Own entity-service acquisition and both entity databases through a private package Effect Layer, with transactional construction cleanup and original shell acquisition errors preserved.

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.180
  - @brains/contracts@0.2.0-alpha.180
  - @brains/utils@0.2.0-alpha.180
  - @brains/job-queue@0.2.0-alpha.180

## 0.2.0-alpha.179

### Patch Changes

- [`31866d8`](https://github.com/rizom-ai/brains/commit/31866d8598f83241217b9281419f36b67e9c1970) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Construct each shell from fresh service and initializer instances without resetting process-global singletons, honor entity service/registry overrides, and keep site-builder profile access bound to its owning shell.

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.179
  - @brains/contracts@0.2.0-alpha.179
  - @brains/utils@0.2.0-alpha.179
  - @brains/job-queue@0.2.0-alpha.179

## 0.2.0-alpha.178

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.178
  - @brains/contracts@0.2.0-alpha.178
  - @brains/effect-runtime@0.2.0-alpha.178
  - @brains/utils@0.2.0-alpha.178
  - @brains/job-queue@0.2.0-alpha.178

## 0.2.0-alpha.177

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.177
  - @brains/contracts@0.2.0-alpha.177
  - @brains/effect-runtime@0.2.0-alpha.177
  - @brains/utils@0.2.0-alpha.177
  - @brains/job-queue@0.2.0-alpha.177

## 0.2.0-alpha.176

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.176
  - @brains/contracts@0.2.0-alpha.176
  - @brains/effect-runtime@0.2.0-alpha.176
  - @brains/utils@0.2.0-alpha.176
  - @brains/job-queue@0.2.0-alpha.176

## 0.2.0-alpha.175

### Patch Changes

- Updated dependencies [[`b148151`](https://github.com/rizom-ai/brains/commit/b148151a76a1e7cab2030f0a9916375de40b74d1)]:
  - @brains/job-queue@0.2.0-alpha.175
  - @brains/content-formatters@0.2.0-alpha.175
  - @brains/contracts@0.2.0-alpha.175
  - @brains/effect-runtime@0.2.0-alpha.175
  - @brains/utils@0.2.0-alpha.175

## 0.2.0-alpha.174

### Patch Changes

- [`eaf9f49`](https://github.com/rizom-ai/brains/commit/eaf9f490ca36f74535fd56b0f549f49de899defe) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Let entity adapters declare their own publish gate for `publishedOnly` queries. What "published" means belongs to the entity type: an adapter may declare `publishedStatuses` (exact — no status means not published), and query building consults it instead of the shell hardcoding every plugin's lifecycle vocabulary. The agent adapter declares `["approved"]` — approval is the directory's publish gate — fixing the production-only 404 where an approved agent appeared in the directory list but its detail route was never emitted (production builds only whitelisted `published`/`active`/no-status). Non-declaring types keep the default semantics unchanged.

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.174
  - @brains/contracts@0.2.0-alpha.174
  - @brains/effect-runtime@0.2.0-alpha.174
  - @brains/utils@0.2.0-alpha.174
  - @brains/job-queue@0.2.0-alpha.174

## 0.2.0-alpha.173

### Patch Changes

- [#56](https://github.com/rizom-ai/brains/pull/56) [`8427031`](https://github.com/rizom-ai/brains/commit/84270311c343964449d96c4cd60e4066daac4aef) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Harden shell lifecycle ownership with a centralized Effect boundary, scoped job-service layers, supervised fibers, deterministic schedules, transactional startup rollback, terminal plugin teardown, graceful job draining, daemon rollback, and end-to-end `AbortSignal` cancellation for AI requests and agent turns. Build public package subpaths with shared chunks to avoid duplicating their runtime code.

- Updated dependencies [[`8427031`](https://github.com/rizom-ai/brains/commit/84270311c343964449d96c4cd60e4066daac4aef)]:
  - @brains/effect-runtime@0.2.0-alpha.173
  - @brains/job-queue@0.2.0-alpha.173
  - @brains/content-formatters@0.2.0-alpha.173
  - @brains/contracts@0.2.0-alpha.173
  - @brains/utils@0.2.0-alpha.173

## 0.2.0-alpha.172

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.172
  - @brains/contracts@0.2.0-alpha.172
  - @brains/utils@0.2.0-alpha.172
  - @brains/job-queue@0.2.0-alpha.172

## 0.2.0-alpha.171

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.171
  - @brains/contracts@0.2.0-alpha.171
  - @brains/utils@0.2.0-alpha.171
  - @brains/job-queue@0.2.0-alpha.171

## 0.2.0-alpha.170

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.170
  - @brains/contracts@0.2.0-alpha.170
  - @brains/utils@0.2.0-alpha.170
  - @brains/job-queue@0.2.0-alpha.170

## 0.2.0-alpha.169

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.169
  - @brains/contracts@0.2.0-alpha.169
  - @brains/utils@0.2.0-alpha.169
  - @brains/job-queue@0.2.0-alpha.169

## 0.2.0-alpha.168

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.168
  - @brains/contracts@0.2.0-alpha.168
  - @brains/utils@0.2.0-alpha.168
  - @brains/job-queue@0.2.0-alpha.168

## 0.2.0-alpha.167

### Patch Changes

- Updated dependencies []:
  - @brains/job-queue@0.2.0-alpha.167
  - @brains/content-formatters@0.2.0-alpha.167
  - @brains/contracts@0.2.0-alpha.167
  - @brains/utils@0.2.0-alpha.167

## 0.2.0-alpha.166

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.166
  - @brains/contracts@0.2.0-alpha.166
  - @brains/utils@0.2.0-alpha.166
  - @brains/job-queue@0.2.0-alpha.166

## 0.2.0-alpha.165

### Patch Changes

- Updated dependencies []:
  - @brains/job-queue@0.2.0-alpha.165
  - @brains/content-formatters@0.2.0-alpha.165
  - @brains/contracts@0.2.0-alpha.165
  - @brains/utils@0.2.0-alpha.165

## 0.2.0-alpha.164

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.164
  - @brains/contracts@0.2.0-alpha.164
  - @brains/utils@0.2.0-alpha.164
  - @brains/job-queue@0.2.0-alpha.164

## 0.2.0-alpha.163

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.163
  - @brains/contracts@0.2.0-alpha.163
  - @brains/utils@0.2.0-alpha.163
  - @brains/job-queue@0.2.0-alpha.163

## 0.2.0-alpha.162

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.162
  - @brains/contracts@0.2.0-alpha.162
  - @brains/utils@0.2.0-alpha.162
  - @brains/job-queue@0.2.0-alpha.162

## 0.2.0-alpha.161

### Patch Changes

- [`61c6862`](https://github.com/rizom-ai/brains/commit/61c68624c0ae21f9d00d307db02ce5a1439d2765) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Expose a visibility-scoped `context.semantic.project()` API for provider-independent semantic projections without exposing raw embeddings to plugins, add an interactive agent proximity map to the dashboard, and support archived agent lifecycle state with faint historical traces.

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.161
  - @brains/contracts@0.2.0-alpha.161
  - @brains/utils@0.2.0-alpha.161
  - @brains/job-queue@0.2.0-alpha.161

## 0.2.0-alpha.160

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.160
  - @brains/contracts@0.2.0-alpha.160
  - @brains/utils@0.2.0-alpha.160
  - @brains/job-queue@0.2.0-alpha.160

## 0.2.0-alpha.159

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.159
  - @brains/contracts@0.2.0-alpha.159
  - @brains/utils@0.2.0-alpha.159
  - @brains/job-queue@0.2.0-alpha.159

## 0.2.0-alpha.158

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.158
  - @brains/contracts@0.2.0-alpha.158
  - @brains/utils@0.2.0-alpha.158
  - @brains/job-queue@0.2.0-alpha.158

## 0.2.0-alpha.157

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.157
  - @brains/contracts@0.2.0-alpha.157
  - @brains/utils@0.2.0-alpha.157
  - @brains/job-queue@0.2.0-alpha.157

## 0.2.0-alpha.156

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.156
  - @brains/contracts@0.2.0-alpha.156
  - @brains/utils@0.2.0-alpha.156
  - @brains/job-queue@0.2.0-alpha.156

## 0.2.0-alpha.155

### Patch Changes

- Updated dependencies []:
  - @brains/job-queue@0.2.0-alpha.155
  - @brains/content-formatters@0.2.0-alpha.155
  - @brains/contracts@0.2.0-alpha.155
  - @brains/utils@0.2.0-alpha.155

## 0.2.0-alpha.154

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.154
  - @brains/contracts@0.2.0-alpha.154
  - @brains/utils@0.2.0-alpha.154
  - @brains/job-queue@0.2.0-alpha.154

## 0.2.0-alpha.153

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.153
  - @brains/contracts@0.2.0-alpha.153
  - @brains/utils@0.2.0-alpha.153
  - @brains/job-queue@0.2.0-alpha.153

## 0.2.0-alpha.152

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.152
  - @brains/contracts@0.2.0-alpha.152
  - @brains/utils@0.2.0-alpha.152
  - @brains/job-queue@0.2.0-alpha.152

## 0.2.0-alpha.151

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.151
  - @brains/contracts@0.2.0-alpha.151
  - @brains/utils@0.2.0-alpha.151
  - @brains/job-queue@0.2.0-alpha.151

## 0.2.0-alpha.150

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.150
  - @brains/contracts@0.2.0-alpha.150
  - @brains/utils@0.2.0-alpha.150
  - @brains/job-queue@0.2.0-alpha.150

## 0.2.0-alpha.149

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.149
  - @brains/contracts@0.2.0-alpha.149
  - @brains/utils@0.2.0-alpha.149
  - @brains/job-queue@0.2.0-alpha.149

## 0.2.0-alpha.148

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.148
  - @brains/contracts@0.2.0-alpha.148
  - @brains/utils@0.2.0-alpha.148
  - @brains/job-queue@0.2.0-alpha.148

## 0.2.0-alpha.147

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.147
  - @brains/contracts@0.2.0-alpha.147
  - @brains/utils@0.2.0-alpha.147
  - @brains/job-queue@0.2.0-alpha.147

## 0.2.0-alpha.146

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.146
  - @brains/contracts@0.2.0-alpha.146
  - @brains/utils@0.2.0-alpha.146
  - @brains/job-queue@0.2.0-alpha.146

## 0.2.0-alpha.145

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.145
  - @brains/contracts@0.2.0-alpha.145
  - @brains/utils@0.2.0-alpha.145
  - @brains/job-queue@0.2.0-alpha.145

## 0.2.0-alpha.144

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.144
  - @brains/contracts@0.2.0-alpha.144
  - @brains/utils@0.2.0-alpha.144
  - @brains/job-queue@0.2.0-alpha.144

## 0.2.0-alpha.143

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.143
  - @brains/contracts@0.2.0-alpha.143
  - @brains/utils@0.2.0-alpha.143
  - @brains/job-queue@0.2.0-alpha.143

## 0.2.0-alpha.142

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.142
  - @brains/contracts@0.2.0-alpha.142
  - @brains/utils@0.2.0-alpha.142
  - @brains/job-queue@0.2.0-alpha.142

## 0.2.0-alpha.141

### Patch Changes

- [`96bd98f`](https://github.com/rizom-ai/brains/commit/96bd98f4fd20e54968c69285a69144158c460bd7) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Remove model-facing search guidance payloads and add score-based search cutoffs with a default system search threshold.

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.141
  - @brains/contracts@0.2.0-alpha.141
  - @brains/utils@0.2.0-alpha.141
  - @brains/job-queue@0.2.0-alpha.141

## 0.2.0-alpha.140

### Patch Changes

- [`070541b`](https://github.com/rizom-ai/brains/commit/070541b535e3977c8fe2d590ae7ad114cee09417) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Codebase review fixes: validate A2A agent card endpoints before posting (SSRF guard); fail entity/embedding DB migration loudly at boot; report entity-not-found on update instead of phantom success; replace fake batch roots with explicit silent jobs; make broadcast dispatch concurrent; atomic JSON stores in auth-service with corrupt-file quarantine; honest buttondown duplicate detection and auto-send failure reporting; honest stock-photo cover status; MCP session idle eviction, dead handler removal, constant-time token compare; Discord typing indicator leak fix; note upload/generation id collision fixes; preserve zod error detail in structured content formatter; fold cms-config into cms plugin; remove dead packages (product-site-content, rizom-ui) and dead exports.

- Updated dependencies [[`070541b`](https://github.com/rizom-ai/brains/commit/070541b535e3977c8fe2d590ae7ad114cee09417), [`a30edc7`](https://github.com/rizom-ai/brains/commit/a30edc7ac66807c66cba2bc94e78206f133710d6), [`cea906c`](https://github.com/rizom-ai/brains/commit/cea906c689d40dee5f06ab949d5289c2660bfd37)]:
  - @brains/job-queue@0.2.0-alpha.140
  - @brains/content-formatters@0.2.0-alpha.140
  - @brains/utils@0.2.0-alpha.140
  - @brains/contracts@0.2.0-alpha.140

## 0.2.0-alpha.139

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.139
  - @brains/contracts@0.2.0-alpha.139
  - @brains/utils@0.2.0-alpha.139
  - @brains/job-queue@0.2.0-alpha.139

## 0.2.0-alpha.138

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.138
  - @brains/contracts@0.2.0-alpha.138
  - @brains/utils@0.2.0-alpha.138
  - @brains/job-queue@0.2.0-alpha.138

## 0.2.0-alpha.137

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.137
  - @brains/contracts@0.2.0-alpha.137
  - @brains/utils@0.2.0-alpha.137
  - @brains/job-queue@0.2.0-alpha.137

## 0.2.0-alpha.136

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.136
  - @brains/contracts@0.2.0-alpha.136
  - @brains/utils@0.2.0-alpha.136
  - @brains/job-queue@0.2.0-alpha.136

## 0.2.0-alpha.135

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.135
  - @brains/contracts@0.2.0-alpha.135
  - @brains/utils@0.2.0-alpha.135
  - @brains/job-queue@0.2.0-alpha.135

## 0.2.0-alpha.134

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.134
  - @brains/contracts@0.2.0-alpha.134
  - @brains/utils@0.2.0-alpha.134
  - @brains/job-queue@0.2.0-alpha.134

## 0.2.0-alpha.133

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.133
  - @brains/contracts@0.2.0-alpha.133
  - @brains/utils@0.2.0-alpha.133
  - @brains/job-queue@0.2.0-alpha.133

## 0.2.0-alpha.132

### Patch Changes

- [`9988510`](https://github.com/rizom-ai/brains/commit/998851097b1606786e0b14a0ef3d2c606fbf08ea) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Split durable content generation into explicit generation tool flows so create/update/save paths can distinguish persisted user content from generated document and image artifacts.

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.132
  - @brains/contracts@0.2.0-alpha.132
  - @brains/utils@0.2.0-alpha.132
  - @brains/job-queue@0.2.0-alpha.132

## 0.2.0-alpha.131

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.131
  - @brains/contracts@0.2.0-alpha.131
  - @brains/utils@0.2.0-alpha.131
  - @brains/job-queue@0.2.0-alpha.131

## 0.2.0-alpha.130

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.130
  - @brains/contracts@0.2.0-alpha.130
  - @brains/utils@0.2.0-alpha.130
  - @brains/job-queue@0.2.0-alpha.130

## 0.2.0-alpha.129

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.129
  - @brains/contracts@0.2.0-alpha.129
  - @brains/utils@0.2.0-alpha.129
  - @brains/job-queue@0.2.0-alpha.129

## 0.2.0-alpha.128

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.128
  - @brains/contracts@0.2.0-alpha.128
  - @brains/utils@0.2.0-alpha.128
  - @brains/job-queue@0.2.0-alpha.128

## 0.2.0-alpha.127

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.127
  - @brains/contracts@0.2.0-alpha.127
  - @brains/utils@0.2.0-alpha.127
  - @brains/job-queue@0.2.0-alpha.127

## 0.2.0-alpha.126

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.126
  - @brains/contracts@0.2.0-alpha.126
  - @brains/utils@0.2.0-alpha.126
  - @brains/job-queue@0.2.0-alpha.126

## 0.2.0-alpha.125

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.125
  - @brains/contracts@0.2.0-alpha.125
  - @brains/utils@0.2.0-alpha.125
  - @brains/job-queue@0.2.0-alpha.125

## 0.2.0-alpha.124

### Patch Changes

- [`57b025e`](https://github.com/rizom-ai/brains/commit/57b025e2bf9015c3f3e46b91fbdbef766efc3d10) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add a confirmed `system_upload_save` path for preserving raw uploaded files as document or image entities while keeping `system_create` focused on generated content and markdown extraction.

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.124
  - @brains/contracts@0.2.0-alpha.124
  - @brains/utils@0.2.0-alpha.124
  - @brains/job-queue@0.2.0-alpha.124

## 0.2.0-alpha.123

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.123
  - @brains/contracts@0.2.0-alpha.123
  - @brains/utils@0.2.0-alpha.123
  - @brains/job-queue@0.2.0-alpha.123

## 0.2.0-alpha.122

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.122
  - @brains/contracts@0.2.0-alpha.122
  - @brains/utils@0.2.0-alpha.122
  - @brains/job-queue@0.2.0-alpha.122

## 0.2.0-alpha.121

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.121
  - @brains/contracts@0.2.0-alpha.121
  - @brains/utils@0.2.0-alpha.121
  - @brains/job-queue@0.2.0-alpha.121

## 0.2.0-alpha.120

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.120
  - @brains/contracts@0.2.0-alpha.120
  - @brains/utils@0.2.0-alpha.120
  - @brains/job-queue@0.2.0-alpha.120

## 0.2.0-alpha.119

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.119
  - @brains/contracts@0.2.0-alpha.119
  - @brains/utils@0.2.0-alpha.119
  - @brains/job-queue@0.2.0-alpha.119

## 0.2.0-alpha.118

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.118
  - @brains/contracts@0.2.0-alpha.118
  - @brains/utils@0.2.0-alpha.118
  - @brains/job-queue@0.2.0-alpha.118

## 0.2.0-alpha.117

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.117
  - @brains/contracts@0.2.0-alpha.117
  - @brains/utils@0.2.0-alpha.117
  - @brains/job-queue@0.2.0-alpha.117

## 0.2.0-alpha.116

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.116
  - @brains/contracts@0.2.0-alpha.116
  - @brains/utils@0.2.0-alpha.116
  - @brains/job-queue@0.2.0-alpha.116

## 0.2.0-alpha.115

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.115
  - @brains/contracts@0.2.0-alpha.115
  - @brains/utils@0.2.0-alpha.115
  - @brains/job-queue@0.2.0-alpha.115

## 0.2.0-alpha.114

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.114
  - @brains/contracts@0.2.0-alpha.114
  - @brains/utils@0.2.0-alpha.114
  - @brains/job-queue@0.2.0-alpha.114

## 0.2.0-alpha.113

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.113
  - @brains/contracts@0.2.0-alpha.113
  - @brains/utils@0.2.0-alpha.113
  - @brains/job-queue@0.2.0-alpha.113

## 0.2.0-alpha.112

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.112
  - @brains/contracts@0.2.0-alpha.112
  - @brains/utils@0.2.0-alpha.112
  - @brains/job-queue@0.2.0-alpha.112

## 0.2.0-alpha.111

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.111
  - @brains/contracts@0.2.0-alpha.111
  - @brains/utils@0.2.0-alpha.111
  - @brains/job-queue@0.2.0-alpha.111

## 0.2.0-alpha.110

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.110
  - @brains/contracts@0.2.0-alpha.110
  - @brains/utils@0.2.0-alpha.110
  - @brains/job-queue@0.2.0-alpha.110

## 0.2.0-alpha.109

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.109
  - @brains/contracts@0.2.0-alpha.109
  - @brains/utils@0.2.0-alpha.109
  - @brains/job-queue@0.2.0-alpha.109

## 0.2.0-alpha.108

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.108
  - @brains/contracts@0.2.0-alpha.108
  - @brains/utils@0.2.0-alpha.108
  - @brains/job-queue@0.2.0-alpha.108

## 0.2.0-alpha.107

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.107
  - @brains/contracts@0.2.0-alpha.107
  - @brains/utils@0.2.0-alpha.107
  - @brains/job-queue@0.2.0-alpha.107

## 0.2.0-alpha.106

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.106
  - @brains/contracts@0.2.0-alpha.106
  - @brains/utils@0.2.0-alpha.106
  - @brains/job-queue@0.2.0-alpha.106

## 0.2.0-alpha.105

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.105
  - @brains/contracts@0.2.0-alpha.105
  - @brains/utils@0.2.0-alpha.105
  - @brains/job-queue@0.2.0-alpha.105

## 0.2.0-alpha.104

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.104
  - @brains/contracts@0.2.0-alpha.104
  - @brains/utils@0.2.0-alpha.104
  - @brains/job-queue@0.2.0-alpha.104

## 0.2.0-alpha.103

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.103
  - @brains/contracts@0.2.0-alpha.103
  - @brains/utils@0.2.0-alpha.103
  - @brains/job-queue@0.2.0-alpha.103

## 0.2.0-alpha.102

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.102
  - @brains/contracts@0.2.0-alpha.102
  - @brains/utils@0.2.0-alpha.102
  - @brains/job-queue@0.2.0-alpha.102

## 0.2.0-alpha.101

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.101
  - @brains/contracts@0.2.0-alpha.101
  - @brains/utils@0.2.0-alpha.101
  - @brains/job-queue@0.2.0-alpha.101

## 0.2.0-alpha.100

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.100
  - @brains/contracts@0.2.0-alpha.100
  - @brains/utils@0.2.0-alpha.100
  - @brains/job-queue@0.2.0-alpha.100

## 0.2.0-alpha.99

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.99
  - @brains/contracts@0.2.0-alpha.99
  - @brains/utils@0.2.0-alpha.99
  - @brains/job-queue@0.2.0-alpha.99

## 0.2.0-alpha.98

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.98
  - @brains/contracts@0.2.0-alpha.98
  - @brains/utils@0.2.0-alpha.98
  - @brains/job-queue@0.2.0-alpha.98

## 0.2.0-alpha.97

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.97
  - @brains/contracts@0.2.0-alpha.97
  - @brains/utils@0.2.0-alpha.97
  - @brains/job-queue@0.2.0-alpha.97

## 0.2.0-alpha.96

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.96
  - @brains/contracts@0.2.0-alpha.96
  - @brains/utils@0.2.0-alpha.96
  - @brains/job-queue@0.2.0-alpha.96

## 0.2.0-alpha.95

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.95
  - @brains/contracts@0.2.0-alpha.95
  - @brains/utils@0.2.0-alpha.95
  - @brains/job-queue@0.2.0-alpha.95

## 0.2.0-alpha.94

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.94
  - @brains/contracts@0.2.0-alpha.94
  - @brains/utils@0.2.0-alpha.94
  - @brains/job-queue@0.2.0-alpha.94

## 0.2.0-alpha.93

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.93
  - @brains/contracts@0.2.0-alpha.93
  - @brains/utils@0.2.0-alpha.93
  - @brains/job-queue@0.2.0-alpha.93

## 0.2.0-alpha.92

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.92
  - @brains/contracts@0.2.0-alpha.92
  - @brains/utils@0.2.0-alpha.92
  - @brains/job-queue@0.2.0-alpha.92

## 0.2.0-alpha.91

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.91
  - @brains/contracts@0.2.0-alpha.91
  - @brains/utils@0.2.0-alpha.91
  - @brains/job-queue@0.2.0-alpha.91

## 0.2.0-alpha.90

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.90
  - @brains/contracts@0.2.0-alpha.90
  - @brains/utils@0.2.0-alpha.90
  - @brains/job-queue@0.2.0-alpha.90

## 0.2.0-alpha.89

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.89
  - @brains/contracts@0.2.0-alpha.89
  - @brains/utils@0.2.0-alpha.89
  - @brains/job-queue@0.2.0-alpha.89

## 0.2.0-alpha.88

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.88
  - @brains/contracts@0.2.0-alpha.88
  - @brains/utils@0.2.0-alpha.88
  - @brains/job-queue@0.2.0-alpha.88

## 0.2.0-alpha.87

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.87
  - @brains/contracts@0.2.0-alpha.87
  - @brains/utils@0.2.0-alpha.87
  - @brains/job-queue@0.2.0-alpha.87

## 0.2.0-alpha.86

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.86
  - @brains/contracts@0.2.0-alpha.86
  - @brains/utils@0.2.0-alpha.86
  - @brains/job-queue@0.2.0-alpha.86

## 0.2.0-alpha.85

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.85
  - @brains/contracts@0.2.0-alpha.85
  - @brains/utils@0.2.0-alpha.85
  - @brains/job-queue@0.2.0-alpha.85

## 0.2.0-alpha.84

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.84
  - @brains/contracts@0.2.0-alpha.84
  - @brains/utils@0.2.0-alpha.84
  - @brains/job-queue@0.2.0-alpha.84

## 0.2.0-alpha.83

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.83
  - @brains/contracts@0.2.0-alpha.83
  - @brains/utils@0.2.0-alpha.83
  - @brains/job-queue@0.2.0-alpha.83

## 0.2.0-alpha.82

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.82
  - @brains/contracts@0.2.0-alpha.82
  - @brains/utils@0.2.0-alpha.82
  - @brains/job-queue@0.2.0-alpha.82

## 0.2.0-alpha.81

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.81
  - @brains/contracts@0.2.0-alpha.81
  - @brains/utils@0.2.0-alpha.81
  - @brains/job-queue@0.2.0-alpha.81

## 0.2.0-alpha.80

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.80
  - @brains/contracts@0.2.0-alpha.80
  - @brains/utils@0.2.0-alpha.80
  - @brains/job-queue@0.2.0-alpha.80

## 0.2.0-alpha.79

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.79
  - @brains/contracts@0.2.0-alpha.79
  - @brains/utils@0.2.0-alpha.79
  - @brains/job-queue@0.2.0-alpha.79

## 0.2.0-alpha.78

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.78
  - @brains/contracts@0.2.0-alpha.78
  - @brains/utils@0.2.0-alpha.78
  - @brains/job-queue@0.2.0-alpha.78

## 0.2.0-alpha.77

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.77
  - @brains/contracts@0.2.0-alpha.77
  - @brains/utils@0.2.0-alpha.77
  - @brains/job-queue@0.2.0-alpha.77

## 0.2.0-alpha.76

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.76
  - @brains/contracts@0.2.0-alpha.76
  - @brains/utils@0.2.0-alpha.76
  - @brains/job-queue@0.2.0-alpha.76

## 0.2.0-alpha.75

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.75
  - @brains/contracts@0.2.0-alpha.75
  - @brains/utils@0.2.0-alpha.75
  - @brains/job-queue@0.2.0-alpha.75

## 0.2.0-alpha.74

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.74
  - @brains/contracts@0.2.0-alpha.74
  - @brains/utils@0.2.0-alpha.74
  - @brains/job-queue@0.2.0-alpha.74

## 0.2.0-alpha.73

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.73
  - @brains/contracts@0.2.0-alpha.73
  - @brains/utils@0.2.0-alpha.73
  - @brains/job-queue@0.2.0-alpha.73

## 0.2.0-alpha.72

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.72
  - @brains/contracts@0.2.0-alpha.72
  - @brains/utils@0.2.0-alpha.72
  - @brains/job-queue@0.2.0-alpha.72

## 0.2.0-alpha.71

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.71
  - @brains/contracts@0.2.0-alpha.71
  - @brains/utils@0.2.0-alpha.71
  - @brains/job-queue@0.2.0-alpha.71

## 0.2.0-alpha.70

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.70
  - @brains/contracts@0.2.0-alpha.70
  - @brains/utils@0.2.0-alpha.70
  - @brains/job-queue@0.2.0-alpha.70

## 0.2.0-alpha.69

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.69
  - @brains/contracts@0.2.0-alpha.69
  - @brains/utils@0.2.0-alpha.69
  - @brains/job-queue@0.2.0-alpha.69

## 0.2.0-alpha.68

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.68
  - @brains/contracts@0.2.0-alpha.68
  - @brains/utils@0.2.0-alpha.68
  - @brains/job-queue@0.2.0-alpha.68

## 0.2.0-alpha.67

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.67
  - @brains/contracts@0.2.0-alpha.67
  - @brains/utils@0.2.0-alpha.67
  - @brains/job-queue@0.2.0-alpha.67

## 0.2.0-alpha.66

### Patch Changes

- Updated dependencies []:
  - @brains/content-formatters@0.2.0-alpha.66
  - @brains/contracts@0.2.0-alpha.66
  - @brains/utils@0.2.0-alpha.66
  - @brains/job-queue@0.2.0-alpha.66

## 0.2.0-alpha.65

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.65
  - @brains/job-queue@0.2.0-alpha.65

## 0.2.0-alpha.64

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.64
  - @brains/job-queue@0.2.0-alpha.64

## 0.2.0-alpha.63

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.63
  - @brains/job-queue@0.2.0-alpha.63

## 0.2.0-alpha.62

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.62
  - @brains/job-queue@0.2.0-alpha.62

## 0.2.0-alpha.61

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.61
  - @brains/job-queue@0.2.0-alpha.61

## 0.2.0-alpha.60

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.60
  - @brains/job-queue@0.2.0-alpha.60

## 0.2.0-alpha.59

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.59
  - @brains/job-queue@0.2.0-alpha.59

## 0.2.0-alpha.58

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.58
  - @brains/job-queue@0.2.0-alpha.58

## 0.2.0-alpha.57

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.57
  - @brains/job-queue@0.2.0-alpha.57

## 0.2.0-alpha.56

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.56
  - @brains/job-queue@0.2.0-alpha.56

## 0.2.0-alpha.55

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.55
  - @brains/job-queue@0.2.0-alpha.55

## 0.2.0-alpha.54

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.54
  - @brains/job-queue@0.2.0-alpha.54

## 0.2.0-alpha.53

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.53
  - @brains/job-queue@0.2.0-alpha.53

## 0.2.0-alpha.52

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.52
  - @brains/job-queue@0.2.0-alpha.52

## 0.2.0-alpha.51

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.51
  - @brains/job-queue@0.2.0-alpha.51

## 0.2.0-alpha.50

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.50
  - @brains/job-queue@0.2.0-alpha.50

## 0.2.0-alpha.49

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.49
  - @brains/job-queue@0.2.0-alpha.49

## 0.2.0-alpha.48

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.48
  - @brains/job-queue@0.2.0-alpha.48

## 0.2.0-alpha.47

### Patch Changes

- [`a37e19e`](https://github.com/rizom-ai/brains/commit/a37e19e25194f9c8def483fd9dbc68159754229a) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Fix startup ordering so the webserver listens before heavy initial sync and singleton defaults are only created after initial content imports have had a chance to populate existing brain-data.

  This prevents cold starts with an empty runtime database from writing default anchor-profile, brain-character, or site-info entities over real markdown content, while preserving default creation for truly empty brains.

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.47
  - @brains/job-queue@0.2.0-alpha.47

## 0.2.0-alpha.46

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.46
  - @brains/job-queue@0.2.0-alpha.46

## 0.2.0-alpha.45

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.45
  - @brains/job-queue@0.2.0-alpha.45

## 0.2.0-alpha.44

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.44
  - @brains/job-queue@0.2.0-alpha.44

## 0.2.0-alpha.43

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.43
  - @brains/job-queue@0.2.0-alpha.43

## 0.2.0-alpha.42

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.42
  - @brains/job-queue@0.2.0-alpha.42

## 0.2.0-alpha.41

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.41
  - @brains/job-queue@0.2.0-alpha.41

## 0.2.0-alpha.40

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.40
  - @brains/job-queue@0.2.0-alpha.40

## 0.2.0-alpha.39

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.39
  - @brains/job-queue@0.2.0-alpha.39

## 0.2.0-alpha.38

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.38
  - @brains/job-queue@0.2.0-alpha.38

## 0.2.0-alpha.37

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.37
  - @brains/job-queue@0.2.0-alpha.37

## 0.2.0-alpha.36

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.36
  - @brains/job-queue@0.2.0-alpha.36

## 0.2.0-alpha.35

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.35
  - @brains/job-queue@0.2.0-alpha.35

## 0.2.0-alpha.34

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.34
  - @brains/job-queue@0.2.0-alpha.34

## 0.2.0-alpha.33

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.33
  - @brains/job-queue@0.2.0-alpha.33

## 0.2.0-alpha.32

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.32
  - @brains/job-queue@0.2.0-alpha.32

## 0.2.0-alpha.31

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.31
  - @brains/job-queue@0.2.0-alpha.31

## 0.2.0-alpha.30

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.30
  - @brains/job-queue@0.2.0-alpha.30

## 0.2.0-alpha.29

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.29
  - @brains/job-queue@0.2.0-alpha.29

## 0.2.0-alpha.28

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.28
  - @brains/job-queue@0.2.0-alpha.28

## 0.2.0-alpha.27

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.27
  - @brains/job-queue@0.2.0-alpha.27

## 0.2.0-alpha.26

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.26
  - @brains/job-queue@0.2.0-alpha.26

## 0.2.0-alpha.25

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.25
  - @brains/job-queue@0.2.0-alpha.25

## 0.2.0-alpha.24

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.24
  - @brains/job-queue@0.2.0-alpha.24

## 0.2.0-alpha.23

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.23
  - @brains/job-queue@0.2.0-alpha.23

## 0.2.0-alpha.22

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.22
  - @brains/job-queue@0.2.0-alpha.22

## 0.2.0-alpha.21

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.21
  - @brains/job-queue@0.2.0-alpha.21

## 0.2.0-alpha.20

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.20
  - @brains/job-queue@0.2.0-alpha.20

## 0.2.0-alpha.19

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.19
  - @brains/job-queue@0.2.0-alpha.19

## 0.2.0-alpha.18

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.18
  - @brains/job-queue@0.2.0-alpha.18

## 0.2.0-alpha.17

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.17
  - @brains/job-queue@0.2.0-alpha.17

## 0.2.0-alpha.16

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.16
  - @brains/job-queue@0.2.0-alpha.16

## 0.2.0-alpha.15

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.15
  - @brains/job-queue@0.2.0-alpha.15

## 0.2.0-alpha.14

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.14
  - @brains/job-queue@0.2.0-alpha.14

## 0.2.0-alpha.13

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.13
  - @brains/job-queue@0.2.0-alpha.13

## 0.2.0-alpha.12

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.12
  - @brains/job-queue@0.2.0-alpha.12

## 0.2.0-alpha.11

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.11
  - @brains/job-queue@0.2.0-alpha.11

## 0.2.0-alpha.10

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.10
  - @brains/job-queue@0.2.0-alpha.10

## 0.2.0-alpha.9

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.9
  - @brains/job-queue@0.2.0-alpha.9

## 0.2.0-alpha.8

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.8
  - @brains/job-queue@0.2.0-alpha.8

## 0.2.0-alpha.7

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.7
  - @brains/job-queue@0.2.0-alpha.7

## 0.2.0-alpha.6

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.6
  - @brains/job-queue@0.2.0-alpha.6

## 0.2.0-alpha.5

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.5
  - @brains/job-queue@0.2.0-alpha.5

## 0.2.0-alpha.4

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.4
  - @brains/job-queue@0.2.0-alpha.4

## 0.2.0-alpha.3

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.3
  - @brains/job-queue@0.2.0-alpha.3

## 0.2.0-alpha.2

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.2
  - @brains/job-queue@0.2.0-alpha.2

## 0.2.0-alpha.1

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.1
  - @brains/job-queue@0.2.0-alpha.1

## 1.0.1-alpha.17

### Patch Changes

- Updated dependencies []:
  - @brains/utils@1.0.1-alpha.17
  - @brains/job-queue@1.0.1-alpha.17
