# @brains/core

## 0.2.0-alpha.1360

### Patch Changes

- [#2243](https://github.com/rizom-ai/brains/pull/2243) [`84dc45a`](https://github.com/rizom-ai/brains/commit/84dc45a6e9d3d7c903649a8745cd14e3b35bcf2a) Thanks [@yeehaa123](https://github.com/yeehaa123)! - One id with a stray percent sign, such as `did:web:100%.example`, no longer closes **People** and **Invitations**. An admin could link a brain under such an id, and from then on both pages failed to open, with the button to unlink it. The page now shows the id as it is written, and a new one that cannot be read is refused. The same slip is repaired elsewhere. An entry with an image at such an address opens in Studio again instead of showing "Something went wrong". A book with such a file name can be read. One such link no longer stops the conversion of a brain's links. A reference to an author whose id cannot be read takes the brain from the address of the page. A brain card with such an id is turned down instead of tried again.
- Updated dependencies [[`84dc45a`](https://github.com/rizom-ai/brains/commit/84dc45a6e9d3d7c903649a8745cd14e3b35bcf2a), [`3eb134a`](https://github.com/rizom-ai/brains/commit/3eb134adc8c57e93762b677d4a4727ec9e88e836)]:
  - @brains/contracts@0.2.0-alpha.1360
  - @brains/utils@0.2.0-alpha.1360
  - @brains/plugins@0.2.0-alpha.1360
  - @brains/atproto-contracts@0.2.0-alpha.1360
  - @brains/operation-context@0.2.0-alpha.1360
  - @brains/site-composition@0.2.0-alpha.1360
  - @brains/http-host@0.2.0-alpha.1360
  - @brains/templates@0.2.0-alpha.1360
  - @brains/image@0.2.0-alpha.1360
  - @brains/recurring-checks@0.2.0-alpha.1360
  - @brains/runtime-state@0.2.0-alpha.1360
  - @brains/scheduler@0.2.0-alpha.1360

## 0.2.0-alpha.1359

### Patch Changes

- Updated dependencies [[`d0357e4`](https://github.com/rizom-ai/brains/commit/d0357e44b0a4ae6d525e547ca0719bd0ef230a1f)]:
  - @brains/utils@0.2.0-alpha.1359
  - @brains/atproto-contracts@0.2.0-alpha.1359
  - @brains/contracts@0.2.0-alpha.1359
  - @brains/image@0.2.0-alpha.1359
  - @brains/site-composition@0.2.0-alpha.1359
  - @brains/http-host@0.2.0-alpha.1359
  - @brains/plugins@0.2.0-alpha.1359
  - @brains/recurring-checks@0.2.0-alpha.1359
  - @brains/runtime-state@0.2.0-alpha.1359
  - @brains/scheduler@0.2.0-alpha.1359
  - @brains/templates@0.2.0-alpha.1359
  - @brains/operation-context@0.2.0-alpha.1359

## 0.2.0-alpha.1358

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1358
  - @brains/contracts@0.2.0-alpha.1358
  - @brains/image@0.2.0-alpha.1358
  - @brains/operation-context@0.2.0-alpha.1358
  - @brains/site-composition@0.2.0-alpha.1358
  - @brains/utils@0.2.0-alpha.1358
  - @brains/http-host@0.2.0-alpha.1358
  - @brains/plugins@0.2.0-alpha.1358
  - @brains/recurring-checks@0.2.0-alpha.1358
  - @brains/runtime-state@0.2.0-alpha.1358
  - @brains/scheduler@0.2.0-alpha.1358
  - @brains/templates@0.2.0-alpha.1358

## 0.2.0-alpha.1357

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1357
  - @brains/contracts@0.2.0-alpha.1357
  - @brains/image@0.2.0-alpha.1357
  - @brains/operation-context@0.2.0-alpha.1357
  - @brains/site-composition@0.2.0-alpha.1357
  - @brains/utils@0.2.0-alpha.1357
  - @brains/http-host@0.2.0-alpha.1357
  - @brains/plugins@0.2.0-alpha.1357
  - @brains/recurring-checks@0.2.0-alpha.1357
  - @brains/runtime-state@0.2.0-alpha.1357
  - @brains/scheduler@0.2.0-alpha.1357
  - @brains/templates@0.2.0-alpha.1357

## 0.2.0-alpha.1356

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1356
  - @brains/contracts@0.2.0-alpha.1356
  - @brains/image@0.2.0-alpha.1356
  - @brains/operation-context@0.2.0-alpha.1356
  - @brains/site-composition@0.2.0-alpha.1356
  - @brains/utils@0.2.0-alpha.1356
  - @brains/http-host@0.2.0-alpha.1356
  - @brains/plugins@0.2.0-alpha.1356
  - @brains/recurring-checks@0.2.0-alpha.1356
  - @brains/runtime-state@0.2.0-alpha.1356
  - @brains/scheduler@0.2.0-alpha.1356
  - @brains/templates@0.2.0-alpha.1356

## 0.2.0-alpha.1355

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1355
  - @brains/contracts@0.2.0-alpha.1355
  - @brains/image@0.2.0-alpha.1355
  - @brains/operation-context@0.2.0-alpha.1355
  - @brains/site-composition@0.2.0-alpha.1355
  - @brains/utils@0.2.0-alpha.1355
  - @brains/http-host@0.2.0-alpha.1355
  - @brains/plugins@0.2.0-alpha.1355
  - @brains/recurring-checks@0.2.0-alpha.1355
  - @brains/runtime-state@0.2.0-alpha.1355
  - @brains/scheduler@0.2.0-alpha.1355
  - @brains/templates@0.2.0-alpha.1355

## 0.2.0-alpha.1354

### Patch Changes

- Updated dependencies [[`72338be`](https://github.com/rizom-ai/brains/commit/72338bef691707579761359cfc6734948624205f)]:
  - @brains/contracts@0.2.0-alpha.1354
  - @brains/atproto-contracts@0.2.0-alpha.1354
  - @brains/operation-context@0.2.0-alpha.1354
  - @brains/site-composition@0.2.0-alpha.1354
  - @brains/http-host@0.2.0-alpha.1354
  - @brains/plugins@0.2.0-alpha.1354
  - @brains/templates@0.2.0-alpha.1354
  - @brains/image@0.2.0-alpha.1354
  - @brains/recurring-checks@0.2.0-alpha.1354
  - @brains/utils@0.2.0-alpha.1354
  - @brains/runtime-state@0.2.0-alpha.1354
  - @brains/scheduler@0.2.0-alpha.1354

## 0.2.0-alpha.1353

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1353
  - @brains/contracts@0.2.0-alpha.1353
  - @brains/image@0.2.0-alpha.1353
  - @brains/operation-context@0.2.0-alpha.1353
  - @brains/site-composition@0.2.0-alpha.1353
  - @brains/utils@0.2.0-alpha.1353
  - @brains/http-host@0.2.0-alpha.1353
  - @brains/plugins@0.2.0-alpha.1353
  - @brains/recurring-checks@0.2.0-alpha.1353
  - @brains/runtime-state@0.2.0-alpha.1353
  - @brains/scheduler@0.2.0-alpha.1353
  - @brains/templates@0.2.0-alpha.1353

## 0.2.0-alpha.1352

### Patch Changes

- Updated dependencies []:
  - @brains/image@0.2.0-alpha.1352
  - @brains/plugins@0.2.0-alpha.1352
  - @brains/http-host@0.2.0-alpha.1352
  - @brains/atproto-contracts@0.2.0-alpha.1352
  - @brains/contracts@0.2.0-alpha.1352
  - @brains/operation-context@0.2.0-alpha.1352
  - @brains/site-composition@0.2.0-alpha.1352
  - @brains/utils@0.2.0-alpha.1352
  - @brains/recurring-checks@0.2.0-alpha.1352
  - @brains/runtime-state@0.2.0-alpha.1352
  - @brains/scheduler@0.2.0-alpha.1352
  - @brains/templates@0.2.0-alpha.1352

## 0.2.0-alpha.1351

### Patch Changes

- Updated dependencies [[`2f11df6`](https://github.com/rizom-ai/brains/commit/2f11df663d3e2375f3be36b238586861265da8a4)]:
  - @brains/plugins@0.2.0-alpha.1351
  - @brains/image@0.2.0-alpha.1351
  - @brains/http-host@0.2.0-alpha.1351
  - @brains/atproto-contracts@0.2.0-alpha.1351
  - @brains/contracts@0.2.0-alpha.1351
  - @brains/operation-context@0.2.0-alpha.1351
  - @brains/site-composition@0.2.0-alpha.1351
  - @brains/utils@0.2.0-alpha.1351
  - @brains/recurring-checks@0.2.0-alpha.1351
  - @brains/runtime-state@0.2.0-alpha.1351
  - @brains/scheduler@0.2.0-alpha.1351
  - @brains/templates@0.2.0-alpha.1351

## 0.2.0-alpha.1350

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1350
  - @brains/contracts@0.2.0-alpha.1350
  - @brains/image@0.2.0-alpha.1350
  - @brains/operation-context@0.2.0-alpha.1350
  - @brains/site-composition@0.2.0-alpha.1350
  - @brains/utils@0.2.0-alpha.1350
  - @brains/http-host@0.2.0-alpha.1350
  - @brains/plugins@0.2.0-alpha.1350
  - @brains/recurring-checks@0.2.0-alpha.1350
  - @brains/runtime-state@0.2.0-alpha.1350
  - @brains/scheduler@0.2.0-alpha.1350
  - @brains/templates@0.2.0-alpha.1350

## 0.2.0-alpha.1349

### Patch Changes

- Updated dependencies [[`05a29c9`](https://github.com/rizom-ai/brains/commit/05a29c96b0d9f07ed9a3c9312fd1db70e0b7c5ce)]:
  - @brains/plugins@0.2.0-alpha.1349
  - @brains/image@0.2.0-alpha.1349
  - @brains/http-host@0.2.0-alpha.1349
  - @brains/atproto-contracts@0.2.0-alpha.1349
  - @brains/contracts@0.2.0-alpha.1349
  - @brains/operation-context@0.2.0-alpha.1349
  - @brains/site-composition@0.2.0-alpha.1349
  - @brains/utils@0.2.0-alpha.1349
  - @brains/recurring-checks@0.2.0-alpha.1349
  - @brains/runtime-state@0.2.0-alpha.1349
  - @brains/scheduler@0.2.0-alpha.1349
  - @brains/templates@0.2.0-alpha.1349

## 0.2.0-alpha.1348

### Patch Changes

- [#2230](https://github.com/rizom-ai/brains/pull/2230) [`c963bc7`](https://github.com/rizom-ai/brains/commit/c963bc78982b23a3fbef578cb5e3093167944dae) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A brain now keeps who added each record. Until now a decision recorded by hand said only "Recorded by hand", and no note, document or other record said who made it. A record's page in Studio now says "Added by" with the member's name, a document's page lists it among its facts, and the Memory page says "Recorded by Niels" where it said "Recorded by hand". The name comes from whoever was signed in when the record was made, in Studio, in a conversation, over MCP, or through the drive that Obsidian and Neovim use; it is not taken from what the record says of itself, and later changes leave it alone. Only the brain's own members are told: visitors and other brains are not. Records made before this, and files that arrive through the content repository, name nobody.
- Updated dependencies [[`c963bc7`](https://github.com/rizom-ai/brains/commit/c963bc78982b23a3fbef578cb5e3093167944dae)]:
  - @brains/plugins@0.2.0-alpha.1348
  - @brains/image@0.2.0-alpha.1348
  - @brains/http-host@0.2.0-alpha.1348
  - @brains/atproto-contracts@0.2.0-alpha.1348
  - @brains/contracts@0.2.0-alpha.1348
  - @brains/operation-context@0.2.0-alpha.1348
  - @brains/site-composition@0.2.0-alpha.1348
  - @brains/utils@0.2.0-alpha.1348
  - @brains/recurring-checks@0.2.0-alpha.1348
  - @brains/runtime-state@0.2.0-alpha.1348
  - @brains/scheduler@0.2.0-alpha.1348
  - @brains/templates@0.2.0-alpha.1348

## 0.2.0-alpha.1347

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1347
  - @brains/contracts@0.2.0-alpha.1347
  - @brains/image@0.2.0-alpha.1347
  - @brains/operation-context@0.2.0-alpha.1347
  - @brains/site-composition@0.2.0-alpha.1347
  - @brains/utils@0.2.0-alpha.1347
  - @brains/http-host@0.2.0-alpha.1347
  - @brains/plugins@0.2.0-alpha.1347
  - @brains/recurring-checks@0.2.0-alpha.1347
  - @brains/runtime-state@0.2.0-alpha.1347
  - @brains/scheduler@0.2.0-alpha.1347
  - @brains/templates@0.2.0-alpha.1347

## 0.2.0-alpha.1346

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1346
  - @brains/contracts@0.2.0-alpha.1346
  - @brains/image@0.2.0-alpha.1346
  - @brains/operation-context@0.2.0-alpha.1346
  - @brains/site-composition@0.2.0-alpha.1346
  - @brains/utils@0.2.0-alpha.1346
  - @brains/http-host@0.2.0-alpha.1346
  - @brains/plugins@0.2.0-alpha.1346
  - @brains/recurring-checks@0.2.0-alpha.1346
  - @brains/runtime-state@0.2.0-alpha.1346
  - @brains/scheduler@0.2.0-alpha.1346
  - @brains/templates@0.2.0-alpha.1346

## 0.2.0-alpha.1345

### Patch Changes

- Updated dependencies [[`0f62681`](https://github.com/rizom-ai/brains/commit/0f62681098b09a8f371b3fe6dffe70eb7c735926)]:
  - @brains/utils@0.2.0-alpha.1345
  - @brains/atproto-contracts@0.2.0-alpha.1345
  - @brains/contracts@0.2.0-alpha.1345
  - @brains/image@0.2.0-alpha.1345
  - @brains/site-composition@0.2.0-alpha.1345
  - @brains/http-host@0.2.0-alpha.1345
  - @brains/plugins@0.2.0-alpha.1345
  - @brains/recurring-checks@0.2.0-alpha.1345
  - @brains/runtime-state@0.2.0-alpha.1345
  - @brains/scheduler@0.2.0-alpha.1345
  - @brains/templates@0.2.0-alpha.1345
  - @brains/operation-context@0.2.0-alpha.1345

## 0.2.0-alpha.1344

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1344
  - @brains/contracts@0.2.0-alpha.1344
  - @brains/image@0.2.0-alpha.1344
  - @brains/operation-context@0.2.0-alpha.1344
  - @brains/site-composition@0.2.0-alpha.1344
  - @brains/utils@0.2.0-alpha.1344
  - @brains/http-host@0.2.0-alpha.1344
  - @brains/plugins@0.2.0-alpha.1344
  - @brains/recurring-checks@0.2.0-alpha.1344
  - @brains/runtime-state@0.2.0-alpha.1344
  - @brains/scheduler@0.2.0-alpha.1344
  - @brains/templates@0.2.0-alpha.1344

## 0.2.0-alpha.1343

### Patch Changes

- Updated dependencies []:
  - @brains/image@0.2.0-alpha.1343
  - @brains/plugins@0.2.0-alpha.1343
  - @brains/http-host@0.2.0-alpha.1343
  - @brains/atproto-contracts@0.2.0-alpha.1343
  - @brains/contracts@0.2.0-alpha.1343
  - @brains/operation-context@0.2.0-alpha.1343
  - @brains/site-composition@0.2.0-alpha.1343
  - @brains/utils@0.2.0-alpha.1343
  - @brains/recurring-checks@0.2.0-alpha.1343
  - @brains/runtime-state@0.2.0-alpha.1343
  - @brains/scheduler@0.2.0-alpha.1343
  - @brains/templates@0.2.0-alpha.1343

## 0.2.0-alpha.1342

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1342
  - @brains/contracts@0.2.0-alpha.1342
  - @brains/image@0.2.0-alpha.1342
  - @brains/operation-context@0.2.0-alpha.1342
  - @brains/site-composition@0.2.0-alpha.1342
  - @brains/utils@0.2.0-alpha.1342
  - @brains/http-host@0.2.0-alpha.1342
  - @brains/plugins@0.2.0-alpha.1342
  - @brains/recurring-checks@0.2.0-alpha.1342
  - @brains/runtime-state@0.2.0-alpha.1342
  - @brains/scheduler@0.2.0-alpha.1342
  - @brains/templates@0.2.0-alpha.1342

## 0.2.0-alpha.1341

### Patch Changes

- Updated dependencies [[`482219e`](https://github.com/rizom-ai/brains/commit/482219e1f3bad73fa7ec5ff47ae2b114fcc1b358)]:
  - @brains/plugins@0.2.0-alpha.1341
  - @brains/image@0.2.0-alpha.1341
  - @brains/http-host@0.2.0-alpha.1341
  - @brains/atproto-contracts@0.2.0-alpha.1341
  - @brains/contracts@0.2.0-alpha.1341
  - @brains/operation-context@0.2.0-alpha.1341
  - @brains/site-composition@0.2.0-alpha.1341
  - @brains/utils@0.2.0-alpha.1341
  - @brains/recurring-checks@0.2.0-alpha.1341
  - @brains/runtime-state@0.2.0-alpha.1341
  - @brains/scheduler@0.2.0-alpha.1341
  - @brains/templates@0.2.0-alpha.1341

## 0.2.0-alpha.1340

### Patch Changes

- Updated dependencies [[`c259d59`](https://github.com/rizom-ai/brains/commit/c259d5931ae8bb263a49a8e2b05f44b4f9a593e9)]:
  - @brains/plugins@0.2.0-alpha.1340
  - @brains/image@0.2.0-alpha.1340
  - @brains/http-host@0.2.0-alpha.1340
  - @brains/atproto-contracts@0.2.0-alpha.1340
  - @brains/contracts@0.2.0-alpha.1340
  - @brains/operation-context@0.2.0-alpha.1340
  - @brains/site-composition@0.2.0-alpha.1340
  - @brains/utils@0.2.0-alpha.1340
  - @brains/recurring-checks@0.2.0-alpha.1340
  - @brains/runtime-state@0.2.0-alpha.1340
  - @brains/scheduler@0.2.0-alpha.1340
  - @brains/templates@0.2.0-alpha.1340

## 0.2.0-alpha.1339

### Patch Changes

- Updated dependencies [[`b4c2149`](https://github.com/rizom-ai/brains/commit/b4c21496aa79251449bf9f0b50d8a3ed1ba87b72), [`01fa09d`](https://github.com/rizom-ai/brains/commit/01fa09da44267035417b58dcc399f27e5dc24bb5)]:
  - @brains/plugins@0.2.0-alpha.1339
  - @brains/image@0.2.0-alpha.1339
  - @brains/http-host@0.2.0-alpha.1339
  - @brains/atproto-contracts@0.2.0-alpha.1339
  - @brains/contracts@0.2.0-alpha.1339
  - @brains/operation-context@0.2.0-alpha.1339
  - @brains/site-composition@0.2.0-alpha.1339
  - @brains/utils@0.2.0-alpha.1339
  - @brains/recurring-checks@0.2.0-alpha.1339
  - @brains/runtime-state@0.2.0-alpha.1339
  - @brains/scheduler@0.2.0-alpha.1339
  - @brains/templates@0.2.0-alpha.1339

## 0.2.0-alpha.1338

### Patch Changes

- Updated dependencies [[`3c906d3`](https://github.com/rizom-ai/brains/commit/3c906d3552eb6341d9e3a396ee40c56e3d4f5923)]:
  - @brains/utils@0.2.0-alpha.1338
  - @brains/atproto-contracts@0.2.0-alpha.1338
  - @brains/contracts@0.2.0-alpha.1338
  - @brains/image@0.2.0-alpha.1338
  - @brains/site-composition@0.2.0-alpha.1338
  - @brains/http-host@0.2.0-alpha.1338
  - @brains/plugins@0.2.0-alpha.1338
  - @brains/recurring-checks@0.2.0-alpha.1338
  - @brains/runtime-state@0.2.0-alpha.1338
  - @brains/scheduler@0.2.0-alpha.1338
  - @brains/templates@0.2.0-alpha.1338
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
  - @brains/plugins@0.2.0-alpha.1337
  - @brains/utils@0.2.0-alpha.1337
  - @brains/contracts@0.2.0-alpha.1337
  - @brains/image@0.2.0-alpha.1337
  - @brains/http-host@0.2.0-alpha.1337
  - @brains/site-composition@0.2.0-alpha.1337
  - @brains/templates@0.2.0-alpha.1337
  - @brains/atproto-contracts@0.2.0-alpha.1337
  - @brains/recurring-checks@0.2.0-alpha.1337
  - @brains/runtime-state@0.2.0-alpha.1337
  - @brains/scheduler@0.2.0-alpha.1337
  - @brains/operation-context@0.2.0-alpha.1337

## 0.2.0-alpha.1336

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1336
  - @brains/contracts@0.2.0-alpha.1336
  - @brains/image@0.2.0-alpha.1336
  - @brains/operation-context@0.2.0-alpha.1336
  - @brains/site-composition@0.2.0-alpha.1336
  - @brains/utils@0.2.0-alpha.1336
  - @brains/http-host@0.2.0-alpha.1336
  - @brains/plugins@0.2.0-alpha.1336
  - @brains/recurring-checks@0.2.0-alpha.1336
  - @brains/runtime-state@0.2.0-alpha.1336
  - @brains/scheduler@0.2.0-alpha.1336
  - @brains/templates@0.2.0-alpha.1336

## 0.2.0-alpha.1335

### Patch Changes

- [#2190](https://github.com/rizom-ai/brains/pull/2190) [`2d489d1`](https://github.com/rizom-ai/brains/commit/2d489d140dcf5a7e165014896bfbaff9df57c73d) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A new event is Restricted until someone opens it, however it is made. Studio's editor, a file put on the drive and an imported file that names no audience made it Public, so it was in the public calendar at `/calendar/public.ics` for anyone. An entity type now says where its new entries start (`defaultVisibility`), and Studio, the drive, the importer and `system_create` all start there.

  Opportunities are always Restricted. Studio leaves out the audience selector, and a request to store an opportunity at another level explains why it was refused. Decisions and insights start Shared, and nobody can make a new one Public.

  Entries you already have keep the audience they have. To find events that became public this way, open **Library → Events** in Studio and set the visibility filter to Public. The files of public events, decisions and insights now say `visibility: public`. The brain adds that line to the files it has when it starts, and the audience stays the same.

- Updated dependencies [[`2d489d1`](https://github.com/rizom-ai/brains/commit/2d489d140dcf5a7e165014896bfbaff9df57c73d)]:
  - @brains/plugins@0.2.0-alpha.1335
  - @brains/image@0.2.0-alpha.1335
  - @brains/http-host@0.2.0-alpha.1335
  - @brains/atproto-contracts@0.2.0-alpha.1335
  - @brains/contracts@0.2.0-alpha.1335
  - @brains/operation-context@0.2.0-alpha.1335
  - @brains/site-composition@0.2.0-alpha.1335
  - @brains/utils@0.2.0-alpha.1335
  - @brains/recurring-checks@0.2.0-alpha.1335
  - @brains/runtime-state@0.2.0-alpha.1335
  - @brains/scheduler@0.2.0-alpha.1335
  - @brains/templates@0.2.0-alpha.1335

## 0.2.0-alpha.1334

### Patch Changes

- [#2189](https://github.com/rizom-ai/brains/pull/2189) [`304ea7b`](https://github.com/rizom-ai/brains/commit/304ea7bedb31b8b6152d47628dcd43412e73fe1d) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A picture, PDF, social image or translation that came from an entry is no longer readable by someone who cannot read the entry. Until now an image fetched for a private note was public, with the note's title and the image's address. The PDF of a post stayed downloadable for the team after the post was made private, and so did a picture uploaded into a private note. An entry with an emoji in its id left its translations public.

  These files now follow their entry wherever they are listed, searched, opened or downloaded. A file that came from several entries is readable by anyone who can read one of them. When the entry is made public again, its files are readable again. A group that an entry is kept for can read them too.

  A file of its own, such as a library picture, a logo or a profile picture, keeps its own audience whichever entries show it. A file made from an entry that no longer exists is readable by Admins only.

  PDFs, social images, generated pictures and most fetched images from before this release follow their entry too. Pictures uploaded into an entry and stock photos from before this release keep the audience they have, because the brain did not record where they came from. An Admin can find them in Studio under Library → Images, with the Visibility filter on Public.

- Updated dependencies [[`2fe6fd8`](https://github.com/rizom-ai/brains/commit/2fe6fd8a0ffade0382524023be055b1325f1e768), [`6919c88`](https://github.com/rizom-ai/brains/commit/6919c885131914f44b615586d0f0b46f3dfb2cda), [`304ea7b`](https://github.com/rizom-ai/brains/commit/304ea7bedb31b8b6152d47628dcd43412e73fe1d)]:
  - @brains/contracts@0.2.0-alpha.1334
  - @brains/http-host@0.2.0-alpha.1334
  - @brains/utils@0.2.0-alpha.1334
  - @brains/plugins@0.2.0-alpha.1334
  - @brains/atproto-contracts@0.2.0-alpha.1334
  - @brains/operation-context@0.2.0-alpha.1334
  - @brains/site-composition@0.2.0-alpha.1334
  - @brains/templates@0.2.0-alpha.1334
  - @brains/image@0.2.0-alpha.1334
  - @brains/recurring-checks@0.2.0-alpha.1334
  - @brains/runtime-state@0.2.0-alpha.1334
  - @brains/scheduler@0.2.0-alpha.1334

## 0.2.0-alpha.1333

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.1333
  - @brains/image@0.2.0-alpha.1333
  - @brains/http-host@0.2.0-alpha.1333
  - @brains/atproto-contracts@0.2.0-alpha.1333
  - @brains/contracts@0.2.0-alpha.1333
  - @brains/operation-context@0.2.0-alpha.1333
  - @brains/site-composition@0.2.0-alpha.1333
  - @brains/utils@0.2.0-alpha.1333
  - @brains/recurring-checks@0.2.0-alpha.1333
  - @brains/runtime-state@0.2.0-alpha.1333
  - @brains/scheduler@0.2.0-alpha.1333
  - @brains/templates@0.2.0-alpha.1333

## 0.2.0-alpha.1332

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1332
  - @brains/contracts@0.2.0-alpha.1332
  - @brains/image@0.2.0-alpha.1332
  - @brains/operation-context@0.2.0-alpha.1332
  - @brains/site-composition@0.2.0-alpha.1332
  - @brains/utils@0.2.0-alpha.1332
  - @brains/http-host@0.2.0-alpha.1332
  - @brains/plugins@0.2.0-alpha.1332
  - @brains/recurring-checks@0.2.0-alpha.1332
  - @brains/runtime-state@0.2.0-alpha.1332
  - @brains/scheduler@0.2.0-alpha.1332
  - @brains/templates@0.2.0-alpha.1332

## 0.2.0-alpha.1331

### Patch Changes

- [#2187](https://github.com/rizom-ai/brains/pull/2187) [`3d0feee`](https://github.com/rizom-ai/brains/commit/3d0feee3ccbf26c2e31f19a5a67a9159676bf253) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Importing a file no longer takes out what its author wrote. A note with a header field the brain does not accept, such as `status: done` from Obsidian, keeps its title and that field; where a type would put its own value there instead, the file is left untouched and an issue names the file and the field. An edit no longer changes what the other header values say (`01234` stays `01234`, not `668`) and keeps the comments above them, a header under a blank first line is read, so its `visibility: restricted` counts, and a private or group note keeps the indentation of its first line.
- Updated dependencies [[`3d0feee`](https://github.com/rizom-ai/brains/commit/3d0feee3ccbf26c2e31f19a5a67a9159676bf253)]:
  - @brains/utils@0.2.0-alpha.1331
  - @brains/plugins@0.2.0-alpha.1331
  - @brains/atproto-contracts@0.2.0-alpha.1331
  - @brains/contracts@0.2.0-alpha.1331
  - @brains/image@0.2.0-alpha.1331
  - @brains/site-composition@0.2.0-alpha.1331
  - @brains/http-host@0.2.0-alpha.1331
  - @brains/recurring-checks@0.2.0-alpha.1331
  - @brains/runtime-state@0.2.0-alpha.1331
  - @brains/scheduler@0.2.0-alpha.1331
  - @brains/templates@0.2.0-alpha.1331
  - @brains/operation-context@0.2.0-alpha.1331

## 0.2.0-alpha.1330

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1330
  - @brains/contracts@0.2.0-alpha.1330
  - @brains/image@0.2.0-alpha.1330
  - @brains/operation-context@0.2.0-alpha.1330
  - @brains/site-composition@0.2.0-alpha.1330
  - @brains/utils@0.2.0-alpha.1330
  - @brains/http-host@0.2.0-alpha.1330
  - @brains/plugins@0.2.0-alpha.1330
  - @brains/recurring-checks@0.2.0-alpha.1330
  - @brains/runtime-state@0.2.0-alpha.1330
  - @brains/scheduler@0.2.0-alpha.1330
  - @brains/templates@0.2.0-alpha.1330

## 0.2.0-alpha.1329

### Patch Changes

- Updated dependencies [[`4d1b89d`](https://github.com/rizom-ai/brains/commit/4d1b89dcc0a89a1088b561afbb20a8554ddb71ba)]:
  - @brains/contracts@0.2.0-alpha.1329
  - @brains/plugins@0.2.0-alpha.1329
  - @brains/utils@0.2.0-alpha.1329
  - @brains/atproto-contracts@0.2.0-alpha.1329
  - @brains/operation-context@0.2.0-alpha.1329
  - @brains/site-composition@0.2.0-alpha.1329
  - @brains/http-host@0.2.0-alpha.1329
  - @brains/templates@0.2.0-alpha.1329
  - @brains/image@0.2.0-alpha.1329
  - @brains/recurring-checks@0.2.0-alpha.1329
  - @brains/runtime-state@0.2.0-alpha.1329
  - @brains/scheduler@0.2.0-alpha.1329

## 0.2.0-alpha.1328

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1328
  - @brains/contracts@0.2.0-alpha.1328
  - @brains/image@0.2.0-alpha.1328
  - @brains/operation-context@0.2.0-alpha.1328
  - @brains/site-composition@0.2.0-alpha.1328
  - @brains/utils@0.2.0-alpha.1328
  - @brains/http-host@0.2.0-alpha.1328
  - @brains/plugins@0.2.0-alpha.1328
  - @brains/recurring-checks@0.2.0-alpha.1328
  - @brains/runtime-state@0.2.0-alpha.1328
  - @brains/scheduler@0.2.0-alpha.1328
  - @brains/templates@0.2.0-alpha.1328

## 0.2.0-alpha.1327

### Patch Changes

- Updated dependencies [[`90e364f`](https://github.com/rizom-ai/brains/commit/90e364f323e6aecf3e1e1720e57646ad4d92dcb5)]:
  - @brains/utils@0.2.0-alpha.1327
  - @brains/contracts@0.2.0-alpha.1327
  - @brains/atproto-contracts@0.2.0-alpha.1327
  - @brains/image@0.2.0-alpha.1327
  - @brains/site-composition@0.2.0-alpha.1327
  - @brains/http-host@0.2.0-alpha.1327
  - @brains/plugins@0.2.0-alpha.1327
  - @brains/recurring-checks@0.2.0-alpha.1327
  - @brains/runtime-state@0.2.0-alpha.1327
  - @brains/scheduler@0.2.0-alpha.1327
  - @brains/templates@0.2.0-alpha.1327
  - @brains/operation-context@0.2.0-alpha.1327

## 0.2.0-alpha.1326

### Patch Changes

- [#2183](https://github.com/rizom-ai/brains/pull/2183) [`49c0851`](https://github.com/rizom-ai/brains/commit/49c0851032ecbc048f08aa3975628b7d7dedf709) Thanks [@yeehaa123](https://github.com/yeehaa123)! - One visitor can no longer use up the public budget or close a form for everyone. A computer that dropped its cookie before every question was a new visitor each time, and a question it walked away from was charged the full $0.05 cap, so a $10 month was gone in about six minutes and Ask closed for everyone. Everyone behind one internet connection now counts together: at most 20 questions an hour and 60 a day, two at a time, 20 open browser sessions, and 2% of the monthly budget in an hour or 3% in a day. A visitor past that is told that too much came from their network and when to come back, and everyone else is still answered. A question is charged what it cost: one whose visitor leaves is finished and charged as usual, and one that fails is charged for the AI calls it finished. The cap is left for a cost nobody can know. The contact form, quizzes and every other form on the site take at most a quarter of their hourly limit from one network, 25 submissions and 250 page views, where one visitor could use all of it; `intake.admission` in `brain.yaml` still overrides that. A brain behind a proxy that `http.proxy` does not name sees every visitor at the proxy's address. It keeps only the limits for the whole site then, newsletter sign-up included, and says so once in its log and as the warning `shell:visitor-address` in `/health/operate`. The generated deployment, with Cloudflare in front, needs no setting.
- Updated dependencies [[`49c0851`](https://github.com/rizom-ai/brains/commit/49c0851032ecbc048f08aa3975628b7d7dedf709)]:
  - @brains/contracts@0.2.0-alpha.1326
  - @brains/http-host@0.2.0-alpha.1326
  - @brains/utils@0.2.0-alpha.1326
  - @brains/plugins@0.2.0-alpha.1326
  - @brains/atproto-contracts@0.2.0-alpha.1326
  - @brains/operation-context@0.2.0-alpha.1326
  - @brains/site-composition@0.2.0-alpha.1326
  - @brains/templates@0.2.0-alpha.1326
  - @brains/image@0.2.0-alpha.1326
  - @brains/recurring-checks@0.2.0-alpha.1326
  - @brains/runtime-state@0.2.0-alpha.1326
  - @brains/scheduler@0.2.0-alpha.1326

## 0.2.0-alpha.1325

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1325
  - @brains/contracts@0.2.0-alpha.1325
  - @brains/image@0.2.0-alpha.1325
  - @brains/operation-context@0.2.0-alpha.1325
  - @brains/site-composition@0.2.0-alpha.1325
  - @brains/utils@0.2.0-alpha.1325
  - @brains/http-host@0.2.0-alpha.1325
  - @brains/plugins@0.2.0-alpha.1325
  - @brains/recurring-checks@0.2.0-alpha.1325
  - @brains/runtime-state@0.2.0-alpha.1325
  - @brains/scheduler@0.2.0-alpha.1325
  - @brains/templates@0.2.0-alpha.1325

## 0.2.0-alpha.1324

### Patch Changes

- Updated dependencies []:
  - @brains/image@0.2.0-alpha.1324
  - @brains/plugins@0.2.0-alpha.1324
  - @brains/http-host@0.2.0-alpha.1324
  - @brains/atproto-contracts@0.2.0-alpha.1324
  - @brains/contracts@0.2.0-alpha.1324
  - @brains/operation-context@0.2.0-alpha.1324
  - @brains/site-composition@0.2.0-alpha.1324
  - @brains/utils@0.2.0-alpha.1324
  - @brains/recurring-checks@0.2.0-alpha.1324
  - @brains/runtime-state@0.2.0-alpha.1324
  - @brains/scheduler@0.2.0-alpha.1324
  - @brains/templates@0.2.0-alpha.1324

## 0.2.0-alpha.1323

### Patch Changes

- Updated dependencies [[`01a0985`](https://github.com/rizom-ai/brains/commit/01a0985dcca0b01918c8580e0570ee6055d5594a)]:
  - @brains/utils@0.2.0-alpha.1323
  - @brains/atproto-contracts@0.2.0-alpha.1323
  - @brains/contracts@0.2.0-alpha.1323
  - @brains/image@0.2.0-alpha.1323
  - @brains/site-composition@0.2.0-alpha.1323
  - @brains/http-host@0.2.0-alpha.1323
  - @brains/plugins@0.2.0-alpha.1323
  - @brains/recurring-checks@0.2.0-alpha.1323
  - @brains/runtime-state@0.2.0-alpha.1323
  - @brains/scheduler@0.2.0-alpha.1323
  - @brains/templates@0.2.0-alpha.1323
  - @brains/operation-context@0.2.0-alpha.1323

## 0.2.0-alpha.1322

### Patch Changes

- Updated dependencies [[`4cacfeb`](https://github.com/rizom-ai/brains/commit/4cacfeb94af485d090f28feb1dd3defc75a1796c)]:
  - @brains/plugins@0.2.0-alpha.1322
  - @brains/contracts@0.2.0-alpha.1322
  - @brains/image@0.2.0-alpha.1322
  - @brains/http-host@0.2.0-alpha.1322
  - @brains/atproto-contracts@0.2.0-alpha.1322
  - @brains/operation-context@0.2.0-alpha.1322
  - @brains/site-composition@0.2.0-alpha.1322
  - @brains/templates@0.2.0-alpha.1322
  - @brains/recurring-checks@0.2.0-alpha.1322
  - @brains/utils@0.2.0-alpha.1322
  - @brains/runtime-state@0.2.0-alpha.1322
  - @brains/scheduler@0.2.0-alpha.1322

## 0.2.0-alpha.1321

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1321
  - @brains/contracts@0.2.0-alpha.1321
  - @brains/image@0.2.0-alpha.1321
  - @brains/operation-context@0.2.0-alpha.1321
  - @brains/site-composition@0.2.0-alpha.1321
  - @brains/utils@0.2.0-alpha.1321
  - @brains/http-host@0.2.0-alpha.1321
  - @brains/plugins@0.2.0-alpha.1321
  - @brains/recurring-checks@0.2.0-alpha.1321
  - @brains/runtime-state@0.2.0-alpha.1321
  - @brains/scheduler@0.2.0-alpha.1321
  - @brains/templates@0.2.0-alpha.1321

## 0.2.0-alpha.1320

### Patch Changes

- Updated dependencies [[`82cabaf`](https://github.com/rizom-ai/brains/commit/82cabafa11d9e9f0a01c3d996ec31611e67d7cb3), [`2d3486f`](https://github.com/rizom-ai/brains/commit/2d3486f8caa154ed2f91c272d6cd9b0eef7be285), [`9985f8d`](https://github.com/rizom-ai/brains/commit/9985f8d4f5610d96407bcda981a32b306a8aead4), [`82cabaf`](https://github.com/rizom-ai/brains/commit/82cabafa11d9e9f0a01c3d996ec31611e67d7cb3)]:
  - @brains/contracts@0.2.0-alpha.1320
  - @brains/plugins@0.2.0-alpha.1320
  - @brains/runtime-state@0.2.0-alpha.1320
  - @brains/image@0.2.0-alpha.1320
  - @brains/atproto-contracts@0.2.0-alpha.1320
  - @brains/operation-context@0.2.0-alpha.1320
  - @brains/site-composition@0.2.0-alpha.1320
  - @brains/http-host@0.2.0-alpha.1320
  - @brains/templates@0.2.0-alpha.1320
  - @brains/recurring-checks@0.2.0-alpha.1320
  - @brains/utils@0.2.0-alpha.1320
  - @brains/scheduler@0.2.0-alpha.1320

## 0.2.0-alpha.1319

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1319
  - @brains/contracts@0.2.0-alpha.1319
  - @brains/image@0.2.0-alpha.1319
  - @brains/operation-context@0.2.0-alpha.1319
  - @brains/site-composition@0.2.0-alpha.1319
  - @brains/utils@0.2.0-alpha.1319
  - @brains/http-host@0.2.0-alpha.1319
  - @brains/plugins@0.2.0-alpha.1319
  - @brains/recurring-checks@0.2.0-alpha.1319
  - @brains/runtime-state@0.2.0-alpha.1319
  - @brains/scheduler@0.2.0-alpha.1319
  - @brains/templates@0.2.0-alpha.1319

## 0.2.0-alpha.1318

### Patch Changes

- Updated dependencies [[`e9bb7bc`](https://github.com/rizom-ai/brains/commit/e9bb7bc3214cb0cd5c1e7a18a3c9ed44ad9eb69b)]:
  - @brains/plugins@0.2.0-alpha.1318
  - @brains/image@0.2.0-alpha.1318
  - @brains/http-host@0.2.0-alpha.1318
  - @brains/atproto-contracts@0.2.0-alpha.1318
  - @brains/contracts@0.2.0-alpha.1318
  - @brains/operation-context@0.2.0-alpha.1318
  - @brains/site-composition@0.2.0-alpha.1318
  - @brains/utils@0.2.0-alpha.1318
  - @brains/recurring-checks@0.2.0-alpha.1318
  - @brains/runtime-state@0.2.0-alpha.1318
  - @brains/scheduler@0.2.0-alpha.1318
  - @brains/templates@0.2.0-alpha.1318

## 0.2.0-alpha.1317

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1317
  - @brains/contracts@0.2.0-alpha.1317
  - @brains/image@0.2.0-alpha.1317
  - @brains/operation-context@0.2.0-alpha.1317
  - @brains/site-composition@0.2.0-alpha.1317
  - @brains/utils@0.2.0-alpha.1317
  - @brains/http-host@0.2.0-alpha.1317
  - @brains/plugins@0.2.0-alpha.1317
  - @brains/recurring-checks@0.2.0-alpha.1317
  - @brains/runtime-state@0.2.0-alpha.1317
  - @brains/scheduler@0.2.0-alpha.1317
  - @brains/templates@0.2.0-alpha.1317

## 0.2.0-alpha.1316

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.1316
  - @brains/image@0.2.0-alpha.1316
  - @brains/http-host@0.2.0-alpha.1316
  - @brains/atproto-contracts@0.2.0-alpha.1316
  - @brains/contracts@0.2.0-alpha.1316
  - @brains/operation-context@0.2.0-alpha.1316
  - @brains/site-composition@0.2.0-alpha.1316
  - @brains/utils@0.2.0-alpha.1316
  - @brains/recurring-checks@0.2.0-alpha.1316
  - @brains/runtime-state@0.2.0-alpha.1316
  - @brains/scheduler@0.2.0-alpha.1316
  - @brains/templates@0.2.0-alpha.1316

## 0.2.0-alpha.1315

### Patch Changes

- Updated dependencies [[`b1e3b74`](https://github.com/rizom-ai/brains/commit/b1e3b74a77c1a1de39275dc2bc25e15484f551f6), [`3d41b1b`](https://github.com/rizom-ai/brains/commit/3d41b1bc4e2dfcde946fb50e47779cbd41af63f4)]:
  - @brains/utils@0.2.0-alpha.1315
  - @brains/plugins@0.2.0-alpha.1315
  - @brains/recurring-checks@0.2.0-alpha.1315
  - @brains/atproto-contracts@0.2.0-alpha.1315
  - @brains/contracts@0.2.0-alpha.1315
  - @brains/image@0.2.0-alpha.1315
  - @brains/site-composition@0.2.0-alpha.1315
  - @brains/http-host@0.2.0-alpha.1315
  - @brains/runtime-state@0.2.0-alpha.1315
  - @brains/scheduler@0.2.0-alpha.1315
  - @brains/templates@0.2.0-alpha.1315
  - @brains/operation-context@0.2.0-alpha.1315

## 0.2.0-alpha.1314

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1314
  - @brains/contracts@0.2.0-alpha.1314
  - @brains/image@0.2.0-alpha.1314
  - @brains/operation-context@0.2.0-alpha.1314
  - @brains/site-composition@0.2.0-alpha.1314
  - @brains/utils@0.2.0-alpha.1314
  - @brains/http-host@0.2.0-alpha.1314
  - @brains/plugins@0.2.0-alpha.1314
  - @brains/recurring-checks@0.2.0-alpha.1314
  - @brains/runtime-state@0.2.0-alpha.1314
  - @brains/scheduler@0.2.0-alpha.1314
  - @brains/templates@0.2.0-alpha.1314

## 0.2.0-alpha.1313

### Patch Changes

- Updated dependencies [[`6d7061f`](https://github.com/rizom-ai/brains/commit/6d7061f8be7c784564d94672f662d7e24dd60f9b)]:
  - @brains/contracts@0.2.0-alpha.1313
  - @brains/utils@0.2.0-alpha.1313
  - @brains/atproto-contracts@0.2.0-alpha.1313
  - @brains/operation-context@0.2.0-alpha.1313
  - @brains/site-composition@0.2.0-alpha.1313
  - @brains/http-host@0.2.0-alpha.1313
  - @brains/plugins@0.2.0-alpha.1313
  - @brains/templates@0.2.0-alpha.1313
  - @brains/image@0.2.0-alpha.1313
  - @brains/recurring-checks@0.2.0-alpha.1313
  - @brains/runtime-state@0.2.0-alpha.1313
  - @brains/scheduler@0.2.0-alpha.1313

## 0.2.0-alpha.1312

### Patch Changes

- Updated dependencies [[`c08b41a`](https://github.com/rizom-ai/brains/commit/c08b41acf67da2205854d4dfbd6791415ec2714c)]:
  - @brains/plugins@0.2.0-alpha.1312
  - @brains/image@0.2.0-alpha.1312
  - @brains/http-host@0.2.0-alpha.1312
  - @brains/atproto-contracts@0.2.0-alpha.1312
  - @brains/contracts@0.2.0-alpha.1312
  - @brains/operation-context@0.2.0-alpha.1312
  - @brains/site-composition@0.2.0-alpha.1312
  - @brains/utils@0.2.0-alpha.1312
  - @brains/recurring-checks@0.2.0-alpha.1312
  - @brains/runtime-state@0.2.0-alpha.1312
  - @brains/scheduler@0.2.0-alpha.1312
  - @brains/templates@0.2.0-alpha.1312

## 0.2.0-alpha.1311

### Patch Changes

- Updated dependencies [[`83d1988`](https://github.com/rizom-ai/brains/commit/83d198857027cb15f0bf7c8dd5bb4e492b35c471)]:
  - @brains/contracts@0.2.0-alpha.1311
  - @brains/atproto-contracts@0.2.0-alpha.1311
  - @brains/operation-context@0.2.0-alpha.1311
  - @brains/site-composition@0.2.0-alpha.1311
  - @brains/http-host@0.2.0-alpha.1311
  - @brains/plugins@0.2.0-alpha.1311
  - @brains/templates@0.2.0-alpha.1311
  - @brains/image@0.2.0-alpha.1311
  - @brains/recurring-checks@0.2.0-alpha.1311
  - @brains/utils@0.2.0-alpha.1311
  - @brains/runtime-state@0.2.0-alpha.1311
  - @brains/scheduler@0.2.0-alpha.1311

## 0.2.0-alpha.1310

### Patch Changes

- [#2159](https://github.com/rizom-ai/brains/pull/2159) [`4883bd5`](https://github.com/rizom-ai/brains/commit/4883bd52b121bbce395a25c53772196e601fe549) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Studio's menu has seven sections: Home, Work, Library, Publishing, Chat, Brain and Settings. Every page has one place and one name, the same in the menu, in the path at the top and in search. A section's name opens its own page: Work shows what is due and what moved, Library the newest entries, Publishing what is on its way out and what went out. The arrow beside a name lists the section's pages without leaving where you are.

  Pages about one thing are now tabs of one page, such as Identity. A page's settings are behind ••• beside the path. On a phone, ☰ opens the same menu. Projects can also be seen as a board, and the publishing queue as a board or a calendar. Administration is now called People, Content sync is Sync, Publishing is Queue and History is Activity. Decisions and newsletters are listed by their title everywhere instead of their file name.

- Updated dependencies [[`4883bd5`](https://github.com/rizom-ai/brains/commit/4883bd52b121bbce395a25c53772196e601fe549)]:
  - @brains/contracts@0.2.0-alpha.1310
  - @brains/plugins@0.2.0-alpha.1310
  - @brains/atproto-contracts@0.2.0-alpha.1310
  - @brains/operation-context@0.2.0-alpha.1310
  - @brains/site-composition@0.2.0-alpha.1310
  - @brains/http-host@0.2.0-alpha.1310
  - @brains/templates@0.2.0-alpha.1310
  - @brains/image@0.2.0-alpha.1310
  - @brains/recurring-checks@0.2.0-alpha.1310
  - @brains/utils@0.2.0-alpha.1310
  - @brains/runtime-state@0.2.0-alpha.1310
  - @brains/scheduler@0.2.0-alpha.1310

## 0.2.0-alpha.1309

### Patch Changes

- [#2157](https://github.com/rizom-ai/brains/pull/2157) [`2bc03f1`](https://github.com/rizom-ai/brains/commit/2bc03f1c338c59842ca74a40a50e10f58e6f3af0) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Text you paste under a line like "Save this as a note. Keep my text." now always keeps its first line. The assistant sometimes started the saved text one line too late, so its first paragraph was missing without a word. That is now refused, and the assistant is told where your text starts. It also gets the start right more often on its first try.
- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1309
  - @brains/contracts@0.2.0-alpha.1309
  - @brains/image@0.2.0-alpha.1309
  - @brains/operation-context@0.2.0-alpha.1309
  - @brains/site-composition@0.2.0-alpha.1309
  - @brains/utils@0.2.0-alpha.1309
  - @brains/http-host@0.2.0-alpha.1309
  - @brains/plugins@0.2.0-alpha.1309
  - @brains/recurring-checks@0.2.0-alpha.1309
  - @brains/runtime-state@0.2.0-alpha.1309
  - @brains/scheduler@0.2.0-alpha.1309
  - @brains/templates@0.2.0-alpha.1309

## 0.2.0-alpha.1308

### Patch Changes

- Updated dependencies [[`f589503`](https://github.com/rizom-ai/brains/commit/f58950393173b1b89e565fbda95d849191b7e72a)]:
  - @brains/plugins@0.2.0-alpha.1308
  - @brains/recurring-checks@0.2.0-alpha.1308
  - @brains/image@0.2.0-alpha.1308
  - @brains/http-host@0.2.0-alpha.1308
  - @brains/atproto-contracts@0.2.0-alpha.1308
  - @brains/contracts@0.2.0-alpha.1308
  - @brains/operation-context@0.2.0-alpha.1308
  - @brains/site-composition@0.2.0-alpha.1308
  - @brains/utils@0.2.0-alpha.1308
  - @brains/runtime-state@0.2.0-alpha.1308
  - @brains/scheduler@0.2.0-alpha.1308
  - @brains/templates@0.2.0-alpha.1308

## 0.2.0-alpha.1307

### Patch Changes

- [#2155](https://github.com/rizom-ai/brains/pull/2155) [`0b76a80`](https://github.com/rizom-ai/brains/commit/0b76a803cc953060d04506654327b6c482106841) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Studio says when a public note is not on the site. When the brain could not write a note you asked for and you write it yourself, it stays off the site, so nothing you typed is shown to everyone by accident. The note now says so under its title, and how to show it: set Visibility to Shared and save, then to Public and save again. The same goes for refined notes.

  The other lines about an entry, that it is frozen, superseded or read by others too, also stand under its title now. They were below the save bar, partly off the screen.

- Updated dependencies []:
  - @brains/image@0.2.0-alpha.1307
  - @brains/plugins@0.2.0-alpha.1307
  - @brains/http-host@0.2.0-alpha.1307
  - @brains/atproto-contracts@0.2.0-alpha.1307
  - @brains/contracts@0.2.0-alpha.1307
  - @brains/operation-context@0.2.0-alpha.1307
  - @brains/site-composition@0.2.0-alpha.1307
  - @brains/utils@0.2.0-alpha.1307
  - @brains/recurring-checks@0.2.0-alpha.1307
  - @brains/runtime-state@0.2.0-alpha.1307
  - @brains/scheduler@0.2.0-alpha.1307
  - @brains/templates@0.2.0-alpha.1307

## 0.2.0-alpha.1306

### Patch Changes

- [#2154](https://github.com/rizom-ai/brains/pull/2154) [`f206db3`](https://github.com/rizom-ai/brains/commit/f206db39612cb77e5fab5fc3f4b8e3a81d2afef9) Thanks [@yeehaa123](https://github.com/yeehaa123)! - When you ask for something by a name the brain has under another type, it now finds it. "Generate an OG image for project City Pulse" used to stop at "no such project"; it now goes on with the case study of that name. Only entries you may see from where you ask are named.
- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1306
  - @brains/contracts@0.2.0-alpha.1306
  - @brains/image@0.2.0-alpha.1306
  - @brains/operation-context@0.2.0-alpha.1306
  - @brains/site-composition@0.2.0-alpha.1306
  - @brains/utils@0.2.0-alpha.1306
  - @brains/http-host@0.2.0-alpha.1306
  - @brains/plugins@0.2.0-alpha.1306
  - @brains/recurring-checks@0.2.0-alpha.1306
  - @brains/runtime-state@0.2.0-alpha.1306
  - @brains/scheduler@0.2.0-alpha.1306
  - @brains/templates@0.2.0-alpha.1306

## 0.2.0-alpha.1305

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1305
  - @brains/contracts@0.2.0-alpha.1305
  - @brains/image@0.2.0-alpha.1305
  - @brains/operation-context@0.2.0-alpha.1305
  - @brains/site-composition@0.2.0-alpha.1305
  - @brains/utils@0.2.0-alpha.1305
  - @brains/http-host@0.2.0-alpha.1305
  - @brains/plugins@0.2.0-alpha.1305
  - @brains/recurring-checks@0.2.0-alpha.1305
  - @brains/runtime-state@0.2.0-alpha.1305
  - @brains/scheduler@0.2.0-alpha.1305
  - @brains/templates@0.2.0-alpha.1305

## 0.2.0-alpha.1304

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1304
  - @brains/contracts@0.2.0-alpha.1304
  - @brains/image@0.2.0-alpha.1304
  - @brains/operation-context@0.2.0-alpha.1304
  - @brains/site-composition@0.2.0-alpha.1304
  - @brains/utils@0.2.0-alpha.1304
  - @brains/http-host@0.2.0-alpha.1304
  - @brains/plugins@0.2.0-alpha.1304
  - @brains/recurring-checks@0.2.0-alpha.1304
  - @brains/runtime-state@0.2.0-alpha.1304
  - @brains/scheduler@0.2.0-alpha.1304
  - @brains/templates@0.2.0-alpha.1304

## 0.2.0-alpha.1303

### Patch Changes

- [#2139](https://github.com/rizom-ai/brains/pull/2139) [`d4c0ca2`](https://github.com/rizom-ai/brains/commit/d4c0ca2fba1b1a749bee8c09d98e537198e025db) Thanks [@yeehaa123](https://github.com/yeehaa123)! - "Save this as a portfolio project" saves a case study again. Since portfolio projects became case studies, the brain tried to save a team project instead, and nothing was kept. Asking for a project's printable PDF finds the case study too.
- Updated dependencies [[`cecc9e2`](https://github.com/rizom-ai/brains/commit/cecc9e25c3a6afd5a20e4f383d0a29bdbf18066a), [`c712559`](https://github.com/rizom-ai/brains/commit/c7125598aac4b58bbd33fe6da9a620a7ecb16fb1)]:
  - @brains/plugins@0.2.0-alpha.1303
  - @brains/contracts@0.2.0-alpha.1303
  - @brains/utils@0.2.0-alpha.1303
  - @brains/image@0.2.0-alpha.1303
  - @brains/http-host@0.2.0-alpha.1303
  - @brains/atproto-contracts@0.2.0-alpha.1303
  - @brains/operation-context@0.2.0-alpha.1303
  - @brains/site-composition@0.2.0-alpha.1303
  - @brains/templates@0.2.0-alpha.1303
  - @brains/recurring-checks@0.2.0-alpha.1303
  - @brains/runtime-state@0.2.0-alpha.1303
  - @brains/scheduler@0.2.0-alpha.1303

## 0.2.0-alpha.1302

### Patch Changes

- [#2135](https://github.com/rizom-ai/brains/pull/2135) [`71cb95b`](https://github.com/rizom-ai/brains/commit/71cb95b9e2ac5a6eccc5fcea46a6cba5fcaed13b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Connect a service in Studio in one step. **Connect** and **Save changes** always checked the account themselves, so the separate **Test connection** and the review after it are gone. The GitHub connection shows that a sync is done without a reload, and no longer names the former repository as the current one after a move.
- Updated dependencies [[`71cb95b`](https://github.com/rizom-ai/brains/commit/71cb95b9e2ac5a6eccc5fcea46a6cba5fcaed13b)]:
  - @brains/contracts@0.2.0-alpha.1302
  - @brains/plugins@0.2.0-alpha.1302
  - @brains/atproto-contracts@0.2.0-alpha.1302
  - @brains/operation-context@0.2.0-alpha.1302
  - @brains/site-composition@0.2.0-alpha.1302
  - @brains/http-host@0.2.0-alpha.1302
  - @brains/templates@0.2.0-alpha.1302
  - @brains/image@0.2.0-alpha.1302
  - @brains/recurring-checks@0.2.0-alpha.1302
  - @brains/utils@0.2.0-alpha.1302
  - @brains/runtime-state@0.2.0-alpha.1302
  - @brains/scheduler@0.2.0-alpha.1302

## 0.2.0-alpha.1301

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.1301
  - @brains/image@0.2.0-alpha.1301
  - @brains/http-host@0.2.0-alpha.1301
  - @brains/atproto-contracts@0.2.0-alpha.1301
  - @brains/contracts@0.2.0-alpha.1301
  - @brains/operation-context@0.2.0-alpha.1301
  - @brains/site-composition@0.2.0-alpha.1301
  - @brains/utils@0.2.0-alpha.1301
  - @brains/recurring-checks@0.2.0-alpha.1301
  - @brains/runtime-state@0.2.0-alpha.1301
  - @brains/scheduler@0.2.0-alpha.1301
  - @brains/templates@0.2.0-alpha.1301

## 0.2.0-alpha.1300

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1300
  - @brains/contracts@0.2.0-alpha.1300
  - @brains/image@0.2.0-alpha.1300
  - @brains/operation-context@0.2.0-alpha.1300
  - @brains/site-composition@0.2.0-alpha.1300
  - @brains/utils@0.2.0-alpha.1300
  - @brains/http-host@0.2.0-alpha.1300
  - @brains/plugins@0.2.0-alpha.1300
  - @brains/recurring-checks@0.2.0-alpha.1300
  - @brains/runtime-state@0.2.0-alpha.1300
  - @brains/scheduler@0.2.0-alpha.1300
  - @brains/templates@0.2.0-alpha.1300

## 0.2.0-alpha.1299

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1299
  - @brains/contracts@0.2.0-alpha.1299
  - @brains/image@0.2.0-alpha.1299
  - @brains/operation-context@0.2.0-alpha.1299
  - @brains/site-composition@0.2.0-alpha.1299
  - @brains/utils@0.2.0-alpha.1299
  - @brains/http-host@0.2.0-alpha.1299
  - @brains/plugins@0.2.0-alpha.1299
  - @brains/recurring-checks@0.2.0-alpha.1299
  - @brains/runtime-state@0.2.0-alpha.1299
  - @brains/scheduler@0.2.0-alpha.1299
  - @brains/templates@0.2.0-alpha.1299

## 0.2.0-alpha.1298

### Patch Changes

- [#2131](https://github.com/rizom-ai/brains/pull/2131) [`7123d2a`](https://github.com/rizom-ai/brains/commit/7123d2a49136c11418684a692735cea282c28944) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Paste a page under a line such as "Save this as a doc in the Harbor guides section" and the brain keeps the page's heading and files it in the section you named. Before, it sometimes shortened the section's name or left the heading out.
- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.1298
  - @brains/image@0.2.0-alpha.1298
  - @brains/http-host@0.2.0-alpha.1298
  - @brains/atproto-contracts@0.2.0-alpha.1298
  - @brains/contracts@0.2.0-alpha.1298
  - @brains/operation-context@0.2.0-alpha.1298
  - @brains/site-composition@0.2.0-alpha.1298
  - @brains/utils@0.2.0-alpha.1298
  - @brains/recurring-checks@0.2.0-alpha.1298
  - @brains/runtime-state@0.2.0-alpha.1298
  - @brains/scheduler@0.2.0-alpha.1298
  - @brains/templates@0.2.0-alpha.1298

## 0.2.0-alpha.1297

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1297
  - @brains/contracts@0.2.0-alpha.1297
  - @brains/image@0.2.0-alpha.1297
  - @brains/operation-context@0.2.0-alpha.1297
  - @brains/site-composition@0.2.0-alpha.1297
  - @brains/utils@0.2.0-alpha.1297
  - @brains/http-host@0.2.0-alpha.1297
  - @brains/plugins@0.2.0-alpha.1297
  - @brains/recurring-checks@0.2.0-alpha.1297
  - @brains/runtime-state@0.2.0-alpha.1297
  - @brains/scheduler@0.2.0-alpha.1297
  - @brains/templates@0.2.0-alpha.1297

## 0.2.0-alpha.1296

### Patch Changes

- Updated dependencies [[`ac1949a`](https://github.com/rizom-ai/brains/commit/ac1949aa065dd8dd138d0485baf54bc1985b3dea)]:
  - @brains/contracts@0.2.0-alpha.1296
  - @brains/atproto-contracts@0.2.0-alpha.1296
  - @brains/operation-context@0.2.0-alpha.1296
  - @brains/site-composition@0.2.0-alpha.1296
  - @brains/http-host@0.2.0-alpha.1296
  - @brains/plugins@0.2.0-alpha.1296
  - @brains/templates@0.2.0-alpha.1296
  - @brains/image@0.2.0-alpha.1296
  - @brains/recurring-checks@0.2.0-alpha.1296
  - @brains/utils@0.2.0-alpha.1296
  - @brains/runtime-state@0.2.0-alpha.1296
  - @brains/scheduler@0.2.0-alpha.1296

## 0.2.0-alpha.1295

### Patch Changes

- Updated dependencies [[`27d83c9`](https://github.com/rizom-ai/brains/commit/27d83c9f14e81f38e5864837519c90fe49e968d7)]:
  - @brains/plugins@0.2.0-alpha.1295
  - @brains/image@0.2.0-alpha.1295
  - @brains/http-host@0.2.0-alpha.1295
  - @brains/atproto-contracts@0.2.0-alpha.1295
  - @brains/contracts@0.2.0-alpha.1295
  - @brains/operation-context@0.2.0-alpha.1295
  - @brains/site-composition@0.2.0-alpha.1295
  - @brains/utils@0.2.0-alpha.1295
  - @brains/recurring-checks@0.2.0-alpha.1295
  - @brains/runtime-state@0.2.0-alpha.1295
  - @brains/scheduler@0.2.0-alpha.1295
  - @brains/templates@0.2.0-alpha.1295

## 0.2.0-alpha.1294

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1294
  - @brains/contracts@0.2.0-alpha.1294
  - @brains/image@0.2.0-alpha.1294
  - @brains/operation-context@0.2.0-alpha.1294
  - @brains/site-composition@0.2.0-alpha.1294
  - @brains/utils@0.2.0-alpha.1294
  - @brains/http-host@0.2.0-alpha.1294
  - @brains/plugins@0.2.0-alpha.1294
  - @brains/recurring-checks@0.2.0-alpha.1294
  - @brains/runtime-state@0.2.0-alpha.1294
  - @brains/scheduler@0.2.0-alpha.1294
  - @brains/templates@0.2.0-alpha.1294

## 0.2.0-alpha.1293

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1293
  - @brains/contracts@0.2.0-alpha.1293
  - @brains/image@0.2.0-alpha.1293
  - @brains/operation-context@0.2.0-alpha.1293
  - @brains/site-composition@0.2.0-alpha.1293
  - @brains/utils@0.2.0-alpha.1293
  - @brains/http-host@0.2.0-alpha.1293
  - @brains/plugins@0.2.0-alpha.1293
  - @brains/recurring-checks@0.2.0-alpha.1293
  - @brains/runtime-state@0.2.0-alpha.1293
  - @brains/scheduler@0.2.0-alpha.1293
  - @brains/templates@0.2.0-alpha.1293

## 0.2.0-alpha.1292

### Patch Changes

- Updated dependencies [[`1de49c2`](https://github.com/rizom-ai/brains/commit/1de49c221bbcbf3472504c9ac41b0c4e52e04164)]:
  - @brains/contracts@0.2.0-alpha.1292
  - @brains/atproto-contracts@0.2.0-alpha.1292
  - @brains/operation-context@0.2.0-alpha.1292
  - @brains/site-composition@0.2.0-alpha.1292
  - @brains/http-host@0.2.0-alpha.1292
  - @brains/plugins@0.2.0-alpha.1292
  - @brains/templates@0.2.0-alpha.1292
  - @brains/image@0.2.0-alpha.1292
  - @brains/recurring-checks@0.2.0-alpha.1292
  - @brains/utils@0.2.0-alpha.1292
  - @brains/runtime-state@0.2.0-alpha.1292
  - @brains/scheduler@0.2.0-alpha.1292

## 0.2.0-alpha.1291

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1291
  - @brains/contracts@0.2.0-alpha.1291
  - @brains/image@0.2.0-alpha.1291
  - @brains/operation-context@0.2.0-alpha.1291
  - @brains/site-composition@0.2.0-alpha.1291
  - @brains/utils@0.2.0-alpha.1291
  - @brains/http-host@0.2.0-alpha.1291
  - @brains/plugins@0.2.0-alpha.1291
  - @brains/recurring-checks@0.2.0-alpha.1291
  - @brains/runtime-state@0.2.0-alpha.1291
  - @brains/scheduler@0.2.0-alpha.1291
  - @brains/templates@0.2.0-alpha.1291

## 0.2.0-alpha.1290

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1290
  - @brains/contracts@0.2.0-alpha.1290
  - @brains/image@0.2.0-alpha.1290
  - @brains/operation-context@0.2.0-alpha.1290
  - @brains/site-composition@0.2.0-alpha.1290
  - @brains/utils@0.2.0-alpha.1290
  - @brains/http-host@0.2.0-alpha.1290
  - @brains/plugins@0.2.0-alpha.1290
  - @brains/recurring-checks@0.2.0-alpha.1290
  - @brains/runtime-state@0.2.0-alpha.1290
  - @brains/scheduler@0.2.0-alpha.1290
  - @brains/templates@0.2.0-alpha.1290

## 0.2.0-alpha.1289

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1289
  - @brains/contracts@0.2.0-alpha.1289
  - @brains/image@0.2.0-alpha.1289
  - @brains/operation-context@0.2.0-alpha.1289
  - @brains/site-composition@0.2.0-alpha.1289
  - @brains/utils@0.2.0-alpha.1289
  - @brains/http-host@0.2.0-alpha.1289
  - @brains/plugins@0.2.0-alpha.1289
  - @brains/recurring-checks@0.2.0-alpha.1289
  - @brains/runtime-state@0.2.0-alpha.1289
  - @brains/scheduler@0.2.0-alpha.1289
  - @brains/templates@0.2.0-alpha.1289

## 0.2.0-alpha.1288

### Patch Changes

- [#2114](https://github.com/rizom-ai/brains/pull/2114) [`dbef380`](https://github.com/rizom-ai/brains/commit/dbef38043d2f1704edb6b51dca06b62e3911debf) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Connections and chats that change while the brain is busy with them no longer undo each other.

  - Google Calendar: connecting again while an older sync is still running keeps the new connection. After you disconnect, a sync that was still running no longer stores a renewed token. Two syncs asked for at the same time copy a new event to Google once.
  - Followed calendars: when you stop following a calendar and follow another one under the same name, a slow read of the old one no longer replaces the new one's events.
  - LinkedIn posting: when an Admin replaces the LinkedIn app while the Anchor is connecting, the connection fails and asks to connect again. Before, it said it was connected and posting failed.
  - Slack and Matrix: when a changed connection cannot start and the settings from before cannot start either, the brain keeps trying those. Before, the bot stayed silent until someone resumed it or the brain restarted.
  - Chats answered at the same time: a finished job's message waits for the answer in its own chat only. Before, the first answer to finish sent the messages of the other chats too early, and a chat nobody was being answered in had to wait.

- Updated dependencies [[`dbef380`](https://github.com/rizom-ai/brains/commit/dbef38043d2f1704edb6b51dca06b62e3911debf)]:
  - @brains/plugins@0.2.0-alpha.1288
  - @brains/image@0.2.0-alpha.1288
  - @brains/http-host@0.2.0-alpha.1288
  - @brains/atproto-contracts@0.2.0-alpha.1288
  - @brains/contracts@0.2.0-alpha.1288
  - @brains/operation-context@0.2.0-alpha.1288
  - @brains/site-composition@0.2.0-alpha.1288
  - @brains/utils@0.2.0-alpha.1288
  - @brains/recurring-checks@0.2.0-alpha.1288
  - @brains/runtime-state@0.2.0-alpha.1288
  - @brains/scheduler@0.2.0-alpha.1288
  - @brains/templates@0.2.0-alpha.1288

## 0.2.0-alpha.1287

### Patch Changes

- [#2113](https://github.com/rizom-ai/brains/pull/2113) [`5590e4a`](https://github.com/rizom-ai/brains/commit/5590e4a81d83bd80de4b7d859a66d1edd3079009) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Background work recovers better when something goes wrong halfway.

  - A batch of jobs whose start broke off reports that it failed. Before, its progress could stay open forever.
  - Topics, summaries and other derived entries no longer restart from scratch when the brain checks on them at the moment one finishes.
  - A sync that could not queue all its files stops holding derived entries back at once, instead of after half a minute.
  - The health page shows a derivation that was stopped for repeating itself as soon as it is stopped, not after a restart.
  - A brain that was frozen for over a minute registers its database again when it wakes. If a maintenance command took the database meanwhile, the brain stops instead of writing alongside it.
  - A git process that keeps crashing is restarted after ever longer waits, and after three restarts within an hour the brain exits so its host can restart it whole.
  - Stopping the brain also stops a recurring check that was still waiting to be queued.

- Updated dependencies [[`50aa052`](https://github.com/rizom-ai/brains/commit/50aa0521376485f6407057d279c0eb9193195f6c), [`5590e4a`](https://github.com/rizom-ai/brains/commit/5590e4a81d83bd80de4b7d859a66d1edd3079009)]:
  - @brains/plugins@0.2.0-alpha.1287
  - @brains/recurring-checks@0.2.0-alpha.1287
  - @brains/image@0.2.0-alpha.1287
  - @brains/http-host@0.2.0-alpha.1287
  - @brains/atproto-contracts@0.2.0-alpha.1287
  - @brains/contracts@0.2.0-alpha.1287
  - @brains/operation-context@0.2.0-alpha.1287
  - @brains/site-composition@0.2.0-alpha.1287
  - @brains/utils@0.2.0-alpha.1287
  - @brains/runtime-state@0.2.0-alpha.1287
  - @brains/scheduler@0.2.0-alpha.1287
  - @brains/templates@0.2.0-alpha.1287

## 0.2.0-alpha.1286

### Patch Changes

- Updated dependencies []:
  - @brains/image@0.2.0-alpha.1286
  - @brains/plugins@0.2.0-alpha.1286
  - @brains/http-host@0.2.0-alpha.1286
  - @brains/atproto-contracts@0.2.0-alpha.1286
  - @brains/contracts@0.2.0-alpha.1286
  - @brains/operation-context@0.2.0-alpha.1286
  - @brains/site-composition@0.2.0-alpha.1286
  - @brains/utils@0.2.0-alpha.1286
  - @brains/recurring-checks@0.2.0-alpha.1286
  - @brains/runtime-state@0.2.0-alpha.1286
  - @brains/scheduler@0.2.0-alpha.1286
  - @brains/templates@0.2.0-alpha.1286

## 0.2.0-alpha.1285

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1285
  - @brains/contracts@0.2.0-alpha.1285
  - @brains/image@0.2.0-alpha.1285
  - @brains/operation-context@0.2.0-alpha.1285
  - @brains/site-composition@0.2.0-alpha.1285
  - @brains/utils@0.2.0-alpha.1285
  - @brains/http-host@0.2.0-alpha.1285
  - @brains/plugins@0.2.0-alpha.1285
  - @brains/recurring-checks@0.2.0-alpha.1285
  - @brains/runtime-state@0.2.0-alpha.1285
  - @brains/scheduler@0.2.0-alpha.1285
  - @brains/templates@0.2.0-alpha.1285

## 0.2.0-alpha.1284

### Patch Changes

- Updated dependencies [[`c501c01`](https://github.com/rizom-ai/brains/commit/c501c01f3e7bed44797a0ea54e23b144a3a2fafb)]:
  - @brains/utils@0.2.0-alpha.1284
  - @brains/recurring-checks@0.2.0-alpha.1284
  - @brains/atproto-contracts@0.2.0-alpha.1284
  - @brains/contracts@0.2.0-alpha.1284
  - @brains/image@0.2.0-alpha.1284
  - @brains/site-composition@0.2.0-alpha.1284
  - @brains/http-host@0.2.0-alpha.1284
  - @brains/plugins@0.2.0-alpha.1284
  - @brains/runtime-state@0.2.0-alpha.1284
  - @brains/scheduler@0.2.0-alpha.1284
  - @brains/templates@0.2.0-alpha.1284
  - @brains/operation-context@0.2.0-alpha.1284

## 0.2.0-alpha.1283

### Patch Changes

- [#1214](https://github.com/rizom-ai/brains/pull/1214) [`7b1480f`](https://github.com/rizom-ai/brains/commit/7b1480f38461e749625d429ee961817b1c999e36) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The AI `webSearch` setting is removed. It set an Anthropic provider option the SDK does not read, so it never searched the web. No brain behaves differently.
- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.1283
  - @brains/image@0.2.0-alpha.1283
  - @brains/http-host@0.2.0-alpha.1283
  - @brains/atproto-contracts@0.2.0-alpha.1283
  - @brains/contracts@0.2.0-alpha.1283
  - @brains/operation-context@0.2.0-alpha.1283
  - @brains/site-composition@0.2.0-alpha.1283
  - @brains/utils@0.2.0-alpha.1283
  - @brains/recurring-checks@0.2.0-alpha.1283
  - @brains/runtime-state@0.2.0-alpha.1283
  - @brains/scheduler@0.2.0-alpha.1283
  - @brains/templates@0.2.0-alpha.1283

## 0.2.0-alpha.1282

### Patch Changes

- Updated dependencies [[`d3f2822`](https://github.com/rizom-ai/brains/commit/d3f2822882a16960deb769309fd81e555c1fe812)]:
  - @brains/contracts@0.2.0-alpha.1282
  - @brains/atproto-contracts@0.2.0-alpha.1282
  - @brains/operation-context@0.2.0-alpha.1282
  - @brains/site-composition@0.2.0-alpha.1282
  - @brains/http-host@0.2.0-alpha.1282
  - @brains/plugins@0.2.0-alpha.1282
  - @brains/templates@0.2.0-alpha.1282
  - @brains/image@0.2.0-alpha.1282
  - @brains/recurring-checks@0.2.0-alpha.1282
  - @brains/utils@0.2.0-alpha.1282
  - @brains/runtime-state@0.2.0-alpha.1282
  - @brains/scheduler@0.2.0-alpha.1282

## 0.2.0-alpha.1281

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1281
  - @brains/contracts@0.2.0-alpha.1281
  - @brains/image@0.2.0-alpha.1281
  - @brains/operation-context@0.2.0-alpha.1281
  - @brains/site-composition@0.2.0-alpha.1281
  - @brains/utils@0.2.0-alpha.1281
  - @brains/http-host@0.2.0-alpha.1281
  - @brains/plugins@0.2.0-alpha.1281
  - @brains/recurring-checks@0.2.0-alpha.1281
  - @brains/runtime-state@0.2.0-alpha.1281
  - @brains/scheduler@0.2.0-alpha.1281
  - @brains/templates@0.2.0-alpha.1281

## 0.2.0-alpha.1280

### Patch Changes

- Updated dependencies [[`dae4710`](https://github.com/rizom-ai/brains/commit/dae47107f43bea8127ea9c5a7cdfe7059edc0d8c)]:
  - @brains/contracts@0.2.0-alpha.1280
  - @brains/atproto-contracts@0.2.0-alpha.1280
  - @brains/operation-context@0.2.0-alpha.1280
  - @brains/site-composition@0.2.0-alpha.1280
  - @brains/http-host@0.2.0-alpha.1280
  - @brains/plugins@0.2.0-alpha.1280
  - @brains/templates@0.2.0-alpha.1280
  - @brains/image@0.2.0-alpha.1280
  - @brains/recurring-checks@0.2.0-alpha.1280
  - @brains/utils@0.2.0-alpha.1280
  - @brains/runtime-state@0.2.0-alpha.1280
  - @brains/scheduler@0.2.0-alpha.1280

## 0.2.0-alpha.1279

### Patch Changes

- [#2005](https://github.com/rizom-ai/brains/pull/2005) [`2bdee85`](https://github.com/rizom-ai/brains/commit/2bdee85435b05d9cd307fdf6a98b2d77dc89d64a) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Distinguish an explicit request to leave a note when moving a Board card from a reason for the move. Ask for searches of multiple named entity types in parallel.

- [#2005](https://github.com/rizom-ai/brains/pull/2005) [`2bdee85`](https://github.com/rizom-ai/brains/commit/2bdee85435b05d9cd307fdf6a98b2d77dc89d64a) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Let the assistant request a shorter tool list when a standalone directory scan finishes or a standalone save is denied. Compound requests keep their tools without spending a step to restore them. A contact lookup by name should report a miss rather than substitute an unrelated search result. Direct tool permissions and approvals are unchanged.

- [#2005](https://github.com/rizom-ai/brains/pull/2005) [`2bdee85`](https://github.com/rizom-ai/brains/commit/2bdee85435b05d9cd307fdf6a98b2d77dc89d64a) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Guide the assistant to propose requested heading and body replacements together instead of stopping at a title-only metadata change.
- Updated dependencies [[`2bdee85`](https://github.com/rizom-ai/brains/commit/2bdee85435b05d9cd307fdf6a98b2d77dc89d64a)]:
  - @brains/templates@0.2.0-alpha.1279
  - @brains/plugins@0.2.0-alpha.1279
  - @brains/image@0.2.0-alpha.1279
  - @brains/http-host@0.2.0-alpha.1279
  - @brains/recurring-checks@0.2.0-alpha.1279
  - @brains/atproto-contracts@0.2.0-alpha.1279
  - @brains/contracts@0.2.0-alpha.1279
  - @brains/operation-context@0.2.0-alpha.1279
  - @brains/site-composition@0.2.0-alpha.1279
  - @brains/utils@0.2.0-alpha.1279
  - @brains/runtime-state@0.2.0-alpha.1279
  - @brains/scheduler@0.2.0-alpha.1279

## 0.2.0-alpha.1278

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1278
  - @brains/contracts@0.2.0-alpha.1278
  - @brains/image@0.2.0-alpha.1278
  - @brains/operation-context@0.2.0-alpha.1278
  - @brains/site-composition@0.2.0-alpha.1278
  - @brains/utils@0.2.0-alpha.1278
  - @brains/http-host@0.2.0-alpha.1278
  - @brains/plugins@0.2.0-alpha.1278
  - @brains/recurring-checks@0.2.0-alpha.1278
  - @brains/runtime-state@0.2.0-alpha.1278
  - @brains/scheduler@0.2.0-alpha.1278
  - @brains/templates@0.2.0-alpha.1278

## 0.2.0-alpha.1277

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1277
  - @brains/contracts@0.2.0-alpha.1277
  - @brains/image@0.2.0-alpha.1277
  - @brains/operation-context@0.2.0-alpha.1277
  - @brains/site-composition@0.2.0-alpha.1277
  - @brains/utils@0.2.0-alpha.1277
  - @brains/http-host@0.2.0-alpha.1277
  - @brains/plugins@0.2.0-alpha.1277
  - @brains/recurring-checks@0.2.0-alpha.1277
  - @brains/runtime-state@0.2.0-alpha.1277
  - @brains/scheduler@0.2.0-alpha.1277
  - @brains/templates@0.2.0-alpha.1277

## 0.2.0-alpha.1276

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1276
  - @brains/contracts@0.2.0-alpha.1276
  - @brains/image@0.2.0-alpha.1276
  - @brains/operation-context@0.2.0-alpha.1276
  - @brains/site-composition@0.2.0-alpha.1276
  - @brains/utils@0.2.0-alpha.1276
  - @brains/http-host@0.2.0-alpha.1276
  - @brains/plugins@0.2.0-alpha.1276
  - @brains/recurring-checks@0.2.0-alpha.1276
  - @brains/runtime-state@0.2.0-alpha.1276
  - @brains/scheduler@0.2.0-alpha.1276
  - @brains/templates@0.2.0-alpha.1276

## 0.2.0-alpha.1275

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.1275
  - @brains/image@0.2.0-alpha.1275
  - @brains/http-host@0.2.0-alpha.1275
  - @brains/atproto-contracts@0.2.0-alpha.1275
  - @brains/contracts@0.2.0-alpha.1275
  - @brains/operation-context@0.2.0-alpha.1275
  - @brains/site-composition@0.2.0-alpha.1275
  - @brains/utils@0.2.0-alpha.1275
  - @brains/recurring-checks@0.2.0-alpha.1275
  - @brains/runtime-state@0.2.0-alpha.1275
  - @brains/scheduler@0.2.0-alpha.1275
  - @brains/templates@0.2.0-alpha.1275

## 0.2.0-alpha.1274

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1274
  - @brains/contracts@0.2.0-alpha.1274
  - @brains/image@0.2.0-alpha.1274
  - @brains/operation-context@0.2.0-alpha.1274
  - @brains/site-composition@0.2.0-alpha.1274
  - @brains/utils@0.2.0-alpha.1274
  - @brains/http-host@0.2.0-alpha.1274
  - @brains/plugins@0.2.0-alpha.1274
  - @brains/recurring-checks@0.2.0-alpha.1274
  - @brains/runtime-state@0.2.0-alpha.1274
  - @brains/scheduler@0.2.0-alpha.1274
  - @brains/templates@0.2.0-alpha.1274

## 0.2.0-alpha.1273

### Patch Changes

- Updated dependencies [[`01914a6`](https://github.com/rizom-ai/brains/commit/01914a6b14396b94c8421a632471cc5c2414d741)]:
  - @brains/contracts@0.2.0-alpha.1273
  - @brains/atproto-contracts@0.2.0-alpha.1273
  - @brains/operation-context@0.2.0-alpha.1273
  - @brains/site-composition@0.2.0-alpha.1273
  - @brains/http-host@0.2.0-alpha.1273
  - @brains/plugins@0.2.0-alpha.1273
  - @brains/templates@0.2.0-alpha.1273
  - @brains/image@0.2.0-alpha.1273
  - @brains/recurring-checks@0.2.0-alpha.1273
  - @brains/utils@0.2.0-alpha.1273
  - @brains/runtime-state@0.2.0-alpha.1273
  - @brains/scheduler@0.2.0-alpha.1273

## 0.2.0-alpha.1272

### Patch Changes

- [#2078](https://github.com/rizom-ai/brains/pull/2078) [`3238f9e`](https://github.com/rizom-ai/brains/commit/3238f9ea8195218d8c68476f7a409e9edd0ae918) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Studio Cleanup and automatic cleanup now keep an older generated file or empty failed attempt if a saved chat or active job starts using it after review but before deletion. Private messages and job details stay private.
- Updated dependencies []:
  - @brains/image@0.2.0-alpha.1272
  - @brains/plugins@0.2.0-alpha.1272
  - @brains/recurring-checks@0.2.0-alpha.1272
  - @brains/runtime-state@0.2.0-alpha.1272
  - @brains/http-host@0.2.0-alpha.1272
  - @brains/atproto-contracts@0.2.0-alpha.1272
  - @brains/contracts@0.2.0-alpha.1272
  - @brains/operation-context@0.2.0-alpha.1272
  - @brains/site-composition@0.2.0-alpha.1272
  - @brains/utils@0.2.0-alpha.1272
  - @brains/scheduler@0.2.0-alpha.1272
  - @brains/templates@0.2.0-alpha.1272

## 0.2.0-alpha.1271

### Patch Changes

- Updated dependencies [[`5fab596`](https://github.com/rizom-ai/brains/commit/5fab596504979290360ac4f17f8cc21118beea8a), [`38fb9c8`](https://github.com/rizom-ai/brains/commit/38fb9c871d0f5462c6da10dfaee828c4bce47cb3)]:
  - @brains/contracts@0.2.0-alpha.1271
  - @brains/utils@0.2.0-alpha.1271
  - @brains/atproto-contracts@0.2.0-alpha.1271
  - @brains/operation-context@0.2.0-alpha.1271
  - @brains/site-composition@0.2.0-alpha.1271
  - @brains/http-host@0.2.0-alpha.1271
  - @brains/plugins@0.2.0-alpha.1271
  - @brains/templates@0.2.0-alpha.1271
  - @brains/image@0.2.0-alpha.1271
  - @brains/recurring-checks@0.2.0-alpha.1271
  - @brains/runtime-state@0.2.0-alpha.1271
  - @brains/scheduler@0.2.0-alpha.1271

## 0.2.0-alpha.1270

### Patch Changes

- Updated dependencies []:
  - @brains/image@0.2.0-alpha.1270
  - @brains/plugins@0.2.0-alpha.1270
  - @brains/http-host@0.2.0-alpha.1270
  - @brains/atproto-contracts@0.2.0-alpha.1270
  - @brains/contracts@0.2.0-alpha.1270
  - @brains/operation-context@0.2.0-alpha.1270
  - @brains/site-composition@0.2.0-alpha.1270
  - @brains/utils@0.2.0-alpha.1270
  - @brains/recurring-checks@0.2.0-alpha.1270
  - @brains/runtime-state@0.2.0-alpha.1270
  - @brains/scheduler@0.2.0-alpha.1270
  - @brains/templates@0.2.0-alpha.1270

## 0.2.0-alpha.1269

### Patch Changes

- Updated dependencies [[`3774451`](https://github.com/rizom-ai/brains/commit/3774451027fc8cabd3566fc2e4bb388d7865a04a), [`2ead0d0`](https://github.com/rizom-ai/brains/commit/2ead0d024242effe14bad40ce68f3263f81f5b20)]:
  - @brains/plugins@0.2.0-alpha.1269
  - @brains/contracts@0.2.0-alpha.1269
  - @brains/image@0.2.0-alpha.1269
  - @brains/http-host@0.2.0-alpha.1269
  - @brains/atproto-contracts@0.2.0-alpha.1269
  - @brains/operation-context@0.2.0-alpha.1269
  - @brains/site-composition@0.2.0-alpha.1269
  - @brains/templates@0.2.0-alpha.1269
  - @brains/recurring-checks@0.2.0-alpha.1269
  - @brains/utils@0.2.0-alpha.1269
  - @brains/runtime-state@0.2.0-alpha.1269
  - @brains/scheduler@0.2.0-alpha.1269

## 0.2.0-alpha.1268

### Patch Changes

- Updated dependencies [[`1930b86`](https://github.com/rizom-ai/brains/commit/1930b868b0775ad18ef17321408e0c6e026b34d0)]:
  - @brains/contracts@0.2.0-alpha.1268
  - @brains/atproto-contracts@0.2.0-alpha.1268
  - @brains/operation-context@0.2.0-alpha.1268
  - @brains/site-composition@0.2.0-alpha.1268
  - @brains/http-host@0.2.0-alpha.1268
  - @brains/plugins@0.2.0-alpha.1268
  - @brains/templates@0.2.0-alpha.1268
  - @brains/image@0.2.0-alpha.1268
  - @brains/recurring-checks@0.2.0-alpha.1268
  - @brains/utils@0.2.0-alpha.1268
  - @brains/runtime-state@0.2.0-alpha.1268
  - @brains/scheduler@0.2.0-alpha.1268

## 0.2.0-alpha.1267

### Patch Changes

- Updated dependencies [[`8c5c688`](https://github.com/rizom-ai/brains/commit/8c5c688a2675fb5bdc134175da030e0e088126f9)]:
  - @brains/plugins@0.2.0-alpha.1267
  - @brains/image@0.2.0-alpha.1267
  - @brains/http-host@0.2.0-alpha.1267
  - @brains/atproto-contracts@0.2.0-alpha.1267
  - @brains/contracts@0.2.0-alpha.1267
  - @brains/operation-context@0.2.0-alpha.1267
  - @brains/site-composition@0.2.0-alpha.1267
  - @brains/utils@0.2.0-alpha.1267
  - @brains/recurring-checks@0.2.0-alpha.1267
  - @brains/runtime-state@0.2.0-alpha.1267
  - @brains/scheduler@0.2.0-alpha.1267
  - @brains/templates@0.2.0-alpha.1267

## 0.2.0-alpha.1266

### Patch Changes

- Updated dependencies [[`48feaed`](https://github.com/rizom-ai/brains/commit/48feaed2260a46a3cda68e48af26f0d0cb110226)]:
  - @brains/contracts@0.2.0-alpha.1266
  - @brains/utils@0.2.0-alpha.1266
  - @brains/atproto-contracts@0.2.0-alpha.1266
  - @brains/operation-context@0.2.0-alpha.1266
  - @brains/site-composition@0.2.0-alpha.1266
  - @brains/http-host@0.2.0-alpha.1266
  - @brains/plugins@0.2.0-alpha.1266
  - @brains/templates@0.2.0-alpha.1266
  - @brains/image@0.2.0-alpha.1266
  - @brains/recurring-checks@0.2.0-alpha.1266
  - @brains/runtime-state@0.2.0-alpha.1266
  - @brains/scheduler@0.2.0-alpha.1266

## 0.2.0-alpha.1265

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1265
  - @brains/contracts@0.2.0-alpha.1265
  - @brains/image@0.2.0-alpha.1265
  - @brains/operation-context@0.2.0-alpha.1265
  - @brains/site-composition@0.2.0-alpha.1265
  - @brains/utils@0.2.0-alpha.1265
  - @brains/http-host@0.2.0-alpha.1265
  - @brains/plugins@0.2.0-alpha.1265
  - @brains/recurring-checks@0.2.0-alpha.1265
  - @brains/runtime-state@0.2.0-alpha.1265
  - @brains/scheduler@0.2.0-alpha.1265
  - @brains/templates@0.2.0-alpha.1265

## 0.2.0-alpha.1264

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1264
  - @brains/contracts@0.2.0-alpha.1264
  - @brains/image@0.2.0-alpha.1264
  - @brains/operation-context@0.2.0-alpha.1264
  - @brains/site-composition@0.2.0-alpha.1264
  - @brains/utils@0.2.0-alpha.1264
  - @brains/http-host@0.2.0-alpha.1264
  - @brains/plugins@0.2.0-alpha.1264
  - @brains/recurring-checks@0.2.0-alpha.1264
  - @brains/runtime-state@0.2.0-alpha.1264
  - @brains/scheduler@0.2.0-alpha.1264
  - @brains/templates@0.2.0-alpha.1264

## 0.2.0-alpha.1263

### Patch Changes

- Updated dependencies [[`a9d90a1`](https://github.com/rizom-ai/brains/commit/a9d90a165e2febf39c750ad97b3cfa6ed11b0fb6)]:
  - @brains/plugins@0.2.0-alpha.1263
  - @brains/image@0.2.0-alpha.1263
  - @brains/http-host@0.2.0-alpha.1263
  - @brains/atproto-contracts@0.2.0-alpha.1263
  - @brains/contracts@0.2.0-alpha.1263
  - @brains/operation-context@0.2.0-alpha.1263
  - @brains/site-composition@0.2.0-alpha.1263
  - @brains/utils@0.2.0-alpha.1263
  - @brains/recurring-checks@0.2.0-alpha.1263
  - @brains/runtime-state@0.2.0-alpha.1263
  - @brains/scheduler@0.2.0-alpha.1263
  - @brains/templates@0.2.0-alpha.1263

## 0.2.0-alpha.1262

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1262
  - @brains/contracts@0.2.0-alpha.1262
  - @brains/image@0.2.0-alpha.1262
  - @brains/operation-context@0.2.0-alpha.1262
  - @brains/site-composition@0.2.0-alpha.1262
  - @brains/utils@0.2.0-alpha.1262
  - @brains/http-host@0.2.0-alpha.1262
  - @brains/plugins@0.2.0-alpha.1262
  - @brains/recurring-checks@0.2.0-alpha.1262
  - @brains/runtime-state@0.2.0-alpha.1262
  - @brains/scheduler@0.2.0-alpha.1262
  - @brains/templates@0.2.0-alpha.1262

## 0.2.0-alpha.1261

### Patch Changes

- Updated dependencies [[`6337b44`](https://github.com/rizom-ai/brains/commit/6337b441292c78843f4bbf587b24e483fbd5178c)]:
  - @brains/utils@0.2.0-alpha.1261
  - @brains/atproto-contracts@0.2.0-alpha.1261
  - @brains/contracts@0.2.0-alpha.1261
  - @brains/image@0.2.0-alpha.1261
  - @brains/site-composition@0.2.0-alpha.1261
  - @brains/http-host@0.2.0-alpha.1261
  - @brains/plugins@0.2.0-alpha.1261
  - @brains/recurring-checks@0.2.0-alpha.1261
  - @brains/runtime-state@0.2.0-alpha.1261
  - @brains/scheduler@0.2.0-alpha.1261
  - @brains/templates@0.2.0-alpha.1261
  - @brains/operation-context@0.2.0-alpha.1261

## 0.2.0-alpha.1260

### Patch Changes

- [#2040](https://github.com/rizom-ai/brains/pull/2040) [`cfeac43`](https://github.com/rizom-ai/brains/commit/cfeac436d4cf4c4d0f76afa8deccc2a80ddd81c8) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Asking to finish a review now gets a recommendation, even when the request also asks what is still blocking. Before a reply is sent, the brain checks that it delivers the review you asked for. If the recommendation is missing, it writes the reply once more from the records it already read, without using any tools. Questions about progress, pauses and requests for a single fact are answered as before.
- Updated dependencies [[`d14bce9`](https://github.com/rizom-ai/brains/commit/d14bce93719f3e032adcbcb28f54f85411e233ae), [`78f02d9`](https://github.com/rizom-ai/brains/commit/78f02d910c3954a86c50db53ce26827e46d58dcb), [`cfeac43`](https://github.com/rizom-ai/brains/commit/cfeac436d4cf4c4d0f76afa8deccc2a80ddd81c8)]:
  - @brains/plugins@0.2.0-alpha.1260
  - @brains/contracts@0.2.0-alpha.1260
  - @brains/image@0.2.0-alpha.1260
  - @brains/http-host@0.2.0-alpha.1260
  - @brains/atproto-contracts@0.2.0-alpha.1260
  - @brains/operation-context@0.2.0-alpha.1260
  - @brains/site-composition@0.2.0-alpha.1260
  - @brains/templates@0.2.0-alpha.1260
  - @brains/recurring-checks@0.2.0-alpha.1260
  - @brains/utils@0.2.0-alpha.1260
  - @brains/runtime-state@0.2.0-alpha.1260
  - @brains/scheduler@0.2.0-alpha.1260

## 0.2.0-alpha.1259

### Patch Changes

- [#2057](https://github.com/rizom-ai/brains/pull/2057) [`d672f95`](https://github.com/rizom-ai/brains/commit/d672f9591f5e48231b3bd74950600e0b6268a5b2) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Cards, notes and opportunities stay in their project when their file is changed outside Studio, for example in Obsidian or on the drive. Entries that had dropped out return when the brain restarts.

  A project shows its own next step to everyone. Without one, an opportunity's step still shows, with the opportunity named.

- Updated dependencies [[`d672f95`](https://github.com/rizom-ai/brains/commit/d672f9591f5e48231b3bd74950600e0b6268a5b2)]:
  - @brains/plugins@0.2.0-alpha.1259
  - @brains/image@0.2.0-alpha.1259
  - @brains/http-host@0.2.0-alpha.1259
  - @brains/atproto-contracts@0.2.0-alpha.1259
  - @brains/contracts@0.2.0-alpha.1259
  - @brains/operation-context@0.2.0-alpha.1259
  - @brains/site-composition@0.2.0-alpha.1259
  - @brains/utils@0.2.0-alpha.1259
  - @brains/recurring-checks@0.2.0-alpha.1259
  - @brains/runtime-state@0.2.0-alpha.1259
  - @brains/scheduler@0.2.0-alpha.1259
  - @brains/templates@0.2.0-alpha.1259

## 0.2.0-alpha.1258

### Patch Changes

- Updated dependencies [[`82ccb25`](https://github.com/rizom-ai/brains/commit/82ccb255cbac10e6e554c8e58832b8de7c9be931)]:
  - @brains/plugins@0.2.0-alpha.1258
  - @brains/image@0.2.0-alpha.1258
  - @brains/http-host@0.2.0-alpha.1258
  - @brains/atproto-contracts@0.2.0-alpha.1258
  - @brains/contracts@0.2.0-alpha.1258
  - @brains/operation-context@0.2.0-alpha.1258
  - @brains/site-composition@0.2.0-alpha.1258
  - @brains/utils@0.2.0-alpha.1258
  - @brains/recurring-checks@0.2.0-alpha.1258
  - @brains/runtime-state@0.2.0-alpha.1258
  - @brains/scheduler@0.2.0-alpha.1258
  - @brains/templates@0.2.0-alpha.1258

## 0.2.0-alpha.1257

### Patch Changes

- Updated dependencies [[`243a4e0`](https://github.com/rizom-ai/brains/commit/243a4e0a2648ded52e107c97d03df4512b2b5a13)]:
  - @brains/contracts@0.2.0-alpha.1257
  - @brains/atproto-contracts@0.2.0-alpha.1257
  - @brains/operation-context@0.2.0-alpha.1257
  - @brains/site-composition@0.2.0-alpha.1257
  - @brains/http-host@0.2.0-alpha.1257
  - @brains/plugins@0.2.0-alpha.1257
  - @brains/templates@0.2.0-alpha.1257
  - @brains/image@0.2.0-alpha.1257
  - @brains/recurring-checks@0.2.0-alpha.1257
  - @brains/utils@0.2.0-alpha.1257
  - @brains/runtime-state@0.2.0-alpha.1257
  - @brains/scheduler@0.2.0-alpha.1257

## 0.2.0-alpha.1256

### Patch Changes

- Updated dependencies [[`890bbc4`](https://github.com/rizom-ai/brains/commit/890bbc4674e11f782c2632c051ac1e432201db68)]:
  - @brains/plugins@0.2.0-alpha.1256
  - @brains/image@0.2.0-alpha.1256
  - @brains/http-host@0.2.0-alpha.1256
  - @brains/atproto-contracts@0.2.0-alpha.1256
  - @brains/contracts@0.2.0-alpha.1256
  - @brains/operation-context@0.2.0-alpha.1256
  - @brains/site-composition@0.2.0-alpha.1256
  - @brains/utils@0.2.0-alpha.1256
  - @brains/recurring-checks@0.2.0-alpha.1256
  - @brains/runtime-state@0.2.0-alpha.1256
  - @brains/scheduler@0.2.0-alpha.1256
  - @brains/templates@0.2.0-alpha.1256

## 0.2.0-alpha.1255

### Patch Changes

- Updated dependencies [[`5b8dabe`](https://github.com/rizom-ai/brains/commit/5b8dabe3a5e315aca44851cdef7e030f232466d1)]:
  - @brains/plugins@0.2.0-alpha.1255
  - @brains/image@0.2.0-alpha.1255
  - @brains/http-host@0.2.0-alpha.1255
  - @brains/atproto-contracts@0.2.0-alpha.1255
  - @brains/contracts@0.2.0-alpha.1255
  - @brains/operation-context@0.2.0-alpha.1255
  - @brains/site-composition@0.2.0-alpha.1255
  - @brains/utils@0.2.0-alpha.1255
  - @brains/recurring-checks@0.2.0-alpha.1255
  - @brains/runtime-state@0.2.0-alpha.1255
  - @brains/scheduler@0.2.0-alpha.1255
  - @brains/templates@0.2.0-alpha.1255

## 0.2.0-alpha.1254

### Patch Changes

- Updated dependencies [[`73cd91a`](https://github.com/rizom-ai/brains/commit/73cd91a4e108e1e8e2c5cff5a6dee1029e7a0713)]:
  - @brains/plugins@0.2.0-alpha.1254
  - @brains/image@0.2.0-alpha.1254
  - @brains/http-host@0.2.0-alpha.1254
  - @brains/atproto-contracts@0.2.0-alpha.1254
  - @brains/contracts@0.2.0-alpha.1254
  - @brains/operation-context@0.2.0-alpha.1254
  - @brains/site-composition@0.2.0-alpha.1254
  - @brains/utils@0.2.0-alpha.1254
  - @brains/recurring-checks@0.2.0-alpha.1254
  - @brains/runtime-state@0.2.0-alpha.1254
  - @brains/scheduler@0.2.0-alpha.1254
  - @brains/templates@0.2.0-alpha.1254

## 0.2.0-alpha.1253

### Patch Changes

- Updated dependencies [[`d841daf`](https://github.com/rizom-ai/brains/commit/d841dafd75d5d2fbb69c5abb770778531a271277)]:
  - @brains/plugins@0.2.0-alpha.1253
  - @brains/contracts@0.2.0-alpha.1253
  - @brains/image@0.2.0-alpha.1253
  - @brains/http-host@0.2.0-alpha.1253
  - @brains/atproto-contracts@0.2.0-alpha.1253
  - @brains/operation-context@0.2.0-alpha.1253
  - @brains/site-composition@0.2.0-alpha.1253
  - @brains/templates@0.2.0-alpha.1253
  - @brains/recurring-checks@0.2.0-alpha.1253
  - @brains/utils@0.2.0-alpha.1253
  - @brains/runtime-state@0.2.0-alpha.1253
  - @brains/scheduler@0.2.0-alpha.1253

## 0.2.0-alpha.1252

### Patch Changes

- Updated dependencies [[`bbf7281`](https://github.com/rizom-ai/brains/commit/bbf7281984406392616e5fc58bf056e32e05ef43)]:
  - @brains/plugins@0.2.0-alpha.1252
  - @brains/image@0.2.0-alpha.1252
  - @brains/http-host@0.2.0-alpha.1252
  - @brains/atproto-contracts@0.2.0-alpha.1252
  - @brains/contracts@0.2.0-alpha.1252
  - @brains/operation-context@0.2.0-alpha.1252
  - @brains/site-composition@0.2.0-alpha.1252
  - @brains/utils@0.2.0-alpha.1252
  - @brains/recurring-checks@0.2.0-alpha.1252
  - @brains/runtime-state@0.2.0-alpha.1252
  - @brains/scheduler@0.2.0-alpha.1252
  - @brains/templates@0.2.0-alpha.1252

## 0.2.0-alpha.1251

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1251
  - @brains/contracts@0.2.0-alpha.1251
  - @brains/image@0.2.0-alpha.1251
  - @brains/operation-context@0.2.0-alpha.1251
  - @brains/site-composition@0.2.0-alpha.1251
  - @brains/utils@0.2.0-alpha.1251
  - @brains/http-host@0.2.0-alpha.1251
  - @brains/plugins@0.2.0-alpha.1251
  - @brains/recurring-checks@0.2.0-alpha.1251
  - @brains/runtime-state@0.2.0-alpha.1251
  - @brains/scheduler@0.2.0-alpha.1251
  - @brains/templates@0.2.0-alpha.1251

## 0.2.0-alpha.1250

### Patch Changes

- Updated dependencies [[`2b6b5e0`](https://github.com/rizom-ai/brains/commit/2b6b5e022d4f2d47862c78a1b19f5dee095f3540)]:
  - @brains/plugins@0.2.0-alpha.1250
  - @brains/contracts@0.2.0-alpha.1250
  - @brains/image@0.2.0-alpha.1250
  - @brains/http-host@0.2.0-alpha.1250
  - @brains/atproto-contracts@0.2.0-alpha.1250
  - @brains/operation-context@0.2.0-alpha.1250
  - @brains/site-composition@0.2.0-alpha.1250
  - @brains/templates@0.2.0-alpha.1250
  - @brains/recurring-checks@0.2.0-alpha.1250
  - @brains/utils@0.2.0-alpha.1250
  - @brains/runtime-state@0.2.0-alpha.1250
  - @brains/scheduler@0.2.0-alpha.1250

## 0.2.0-alpha.1249

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.1249
  - @brains/contracts@0.2.0-alpha.1249
  - @brains/image@0.2.0-alpha.1249
  - @brains/http-host@0.2.0-alpha.1249
  - @brains/atproto-contracts@0.2.0-alpha.1249
  - @brains/operation-context@0.2.0-alpha.1249
  - @brains/site-composition@0.2.0-alpha.1249
  - @brains/templates@0.2.0-alpha.1249
  - @brains/recurring-checks@0.2.0-alpha.1249
  - @brains/utils@0.2.0-alpha.1249
  - @brains/runtime-state@0.2.0-alpha.1249
  - @brains/scheduler@0.2.0-alpha.1249

## 0.2.0-alpha.1248

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.1248
  - @brains/recurring-checks@0.2.0-alpha.1248
  - @brains/image@0.2.0-alpha.1248
  - @brains/http-host@0.2.0-alpha.1248
  - @brains/atproto-contracts@0.2.0-alpha.1248
  - @brains/contracts@0.2.0-alpha.1248
  - @brains/operation-context@0.2.0-alpha.1248
  - @brains/site-composition@0.2.0-alpha.1248
  - @brains/utils@0.2.0-alpha.1248
  - @brains/runtime-state@0.2.0-alpha.1248
  - @brains/scheduler@0.2.0-alpha.1248
  - @brains/templates@0.2.0-alpha.1248

## 0.2.0-alpha.1247

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1247
  - @brains/contracts@0.2.0-alpha.1247
  - @brains/image@0.2.0-alpha.1247
  - @brains/operation-context@0.2.0-alpha.1247
  - @brains/site-composition@0.2.0-alpha.1247
  - @brains/utils@0.2.0-alpha.1247
  - @brains/http-host@0.2.0-alpha.1247
  - @brains/plugins@0.2.0-alpha.1247
  - @brains/recurring-checks@0.2.0-alpha.1247
  - @brains/runtime-state@0.2.0-alpha.1247
  - @brains/scheduler@0.2.0-alpha.1247
  - @brains/templates@0.2.0-alpha.1247

## 0.2.0-alpha.1246

### Patch Changes

- [#2044](https://github.com/rizom-ai/brains/pull/2044) [`1a97837`](https://github.com/rizom-ai/brains/commit/1a97837a0b77c861bd998974f5cbdd6bc3d157c3) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Admins can compare older generated files in Studio → Brain → Operations → Cleanup, confirm removal of selected unused copies and see why other files are kept. Cleanup rechecks each file before removal and leaves draft and published links alone.

  Remove verified empty generation attempts without waiting 30 days, or retry eligible recent Studio refinements after a fresh confirmation. Saved history and submitted work no longer appear in Cleanup.

- Updated dependencies [[`1a97837`](https://github.com/rizom-ai/brains/commit/1a97837a0b77c861bd998974f5cbdd6bc3d157c3)]:
  - @brains/plugins@0.2.0-alpha.1246
  - @brains/contracts@0.2.0-alpha.1246
  - @brains/image@0.2.0-alpha.1246
  - @brains/http-host@0.2.0-alpha.1246
  - @brains/atproto-contracts@0.2.0-alpha.1246
  - @brains/operation-context@0.2.0-alpha.1246
  - @brains/site-composition@0.2.0-alpha.1246
  - @brains/templates@0.2.0-alpha.1246
  - @brains/recurring-checks@0.2.0-alpha.1246
  - @brains/utils@0.2.0-alpha.1246
  - @brains/runtime-state@0.2.0-alpha.1246
  - @brains/scheduler@0.2.0-alpha.1246

## 0.2.0-alpha.1245

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1245
  - @brains/contracts@0.2.0-alpha.1245
  - @brains/image@0.2.0-alpha.1245
  - @brains/operation-context@0.2.0-alpha.1245
  - @brains/site-composition@0.2.0-alpha.1245
  - @brains/utils@0.2.0-alpha.1245
  - @brains/http-host@0.2.0-alpha.1245
  - @brains/plugins@0.2.0-alpha.1245
  - @brains/recurring-checks@0.2.0-alpha.1245
  - @brains/runtime-state@0.2.0-alpha.1245
  - @brains/scheduler@0.2.0-alpha.1245
  - @brains/templates@0.2.0-alpha.1245

## 0.2.0-alpha.1244

### Patch Changes

- [#2032](https://github.com/rizom-ai/brains/pull/2032) [`a305067`](https://github.com/rizom-ai/brains/commit/a3050675012185e7a9f93b1a8400903337c80a33) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A visitor who opens `/health/ready` learns only whether the brain is ready. Queue, memory and process figures, and the uptime, are kept for an admin and for requests made on the brain's own machine. `/health/operate` still names each check and daemon with its status, and the version, which a deploy is verified by. The public dashboard shows the version and uptime to a signed-in admin only. `system_status` tells a public caller only whether the brain is ready and which pages it can open, and the public Agent Card's `version` no longer names the software build. The `brains-ops` stress run reads the queue inside the container.
- Updated dependencies [[`a305067`](https://github.com/rizom-ai/brains/commit/a3050675012185e7a9f93b1a8400903337c80a33)]:
  - @brains/http-host@0.2.0-alpha.1244
  - @brains/plugins@0.2.0-alpha.1244
  - @brains/utils@0.2.0-alpha.1244
  - @brains/image@0.2.0-alpha.1244
  - @brains/atproto-contracts@0.2.0-alpha.1244
  - @brains/contracts@0.2.0-alpha.1244
  - @brains/site-composition@0.2.0-alpha.1244
  - @brains/recurring-checks@0.2.0-alpha.1244
  - @brains/runtime-state@0.2.0-alpha.1244
  - @brains/scheduler@0.2.0-alpha.1244
  - @brains/templates@0.2.0-alpha.1244
  - @brains/operation-context@0.2.0-alpha.1244

## 0.2.0-alpha.1243

### Patch Changes

- Updated dependencies [[`d58bc91`](https://github.com/rizom-ai/brains/commit/d58bc917c35e4209d5b169c1db952b72bb503fc3)]:
  - @brains/plugins@0.2.0-alpha.1243
  - @brains/image@0.2.0-alpha.1243
  - @brains/http-host@0.2.0-alpha.1243
  - @brains/atproto-contracts@0.2.0-alpha.1243
  - @brains/contracts@0.2.0-alpha.1243
  - @brains/operation-context@0.2.0-alpha.1243
  - @brains/site-composition@0.2.0-alpha.1243
  - @brains/utils@0.2.0-alpha.1243
  - @brains/recurring-checks@0.2.0-alpha.1243
  - @brains/runtime-state@0.2.0-alpha.1243
  - @brains/scheduler@0.2.0-alpha.1243
  - @brains/templates@0.2.0-alpha.1243

## 0.2.0-alpha.1242

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1242
  - @brains/contracts@0.2.0-alpha.1242
  - @brains/image@0.2.0-alpha.1242
  - @brains/operation-context@0.2.0-alpha.1242
  - @brains/site-composition@0.2.0-alpha.1242
  - @brains/utils@0.2.0-alpha.1242
  - @brains/http-host@0.2.0-alpha.1242
  - @brains/plugins@0.2.0-alpha.1242
  - @brains/recurring-checks@0.2.0-alpha.1242
  - @brains/runtime-state@0.2.0-alpha.1242
  - @brains/scheduler@0.2.0-alpha.1242
  - @brains/templates@0.2.0-alpha.1242

## 0.2.0-alpha.1241

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1241
  - @brains/contracts@0.2.0-alpha.1241
  - @brains/image@0.2.0-alpha.1241
  - @brains/operation-context@0.2.0-alpha.1241
  - @brains/site-composition@0.2.0-alpha.1241
  - @brains/utils@0.2.0-alpha.1241
  - @brains/http-host@0.2.0-alpha.1241
  - @brains/plugins@0.2.0-alpha.1241
  - @brains/recurring-checks@0.2.0-alpha.1241
  - @brains/runtime-state@0.2.0-alpha.1241
  - @brains/scheduler@0.2.0-alpha.1241
  - @brains/templates@0.2.0-alpha.1241

## 0.2.0-alpha.1240

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1240
  - @brains/contracts@0.2.0-alpha.1240
  - @brains/image@0.2.0-alpha.1240
  - @brains/operation-context@0.2.0-alpha.1240
  - @brains/site-composition@0.2.0-alpha.1240
  - @brains/utils@0.2.0-alpha.1240
  - @brains/http-host@0.2.0-alpha.1240
  - @brains/plugins@0.2.0-alpha.1240
  - @brains/recurring-checks@0.2.0-alpha.1240
  - @brains/runtime-state@0.2.0-alpha.1240
  - @brains/scheduler@0.2.0-alpha.1240
  - @brains/templates@0.2.0-alpha.1240

## 0.2.0-alpha.1239

### Patch Changes

- Updated dependencies [[`cbd4d5a`](https://github.com/rizom-ai/brains/commit/cbd4d5a0952fe53e34b12e1fac46843106495f4f)]:
  - @brains/utils@0.2.0-alpha.1239
  - @brains/plugins@0.2.0-alpha.1239
  - @brains/recurring-checks@0.2.0-alpha.1239
  - @brains/atproto-contracts@0.2.0-alpha.1239
  - @brains/contracts@0.2.0-alpha.1239
  - @brains/image@0.2.0-alpha.1239
  - @brains/site-composition@0.2.0-alpha.1239
  - @brains/http-host@0.2.0-alpha.1239
  - @brains/runtime-state@0.2.0-alpha.1239
  - @brains/scheduler@0.2.0-alpha.1239
  - @brains/templates@0.2.0-alpha.1239
  - @brains/operation-context@0.2.0-alpha.1239

## 0.2.0-alpha.1238

### Patch Changes

- Updated dependencies [[`3d25131`](https://github.com/rizom-ai/brains/commit/3d25131b83074cf4707c304b8d4b7e68870234a3)]:
  - @brains/http-host@0.2.0-alpha.1238
  - @brains/utils@0.2.0-alpha.1238
  - @brains/atproto-contracts@0.2.0-alpha.1238
  - @brains/contracts@0.2.0-alpha.1238
  - @brains/image@0.2.0-alpha.1238
  - @brains/site-composition@0.2.0-alpha.1238
  - @brains/plugins@0.2.0-alpha.1238
  - @brains/recurring-checks@0.2.0-alpha.1238
  - @brains/runtime-state@0.2.0-alpha.1238
  - @brains/scheduler@0.2.0-alpha.1238
  - @brains/templates@0.2.0-alpha.1238
  - @brains/operation-context@0.2.0-alpha.1238

## 0.2.0-alpha.1237

### Patch Changes

- [#2021](https://github.com/rizom-ai/brains/pull/2021) [`a150aa4`](https://github.com/rizom-ai/brains/commit/a150aa4a29a3b76193ad691e29ea8d5b99a8e348) Thanks [@yeehaa123](https://github.com/yeehaa123)! - An entry the brain writes from what another brain shared now stays in this brain. This protection follows what the brain reads and writes; it is not a guarantee about text. It covers an entry created, changed or generated after reading a shared copy, a peer's text or a peer's answer, one written from such an entry, a comment or a lost edit that quotes one, and an answer put into an entry from Studio's Ask panel. A write that only sets a link, a flag or a status marks nothing, so a post keeps its place on the site when its cover is made or it is published. Your own people read it as before; other brains, public pages, feeds, published posts and topics do not get it, whatever its visibility. The entry names the brains it came from in its `fromBrains` header, Studio shows them, and an admin can choose Allow sharing for that entry, which the audit log records. Before a public entry would leave the site for this, the approval says so and names the brains; a direct tool call is refused until it passes `keepHere`. Nothing else takes a public entry off the site: a job, a file saved from a drive or any other write that would is refused, writes nothing and says why. Studio and the Inbox ask an Admin before a lost edit that would is applied, and a FAQ kept here is not merged into a public one that asks the same. A site build warns about a section text it leaves out. The brain's own profile, character and site details cannot be written from another brain's content. A tool result that used such content names the brains, and an outside assistant passes them on as `writtenFrom`, which takes contacts of this brain only and needs an Admin on an entry that is public already. Not covered: text a person types or pastes, an answer the brain repeats after the last read has left the conversation's 50 messages, titles, and what a question to another brain says. Entries written before this update are not marked.
- Updated dependencies [[`a150aa4`](https://github.com/rizom-ai/brains/commit/a150aa4a29a3b76193ad691e29ea8d5b99a8e348)]:
  - @brains/contracts@0.2.0-alpha.1237
  - @brains/operation-context@0.2.0-alpha.1237
  - @brains/plugins@0.2.0-alpha.1237
  - @brains/image@0.2.0-alpha.1237
  - @brains/atproto-contracts@0.2.0-alpha.1237
  - @brains/site-composition@0.2.0-alpha.1237
  - @brains/http-host@0.2.0-alpha.1237
  - @brains/templates@0.2.0-alpha.1237
  - @brains/recurring-checks@0.2.0-alpha.1237
  - @brains/utils@0.2.0-alpha.1237
  - @brains/runtime-state@0.2.0-alpha.1237
  - @brains/scheduler@0.2.0-alpha.1237

## 0.2.0-alpha.1236

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1236
  - @brains/contracts@0.2.0-alpha.1236
  - @brains/image@0.2.0-alpha.1236
  - @brains/operation-context@0.2.0-alpha.1236
  - @brains/site-composition@0.2.0-alpha.1236
  - @brains/utils@0.2.0-alpha.1236
  - @brains/http-host@0.2.0-alpha.1236
  - @brains/plugins@0.2.0-alpha.1236
  - @brains/recurring-checks@0.2.0-alpha.1236
  - @brains/runtime-state@0.2.0-alpha.1236
  - @brains/scheduler@0.2.0-alpha.1236
  - @brains/templates@0.2.0-alpha.1236

## 0.2.0-alpha.1235

### Patch Changes

- Updated dependencies [[`2897cec`](https://github.com/rizom-ai/brains/commit/2897cec266fa6c849ebbbf5cd258bac26e6cd799)]:
  - @brains/contracts@0.2.0-alpha.1235
  - @brains/plugins@0.2.0-alpha.1235
  - @brains/atproto-contracts@0.2.0-alpha.1235
  - @brains/operation-context@0.2.0-alpha.1235
  - @brains/site-composition@0.2.0-alpha.1235
  - @brains/http-host@0.2.0-alpha.1235
  - @brains/templates@0.2.0-alpha.1235
  - @brains/image@0.2.0-alpha.1235
  - @brains/recurring-checks@0.2.0-alpha.1235
  - @brains/utils@0.2.0-alpha.1235
  - @brains/runtime-state@0.2.0-alpha.1235
  - @brains/scheduler@0.2.0-alpha.1235

## 0.2.0-alpha.1234

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1234
  - @brains/contracts@0.2.0-alpha.1234
  - @brains/image@0.2.0-alpha.1234
  - @brains/operation-context@0.2.0-alpha.1234
  - @brains/site-composition@0.2.0-alpha.1234
  - @brains/utils@0.2.0-alpha.1234
  - @brains/http-host@0.2.0-alpha.1234
  - @brains/plugins@0.2.0-alpha.1234
  - @brains/recurring-checks@0.2.0-alpha.1234
  - @brains/runtime-state@0.2.0-alpha.1234
  - @brains/scheduler@0.2.0-alpha.1234
  - @brains/templates@0.2.0-alpha.1234

## 0.2.0-alpha.1233

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1233
  - @brains/contracts@0.2.0-alpha.1233
  - @brains/image@0.2.0-alpha.1233
  - @brains/operation-context@0.2.0-alpha.1233
  - @brains/site-composition@0.2.0-alpha.1233
  - @brains/utils@0.2.0-alpha.1233
  - @brains/http-host@0.2.0-alpha.1233
  - @brains/plugins@0.2.0-alpha.1233
  - @brains/recurring-checks@0.2.0-alpha.1233
  - @brains/runtime-state@0.2.0-alpha.1233
  - @brains/scheduler@0.2.0-alpha.1233
  - @brains/templates@0.2.0-alpha.1233

## 0.2.0-alpha.1232

### Patch Changes

- [#2006](https://github.com/rizom-ai/brains/pull/2006) [`44fdb8c`](https://github.com/rizom-ai/brains/commit/44fdb8c9616c1566021d407d11414f7c0501d465) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The generated Deploy workflow now sets up live and nightly backups, which before needed scripts that nothing could run. With the repository variable `BRAIN_VOLUME_DEVICE` the first deploy puts a new server's data on a backup volume; `move_to_backup_volume` on a dispatched Deploy does it for a brain that already runs; `BRAIN_NIGHTLY_BACKUP` installs the nightly backup. New instances' `.env.schema` names the settings it needs. Run `brain init . --deploy` to update the workflow of an existing instance.

  A brain with nightly backups warns when the newest stored backup is more than 50 hours old. Studio Home tells an admin from when it is, and so does the log. `/health/operate` lists the check as `warning`, a new status that leaves the brain operational and the answer 200, so a deploy still goes out; `brains-ops verify-user` prints it. The nightly backup is not installed for a brain with Matrix, which no backup covers yet.

  A second deploy waits for the one that is running, instead of failing on its locks.

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1232
  - @brains/contracts@0.2.0-alpha.1232
  - @brains/image@0.2.0-alpha.1232
  - @brains/operation-context@0.2.0-alpha.1232
  - @brains/site-composition@0.2.0-alpha.1232
  - @brains/utils@0.2.0-alpha.1232
  - @brains/http-host@0.2.0-alpha.1232
  - @brains/plugins@0.2.0-alpha.1232
  - @brains/recurring-checks@0.2.0-alpha.1232
  - @brains/runtime-state@0.2.0-alpha.1232
  - @brains/scheduler@0.2.0-alpha.1232
  - @brains/templates@0.2.0-alpha.1232

## 0.2.0-alpha.1231

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1231
  - @brains/contracts@0.2.0-alpha.1231
  - @brains/image@0.2.0-alpha.1231
  - @brains/operation-context@0.2.0-alpha.1231
  - @brains/site-composition@0.2.0-alpha.1231
  - @brains/utils@0.2.0-alpha.1231
  - @brains/http-host@0.2.0-alpha.1231
  - @brains/plugins@0.2.0-alpha.1231
  - @brains/recurring-checks@0.2.0-alpha.1231
  - @brains/runtime-state@0.2.0-alpha.1231
  - @brains/scheduler@0.2.0-alpha.1231
  - @brains/templates@0.2.0-alpha.1231

## 0.2.0-alpha.1230

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1230
  - @brains/contracts@0.2.0-alpha.1230
  - @brains/image@0.2.0-alpha.1230
  - @brains/operation-context@0.2.0-alpha.1230
  - @brains/site-composition@0.2.0-alpha.1230
  - @brains/utils@0.2.0-alpha.1230
  - @brains/http-host@0.2.0-alpha.1230
  - @brains/plugins@0.2.0-alpha.1230
  - @brains/recurring-checks@0.2.0-alpha.1230
  - @brains/runtime-state@0.2.0-alpha.1230
  - @brains/scheduler@0.2.0-alpha.1230
  - @brains/templates@0.2.0-alpha.1230

## 0.2.0-alpha.1229

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1229
  - @brains/contracts@0.2.0-alpha.1229
  - @brains/image@0.2.0-alpha.1229
  - @brains/operation-context@0.2.0-alpha.1229
  - @brains/site-composition@0.2.0-alpha.1229
  - @brains/utils@0.2.0-alpha.1229
  - @brains/http-host@0.2.0-alpha.1229
  - @brains/plugins@0.2.0-alpha.1229
  - @brains/recurring-checks@0.2.0-alpha.1229
  - @brains/runtime-state@0.2.0-alpha.1229
  - @brains/scheduler@0.2.0-alpha.1229
  - @brains/templates@0.2.0-alpha.1229

## 0.2.0-alpha.1228

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1228
  - @brains/contracts@0.2.0-alpha.1228
  - @brains/image@0.2.0-alpha.1228
  - @brains/operation-context@0.2.0-alpha.1228
  - @brains/site-composition@0.2.0-alpha.1228
  - @brains/utils@0.2.0-alpha.1228
  - @brains/http-host@0.2.0-alpha.1228
  - @brains/plugins@0.2.0-alpha.1228
  - @brains/recurring-checks@0.2.0-alpha.1228
  - @brains/runtime-state@0.2.0-alpha.1228
  - @brains/scheduler@0.2.0-alpha.1228
  - @brains/templates@0.2.0-alpha.1228

## 0.2.0-alpha.1227

### Patch Changes

- Updated dependencies [[`3554ee1`](https://github.com/rizom-ai/brains/commit/3554ee11a4d77ce51548dec37c2b3ecf9018ebce)]:
  - @brains/plugins@0.2.0-alpha.1227
  - @brains/image@0.2.0-alpha.1227
  - @brains/http-host@0.2.0-alpha.1227
  - @brains/atproto-contracts@0.2.0-alpha.1227
  - @brains/contracts@0.2.0-alpha.1227
  - @brains/operation-context@0.2.0-alpha.1227
  - @brains/site-composition@0.2.0-alpha.1227
  - @brains/utils@0.2.0-alpha.1227
  - @brains/recurring-checks@0.2.0-alpha.1227
  - @brains/runtime-state@0.2.0-alpha.1227
  - @brains/scheduler@0.2.0-alpha.1227
  - @brains/templates@0.2.0-alpha.1227

## 0.2.0-alpha.1226

### Patch Changes

- [#2019](https://github.com/rizom-ai/brains/pull/2019) [`d673e7f`](https://github.com/rizom-ai/brains/commit/d673e7fe641893df0f50567fd75d3a0dbf92f40a) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Someone with a Public account who is in a people group, such as an advisor or a partner, now reads the records kept for that group when they ask the brain over MCP or in a direct message, beside what is public. What is shared with everyone invited in stays out of their reach, and nothing changes for a Public account in no group or a visitor. Rights a brain grants a group through `permissions.groupActions` now hold for such a member too; without them they only read. Studio's editor, Studio Chat and the drive still need a Trusted account.
- Updated dependencies [[`d673e7f`](https://github.com/rizom-ai/brains/commit/d673e7fe641893df0f50567fd75d3a0dbf92f40a)]:
  - @brains/plugins@0.2.0-alpha.1226
  - @brains/image@0.2.0-alpha.1226
  - @brains/http-host@0.2.0-alpha.1226
  - @brains/atproto-contracts@0.2.0-alpha.1226
  - @brains/contracts@0.2.0-alpha.1226
  - @brains/operation-context@0.2.0-alpha.1226
  - @brains/site-composition@0.2.0-alpha.1226
  - @brains/utils@0.2.0-alpha.1226
  - @brains/recurring-checks@0.2.0-alpha.1226
  - @brains/runtime-state@0.2.0-alpha.1226
  - @brains/scheduler@0.2.0-alpha.1226
  - @brains/templates@0.2.0-alpha.1226

## 0.2.0-alpha.1225

### Patch Changes

- [#2020](https://github.com/rizom-ai/brains/pull/2020) [`a9d457e`](https://github.com/rizom-ai/brains/commit/a9d457e472a1bf1eb62de518983cf9815ac7beaa) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Guides and reviews in chat:

  - With a review paused, another guide in the same chat now moves on when you save what it asked for, and Studio shows that guide's progress again. Before, the save could count for the review instead, and the guide stayed stuck.
  - Asked for in a shared chat or channel, a review now says that it needs a private chat. Before, it reported that it had started and could never finish.
  - When you edit a guide while it is running, its status now says that the guide changed, and starting it again begins fresh with the edited version. Before, the old run stayed open and could not be completed.
  - A short answer to the brain's own question, such as "Two hours", now lets a review finish, and "Yes" to "Shall I run it again?" starts a new one. The checks before a Board note, a card move (also from the Inbox) and an expected decision date read what the brain said just before too, so "Yes" to such an offer counts there as well. Approvals are unchanged.
  - After a repeat review that you closed halfway, the next one again shows what changed since the last completed review.
  - In a chat that others can read, a guide written for admins no longer appears in their answers, and their questions no longer complete it.

- Updated dependencies [[`e934570`](https://github.com/rizom-ai/brains/commit/e93457061fed259f8256bf2a77e065b171c1d3f0), [`a9d457e`](https://github.com/rizom-ai/brains/commit/a9d457e472a1bf1eb62de518983cf9815ac7beaa), [`3ee6d24`](https://github.com/rizom-ai/brains/commit/3ee6d24d506ea81520f6337481157659bde7c903)]:
  - @brains/contracts@0.2.0-alpha.1225
  - @brains/plugins@0.2.0-alpha.1225
  - @brains/atproto-contracts@0.2.0-alpha.1225
  - @brains/operation-context@0.2.0-alpha.1225
  - @brains/site-composition@0.2.0-alpha.1225
  - @brains/http-host@0.2.0-alpha.1225
  - @brains/templates@0.2.0-alpha.1225
  - @brains/image@0.2.0-alpha.1225
  - @brains/recurring-checks@0.2.0-alpha.1225
  - @brains/utils@0.2.0-alpha.1225
  - @brains/runtime-state@0.2.0-alpha.1225
  - @brains/scheduler@0.2.0-alpha.1225

## 0.2.0-alpha.1224

### Patch Changes

- [#2014](https://github.com/rizom-ai/brains/pull/2014) [`d3144a1`](https://github.com/rizom-ai/brains/commit/d3144a1573eb34ab00e63e44180083f9a8002e33) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Admins can review earlier renders, failed placeholders and superseded records in Studio → Brain → Operations → Cleanup. The list is read-only.

  The brain removes unused generation placeholders 30 days after failure, only when it can verify they were never edited. Older unverified failures, uploads and finished work whose publication failed stay in place.

  Refine keeps the original notes as history. Existing links still work, and Studio links to the refined note when it can. Search and agent listings omit superseded entries and frozen applications unless you ask for history.

  Local notes and refined notes linked as applications are read-only while their opportunity is submitted, won or lost. Make a copy for revisions. References to other brains are unaffected.

  After a successful render, the brain removes unused older versions of the same attachment. Files referenced in saved entries or chat, shared directly, or kept under a fixed name stay in place. Rendering does not change a published post's attachments.

- Updated dependencies [[`d3144a1`](https://github.com/rizom-ai/brains/commit/d3144a1573eb34ab00e63e44180083f9a8002e33)]:
  - @brains/contracts@0.2.0-alpha.1224
  - @brains/plugins@0.2.0-alpha.1224
  - @brains/atproto-contracts@0.2.0-alpha.1224
  - @brains/operation-context@0.2.0-alpha.1224
  - @brains/site-composition@0.2.0-alpha.1224
  - @brains/http-host@0.2.0-alpha.1224
  - @brains/templates@0.2.0-alpha.1224
  - @brains/image@0.2.0-alpha.1224
  - @brains/recurring-checks@0.2.0-alpha.1224
  - @brains/utils@0.2.0-alpha.1224
  - @brains/runtime-state@0.2.0-alpha.1224
  - @brains/scheduler@0.2.0-alpha.1224

## 0.2.0-alpha.1223

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1223
  - @brains/contracts@0.2.0-alpha.1223
  - @brains/image@0.2.0-alpha.1223
  - @brains/operation-context@0.2.0-alpha.1223
  - @brains/site-composition@0.2.0-alpha.1223
  - @brains/utils@0.2.0-alpha.1223
  - @brains/http-host@0.2.0-alpha.1223
  - @brains/plugins@0.2.0-alpha.1223
  - @brains/recurring-checks@0.2.0-alpha.1223
  - @brains/runtime-state@0.2.0-alpha.1223
  - @brains/scheduler@0.2.0-alpha.1223
  - @brains/templates@0.2.0-alpha.1223

## 0.2.0-alpha.1222

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1222
  - @brains/contracts@0.2.0-alpha.1222
  - @brains/image@0.2.0-alpha.1222
  - @brains/operation-context@0.2.0-alpha.1222
  - @brains/site-composition@0.2.0-alpha.1222
  - @brains/utils@0.2.0-alpha.1222
  - @brains/http-host@0.2.0-alpha.1222
  - @brains/plugins@0.2.0-alpha.1222
  - @brains/recurring-checks@0.2.0-alpha.1222
  - @brains/runtime-state@0.2.0-alpha.1222
  - @brains/scheduler@0.2.0-alpha.1222
  - @brains/templates@0.2.0-alpha.1222

## 0.2.0-alpha.1221

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1221
  - @brains/contracts@0.2.0-alpha.1221
  - @brains/image@0.2.0-alpha.1221
  - @brains/operation-context@0.2.0-alpha.1221
  - @brains/site-composition@0.2.0-alpha.1221
  - @brains/utils@0.2.0-alpha.1221
  - @brains/http-host@0.2.0-alpha.1221
  - @brains/plugins@0.2.0-alpha.1221
  - @brains/recurring-checks@0.2.0-alpha.1221
  - @brains/runtime-state@0.2.0-alpha.1221
  - @brains/scheduler@0.2.0-alpha.1221
  - @brains/templates@0.2.0-alpha.1221

## 0.2.0-alpha.1220

### Patch Changes

- Updated dependencies [[`6597fdd`](https://github.com/rizom-ai/brains/commit/6597fdd9c58684dd53fe208aaa666aea85f81656), [`de78a6e`](https://github.com/rizom-ai/brains/commit/de78a6e2a79621aef3c6955e745d0c5fe2f130b3)]:
  - @brains/contracts@0.2.0-alpha.1220
  - @brains/utils@0.2.0-alpha.1220
  - @brains/atproto-contracts@0.2.0-alpha.1220
  - @brains/operation-context@0.2.0-alpha.1220
  - @brains/site-composition@0.2.0-alpha.1220
  - @brains/http-host@0.2.0-alpha.1220
  - @brains/plugins@0.2.0-alpha.1220
  - @brains/templates@0.2.0-alpha.1220
  - @brains/image@0.2.0-alpha.1220
  - @brains/recurring-checks@0.2.0-alpha.1220
  - @brains/runtime-state@0.2.0-alpha.1220
  - @brains/scheduler@0.2.0-alpha.1220

## 0.2.0-alpha.1219

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1219
  - @brains/contracts@0.2.0-alpha.1219
  - @brains/image@0.2.0-alpha.1219
  - @brains/operation-context@0.2.0-alpha.1219
  - @brains/site-composition@0.2.0-alpha.1219
  - @brains/utils@0.2.0-alpha.1219
  - @brains/http-host@0.2.0-alpha.1219
  - @brains/plugins@0.2.0-alpha.1219
  - @brains/recurring-checks@0.2.0-alpha.1219
  - @brains/runtime-state@0.2.0-alpha.1219
  - @brains/scheduler@0.2.0-alpha.1219
  - @brains/templates@0.2.0-alpha.1219

## 0.2.0-alpha.1218

### Patch Changes

- [#1987](https://github.com/rizom-ai/brains/pull/1987) [`9373eb9`](https://github.com/rizom-ai/brains/commit/9373eb975b00a69391cc91720cccd8d26a4b194c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A brain refuses a request whose body is over 1 MB with 413, where it used to hold up to 128 MB of anyone's. A body that names no length is cut off at the limit. Routes that need more say how much: a chat conversation 32 MB, a message from another agent 8 MB, MCP calls and Slack events 4 MB, an open entry synced with a chat 2 MB, A2A requests 2 MB, chat uploads 50 MB, Studio saves 32 MB, uploads 25 MB and room files 24 MB. Studio says so when a file for a chat is too large. The drive and the Matrix homeserver still apply limits of their own.

  What another brain answers is read up to a limit too, during sign-in and when asking it for entries or skills, and Paperstage's record of who asked in the last hour holds at most 2,000 networks.

- Updated dependencies [[`9373eb9`](https://github.com/rizom-ai/brains/commit/9373eb975b00a69391cc91720cccd8d26a4b194c)]:
  - @brains/http-host@0.2.0-alpha.1218
  - @brains/plugins@0.2.0-alpha.1218
  - @brains/utils@0.2.0-alpha.1218
  - @brains/image@0.2.0-alpha.1218
  - @brains/atproto-contracts@0.2.0-alpha.1218
  - @brains/contracts@0.2.0-alpha.1218
  - @brains/site-composition@0.2.0-alpha.1218
  - @brains/recurring-checks@0.2.0-alpha.1218
  - @brains/runtime-state@0.2.0-alpha.1218
  - @brains/scheduler@0.2.0-alpha.1218
  - @brains/templates@0.2.0-alpha.1218
  - @brains/operation-context@0.2.0-alpha.1218

## 0.2.0-alpha.1217

### Patch Changes

- Updated dependencies [[`11fc963`](https://github.com/rizom-ai/brains/commit/11fc96353b60baad22721fa74f4f55fd82ccfab2)]:
  - @brains/contracts@0.2.0-alpha.1217
  - @brains/plugins@0.2.0-alpha.1217
  - @brains/atproto-contracts@0.2.0-alpha.1217
  - @brains/operation-context@0.2.0-alpha.1217
  - @brains/site-composition@0.2.0-alpha.1217
  - @brains/http-host@0.2.0-alpha.1217
  - @brains/templates@0.2.0-alpha.1217
  - @brains/image@0.2.0-alpha.1217
  - @brains/recurring-checks@0.2.0-alpha.1217
  - @brains/utils@0.2.0-alpha.1217
  - @brains/runtime-state@0.2.0-alpha.1217
  - @brains/scheduler@0.2.0-alpha.1217

## 0.2.0-alpha.1216

### Patch Changes

- Updated dependencies [[`46b3c97`](https://github.com/rizom-ai/brains/commit/46b3c979433de0f9a076d8b27b10f186638debf3)]:
  - @brains/contracts@0.2.0-alpha.1216
  - @brains/plugins@0.2.0-alpha.1216
  - @brains/atproto-contracts@0.2.0-alpha.1216
  - @brains/operation-context@0.2.0-alpha.1216
  - @brains/site-composition@0.2.0-alpha.1216
  - @brains/http-host@0.2.0-alpha.1216
  - @brains/templates@0.2.0-alpha.1216
  - @brains/image@0.2.0-alpha.1216
  - @brains/recurring-checks@0.2.0-alpha.1216
  - @brains/utils@0.2.0-alpha.1216
  - @brains/runtime-state@0.2.0-alpha.1216
  - @brains/scheduler@0.2.0-alpha.1216

## 0.2.0-alpha.1215

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1215
  - @brains/contracts@0.2.0-alpha.1215
  - @brains/image@0.2.0-alpha.1215
  - @brains/operation-context@0.2.0-alpha.1215
  - @brains/site-composition@0.2.0-alpha.1215
  - @brains/utils@0.2.0-alpha.1215
  - @brains/http-host@0.2.0-alpha.1215
  - @brains/plugins@0.2.0-alpha.1215
  - @brains/recurring-checks@0.2.0-alpha.1215
  - @brains/runtime-state@0.2.0-alpha.1215
  - @brains/scheduler@0.2.0-alpha.1215
  - @brains/templates@0.2.0-alpha.1215

## 0.2.0-alpha.1214

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1214
  - @brains/contracts@0.2.0-alpha.1214
  - @brains/image@0.2.0-alpha.1214
  - @brains/operation-context@0.2.0-alpha.1214
  - @brains/site-composition@0.2.0-alpha.1214
  - @brains/utils@0.2.0-alpha.1214
  - @brains/http-host@0.2.0-alpha.1214
  - @brains/plugins@0.2.0-alpha.1214
  - @brains/recurring-checks@0.2.0-alpha.1214
  - @brains/runtime-state@0.2.0-alpha.1214
  - @brains/scheduler@0.2.0-alpha.1214
  - @brains/templates@0.2.0-alpha.1214

## 0.2.0-alpha.1213

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.1213
  - @brains/image@0.2.0-alpha.1213
  - @brains/http-host@0.2.0-alpha.1213
  - @brains/atproto-contracts@0.2.0-alpha.1213
  - @brains/contracts@0.2.0-alpha.1213
  - @brains/operation-context@0.2.0-alpha.1213
  - @brains/site-composition@0.2.0-alpha.1213
  - @brains/utils@0.2.0-alpha.1213
  - @brains/recurring-checks@0.2.0-alpha.1213
  - @brains/runtime-state@0.2.0-alpha.1213
  - @brains/scheduler@0.2.0-alpha.1213
  - @brains/templates@0.2.0-alpha.1213

## 0.2.0-alpha.1212

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1212
  - @brains/contracts@0.2.0-alpha.1212
  - @brains/image@0.2.0-alpha.1212
  - @brains/operation-context@0.2.0-alpha.1212
  - @brains/site-composition@0.2.0-alpha.1212
  - @brains/utils@0.2.0-alpha.1212
  - @brains/http-host@0.2.0-alpha.1212
  - @brains/plugins@0.2.0-alpha.1212
  - @brains/recurring-checks@0.2.0-alpha.1212
  - @brains/runtime-state@0.2.0-alpha.1212
  - @brains/scheduler@0.2.0-alpha.1212
  - @brains/templates@0.2.0-alpha.1212

## 0.2.0-alpha.1211

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1211
  - @brains/contracts@0.2.0-alpha.1211
  - @brains/image@0.2.0-alpha.1211
  - @brains/operation-context@0.2.0-alpha.1211
  - @brains/site-composition@0.2.0-alpha.1211
  - @brains/utils@0.2.0-alpha.1211
  - @brains/http-host@0.2.0-alpha.1211
  - @brains/plugins@0.2.0-alpha.1211
  - @brains/recurring-checks@0.2.0-alpha.1211
  - @brains/runtime-state@0.2.0-alpha.1211
  - @brains/scheduler@0.2.0-alpha.1211
  - @brains/templates@0.2.0-alpha.1211

## 0.2.0-alpha.1210

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1210
  - @brains/contracts@0.2.0-alpha.1210
  - @brains/image@0.2.0-alpha.1210
  - @brains/operation-context@0.2.0-alpha.1210
  - @brains/site-composition@0.2.0-alpha.1210
  - @brains/utils@0.2.0-alpha.1210
  - @brains/http-host@0.2.0-alpha.1210
  - @brains/plugins@0.2.0-alpha.1210
  - @brains/recurring-checks@0.2.0-alpha.1210
  - @brains/runtime-state@0.2.0-alpha.1210
  - @brains/scheduler@0.2.0-alpha.1210
  - @brains/templates@0.2.0-alpha.1210

## 0.2.0-alpha.1209

### Patch Changes

- Updated dependencies [[`b981ead`](https://github.com/rizom-ai/brains/commit/b981ead656ce702293aeee686945a95a5c23b507), [`d449229`](https://github.com/rizom-ai/brains/commit/d44922915f6fd935979de1084d472337866f52e1), [`e7004bb`](https://github.com/rizom-ai/brains/commit/e7004bb103ace89107aed2d3c8b2bde005a3441e)]:
  - @brains/utils@0.2.0-alpha.1209
  - @brains/contracts@0.2.0-alpha.1209
  - @brains/http-host@0.2.0-alpha.1209
  - @brains/atproto-contracts@0.2.0-alpha.1209
  - @brains/image@0.2.0-alpha.1209
  - @brains/site-composition@0.2.0-alpha.1209
  - @brains/plugins@0.2.0-alpha.1209
  - @brains/recurring-checks@0.2.0-alpha.1209
  - @brains/runtime-state@0.2.0-alpha.1209
  - @brains/scheduler@0.2.0-alpha.1209
  - @brains/templates@0.2.0-alpha.1209
  - @brains/operation-context@0.2.0-alpha.1209

## 0.2.0-alpha.1208

### Patch Changes

- Updated dependencies [[`3017966`](https://github.com/rizom-ai/brains/commit/301796612877418df759158f8ddac70731c80eee)]:
  - @brains/utils@0.2.0-alpha.1208
  - @brains/atproto-contracts@0.2.0-alpha.1208
  - @brains/contracts@0.2.0-alpha.1208
  - @brains/image@0.2.0-alpha.1208
  - @brains/site-composition@0.2.0-alpha.1208
  - @brains/http-host@0.2.0-alpha.1208
  - @brains/plugins@0.2.0-alpha.1208
  - @brains/recurring-checks@0.2.0-alpha.1208
  - @brains/runtime-state@0.2.0-alpha.1208
  - @brains/scheduler@0.2.0-alpha.1208
  - @brains/templates@0.2.0-alpha.1208
  - @brains/operation-context@0.2.0-alpha.1208

## 0.2.0-alpha.1207

### Patch Changes

- Updated dependencies [[`101ea72`](https://github.com/rizom-ai/brains/commit/101ea726cb8388ba42d1759e7083b30649027500)]:
  - @brains/plugins@0.2.0-alpha.1207
  - @brains/image@0.2.0-alpha.1207
  - @brains/http-host@0.2.0-alpha.1207
  - @brains/atproto-contracts@0.2.0-alpha.1207
  - @brains/contracts@0.2.0-alpha.1207
  - @brains/operation-context@0.2.0-alpha.1207
  - @brains/site-composition@0.2.0-alpha.1207
  - @brains/utils@0.2.0-alpha.1207
  - @brains/recurring-checks@0.2.0-alpha.1207
  - @brains/runtime-state@0.2.0-alpha.1207
  - @brains/scheduler@0.2.0-alpha.1207
  - @brains/templates@0.2.0-alpha.1207

## 0.2.0-alpha.1206

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1206
  - @brains/contracts@0.2.0-alpha.1206
  - @brains/image@0.2.0-alpha.1206
  - @brains/operation-context@0.2.0-alpha.1206
  - @brains/site-composition@0.2.0-alpha.1206
  - @brains/utils@0.2.0-alpha.1206
  - @brains/http-host@0.2.0-alpha.1206
  - @brains/plugins@0.2.0-alpha.1206
  - @brains/recurring-checks@0.2.0-alpha.1206
  - @brains/runtime-state@0.2.0-alpha.1206
  - @brains/scheduler@0.2.0-alpha.1206
  - @brains/templates@0.2.0-alpha.1206

## 0.2.0-alpha.1205

### Patch Changes

- [#1977](https://github.com/rizom-ai/brains/pull/1977) [`0e391cb`](https://github.com/rizom-ai/brains/commit/0e391cb129ffcc1ac467eb378979346da15fbd63) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A record kept for a group stays with it. Its file names the group in `groups`, beside `visibility`, so an edit outside Studio, a rename or a rebuild from the content repository no longer ends the group's access. An Admin places many records at once by writing `groups` in their files. A member cannot change it. Images keep their group through edits in the brain, but not through a rebuild from files, which cannot name one.
- Updated dependencies [[`0e391cb`](https://github.com/rizom-ai/brains/commit/0e391cb129ffcc1ac467eb378979346da15fbd63)]:
  - @brains/contracts@0.2.0-alpha.1205
  - @brains/plugins@0.2.0-alpha.1205
  - @brains/atproto-contracts@0.2.0-alpha.1205
  - @brains/operation-context@0.2.0-alpha.1205
  - @brains/site-composition@0.2.0-alpha.1205
  - @brains/http-host@0.2.0-alpha.1205
  - @brains/templates@0.2.0-alpha.1205
  - @brains/image@0.2.0-alpha.1205
  - @brains/recurring-checks@0.2.0-alpha.1205
  - @brains/utils@0.2.0-alpha.1205
  - @brains/runtime-state@0.2.0-alpha.1205
  - @brains/scheduler@0.2.0-alpha.1205

## 0.2.0-alpha.1204

### Patch Changes

- [#1972](https://github.com/rizom-ai/brains/pull/1972) [`4763cdd`](https://github.com/rizom-ai/brains/commit/4763cddbaa69c5ae18eb07bd7d806c020c7d5e64) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The actions a brain grants a people group under `permissions.groupActions` now apply to its members in Studio, through the brain's own tools and on the drive, and a member can move a group's entry to Shared in Studio. Making an entry public now takes the right to publish its type: a Trusted person without it saves new entries as shared, and is told to ask an Admin.

- [#1978](https://github.com/rizom-ai/brains/pull/1978) [`b14bff4`](https://github.com/rizom-ai/brains/commit/b14bff4ea6c9f6f0ae188440b39b8a755dd5765e) Thanks [@yeehaa123](https://github.com/yeehaa123)! - When the assistant saves a newly pasted page, don't use the page title or body as a guessed documentation section. Ask where to file it when the existing sections don't settle the choice. Clarify how to preserve the heading of a pasted page and keep requested heading and body edits in one proposal.
- Updated dependencies [[`4763cdd`](https://github.com/rizom-ai/brains/commit/4763cddbaa69c5ae18eb07bd7d806c020c7d5e64)]:
  - @brains/plugins@0.2.0-alpha.1204
  - @brains/templates@0.2.0-alpha.1204
  - @brains/image@0.2.0-alpha.1204
  - @brains/http-host@0.2.0-alpha.1204
  - @brains/recurring-checks@0.2.0-alpha.1204
  - @brains/atproto-contracts@0.2.0-alpha.1204
  - @brains/contracts@0.2.0-alpha.1204
  - @brains/operation-context@0.2.0-alpha.1204
  - @brains/site-composition@0.2.0-alpha.1204
  - @brains/utils@0.2.0-alpha.1204
  - @brains/runtime-state@0.2.0-alpha.1204
  - @brains/scheduler@0.2.0-alpha.1204

## 0.2.0-alpha.1203

### Patch Changes

- Updated dependencies [[`d1443a2`](https://github.com/rizom-ai/brains/commit/d1443a2d28f6423ce2816b303f116219a1e4fc5d)]:
  - @brains/plugins@0.2.0-alpha.1203
  - @brains/image@0.2.0-alpha.1203
  - @brains/http-host@0.2.0-alpha.1203
  - @brains/atproto-contracts@0.2.0-alpha.1203
  - @brains/contracts@0.2.0-alpha.1203
  - @brains/operation-context@0.2.0-alpha.1203
  - @brains/site-composition@0.2.0-alpha.1203
  - @brains/utils@0.2.0-alpha.1203
  - @brains/recurring-checks@0.2.0-alpha.1203
  - @brains/runtime-state@0.2.0-alpha.1203
  - @brains/scheduler@0.2.0-alpha.1203
  - @brains/templates@0.2.0-alpha.1203

## 0.2.0-alpha.1202

### Patch Changes

- Updated dependencies [[`f322445`](https://github.com/rizom-ai/brains/commit/f3224458ade1eda6a6e19d945e5b4c933910e2f4), [`2e9beb4`](https://github.com/rizom-ai/brains/commit/2e9beb4fb7dbbf7f019cafe9ae2f44ed944e4d87)]:
  - @brains/contracts@0.2.0-alpha.1202
  - @brains/utils@0.2.0-alpha.1202
  - @brains/plugins@0.2.0-alpha.1202
  - @brains/atproto-contracts@0.2.0-alpha.1202
  - @brains/operation-context@0.2.0-alpha.1202
  - @brains/site-composition@0.2.0-alpha.1202
  - @brains/http-host@0.2.0-alpha.1202
  - @brains/templates@0.2.0-alpha.1202
  - @brains/image@0.2.0-alpha.1202
  - @brains/recurring-checks@0.2.0-alpha.1202
  - @brains/runtime-state@0.2.0-alpha.1202
  - @brains/scheduler@0.2.0-alpha.1202

## 0.2.0-alpha.1201

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1201
  - @brains/contracts@0.2.0-alpha.1201
  - @brains/image@0.2.0-alpha.1201
  - @brains/operation-context@0.2.0-alpha.1201
  - @brains/site-composition@0.2.0-alpha.1201
  - @brains/utils@0.2.0-alpha.1201
  - @brains/http-host@0.2.0-alpha.1201
  - @brains/plugins@0.2.0-alpha.1201
  - @brains/recurring-checks@0.2.0-alpha.1201
  - @brains/runtime-state@0.2.0-alpha.1201
  - @brains/scheduler@0.2.0-alpha.1201
  - @brains/templates@0.2.0-alpha.1201

## 0.2.0-alpha.1200

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1200
  - @brains/contracts@0.2.0-alpha.1200
  - @brains/image@0.2.0-alpha.1200
  - @brains/operation-context@0.2.0-alpha.1200
  - @brains/site-composition@0.2.0-alpha.1200
  - @brains/utils@0.2.0-alpha.1200
  - @brains/http-host@0.2.0-alpha.1200
  - @brains/plugins@0.2.0-alpha.1200
  - @brains/recurring-checks@0.2.0-alpha.1200
  - @brains/runtime-state@0.2.0-alpha.1200
  - @brains/scheduler@0.2.0-alpha.1200
  - @brains/templates@0.2.0-alpha.1200

## 0.2.0-alpha.1199

### Patch Changes

- Updated dependencies [[`adb4260`](https://github.com/rizom-ai/brains/commit/adb4260db07b4565f5fdeb73b6cf034a3b6ef35d)]:
  - @brains/contracts@0.2.0-alpha.1199
  - @brains/atproto-contracts@0.2.0-alpha.1199
  - @brains/operation-context@0.2.0-alpha.1199
  - @brains/site-composition@0.2.0-alpha.1199
  - @brains/http-host@0.2.0-alpha.1199
  - @brains/plugins@0.2.0-alpha.1199
  - @brains/templates@0.2.0-alpha.1199
  - @brains/image@0.2.0-alpha.1199
  - @brains/recurring-checks@0.2.0-alpha.1199
  - @brains/utils@0.2.0-alpha.1199
  - @brains/runtime-state@0.2.0-alpha.1199
  - @brains/scheduler@0.2.0-alpha.1199

## 0.2.0-alpha.1198

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.1198
  - @brains/image@0.2.0-alpha.1198
  - @brains/http-host@0.2.0-alpha.1198
  - @brains/atproto-contracts@0.2.0-alpha.1198
  - @brains/contracts@0.2.0-alpha.1198
  - @brains/operation-context@0.2.0-alpha.1198
  - @brains/site-composition@0.2.0-alpha.1198
  - @brains/utils@0.2.0-alpha.1198
  - @brains/recurring-checks@0.2.0-alpha.1198
  - @brains/runtime-state@0.2.0-alpha.1198
  - @brains/scheduler@0.2.0-alpha.1198
  - @brains/templates@0.2.0-alpha.1198

## 0.2.0-alpha.1197

### Patch Changes

- [#1933](https://github.com/rizom-ai/brains/pull/1933) [`bee5d8a`](https://github.com/rizom-ai/brains/commit/bee5d8aaca92cc4114a44b962c2ff6c7b3c98e96) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Guide the assistant to keep local lookups in the brain, distinguish dates and times belonging to different events, and preserve the end of pasted text when saving it.

- [#1930](https://github.com/rizom-ai/brains/pull/1930) [`e760d02`](https://github.com/rizom-ai/brains/commit/e760d021dd7e35590c69fccea7e757f5612e6e91) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Reduce repeated tool input on hosted chat turns. Inline single-use schema references and let the assistant load administrative reports and publishing actions when needed. Direct tool inputs, permissions and validation are unchanged.
- Updated dependencies [[`b85dd62`](https://github.com/rizom-ai/brains/commit/b85dd620b03c5b724ff3f9ad51acc4b90d6d0647)]:
  - @brains/contracts@0.2.0-alpha.1197
  - @brains/plugins@0.2.0-alpha.1197
  - @brains/atproto-contracts@0.2.0-alpha.1197
  - @brains/operation-context@0.2.0-alpha.1197
  - @brains/site-composition@0.2.0-alpha.1197
  - @brains/http-host@0.2.0-alpha.1197
  - @brains/templates@0.2.0-alpha.1197
  - @brains/image@0.2.0-alpha.1197
  - @brains/recurring-checks@0.2.0-alpha.1197
  - @brains/utils@0.2.0-alpha.1197
  - @brains/runtime-state@0.2.0-alpha.1197
  - @brains/scheduler@0.2.0-alpha.1197

## 0.2.0-alpha.1196

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1196
  - @brains/contracts@0.2.0-alpha.1196
  - @brains/image@0.2.0-alpha.1196
  - @brains/operation-context@0.2.0-alpha.1196
  - @brains/site-composition@0.2.0-alpha.1196
  - @brains/utils@0.2.0-alpha.1196
  - @brains/http-host@0.2.0-alpha.1196
  - @brains/plugins@0.2.0-alpha.1196
  - @brains/recurring-checks@0.2.0-alpha.1196
  - @brains/runtime-state@0.2.0-alpha.1196
  - @brains/scheduler@0.2.0-alpha.1196
  - @brains/templates@0.2.0-alpha.1196

## 0.2.0-alpha.1195

### Patch Changes

- Updated dependencies [[`23b1085`](https://github.com/rizom-ai/brains/commit/23b1085581c0705f0cd04c60262a76ccef5486e7), [`8e4bafd`](https://github.com/rizom-ai/brains/commit/8e4bafd3bd679250feef454e2ae155435b3343ab), [`cd1a4b6`](https://github.com/rizom-ai/brains/commit/cd1a4b6ddc9a0e4869cd8075f6f7118fdbfa4dd5)]:
  - @brains/contracts@0.2.0-alpha.1195
  - @brains/atproto-contracts@0.2.0-alpha.1195
  - @brains/operation-context@0.2.0-alpha.1195
  - @brains/site-composition@0.2.0-alpha.1195
  - @brains/http-host@0.2.0-alpha.1195
  - @brains/plugins@0.2.0-alpha.1195
  - @brains/templates@0.2.0-alpha.1195
  - @brains/image@0.2.0-alpha.1195
  - @brains/recurring-checks@0.2.0-alpha.1195
  - @brains/utils@0.2.0-alpha.1195
  - @brains/runtime-state@0.2.0-alpha.1195
  - @brains/scheduler@0.2.0-alpha.1195

## 0.2.0-alpha.1194

### Patch Changes

- [#1916](https://github.com/rizom-ai/brains/pull/1916) [`8778dfa`](https://github.com/rizom-ai/brains/commit/8778dfa3ba839467a823f823fe647b0a3a791829) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Use verified source cards instead of duplicate visitor citation lists. Read a uniquely named public section directly when a visitor requests its link, and match search retries to that section.
- Updated dependencies [[`3c64e6b`](https://github.com/rizom-ai/brains/commit/3c64e6b67126529558824658dbbfaedea4be1bb2), [`8778dfa`](https://github.com/rizom-ai/brains/commit/8778dfa3ba839467a823f823fe647b0a3a791829), [`2cbd04e`](https://github.com/rizom-ai/brains/commit/2cbd04e1daf5cd3c14a2c5c724492b421d739e3e), [`eef6bca`](https://github.com/rizom-ai/brains/commit/eef6bcae218846d2edd27305e24d80d8d52aa3df)]:
  - @brains/contracts@0.2.0-alpha.1194
  - @brains/utils@0.2.0-alpha.1194
  - @brains/plugins@0.2.0-alpha.1194
  - @brains/atproto-contracts@0.2.0-alpha.1194
  - @brains/operation-context@0.2.0-alpha.1194
  - @brains/site-composition@0.2.0-alpha.1194
  - @brains/http-host@0.2.0-alpha.1194
  - @brains/templates@0.2.0-alpha.1194
  - @brains/image@0.2.0-alpha.1194
  - @brains/recurring-checks@0.2.0-alpha.1194
  - @brains/runtime-state@0.2.0-alpha.1194
  - @brains/scheduler@0.2.0-alpha.1194

## 0.2.0-alpha.1193

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1193
  - @brains/contracts@0.2.0-alpha.1193
  - @brains/image@0.2.0-alpha.1193
  - @brains/operation-context@0.2.0-alpha.1193
  - @brains/site-composition@0.2.0-alpha.1193
  - @brains/utils@0.2.0-alpha.1193
  - @brains/http-host@0.2.0-alpha.1193
  - @brains/plugins@0.2.0-alpha.1193
  - @brains/recurring-checks@0.2.0-alpha.1193
  - @brains/runtime-state@0.2.0-alpha.1193
  - @brains/scheduler@0.2.0-alpha.1193
  - @brains/templates@0.2.0-alpha.1193

## 0.2.0-alpha.1192

### Patch Changes

- [#1908](https://github.com/rizom-ai/brains/pull/1908) [`717ccba`](https://github.com/rizom-ai/brains/commit/717ccba68732f9632bcec500f5dd04809d1b1004) Thanks [@yeehaa123](https://github.com/yeehaa123)! - When a background job that derives content expires or stops, the brain now asks the model to stop too. A cancelled attempt that finishes late no longer starts applying its results.

- [#1912](https://github.com/rizom-ai/brains/pull/1912) [`5896e25`](https://github.com/rizom-ai/brains/commit/5896e25b6b690888b02b4ed2e92e05653cf786c6) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The brain is guided to ask what you want to connect when the target is unclear, use the matching Studio form for setup, and avoid looking for private account information in saved content. If a setup link uses the wrong field, the reply names eligible fields and their labels without repeating the submitted values. For members, the brain is also guided to give general advice without searching personal records and to run independent lookups together.

- [#1910](https://github.com/rizom-ai/brains/pull/1910) [`8048b7a`](https://github.com/rizom-ai/brains/commit/8048b7ade77980001eeb2ac37aec697b47b12bb4) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The brain now sends shorter instructions for typed fields when saving or editing entries. When answering a contact question, it is also asked to leave out unrelated contact details from the same record.

- [#1909](https://github.com/rizom-ai/brains/pull/1909) [`1a7e9b1`](https://github.com/rizom-ai/brains/commit/1a7e9b1fefc42281e3fdf17321ddd062e2f5d6ad) Thanks [@yeehaa123](https://github.com/yeehaa123)! - When saving pasted text, a follow-up question now keeps the draft and its title with the original author and audience. Approving an earlier save uses the text shown for that approval, even if another draft is waiting for an answer.
- Updated dependencies [[`717ccba`](https://github.com/rizom-ai/brains/commit/717ccba68732f9632bcec500f5dd04809d1b1004), [`b16eb8f`](https://github.com/rizom-ai/brains/commit/b16eb8f8b92b7e2633b388ac9ef306245e03b984), [`d7d725c`](https://github.com/rizom-ai/brains/commit/d7d725c5c1079f31bdd590dfa8b24b875a733c34)]:
  - @brains/plugins@0.2.0-alpha.1192
  - @brains/contracts@0.2.0-alpha.1192
  - @brains/image@0.2.0-alpha.1192
  - @brains/http-host@0.2.0-alpha.1192
  - @brains/atproto-contracts@0.2.0-alpha.1192
  - @brains/operation-context@0.2.0-alpha.1192
  - @brains/site-composition@0.2.0-alpha.1192
  - @brains/templates@0.2.0-alpha.1192
  - @brains/recurring-checks@0.2.0-alpha.1192
  - @brains/utils@0.2.0-alpha.1192
  - @brains/runtime-state@0.2.0-alpha.1192
  - @brains/scheduler@0.2.0-alpha.1192

## 0.2.0-alpha.1191

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1191
  - @brains/contracts@0.2.0-alpha.1191
  - @brains/image@0.2.0-alpha.1191
  - @brains/operation-context@0.2.0-alpha.1191
  - @brains/site-composition@0.2.0-alpha.1191
  - @brains/utils@0.2.0-alpha.1191
  - @brains/http-host@0.2.0-alpha.1191
  - @brains/plugins@0.2.0-alpha.1191
  - @brains/recurring-checks@0.2.0-alpha.1191
  - @brains/runtime-state@0.2.0-alpha.1191
  - @brains/scheduler@0.2.0-alpha.1191
  - @brains/templates@0.2.0-alpha.1191

## 0.2.0-alpha.1190

### Patch Changes

- Updated dependencies [[`b61d2b9`](https://github.com/rizom-ai/brains/commit/b61d2b9e52fee08251882a73d85497a521f2f43b)]:
  - @brains/contracts@0.2.0-alpha.1190
  - @brains/atproto-contracts@0.2.0-alpha.1190
  - @brains/operation-context@0.2.0-alpha.1190
  - @brains/site-composition@0.2.0-alpha.1190
  - @brains/http-host@0.2.0-alpha.1190
  - @brains/plugins@0.2.0-alpha.1190
  - @brains/templates@0.2.0-alpha.1190
  - @brains/image@0.2.0-alpha.1190
  - @brains/recurring-checks@0.2.0-alpha.1190
  - @brains/utils@0.2.0-alpha.1190
  - @brains/runtime-state@0.2.0-alpha.1190
  - @brains/scheduler@0.2.0-alpha.1190

## 0.2.0-alpha.1189

### Patch Changes

- Updated dependencies [[`8b5e2f3`](https://github.com/rizom-ai/brains/commit/8b5e2f321154042370fcea27f5b18231ff8cfc45)]:
  - @brains/contracts@0.2.0-alpha.1189
  - @brains/plugins@0.2.0-alpha.1189
  - @brains/atproto-contracts@0.2.0-alpha.1189
  - @brains/operation-context@0.2.0-alpha.1189
  - @brains/site-composition@0.2.0-alpha.1189
  - @brains/http-host@0.2.0-alpha.1189
  - @brains/templates@0.2.0-alpha.1189
  - @brains/image@0.2.0-alpha.1189
  - @brains/recurring-checks@0.2.0-alpha.1189
  - @brains/utils@0.2.0-alpha.1189
  - @brains/runtime-state@0.2.0-alpha.1189
  - @brains/scheduler@0.2.0-alpha.1189

## 0.2.0-alpha.1188

### Patch Changes

- Updated dependencies [[`7552b5f`](https://github.com/rizom-ai/brains/commit/7552b5fadf8d6b330a7ac6e41d10534d2b8a14f6)]:
  - @brains/contracts@0.2.0-alpha.1188
  - @brains/plugins@0.2.0-alpha.1188
  - @brains/atproto-contracts@0.2.0-alpha.1188
  - @brains/operation-context@0.2.0-alpha.1188
  - @brains/site-composition@0.2.0-alpha.1188
  - @brains/http-host@0.2.0-alpha.1188
  - @brains/templates@0.2.0-alpha.1188
  - @brains/image@0.2.0-alpha.1188
  - @brains/recurring-checks@0.2.0-alpha.1188
  - @brains/utils@0.2.0-alpha.1188
  - @brains/runtime-state@0.2.0-alpha.1188
  - @brains/scheduler@0.2.0-alpha.1188

## 0.2.0-alpha.1187

### Patch Changes

- Updated dependencies [[`d8aaab0`](https://github.com/rizom-ai/brains/commit/d8aaab0e7d9adda94218c1287c190425116644e0)]:
  - @brains/contracts@0.2.0-alpha.1187
  - @brains/atproto-contracts@0.2.0-alpha.1187
  - @brains/operation-context@0.2.0-alpha.1187
  - @brains/site-composition@0.2.0-alpha.1187
  - @brains/http-host@0.2.0-alpha.1187
  - @brains/plugins@0.2.0-alpha.1187
  - @brains/templates@0.2.0-alpha.1187
  - @brains/image@0.2.0-alpha.1187
  - @brains/recurring-checks@0.2.0-alpha.1187
  - @brains/utils@0.2.0-alpha.1187
  - @brains/runtime-state@0.2.0-alpha.1187
  - @brains/scheduler@0.2.0-alpha.1187

## 0.2.0-alpha.1186

### Patch Changes

- Updated dependencies [[`2ccf956`](https://github.com/rizom-ai/brains/commit/2ccf9569923ef1893f7f75337e15019e7909803b)]:
  - @brains/utils@0.2.0-alpha.1186
  - @brains/plugins@0.2.0-alpha.1186
  - @brains/atproto-contracts@0.2.0-alpha.1186
  - @brains/contracts@0.2.0-alpha.1186
  - @brains/image@0.2.0-alpha.1186
  - @brains/site-composition@0.2.0-alpha.1186
  - @brains/http-host@0.2.0-alpha.1186
  - @brains/recurring-checks@0.2.0-alpha.1186
  - @brains/runtime-state@0.2.0-alpha.1186
  - @brains/scheduler@0.2.0-alpha.1186
  - @brains/templates@0.2.0-alpha.1186
  - @brains/operation-context@0.2.0-alpha.1186

## 0.2.0-alpha.1185

### Patch Changes

- Updated dependencies [[`df54a6a`](https://github.com/rizom-ai/brains/commit/df54a6a24ecc1e99761e81fb29446f63ff21aa02)]:
  - @brains/plugins@0.2.0-alpha.1185
  - @brains/image@0.2.0-alpha.1185
  - @brains/http-host@0.2.0-alpha.1185
  - @brains/atproto-contracts@0.2.0-alpha.1185
  - @brains/contracts@0.2.0-alpha.1185
  - @brains/operation-context@0.2.0-alpha.1185
  - @brains/site-composition@0.2.0-alpha.1185
  - @brains/utils@0.2.0-alpha.1185
  - @brains/recurring-checks@0.2.0-alpha.1185
  - @brains/runtime-state@0.2.0-alpha.1185
  - @brains/scheduler@0.2.0-alpha.1185
  - @brains/templates@0.2.0-alpha.1185

## 0.2.0-alpha.1184

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.1184
  - @brains/plugins@0.2.0-alpha.1184
  - @brains/atproto-contracts@0.2.0-alpha.1184
  - @brains/operation-context@0.2.0-alpha.1184
  - @brains/site-composition@0.2.0-alpha.1184
  - @brains/http-host@0.2.0-alpha.1184
  - @brains/templates@0.2.0-alpha.1184
  - @brains/image@0.2.0-alpha.1184
  - @brains/recurring-checks@0.2.0-alpha.1184
  - @brains/utils@0.2.0-alpha.1184
  - @brains/runtime-state@0.2.0-alpha.1184
  - @brains/scheduler@0.2.0-alpha.1184

## 0.2.0-alpha.1183

### Patch Changes

- [#1883](https://github.com/rizom-ai/brains/pull/1883) [`37d1ea8`](https://github.com/rizom-ai/brains/commit/37d1ea89e40b9fc1da48f8ff5fb4e95b87c37e65) Thanks [@yeehaa123](https://github.com/yeehaa123)! - When a visitor asks for a link or source, search for public pages that can be cited. Make room for them within the usual result limit and retry once if the first search finds no linkable page and the turn has room.
- Updated dependencies [[`f8f4cdf`](https://github.com/rizom-ai/brains/commit/f8f4cdf37a598425b599bf3609b7eea68ff91448)]:
  - @brains/plugins@0.2.0-alpha.1183
  - @brains/image@0.2.0-alpha.1183
  - @brains/http-host@0.2.0-alpha.1183
  - @brains/recurring-checks@0.2.0-alpha.1183
  - @brains/atproto-contracts@0.2.0-alpha.1183
  - @brains/contracts@0.2.0-alpha.1183
  - @brains/operation-context@0.2.0-alpha.1183
  - @brains/site-composition@0.2.0-alpha.1183
  - @brains/utils@0.2.0-alpha.1183
  - @brains/runtime-state@0.2.0-alpha.1183
  - @brains/scheduler@0.2.0-alpha.1183
  - @brains/templates@0.2.0-alpha.1183

## 0.2.0-alpha.1182

### Patch Changes

- Updated dependencies [[`84bd71b`](https://github.com/rizom-ai/brains/commit/84bd71b0de75a05e6a2b8094f3c06e540cc77782)]:
  - @brains/contracts@0.2.0-alpha.1182
  - @brains/plugins@0.2.0-alpha.1182
  - @brains/atproto-contracts@0.2.0-alpha.1182
  - @brains/operation-context@0.2.0-alpha.1182
  - @brains/site-composition@0.2.0-alpha.1182
  - @brains/http-host@0.2.0-alpha.1182
  - @brains/templates@0.2.0-alpha.1182
  - @brains/image@0.2.0-alpha.1182
  - @brains/recurring-checks@0.2.0-alpha.1182
  - @brains/utils@0.2.0-alpha.1182
  - @brains/runtime-state@0.2.0-alpha.1182
  - @brains/scheduler@0.2.0-alpha.1182

## 0.2.0-alpha.1181

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1181
  - @brains/contracts@0.2.0-alpha.1181
  - @brains/image@0.2.0-alpha.1181
  - @brains/operation-context@0.2.0-alpha.1181
  - @brains/site-composition@0.2.0-alpha.1181
  - @brains/utils@0.2.0-alpha.1181
  - @brains/http-host@0.2.0-alpha.1181
  - @brains/plugins@0.2.0-alpha.1181
  - @brains/recurring-checks@0.2.0-alpha.1181
  - @brains/runtime-state@0.2.0-alpha.1181
  - @brains/scheduler@0.2.0-alpha.1181
  - @brains/templates@0.2.0-alpha.1181

## 0.2.0-alpha.1180

### Patch Changes

- Updated dependencies [[`346533a`](https://github.com/rizom-ai/brains/commit/346533a069fb93d873a40f62587bf9450fe99f54)]:
  - @brains/plugins@0.2.0-alpha.1180
  - @brains/image@0.2.0-alpha.1180
  - @brains/http-host@0.2.0-alpha.1180
  - @brains/atproto-contracts@0.2.0-alpha.1180
  - @brains/contracts@0.2.0-alpha.1180
  - @brains/operation-context@0.2.0-alpha.1180
  - @brains/site-composition@0.2.0-alpha.1180
  - @brains/utils@0.2.0-alpha.1180
  - @brains/recurring-checks@0.2.0-alpha.1180
  - @brains/runtime-state@0.2.0-alpha.1180
  - @brains/scheduler@0.2.0-alpha.1180
  - @brains/templates@0.2.0-alpha.1180

## 0.2.0-alpha.1179

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1179
  - @brains/contracts@0.2.0-alpha.1179
  - @brains/image@0.2.0-alpha.1179
  - @brains/operation-context@0.2.0-alpha.1179
  - @brains/site-composition@0.2.0-alpha.1179
  - @brains/utils@0.2.0-alpha.1179
  - @brains/http-host@0.2.0-alpha.1179
  - @brains/plugins@0.2.0-alpha.1179
  - @brains/recurring-checks@0.2.0-alpha.1179
  - @brains/runtime-state@0.2.0-alpha.1179
  - @brains/scheduler@0.2.0-alpha.1179
  - @brains/templates@0.2.0-alpha.1179

## 0.2.0-alpha.1178

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1178
  - @brains/contracts@0.2.0-alpha.1178
  - @brains/image@0.2.0-alpha.1178
  - @brains/operation-context@0.2.0-alpha.1178
  - @brains/site-composition@0.2.0-alpha.1178
  - @brains/utils@0.2.0-alpha.1178
  - @brains/http-host@0.2.0-alpha.1178
  - @brains/plugins@0.2.0-alpha.1178
  - @brains/recurring-checks@0.2.0-alpha.1178
  - @brains/runtime-state@0.2.0-alpha.1178
  - @brains/scheduler@0.2.0-alpha.1178
  - @brains/templates@0.2.0-alpha.1178

## 0.2.0-alpha.1177

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1177
  - @brains/contracts@0.2.0-alpha.1177
  - @brains/image@0.2.0-alpha.1177
  - @brains/operation-context@0.2.0-alpha.1177
  - @brains/site-composition@0.2.0-alpha.1177
  - @brains/utils@0.2.0-alpha.1177
  - @brains/http-host@0.2.0-alpha.1177
  - @brains/plugins@0.2.0-alpha.1177
  - @brains/recurring-checks@0.2.0-alpha.1177
  - @brains/runtime-state@0.2.0-alpha.1177
  - @brains/scheduler@0.2.0-alpha.1177
  - @brains/templates@0.2.0-alpha.1177

## 0.2.0-alpha.1176

### Patch Changes

- Updated dependencies [[`79e3545`](https://github.com/rizom-ai/brains/commit/79e35456c0ba8121942c209e10422f7845d89cac)]:
  - @brains/contracts@0.2.0-alpha.1176
  - @brains/atproto-contracts@0.2.0-alpha.1176
  - @brains/operation-context@0.2.0-alpha.1176
  - @brains/site-composition@0.2.0-alpha.1176
  - @brains/http-host@0.2.0-alpha.1176
  - @brains/plugins@0.2.0-alpha.1176
  - @brains/templates@0.2.0-alpha.1176
  - @brains/image@0.2.0-alpha.1176
  - @brains/recurring-checks@0.2.0-alpha.1176
  - @brains/utils@0.2.0-alpha.1176
  - @brains/runtime-state@0.2.0-alpha.1176
  - @brains/scheduler@0.2.0-alpha.1176

## 0.2.0-alpha.1175

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1175
  - @brains/contracts@0.2.0-alpha.1175
  - @brains/image@0.2.0-alpha.1175
  - @brains/operation-context@0.2.0-alpha.1175
  - @brains/site-composition@0.2.0-alpha.1175
  - @brains/utils@0.2.0-alpha.1175
  - @brains/http-host@0.2.0-alpha.1175
  - @brains/plugins@0.2.0-alpha.1175
  - @brains/recurring-checks@0.2.0-alpha.1175
  - @brains/runtime-state@0.2.0-alpha.1175
  - @brains/scheduler@0.2.0-alpha.1175
  - @brains/templates@0.2.0-alpha.1175

## 0.2.0-alpha.1174

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1174
  - @brains/contracts@0.2.0-alpha.1174
  - @brains/image@0.2.0-alpha.1174
  - @brains/operation-context@0.2.0-alpha.1174
  - @brains/site-composition@0.2.0-alpha.1174
  - @brains/utils@0.2.0-alpha.1174
  - @brains/http-host@0.2.0-alpha.1174
  - @brains/plugins@0.2.0-alpha.1174
  - @brains/recurring-checks@0.2.0-alpha.1174
  - @brains/runtime-state@0.2.0-alpha.1174
  - @brains/scheduler@0.2.0-alpha.1174
  - @brains/templates@0.2.0-alpha.1174

## 0.2.0-alpha.1173

### Patch Changes

- [#1858](https://github.com/rizom-ai/brains/pull/1858) [`54ac68a`](https://github.com/rizom-ai/brains/commit/54ac68a06f48ce8c4e63133f9ef09e7af2fd8bb5) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Run an Inbox, Board or opportunity review again in the same chat to compare previously opened cards or opportunities with their current state. A new deadline, changed owner or note can be distinguished from completed work, and a saved opportunity decision from a suggestion. The comparison doesn't change any records.

  Chat now checks for a separate request to add a Board note, so explaining a card move need not leave a note in your name.

- Updated dependencies [[`09430c3`](https://github.com/rizom-ai/brains/commit/09430c3e0a644babb7812055643bb8e08f7b873a), [`54ac68a`](https://github.com/rizom-ai/brains/commit/54ac68a06f48ce8c4e63133f9ef09e7af2fd8bb5)]:
  - @brains/utils@0.2.0-alpha.1173
  - @brains/contracts@0.2.0-alpha.1173
  - @brains/plugins@0.2.0-alpha.1173
  - @brains/atproto-contracts@0.2.0-alpha.1173
  - @brains/image@0.2.0-alpha.1173
  - @brains/site-composition@0.2.0-alpha.1173
  - @brains/http-host@0.2.0-alpha.1173
  - @brains/recurring-checks@0.2.0-alpha.1173
  - @brains/runtime-state@0.2.0-alpha.1173
  - @brains/scheduler@0.2.0-alpha.1173
  - @brains/templates@0.2.0-alpha.1173
  - @brains/operation-context@0.2.0-alpha.1173

## 0.2.0-alpha.1172

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1172
  - @brains/contracts@0.2.0-alpha.1172
  - @brains/image@0.2.0-alpha.1172
  - @brains/operation-context@0.2.0-alpha.1172
  - @brains/site-composition@0.2.0-alpha.1172
  - @brains/utils@0.2.0-alpha.1172
  - @brains/http-host@0.2.0-alpha.1172
  - @brains/plugins@0.2.0-alpha.1172
  - @brains/recurring-checks@0.2.0-alpha.1172
  - @brains/runtime-state@0.2.0-alpha.1172
  - @brains/scheduler@0.2.0-alpha.1172
  - @brains/templates@0.2.0-alpha.1172

## 0.2.0-alpha.1171

### Patch Changes

- Updated dependencies []:
  - @brains/image@0.2.0-alpha.1171
  - @brains/plugins@0.2.0-alpha.1171
  - @brains/http-host@0.2.0-alpha.1171
  - @brains/atproto-contracts@0.2.0-alpha.1171
  - @brains/contracts@0.2.0-alpha.1171
  - @brains/operation-context@0.2.0-alpha.1171
  - @brains/site-composition@0.2.0-alpha.1171
  - @brains/utils@0.2.0-alpha.1171
  - @brains/recurring-checks@0.2.0-alpha.1171
  - @brains/runtime-state@0.2.0-alpha.1171
  - @brains/scheduler@0.2.0-alpha.1171
  - @brains/templates@0.2.0-alpha.1171

## 0.2.0-alpha.1170

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1170
  - @brains/contracts@0.2.0-alpha.1170
  - @brains/image@0.2.0-alpha.1170
  - @brains/operation-context@0.2.0-alpha.1170
  - @brains/site-composition@0.2.0-alpha.1170
  - @brains/utils@0.2.0-alpha.1170
  - @brains/http-host@0.2.0-alpha.1170
  - @brains/plugins@0.2.0-alpha.1170
  - @brains/recurring-checks@0.2.0-alpha.1170
  - @brains/runtime-state@0.2.0-alpha.1170
  - @brains/scheduler@0.2.0-alpha.1170
  - @brains/templates@0.2.0-alpha.1170

## 0.2.0-alpha.1169

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1169
  - @brains/contracts@0.2.0-alpha.1169
  - @brains/image@0.2.0-alpha.1169
  - @brains/operation-context@0.2.0-alpha.1169
  - @brains/site-composition@0.2.0-alpha.1169
  - @brains/utils@0.2.0-alpha.1169
  - @brains/http-host@0.2.0-alpha.1169
  - @brains/plugins@0.2.0-alpha.1169
  - @brains/recurring-checks@0.2.0-alpha.1169
  - @brains/runtime-state@0.2.0-alpha.1169
  - @brains/scheduler@0.2.0-alpha.1169
  - @brains/templates@0.2.0-alpha.1169

## 0.2.0-alpha.1168

### Patch Changes

- Updated dependencies [[`6efcee2`](https://github.com/rizom-ai/brains/commit/6efcee2bff413db77f45147a5fc3dc30dbfe61d6), [`52cbc87`](https://github.com/rizom-ai/brains/commit/52cbc87e80e8da297fceebad43ba5625f3730fda)]:
  - @brains/contracts@0.2.0-alpha.1168
  - @brains/utils@0.2.0-alpha.1168
  - @brains/atproto-contracts@0.2.0-alpha.1168
  - @brains/operation-context@0.2.0-alpha.1168
  - @brains/site-composition@0.2.0-alpha.1168
  - @brains/http-host@0.2.0-alpha.1168
  - @brains/plugins@0.2.0-alpha.1168
  - @brains/templates@0.2.0-alpha.1168
  - @brains/image@0.2.0-alpha.1168
  - @brains/recurring-checks@0.2.0-alpha.1168
  - @brains/runtime-state@0.2.0-alpha.1168
  - @brains/scheduler@0.2.0-alpha.1168

## 0.2.0-alpha.1167

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.1167
  - @brains/image@0.2.0-alpha.1167
  - @brains/http-host@0.2.0-alpha.1167
  - @brains/atproto-contracts@0.2.0-alpha.1167
  - @brains/contracts@0.2.0-alpha.1167
  - @brains/operation-context@0.2.0-alpha.1167
  - @brains/site-composition@0.2.0-alpha.1167
  - @brains/utils@0.2.0-alpha.1167
  - @brains/recurring-checks@0.2.0-alpha.1167
  - @brains/runtime-state@0.2.0-alpha.1167
  - @brains/scheduler@0.2.0-alpha.1167
  - @brains/templates@0.2.0-alpha.1167

## 0.2.0-alpha.1166

### Patch Changes

- [#1848](https://github.com/rizom-ai/brains/pull/1848) [`ba6dc40`](https://github.com/rizom-ai/brains/commit/ba6dc40ed12ba6148904046fa0246fdf219d40a5) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Small edits to a note now match the text the brain reads, so adding a line at the end of a note or changing a field in its header works. An edit that fails names the text it did not find. The brain no longer says "Confirmation required" when there is nothing to approve: it requests the approval, or says that nothing is waiting.
- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.1166
  - @brains/image@0.2.0-alpha.1166
  - @brains/http-host@0.2.0-alpha.1166
  - @brains/atproto-contracts@0.2.0-alpha.1166
  - @brains/contracts@0.2.0-alpha.1166
  - @brains/operation-context@0.2.0-alpha.1166
  - @brains/site-composition@0.2.0-alpha.1166
  - @brains/utils@0.2.0-alpha.1166
  - @brains/recurring-checks@0.2.0-alpha.1166
  - @brains/runtime-state@0.2.0-alpha.1166
  - @brains/scheduler@0.2.0-alpha.1166
  - @brains/templates@0.2.0-alpha.1166

## 0.2.0-alpha.1165

### Patch Changes

- Updated dependencies [[`7a5a795`](https://github.com/rizom-ai/brains/commit/7a5a7953dbb8f0212fdbc6a2189a72071afa4212)]:
  - @brains/plugins@0.2.0-alpha.1165
  - @brains/contracts@0.2.0-alpha.1165
  - @brains/image@0.2.0-alpha.1165
  - @brains/http-host@0.2.0-alpha.1165
  - @brains/atproto-contracts@0.2.0-alpha.1165
  - @brains/operation-context@0.2.0-alpha.1165
  - @brains/site-composition@0.2.0-alpha.1165
  - @brains/templates@0.2.0-alpha.1165
  - @brains/recurring-checks@0.2.0-alpha.1165
  - @brains/utils@0.2.0-alpha.1165
  - @brains/runtime-state@0.2.0-alpha.1165
  - @brains/scheduler@0.2.0-alpha.1165

## 0.2.0-alpha.1164

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1164
  - @brains/contracts@0.2.0-alpha.1164
  - @brains/image@0.2.0-alpha.1164
  - @brains/operation-context@0.2.0-alpha.1164
  - @brains/site-composition@0.2.0-alpha.1164
  - @brains/utils@0.2.0-alpha.1164
  - @brains/http-host@0.2.0-alpha.1164
  - @brains/plugins@0.2.0-alpha.1164
  - @brains/recurring-checks@0.2.0-alpha.1164
  - @brains/runtime-state@0.2.0-alpha.1164
  - @brains/scheduler@0.2.0-alpha.1164
  - @brains/templates@0.2.0-alpha.1164

## 0.2.0-alpha.1163

### Patch Changes

- Updated dependencies [[`73707b2`](https://github.com/rizom-ai/brains/commit/73707b2391673b8e778e191cea4f32d602857d03)]:
  - @brains/contracts@0.2.0-alpha.1163
  - @brains/atproto-contracts@0.2.0-alpha.1163
  - @brains/operation-context@0.2.0-alpha.1163
  - @brains/site-composition@0.2.0-alpha.1163
  - @brains/http-host@0.2.0-alpha.1163
  - @brains/plugins@0.2.0-alpha.1163
  - @brains/templates@0.2.0-alpha.1163
  - @brains/image@0.2.0-alpha.1163
  - @brains/recurring-checks@0.2.0-alpha.1163
  - @brains/utils@0.2.0-alpha.1163
  - @brains/runtime-state@0.2.0-alpha.1163
  - @brains/scheduler@0.2.0-alpha.1163

## 0.2.0-alpha.1162

### Patch Changes

- [#1844](https://github.com/rizom-ai/brains/pull/1844) [`0ab7739`](https://github.com/rizom-ai/brains/commit/0ab77395c6168312a1d9008cea940bd318ee0e76) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Corrections to how the brain behaves where others read along:

  - An approval that expired because someone joined the conversation is answered with one message that names nothing. An approval someone may not give stays open for the person who may.
  - Someone invited to a private Matrix room later can no longer be handed what was said there before: the brain sets the history of its rooms, and of private rooms where it has the rights, to begin at the invitation.
  - Asked whether anything is hidden from a conversation, how much, or which, the brain always gives the same answer. Asked about something said before others could read along, it says that it does not use that here.
  - When it cannot find what a person asks to read, change or delete in a shared place, it offers to do it in private, whether or not the entry exists.

  On Matrix:

  - The brain joins a room when a teammate with trusted access invites it, not only direct chats.
  - In a room with more than two people it answers only when mentioned or replied to, also when that room began as a direct chat.
  - The typing notice stops as soon as the answer is there.

  In every chat, the brain can save an earlier answer as a note, not only the latest, and can change who may see an entry.

- Updated dependencies [[`0ab7739`](https://github.com/rizom-ai/brains/commit/0ab77395c6168312a1d9008cea940bd318ee0e76)]:
  - @brains/contracts@0.2.0-alpha.1162
  - @brains/plugins@0.2.0-alpha.1162
  - @brains/atproto-contracts@0.2.0-alpha.1162
  - @brains/operation-context@0.2.0-alpha.1162
  - @brains/site-composition@0.2.0-alpha.1162
  - @brains/http-host@0.2.0-alpha.1162
  - @brains/templates@0.2.0-alpha.1162
  - @brains/image@0.2.0-alpha.1162
  - @brains/recurring-checks@0.2.0-alpha.1162
  - @brains/utils@0.2.0-alpha.1162
  - @brains/runtime-state@0.2.0-alpha.1162
  - @brains/scheduler@0.2.0-alpha.1162

## 0.2.0-alpha.1161

### Patch Changes

- [#1843](https://github.com/rizom-ai/brains/pull/1843) [`a166ff7`](https://github.com/rizom-ai/brains/commit/a166ff7ce2944883ae588ea9bfb6688737b37501) Thanks [@yeehaa123](https://github.com/yeehaa123)! - In a Discord or Slack channel or a Matrix room, the brain now keeps to what everyone there may see, whoever asks. Restricted content no longer appears in any shared place, only in a direct message.

  What teams will notice: in a channel that is not one of the brain's configured spaces, the brain uses public content only, for admins too. It no longer brings back earlier uploads there, and approvals for anything above the channel's level move to a direct message. Memory kept as restricted, the default outside the team bundle, is recalled in direct messages only. Playbook guidance for admins appears in direct messages only. In a Matrix room the level follows from the members: one person the brain does not know, even if only invited, makes the room public.

  What an admin can set: **Studio → Brain → Connections → Team channel IDs** (or `teamChannels` on the Discord or Slack adapter) lists the channels only the team can read, where shared content may be used. Left empty, the configured spaces count as the team's. Keep direct messages on so people can ask there for what a channel may not show.

- Updated dependencies [[`a166ff7`](https://github.com/rizom-ai/brains/commit/a166ff7ce2944883ae588ea9bfb6688737b37501)]:
  - @brains/plugins@0.2.0-alpha.1161
  - @brains/contracts@0.2.0-alpha.1161
  - @brains/image@0.2.0-alpha.1161
  - @brains/http-host@0.2.0-alpha.1161
  - @brains/atproto-contracts@0.2.0-alpha.1161
  - @brains/operation-context@0.2.0-alpha.1161
  - @brains/site-composition@0.2.0-alpha.1161
  - @brains/templates@0.2.0-alpha.1161
  - @brains/recurring-checks@0.2.0-alpha.1161
  - @brains/utils@0.2.0-alpha.1161
  - @brains/runtime-state@0.2.0-alpha.1161
  - @brains/scheduler@0.2.0-alpha.1161

## 0.2.0-alpha.1160

### Patch Changes

- Updated dependencies [[`e29e759`](https://github.com/rizom-ai/brains/commit/e29e7596905e368abd145a07da2863355c7ec213)]:
  - @brains/contracts@0.2.0-alpha.1160
  - @brains/plugins@0.2.0-alpha.1160
  - @brains/atproto-contracts@0.2.0-alpha.1160
  - @brains/operation-context@0.2.0-alpha.1160
  - @brains/site-composition@0.2.0-alpha.1160
  - @brains/http-host@0.2.0-alpha.1160
  - @brains/templates@0.2.0-alpha.1160
  - @brains/image@0.2.0-alpha.1160
  - @brains/recurring-checks@0.2.0-alpha.1160
  - @brains/utils@0.2.0-alpha.1160
  - @brains/runtime-state@0.2.0-alpha.1160
  - @brains/scheduler@0.2.0-alpha.1160

## 0.2.0-alpha.1159

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1159
  - @brains/contracts@0.2.0-alpha.1159
  - @brains/image@0.2.0-alpha.1159
  - @brains/operation-context@0.2.0-alpha.1159
  - @brains/site-composition@0.2.0-alpha.1159
  - @brains/utils@0.2.0-alpha.1159
  - @brains/http-host@0.2.0-alpha.1159
  - @brains/plugins@0.2.0-alpha.1159
  - @brains/recurring-checks@0.2.0-alpha.1159
  - @brains/runtime-state@0.2.0-alpha.1159
  - @brains/scheduler@0.2.0-alpha.1159
  - @brains/templates@0.2.0-alpha.1159

## 0.2.0-alpha.1158

### Patch Changes

- Updated dependencies [[`cd0f4b8`](https://github.com/rizom-ai/brains/commit/cd0f4b89a6353f67e75a15d5ae52a9f4bc7e96a5)]:
  - @brains/contracts@0.2.0-alpha.1158
  - @brains/atproto-contracts@0.2.0-alpha.1158
  - @brains/operation-context@0.2.0-alpha.1158
  - @brains/site-composition@0.2.0-alpha.1158
  - @brains/http-host@0.2.0-alpha.1158
  - @brains/plugins@0.2.0-alpha.1158
  - @brains/templates@0.2.0-alpha.1158
  - @brains/image@0.2.0-alpha.1158
  - @brains/recurring-checks@0.2.0-alpha.1158
  - @brains/utils@0.2.0-alpha.1158
  - @brains/runtime-state@0.2.0-alpha.1158
  - @brains/scheduler@0.2.0-alpha.1158

## 0.2.0-alpha.1157

### Patch Changes

- [#1839](https://github.com/rizom-ai/brains/pull/1839) [`4646e0d`](https://github.com/rizom-ai/brains/commit/4646e0d034feb054d1bb72472a33c5d6391599e8) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Route network questions to peers with matching expertise rather than generic chat and search tools. Apply site-approved link corrections to generated guest answers, omit pages already linked from related reading, and show each contributing Brain's name only once per source row.
- Updated dependencies [[`4646e0d`](https://github.com/rizom-ai/brains/commit/4646e0d034feb054d1bb72472a33c5d6391599e8)]:
  - @brains/site-composition@0.2.0-alpha.1157
  - @brains/utils@0.2.0-alpha.1157
  - @brains/plugins@0.2.0-alpha.1157
  - @brains/atproto-contracts@0.2.0-alpha.1157
  - @brains/contracts@0.2.0-alpha.1157
  - @brains/image@0.2.0-alpha.1157
  - @brains/http-host@0.2.0-alpha.1157
  - @brains/recurring-checks@0.2.0-alpha.1157
  - @brains/runtime-state@0.2.0-alpha.1157
  - @brains/scheduler@0.2.0-alpha.1157
  - @brains/templates@0.2.0-alpha.1157
  - @brains/operation-context@0.2.0-alpha.1157

## 0.2.0-alpha.1156

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1156
  - @brains/contracts@0.2.0-alpha.1156
  - @brains/image@0.2.0-alpha.1156
  - @brains/operation-context@0.2.0-alpha.1156
  - @brains/site-composition@0.2.0-alpha.1156
  - @brains/utils@0.2.0-alpha.1156
  - @brains/http-host@0.2.0-alpha.1156
  - @brains/plugins@0.2.0-alpha.1156
  - @brains/recurring-checks@0.2.0-alpha.1156
  - @brains/runtime-state@0.2.0-alpha.1156
  - @brains/scheduler@0.2.0-alpha.1156
  - @brains/templates@0.2.0-alpha.1156

## 0.2.0-alpha.1155

### Patch Changes

- [#1833](https://github.com/rizom-ai/brains/pull/1833) [`6e0fe03`](https://github.com/rizom-ai/brains/commit/6e0fe030802edf1f045296e187b50584aa3bfb9b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The brain's Matrix notifications, invitations and link messages are now encrypted in encrypted rooms. They used to arrive there as plain text, and Element marked them with a red warning. A message that cannot be encrypted is not sent: it is tried again while the bot's encryption is starting, and otherwise fails with a code that says why. Chats the brain opens to deliver a message are encrypted too when it holds the bot's keys. On a first deploy, where the homeserver starts after the brain, the bot now gets its encryption without a restart.
- Updated dependencies [[`df9e349`](https://github.com/rizom-ai/brains/commit/df9e349f3cb9951c72f1e43c932d72c1ed696bb3), [`6e0fe03`](https://github.com/rizom-ai/brains/commit/6e0fe030802edf1f045296e187b50584aa3bfb9b)]:
  - @brains/contracts@0.2.0-alpha.1155
  - @brains/atproto-contracts@0.2.0-alpha.1155
  - @brains/operation-context@0.2.0-alpha.1155
  - @brains/site-composition@0.2.0-alpha.1155
  - @brains/http-host@0.2.0-alpha.1155
  - @brains/plugins@0.2.0-alpha.1155
  - @brains/templates@0.2.0-alpha.1155
  - @brains/image@0.2.0-alpha.1155
  - @brains/recurring-checks@0.2.0-alpha.1155
  - @brains/utils@0.2.0-alpha.1155
  - @brains/runtime-state@0.2.0-alpha.1155
  - @brains/scheduler@0.2.0-alpha.1155

## 0.2.0-alpha.1154

### Patch Changes

- Updated dependencies [[`48f574a`](https://github.com/rizom-ai/brains/commit/48f574acc80d018643d21594943331578a47d79c)]:
  - @brains/contracts@0.2.0-alpha.1154
  - @brains/atproto-contracts@0.2.0-alpha.1154
  - @brains/operation-context@0.2.0-alpha.1154
  - @brains/site-composition@0.2.0-alpha.1154
  - @brains/http-host@0.2.0-alpha.1154
  - @brains/plugins@0.2.0-alpha.1154
  - @brains/templates@0.2.0-alpha.1154
  - @brains/image@0.2.0-alpha.1154
  - @brains/recurring-checks@0.2.0-alpha.1154
  - @brains/utils@0.2.0-alpha.1154
  - @brains/runtime-state@0.2.0-alpha.1154
  - @brains/scheduler@0.2.0-alpha.1154

## 0.2.0-alpha.1153

### Patch Changes

- Updated dependencies [[`d668be6`](https://github.com/rizom-ai/brains/commit/d668be68fc590862c52c0966ca1c7cf93e6a9f3a), [`6e15aac`](https://github.com/rizom-ai/brains/commit/6e15aace95c190464b0c43e8c500871d18c94acc)]:
  - @brains/contracts@0.2.0-alpha.1153
  - @brains/atproto-contracts@0.2.0-alpha.1153
  - @brains/operation-context@0.2.0-alpha.1153
  - @brains/site-composition@0.2.0-alpha.1153
  - @brains/http-host@0.2.0-alpha.1153
  - @brains/plugins@0.2.0-alpha.1153
  - @brains/templates@0.2.0-alpha.1153
  - @brains/image@0.2.0-alpha.1153
  - @brains/recurring-checks@0.2.0-alpha.1153
  - @brains/utils@0.2.0-alpha.1153
  - @brains/runtime-state@0.2.0-alpha.1153
  - @brains/scheduler@0.2.0-alpha.1153

## 0.2.0-alpha.1152

### Patch Changes

- [#1825](https://github.com/rizom-ai/brains/pull/1825) [`baa9006`](https://github.com/rizom-ai/brains/commit/baa90060913e39ca0e3c22d5fd45ca5cf7ecc504) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Keep the public sources a visitor's answer used, including pages read directly, cited search results and replies from other Brains. Offer semantic matches separately as related reading, without crediting them on the network or saving them as FAQ sources.
- Updated dependencies [[`baa9006`](https://github.com/rizom-ai/brains/commit/baa90060913e39ca0e3c22d5fd45ca5cf7ecc504)]:
  - @brains/contracts@0.2.0-alpha.1152
  - @brains/plugins@0.2.0-alpha.1152
  - @brains/atproto-contracts@0.2.0-alpha.1152
  - @brains/operation-context@0.2.0-alpha.1152
  - @brains/site-composition@0.2.0-alpha.1152
  - @brains/http-host@0.2.0-alpha.1152
  - @brains/templates@0.2.0-alpha.1152
  - @brains/image@0.2.0-alpha.1152
  - @brains/recurring-checks@0.2.0-alpha.1152
  - @brains/utils@0.2.0-alpha.1152
  - @brains/runtime-state@0.2.0-alpha.1152
  - @brains/scheduler@0.2.0-alpha.1152

## 0.2.0-alpha.1151

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1151
  - @brains/contracts@0.2.0-alpha.1151
  - @brains/image@0.2.0-alpha.1151
  - @brains/operation-context@0.2.0-alpha.1151
  - @brains/site-composition@0.2.0-alpha.1151
  - @brains/utils@0.2.0-alpha.1151
  - @brains/http-host@0.2.0-alpha.1151
  - @brains/plugins@0.2.0-alpha.1151
  - @brains/recurring-checks@0.2.0-alpha.1151
  - @brains/runtime-state@0.2.0-alpha.1151
  - @brains/scheduler@0.2.0-alpha.1151
  - @brains/templates@0.2.0-alpha.1151

## 0.2.0-alpha.1150

### Patch Changes

- Updated dependencies [[`96b2c38`](https://github.com/rizom-ai/brains/commit/96b2c38a9a207faa5116098a7cbd93fcc608dfcb)]:
  - @brains/plugins@0.2.0-alpha.1150
  - @brains/image@0.2.0-alpha.1150
  - @brains/http-host@0.2.0-alpha.1150
  - @brains/atproto-contracts@0.2.0-alpha.1150
  - @brains/contracts@0.2.0-alpha.1150
  - @brains/operation-context@0.2.0-alpha.1150
  - @brains/site-composition@0.2.0-alpha.1150
  - @brains/utils@0.2.0-alpha.1150
  - @brains/recurring-checks@0.2.0-alpha.1150
  - @brains/runtime-state@0.2.0-alpha.1150
  - @brains/scheduler@0.2.0-alpha.1150
  - @brains/templates@0.2.0-alpha.1150

## 0.2.0-alpha.1149

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1149
  - @brains/contracts@0.2.0-alpha.1149
  - @brains/image@0.2.0-alpha.1149
  - @brains/operation-context@0.2.0-alpha.1149
  - @brains/site-composition@0.2.0-alpha.1149
  - @brains/utils@0.2.0-alpha.1149
  - @brains/http-host@0.2.0-alpha.1149
  - @brains/plugins@0.2.0-alpha.1149
  - @brains/recurring-checks@0.2.0-alpha.1149
  - @brains/runtime-state@0.2.0-alpha.1149
  - @brains/scheduler@0.2.0-alpha.1149
  - @brains/templates@0.2.0-alpha.1149

## 0.2.0-alpha.1148

### Patch Changes

- Updated dependencies [[`979c660`](https://github.com/rizom-ai/brains/commit/979c66062670b581cc20c549046a3f5a6351f0ec)]:
  - @brains/utils@0.2.0-alpha.1148
  - @brains/atproto-contracts@0.2.0-alpha.1148
  - @brains/contracts@0.2.0-alpha.1148
  - @brains/image@0.2.0-alpha.1148
  - @brains/site-composition@0.2.0-alpha.1148
  - @brains/http-host@0.2.0-alpha.1148
  - @brains/plugins@0.2.0-alpha.1148
  - @brains/recurring-checks@0.2.0-alpha.1148
  - @brains/runtime-state@0.2.0-alpha.1148
  - @brains/scheduler@0.2.0-alpha.1148
  - @brains/templates@0.2.0-alpha.1148
  - @brains/operation-context@0.2.0-alpha.1148

## 0.2.0-alpha.1147

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1147
  - @brains/contracts@0.2.0-alpha.1147
  - @brains/image@0.2.0-alpha.1147
  - @brains/operation-context@0.2.0-alpha.1147
  - @brains/site-composition@0.2.0-alpha.1147
  - @brains/utils@0.2.0-alpha.1147
  - @brains/http-host@0.2.0-alpha.1147
  - @brains/plugins@0.2.0-alpha.1147
  - @brains/recurring-checks@0.2.0-alpha.1147
  - @brains/runtime-state@0.2.0-alpha.1147
  - @brains/scheduler@0.2.0-alpha.1147
  - @brains/templates@0.2.0-alpha.1147

## 0.2.0-alpha.1146

### Patch Changes

- Updated dependencies [[`064180b`](https://github.com/rizom-ai/brains/commit/064180b2b55ce1e43399b332ae72113368d71f14), [`1bf335e`](https://github.com/rizom-ai/brains/commit/1bf335ed94d2b253519abe30e638ad5eb28bc3e0), [`0f772c4`](https://github.com/rizom-ai/brains/commit/0f772c491ac70de66b59cd56c252f24182226b94)]:
  - @brains/utils@0.2.0-alpha.1146
  - @brains/plugins@0.2.0-alpha.1146
  - @brains/atproto-contracts@0.2.0-alpha.1146
  - @brains/contracts@0.2.0-alpha.1146
  - @brains/image@0.2.0-alpha.1146
  - @brains/site-composition@0.2.0-alpha.1146
  - @brains/http-host@0.2.0-alpha.1146
  - @brains/recurring-checks@0.2.0-alpha.1146
  - @brains/runtime-state@0.2.0-alpha.1146
  - @brains/scheduler@0.2.0-alpha.1146
  - @brains/templates@0.2.0-alpha.1146
  - @brains/operation-context@0.2.0-alpha.1146

## 0.2.0-alpha.1145

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1145
  - @brains/contracts@0.2.0-alpha.1145
  - @brains/image@0.2.0-alpha.1145
  - @brains/operation-context@0.2.0-alpha.1145
  - @brains/site-composition@0.2.0-alpha.1145
  - @brains/utils@0.2.0-alpha.1145
  - @brains/http-host@0.2.0-alpha.1145
  - @brains/plugins@0.2.0-alpha.1145
  - @brains/recurring-checks@0.2.0-alpha.1145
  - @brains/runtime-state@0.2.0-alpha.1145
  - @brains/scheduler@0.2.0-alpha.1145
  - @brains/templates@0.2.0-alpha.1145

## 0.2.0-alpha.1144

### Patch Changes

- [#1810](https://github.com/rizom-ai/brains/pull/1810) [`e08f5a2`](https://github.com/rizom-ai/brains/commit/e08f5a23ca1aa388abe0d5caa09ccb215ba2d848) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A body that opens with a `---` line is no longer read for a header in the last places that still looked for one. A site page takes its cover and Open Graph images from an entry's fields, not from a block its body opens with. `system_create` of a paperstage from written text or from a deck keeps a body's opening block as text unless the caller says the content is a whole document. Memory excerpts and the action-item and claim lists no longer cut the text between two horizontal rules. A generated note whose body opens with a block of `key: value` lines or a rule keeps it as its text. Interface and projection entity reads now offer `getEntityReadForm`, so the web chat's Ask copy and series descriptions read the style guide in the form its type's reads hold it. The unused `shell:base-entity-display` template is removed.
- Updated dependencies [[`e08f5a2`](https://github.com/rizom-ai/brains/commit/e08f5a23ca1aa388abe0d5caa09ccb215ba2d848)]:
  - @brains/image@0.2.0-alpha.1144
  - @brains/plugins@0.2.0-alpha.1144
  - @brains/http-host@0.2.0-alpha.1144
  - @brains/atproto-contracts@0.2.0-alpha.1144
  - @brains/contracts@0.2.0-alpha.1144
  - @brains/operation-context@0.2.0-alpha.1144
  - @brains/site-composition@0.2.0-alpha.1144
  - @brains/utils@0.2.0-alpha.1144
  - @brains/recurring-checks@0.2.0-alpha.1144
  - @brains/runtime-state@0.2.0-alpha.1144
  - @brains/scheduler@0.2.0-alpha.1144
  - @brains/templates@0.2.0-alpha.1144

## 0.2.0-alpha.1143

### Patch Changes

- [#1809](https://github.com/rizom-ai/brains/pull/1809) [`2cde43a`](https://github.com/rizom-ai/brains/commit/2cde43af9e53561d2d02474bc5ce5ff372b39c60) Thanks [@yeehaa123](https://github.com/yeehaa123)! - An entry whose body opens with a `---` line (a block of `key: value` lines, a horizontal rule, a `---js` line or an empty `---` pair) is no longer read for a header when it is read as its body. Before, `system_create` from an entry, search excerpts, cited answers and Studio cards cut that block; its `title:` named the entry in embeddings, wiki links, related entries, Studio's Home and History and the site's page titles; and a `---js` line made embedding, link conversion, route generation, an Open Graph image, the starter character and saving a field throw. A refined note whose body was updated alone, or a generated record filling a placed stub, is no longer refused for losing its project, and a filled stub keeps the order of its fields. `entityTitle` takes the form of the entry it is handed.
- Updated dependencies [[`2cde43a`](https://github.com/rizom-ai/brains/commit/2cde43af9e53561d2d02474bc5ce5ff372b39c60)]:
  - @brains/plugins@0.2.0-alpha.1143
  - @brains/image@0.2.0-alpha.1143
  - @brains/http-host@0.2.0-alpha.1143
  - @brains/atproto-contracts@0.2.0-alpha.1143
  - @brains/contracts@0.2.0-alpha.1143
  - @brains/operation-context@0.2.0-alpha.1143
  - @brains/site-composition@0.2.0-alpha.1143
  - @brains/utils@0.2.0-alpha.1143
  - @brains/recurring-checks@0.2.0-alpha.1143
  - @brains/runtime-state@0.2.0-alpha.1143
  - @brains/scheduler@0.2.0-alpha.1143
  - @brains/templates@0.2.0-alpha.1143

## 0.2.0-alpha.1142

### Patch Changes

- Updated dependencies [[`1ae8c96`](https://github.com/rizom-ai/brains/commit/1ae8c962fcdfe7eecd76daf680d12cd0471e4f7b), [`1cda1d0`](https://github.com/rizom-ai/brains/commit/1cda1d022d5bef0ee685d8514154be8745680888)]:
  - @brains/contracts@0.2.0-alpha.1142
  - @brains/plugins@0.2.0-alpha.1142
  - @brains/http-host@0.2.0-alpha.1142
  - @brains/atproto-contracts@0.2.0-alpha.1142
  - @brains/operation-context@0.2.0-alpha.1142
  - @brains/site-composition@0.2.0-alpha.1142
  - @brains/templates@0.2.0-alpha.1142
  - @brains/image@0.2.0-alpha.1142
  - @brains/recurring-checks@0.2.0-alpha.1142
  - @brains/utils@0.2.0-alpha.1142
  - @brains/runtime-state@0.2.0-alpha.1142
  - @brains/scheduler@0.2.0-alpha.1142

## 0.2.0-alpha.1141

### Patch Changes

- Updated dependencies [[`c036206`](https://github.com/rizom-ai/brains/commit/c03620658bbe190cc79be72d94ac5dfda12305be)]:
  - @brains/contracts@0.2.0-alpha.1141
  - @brains/plugins@0.2.0-alpha.1141
  - @brains/atproto-contracts@0.2.0-alpha.1141
  - @brains/operation-context@0.2.0-alpha.1141
  - @brains/site-composition@0.2.0-alpha.1141
  - @brains/http-host@0.2.0-alpha.1141
  - @brains/templates@0.2.0-alpha.1141
  - @brains/image@0.2.0-alpha.1141
  - @brains/recurring-checks@0.2.0-alpha.1141
  - @brains/utils@0.2.0-alpha.1141
  - @brains/runtime-state@0.2.0-alpha.1141
  - @brains/scheduler@0.2.0-alpha.1141

## 0.2.0-alpha.1140

### Patch Changes

- Updated dependencies []:
  - @brains/site-composition@0.2.0-alpha.1140
  - @brains/plugins@0.2.0-alpha.1140
  - @brains/templates@0.2.0-alpha.1140
  - @brains/image@0.2.0-alpha.1140
  - @brains/http-host@0.2.0-alpha.1140
  - @brains/recurring-checks@0.2.0-alpha.1140
  - @brains/atproto-contracts@0.2.0-alpha.1140
  - @brains/contracts@0.2.0-alpha.1140
  - @brains/operation-context@0.2.0-alpha.1140
  - @brains/utils@0.2.0-alpha.1140
  - @brains/runtime-state@0.2.0-alpha.1140
  - @brains/scheduler@0.2.0-alpha.1140

## 0.2.0-alpha.1139

### Patch Changes

- Updated dependencies [[`74531c2`](https://github.com/rizom-ai/brains/commit/74531c2e8065435f03fc8485cc1593c53a71ee8e), [`6bdcc2d`](https://github.com/rizom-ai/brains/commit/6bdcc2dc6ac248182b6610d8e1aae7e7fef21427), [`e34ddcd`](https://github.com/rizom-ai/brains/commit/e34ddcd5c0aab89fee3e407c98928c67ef64ec54)]:
  - @brains/contracts@0.2.0-alpha.1139
  - @brains/utils@0.2.0-alpha.1139
  - @brains/plugins@0.2.0-alpha.1139
  - @brains/image@0.2.0-alpha.1139
  - @brains/atproto-contracts@0.2.0-alpha.1139
  - @brains/operation-context@0.2.0-alpha.1139
  - @brains/site-composition@0.2.0-alpha.1139
  - @brains/http-host@0.2.0-alpha.1139
  - @brains/templates@0.2.0-alpha.1139
  - @brains/recurring-checks@0.2.0-alpha.1139
  - @brains/runtime-state@0.2.0-alpha.1139
  - @brains/scheduler@0.2.0-alpha.1139

## 0.2.0-alpha.1138

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1138
  - @brains/contracts@0.2.0-alpha.1138
  - @brains/image@0.2.0-alpha.1138
  - @brains/operation-context@0.2.0-alpha.1138
  - @brains/site-composition@0.2.0-alpha.1138
  - @brains/utils@0.2.0-alpha.1138
  - @brains/http-host@0.2.0-alpha.1138
  - @brains/plugins@0.2.0-alpha.1138
  - @brains/recurring-checks@0.2.0-alpha.1138
  - @brains/runtime-state@0.2.0-alpha.1138
  - @brains/scheduler@0.2.0-alpha.1138
  - @brains/templates@0.2.0-alpha.1138

## 0.2.0-alpha.1137

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1137
  - @brains/contracts@0.2.0-alpha.1137
  - @brains/image@0.2.0-alpha.1137
  - @brains/operation-context@0.2.0-alpha.1137
  - @brains/site-composition@0.2.0-alpha.1137
  - @brains/utils@0.2.0-alpha.1137
  - @brains/http-host@0.2.0-alpha.1137
  - @brains/plugins@0.2.0-alpha.1137
  - @brains/recurring-checks@0.2.0-alpha.1137
  - @brains/runtime-state@0.2.0-alpha.1137
  - @brains/scheduler@0.2.0-alpha.1137
  - @brains/templates@0.2.0-alpha.1137

## 0.2.0-alpha.1136

### Patch Changes

- [#1761](https://github.com/rizom-ai/brains/pull/1761) [`1c1efd4`](https://github.com/rizom-ai/brains/commit/1c1efd4f76e2bfc6f198cee0447dddd9df067ea6) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The login-protected site preview, which includes drafts, now opens only for admins. Anyone else who signs in sees a page saying the preview is for admins, with the choice to sign out and sign in as an admin. The role is checked on every preview request, so an account that is no longer an admin loses preview access straight away. Admins sign in as before. Studio's Site page offers **Open preview** only to those who can open it: admins when the preview requires login, and everyone who opens Site when it is public. Trusted members can still build the preview.
- Updated dependencies [[`1c1efd4`](https://github.com/rizom-ai/brains/commit/1c1efd4f76e2bfc6f198cee0447dddd9df067ea6)]:
  - @brains/contracts@0.2.0-alpha.1136
  - @brains/plugins@0.2.0-alpha.1136
  - @brains/atproto-contracts@0.2.0-alpha.1136
  - @brains/operation-context@0.2.0-alpha.1136
  - @brains/site-composition@0.2.0-alpha.1136
  - @brains/http-host@0.2.0-alpha.1136
  - @brains/templates@0.2.0-alpha.1136
  - @brains/image@0.2.0-alpha.1136
  - @brains/recurring-checks@0.2.0-alpha.1136
  - @brains/utils@0.2.0-alpha.1136
  - @brains/runtime-state@0.2.0-alpha.1136
  - @brains/scheduler@0.2.0-alpha.1136

## 0.2.0-alpha.1135

### Patch Changes

- Updated dependencies [[`354aefd`](https://github.com/rizom-ai/brains/commit/354aefdd72cb9d89e828a57803dbcb3344bbb357)]:
  - @brains/contracts@0.2.0-alpha.1135
  - @brains/atproto-contracts@0.2.0-alpha.1135
  - @brains/operation-context@0.2.0-alpha.1135
  - @brains/site-composition@0.2.0-alpha.1135
  - @brains/http-host@0.2.0-alpha.1135
  - @brains/plugins@0.2.0-alpha.1135
  - @brains/templates@0.2.0-alpha.1135
  - @brains/image@0.2.0-alpha.1135
  - @brains/recurring-checks@0.2.0-alpha.1135
  - @brains/utils@0.2.0-alpha.1135
  - @brains/runtime-state@0.2.0-alpha.1135
  - @brains/scheduler@0.2.0-alpha.1135

## 0.2.0-alpha.1134

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1134
  - @brains/contracts@0.2.0-alpha.1134
  - @brains/image@0.2.0-alpha.1134
  - @brains/operation-context@0.2.0-alpha.1134
  - @brains/site-composition@0.2.0-alpha.1134
  - @brains/utils@0.2.0-alpha.1134
  - @brains/http-host@0.2.0-alpha.1134
  - @brains/plugins@0.2.0-alpha.1134
  - @brains/recurring-checks@0.2.0-alpha.1134
  - @brains/runtime-state@0.2.0-alpha.1134
  - @brains/scheduler@0.2.0-alpha.1134
  - @brains/templates@0.2.0-alpha.1134

## 0.2.0-alpha.1133

### Patch Changes

- [#1790](https://github.com/rizom-ai/brains/pull/1790) [`0a740b1`](https://github.com/rizom-ai/brains/commit/0a740b14fb70cdc63250a2a1ab050757c90c4c61) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `system_update` now leaves the fields the brain owns as stored in every operation. A fields operation already refused one; an `edits`, `content`, `document` or `source` operation is now refused too when the text it would store changes a field a schema marks as provenance or hidden, in the frontmatter or in a body read as fields, such as an agent's about and skills. The refusal names the fields and nothing is written. An update that leaves them as stored, such as a rewrite of an agent's notes, is saved as before.
- Updated dependencies [[`4f2b27d`](https://github.com/rizom-ai/brains/commit/4f2b27de12ee90c7ace0ac7580d3c8d19d0f06c1), [`0a740b1`](https://github.com/rizom-ai/brains/commit/0a740b14fb70cdc63250a2a1ab050757c90c4c61)]:
  - @brains/plugins@0.2.0-alpha.1133
  - @brains/image@0.2.0-alpha.1133
  - @brains/http-host@0.2.0-alpha.1133
  - @brains/atproto-contracts@0.2.0-alpha.1133
  - @brains/contracts@0.2.0-alpha.1133
  - @brains/operation-context@0.2.0-alpha.1133
  - @brains/site-composition@0.2.0-alpha.1133
  - @brains/utils@0.2.0-alpha.1133
  - @brains/recurring-checks@0.2.0-alpha.1133
  - @brains/runtime-state@0.2.0-alpha.1133
  - @brains/scheduler@0.2.0-alpha.1133
  - @brains/templates@0.2.0-alpha.1133

## 0.2.0-alpha.1132

### Patch Changes

- Updated dependencies [[`1c08192`](https://github.com/rizom-ai/brains/commit/1c08192d9e5f5352ed79292cda8455b145042a3a)]:
  - @brains/plugins@0.2.0-alpha.1132
  - @brains/image@0.2.0-alpha.1132
  - @brains/http-host@0.2.0-alpha.1132
  - @brains/atproto-contracts@0.2.0-alpha.1132
  - @brains/contracts@0.2.0-alpha.1132
  - @brains/operation-context@0.2.0-alpha.1132
  - @brains/site-composition@0.2.0-alpha.1132
  - @brains/utils@0.2.0-alpha.1132
  - @brains/recurring-checks@0.2.0-alpha.1132
  - @brains/runtime-state@0.2.0-alpha.1132
  - @brains/scheduler@0.2.0-alpha.1132
  - @brains/templates@0.2.0-alpha.1132

## 0.2.0-alpha.1131

### Patch Changes

- Updated dependencies [[`8577cc7`](https://github.com/rizom-ai/brains/commit/8577cc7dccc17516011e4a1dfd5b5c2db7216f54), [`fc15364`](https://github.com/rizom-ai/brains/commit/fc15364400d7064c7dee6750833197b5d54dbfbe), [`4390df3`](https://github.com/rizom-ai/brains/commit/4390df39df87dd07ee33bfa26535d443b5ea4d49)]:
  - @brains/plugins@0.2.0-alpha.1131
  - @brains/utils@0.2.0-alpha.1131
  - @brains/contracts@0.2.0-alpha.1131
  - @brains/image@0.2.0-alpha.1131
  - @brains/http-host@0.2.0-alpha.1131
  - @brains/atproto-contracts@0.2.0-alpha.1131
  - @brains/site-composition@0.2.0-alpha.1131
  - @brains/recurring-checks@0.2.0-alpha.1131
  - @brains/runtime-state@0.2.0-alpha.1131
  - @brains/scheduler@0.2.0-alpha.1131
  - @brains/templates@0.2.0-alpha.1131
  - @brains/operation-context@0.2.0-alpha.1131

## 0.2.0-alpha.1130

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1130
  - @brains/contracts@0.2.0-alpha.1130
  - @brains/image@0.2.0-alpha.1130
  - @brains/operation-context@0.2.0-alpha.1130
  - @brains/site-composition@0.2.0-alpha.1130
  - @brains/utils@0.2.0-alpha.1130
  - @brains/http-host@0.2.0-alpha.1130
  - @brains/plugins@0.2.0-alpha.1130
  - @brains/recurring-checks@0.2.0-alpha.1130
  - @brains/runtime-state@0.2.0-alpha.1130
  - @brains/scheduler@0.2.0-alpha.1130
  - @brains/templates@0.2.0-alpha.1130

## 0.2.0-alpha.1129

### Patch Changes

- [#1751](https://github.com/rizom-ai/brains/pull/1751) [`8fa17ec`](https://github.com/rizom-ai/brains/commit/8fa17ec9e1ac7a1069534746719f9eccc976285d) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Choose **Save only** to keep a side note separate, or **Save for** the named guide to check the saved record against its requirements. If the record falls short, it stays saved and the guide stays open. Authors can opt in by adding outcome bullets after a write condition. A write condition on its own still advances without an AI check.
- Updated dependencies [[`8fa17ec`](https://github.com/rizom-ai/brains/commit/8fa17ec9e1ac7a1069534746719f9eccc976285d)]:
  - @brains/contracts@0.2.0-alpha.1129
  - @brains/plugins@0.2.0-alpha.1129
  - @brains/atproto-contracts@0.2.0-alpha.1129
  - @brains/operation-context@0.2.0-alpha.1129
  - @brains/site-composition@0.2.0-alpha.1129
  - @brains/http-host@0.2.0-alpha.1129
  - @brains/templates@0.2.0-alpha.1129
  - @brains/image@0.2.0-alpha.1129
  - @brains/recurring-checks@0.2.0-alpha.1129
  - @brains/utils@0.2.0-alpha.1129
  - @brains/runtime-state@0.2.0-alpha.1129
  - @brains/scheduler@0.2.0-alpha.1129

## 0.2.0-alpha.1128

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1128
  - @brains/contracts@0.2.0-alpha.1128
  - @brains/image@0.2.0-alpha.1128
  - @brains/operation-context@0.2.0-alpha.1128
  - @brains/site-composition@0.2.0-alpha.1128
  - @brains/utils@0.2.0-alpha.1128
  - @brains/http-host@0.2.0-alpha.1128
  - @brains/plugins@0.2.0-alpha.1128
  - @brains/recurring-checks@0.2.0-alpha.1128
  - @brains/runtime-state@0.2.0-alpha.1128
  - @brains/scheduler@0.2.0-alpha.1128
  - @brains/templates@0.2.0-alpha.1128

## 0.2.0-alpha.1127

### Patch Changes

- Updated dependencies [[`62e82c3`](https://github.com/rizom-ai/brains/commit/62e82c3e9f373e29f7fa914806a7c6b47712d8c7)]:
  - @brains/plugins@0.2.0-alpha.1127
  - @brains/image@0.2.0-alpha.1127
  - @brains/http-host@0.2.0-alpha.1127
  - @brains/atproto-contracts@0.2.0-alpha.1127
  - @brains/contracts@0.2.0-alpha.1127
  - @brains/operation-context@0.2.0-alpha.1127
  - @brains/site-composition@0.2.0-alpha.1127
  - @brains/utils@0.2.0-alpha.1127
  - @brains/recurring-checks@0.2.0-alpha.1127
  - @brains/runtime-state@0.2.0-alpha.1127
  - @brains/scheduler@0.2.0-alpha.1127
  - @brains/templates@0.2.0-alpha.1127

## 0.2.0-alpha.1126

### Patch Changes

- Updated dependencies [[`1efdb89`](https://github.com/rizom-ai/brains/commit/1efdb894973da76825f1fc0af3404fef9701b201)]:
  - @brains/contracts@0.2.0-alpha.1126
  - @brains/atproto-contracts@0.2.0-alpha.1126
  - @brains/operation-context@0.2.0-alpha.1126
  - @brains/site-composition@0.2.0-alpha.1126
  - @brains/http-host@0.2.0-alpha.1126
  - @brains/plugins@0.2.0-alpha.1126
  - @brains/templates@0.2.0-alpha.1126
  - @brains/image@0.2.0-alpha.1126
  - @brains/recurring-checks@0.2.0-alpha.1126
  - @brains/utils@0.2.0-alpha.1126
  - @brains/runtime-state@0.2.0-alpha.1126
  - @brains/scheduler@0.2.0-alpha.1126

## 0.2.0-alpha.1125

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1125
  - @brains/contracts@0.2.0-alpha.1125
  - @brains/image@0.2.0-alpha.1125
  - @brains/operation-context@0.2.0-alpha.1125
  - @brains/site-composition@0.2.0-alpha.1125
  - @brains/utils@0.2.0-alpha.1125
  - @brains/http-host@0.2.0-alpha.1125
  - @brains/plugins@0.2.0-alpha.1125
  - @brains/recurring-checks@0.2.0-alpha.1125
  - @brains/runtime-state@0.2.0-alpha.1125
  - @brains/scheduler@0.2.0-alpha.1125
  - @brains/templates@0.2.0-alpha.1125

## 0.2.0-alpha.1124

### Patch Changes

- Updated dependencies [[`bd301a3`](https://github.com/rizom-ai/brains/commit/bd301a3972aceadedcbd3199222e8019c200555b)]:
  - @brains/contracts@0.2.0-alpha.1124
  - @brains/atproto-contracts@0.2.0-alpha.1124
  - @brains/operation-context@0.2.0-alpha.1124
  - @brains/site-composition@0.2.0-alpha.1124
  - @brains/http-host@0.2.0-alpha.1124
  - @brains/plugins@0.2.0-alpha.1124
  - @brains/templates@0.2.0-alpha.1124
  - @brains/image@0.2.0-alpha.1124
  - @brains/recurring-checks@0.2.0-alpha.1124
  - @brains/utils@0.2.0-alpha.1124
  - @brains/runtime-state@0.2.0-alpha.1124
  - @brains/scheduler@0.2.0-alpha.1124

## 0.2.0-alpha.1123

### Patch Changes

- Updated dependencies [[`040b21f`](https://github.com/rizom-ai/brains/commit/040b21f4a609c1513a5e55ceb37b23b522d54549)]:
  - @brains/contracts@0.2.0-alpha.1123
  - @brains/atproto-contracts@0.2.0-alpha.1123
  - @brains/operation-context@0.2.0-alpha.1123
  - @brains/site-composition@0.2.0-alpha.1123
  - @brains/http-host@0.2.0-alpha.1123
  - @brains/plugins@0.2.0-alpha.1123
  - @brains/templates@0.2.0-alpha.1123
  - @brains/image@0.2.0-alpha.1123
  - @brains/recurring-checks@0.2.0-alpha.1123
  - @brains/utils@0.2.0-alpha.1123
  - @brains/runtime-state@0.2.0-alpha.1123
  - @brains/scheduler@0.2.0-alpha.1123

## 0.2.0-alpha.1122

### Patch Changes

- Updated dependencies [[`143a1f9`](https://github.com/rizom-ai/brains/commit/143a1f9712905c54aa6e147626777ff6cbc6033b)]:
  - @brains/contracts@0.2.0-alpha.1122
  - @brains/atproto-contracts@0.2.0-alpha.1122
  - @brains/operation-context@0.2.0-alpha.1122
  - @brains/site-composition@0.2.0-alpha.1122
  - @brains/http-host@0.2.0-alpha.1122
  - @brains/plugins@0.2.0-alpha.1122
  - @brains/templates@0.2.0-alpha.1122
  - @brains/image@0.2.0-alpha.1122
  - @brains/recurring-checks@0.2.0-alpha.1122
  - @brains/utils@0.2.0-alpha.1122
  - @brains/runtime-state@0.2.0-alpha.1122
  - @brains/scheduler@0.2.0-alpha.1122

## 0.2.0-alpha.1121

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1121
  - @brains/contracts@0.2.0-alpha.1121
  - @brains/image@0.2.0-alpha.1121
  - @brains/operation-context@0.2.0-alpha.1121
  - @brains/site-composition@0.2.0-alpha.1121
  - @brains/utils@0.2.0-alpha.1121
  - @brains/http-host@0.2.0-alpha.1121
  - @brains/plugins@0.2.0-alpha.1121
  - @brains/recurring-checks@0.2.0-alpha.1121
  - @brains/runtime-state@0.2.0-alpha.1121
  - @brains/scheduler@0.2.0-alpha.1121
  - @brains/templates@0.2.0-alpha.1121

## 0.2.0-alpha.1120

### Patch Changes

- [#1591](https://github.com/rizom-ai/brains/pull/1591) [`e64652c`](https://github.com/rizom-ai/brains/commit/e64652c543620aabba56c6672b5f1f6bfa37e5f4) Thanks [@yeehaa123](https://github.com/yeehaa123)! - HTTP MCP now requires authentication unless you explicitly bind the brain to loopback for direct local access. Passkey login and setup pages restrict which scripts can run, expired challenges are cleaned up, and signing out requires a same-origin POST instead of following a link.
- Updated dependencies [[`e64652c`](https://github.com/rizom-ai/brains/commit/e64652c543620aabba56c6672b5f1f6bfa37e5f4)]:
  - @brains/plugins@0.2.0-alpha.1120
  - @brains/image@0.2.0-alpha.1120
  - @brains/http-host@0.2.0-alpha.1120
  - @brains/atproto-contracts@0.2.0-alpha.1120
  - @brains/contracts@0.2.0-alpha.1120
  - @brains/operation-context@0.2.0-alpha.1120
  - @brains/site-composition@0.2.0-alpha.1120
  - @brains/utils@0.2.0-alpha.1120
  - @brains/recurring-checks@0.2.0-alpha.1120
  - @brains/runtime-state@0.2.0-alpha.1120
  - @brains/scheduler@0.2.0-alpha.1120
  - @brains/templates@0.2.0-alpha.1120

## 0.2.0-alpha.1119

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1119
  - @brains/contracts@0.2.0-alpha.1119
  - @brains/image@0.2.0-alpha.1119
  - @brains/operation-context@0.2.0-alpha.1119
  - @brains/site-composition@0.2.0-alpha.1119
  - @brains/utils@0.2.0-alpha.1119
  - @brains/http-host@0.2.0-alpha.1119
  - @brains/plugins@0.2.0-alpha.1119
  - @brains/recurring-checks@0.2.0-alpha.1119
  - @brains/runtime-state@0.2.0-alpha.1119
  - @brains/scheduler@0.2.0-alpha.1119
  - @brains/templates@0.2.0-alpha.1119

## 0.2.0-alpha.1118

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1118
  - @brains/contracts@0.2.0-alpha.1118
  - @brains/image@0.2.0-alpha.1118
  - @brains/operation-context@0.2.0-alpha.1118
  - @brains/site-composition@0.2.0-alpha.1118
  - @brains/utils@0.2.0-alpha.1118
  - @brains/http-host@0.2.0-alpha.1118
  - @brains/plugins@0.2.0-alpha.1118
  - @brains/recurring-checks@0.2.0-alpha.1118
  - @brains/runtime-state@0.2.0-alpha.1118
  - @brains/scheduler@0.2.0-alpha.1118
  - @brains/templates@0.2.0-alpha.1118

## 0.2.0-alpha.1117

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1117
  - @brains/contracts@0.2.0-alpha.1117
  - @brains/image@0.2.0-alpha.1117
  - @brains/operation-context@0.2.0-alpha.1117
  - @brains/site-composition@0.2.0-alpha.1117
  - @brains/utils@0.2.0-alpha.1117
  - @brains/http-host@0.2.0-alpha.1117
  - @brains/plugins@0.2.0-alpha.1117
  - @brains/recurring-checks@0.2.0-alpha.1117
  - @brains/runtime-state@0.2.0-alpha.1117
  - @brains/scheduler@0.2.0-alpha.1117
  - @brains/templates@0.2.0-alpha.1117

## 0.2.0-alpha.1116

### Patch Changes

- Updated dependencies [[`74c4996`](https://github.com/rizom-ai/brains/commit/74c49968932f9957858d3a8c3e9c32e7704ae0ec)]:
  - @brains/contracts@0.2.0-alpha.1116
  - @brains/atproto-contracts@0.2.0-alpha.1116
  - @brains/operation-context@0.2.0-alpha.1116
  - @brains/site-composition@0.2.0-alpha.1116
  - @brains/http-host@0.2.0-alpha.1116
  - @brains/plugins@0.2.0-alpha.1116
  - @brains/templates@0.2.0-alpha.1116
  - @brains/image@0.2.0-alpha.1116
  - @brains/recurring-checks@0.2.0-alpha.1116
  - @brains/utils@0.2.0-alpha.1116
  - @brains/runtime-state@0.2.0-alpha.1116
  - @brains/scheduler@0.2.0-alpha.1116

## 0.2.0-alpha.1115

### Patch Changes

- Updated dependencies [[`2fca348`](https://github.com/rizom-ai/brains/commit/2fca348baaf9a2742fa04482656a346f756cf4fa)]:
  - @brains/http-host@0.2.0-alpha.1115
  - @brains/plugins@0.2.0-alpha.1115
  - @brains/image@0.2.0-alpha.1115
  - @brains/atproto-contracts@0.2.0-alpha.1115
  - @brains/contracts@0.2.0-alpha.1115
  - @brains/operation-context@0.2.0-alpha.1115
  - @brains/site-composition@0.2.0-alpha.1115
  - @brains/utils@0.2.0-alpha.1115
  - @brains/recurring-checks@0.2.0-alpha.1115
  - @brains/runtime-state@0.2.0-alpha.1115
  - @brains/scheduler@0.2.0-alpha.1115
  - @brains/templates@0.2.0-alpha.1115

## 0.2.0-alpha.1114

### Patch Changes

- [#1573](https://github.com/rizom-ai/brains/pull/1573) [`9e2c451`](https://github.com/rizom-ai/brains/commit/9e2c4517c7808e3859eeb6ab7a8234bdf4277f97) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Site previews now require login by default. Sign in with your usual passkey to return to the page you opened. Signing out also closes preview access. To share the entire preview, including drafts, set `http.previewRequiresLogin: false` in `brain.yaml` and restart the brain.
- Updated dependencies [[`9e2c451`](https://github.com/rizom-ai/brains/commit/9e2c4517c7808e3859eeb6ab7a8234bdf4277f97)]:
  - @brains/http-host@0.2.0-alpha.1114
  - @brains/plugins@0.2.0-alpha.1114
  - @brains/image@0.2.0-alpha.1114
  - @brains/atproto-contracts@0.2.0-alpha.1114
  - @brains/contracts@0.2.0-alpha.1114
  - @brains/operation-context@0.2.0-alpha.1114
  - @brains/site-composition@0.2.0-alpha.1114
  - @brains/utils@0.2.0-alpha.1114
  - @brains/recurring-checks@0.2.0-alpha.1114
  - @brains/runtime-state@0.2.0-alpha.1114
  - @brains/scheduler@0.2.0-alpha.1114
  - @brains/templates@0.2.0-alpha.1114

## 0.2.0-alpha.1113

### Patch Changes

- [#1580](https://github.com/rizom-ai/brains/pull/1580) [`39ef813`](https://github.com/rizom-ai/brains/commit/39ef81364995e4fd535ffe8be9a3dffe7d30ab99) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Production sites now publish images with their pages. Draft-only images stay off the live site, and an image used by both a draft and published content stays public until the last published reference is removed and the site is rebuilt. A production site is rebuilt when the brain starts after upgrading, which fills its image directory.
- Updated dependencies [[`39ef813`](https://github.com/rizom-ai/brains/commit/39ef81364995e4fd535ffe8be9a3dffe7d30ab99)]:
  - @brains/http-host@0.2.0-alpha.1113
  - @brains/atproto-contracts@0.2.0-alpha.1113
  - @brains/contracts@0.2.0-alpha.1113
  - @brains/image@0.2.0-alpha.1113
  - @brains/operation-context@0.2.0-alpha.1113
  - @brains/site-composition@0.2.0-alpha.1113
  - @brains/utils@0.2.0-alpha.1113
  - @brains/plugins@0.2.0-alpha.1113
  - @brains/recurring-checks@0.2.0-alpha.1113
  - @brains/runtime-state@0.2.0-alpha.1113
  - @brains/scheduler@0.2.0-alpha.1113
  - @brains/templates@0.2.0-alpha.1113

## 0.2.0-alpha.1112

### Patch Changes

- Updated dependencies [[`919f784`](https://github.com/rizom-ai/brains/commit/919f784bf24a40f1a3ac1413cd9107a8c7273219)]:
  - @brains/plugins@0.2.0-alpha.1112
  - @brains/image@0.2.0-alpha.1112
  - @brains/http-host@0.2.0-alpha.1112
  - @brains/atproto-contracts@0.2.0-alpha.1112
  - @brains/contracts@0.2.0-alpha.1112
  - @brains/operation-context@0.2.0-alpha.1112
  - @brains/site-composition@0.2.0-alpha.1112
  - @brains/utils@0.2.0-alpha.1112
  - @brains/recurring-checks@0.2.0-alpha.1112
  - @brains/runtime-state@0.2.0-alpha.1112
  - @brains/scheduler@0.2.0-alpha.1112
  - @brains/templates@0.2.0-alpha.1112

## 0.2.0-alpha.1111

### Patch Changes

- [#1572](https://github.com/rizom-ai/brains/pull/1572) [`c5ce6a8`](https://github.com/rizom-ai/brains/commit/c5ce6a845245433ae7298adecf2a6edf5172beec) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Publishing an entry, changing its queue status or setting a cover or social image now leaves a block of example fields at the start of the body untouched. Only the entry's own fields change.
- Updated dependencies [[`c5ce6a8`](https://github.com/rizom-ai/brains/commit/c5ce6a845245433ae7298adecf2a6edf5172beec)]:
  - @brains/plugins@0.2.0-alpha.1111
  - @brains/image@0.2.0-alpha.1111
  - @brains/http-host@0.2.0-alpha.1111
  - @brains/atproto-contracts@0.2.0-alpha.1111
  - @brains/contracts@0.2.0-alpha.1111
  - @brains/operation-context@0.2.0-alpha.1111
  - @brains/site-composition@0.2.0-alpha.1111
  - @brains/utils@0.2.0-alpha.1111
  - @brains/recurring-checks@0.2.0-alpha.1111
  - @brains/runtime-state@0.2.0-alpha.1111
  - @brains/scheduler@0.2.0-alpha.1111
  - @brains/templates@0.2.0-alpha.1111

## 0.2.0-alpha.1110

### Patch Changes

- [#1569](https://github.com/rizom-ai/brains/pull/1569) [`ef5b9b7`](https://github.com/rizom-ai/brains/commit/ef5b9b7415a4cd4d1c86e43d59f6842a1f579a90) Thanks [@yeehaa123](https://github.com/yeehaa123)! - If an entry changes after you read or review it, the Brain asks you to review the new version instead of applying a stale edit or deletion. A failed deletion leaves the entry's contents, translations and search index intact.
- Updated dependencies []:
  - @brains/image@0.2.0-alpha.1110
  - @brains/plugins@0.2.0-alpha.1110
  - @brains/http-host@0.2.0-alpha.1110
  - @brains/atproto-contracts@0.2.0-alpha.1110
  - @brains/contracts@0.2.0-alpha.1110
  - @brains/operation-context@0.2.0-alpha.1110
  - @brains/site-composition@0.2.0-alpha.1110
  - @brains/utils@0.2.0-alpha.1110
  - @brains/recurring-checks@0.2.0-alpha.1110
  - @brains/runtime-state@0.2.0-alpha.1110
  - @brains/scheduler@0.2.0-alpha.1110
  - @brains/templates@0.2.0-alpha.1110

## 0.2.0-alpha.1109

### Patch Changes

- [#1589](https://github.com/rizom-ai/brains/pull/1589) [`6982937`](https://github.com/rizom-ai/brains/commit/69829371a0474cd402d24dcfa1eba6a6797a25e4) Thanks [@yeehaa123](https://github.com/yeehaa123)! - When an AI provider rejects a key, the brain logs one actionable warning, backs off requests using that credential, and reports degraded operational health without taking the site offline. A replacement key can be used immediately, and a successful retry clears the warning.
- Updated dependencies [[`6982937`](https://github.com/rizom-ai/brains/commit/69829371a0474cd402d24dcfa1eba6a6797a25e4)]:
  - @brains/plugins@0.2.0-alpha.1109
  - @brains/utils@0.2.0-alpha.1109
  - @brains/image@0.2.0-alpha.1109
  - @brains/recurring-checks@0.2.0-alpha.1109
  - @brains/http-host@0.2.0-alpha.1109
  - @brains/atproto-contracts@0.2.0-alpha.1109
  - @brains/contracts@0.2.0-alpha.1109
  - @brains/site-composition@0.2.0-alpha.1109
  - @brains/runtime-state@0.2.0-alpha.1109
  - @brains/scheduler@0.2.0-alpha.1109
  - @brains/templates@0.2.0-alpha.1109
  - @brains/operation-context@0.2.0-alpha.1109

## 0.2.0-alpha.1108

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1108
  - @brains/contracts@0.2.0-alpha.1108
  - @brains/image@0.2.0-alpha.1108
  - @brains/operation-context@0.2.0-alpha.1108
  - @brains/site-composition@0.2.0-alpha.1108
  - @brains/utils@0.2.0-alpha.1108
  - @brains/http-host@0.2.0-alpha.1108
  - @brains/plugins@0.2.0-alpha.1108
  - @brains/recurring-checks@0.2.0-alpha.1108
  - @brains/runtime-state@0.2.0-alpha.1108
  - @brains/scheduler@0.2.0-alpha.1108
  - @brains/templates@0.2.0-alpha.1108

## 0.2.0-alpha.1107

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1107
  - @brains/contracts@0.2.0-alpha.1107
  - @brains/image@0.2.0-alpha.1107
  - @brains/operation-context@0.2.0-alpha.1107
  - @brains/site-composition@0.2.0-alpha.1107
  - @brains/utils@0.2.0-alpha.1107
  - @brains/http-host@0.2.0-alpha.1107
  - @brains/plugins@0.2.0-alpha.1107
  - @brains/recurring-checks@0.2.0-alpha.1107
  - @brains/runtime-state@0.2.0-alpha.1107
  - @brains/scheduler@0.2.0-alpha.1107
  - @brains/templates@0.2.0-alpha.1107

## 0.2.0-alpha.1106

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1106
  - @brains/contracts@0.2.0-alpha.1106
  - @brains/image@0.2.0-alpha.1106
  - @brains/operation-context@0.2.0-alpha.1106
  - @brains/site-composition@0.2.0-alpha.1106
  - @brains/utils@0.2.0-alpha.1106
  - @brains/http-host@0.2.0-alpha.1106
  - @brains/plugins@0.2.0-alpha.1106
  - @brains/recurring-checks@0.2.0-alpha.1106
  - @brains/runtime-state@0.2.0-alpha.1106
  - @brains/scheduler@0.2.0-alpha.1106
  - @brains/templates@0.2.0-alpha.1106

## 0.2.0-alpha.1105

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1105
  - @brains/contracts@0.2.0-alpha.1105
  - @brains/image@0.2.0-alpha.1105
  - @brains/operation-context@0.2.0-alpha.1105
  - @brains/site-composition@0.2.0-alpha.1105
  - @brains/utils@0.2.0-alpha.1105
  - @brains/http-host@0.2.0-alpha.1105
  - @brains/plugins@0.2.0-alpha.1105
  - @brains/recurring-checks@0.2.0-alpha.1105
  - @brains/runtime-state@0.2.0-alpha.1105
  - @brains/scheduler@0.2.0-alpha.1105
  - @brains/templates@0.2.0-alpha.1105

## 0.2.0-alpha.1104

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1104
  - @brains/contracts@0.2.0-alpha.1104
  - @brains/image@0.2.0-alpha.1104
  - @brains/operation-context@0.2.0-alpha.1104
  - @brains/site-composition@0.2.0-alpha.1104
  - @brains/utils@0.2.0-alpha.1104
  - @brains/http-host@0.2.0-alpha.1104
  - @brains/plugins@0.2.0-alpha.1104
  - @brains/recurring-checks@0.2.0-alpha.1104
  - @brains/runtime-state@0.2.0-alpha.1104
  - @brains/scheduler@0.2.0-alpha.1104
  - @brains/templates@0.2.0-alpha.1104

## 0.2.0-alpha.1103

### Patch Changes

- Updated dependencies [[`2ebdae5`](https://github.com/rizom-ai/brains/commit/2ebdae567dee2d60291ef300987225b18503512e)]:
  - @brains/plugins@0.2.0-alpha.1103
  - @brains/image@0.2.0-alpha.1103
  - @brains/http-host@0.2.0-alpha.1103
  - @brains/atproto-contracts@0.2.0-alpha.1103
  - @brains/contracts@0.2.0-alpha.1103
  - @brains/operation-context@0.2.0-alpha.1103
  - @brains/site-composition@0.2.0-alpha.1103
  - @brains/utils@0.2.0-alpha.1103
  - @brains/recurring-checks@0.2.0-alpha.1103
  - @brains/runtime-state@0.2.0-alpha.1103
  - @brains/scheduler@0.2.0-alpha.1103
  - @brains/templates@0.2.0-alpha.1103

## 0.2.0-alpha.1102

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1102
  - @brains/contracts@0.2.0-alpha.1102
  - @brains/image@0.2.0-alpha.1102
  - @brains/operation-context@0.2.0-alpha.1102
  - @brains/site-composition@0.2.0-alpha.1102
  - @brains/utils@0.2.0-alpha.1102
  - @brains/http-host@0.2.0-alpha.1102
  - @brains/plugins@0.2.0-alpha.1102
  - @brains/recurring-checks@0.2.0-alpha.1102
  - @brains/runtime-state@0.2.0-alpha.1102
  - @brains/scheduler@0.2.0-alpha.1102
  - @brains/templates@0.2.0-alpha.1102

## 0.2.0-alpha.1101

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1101
  - @brains/contracts@0.2.0-alpha.1101
  - @brains/image@0.2.0-alpha.1101
  - @brains/operation-context@0.2.0-alpha.1101
  - @brains/site-composition@0.2.0-alpha.1101
  - @brains/utils@0.2.0-alpha.1101
  - @brains/http-host@0.2.0-alpha.1101
  - @brains/plugins@0.2.0-alpha.1101
  - @brains/recurring-checks@0.2.0-alpha.1101
  - @brains/runtime-state@0.2.0-alpha.1101
  - @brains/scheduler@0.2.0-alpha.1101
  - @brains/templates@0.2.0-alpha.1101

## 0.2.0-alpha.1100

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1100
  - @brains/contracts@0.2.0-alpha.1100
  - @brains/image@0.2.0-alpha.1100
  - @brains/operation-context@0.2.0-alpha.1100
  - @brains/site-composition@0.2.0-alpha.1100
  - @brains/utils@0.2.0-alpha.1100
  - @brains/http-host@0.2.0-alpha.1100
  - @brains/plugins@0.2.0-alpha.1100
  - @brains/recurring-checks@0.2.0-alpha.1100
  - @brains/runtime-state@0.2.0-alpha.1100
  - @brains/scheduler@0.2.0-alpha.1100
  - @brains/templates@0.2.0-alpha.1100

## 0.2.0-alpha.1099

### Patch Changes

- Updated dependencies [[`a7562b8`](https://github.com/rizom-ai/brains/commit/a7562b8f2376be13122bbbea845185cac91b3602)]:
  - @brains/plugins@0.2.0-alpha.1099
  - @brains/image@0.2.0-alpha.1099
  - @brains/http-host@0.2.0-alpha.1099
  - @brains/atproto-contracts@0.2.0-alpha.1099
  - @brains/contracts@0.2.0-alpha.1099
  - @brains/operation-context@0.2.0-alpha.1099
  - @brains/site-composition@0.2.0-alpha.1099
  - @brains/utils@0.2.0-alpha.1099
  - @brains/recurring-checks@0.2.0-alpha.1099
  - @brains/runtime-state@0.2.0-alpha.1099
  - @brains/scheduler@0.2.0-alpha.1099
  - @brains/templates@0.2.0-alpha.1099

## 0.2.0-alpha.1098

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1098
  - @brains/contracts@0.2.0-alpha.1098
  - @brains/image@0.2.0-alpha.1098
  - @brains/operation-context@0.2.0-alpha.1098
  - @brains/site-composition@0.2.0-alpha.1098
  - @brains/utils@0.2.0-alpha.1098
  - @brains/http-host@0.2.0-alpha.1098
  - @brains/plugins@0.2.0-alpha.1098
  - @brains/recurring-checks@0.2.0-alpha.1098
  - @brains/runtime-state@0.2.0-alpha.1098
  - @brains/scheduler@0.2.0-alpha.1098
  - @brains/templates@0.2.0-alpha.1098

## 0.2.0-alpha.1097

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1097
  - @brains/contracts@0.2.0-alpha.1097
  - @brains/image@0.2.0-alpha.1097
  - @brains/operation-context@0.2.0-alpha.1097
  - @brains/site-composition@0.2.0-alpha.1097
  - @brains/utils@0.2.0-alpha.1097
  - @brains/http-host@0.2.0-alpha.1097
  - @brains/plugins@0.2.0-alpha.1097
  - @brains/recurring-checks@0.2.0-alpha.1097
  - @brains/runtime-state@0.2.0-alpha.1097
  - @brains/scheduler@0.2.0-alpha.1097
  - @brains/templates@0.2.0-alpha.1097

## 0.2.0-alpha.1096

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1096
  - @brains/contracts@0.2.0-alpha.1096
  - @brains/image@0.2.0-alpha.1096
  - @brains/operation-context@0.2.0-alpha.1096
  - @brains/site-composition@0.2.0-alpha.1096
  - @brains/utils@0.2.0-alpha.1096
  - @brains/http-host@0.2.0-alpha.1096
  - @brains/plugins@0.2.0-alpha.1096
  - @brains/recurring-checks@0.2.0-alpha.1096
  - @brains/runtime-state@0.2.0-alpha.1096
  - @brains/scheduler@0.2.0-alpha.1096
  - @brains/templates@0.2.0-alpha.1096

## 0.2.0-alpha.1095

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1095
  - @brains/contracts@0.2.0-alpha.1095
  - @brains/image@0.2.0-alpha.1095
  - @brains/operation-context@0.2.0-alpha.1095
  - @brains/site-composition@0.2.0-alpha.1095
  - @brains/utils@0.2.0-alpha.1095
  - @brains/http-host@0.2.0-alpha.1095
  - @brains/plugins@0.2.0-alpha.1095
  - @brains/recurring-checks@0.2.0-alpha.1095
  - @brains/runtime-state@0.2.0-alpha.1095
  - @brains/scheduler@0.2.0-alpha.1095
  - @brains/templates@0.2.0-alpha.1095

## 0.2.0-alpha.1094

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1094
  - @brains/contracts@0.2.0-alpha.1094
  - @brains/image@0.2.0-alpha.1094
  - @brains/operation-context@0.2.0-alpha.1094
  - @brains/site-composition@0.2.0-alpha.1094
  - @brains/utils@0.2.0-alpha.1094
  - @brains/http-host@0.2.0-alpha.1094
  - @brains/plugins@0.2.0-alpha.1094
  - @brains/recurring-checks@0.2.0-alpha.1094
  - @brains/runtime-state@0.2.0-alpha.1094
  - @brains/scheduler@0.2.0-alpha.1094
  - @brains/templates@0.2.0-alpha.1094

## 0.2.0-alpha.1093

### Patch Changes

- [#1622](https://github.com/rizom-ai/brains/pull/1622) [`315ad99`](https://github.com/rizom-ai/brains/commit/315ad9900256ebab02d8c9ffd548008349d58a94) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Shorten three write-tool descriptions in local member Chat while keeping the same inputs, permissions and confirmations. Distinguish missing lesson times from venue opening hours in Dutch, check decision conditions against the requested action, and reduce unrelated note citations from similar schedules.

- [#1622](https://github.com/rizom-ai/brains/pull/1622) [`ab1fd96`](https://github.com/rizom-ai/brains/commit/ab1fd96c42f48a1c0e02feff73ec3ac0c72a23fb) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Shorten search and listing instructions for local member Chat and distinguish finding a topic from checking the latest publication date. Clarify that using an existing cover image does not require generation. Keep multipart schedule answers in the requested language and match times, places and costs to the named activity when another note scores slightly higher. Use a matching time and price to support the source link even when the answer omits the activity name. Preserve qualifiers in a decision rule and distinguish it from a condition for a different action.
- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.1093
  - @brains/image@0.2.0-alpha.1093
  - @brains/http-host@0.2.0-alpha.1093
  - @brains/recurring-checks@0.2.0-alpha.1093
  - @brains/atproto-contracts@0.2.0-alpha.1093
  - @brains/contracts@0.2.0-alpha.1093
  - @brains/operation-context@0.2.0-alpha.1093
  - @brains/site-composition@0.2.0-alpha.1093
  - @brains/utils@0.2.0-alpha.1093
  - @brains/runtime-state@0.2.0-alpha.1093
  - @brains/scheduler@0.2.0-alpha.1093
  - @brains/templates@0.2.0-alpha.1093

## 0.2.0-alpha.1092

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1092
  - @brains/contracts@0.2.0-alpha.1092
  - @brains/image@0.2.0-alpha.1092
  - @brains/operation-context@0.2.0-alpha.1092
  - @brains/site-composition@0.2.0-alpha.1092
  - @brains/utils@0.2.0-alpha.1092
  - @brains/http-host@0.2.0-alpha.1092
  - @brains/plugins@0.2.0-alpha.1092
  - @brains/recurring-checks@0.2.0-alpha.1092
  - @brains/runtime-state@0.2.0-alpha.1092
  - @brains/scheduler@0.2.0-alpha.1092
  - @brains/templates@0.2.0-alpha.1092

## 0.2.0-alpha.1091

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1091
  - @brains/contracts@0.2.0-alpha.1091
  - @brains/image@0.2.0-alpha.1091
  - @brains/operation-context@0.2.0-alpha.1091
  - @brains/site-composition@0.2.0-alpha.1091
  - @brains/utils@0.2.0-alpha.1091
  - @brains/http-host@0.2.0-alpha.1091
  - @brains/plugins@0.2.0-alpha.1091
  - @brains/recurring-checks@0.2.0-alpha.1091
  - @brains/runtime-state@0.2.0-alpha.1091
  - @brains/scheduler@0.2.0-alpha.1091
  - @brains/templates@0.2.0-alpha.1091

## 0.2.0-alpha.1090

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1090
  - @brains/contracts@0.2.0-alpha.1090
  - @brains/image@0.2.0-alpha.1090
  - @brains/operation-context@0.2.0-alpha.1090
  - @brains/site-composition@0.2.0-alpha.1090
  - @brains/utils@0.2.0-alpha.1090
  - @brains/http-host@0.2.0-alpha.1090
  - @brains/plugins@0.2.0-alpha.1090
  - @brains/recurring-checks@0.2.0-alpha.1090
  - @brains/runtime-state@0.2.0-alpha.1090
  - @brains/scheduler@0.2.0-alpha.1090
  - @brains/templates@0.2.0-alpha.1090

## 0.2.0-alpha.1089

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1089
  - @brains/contracts@0.2.0-alpha.1089
  - @brains/image@0.2.0-alpha.1089
  - @brains/operation-context@0.2.0-alpha.1089
  - @brains/site-composition@0.2.0-alpha.1089
  - @brains/utils@0.2.0-alpha.1089
  - @brains/http-host@0.2.0-alpha.1089
  - @brains/plugins@0.2.0-alpha.1089
  - @brains/recurring-checks@0.2.0-alpha.1089
  - @brains/runtime-state@0.2.0-alpha.1089
  - @brains/scheduler@0.2.0-alpha.1089
  - @brains/templates@0.2.0-alpha.1089

## 0.2.0-alpha.1088

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1088
  - @brains/contracts@0.2.0-alpha.1088
  - @brains/image@0.2.0-alpha.1088
  - @brains/operation-context@0.2.0-alpha.1088
  - @brains/site-composition@0.2.0-alpha.1088
  - @brains/utils@0.2.0-alpha.1088
  - @brains/http-host@0.2.0-alpha.1088
  - @brains/plugins@0.2.0-alpha.1088
  - @brains/recurring-checks@0.2.0-alpha.1088
  - @brains/runtime-state@0.2.0-alpha.1088
  - @brains/scheduler@0.2.0-alpha.1088
  - @brains/templates@0.2.0-alpha.1088

## 0.2.0-alpha.1087

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1087
  - @brains/contracts@0.2.0-alpha.1087
  - @brains/image@0.2.0-alpha.1087
  - @brains/operation-context@0.2.0-alpha.1087
  - @brains/site-composition@0.2.0-alpha.1087
  - @brains/utils@0.2.0-alpha.1087
  - @brains/http-host@0.2.0-alpha.1087
  - @brains/plugins@0.2.0-alpha.1087
  - @brains/recurring-checks@0.2.0-alpha.1087
  - @brains/runtime-state@0.2.0-alpha.1087
  - @brains/scheduler@0.2.0-alpha.1087
  - @brains/templates@0.2.0-alpha.1087

## 0.2.0-alpha.1086

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1086
  - @brains/contracts@0.2.0-alpha.1086
  - @brains/image@0.2.0-alpha.1086
  - @brains/operation-context@0.2.0-alpha.1086
  - @brains/site-composition@0.2.0-alpha.1086
  - @brains/utils@0.2.0-alpha.1086
  - @brains/http-host@0.2.0-alpha.1086
  - @brains/plugins@0.2.0-alpha.1086
  - @brains/recurring-checks@0.2.0-alpha.1086
  - @brains/runtime-state@0.2.0-alpha.1086
  - @brains/scheduler@0.2.0-alpha.1086
  - @brains/templates@0.2.0-alpha.1086

## 0.2.0-alpha.1085

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1085
  - @brains/contracts@0.2.0-alpha.1085
  - @brains/image@0.2.0-alpha.1085
  - @brains/operation-context@0.2.0-alpha.1085
  - @brains/site-composition@0.2.0-alpha.1085
  - @brains/utils@0.2.0-alpha.1085
  - @brains/http-host@0.2.0-alpha.1085
  - @brains/plugins@0.2.0-alpha.1085
  - @brains/recurring-checks@0.2.0-alpha.1085
  - @brains/runtime-state@0.2.0-alpha.1085
  - @brains/scheduler@0.2.0-alpha.1085
  - @brains/templates@0.2.0-alpha.1085

## 0.2.0-alpha.1084

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1084
  - @brains/contracts@0.2.0-alpha.1084
  - @brains/image@0.2.0-alpha.1084
  - @brains/operation-context@0.2.0-alpha.1084
  - @brains/site-composition@0.2.0-alpha.1084
  - @brains/utils@0.2.0-alpha.1084
  - @brains/http-host@0.2.0-alpha.1084
  - @brains/plugins@0.2.0-alpha.1084
  - @brains/recurring-checks@0.2.0-alpha.1084
  - @brains/runtime-state@0.2.0-alpha.1084
  - @brains/scheduler@0.2.0-alpha.1084
  - @brains/templates@0.2.0-alpha.1084

## 0.2.0-alpha.1083

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1083
  - @brains/contracts@0.2.0-alpha.1083
  - @brains/image@0.2.0-alpha.1083
  - @brains/operation-context@0.2.0-alpha.1083
  - @brains/site-composition@0.2.0-alpha.1083
  - @brains/utils@0.2.0-alpha.1083
  - @brains/http-host@0.2.0-alpha.1083
  - @brains/plugins@0.2.0-alpha.1083
  - @brains/recurring-checks@0.2.0-alpha.1083
  - @brains/runtime-state@0.2.0-alpha.1083
  - @brains/scheduler@0.2.0-alpha.1083
  - @brains/templates@0.2.0-alpha.1083

## 0.2.0-alpha.1082

### Patch Changes

- Updated dependencies [[`1f17b89`](https://github.com/rizom-ai/brains/commit/1f17b8915c79a253386e1b5e748605dcf6c07117)]:
  - @brains/contracts@0.2.0-alpha.1082
  - @brains/plugins@0.2.0-alpha.1082
  - @brains/atproto-contracts@0.2.0-alpha.1082
  - @brains/operation-context@0.2.0-alpha.1082
  - @brains/site-composition@0.2.0-alpha.1082
  - @brains/http-host@0.2.0-alpha.1082
  - @brains/templates@0.2.0-alpha.1082
  - @brains/image@0.2.0-alpha.1082
  - @brains/recurring-checks@0.2.0-alpha.1082
  - @brains/utils@0.2.0-alpha.1082
  - @brains/runtime-state@0.2.0-alpha.1082
  - @brains/scheduler@0.2.0-alpha.1082

## 0.2.0-alpha.1081

### Patch Changes

- [#1602](https://github.com/rizom-ai/brains/pull/1602) [`98248cc`](https://github.com/rizom-ai/brains/commit/98248cc2f61c2c4ed6834b41e5f6782547d004f6) Thanks [@yeehaa123](https://github.com/yeehaa123)! - When a search finds a long note or file, show the passage around matching words even if it appears late in a section. Keep the same excerpt limits and mark skipped text.

- [#1602](https://github.com/rizom-ai/brains/pull/1602) [`9b34189`](https://github.com/rizom-ai/brains/commit/9b34189703b4c75e7a147fe1ce4468276a26cd8f) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add `modelRuntime.prepareAnchorChat` for dedicated loopback models with prompt caching. When enabled, the Brain prepares the Admin Anchor’s Chat instructions and tool definitions in the background at startup without submitting a question or running any tool. Off by default.
- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.1081
  - @brains/image@0.2.0-alpha.1081
  - @brains/http-host@0.2.0-alpha.1081
  - @brains/atproto-contracts@0.2.0-alpha.1081
  - @brains/contracts@0.2.0-alpha.1081
  - @brains/operation-context@0.2.0-alpha.1081
  - @brains/site-composition@0.2.0-alpha.1081
  - @brains/utils@0.2.0-alpha.1081
  - @brains/recurring-checks@0.2.0-alpha.1081
  - @brains/runtime-state@0.2.0-alpha.1081
  - @brains/scheduler@0.2.0-alpha.1081
  - @brains/templates@0.2.0-alpha.1081

## 0.2.0-alpha.1080

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1080
  - @brains/contracts@0.2.0-alpha.1080
  - @brains/image@0.2.0-alpha.1080
  - @brains/operation-context@0.2.0-alpha.1080
  - @brains/site-composition@0.2.0-alpha.1080
  - @brains/utils@0.2.0-alpha.1080
  - @brains/http-host@0.2.0-alpha.1080
  - @brains/plugins@0.2.0-alpha.1080
  - @brains/recurring-checks@0.2.0-alpha.1080
  - @brains/runtime-state@0.2.0-alpha.1080
  - @brains/scheduler@0.2.0-alpha.1080
  - @brains/templates@0.2.0-alpha.1080

## 0.2.0-alpha.1079

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1079
  - @brains/contracts@0.2.0-alpha.1079
  - @brains/image@0.2.0-alpha.1079
  - @brains/operation-context@0.2.0-alpha.1079
  - @brains/site-composition@0.2.0-alpha.1079
  - @brains/utils@0.2.0-alpha.1079
  - @brains/http-host@0.2.0-alpha.1079
  - @brains/plugins@0.2.0-alpha.1079
  - @brains/recurring-checks@0.2.0-alpha.1079
  - @brains/runtime-state@0.2.0-alpha.1079
  - @brains/scheduler@0.2.0-alpha.1079
  - @brains/templates@0.2.0-alpha.1079

## 0.2.0-alpha.1078

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1078
  - @brains/contracts@0.2.0-alpha.1078
  - @brains/image@0.2.0-alpha.1078
  - @brains/operation-context@0.2.0-alpha.1078
  - @brains/site-composition@0.2.0-alpha.1078
  - @brains/utils@0.2.0-alpha.1078
  - @brains/http-host@0.2.0-alpha.1078
  - @brains/plugins@0.2.0-alpha.1078
  - @brains/recurring-checks@0.2.0-alpha.1078
  - @brains/runtime-state@0.2.0-alpha.1078
  - @brains/scheduler@0.2.0-alpha.1078
  - @brains/templates@0.2.0-alpha.1078

## 0.2.0-alpha.1077

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1077
  - @brains/contracts@0.2.0-alpha.1077
  - @brains/image@0.2.0-alpha.1077
  - @brains/operation-context@0.2.0-alpha.1077
  - @brains/site-composition@0.2.0-alpha.1077
  - @brains/utils@0.2.0-alpha.1077
  - @brains/http-host@0.2.0-alpha.1077
  - @brains/plugins@0.2.0-alpha.1077
  - @brains/recurring-checks@0.2.0-alpha.1077
  - @brains/runtime-state@0.2.0-alpha.1077
  - @brains/scheduler@0.2.0-alpha.1077
  - @brains/templates@0.2.0-alpha.1077

## 0.2.0-alpha.1076

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1076
  - @brains/contracts@0.2.0-alpha.1076
  - @brains/image@0.2.0-alpha.1076
  - @brains/operation-context@0.2.0-alpha.1076
  - @brains/site-composition@0.2.0-alpha.1076
  - @brains/utils@0.2.0-alpha.1076
  - @brains/http-host@0.2.0-alpha.1076
  - @brains/plugins@0.2.0-alpha.1076
  - @brains/recurring-checks@0.2.0-alpha.1076
  - @brains/runtime-state@0.2.0-alpha.1076
  - @brains/scheduler@0.2.0-alpha.1076
  - @brains/templates@0.2.0-alpha.1076

## 0.2.0-alpha.1075

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1075
  - @brains/contracts@0.2.0-alpha.1075
  - @brains/image@0.2.0-alpha.1075
  - @brains/operation-context@0.2.0-alpha.1075
  - @brains/site-composition@0.2.0-alpha.1075
  - @brains/utils@0.2.0-alpha.1075
  - @brains/http-host@0.2.0-alpha.1075
  - @brains/plugins@0.2.0-alpha.1075
  - @brains/recurring-checks@0.2.0-alpha.1075
  - @brains/runtime-state@0.2.0-alpha.1075
  - @brains/scheduler@0.2.0-alpha.1075
  - @brains/templates@0.2.0-alpha.1075

## 0.2.0-alpha.1074

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1074
  - @brains/contracts@0.2.0-alpha.1074
  - @brains/image@0.2.0-alpha.1074
  - @brains/operation-context@0.2.0-alpha.1074
  - @brains/site-composition@0.2.0-alpha.1074
  - @brains/utils@0.2.0-alpha.1074
  - @brains/http-host@0.2.0-alpha.1074
  - @brains/plugins@0.2.0-alpha.1074
  - @brains/recurring-checks@0.2.0-alpha.1074
  - @brains/runtime-state@0.2.0-alpha.1074
  - @brains/scheduler@0.2.0-alpha.1074
  - @brains/templates@0.2.0-alpha.1074

## 0.2.0-alpha.1073

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1073
  - @brains/contracts@0.2.0-alpha.1073
  - @brains/image@0.2.0-alpha.1073
  - @brains/operation-context@0.2.0-alpha.1073
  - @brains/site-composition@0.2.0-alpha.1073
  - @brains/utils@0.2.0-alpha.1073
  - @brains/http-host@0.2.0-alpha.1073
  - @brains/plugins@0.2.0-alpha.1073
  - @brains/recurring-checks@0.2.0-alpha.1073
  - @brains/runtime-state@0.2.0-alpha.1073
  - @brains/scheduler@0.2.0-alpha.1073
  - @brains/templates@0.2.0-alpha.1073

## 0.2.0-alpha.1072

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1072
  - @brains/contracts@0.2.0-alpha.1072
  - @brains/image@0.2.0-alpha.1072
  - @brains/operation-context@0.2.0-alpha.1072
  - @brains/site-composition@0.2.0-alpha.1072
  - @brains/utils@0.2.0-alpha.1072
  - @brains/http-host@0.2.0-alpha.1072
  - @brains/plugins@0.2.0-alpha.1072
  - @brains/recurring-checks@0.2.0-alpha.1072
  - @brains/runtime-state@0.2.0-alpha.1072
  - @brains/scheduler@0.2.0-alpha.1072
  - @brains/templates@0.2.0-alpha.1072

## 0.2.0-alpha.1071

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1071
  - @brains/contracts@0.2.0-alpha.1071
  - @brains/image@0.2.0-alpha.1071
  - @brains/operation-context@0.2.0-alpha.1071
  - @brains/site-composition@0.2.0-alpha.1071
  - @brains/utils@0.2.0-alpha.1071
  - @brains/http-host@0.2.0-alpha.1071
  - @brains/plugins@0.2.0-alpha.1071
  - @brains/recurring-checks@0.2.0-alpha.1071
  - @brains/runtime-state@0.2.0-alpha.1071
  - @brains/scheduler@0.2.0-alpha.1071
  - @brains/templates@0.2.0-alpha.1071

## 0.2.0-alpha.1070

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1070
  - @brains/contracts@0.2.0-alpha.1070
  - @brains/image@0.2.0-alpha.1070
  - @brains/operation-context@0.2.0-alpha.1070
  - @brains/site-composition@0.2.0-alpha.1070
  - @brains/utils@0.2.0-alpha.1070
  - @brains/http-host@0.2.0-alpha.1070
  - @brains/plugins@0.2.0-alpha.1070
  - @brains/recurring-checks@0.2.0-alpha.1070
  - @brains/runtime-state@0.2.0-alpha.1070
  - @brains/scheduler@0.2.0-alpha.1070
  - @brains/templates@0.2.0-alpha.1070

## 0.2.0-alpha.1069

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1069
  - @brains/contracts@0.2.0-alpha.1069
  - @brains/image@0.2.0-alpha.1069
  - @brains/operation-context@0.2.0-alpha.1069
  - @brains/site-composition@0.2.0-alpha.1069
  - @brains/utils@0.2.0-alpha.1069
  - @brains/http-host@0.2.0-alpha.1069
  - @brains/plugins@0.2.0-alpha.1069
  - @brains/recurring-checks@0.2.0-alpha.1069
  - @brains/runtime-state@0.2.0-alpha.1069
  - @brains/scheduler@0.2.0-alpha.1069
  - @brains/templates@0.2.0-alpha.1069

## 0.2.0-alpha.1068

### Patch Changes

- Updated dependencies [[`ce22989`](https://github.com/rizom-ai/brains/commit/ce22989793927184f25e0b755df7cb52dfb73d7a)]:
  - @brains/contracts@0.2.0-alpha.1068
  - @brains/plugins@0.2.0-alpha.1068
  - @brains/atproto-contracts@0.2.0-alpha.1068
  - @brains/operation-context@0.2.0-alpha.1068
  - @brains/site-composition@0.2.0-alpha.1068
  - @brains/http-host@0.2.0-alpha.1068
  - @brains/templates@0.2.0-alpha.1068
  - @brains/image@0.2.0-alpha.1068
  - @brains/recurring-checks@0.2.0-alpha.1068
  - @brains/utils@0.2.0-alpha.1068
  - @brains/runtime-state@0.2.0-alpha.1068
  - @brains/scheduler@0.2.0-alpha.1068

## 0.2.0-alpha.1067

### Patch Changes

- [#1543](https://github.com/rizom-ai/brains/pull/1543) [`09dfc66`](https://github.com/rizom-ai/brains/commit/09dfc66a3d460d4b3f63595ba8aa53ad40a44edc) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A brain now starts even when one stored entity cannot be rewritten without its retired fields. That entity is skipped and named in the log, keeps reading as before, and the rest are rewritten; the brain logs how many were skipped. A failure while bringing stored entities to their current form after startup content is in place is also logged without holding the brain back: its defaults are still created and the site, onboarding and other plugins that wait for startup content start as usual.
- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1067
  - @brains/image@0.2.0-alpha.1067
  - @brains/plugins@0.2.0-alpha.1067
  - @brains/http-host@0.2.0-alpha.1067
  - @brains/contracts@0.2.0-alpha.1067
  - @brains/operation-context@0.2.0-alpha.1067
  - @brains/site-composition@0.2.0-alpha.1067
  - @brains/utils@0.2.0-alpha.1067
  - @brains/recurring-checks@0.2.0-alpha.1067
  - @brains/runtime-state@0.2.0-alpha.1067
  - @brains/scheduler@0.2.0-alpha.1067
  - @brains/templates@0.2.0-alpha.1067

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
  - @brains/plugins@0.2.0-alpha.1066
  - @brains/atproto-contracts@0.2.0-alpha.1066
  - @brains/contracts@0.2.0-alpha.1066
  - @brains/image@0.2.0-alpha.1066
  - @brains/site-composition@0.2.0-alpha.1066
  - @brains/http-host@0.2.0-alpha.1066
  - @brains/recurring-checks@0.2.0-alpha.1066
  - @brains/runtime-state@0.2.0-alpha.1066
  - @brains/scheduler@0.2.0-alpha.1066
  - @brains/templates@0.2.0-alpha.1066
  - @brains/operation-context@0.2.0-alpha.1066

## 0.2.0-alpha.1065

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1065
  - @brains/contracts@0.2.0-alpha.1065
  - @brains/image@0.2.0-alpha.1065
  - @brains/operation-context@0.2.0-alpha.1065
  - @brains/site-composition@0.2.0-alpha.1065
  - @brains/utils@0.2.0-alpha.1065
  - @brains/http-host@0.2.0-alpha.1065
  - @brains/plugins@0.2.0-alpha.1065
  - @brains/recurring-checks@0.2.0-alpha.1065
  - @brains/runtime-state@0.2.0-alpha.1065
  - @brains/scheduler@0.2.0-alpha.1065
  - @brains/templates@0.2.0-alpha.1065

## 0.2.0-alpha.1064

### Patch Changes

- Updated dependencies [[`fe26752`](https://github.com/rizom-ai/brains/commit/fe267520aa91cd58c9c52c692aed36bd878e714b)]:
  - @brains/utils@0.2.0-alpha.1064
  - @brains/atproto-contracts@0.2.0-alpha.1064
  - @brains/contracts@0.2.0-alpha.1064
  - @brains/image@0.2.0-alpha.1064
  - @brains/site-composition@0.2.0-alpha.1064
  - @brains/http-host@0.2.0-alpha.1064
  - @brains/plugins@0.2.0-alpha.1064
  - @brains/recurring-checks@0.2.0-alpha.1064
  - @brains/runtime-state@0.2.0-alpha.1064
  - @brains/scheduler@0.2.0-alpha.1064
  - @brains/templates@0.2.0-alpha.1064
  - @brains/operation-context@0.2.0-alpha.1064

## 0.2.0-alpha.1063

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1063
  - @brains/contracts@0.2.0-alpha.1063
  - @brains/image@0.2.0-alpha.1063
  - @brains/operation-context@0.2.0-alpha.1063
  - @brains/site-composition@0.2.0-alpha.1063
  - @brains/utils@0.2.0-alpha.1063
  - @brains/http-host@0.2.0-alpha.1063
  - @brains/plugins@0.2.0-alpha.1063
  - @brains/recurring-checks@0.2.0-alpha.1063
  - @brains/runtime-state@0.2.0-alpha.1063
  - @brains/scheduler@0.2.0-alpha.1063
  - @brains/templates@0.2.0-alpha.1063

## 0.2.0-alpha.1062

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1062
  - @brains/contracts@0.2.0-alpha.1062
  - @brains/image@0.2.0-alpha.1062
  - @brains/operation-context@0.2.0-alpha.1062
  - @brains/site-composition@0.2.0-alpha.1062
  - @brains/utils@0.2.0-alpha.1062
  - @brains/http-host@0.2.0-alpha.1062
  - @brains/plugins@0.2.0-alpha.1062
  - @brains/recurring-checks@0.2.0-alpha.1062
  - @brains/runtime-state@0.2.0-alpha.1062
  - @brains/scheduler@0.2.0-alpha.1062
  - @brains/templates@0.2.0-alpha.1062

## 0.2.0-alpha.1061

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1061
  - @brains/contracts@0.2.0-alpha.1061
  - @brains/image@0.2.0-alpha.1061
  - @brains/operation-context@0.2.0-alpha.1061
  - @brains/site-composition@0.2.0-alpha.1061
  - @brains/utils@0.2.0-alpha.1061
  - @brains/http-host@0.2.0-alpha.1061
  - @brains/plugins@0.2.0-alpha.1061
  - @brains/recurring-checks@0.2.0-alpha.1061
  - @brains/runtime-state@0.2.0-alpha.1061
  - @brains/scheduler@0.2.0-alpha.1061
  - @brains/templates@0.2.0-alpha.1061

## 0.2.0-alpha.1060

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1060
  - @brains/contracts@0.2.0-alpha.1060
  - @brains/image@0.2.0-alpha.1060
  - @brains/operation-context@0.2.0-alpha.1060
  - @brains/site-composition@0.2.0-alpha.1060
  - @brains/utils@0.2.0-alpha.1060
  - @brains/http-host@0.2.0-alpha.1060
  - @brains/plugins@0.2.0-alpha.1060
  - @brains/recurring-checks@0.2.0-alpha.1060
  - @brains/runtime-state@0.2.0-alpha.1060
  - @brains/scheduler@0.2.0-alpha.1060
  - @brains/templates@0.2.0-alpha.1060

## 0.2.0-alpha.1059

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1059
  - @brains/contracts@0.2.0-alpha.1059
  - @brains/image@0.2.0-alpha.1059
  - @brains/operation-context@0.2.0-alpha.1059
  - @brains/site-composition@0.2.0-alpha.1059
  - @brains/utils@0.2.0-alpha.1059
  - @brains/http-host@0.2.0-alpha.1059
  - @brains/plugins@0.2.0-alpha.1059
  - @brains/recurring-checks@0.2.0-alpha.1059
  - @brains/runtime-state@0.2.0-alpha.1059
  - @brains/scheduler@0.2.0-alpha.1059
  - @brains/templates@0.2.0-alpha.1059

## 0.2.0-alpha.1058

### Patch Changes

- [#1542](https://github.com/rizom-ai/brains/pull/1542) [`1bbfe78`](https://github.com/rizom-ai/brains/commit/1bbfe7852ee4d3d3b847453387a2695fdaf594bf) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Turn on notifications in Studio Account for new Inbox items (Admins) and your own Chat approval requests. Notifications hide the details and open Studio for review. Notifications are opt-in per browser, survive session expiry, and stop on sign-out or revocation. They require a supported browser and deployment encryption key.
- Updated dependencies [[`1bbfe78`](https://github.com/rizom-ai/brains/commit/1bbfe7852ee4d3d3b847453387a2695fdaf594bf)]:
  - @brains/plugins@0.2.0-alpha.1058
  - @brains/contracts@0.2.0-alpha.1058
  - @brains/recurring-checks@0.2.0-alpha.1058
  - @brains/image@0.2.0-alpha.1058
  - @brains/http-host@0.2.0-alpha.1058
  - @brains/atproto-contracts@0.2.0-alpha.1058
  - @brains/operation-context@0.2.0-alpha.1058
  - @brains/site-composition@0.2.0-alpha.1058
  - @brains/templates@0.2.0-alpha.1058
  - @brains/utils@0.2.0-alpha.1058
  - @brains/runtime-state@0.2.0-alpha.1058
  - @brains/scheduler@0.2.0-alpha.1058

## 0.2.0-alpha.1057

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1057
  - @brains/contracts@0.2.0-alpha.1057
  - @brains/image@0.2.0-alpha.1057
  - @brains/operation-context@0.2.0-alpha.1057
  - @brains/site-composition@0.2.0-alpha.1057
  - @brains/utils@0.2.0-alpha.1057
  - @brains/http-host@0.2.0-alpha.1057
  - @brains/plugins@0.2.0-alpha.1057
  - @brains/recurring-checks@0.2.0-alpha.1057
  - @brains/runtime-state@0.2.0-alpha.1057
  - @brains/scheduler@0.2.0-alpha.1057
  - @brains/templates@0.2.0-alpha.1057

## 0.2.0-alpha.1056

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1056
  - @brains/contracts@0.2.0-alpha.1056
  - @brains/image@0.2.0-alpha.1056
  - @brains/operation-context@0.2.0-alpha.1056
  - @brains/site-composition@0.2.0-alpha.1056
  - @brains/utils@0.2.0-alpha.1056
  - @brains/http-host@0.2.0-alpha.1056
  - @brains/plugins@0.2.0-alpha.1056
  - @brains/recurring-checks@0.2.0-alpha.1056
  - @brains/runtime-state@0.2.0-alpha.1056
  - @brains/scheduler@0.2.0-alpha.1056
  - @brains/templates@0.2.0-alpha.1056

## 0.2.0-alpha.1055

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.1055
  - @brains/image@0.2.0-alpha.1055
  - @brains/http-host@0.2.0-alpha.1055
  - @brains/atproto-contracts@0.2.0-alpha.1055
  - @brains/contracts@0.2.0-alpha.1055
  - @brains/operation-context@0.2.0-alpha.1055
  - @brains/site-composition@0.2.0-alpha.1055
  - @brains/utils@0.2.0-alpha.1055
  - @brains/recurring-checks@0.2.0-alpha.1055
  - @brains/runtime-state@0.2.0-alpha.1055
  - @brains/scheduler@0.2.0-alpha.1055
  - @brains/templates@0.2.0-alpha.1055

## 0.2.0-alpha.1054

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1054
  - @brains/contracts@0.2.0-alpha.1054
  - @brains/image@0.2.0-alpha.1054
  - @brains/operation-context@0.2.0-alpha.1054
  - @brains/site-composition@0.2.0-alpha.1054
  - @brains/utils@0.2.0-alpha.1054
  - @brains/http-host@0.2.0-alpha.1054
  - @brains/plugins@0.2.0-alpha.1054
  - @brains/recurring-checks@0.2.0-alpha.1054
  - @brains/runtime-state@0.2.0-alpha.1054
  - @brains/scheduler@0.2.0-alpha.1054
  - @brains/templates@0.2.0-alpha.1054

## 0.2.0-alpha.1053

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.1053
  - @brains/image@0.2.0-alpha.1053
  - @brains/http-host@0.2.0-alpha.1053
  - @brains/atproto-contracts@0.2.0-alpha.1053
  - @brains/contracts@0.2.0-alpha.1053
  - @brains/operation-context@0.2.0-alpha.1053
  - @brains/site-composition@0.2.0-alpha.1053
  - @brains/utils@0.2.0-alpha.1053
  - @brains/recurring-checks@0.2.0-alpha.1053
  - @brains/runtime-state@0.2.0-alpha.1053
  - @brains/scheduler@0.2.0-alpha.1053
  - @brains/templates@0.2.0-alpha.1053

## 0.2.0-alpha.1052

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1052
  - @brains/contracts@0.2.0-alpha.1052
  - @brains/image@0.2.0-alpha.1052
  - @brains/operation-context@0.2.0-alpha.1052
  - @brains/site-composition@0.2.0-alpha.1052
  - @brains/utils@0.2.0-alpha.1052
  - @brains/http-host@0.2.0-alpha.1052
  - @brains/plugins@0.2.0-alpha.1052
  - @brains/recurring-checks@0.2.0-alpha.1052
  - @brains/runtime-state@0.2.0-alpha.1052
  - @brains/scheduler@0.2.0-alpha.1052
  - @brains/templates@0.2.0-alpha.1052

## 0.2.0-alpha.1051

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1051
  - @brains/contracts@0.2.0-alpha.1051
  - @brains/image@0.2.0-alpha.1051
  - @brains/operation-context@0.2.0-alpha.1051
  - @brains/site-composition@0.2.0-alpha.1051
  - @brains/utils@0.2.0-alpha.1051
  - @brains/http-host@0.2.0-alpha.1051
  - @brains/plugins@0.2.0-alpha.1051
  - @brains/recurring-checks@0.2.0-alpha.1051
  - @brains/runtime-state@0.2.0-alpha.1051
  - @brains/scheduler@0.2.0-alpha.1051
  - @brains/templates@0.2.0-alpha.1051

## 0.2.0-alpha.1050

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1050
  - @brains/contracts@0.2.0-alpha.1050
  - @brains/image@0.2.0-alpha.1050
  - @brains/operation-context@0.2.0-alpha.1050
  - @brains/site-composition@0.2.0-alpha.1050
  - @brains/utils@0.2.0-alpha.1050
  - @brains/http-host@0.2.0-alpha.1050
  - @brains/plugins@0.2.0-alpha.1050
  - @brains/recurring-checks@0.2.0-alpha.1050
  - @brains/runtime-state@0.2.0-alpha.1050
  - @brains/scheduler@0.2.0-alpha.1050
  - @brains/templates@0.2.0-alpha.1050

## 0.2.0-alpha.1049

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1049
  - @brains/contracts@0.2.0-alpha.1049
  - @brains/image@0.2.0-alpha.1049
  - @brains/operation-context@0.2.0-alpha.1049
  - @brains/site-composition@0.2.0-alpha.1049
  - @brains/utils@0.2.0-alpha.1049
  - @brains/http-host@0.2.0-alpha.1049
  - @brains/plugins@0.2.0-alpha.1049
  - @brains/recurring-checks@0.2.0-alpha.1049
  - @brains/runtime-state@0.2.0-alpha.1049
  - @brains/scheduler@0.2.0-alpha.1049
  - @brains/templates@0.2.0-alpha.1049

## 0.2.0-alpha.1048

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1048
  - @brains/contracts@0.2.0-alpha.1048
  - @brains/image@0.2.0-alpha.1048
  - @brains/operation-context@0.2.0-alpha.1048
  - @brains/site-composition@0.2.0-alpha.1048
  - @brains/utils@0.2.0-alpha.1048
  - @brains/http-host@0.2.0-alpha.1048
  - @brains/plugins@0.2.0-alpha.1048
  - @brains/recurring-checks@0.2.0-alpha.1048
  - @brains/runtime-state@0.2.0-alpha.1048
  - @brains/scheduler@0.2.0-alpha.1048
  - @brains/templates@0.2.0-alpha.1048

## 0.2.0-alpha.1047

### Patch Changes

- Updated dependencies [[`5989bc9`](https://github.com/rizom-ai/brains/commit/5989bc94c422c0990e06a233460700ee3e191c99)]:
  - @brains/utils@0.2.0-alpha.1047
  - @brains/atproto-contracts@0.2.0-alpha.1047
  - @brains/contracts@0.2.0-alpha.1047
  - @brains/image@0.2.0-alpha.1047
  - @brains/site-composition@0.2.0-alpha.1047
  - @brains/http-host@0.2.0-alpha.1047
  - @brains/plugins@0.2.0-alpha.1047
  - @brains/recurring-checks@0.2.0-alpha.1047
  - @brains/runtime-state@0.2.0-alpha.1047
  - @brains/scheduler@0.2.0-alpha.1047
  - @brains/templates@0.2.0-alpha.1047
  - @brains/operation-context@0.2.0-alpha.1047

## 0.2.0-alpha.1046

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1046
  - @brains/contracts@0.2.0-alpha.1046
  - @brains/image@0.2.0-alpha.1046
  - @brains/operation-context@0.2.0-alpha.1046
  - @brains/site-composition@0.2.0-alpha.1046
  - @brains/utils@0.2.0-alpha.1046
  - @brains/http-host@0.2.0-alpha.1046
  - @brains/plugins@0.2.0-alpha.1046
  - @brains/recurring-checks@0.2.0-alpha.1046
  - @brains/runtime-state@0.2.0-alpha.1046
  - @brains/scheduler@0.2.0-alpha.1046
  - @brains/templates@0.2.0-alpha.1046

## 0.2.0-alpha.1045

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1045
  - @brains/contracts@0.2.0-alpha.1045
  - @brains/image@0.2.0-alpha.1045
  - @brains/operation-context@0.2.0-alpha.1045
  - @brains/site-composition@0.2.0-alpha.1045
  - @brains/utils@0.2.0-alpha.1045
  - @brains/http-host@0.2.0-alpha.1045
  - @brains/plugins@0.2.0-alpha.1045
  - @brains/recurring-checks@0.2.0-alpha.1045
  - @brains/runtime-state@0.2.0-alpha.1045
  - @brains/scheduler@0.2.0-alpha.1045
  - @brains/templates@0.2.0-alpha.1045

## 0.2.0-alpha.1044

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1044
  - @brains/contracts@0.2.0-alpha.1044
  - @brains/image@0.2.0-alpha.1044
  - @brains/operation-context@0.2.0-alpha.1044
  - @brains/site-composition@0.2.0-alpha.1044
  - @brains/utils@0.2.0-alpha.1044
  - @brains/http-host@0.2.0-alpha.1044
  - @brains/plugins@0.2.0-alpha.1044
  - @brains/recurring-checks@0.2.0-alpha.1044
  - @brains/runtime-state@0.2.0-alpha.1044
  - @brains/scheduler@0.2.0-alpha.1044
  - @brains/templates@0.2.0-alpha.1044

## 0.2.0-alpha.1043

### Patch Changes

- Updated dependencies [[`a48b5fb`](https://github.com/rizom-ai/brains/commit/a48b5fb00680c1c259ef1bb4f8233b6fde8f4604)]:
  - @brains/contracts@0.2.0-alpha.1043
  - @brains/atproto-contracts@0.2.0-alpha.1043
  - @brains/operation-context@0.2.0-alpha.1043
  - @brains/site-composition@0.2.0-alpha.1043
  - @brains/http-host@0.2.0-alpha.1043
  - @brains/plugins@0.2.0-alpha.1043
  - @brains/templates@0.2.0-alpha.1043
  - @brains/image@0.2.0-alpha.1043
  - @brains/recurring-checks@0.2.0-alpha.1043
  - @brains/utils@0.2.0-alpha.1043
  - @brains/runtime-state@0.2.0-alpha.1043
  - @brains/scheduler@0.2.0-alpha.1043

## 0.2.0-alpha.1042

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1042
  - @brains/contracts@0.2.0-alpha.1042
  - @brains/image@0.2.0-alpha.1042
  - @brains/operation-context@0.2.0-alpha.1042
  - @brains/site-composition@0.2.0-alpha.1042
  - @brains/utils@0.2.0-alpha.1042
  - @brains/http-host@0.2.0-alpha.1042
  - @brains/plugins@0.2.0-alpha.1042
  - @brains/recurring-checks@0.2.0-alpha.1042
  - @brains/runtime-state@0.2.0-alpha.1042
  - @brains/scheduler@0.2.0-alpha.1042
  - @brains/templates@0.2.0-alpha.1042

## 0.2.0-alpha.1041

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1041
  - @brains/contracts@0.2.0-alpha.1041
  - @brains/image@0.2.0-alpha.1041
  - @brains/operation-context@0.2.0-alpha.1041
  - @brains/site-composition@0.2.0-alpha.1041
  - @brains/utils@0.2.0-alpha.1041
  - @brains/http-host@0.2.0-alpha.1041
  - @brains/plugins@0.2.0-alpha.1041
  - @brains/recurring-checks@0.2.0-alpha.1041
  - @brains/runtime-state@0.2.0-alpha.1041
  - @brains/scheduler@0.2.0-alpha.1041
  - @brains/templates@0.2.0-alpha.1041

## 0.2.0-alpha.1040

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1040
  - @brains/contracts@0.2.0-alpha.1040
  - @brains/image@0.2.0-alpha.1040
  - @brains/operation-context@0.2.0-alpha.1040
  - @brains/site-composition@0.2.0-alpha.1040
  - @brains/utils@0.2.0-alpha.1040
  - @brains/http-host@0.2.0-alpha.1040
  - @brains/plugins@0.2.0-alpha.1040
  - @brains/recurring-checks@0.2.0-alpha.1040
  - @brains/runtime-state@0.2.0-alpha.1040
  - @brains/scheduler@0.2.0-alpha.1040
  - @brains/templates@0.2.0-alpha.1040

## 0.2.0-alpha.1039

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1039
  - @brains/contracts@0.2.0-alpha.1039
  - @brains/image@0.2.0-alpha.1039
  - @brains/operation-context@0.2.0-alpha.1039
  - @brains/site-composition@0.2.0-alpha.1039
  - @brains/utils@0.2.0-alpha.1039
  - @brains/http-host@0.2.0-alpha.1039
  - @brains/plugins@0.2.0-alpha.1039
  - @brains/recurring-checks@0.2.0-alpha.1039
  - @brains/runtime-state@0.2.0-alpha.1039
  - @brains/scheduler@0.2.0-alpha.1039
  - @brains/templates@0.2.0-alpha.1039

## 0.2.0-alpha.1038

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1038
  - @brains/contracts@0.2.0-alpha.1038
  - @brains/image@0.2.0-alpha.1038
  - @brains/operation-context@0.2.0-alpha.1038
  - @brains/site-composition@0.2.0-alpha.1038
  - @brains/utils@0.2.0-alpha.1038
  - @brains/http-host@0.2.0-alpha.1038
  - @brains/plugins@0.2.0-alpha.1038
  - @brains/recurring-checks@0.2.0-alpha.1038
  - @brains/runtime-state@0.2.0-alpha.1038
  - @brains/scheduler@0.2.0-alpha.1038
  - @brains/templates@0.2.0-alpha.1038

## 0.2.0-alpha.1037

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1037
  - @brains/contracts@0.2.0-alpha.1037
  - @brains/image@0.2.0-alpha.1037
  - @brains/operation-context@0.2.0-alpha.1037
  - @brains/site-composition@0.2.0-alpha.1037
  - @brains/utils@0.2.0-alpha.1037
  - @brains/http-host@0.2.0-alpha.1037
  - @brains/plugins@0.2.0-alpha.1037
  - @brains/recurring-checks@0.2.0-alpha.1037
  - @brains/runtime-state@0.2.0-alpha.1037
  - @brains/scheduler@0.2.0-alpha.1037
  - @brains/templates@0.2.0-alpha.1037

## 0.2.0-alpha.1036

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1036
  - @brains/contracts@0.2.0-alpha.1036
  - @brains/image@0.2.0-alpha.1036
  - @brains/operation-context@0.2.0-alpha.1036
  - @brains/site-composition@0.2.0-alpha.1036
  - @brains/utils@0.2.0-alpha.1036
  - @brains/http-host@0.2.0-alpha.1036
  - @brains/plugins@0.2.0-alpha.1036
  - @brains/recurring-checks@0.2.0-alpha.1036
  - @brains/runtime-state@0.2.0-alpha.1036
  - @brains/scheduler@0.2.0-alpha.1036
  - @brains/templates@0.2.0-alpha.1036

## 0.2.0-alpha.1035

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1035
  - @brains/contracts@0.2.0-alpha.1035
  - @brains/image@0.2.0-alpha.1035
  - @brains/operation-context@0.2.0-alpha.1035
  - @brains/site-composition@0.2.0-alpha.1035
  - @brains/utils@0.2.0-alpha.1035
  - @brains/http-host@0.2.0-alpha.1035
  - @brains/plugins@0.2.0-alpha.1035
  - @brains/recurring-checks@0.2.0-alpha.1035
  - @brains/runtime-state@0.2.0-alpha.1035
  - @brains/scheduler@0.2.0-alpha.1035
  - @brains/templates@0.2.0-alpha.1035

## 0.2.0-alpha.1034

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1034
  - @brains/contracts@0.2.0-alpha.1034
  - @brains/image@0.2.0-alpha.1034
  - @brains/operation-context@0.2.0-alpha.1034
  - @brains/site-composition@0.2.0-alpha.1034
  - @brains/utils@0.2.0-alpha.1034
  - @brains/http-host@0.2.0-alpha.1034
  - @brains/plugins@0.2.0-alpha.1034
  - @brains/recurring-checks@0.2.0-alpha.1034
  - @brains/runtime-state@0.2.0-alpha.1034
  - @brains/scheduler@0.2.0-alpha.1034
  - @brains/templates@0.2.0-alpha.1034

## 0.2.0-alpha.1033

### Patch Changes

- Updated dependencies [[`5507ad0`](https://github.com/rizom-ai/brains/commit/5507ad0ffbcfd06c26f6e6e428c3be6fc00882e3)]:
  - @brains/plugins@0.2.0-alpha.1033
  - @brains/image@0.2.0-alpha.1033
  - @brains/http-host@0.2.0-alpha.1033
  - @brains/atproto-contracts@0.2.0-alpha.1033
  - @brains/contracts@0.2.0-alpha.1033
  - @brains/operation-context@0.2.0-alpha.1033
  - @brains/site-composition@0.2.0-alpha.1033
  - @brains/utils@0.2.0-alpha.1033
  - @brains/recurring-checks@0.2.0-alpha.1033
  - @brains/runtime-state@0.2.0-alpha.1033
  - @brains/scheduler@0.2.0-alpha.1033
  - @brains/templates@0.2.0-alpha.1033

## 0.2.0-alpha.1032

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1032
  - @brains/contracts@0.2.0-alpha.1032
  - @brains/image@0.2.0-alpha.1032
  - @brains/operation-context@0.2.0-alpha.1032
  - @brains/site-composition@0.2.0-alpha.1032
  - @brains/utils@0.2.0-alpha.1032
  - @brains/http-host@0.2.0-alpha.1032
  - @brains/plugins@0.2.0-alpha.1032
  - @brains/recurring-checks@0.2.0-alpha.1032
  - @brains/runtime-state@0.2.0-alpha.1032
  - @brains/scheduler@0.2.0-alpha.1032
  - @brains/templates@0.2.0-alpha.1032

## 0.2.0-alpha.1031

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1031
  - @brains/image@0.2.0-alpha.1031
  - @brains/plugins@0.2.0-alpha.1031
  - @brains/http-host@0.2.0-alpha.1031
  - @brains/contracts@0.2.0-alpha.1031
  - @brains/operation-context@0.2.0-alpha.1031
  - @brains/site-composition@0.2.0-alpha.1031
  - @brains/utils@0.2.0-alpha.1031
  - @brains/recurring-checks@0.2.0-alpha.1031
  - @brains/runtime-state@0.2.0-alpha.1031
  - @brains/scheduler@0.2.0-alpha.1031
  - @brains/templates@0.2.0-alpha.1031

## 0.2.0-alpha.1030

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1030
  - @brains/contracts@0.2.0-alpha.1030
  - @brains/image@0.2.0-alpha.1030
  - @brains/operation-context@0.2.0-alpha.1030
  - @brains/site-composition@0.2.0-alpha.1030
  - @brains/utils@0.2.0-alpha.1030
  - @brains/http-host@0.2.0-alpha.1030
  - @brains/plugins@0.2.0-alpha.1030
  - @brains/recurring-checks@0.2.0-alpha.1030
  - @brains/runtime-state@0.2.0-alpha.1030
  - @brains/scheduler@0.2.0-alpha.1030
  - @brains/templates@0.2.0-alpha.1030

## 0.2.0-alpha.1029

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1029
  - @brains/contracts@0.2.0-alpha.1029
  - @brains/image@0.2.0-alpha.1029
  - @brains/operation-context@0.2.0-alpha.1029
  - @brains/site-composition@0.2.0-alpha.1029
  - @brains/utils@0.2.0-alpha.1029
  - @brains/http-host@0.2.0-alpha.1029
  - @brains/plugins@0.2.0-alpha.1029
  - @brains/recurring-checks@0.2.0-alpha.1029
  - @brains/runtime-state@0.2.0-alpha.1029
  - @brains/scheduler@0.2.0-alpha.1029
  - @brains/templates@0.2.0-alpha.1029

## 0.2.0-alpha.1028

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1028
  - @brains/contracts@0.2.0-alpha.1028
  - @brains/image@0.2.0-alpha.1028
  - @brains/operation-context@0.2.0-alpha.1028
  - @brains/site-composition@0.2.0-alpha.1028
  - @brains/utils@0.2.0-alpha.1028
  - @brains/http-host@0.2.0-alpha.1028
  - @brains/plugins@0.2.0-alpha.1028
  - @brains/recurring-checks@0.2.0-alpha.1028
  - @brains/runtime-state@0.2.0-alpha.1028
  - @brains/scheduler@0.2.0-alpha.1028
  - @brains/templates@0.2.0-alpha.1028

## 0.2.0-alpha.1027

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1027
  - @brains/contracts@0.2.0-alpha.1027
  - @brains/image@0.2.0-alpha.1027
  - @brains/operation-context@0.2.0-alpha.1027
  - @brains/site-composition@0.2.0-alpha.1027
  - @brains/utils@0.2.0-alpha.1027
  - @brains/http-host@0.2.0-alpha.1027
  - @brains/plugins@0.2.0-alpha.1027
  - @brains/recurring-checks@0.2.0-alpha.1027
  - @brains/runtime-state@0.2.0-alpha.1027
  - @brains/scheduler@0.2.0-alpha.1027
  - @brains/templates@0.2.0-alpha.1027

## 0.2.0-alpha.1026

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1026
  - @brains/contracts@0.2.0-alpha.1026
  - @brains/image@0.2.0-alpha.1026
  - @brains/operation-context@0.2.0-alpha.1026
  - @brains/site-composition@0.2.0-alpha.1026
  - @brains/utils@0.2.0-alpha.1026
  - @brains/http-host@0.2.0-alpha.1026
  - @brains/plugins@0.2.0-alpha.1026
  - @brains/recurring-checks@0.2.0-alpha.1026
  - @brains/runtime-state@0.2.0-alpha.1026
  - @brains/scheduler@0.2.0-alpha.1026
  - @brains/templates@0.2.0-alpha.1026

## 0.2.0-alpha.1025

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1025
  - @brains/contracts@0.2.0-alpha.1025
  - @brains/image@0.2.0-alpha.1025
  - @brains/operation-context@0.2.0-alpha.1025
  - @brains/site-composition@0.2.0-alpha.1025
  - @brains/utils@0.2.0-alpha.1025
  - @brains/http-host@0.2.0-alpha.1025
  - @brains/plugins@0.2.0-alpha.1025
  - @brains/recurring-checks@0.2.0-alpha.1025
  - @brains/runtime-state@0.2.0-alpha.1025
  - @brains/scheduler@0.2.0-alpha.1025
  - @brains/templates@0.2.0-alpha.1025

## 0.2.0-alpha.1024

### Patch Changes

- [#1491](https://github.com/rizom-ai/brains/pull/1491) [`9b9302f`](https://github.com/rizom-ai/brains/commit/9b9302f552afc2f80387ec3e162d425e4d287b54) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Manage AI providers only in Studio’s Models workspace and search models across connected providers. New web scaffolds discover supported model families from provider catalogs. Existing exact `ownerModels` lists remain restrictive unless the operator opts into discovery.
- Updated dependencies [[`9b9302f`](https://github.com/rizom-ai/brains/commit/9b9302f552afc2f80387ec3e162d425e4d287b54)]:
  - @brains/contracts@0.2.0-alpha.1024
  - @brains/atproto-contracts@0.2.0-alpha.1024
  - @brains/operation-context@0.2.0-alpha.1024
  - @brains/site-composition@0.2.0-alpha.1024
  - @brains/http-host@0.2.0-alpha.1024
  - @brains/plugins@0.2.0-alpha.1024
  - @brains/templates@0.2.0-alpha.1024
  - @brains/image@0.2.0-alpha.1024
  - @brains/recurring-checks@0.2.0-alpha.1024
  - @brains/utils@0.2.0-alpha.1024
  - @brains/runtime-state@0.2.0-alpha.1024
  - @brains/scheduler@0.2.0-alpha.1024

## 0.2.0-alpha.1023

### Patch Changes

- [#1489](https://github.com/rizom-ai/brains/pull/1489) [`46eec78`](https://github.com/rizom-ai/brains/commit/46eec78f15d95e670f33b5970236c292dc768b50) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Choose models by task and connect providers without leaving Studio’s Models page. Review data sharing and search rebuilds before saving. Supervised Brains with `ownerModels.allowRestart` can apply saved changes by restarting web and worker together.
- Updated dependencies [[`46eec78`](https://github.com/rizom-ai/brains/commit/46eec78f15d95e670f33b5970236c292dc768b50)]:
  - @brains/contracts@0.2.0-alpha.1023
  - @brains/atproto-contracts@0.2.0-alpha.1023
  - @brains/operation-context@0.2.0-alpha.1023
  - @brains/site-composition@0.2.0-alpha.1023
  - @brains/http-host@0.2.0-alpha.1023
  - @brains/plugins@0.2.0-alpha.1023
  - @brains/templates@0.2.0-alpha.1023
  - @brains/image@0.2.0-alpha.1023
  - @brains/recurring-checks@0.2.0-alpha.1023
  - @brains/utils@0.2.0-alpha.1023
  - @brains/runtime-state@0.2.0-alpha.1023
  - @brains/scheduler@0.2.0-alpha.1023

## 0.2.0-alpha.1022

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1022
  - @brains/contracts@0.2.0-alpha.1022
  - @brains/image@0.2.0-alpha.1022
  - @brains/operation-context@0.2.0-alpha.1022
  - @brains/site-composition@0.2.0-alpha.1022
  - @brains/utils@0.2.0-alpha.1022
  - @brains/http-host@0.2.0-alpha.1022
  - @brains/plugins@0.2.0-alpha.1022
  - @brains/recurring-checks@0.2.0-alpha.1022
  - @brains/runtime-state@0.2.0-alpha.1022
  - @brains/scheduler@0.2.0-alpha.1022
  - @brains/templates@0.2.0-alpha.1022

## 0.2.0-alpha.1021

### Patch Changes

- [#1486](https://github.com/rizom-ai/brains/pull/1486) [`3987c2c`](https://github.com/rizom-ai/brains/commit/3987c2c7143f1f9190dd14085ef73e2675d47918) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Connect AI providers in Studio and select operator-approved models for the next full restart. Model changes are shared by the web process and its workers. Embedding changes require explicit confirmation and show search indexing progress.
- Updated dependencies [[`3987c2c`](https://github.com/rizom-ai/brains/commit/3987c2c7143f1f9190dd14085ef73e2675d47918)]:
  - @brains/contracts@0.2.0-alpha.1021
  - @brains/plugins@0.2.0-alpha.1021
  - @brains/atproto-contracts@0.2.0-alpha.1021
  - @brains/operation-context@0.2.0-alpha.1021
  - @brains/site-composition@0.2.0-alpha.1021
  - @brains/http-host@0.2.0-alpha.1021
  - @brains/templates@0.2.0-alpha.1021
  - @brains/image@0.2.0-alpha.1021
  - @brains/recurring-checks@0.2.0-alpha.1021
  - @brains/utils@0.2.0-alpha.1021
  - @brains/runtime-state@0.2.0-alpha.1021
  - @brains/scheduler@0.2.0-alpha.1021

## 0.2.0-alpha.1020

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1020
  - @brains/contracts@0.2.0-alpha.1020
  - @brains/image@0.2.0-alpha.1020
  - @brains/operation-context@0.2.0-alpha.1020
  - @brains/site-composition@0.2.0-alpha.1020
  - @brains/utils@0.2.0-alpha.1020
  - @brains/http-host@0.2.0-alpha.1020
  - @brains/plugins@0.2.0-alpha.1020
  - @brains/recurring-checks@0.2.0-alpha.1020
  - @brains/runtime-state@0.2.0-alpha.1020
  - @brains/scheduler@0.2.0-alpha.1020
  - @brains/templates@0.2.0-alpha.1020

## 0.2.0-alpha.1019

### Patch Changes

- Updated dependencies [[`69f451a`](https://github.com/rizom-ai/brains/commit/69f451abdf85faa4e62784b3d98be576de990dee)]:
  - @brains/plugins@0.2.0-alpha.1019
  - @brains/contracts@0.2.0-alpha.1019
  - @brains/image@0.2.0-alpha.1019
  - @brains/http-host@0.2.0-alpha.1019
  - @brains/atproto-contracts@0.2.0-alpha.1019
  - @brains/operation-context@0.2.0-alpha.1019
  - @brains/site-composition@0.2.0-alpha.1019
  - @brains/templates@0.2.0-alpha.1019
  - @brains/recurring-checks@0.2.0-alpha.1019
  - @brains/utils@0.2.0-alpha.1019
  - @brains/runtime-state@0.2.0-alpha.1019
  - @brains/scheduler@0.2.0-alpha.1019

## 0.2.0-alpha.1018

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1018
  - @brains/contracts@0.2.0-alpha.1018
  - @brains/image@0.2.0-alpha.1018
  - @brains/operation-context@0.2.0-alpha.1018
  - @brains/site-composition@0.2.0-alpha.1018
  - @brains/utils@0.2.0-alpha.1018
  - @brains/http-host@0.2.0-alpha.1018
  - @brains/plugins@0.2.0-alpha.1018
  - @brains/recurring-checks@0.2.0-alpha.1018
  - @brains/runtime-state@0.2.0-alpha.1018
  - @brains/scheduler@0.2.0-alpha.1018
  - @brains/templates@0.2.0-alpha.1018

## 0.2.0-alpha.1017

### Patch Changes

- Updated dependencies [[`e30222b`](https://github.com/rizom-ai/brains/commit/e30222bd3016aec284cdc161a3117bacede3914c)]:
  - @brains/contracts@0.2.0-alpha.1017
  - @brains/plugins@0.2.0-alpha.1017
  - @brains/atproto-contracts@0.2.0-alpha.1017
  - @brains/operation-context@0.2.0-alpha.1017
  - @brains/site-composition@0.2.0-alpha.1017
  - @brains/http-host@0.2.0-alpha.1017
  - @brains/templates@0.2.0-alpha.1017
  - @brains/image@0.2.0-alpha.1017
  - @brains/recurring-checks@0.2.0-alpha.1017
  - @brains/utils@0.2.0-alpha.1017
  - @brains/runtime-state@0.2.0-alpha.1017
  - @brains/scheduler@0.2.0-alpha.1017

## 0.2.0-alpha.1016

### Patch Changes

- Updated dependencies [[`6bb1f13`](https://github.com/rizom-ai/brains/commit/6bb1f135db047e369057e4d1e77bf71e4bc1a866)]:
  - @brains/plugins@0.2.0-alpha.1016
  - @brains/atproto-contracts@0.2.0-alpha.1016
  - @brains/image@0.2.0-alpha.1016
  - @brains/http-host@0.2.0-alpha.1016
  - @brains/contracts@0.2.0-alpha.1016
  - @brains/operation-context@0.2.0-alpha.1016
  - @brains/site-composition@0.2.0-alpha.1016
  - @brains/utils@0.2.0-alpha.1016
  - @brains/recurring-checks@0.2.0-alpha.1016
  - @brains/runtime-state@0.2.0-alpha.1016
  - @brains/scheduler@0.2.0-alpha.1016
  - @brains/templates@0.2.0-alpha.1016

## 0.2.0-alpha.1015

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1015
  - @brains/contracts@0.2.0-alpha.1015
  - @brains/image@0.2.0-alpha.1015
  - @brains/operation-context@0.2.0-alpha.1015
  - @brains/site-composition@0.2.0-alpha.1015
  - @brains/utils@0.2.0-alpha.1015
  - @brains/http-host@0.2.0-alpha.1015
  - @brains/plugins@0.2.0-alpha.1015
  - @brains/recurring-checks@0.2.0-alpha.1015
  - @brains/runtime-state@0.2.0-alpha.1015
  - @brains/scheduler@0.2.0-alpha.1015
  - @brains/templates@0.2.0-alpha.1015

## 0.2.0-alpha.1014

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1014
  - @brains/contracts@0.2.0-alpha.1014
  - @brains/image@0.2.0-alpha.1014
  - @brains/operation-context@0.2.0-alpha.1014
  - @brains/site-composition@0.2.0-alpha.1014
  - @brains/utils@0.2.0-alpha.1014
  - @brains/http-host@0.2.0-alpha.1014
  - @brains/plugins@0.2.0-alpha.1014
  - @brains/recurring-checks@0.2.0-alpha.1014
  - @brains/runtime-state@0.2.0-alpha.1014
  - @brains/scheduler@0.2.0-alpha.1014
  - @brains/templates@0.2.0-alpha.1014

## 0.2.0-alpha.1013

### Patch Changes

- Updated dependencies [[`a1107a0`](https://github.com/rizom-ai/brains/commit/a1107a0b7fbb1ff9f70f9c654732113c8a589f16)]:
  - @brains/plugins@0.2.0-alpha.1013
  - @brains/contracts@0.2.0-alpha.1013
  - @brains/image@0.2.0-alpha.1013
  - @brains/http-host@0.2.0-alpha.1013
  - @brains/atproto-contracts@0.2.0-alpha.1013
  - @brains/operation-context@0.2.0-alpha.1013
  - @brains/site-composition@0.2.0-alpha.1013
  - @brains/templates@0.2.0-alpha.1013
  - @brains/recurring-checks@0.2.0-alpha.1013
  - @brains/utils@0.2.0-alpha.1013
  - @brains/runtime-state@0.2.0-alpha.1013
  - @brains/scheduler@0.2.0-alpha.1013

## 0.2.0-alpha.1012

### Patch Changes

- Updated dependencies [[`c375c00`](https://github.com/rizom-ai/brains/commit/c375c006135f3d1e87b65e7f3334de9b4721d415)]:
  - @brains/contracts@0.2.0-alpha.1012
  - @brains/plugins@0.2.0-alpha.1012
  - @brains/atproto-contracts@0.2.0-alpha.1012
  - @brains/operation-context@0.2.0-alpha.1012
  - @brains/site-composition@0.2.0-alpha.1012
  - @brains/http-host@0.2.0-alpha.1012
  - @brains/templates@0.2.0-alpha.1012
  - @brains/image@0.2.0-alpha.1012
  - @brains/recurring-checks@0.2.0-alpha.1012
  - @brains/utils@0.2.0-alpha.1012
  - @brains/runtime-state@0.2.0-alpha.1012
  - @brains/scheduler@0.2.0-alpha.1012

## 0.2.0-alpha.1011

### Patch Changes

- Updated dependencies [[`e98aa6c`](https://github.com/rizom-ai/brains/commit/e98aa6c6724196355561fb802abb6d4419844c7a)]:
  - @brains/utils@0.2.0-alpha.1011
  - @brains/atproto-contracts@0.2.0-alpha.1011
  - @brains/contracts@0.2.0-alpha.1011
  - @brains/image@0.2.0-alpha.1011
  - @brains/site-composition@0.2.0-alpha.1011
  - @brains/http-host@0.2.0-alpha.1011
  - @brains/plugins@0.2.0-alpha.1011
  - @brains/recurring-checks@0.2.0-alpha.1011
  - @brains/runtime-state@0.2.0-alpha.1011
  - @brains/scheduler@0.2.0-alpha.1011
  - @brains/templates@0.2.0-alpha.1011
  - @brains/operation-context@0.2.0-alpha.1011

## 0.2.0-alpha.1010

### Patch Changes

- Updated dependencies [[`0008a90`](https://github.com/rizom-ai/brains/commit/0008a902859c794a6803696b65cff2ddd72f3e7e)]:
  - @brains/site-composition@0.2.0-alpha.1010
  - @brains/http-host@0.2.0-alpha.1010
  - @brains/plugins@0.2.0-alpha.1010
  - @brains/image@0.2.0-alpha.1010
  - @brains/atproto-contracts@0.2.0-alpha.1010
  - @brains/contracts@0.2.0-alpha.1010
  - @brains/operation-context@0.2.0-alpha.1010
  - @brains/utils@0.2.0-alpha.1010
  - @brains/recurring-checks@0.2.0-alpha.1010
  - @brains/runtime-state@0.2.0-alpha.1010
  - @brains/scheduler@0.2.0-alpha.1010
  - @brains/templates@0.2.0-alpha.1010

## 0.2.0-alpha.1009

### Patch Changes

- Updated dependencies [[`04ff979`](https://github.com/rizom-ai/brains/commit/04ff979c91c7d27c02f775d86623f58515f59264), [`f0350f4`](https://github.com/rizom-ai/brains/commit/f0350f4cd30eccdacbb04fb72e34359884c1206d)]:
  - @brains/contracts@0.2.0-alpha.1009
  - @brains/plugins@0.2.0-alpha.1009
  - @brains/utils@0.2.0-alpha.1009
  - @brains/atproto-contracts@0.2.0-alpha.1009
  - @brains/operation-context@0.2.0-alpha.1009
  - @brains/site-composition@0.2.0-alpha.1009
  - @brains/http-host@0.2.0-alpha.1009
  - @brains/templates@0.2.0-alpha.1009
  - @brains/image@0.2.0-alpha.1009
  - @brains/recurring-checks@0.2.0-alpha.1009
  - @brains/runtime-state@0.2.0-alpha.1009
  - @brains/scheduler@0.2.0-alpha.1009

## 0.2.0-alpha.1008

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1008
  - @brains/contracts@0.2.0-alpha.1008
  - @brains/image@0.2.0-alpha.1008
  - @brains/operation-context@0.2.0-alpha.1008
  - @brains/site-composition@0.2.0-alpha.1008
  - @brains/utils@0.2.0-alpha.1008
  - @brains/http-host@0.2.0-alpha.1008
  - @brains/plugins@0.2.0-alpha.1008
  - @brains/recurring-checks@0.2.0-alpha.1008
  - @brains/runtime-state@0.2.0-alpha.1008
  - @brains/scheduler@0.2.0-alpha.1008
  - @brains/templates@0.2.0-alpha.1008

## 0.2.0-alpha.1007

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1007
  - @brains/contracts@0.2.0-alpha.1007
  - @brains/image@0.2.0-alpha.1007
  - @brains/operation-context@0.2.0-alpha.1007
  - @brains/site-composition@0.2.0-alpha.1007
  - @brains/utils@0.2.0-alpha.1007
  - @brains/http-host@0.2.0-alpha.1007
  - @brains/plugins@0.2.0-alpha.1007
  - @brains/recurring-checks@0.2.0-alpha.1007
  - @brains/runtime-state@0.2.0-alpha.1007
  - @brains/scheduler@0.2.0-alpha.1007
  - @brains/templates@0.2.0-alpha.1007

## 0.2.0-alpha.1006

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1006
  - @brains/contracts@0.2.0-alpha.1006
  - @brains/image@0.2.0-alpha.1006
  - @brains/operation-context@0.2.0-alpha.1006
  - @brains/site-composition@0.2.0-alpha.1006
  - @brains/utils@0.2.0-alpha.1006
  - @brains/http-host@0.2.0-alpha.1006
  - @brains/plugins@0.2.0-alpha.1006
  - @brains/recurring-checks@0.2.0-alpha.1006
  - @brains/runtime-state@0.2.0-alpha.1006
  - @brains/scheduler@0.2.0-alpha.1006
  - @brains/templates@0.2.0-alpha.1006

## 0.2.0-alpha.1005

### Patch Changes

- [#1452](https://github.com/rizom-ai/brains/pull/1452) [`841b5b3`](https://github.com/rizom-ai/brains/commit/841b5b384dc7c0d8e66898d3ed51060bc9235292) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add `system_capacity` (`brain capacity`, admin only): every limit the brain runs under in one list, each with its configured value, current use where known, and where to change it. It covers worker and per-type job slots, the HTTP host, each form's admission policy with this window's use, and the public-spend budget with this month's charge. Plugins report their limits over the new `capacityReportContract`.

- [#1453](https://github.com/rizom-ai/brains/pull/1453) [`4a30f40`](https://github.com/rizom-ai/brains/commit/4a30f40e7a3ace0af2d7b2a7bc0a1a9e6d948ca4) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Studio shows the capacity report under Brain → Capacity, for admins only: every limit with its setting, how much is in use, and where to change it, with a warning when a plugin did not report. Plugins can read the report through `capacity()` on their runtime.
- Updated dependencies [[`841b5b3`](https://github.com/rizom-ai/brains/commit/841b5b384dc7c0d8e66898d3ed51060bc9235292), [`4a30f40`](https://github.com/rizom-ai/brains/commit/4a30f40e7a3ace0af2d7b2a7bc0a1a9e6d948ca4)]:
  - @brains/contracts@0.2.0-alpha.1005
  - @brains/http-host@0.2.0-alpha.1005
  - @brains/plugins@0.2.0-alpha.1005
  - @brains/atproto-contracts@0.2.0-alpha.1005
  - @brains/operation-context@0.2.0-alpha.1005
  - @brains/site-composition@0.2.0-alpha.1005
  - @brains/templates@0.2.0-alpha.1005
  - @brains/image@0.2.0-alpha.1005
  - @brains/recurring-checks@0.2.0-alpha.1005
  - @brains/utils@0.2.0-alpha.1005
  - @brains/runtime-state@0.2.0-alpha.1005
  - @brains/scheduler@0.2.0-alpha.1005

## 0.2.0-alpha.1004

### Patch Changes

- [#1438](https://github.com/rizom-ai/brains/pull/1438) [`c10e3b5`](https://github.com/rizom-ai/brains/commit/c10e3b57b4c195c067ad8988cf9534a93d9f6d83) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Let the brain own its edge caching. With `http.edgeCacheSeconds`, production site pages tell a CDN how long to keep them (`CDN-Cache-Control`) while browsers keep them a minute; a route's own response never carries it, so form and sign-in pages stay uncached without a path list. After each production build the site builder asks for the edge to be emptied, and the new `cloudflare-cache` plugin does that with a zone-scoped purge token.
- Updated dependencies [[`c10e3b5`](https://github.com/rizom-ai/brains/commit/c10e3b57b4c195c067ad8988cf9534a93d9f6d83)]:
  - @brains/contracts@0.2.0-alpha.1004
  - @brains/http-host@0.2.0-alpha.1004
  - @brains/atproto-contracts@0.2.0-alpha.1004
  - @brains/operation-context@0.2.0-alpha.1004
  - @brains/site-composition@0.2.0-alpha.1004
  - @brains/plugins@0.2.0-alpha.1004
  - @brains/templates@0.2.0-alpha.1004
  - @brains/image@0.2.0-alpha.1004
  - @brains/recurring-checks@0.2.0-alpha.1004
  - @brains/utils@0.2.0-alpha.1004
  - @brains/runtime-state@0.2.0-alpha.1004
  - @brains/scheduler@0.2.0-alpha.1004

## 0.2.0-alpha.1003

### Patch Changes

- Updated dependencies [[`5efb898`](https://github.com/rizom-ai/brains/commit/5efb898864de78b70f194505b2c14475d4e3dbb2)]:
  - @brains/utils@0.2.0-alpha.1003
  - @brains/plugins@0.2.0-alpha.1003
  - @brains/http-host@0.2.0-alpha.1003
  - @brains/atproto-contracts@0.2.0-alpha.1003
  - @brains/contracts@0.2.0-alpha.1003
  - @brains/image@0.2.0-alpha.1003
  - @brains/site-composition@0.2.0-alpha.1003
  - @brains/recurring-checks@0.2.0-alpha.1003
  - @brains/runtime-state@0.2.0-alpha.1003
  - @brains/scheduler@0.2.0-alpha.1003
  - @brains/templates@0.2.0-alpha.1003
  - @brains/operation-context@0.2.0-alpha.1003

## 0.2.0-alpha.1002

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1002
  - @brains/contracts@0.2.0-alpha.1002
  - @brains/image@0.2.0-alpha.1002
  - @brains/operation-context@0.2.0-alpha.1002
  - @brains/site-composition@0.2.0-alpha.1002
  - @brains/utils@0.2.0-alpha.1002
  - @brains/http-host@0.2.0-alpha.1002
  - @brains/plugins@0.2.0-alpha.1002
  - @brains/recurring-checks@0.2.0-alpha.1002
  - @brains/runtime-state@0.2.0-alpha.1002
  - @brains/scheduler@0.2.0-alpha.1002
  - @brains/templates@0.2.0-alpha.1002

## 0.2.0-alpha.1001

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.1001
  - @brains/contracts@0.2.0-alpha.1001
  - @brains/image@0.2.0-alpha.1001
  - @brains/operation-context@0.2.0-alpha.1001
  - @brains/site-composition@0.2.0-alpha.1001
  - @brains/utils@0.2.0-alpha.1001
  - @brains/http-host@0.2.0-alpha.1001
  - @brains/plugins@0.2.0-alpha.1001
  - @brains/recurring-checks@0.2.0-alpha.1001
  - @brains/runtime-state@0.2.0-alpha.1001
  - @brains/scheduler@0.2.0-alpha.1001
  - @brains/templates@0.2.0-alpha.1001

## 0.2.0-alpha.1000

### Patch Changes

- [#1449](https://github.com/rizom-ai/brains/pull/1449) [`4f0f3b7`](https://github.com/rizom-ai/brains/commit/4f0f3b7060e61a703552b9d5a10052251e24b7e8) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Expose MCP output schemas and structured results alongside JSON text. Report failed calls to MCP and remote CLI clients, support declared tool approvals, and poll individual jobs by ID. Discover remote commands with `help`, resolve ambiguous names explicitly, and pass structured CLI fields as JSON. Basic MCP still exposes only `chat` and `confirm`.
- Updated dependencies [[`4f0f3b7`](https://github.com/rizom-ai/brains/commit/4f0f3b7060e61a703552b9d5a10052251e24b7e8)]:
  - @brains/plugins@0.2.0-alpha.1000
  - @brains/image@0.2.0-alpha.1000
  - @brains/http-host@0.2.0-alpha.1000
  - @brains/recurring-checks@0.2.0-alpha.1000
  - @brains/atproto-contracts@0.2.0-alpha.1000
  - @brains/contracts@0.2.0-alpha.1000
  - @brains/operation-context@0.2.0-alpha.1000
  - @brains/site-composition@0.2.0-alpha.1000
  - @brains/utils@0.2.0-alpha.1000
  - @brains/runtime-state@0.2.0-alpha.1000
  - @brains/scheduler@0.2.0-alpha.1000
  - @brains/templates@0.2.0-alpha.1000

## 0.2.0-alpha.999

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.999
  - @brains/contracts@0.2.0-alpha.999
  - @brains/image@0.2.0-alpha.999
  - @brains/operation-context@0.2.0-alpha.999
  - @brains/site-composition@0.2.0-alpha.999
  - @brains/utils@0.2.0-alpha.999
  - @brains/http-host@0.2.0-alpha.999
  - @brains/plugins@0.2.0-alpha.999
  - @brains/recurring-checks@0.2.0-alpha.999
  - @brains/runtime-state@0.2.0-alpha.999
  - @brains/scheduler@0.2.0-alpha.999
  - @brains/templates@0.2.0-alpha.999

## 0.2.0-alpha.998

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.998
  - @brains/contracts@0.2.0-alpha.998
  - @brains/image@0.2.0-alpha.998
  - @brains/operation-context@0.2.0-alpha.998
  - @brains/site-composition@0.2.0-alpha.998
  - @brains/utils@0.2.0-alpha.998
  - @brains/http-host@0.2.0-alpha.998
  - @brains/plugins@0.2.0-alpha.998
  - @brains/recurring-checks@0.2.0-alpha.998
  - @brains/runtime-state@0.2.0-alpha.998
  - @brains/scheduler@0.2.0-alpha.998
  - @brains/templates@0.2.0-alpha.998

## 0.2.0-alpha.997

### Patch Changes

- [#1436](https://github.com/rizom-ai/brains/pull/1436) [`20c0126`](https://github.com/rizom-ai/brains/commit/20c012601fb2161db2d272ffff544c889f207ea0) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Export inferred tool, route, protocol and daemon definitions from TypeScript packages without declaration errors. Use the registered CLI command name remotely, including `build --preview`. Report tool errors once, skip unregistered serving daemons on worker shutdown, and document how to upgrade older starters.
- Updated dependencies [[`20c0126`](https://github.com/rizom-ai/brains/commit/20c012601fb2161db2d272ffff544c889f207ea0)]:
  - @brains/plugins@0.2.0-alpha.997
  - @brains/image@0.2.0-alpha.997
  - @brains/http-host@0.2.0-alpha.997
  - @brains/recurring-checks@0.2.0-alpha.997
  - @brains/atproto-contracts@0.2.0-alpha.997
  - @brains/contracts@0.2.0-alpha.997
  - @brains/operation-context@0.2.0-alpha.997
  - @brains/site-composition@0.2.0-alpha.997
  - @brains/utils@0.2.0-alpha.997
  - @brains/runtime-state@0.2.0-alpha.997
  - @brains/scheduler@0.2.0-alpha.997
  - @brains/templates@0.2.0-alpha.997

## 0.2.0-alpha.996

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.996
  - @brains/contracts@0.2.0-alpha.996
  - @brains/image@0.2.0-alpha.996
  - @brains/operation-context@0.2.0-alpha.996
  - @brains/site-composition@0.2.0-alpha.996
  - @brains/utils@0.2.0-alpha.996
  - @brains/http-host@0.2.0-alpha.996
  - @brains/plugins@0.2.0-alpha.996
  - @brains/recurring-checks@0.2.0-alpha.996
  - @brains/runtime-state@0.2.0-alpha.996
  - @brains/scheduler@0.2.0-alpha.996
  - @brains/templates@0.2.0-alpha.996

## 0.2.0-alpha.995

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.995
  - @brains/contracts@0.2.0-alpha.995
  - @brains/image@0.2.0-alpha.995
  - @brains/operation-context@0.2.0-alpha.995
  - @brains/site-composition@0.2.0-alpha.995
  - @brains/utils@0.2.0-alpha.995
  - @brains/http-host@0.2.0-alpha.995
  - @brains/plugins@0.2.0-alpha.995
  - @brains/recurring-checks@0.2.0-alpha.995
  - @brains/runtime-state@0.2.0-alpha.995
  - @brains/scheduler@0.2.0-alpha.995
  - @brains/templates@0.2.0-alpha.995

## 0.2.0-alpha.994

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.994
  - @brains/contracts@0.2.0-alpha.994
  - @brains/image@0.2.0-alpha.994
  - @brains/operation-context@0.2.0-alpha.994
  - @brains/site-composition@0.2.0-alpha.994
  - @brains/utils@0.2.0-alpha.994
  - @brains/http-host@0.2.0-alpha.994
  - @brains/plugins@0.2.0-alpha.994
  - @brains/recurring-checks@0.2.0-alpha.994
  - @brains/runtime-state@0.2.0-alpha.994
  - @brains/scheduler@0.2.0-alpha.994
  - @brains/templates@0.2.0-alpha.994

## 0.2.0-alpha.993

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.993
  - @brains/recurring-checks@0.2.0-alpha.993
  - @brains/atproto-contracts@0.2.0-alpha.993
  - @brains/image@0.2.0-alpha.993
  - @brains/http-host@0.2.0-alpha.993
  - @brains/contracts@0.2.0-alpha.993
  - @brains/operation-context@0.2.0-alpha.993
  - @brains/site-composition@0.2.0-alpha.993
  - @brains/utils@0.2.0-alpha.993
  - @brains/runtime-state@0.2.0-alpha.993
  - @brains/scheduler@0.2.0-alpha.993
  - @brains/templates@0.2.0-alpha.993

## 0.2.0-alpha.992

### Patch Changes

- Updated dependencies [[`ffd7c90`](https://github.com/rizom-ai/brains/commit/ffd7c90945c1ab9ed22b1d0f4149b3950746f517)]:
  - @brains/plugins@0.2.0-alpha.992
  - @brains/image@0.2.0-alpha.992
  - @brains/http-host@0.2.0-alpha.992
  - @brains/atproto-contracts@0.2.0-alpha.992
  - @brains/contracts@0.2.0-alpha.992
  - @brains/operation-context@0.2.0-alpha.992
  - @brains/site-composition@0.2.0-alpha.992
  - @brains/utils@0.2.0-alpha.992
  - @brains/recurring-checks@0.2.0-alpha.992
  - @brains/runtime-state@0.2.0-alpha.992
  - @brains/scheduler@0.2.0-alpha.992
  - @brains/templates@0.2.0-alpha.992

## 0.2.0-alpha.991

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.991
  - @brains/contracts@0.2.0-alpha.991
  - @brains/image@0.2.0-alpha.991
  - @brains/operation-context@0.2.0-alpha.991
  - @brains/site-composition@0.2.0-alpha.991
  - @brains/utils@0.2.0-alpha.991
  - @brains/http-host@0.2.0-alpha.991
  - @brains/plugins@0.2.0-alpha.991
  - @brains/recurring-checks@0.2.0-alpha.991
  - @brains/runtime-state@0.2.0-alpha.991
  - @brains/scheduler@0.2.0-alpha.991
  - @brains/templates@0.2.0-alpha.991

## 0.2.0-alpha.990

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.990
  - @brains/contracts@0.2.0-alpha.990
  - @brains/image@0.2.0-alpha.990
  - @brains/operation-context@0.2.0-alpha.990
  - @brains/site-composition@0.2.0-alpha.990
  - @brains/utils@0.2.0-alpha.990
  - @brains/http-host@0.2.0-alpha.990
  - @brains/plugins@0.2.0-alpha.990
  - @brains/recurring-checks@0.2.0-alpha.990
  - @brains/runtime-state@0.2.0-alpha.990
  - @brains/scheduler@0.2.0-alpha.990
  - @brains/templates@0.2.0-alpha.990

## 0.2.0-alpha.989

### Patch Changes

- Updated dependencies [[`042f4db`](https://github.com/rizom-ai/brains/commit/042f4db6864da928b83e6937aca9390789d1edbe)]:
  - @brains/plugins@0.2.0-alpha.989
  - @brains/site-composition@0.2.0-alpha.989
  - @brains/image@0.2.0-alpha.989
  - @brains/http-host@0.2.0-alpha.989
  - @brains/atproto-contracts@0.2.0-alpha.989
  - @brains/contracts@0.2.0-alpha.989
  - @brains/operation-context@0.2.0-alpha.989
  - @brains/utils@0.2.0-alpha.989
  - @brains/recurring-checks@0.2.0-alpha.989
  - @brains/runtime-state@0.2.0-alpha.989
  - @brains/scheduler@0.2.0-alpha.989
  - @brains/templates@0.2.0-alpha.989

## 0.2.0-alpha.988

### Patch Changes

- Updated dependencies [[`89375d2`](https://github.com/rizom-ai/brains/commit/89375d258ea637a3fffea3a60672d6abc8823c2d)]:
  - @brains/plugins@0.2.0-alpha.988
  - @brains/image@0.2.0-alpha.988
  - @brains/http-host@0.2.0-alpha.988
  - @brains/atproto-contracts@0.2.0-alpha.988
  - @brains/contracts@0.2.0-alpha.988
  - @brains/operation-context@0.2.0-alpha.988
  - @brains/site-composition@0.2.0-alpha.988
  - @brains/utils@0.2.0-alpha.988
  - @brains/recurring-checks@0.2.0-alpha.988
  - @brains/runtime-state@0.2.0-alpha.988
  - @brains/scheduler@0.2.0-alpha.988
  - @brains/templates@0.2.0-alpha.988

## 0.2.0-alpha.987

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.987
  - @brains/recurring-checks@0.2.0-alpha.987
  - @brains/atproto-contracts@0.2.0-alpha.987
  - @brains/image@0.2.0-alpha.987
  - @brains/http-host@0.2.0-alpha.987
  - @brains/contracts@0.2.0-alpha.987
  - @brains/operation-context@0.2.0-alpha.987
  - @brains/site-composition@0.2.0-alpha.987
  - @brains/utils@0.2.0-alpha.987
  - @brains/runtime-state@0.2.0-alpha.987
  - @brains/scheduler@0.2.0-alpha.987
  - @brains/templates@0.2.0-alpha.987

## 0.2.0-alpha.986

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.986
  - @brains/contracts@0.2.0-alpha.986
  - @brains/image@0.2.0-alpha.986
  - @brains/operation-context@0.2.0-alpha.986
  - @brains/site-composition@0.2.0-alpha.986
  - @brains/utils@0.2.0-alpha.986
  - @brains/http-host@0.2.0-alpha.986
  - @brains/plugins@0.2.0-alpha.986
  - @brains/recurring-checks@0.2.0-alpha.986
  - @brains/runtime-state@0.2.0-alpha.986
  - @brains/scheduler@0.2.0-alpha.986
  - @brains/templates@0.2.0-alpha.986

## 0.2.0-alpha.985

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.985
  - @brains/recurring-checks@0.2.0-alpha.985
  - @brains/atproto-contracts@0.2.0-alpha.985
  - @brains/image@0.2.0-alpha.985
  - @brains/http-host@0.2.0-alpha.985
  - @brains/contracts@0.2.0-alpha.985
  - @brains/operation-context@0.2.0-alpha.985
  - @brains/site-composition@0.2.0-alpha.985
  - @brains/utils@0.2.0-alpha.985
  - @brains/runtime-state@0.2.0-alpha.985
  - @brains/scheduler@0.2.0-alpha.985
  - @brains/templates@0.2.0-alpha.985

## 0.2.0-alpha.984

### Patch Changes

- [#1413](https://github.com/rizom-ai/brains/pull/1413) [`1ff557c`](https://github.com/rizom-ai/brains/commit/1ff557cc5b244ee0a1ab6bfe926b3ca7827952a5) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Keep batches in progress until every requested operation settles. Concurrent app starts now share one boot, and failed startup releases peer subscriptions. Shutdown drains projection and startup-content work before closing its dependencies and runs all plugin cleanup callbacks even if one fails.
- Updated dependencies [[`1ff557c`](https://github.com/rizom-ai/brains/commit/1ff557cc5b244ee0a1ab6bfe926b3ca7827952a5)]:
  - @brains/plugins@0.2.0-alpha.984
  - @brains/recurring-checks@0.2.0-alpha.984
  - @brains/image@0.2.0-alpha.984
  - @brains/http-host@0.2.0-alpha.984
  - @brains/atproto-contracts@0.2.0-alpha.984
  - @brains/contracts@0.2.0-alpha.984
  - @brains/operation-context@0.2.0-alpha.984
  - @brains/site-composition@0.2.0-alpha.984
  - @brains/utils@0.2.0-alpha.984
  - @brains/runtime-state@0.2.0-alpha.984
  - @brains/scheduler@0.2.0-alpha.984
  - @brains/templates@0.2.0-alpha.984

## 0.2.0-alpha.983

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.983
  - @brains/contracts@0.2.0-alpha.983
  - @brains/image@0.2.0-alpha.983
  - @brains/operation-context@0.2.0-alpha.983
  - @brains/site-composition@0.2.0-alpha.983
  - @brains/utils@0.2.0-alpha.983
  - @brains/http-host@0.2.0-alpha.983
  - @brains/plugins@0.2.0-alpha.983
  - @brains/recurring-checks@0.2.0-alpha.983
  - @brains/runtime-state@0.2.0-alpha.983
  - @brains/scheduler@0.2.0-alpha.983
  - @brains/templates@0.2.0-alpha.983

## 0.2.0-alpha.982

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.982
  - @brains/contracts@0.2.0-alpha.982
  - @brains/image@0.2.0-alpha.982
  - @brains/operation-context@0.2.0-alpha.982
  - @brains/site-composition@0.2.0-alpha.982
  - @brains/utils@0.2.0-alpha.982
  - @brains/http-host@0.2.0-alpha.982
  - @brains/plugins@0.2.0-alpha.982
  - @brains/recurring-checks@0.2.0-alpha.982
  - @brains/runtime-state@0.2.0-alpha.982
  - @brains/scheduler@0.2.0-alpha.982
  - @brains/templates@0.2.0-alpha.982

## 0.2.0-alpha.981

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.981
  - @brains/contracts@0.2.0-alpha.981
  - @brains/image@0.2.0-alpha.981
  - @brains/operation-context@0.2.0-alpha.981
  - @brains/site-composition@0.2.0-alpha.981
  - @brains/utils@0.2.0-alpha.981
  - @brains/http-host@0.2.0-alpha.981
  - @brains/plugins@0.2.0-alpha.981
  - @brains/recurring-checks@0.2.0-alpha.981
  - @brains/runtime-state@0.2.0-alpha.981
  - @brains/scheduler@0.2.0-alpha.981
  - @brains/templates@0.2.0-alpha.981

## 0.2.0-alpha.980

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.980
  - @brains/contracts@0.2.0-alpha.980
  - @brains/image@0.2.0-alpha.980
  - @brains/operation-context@0.2.0-alpha.980
  - @brains/site-composition@0.2.0-alpha.980
  - @brains/utils@0.2.0-alpha.980
  - @brains/http-host@0.2.0-alpha.980
  - @brains/plugins@0.2.0-alpha.980
  - @brains/recurring-checks@0.2.0-alpha.980
  - @brains/runtime-state@0.2.0-alpha.980
  - @brains/scheduler@0.2.0-alpha.980
  - @brains/templates@0.2.0-alpha.980

## 0.2.0-alpha.979

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.979
  - @brains/contracts@0.2.0-alpha.979
  - @brains/image@0.2.0-alpha.979
  - @brains/operation-context@0.2.0-alpha.979
  - @brains/site-composition@0.2.0-alpha.979
  - @brains/utils@0.2.0-alpha.979
  - @brains/http-host@0.2.0-alpha.979
  - @brains/plugins@0.2.0-alpha.979
  - @brains/recurring-checks@0.2.0-alpha.979
  - @brains/runtime-state@0.2.0-alpha.979
  - @brains/scheduler@0.2.0-alpha.979
  - @brains/templates@0.2.0-alpha.979

## 0.2.0-alpha.978

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.978
  - @brains/contracts@0.2.0-alpha.978
  - @brains/image@0.2.0-alpha.978
  - @brains/operation-context@0.2.0-alpha.978
  - @brains/site-composition@0.2.0-alpha.978
  - @brains/utils@0.2.0-alpha.978
  - @brains/http-host@0.2.0-alpha.978
  - @brains/plugins@0.2.0-alpha.978
  - @brains/recurring-checks@0.2.0-alpha.978
  - @brains/runtime-state@0.2.0-alpha.978
  - @brains/scheduler@0.2.0-alpha.978
  - @brains/templates@0.2.0-alpha.978

## 0.2.0-alpha.977

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.977
  - @brains/contracts@0.2.0-alpha.977
  - @brains/image@0.2.0-alpha.977
  - @brains/operation-context@0.2.0-alpha.977
  - @brains/site-composition@0.2.0-alpha.977
  - @brains/utils@0.2.0-alpha.977
  - @brains/http-host@0.2.0-alpha.977
  - @brains/plugins@0.2.0-alpha.977
  - @brains/recurring-checks@0.2.0-alpha.977
  - @brains/runtime-state@0.2.0-alpha.977
  - @brains/scheduler@0.2.0-alpha.977
  - @brains/templates@0.2.0-alpha.977

## 0.2.0-alpha.976

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.976
  - @brains/contracts@0.2.0-alpha.976
  - @brains/image@0.2.0-alpha.976
  - @brains/operation-context@0.2.0-alpha.976
  - @brains/site-composition@0.2.0-alpha.976
  - @brains/utils@0.2.0-alpha.976
  - @brains/http-host@0.2.0-alpha.976
  - @brains/plugins@0.2.0-alpha.976
  - @brains/recurring-checks@0.2.0-alpha.976
  - @brains/runtime-state@0.2.0-alpha.976
  - @brains/scheduler@0.2.0-alpha.976
  - @brains/templates@0.2.0-alpha.976

## 0.2.0-alpha.975

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.975
  - @brains/contracts@0.2.0-alpha.975
  - @brains/image@0.2.0-alpha.975
  - @brains/operation-context@0.2.0-alpha.975
  - @brains/site-composition@0.2.0-alpha.975
  - @brains/utils@0.2.0-alpha.975
  - @brains/http-host@0.2.0-alpha.975
  - @brains/plugins@0.2.0-alpha.975
  - @brains/recurring-checks@0.2.0-alpha.975
  - @brains/runtime-state@0.2.0-alpha.975
  - @brains/scheduler@0.2.0-alpha.975
  - @brains/templates@0.2.0-alpha.975

## 0.2.0-alpha.974

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.974
  - @brains/contracts@0.2.0-alpha.974
  - @brains/image@0.2.0-alpha.974
  - @brains/operation-context@0.2.0-alpha.974
  - @brains/site-composition@0.2.0-alpha.974
  - @brains/utils@0.2.0-alpha.974
  - @brains/http-host@0.2.0-alpha.974
  - @brains/plugins@0.2.0-alpha.974
  - @brains/recurring-checks@0.2.0-alpha.974
  - @brains/runtime-state@0.2.0-alpha.974
  - @brains/scheduler@0.2.0-alpha.974
  - @brains/templates@0.2.0-alpha.974

## 0.2.0-alpha.973

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.973
  - @brains/contracts@0.2.0-alpha.973
  - @brains/image@0.2.0-alpha.973
  - @brains/operation-context@0.2.0-alpha.973
  - @brains/site-composition@0.2.0-alpha.973
  - @brains/utils@0.2.0-alpha.973
  - @brains/http-host@0.2.0-alpha.973
  - @brains/plugins@0.2.0-alpha.973
  - @brains/recurring-checks@0.2.0-alpha.973
  - @brains/runtime-state@0.2.0-alpha.973
  - @brains/scheduler@0.2.0-alpha.973
  - @brains/templates@0.2.0-alpha.973

## 0.2.0-alpha.972

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.972
  - @brains/contracts@0.2.0-alpha.972
  - @brains/image@0.2.0-alpha.972
  - @brains/operation-context@0.2.0-alpha.972
  - @brains/site-composition@0.2.0-alpha.972
  - @brains/utils@0.2.0-alpha.972
  - @brains/http-host@0.2.0-alpha.972
  - @brains/plugins@0.2.0-alpha.972
  - @brains/recurring-checks@0.2.0-alpha.972
  - @brains/runtime-state@0.2.0-alpha.972
  - @brains/scheduler@0.2.0-alpha.972
  - @brains/templates@0.2.0-alpha.972

## 0.2.0-alpha.971

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.971
  - @brains/contracts@0.2.0-alpha.971
  - @brains/image@0.2.0-alpha.971
  - @brains/operation-context@0.2.0-alpha.971
  - @brains/site-composition@0.2.0-alpha.971
  - @brains/utils@0.2.0-alpha.971
  - @brains/http-host@0.2.0-alpha.971
  - @brains/plugins@0.2.0-alpha.971
  - @brains/recurring-checks@0.2.0-alpha.971
  - @brains/runtime-state@0.2.0-alpha.971
  - @brains/scheduler@0.2.0-alpha.971
  - @brains/templates@0.2.0-alpha.971

## 0.2.0-alpha.970

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.970
  - @brains/contracts@0.2.0-alpha.970
  - @brains/image@0.2.0-alpha.970
  - @brains/operation-context@0.2.0-alpha.970
  - @brains/site-composition@0.2.0-alpha.970
  - @brains/utils@0.2.0-alpha.970
  - @brains/http-host@0.2.0-alpha.970
  - @brains/plugins@0.2.0-alpha.970
  - @brains/recurring-checks@0.2.0-alpha.970
  - @brains/runtime-state@0.2.0-alpha.970
  - @brains/scheduler@0.2.0-alpha.970
  - @brains/templates@0.2.0-alpha.970

## 0.2.0-alpha.969

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.969
  - @brains/contracts@0.2.0-alpha.969
  - @brains/image@0.2.0-alpha.969
  - @brains/operation-context@0.2.0-alpha.969
  - @brains/site-composition@0.2.0-alpha.969
  - @brains/utils@0.2.0-alpha.969
  - @brains/http-host@0.2.0-alpha.969
  - @brains/plugins@0.2.0-alpha.969
  - @brains/recurring-checks@0.2.0-alpha.969
  - @brains/runtime-state@0.2.0-alpha.969
  - @brains/scheduler@0.2.0-alpha.969
  - @brains/templates@0.2.0-alpha.969

## 0.2.0-alpha.968

### Patch Changes

- [#1390](https://github.com/rizom-ai/brains/pull/1390) [`b4ab387`](https://github.com/rizom-ai/brains/commit/b4ab3878d5847ed051638c1a74632505a46d7bd1) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A job type can now run in slots of its own, beside the brain's shared ones, so jobs that mostly wait on another service no longer queue behind the brain's own work or hold it up. `brain.yaml` sets both: `jobQueue.workerConcurrency` for the shared slots (default 4) and `jobQueue.slots` per job type. Paperstage's drawing, redrawing and outline writing get 12 slots each by default.

  On paperstage.tech, a visitor waiting for a drawing or an outline now sees how many wait ahead of theirs, then a running clock once it starts. The editor keeps waiting while the job is alive, instead of reporting a failure after three minutes while the drawing was still coming. Visitors can ask for the next drawing while one is on its way; one line says how many are drawing and how many wait. A drawing asked for before a reload still arrives in Pictures, and a spent budget says so instead of "paused for now".

- Updated dependencies [[`b4ab387`](https://github.com/rizom-ai/brains/commit/b4ab3878d5847ed051638c1a74632505a46d7bd1)]:
  - @brains/plugins@0.2.0-alpha.968
  - @brains/recurring-checks@0.2.0-alpha.968
  - @brains/image@0.2.0-alpha.968
  - @brains/http-host@0.2.0-alpha.968
  - @brains/atproto-contracts@0.2.0-alpha.968
  - @brains/contracts@0.2.0-alpha.968
  - @brains/operation-context@0.2.0-alpha.968
  - @brains/site-composition@0.2.0-alpha.968
  - @brains/utils@0.2.0-alpha.968
  - @brains/runtime-state@0.2.0-alpha.968
  - @brains/scheduler@0.2.0-alpha.968
  - @brains/templates@0.2.0-alpha.968

## 0.2.0-alpha.967

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.967
  - @brains/contracts@0.2.0-alpha.967
  - @brains/image@0.2.0-alpha.967
  - @brains/operation-context@0.2.0-alpha.967
  - @brains/site-composition@0.2.0-alpha.967
  - @brains/utils@0.2.0-alpha.967
  - @brains/http-host@0.2.0-alpha.967
  - @brains/plugins@0.2.0-alpha.967
  - @brains/recurring-checks@0.2.0-alpha.967
  - @brains/runtime-state@0.2.0-alpha.967
  - @brains/scheduler@0.2.0-alpha.967
  - @brains/templates@0.2.0-alpha.967

## 0.2.0-alpha.966

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.966
  - @brains/contracts@0.2.0-alpha.966
  - @brains/image@0.2.0-alpha.966
  - @brains/operation-context@0.2.0-alpha.966
  - @brains/site-composition@0.2.0-alpha.966
  - @brains/utils@0.2.0-alpha.966
  - @brains/http-host@0.2.0-alpha.966
  - @brains/plugins@0.2.0-alpha.966
  - @brains/recurring-checks@0.2.0-alpha.966
  - @brains/runtime-state@0.2.0-alpha.966
  - @brains/scheduler@0.2.0-alpha.966
  - @brains/templates@0.2.0-alpha.966

## 0.2.0-alpha.965

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.965
  - @brains/contracts@0.2.0-alpha.965
  - @brains/image@0.2.0-alpha.965
  - @brains/operation-context@0.2.0-alpha.965
  - @brains/site-composition@0.2.0-alpha.965
  - @brains/utils@0.2.0-alpha.965
  - @brains/http-host@0.2.0-alpha.965
  - @brains/plugins@0.2.0-alpha.965
  - @brains/recurring-checks@0.2.0-alpha.965
  - @brains/runtime-state@0.2.0-alpha.965
  - @brains/scheduler@0.2.0-alpha.965
  - @brains/templates@0.2.0-alpha.965

## 0.2.0-alpha.964

### Patch Changes

- Updated dependencies [[`5d6b22d`](https://github.com/rizom-ai/brains/commit/5d6b22db490292a703dbf9cb70bc241010d1674b)]:
  - @brains/contracts@0.2.0-alpha.964
  - @brains/plugins@0.2.0-alpha.964
  - @brains/atproto-contracts@0.2.0-alpha.964
  - @brains/operation-context@0.2.0-alpha.964
  - @brains/site-composition@0.2.0-alpha.964
  - @brains/http-host@0.2.0-alpha.964
  - @brains/templates@0.2.0-alpha.964
  - @brains/image@0.2.0-alpha.964
  - @brains/recurring-checks@0.2.0-alpha.964
  - @brains/utils@0.2.0-alpha.964
  - @brains/runtime-state@0.2.0-alpha.964
  - @brains/scheduler@0.2.0-alpha.964

## 0.2.0-alpha.963

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.963
  - @brains/contracts@0.2.0-alpha.963
  - @brains/image@0.2.0-alpha.963
  - @brains/operation-context@0.2.0-alpha.963
  - @brains/site-composition@0.2.0-alpha.963
  - @brains/utils@0.2.0-alpha.963
  - @brains/http-host@0.2.0-alpha.963
  - @brains/plugins@0.2.0-alpha.963
  - @brains/recurring-checks@0.2.0-alpha.963
  - @brains/runtime-state@0.2.0-alpha.963
  - @brains/scheduler@0.2.0-alpha.963
  - @brains/templates@0.2.0-alpha.963

## 0.2.0-alpha.962

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.962
  - @brains/contracts@0.2.0-alpha.962
  - @brains/image@0.2.0-alpha.962
  - @brains/operation-context@0.2.0-alpha.962
  - @brains/site-composition@0.2.0-alpha.962
  - @brains/utils@0.2.0-alpha.962
  - @brains/http-host@0.2.0-alpha.962
  - @brains/plugins@0.2.0-alpha.962
  - @brains/recurring-checks@0.2.0-alpha.962
  - @brains/runtime-state@0.2.0-alpha.962
  - @brains/scheduler@0.2.0-alpha.962
  - @brains/templates@0.2.0-alpha.962

## 0.2.0-alpha.961

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.961
  - @brains/contracts@0.2.0-alpha.961
  - @brains/image@0.2.0-alpha.961
  - @brains/operation-context@0.2.0-alpha.961
  - @brains/site-composition@0.2.0-alpha.961
  - @brains/utils@0.2.0-alpha.961
  - @brains/http-host@0.2.0-alpha.961
  - @brains/plugins@0.2.0-alpha.961
  - @brains/recurring-checks@0.2.0-alpha.961
  - @brains/runtime-state@0.2.0-alpha.961
  - @brains/scheduler@0.2.0-alpha.961
  - @brains/templates@0.2.0-alpha.961

## 0.2.0-alpha.960

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.960
  - @brains/contracts@0.2.0-alpha.960
  - @brains/image@0.2.0-alpha.960
  - @brains/operation-context@0.2.0-alpha.960
  - @brains/site-composition@0.2.0-alpha.960
  - @brains/utils@0.2.0-alpha.960
  - @brains/http-host@0.2.0-alpha.960
  - @brains/plugins@0.2.0-alpha.960
  - @brains/recurring-checks@0.2.0-alpha.960
  - @brains/runtime-state@0.2.0-alpha.960
  - @brains/scheduler@0.2.0-alpha.960
  - @brains/templates@0.2.0-alpha.960

## 0.2.0-alpha.959

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.959
  - @brains/contracts@0.2.0-alpha.959
  - @brains/image@0.2.0-alpha.959
  - @brains/operation-context@0.2.0-alpha.959
  - @brains/site-composition@0.2.0-alpha.959
  - @brains/utils@0.2.0-alpha.959
  - @brains/http-host@0.2.0-alpha.959
  - @brains/plugins@0.2.0-alpha.959
  - @brains/recurring-checks@0.2.0-alpha.959
  - @brains/runtime-state@0.2.0-alpha.959
  - @brains/scheduler@0.2.0-alpha.959
  - @brains/templates@0.2.0-alpha.959

## 0.2.0-alpha.958

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.958
  - @brains/contracts@0.2.0-alpha.958
  - @brains/image@0.2.0-alpha.958
  - @brains/operation-context@0.2.0-alpha.958
  - @brains/site-composition@0.2.0-alpha.958
  - @brains/utils@0.2.0-alpha.958
  - @brains/http-host@0.2.0-alpha.958
  - @brains/plugins@0.2.0-alpha.958
  - @brains/recurring-checks@0.2.0-alpha.958
  - @brains/runtime-state@0.2.0-alpha.958
  - @brains/scheduler@0.2.0-alpha.958
  - @brains/templates@0.2.0-alpha.958

## 0.2.0-alpha.957

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.957
  - @brains/contracts@0.2.0-alpha.957
  - @brains/image@0.2.0-alpha.957
  - @brains/operation-context@0.2.0-alpha.957
  - @brains/site-composition@0.2.0-alpha.957
  - @brains/utils@0.2.0-alpha.957
  - @brains/http-host@0.2.0-alpha.957
  - @brains/plugins@0.2.0-alpha.957
  - @brains/recurring-checks@0.2.0-alpha.957
  - @brains/runtime-state@0.2.0-alpha.957
  - @brains/scheduler@0.2.0-alpha.957
  - @brains/templates@0.2.0-alpha.957

## 0.2.0-alpha.956

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.956
  - @brains/contracts@0.2.0-alpha.956
  - @brains/image@0.2.0-alpha.956
  - @brains/operation-context@0.2.0-alpha.956
  - @brains/site-composition@0.2.0-alpha.956
  - @brains/utils@0.2.0-alpha.956
  - @brains/http-host@0.2.0-alpha.956
  - @brains/plugins@0.2.0-alpha.956
  - @brains/recurring-checks@0.2.0-alpha.956
  - @brains/runtime-state@0.2.0-alpha.956
  - @brains/scheduler@0.2.0-alpha.956
  - @brains/templates@0.2.0-alpha.956

## 0.2.0-alpha.955

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.955
  - @brains/contracts@0.2.0-alpha.955
  - @brains/image@0.2.0-alpha.955
  - @brains/operation-context@0.2.0-alpha.955
  - @brains/site-composition@0.2.0-alpha.955
  - @brains/utils@0.2.0-alpha.955
  - @brains/http-host@0.2.0-alpha.955
  - @brains/plugins@0.2.0-alpha.955
  - @brains/recurring-checks@0.2.0-alpha.955
  - @brains/runtime-state@0.2.0-alpha.955
  - @brains/scheduler@0.2.0-alpha.955
  - @brains/templates@0.2.0-alpha.955

## 0.2.0-alpha.954

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.954
  - @brains/contracts@0.2.0-alpha.954
  - @brains/image@0.2.0-alpha.954
  - @brains/operation-context@0.2.0-alpha.954
  - @brains/site-composition@0.2.0-alpha.954
  - @brains/utils@0.2.0-alpha.954
  - @brains/http-host@0.2.0-alpha.954
  - @brains/plugins@0.2.0-alpha.954
  - @brains/recurring-checks@0.2.0-alpha.954
  - @brains/runtime-state@0.2.0-alpha.954
  - @brains/scheduler@0.2.0-alpha.954
  - @brains/templates@0.2.0-alpha.954

## 0.2.0-alpha.953

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.953
  - @brains/contracts@0.2.0-alpha.953
  - @brains/image@0.2.0-alpha.953
  - @brains/operation-context@0.2.0-alpha.953
  - @brains/site-composition@0.2.0-alpha.953
  - @brains/utils@0.2.0-alpha.953
  - @brains/http-host@0.2.0-alpha.953
  - @brains/plugins@0.2.0-alpha.953
  - @brains/recurring-checks@0.2.0-alpha.953
  - @brains/runtime-state@0.2.0-alpha.953
  - @brains/scheduler@0.2.0-alpha.953
  - @brains/templates@0.2.0-alpha.953

## 0.2.0-alpha.952

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.952
  - @brains/contracts@0.2.0-alpha.952
  - @brains/image@0.2.0-alpha.952
  - @brains/operation-context@0.2.0-alpha.952
  - @brains/site-composition@0.2.0-alpha.952
  - @brains/utils@0.2.0-alpha.952
  - @brains/http-host@0.2.0-alpha.952
  - @brains/plugins@0.2.0-alpha.952
  - @brains/recurring-checks@0.2.0-alpha.952
  - @brains/runtime-state@0.2.0-alpha.952
  - @brains/scheduler@0.2.0-alpha.952
  - @brains/templates@0.2.0-alpha.952

## 0.2.0-alpha.951

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.951
  - @brains/contracts@0.2.0-alpha.951
  - @brains/image@0.2.0-alpha.951
  - @brains/operation-context@0.2.0-alpha.951
  - @brains/site-composition@0.2.0-alpha.951
  - @brains/utils@0.2.0-alpha.951
  - @brains/http-host@0.2.0-alpha.951
  - @brains/plugins@0.2.0-alpha.951
  - @brains/recurring-checks@0.2.0-alpha.951
  - @brains/runtime-state@0.2.0-alpha.951
  - @brains/scheduler@0.2.0-alpha.951
  - @brains/templates@0.2.0-alpha.951

## 0.2.0-alpha.950

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.950
  - @brains/contracts@0.2.0-alpha.950
  - @brains/image@0.2.0-alpha.950
  - @brains/operation-context@0.2.0-alpha.950
  - @brains/site-composition@0.2.0-alpha.950
  - @brains/utils@0.2.0-alpha.950
  - @brains/http-host@0.2.0-alpha.950
  - @brains/plugins@0.2.0-alpha.950
  - @brains/recurring-checks@0.2.0-alpha.950
  - @brains/runtime-state@0.2.0-alpha.950
  - @brains/scheduler@0.2.0-alpha.950
  - @brains/templates@0.2.0-alpha.950

## 0.2.0-alpha.949

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.949
  - @brains/contracts@0.2.0-alpha.949
  - @brains/image@0.2.0-alpha.949
  - @brains/operation-context@0.2.0-alpha.949
  - @brains/site-composition@0.2.0-alpha.949
  - @brains/utils@0.2.0-alpha.949
  - @brains/http-host@0.2.0-alpha.949
  - @brains/plugins@0.2.0-alpha.949
  - @brains/recurring-checks@0.2.0-alpha.949
  - @brains/runtime-state@0.2.0-alpha.949
  - @brains/scheduler@0.2.0-alpha.949
  - @brains/templates@0.2.0-alpha.949

## 0.2.0-alpha.948

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.948
  - @brains/contracts@0.2.0-alpha.948
  - @brains/image@0.2.0-alpha.948
  - @brains/operation-context@0.2.0-alpha.948
  - @brains/site-composition@0.2.0-alpha.948
  - @brains/utils@0.2.0-alpha.948
  - @brains/http-host@0.2.0-alpha.948
  - @brains/plugins@0.2.0-alpha.948
  - @brains/recurring-checks@0.2.0-alpha.948
  - @brains/runtime-state@0.2.0-alpha.948
  - @brains/scheduler@0.2.0-alpha.948
  - @brains/templates@0.2.0-alpha.948

## 0.2.0-alpha.947

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.947
  - @brains/contracts@0.2.0-alpha.947
  - @brains/image@0.2.0-alpha.947
  - @brains/operation-context@0.2.0-alpha.947
  - @brains/site-composition@0.2.0-alpha.947
  - @brains/utils@0.2.0-alpha.947
  - @brains/http-host@0.2.0-alpha.947
  - @brains/plugins@0.2.0-alpha.947
  - @brains/recurring-checks@0.2.0-alpha.947
  - @brains/runtime-state@0.2.0-alpha.947
  - @brains/scheduler@0.2.0-alpha.947
  - @brains/templates@0.2.0-alpha.947

## 0.2.0-alpha.946

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.946
  - @brains/contracts@0.2.0-alpha.946
  - @brains/image@0.2.0-alpha.946
  - @brains/operation-context@0.2.0-alpha.946
  - @brains/site-composition@0.2.0-alpha.946
  - @brains/utils@0.2.0-alpha.946
  - @brains/http-host@0.2.0-alpha.946
  - @brains/plugins@0.2.0-alpha.946
  - @brains/recurring-checks@0.2.0-alpha.946
  - @brains/runtime-state@0.2.0-alpha.946
  - @brains/scheduler@0.2.0-alpha.946
  - @brains/templates@0.2.0-alpha.946

## 0.2.0-alpha.945

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.945
  - @brains/contracts@0.2.0-alpha.945
  - @brains/image@0.2.0-alpha.945
  - @brains/operation-context@0.2.0-alpha.945
  - @brains/site-composition@0.2.0-alpha.945
  - @brains/utils@0.2.0-alpha.945
  - @brains/http-host@0.2.0-alpha.945
  - @brains/plugins@0.2.0-alpha.945
  - @brains/recurring-checks@0.2.0-alpha.945
  - @brains/runtime-state@0.2.0-alpha.945
  - @brains/scheduler@0.2.0-alpha.945
  - @brains/templates@0.2.0-alpha.945

## 0.2.0-alpha.944

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.944
  - @brains/contracts@0.2.0-alpha.944
  - @brains/image@0.2.0-alpha.944
  - @brains/operation-context@0.2.0-alpha.944
  - @brains/site-composition@0.2.0-alpha.944
  - @brains/utils@0.2.0-alpha.944
  - @brains/http-host@0.2.0-alpha.944
  - @brains/plugins@0.2.0-alpha.944
  - @brains/recurring-checks@0.2.0-alpha.944
  - @brains/runtime-state@0.2.0-alpha.944
  - @brains/scheduler@0.2.0-alpha.944
  - @brains/templates@0.2.0-alpha.944

## 0.2.0-alpha.943

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.943
  - @brains/contracts@0.2.0-alpha.943
  - @brains/image@0.2.0-alpha.943
  - @brains/operation-context@0.2.0-alpha.943
  - @brains/site-composition@0.2.0-alpha.943
  - @brains/utils@0.2.0-alpha.943
  - @brains/http-host@0.2.0-alpha.943
  - @brains/plugins@0.2.0-alpha.943
  - @brains/recurring-checks@0.2.0-alpha.943
  - @brains/runtime-state@0.2.0-alpha.943
  - @brains/scheduler@0.2.0-alpha.943
  - @brains/templates@0.2.0-alpha.943

## 0.2.0-alpha.942

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.942
  - @brains/contracts@0.2.0-alpha.942
  - @brains/image@0.2.0-alpha.942
  - @brains/operation-context@0.2.0-alpha.942
  - @brains/site-composition@0.2.0-alpha.942
  - @brains/utils@0.2.0-alpha.942
  - @brains/http-host@0.2.0-alpha.942
  - @brains/plugins@0.2.0-alpha.942
  - @brains/recurring-checks@0.2.0-alpha.942
  - @brains/runtime-state@0.2.0-alpha.942
  - @brains/scheduler@0.2.0-alpha.942
  - @brains/templates@0.2.0-alpha.942

## 0.2.0-alpha.941

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.941
  - @brains/contracts@0.2.0-alpha.941
  - @brains/image@0.2.0-alpha.941
  - @brains/operation-context@0.2.0-alpha.941
  - @brains/site-composition@0.2.0-alpha.941
  - @brains/utils@0.2.0-alpha.941
  - @brains/http-host@0.2.0-alpha.941
  - @brains/plugins@0.2.0-alpha.941
  - @brains/recurring-checks@0.2.0-alpha.941
  - @brains/runtime-state@0.2.0-alpha.941
  - @brains/scheduler@0.2.0-alpha.941
  - @brains/templates@0.2.0-alpha.941

## 0.2.0-alpha.940

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.940
  - @brains/contracts@0.2.0-alpha.940
  - @brains/image@0.2.0-alpha.940
  - @brains/operation-context@0.2.0-alpha.940
  - @brains/site-composition@0.2.0-alpha.940
  - @brains/utils@0.2.0-alpha.940
  - @brains/http-host@0.2.0-alpha.940
  - @brains/plugins@0.2.0-alpha.940
  - @brains/recurring-checks@0.2.0-alpha.940
  - @brains/runtime-state@0.2.0-alpha.940
  - @brains/scheduler@0.2.0-alpha.940
  - @brains/templates@0.2.0-alpha.940

## 0.2.0-alpha.939

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.939
  - @brains/contracts@0.2.0-alpha.939
  - @brains/image@0.2.0-alpha.939
  - @brains/operation-context@0.2.0-alpha.939
  - @brains/site-composition@0.2.0-alpha.939
  - @brains/utils@0.2.0-alpha.939
  - @brains/http-host@0.2.0-alpha.939
  - @brains/plugins@0.2.0-alpha.939
  - @brains/recurring-checks@0.2.0-alpha.939
  - @brains/runtime-state@0.2.0-alpha.939
  - @brains/scheduler@0.2.0-alpha.939
  - @brains/templates@0.2.0-alpha.939

## 0.2.0-alpha.938

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.938
  - @brains/contracts@0.2.0-alpha.938
  - @brains/image@0.2.0-alpha.938
  - @brains/operation-context@0.2.0-alpha.938
  - @brains/site-composition@0.2.0-alpha.938
  - @brains/utils@0.2.0-alpha.938
  - @brains/http-host@0.2.0-alpha.938
  - @brains/plugins@0.2.0-alpha.938
  - @brains/recurring-checks@0.2.0-alpha.938
  - @brains/runtime-state@0.2.0-alpha.938
  - @brains/scheduler@0.2.0-alpha.938
  - @brains/templates@0.2.0-alpha.938

## 0.2.0-alpha.937

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.937
  - @brains/contracts@0.2.0-alpha.937
  - @brains/image@0.2.0-alpha.937
  - @brains/operation-context@0.2.0-alpha.937
  - @brains/site-composition@0.2.0-alpha.937
  - @brains/utils@0.2.0-alpha.937
  - @brains/http-host@0.2.0-alpha.937
  - @brains/plugins@0.2.0-alpha.937
  - @brains/recurring-checks@0.2.0-alpha.937
  - @brains/runtime-state@0.2.0-alpha.937
  - @brains/scheduler@0.2.0-alpha.937
  - @brains/templates@0.2.0-alpha.937

## 0.2.0-alpha.936

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.936
  - @brains/contracts@0.2.0-alpha.936
  - @brains/image@0.2.0-alpha.936
  - @brains/operation-context@0.2.0-alpha.936
  - @brains/site-composition@0.2.0-alpha.936
  - @brains/utils@0.2.0-alpha.936
  - @brains/http-host@0.2.0-alpha.936
  - @brains/plugins@0.2.0-alpha.936
  - @brains/recurring-checks@0.2.0-alpha.936
  - @brains/runtime-state@0.2.0-alpha.936
  - @brains/scheduler@0.2.0-alpha.936
  - @brains/templates@0.2.0-alpha.936

## 0.2.0-alpha.935

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.935
  - @brains/contracts@0.2.0-alpha.935
  - @brains/image@0.2.0-alpha.935
  - @brains/operation-context@0.2.0-alpha.935
  - @brains/site-composition@0.2.0-alpha.935
  - @brains/utils@0.2.0-alpha.935
  - @brains/http-host@0.2.0-alpha.935
  - @brains/plugins@0.2.0-alpha.935
  - @brains/recurring-checks@0.2.0-alpha.935
  - @brains/runtime-state@0.2.0-alpha.935
  - @brains/scheduler@0.2.0-alpha.935
  - @brains/templates@0.2.0-alpha.935

## 0.2.0-alpha.934

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.934
  - @brains/contracts@0.2.0-alpha.934
  - @brains/image@0.2.0-alpha.934
  - @brains/operation-context@0.2.0-alpha.934
  - @brains/site-composition@0.2.0-alpha.934
  - @brains/utils@0.2.0-alpha.934
  - @brains/http-host@0.2.0-alpha.934
  - @brains/plugins@0.2.0-alpha.934
  - @brains/recurring-checks@0.2.0-alpha.934
  - @brains/runtime-state@0.2.0-alpha.934
  - @brains/scheduler@0.2.0-alpha.934
  - @brains/templates@0.2.0-alpha.934

## 0.2.0-alpha.933

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.933
  - @brains/contracts@0.2.0-alpha.933
  - @brains/image@0.2.0-alpha.933
  - @brains/operation-context@0.2.0-alpha.933
  - @brains/site-composition@0.2.0-alpha.933
  - @brains/utils@0.2.0-alpha.933
  - @brains/http-host@0.2.0-alpha.933
  - @brains/plugins@0.2.0-alpha.933
  - @brains/recurring-checks@0.2.0-alpha.933
  - @brains/runtime-state@0.2.0-alpha.933
  - @brains/scheduler@0.2.0-alpha.933
  - @brains/templates@0.2.0-alpha.933

## 0.2.0-alpha.932

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.932
  - @brains/contracts@0.2.0-alpha.932
  - @brains/image@0.2.0-alpha.932
  - @brains/operation-context@0.2.0-alpha.932
  - @brains/site-composition@0.2.0-alpha.932
  - @brains/utils@0.2.0-alpha.932
  - @brains/http-host@0.2.0-alpha.932
  - @brains/plugins@0.2.0-alpha.932
  - @brains/recurring-checks@0.2.0-alpha.932
  - @brains/runtime-state@0.2.0-alpha.932
  - @brains/scheduler@0.2.0-alpha.932
  - @brains/templates@0.2.0-alpha.932

## 0.2.0-alpha.931

### Patch Changes

- Updated dependencies [[`3cf043c`](https://github.com/rizom-ai/brains/commit/3cf043c60185e58aeb478b449903af4ad6a804f0)]:
  - @brains/contracts@0.2.0-alpha.931
  - @brains/atproto-contracts@0.2.0-alpha.931
  - @brains/operation-context@0.2.0-alpha.931
  - @brains/site-composition@0.2.0-alpha.931
  - @brains/http-host@0.2.0-alpha.931
  - @brains/plugins@0.2.0-alpha.931
  - @brains/templates@0.2.0-alpha.931
  - @brains/image@0.2.0-alpha.931
  - @brains/recurring-checks@0.2.0-alpha.931
  - @brains/utils@0.2.0-alpha.931
  - @brains/runtime-state@0.2.0-alpha.931
  - @brains/scheduler@0.2.0-alpha.931

## 0.2.0-alpha.930

### Patch Changes

- Updated dependencies [[`fe692e7`](https://github.com/rizom-ai/brains/commit/fe692e7ad571a1ebf608480c7cb02cd95c0c7944)]:
  - @brains/utils@0.2.0-alpha.930
  - @brains/contracts@0.2.0-alpha.930
  - @brains/atproto-contracts@0.2.0-alpha.930
  - @brains/image@0.2.0-alpha.930
  - @brains/site-composition@0.2.0-alpha.930
  - @brains/http-host@0.2.0-alpha.930
  - @brains/plugins@0.2.0-alpha.930
  - @brains/recurring-checks@0.2.0-alpha.930
  - @brains/runtime-state@0.2.0-alpha.930
  - @brains/scheduler@0.2.0-alpha.930
  - @brains/templates@0.2.0-alpha.930
  - @brains/operation-context@0.2.0-alpha.930

## 0.2.0-alpha.929

### Patch Changes

- Updated dependencies [[`5577ad7`](https://github.com/rizom-ai/brains/commit/5577ad76cc46eec0a5209dbbcb7f7201a5c299c8)]:
  - @brains/contracts@0.2.0-alpha.929
  - @brains/atproto-contracts@0.2.0-alpha.929
  - @brains/operation-context@0.2.0-alpha.929
  - @brains/site-composition@0.2.0-alpha.929
  - @brains/http-host@0.2.0-alpha.929
  - @brains/plugins@0.2.0-alpha.929
  - @brains/templates@0.2.0-alpha.929
  - @brains/image@0.2.0-alpha.929
  - @brains/recurring-checks@0.2.0-alpha.929
  - @brains/utils@0.2.0-alpha.929
  - @brains/runtime-state@0.2.0-alpha.929
  - @brains/scheduler@0.2.0-alpha.929

## 0.2.0-alpha.928

### Patch Changes

- [#1320](https://github.com/rizom-ai/brains/pull/1320) [`2651f57`](https://github.com/rizom-ai/brains/commit/2651f577847fadc40e99cfa6042ae562c9f76e40) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The Paperstage editor has a Backdrop picker beside the Stage picker: ridges, none, or one of the drawn pieces, written into the outline's frontmatter and shown behind its opening screen.
- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.928
  - @brains/contracts@0.2.0-alpha.928
  - @brains/image@0.2.0-alpha.928
  - @brains/operation-context@0.2.0-alpha.928
  - @brains/site-composition@0.2.0-alpha.928
  - @brains/utils@0.2.0-alpha.928
  - @brains/http-host@0.2.0-alpha.928
  - @brains/plugins@0.2.0-alpha.928
  - @brains/recurring-checks@0.2.0-alpha.928
  - @brains/runtime-state@0.2.0-alpha.928
  - @brains/scheduler@0.2.0-alpha.928
  - @brains/templates@0.2.0-alpha.928

## 0.2.0-alpha.927

### Patch Changes

- [#1317](https://github.com/rizom-ai/brains/pull/1317) [`191aeeb`](https://github.com/rizom-ai/brains/commit/191aeeb5a90fe3fefb57c74e91a206d639e6b278) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A site can name the image its links preview with: `ogImageId` in its site info names an image entity, and every page that has no preview image of its own (`og:image`, `twitter:image`) uses it, as an absolute URL.
- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.927
  - @brains/contracts@0.2.0-alpha.927
  - @brains/image@0.2.0-alpha.927
  - @brains/operation-context@0.2.0-alpha.927
  - @brains/site-composition@0.2.0-alpha.927
  - @brains/utils@0.2.0-alpha.927
  - @brains/http-host@0.2.0-alpha.927
  - @brains/plugins@0.2.0-alpha.927
  - @brains/recurring-checks@0.2.0-alpha.927
  - @brains/runtime-state@0.2.0-alpha.927
  - @brains/scheduler@0.2.0-alpha.927
  - @brains/templates@0.2.0-alpha.927

## 0.2.0-alpha.926

### Patch Changes

- [#1319](https://github.com/rizom-ai/brains/pull/1319) [`0d876ea`](https://github.com/rizom-ai/brains/commit/0d876eab6c344e292a9a55321aae39b644ad616c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A visitor who keeps a paperstage they made can also ask to show it in the site's gallery. The ask arrives with the claim in the owner's Inbox, which offers "Show in the gallery": approving publishes the paperstage under a slug of its own, and it appears on the paperstages page.

- [#1318](https://github.com/rizom-ai/brains/pull/1318) [`160f535`](https://github.com/rizom-ai/brains/commit/160f5353a719bab8b05f7c3264844b57b3e3b688) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The paperstages page is a gallery: each card shows the paperstage's own opening screen, live and scaled down, with its title, line, occasion and date, and opens it on a click.
- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.926
  - @brains/contracts@0.2.0-alpha.926
  - @brains/image@0.2.0-alpha.926
  - @brains/operation-context@0.2.0-alpha.926
  - @brains/site-composition@0.2.0-alpha.926
  - @brains/utils@0.2.0-alpha.926
  - @brains/http-host@0.2.0-alpha.926
  - @brains/plugins@0.2.0-alpha.926
  - @brains/recurring-checks@0.2.0-alpha.926
  - @brains/runtime-state@0.2.0-alpha.926
  - @brains/scheduler@0.2.0-alpha.926
  - @brains/templates@0.2.0-alpha.926

## 0.2.0-alpha.925

### Patch Changes

- [#1316](https://github.com/rizom-ai/brains/pull/1316) [`fab4df0`](https://github.com/rizom-ai/brains/commit/fab4df056ec6b280f37fb7a483d481fd0f793d18) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The Paperstage editor has an Effects drawer that writes the format's comments for the screen being written: Turn over (a counter screen and its back), Context, Detail (a `###` behind the screen), Keep in view, and how the screen arrives (slide, lift, turn, fold, stay).

- [#1316](https://github.com/rizom-ai/brains/pull/1316) [`b59f6c8`](https://github.com/rizom-ai/brains/commit/b59f6c8dbea991e0f97a1c82eb4c549fa309e2a4) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A paperstage made in the editor can name a drawn piece as its backdrop (`backdrop: landscape-mountains`), shown behind its opening screen in its stage's inks; before, only `ridges` and `none` were kept.

- [#1316](https://github.com/rizom-ai/brains/pull/1316) [`05d7b17`](https://github.com/rizom-ai/brains/commit/05d7b17e0751e4ef3894ce40f8f151c24f711f48) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A Paperstage outline can show drawn cut-outs without an image of its own: the try page's editor has a Pictures drawer with the `paperstage` library's landscape set (0.4.0), and a click puts a piece on the screen being written. A pasted paperstage shows these pieces, in the inks of its stage, and still no other pictures. The pieces are served at `/paperstage/cutouts/<palette>/<id>.svg`.

  A made paperstage's link previews when shared: its page carries Open Graph and Twitter tags with its title and the Paperstage card (`/paperstage/card.jpg`), and its note has a Copy button for the link.

- [#1316](https://github.com/rizom-ai/brains/pull/1316) [`b7c63c3`](https://github.com/rizom-ai/brains/commit/b7c63c3ee1d005e7c81ca5de2c1336dc83fb4cbc) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The Paperstage editor can start from a published paperstage: a "Start from…" menu lists the brain's published paperstages (`/paperstage/examples.json`) and loads one's outline, with its title and stage (`/paperstage/source/<slug>.md`); it asks before replacing an outline already written. A published paperstage's page shows the drawn cut-outs too, inline in its stage's inks.
- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.925
  - @brains/contracts@0.2.0-alpha.925
  - @brains/image@0.2.0-alpha.925
  - @brains/operation-context@0.2.0-alpha.925
  - @brains/site-composition@0.2.0-alpha.925
  - @brains/utils@0.2.0-alpha.925
  - @brains/http-host@0.2.0-alpha.925
  - @brains/plugins@0.2.0-alpha.925
  - @brains/recurring-checks@0.2.0-alpha.925
  - @brains/runtime-state@0.2.0-alpha.925
  - @brains/scheduler@0.2.0-alpha.925
  - @brains/templates@0.2.0-alpha.925

## 0.2.0-alpha.924

### Patch Changes

- [#1314](https://github.com/rizom-ai/brains/pull/1314) [`fd431b1`](https://github.com/rizom-ai/brains/commit/fd431b19dc44d92ac5e01749497d6c50c83a871a) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A link on a Paperstage screen can be clicked again when a cut-out stands over it: cut-outs no longer take clicks (the `paperstage` library 0.3.3).

- [#1314](https://github.com/rizom-ai/brains/pull/1314) [`4a33573`](https://github.com/rizom-ai/brains/commit/4a33573a37d889906cce21648ba50b60b866a540) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The Paperstage try page (`/paperstage/new`) is an editor: the outline on the left, the stage playing it on the right as it is written, a stage picker that writes `stage:` into the outline, and one button that makes it a paperstage. It posts through the forms engine as before. A built-in form may now render its own section (`render`); the engine still issues the token and handles the post. Paperstage now uses the `paperstage` library 0.3.3, whose stage sizes its words by itself, so it plays in a panel.
- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.924
  - @brains/contracts@0.2.0-alpha.924
  - @brains/image@0.2.0-alpha.924
  - @brains/operation-context@0.2.0-alpha.924
  - @brains/site-composition@0.2.0-alpha.924
  - @brains/utils@0.2.0-alpha.924
  - @brains/http-host@0.2.0-alpha.924
  - @brains/plugins@0.2.0-alpha.924
  - @brains/recurring-checks@0.2.0-alpha.924
  - @brains/runtime-state@0.2.0-alpha.924
  - @brains/scheduler@0.2.0-alpha.924
  - @brains/templates@0.2.0-alpha.924

## 0.2.0-alpha.923

### Patch Changes

- [#1313](https://github.com/rizom-ai/brains/pull/1313) [`302ba22`](https://github.com/rizom-ai/brains/commit/302ba229eb74a4abcebf6d2d38cbdc60fce4c0dc) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The link conversion (`system_convert-links`) no longer rewrites a link that is part of what an entry stores, such as an item in a FAQ's list of sources. A link is converted only when the entry still reads back with it converted. A confirmed conversion now names any entry that refused its rewrite, and still writes the others.
- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.923
  - @brains/contracts@0.2.0-alpha.923
  - @brains/image@0.2.0-alpha.923
  - @brains/operation-context@0.2.0-alpha.923
  - @brains/site-composition@0.2.0-alpha.923
  - @brains/utils@0.2.0-alpha.923
  - @brains/http-host@0.2.0-alpha.923
  - @brains/plugins@0.2.0-alpha.923
  - @brains/recurring-checks@0.2.0-alpha.923
  - @brains/runtime-state@0.2.0-alpha.923
  - @brains/scheduler@0.2.0-alpha.923
  - @brains/templates@0.2.0-alpha.923

## 0.2.0-alpha.922

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.922
  - @brains/contracts@0.2.0-alpha.922
  - @brains/image@0.2.0-alpha.922
  - @brains/operation-context@0.2.0-alpha.922
  - @brains/site-composition@0.2.0-alpha.922
  - @brains/utils@0.2.0-alpha.922
  - @brains/http-host@0.2.0-alpha.922
  - @brains/plugins@0.2.0-alpha.922
  - @brains/recurring-checks@0.2.0-alpha.922
  - @brains/runtime-state@0.2.0-alpha.922
  - @brains/scheduler@0.2.0-alpha.922
  - @brains/templates@0.2.0-alpha.922

## 0.2.0-alpha.921

### Patch Changes

- [#1312](https://github.com/rizom-ai/brains/pull/1312) [`8e790b1`](https://github.com/rizom-ai/brains/commit/8e790b13f6921d899f6e989fc705932e6959329d) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The link conversion (`system_convert-links`) now also converts Markdown links that point at one of the brain's own entries, whether written as `[words](type:id)`, as a page path like `/docs/some-page`, or as a full address on the brain's own site. Each becomes `[[type/id|words]]`, keeping its words and any heading. Links to other brains and other sites stay as written. As before, the first call only reports what it would change, and nothing is written until it is confirmed.
- Updated dependencies [[`8e790b1`](https://github.com/rizom-ai/brains/commit/8e790b13f6921d899f6e989fc705932e6959329d), [`b37a06c`](https://github.com/rizom-ai/brains/commit/b37a06c5f4564d78e836d79186fa8201f0a50aac)]:
  - @brains/utils@0.2.0-alpha.921
  - @brains/contracts@0.2.0-alpha.921
  - @brains/plugins@0.2.0-alpha.921
  - @brains/atproto-contracts@0.2.0-alpha.921
  - @brains/image@0.2.0-alpha.921
  - @brains/site-composition@0.2.0-alpha.921
  - @brains/http-host@0.2.0-alpha.921
  - @brains/recurring-checks@0.2.0-alpha.921
  - @brains/runtime-state@0.2.0-alpha.921
  - @brains/scheduler@0.2.0-alpha.921
  - @brains/templates@0.2.0-alpha.921
  - @brains/operation-context@0.2.0-alpha.921

## 0.2.0-alpha.920

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.920
  - @brains/contracts@0.2.0-alpha.920
  - @brains/image@0.2.0-alpha.920
  - @brains/operation-context@0.2.0-alpha.920
  - @brains/site-composition@0.2.0-alpha.920
  - @brains/utils@0.2.0-alpha.920
  - @brains/http-host@0.2.0-alpha.920
  - @brains/plugins@0.2.0-alpha.920
  - @brains/recurring-checks@0.2.0-alpha.920
  - @brains/runtime-state@0.2.0-alpha.920
  - @brains/scheduler@0.2.0-alpha.920
  - @brains/templates@0.2.0-alpha.920

## 0.2.0-alpha.919

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.919
  - @brains/contracts@0.2.0-alpha.919
  - @brains/image@0.2.0-alpha.919
  - @brains/operation-context@0.2.0-alpha.919
  - @brains/site-composition@0.2.0-alpha.919
  - @brains/utils@0.2.0-alpha.919
  - @brains/http-host@0.2.0-alpha.919
  - @brains/plugins@0.2.0-alpha.919
  - @brains/recurring-checks@0.2.0-alpha.919
  - @brains/runtime-state@0.2.0-alpha.919
  - @brains/scheduler@0.2.0-alpha.919
  - @brains/templates@0.2.0-alpha.919

## 0.2.0-alpha.918

### Patch Changes

- Updated dependencies [[`19122c2`](https://github.com/rizom-ai/brains/commit/19122c27d0473ac7363131f02daeb9b8e4291cdc)]:
  - @brains/contracts@0.2.0-alpha.918
  - @brains/atproto-contracts@0.2.0-alpha.918
  - @brains/operation-context@0.2.0-alpha.918
  - @brains/site-composition@0.2.0-alpha.918
  - @brains/http-host@0.2.0-alpha.918
  - @brains/plugins@0.2.0-alpha.918
  - @brains/templates@0.2.0-alpha.918
  - @brains/image@0.2.0-alpha.918
  - @brains/recurring-checks@0.2.0-alpha.918
  - @brains/utils@0.2.0-alpha.918
  - @brains/runtime-state@0.2.0-alpha.918
  - @brains/scheduler@0.2.0-alpha.918

## 0.2.0-alpha.917

### Patch Changes

- Updated dependencies [[`f9c463e`](https://github.com/rizom-ai/brains/commit/f9c463ea0e8609c0912f941c0fe5ba7306f64cc2)]:
  - @brains/contracts@0.2.0-alpha.917
  - @brains/atproto-contracts@0.2.0-alpha.917
  - @brains/operation-context@0.2.0-alpha.917
  - @brains/site-composition@0.2.0-alpha.917
  - @brains/http-host@0.2.0-alpha.917
  - @brains/plugins@0.2.0-alpha.917
  - @brains/templates@0.2.0-alpha.917
  - @brains/image@0.2.0-alpha.917
  - @brains/recurring-checks@0.2.0-alpha.917
  - @brains/utils@0.2.0-alpha.917
  - @brains/runtime-state@0.2.0-alpha.917
  - @brains/scheduler@0.2.0-alpha.917

## 0.2.0-alpha.916

### Patch Changes

- Updated dependencies [[`db7735f`](https://github.com/rizom-ai/brains/commit/db7735f58704c5b911775c6e31f5799203036fdf)]:
  - @brains/contracts@0.2.0-alpha.916
  - @brains/atproto-contracts@0.2.0-alpha.916
  - @brains/operation-context@0.2.0-alpha.916
  - @brains/site-composition@0.2.0-alpha.916
  - @brains/http-host@0.2.0-alpha.916
  - @brains/plugins@0.2.0-alpha.916
  - @brains/templates@0.2.0-alpha.916
  - @brains/image@0.2.0-alpha.916
  - @brains/recurring-checks@0.2.0-alpha.916
  - @brains/utils@0.2.0-alpha.916
  - @brains/runtime-state@0.2.0-alpha.916
  - @brains/scheduler@0.2.0-alpha.916

## 0.2.0-alpha.915

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.915
  - @brains/contracts@0.2.0-alpha.915
  - @brains/image@0.2.0-alpha.915
  - @brains/operation-context@0.2.0-alpha.915
  - @brains/site-composition@0.2.0-alpha.915
  - @brains/utils@0.2.0-alpha.915
  - @brains/http-host@0.2.0-alpha.915
  - @brains/plugins@0.2.0-alpha.915
  - @brains/recurring-checks@0.2.0-alpha.915
  - @brains/runtime-state@0.2.0-alpha.915
  - @brains/scheduler@0.2.0-alpha.915
  - @brains/templates@0.2.0-alpha.915

## 0.2.0-alpha.914

### Patch Changes

- Updated dependencies [[`1afee20`](https://github.com/rizom-ai/brains/commit/1afee20a470570468962b7dc922215e0d53ee551)]:
  - @brains/site-composition@0.2.0-alpha.914
  - @brains/contracts@0.2.0-alpha.914
  - @brains/plugins@0.2.0-alpha.914
  - @brains/atproto-contracts@0.2.0-alpha.914
  - @brains/operation-context@0.2.0-alpha.914
  - @brains/http-host@0.2.0-alpha.914
  - @brains/templates@0.2.0-alpha.914
  - @brains/image@0.2.0-alpha.914
  - @brains/recurring-checks@0.2.0-alpha.914
  - @brains/utils@0.2.0-alpha.914
  - @brains/runtime-state@0.2.0-alpha.914
  - @brains/scheduler@0.2.0-alpha.914

## 0.2.0-alpha.913

### Patch Changes

- Updated dependencies [[`222bd53`](https://github.com/rizom-ai/brains/commit/222bd532d3b5cf4eb706b40d2382dab4af06da9f)]:
  - @brains/plugins@0.2.0-alpha.913
  - @brains/image@0.2.0-alpha.913
  - @brains/http-host@0.2.0-alpha.913
  - @brains/atproto-contracts@0.2.0-alpha.913
  - @brains/contracts@0.2.0-alpha.913
  - @brains/operation-context@0.2.0-alpha.913
  - @brains/site-composition@0.2.0-alpha.913
  - @brains/utils@0.2.0-alpha.913
  - @brains/recurring-checks@0.2.0-alpha.913
  - @brains/runtime-state@0.2.0-alpha.913
  - @brains/scheduler@0.2.0-alpha.913
  - @brains/templates@0.2.0-alpha.913

## 0.2.0-alpha.912

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.912
  - @brains/contracts@0.2.0-alpha.912
  - @brains/image@0.2.0-alpha.912
  - @brains/operation-context@0.2.0-alpha.912
  - @brains/site-composition@0.2.0-alpha.912
  - @brains/utils@0.2.0-alpha.912
  - @brains/http-host@0.2.0-alpha.912
  - @brains/plugins@0.2.0-alpha.912
  - @brains/recurring-checks@0.2.0-alpha.912
  - @brains/runtime-state@0.2.0-alpha.912
  - @brains/scheduler@0.2.0-alpha.912
  - @brains/templates@0.2.0-alpha.912

## 0.2.0-alpha.911

### Patch Changes

- Updated dependencies [[`7606608`](https://github.com/rizom-ai/brains/commit/76066082b68edb22bd50ec9c4d0441424247b8e2)]:
  - @brains/contracts@0.2.0-alpha.911
  - @brains/atproto-contracts@0.2.0-alpha.911
  - @brains/operation-context@0.2.0-alpha.911
  - @brains/site-composition@0.2.0-alpha.911
  - @brains/http-host@0.2.0-alpha.911
  - @brains/plugins@0.2.0-alpha.911
  - @brains/templates@0.2.0-alpha.911
  - @brains/image@0.2.0-alpha.911
  - @brains/recurring-checks@0.2.0-alpha.911
  - @brains/utils@0.2.0-alpha.911
  - @brains/runtime-state@0.2.0-alpha.911
  - @brains/scheduler@0.2.0-alpha.911

## 0.2.0-alpha.910

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.910
  - @brains/contracts@0.2.0-alpha.910
  - @brains/image@0.2.0-alpha.910
  - @brains/operation-context@0.2.0-alpha.910
  - @brains/site-composition@0.2.0-alpha.910
  - @brains/utils@0.2.0-alpha.910
  - @brains/http-host@0.2.0-alpha.910
  - @brains/plugins@0.2.0-alpha.910
  - @brains/recurring-checks@0.2.0-alpha.910
  - @brains/runtime-state@0.2.0-alpha.910
  - @brains/scheduler@0.2.0-alpha.910
  - @brains/templates@0.2.0-alpha.910

## 0.2.0-alpha.909

### Patch Changes

- Updated dependencies [[`ad7eec6`](https://github.com/rizom-ai/brains/commit/ad7eec601ed0f88066c6fa6cc128b4ebf87b0753)]:
  - @brains/contracts@0.2.0-alpha.909
  - @brains/plugins@0.2.0-alpha.909
  - @brains/atproto-contracts@0.2.0-alpha.909
  - @brains/operation-context@0.2.0-alpha.909
  - @brains/site-composition@0.2.0-alpha.909
  - @brains/http-host@0.2.0-alpha.909
  - @brains/templates@0.2.0-alpha.909
  - @brains/image@0.2.0-alpha.909
  - @brains/recurring-checks@0.2.0-alpha.909
  - @brains/utils@0.2.0-alpha.909
  - @brains/runtime-state@0.2.0-alpha.909
  - @brains/scheduler@0.2.0-alpha.909

## 0.2.0-alpha.908

### Patch Changes

- Updated dependencies [[`c267c1e`](https://github.com/rizom-ai/brains/commit/c267c1e8df267d8c8f2dc3e1df0913a8ebe2ad5d)]:
  - @brains/utils@0.2.0-alpha.908
  - @brains/contracts@0.2.0-alpha.908
  - @brains/site-composition@0.2.0-alpha.908
  - @brains/plugins@0.2.0-alpha.908
  - @brains/atproto-contracts@0.2.0-alpha.908
  - @brains/image@0.2.0-alpha.908
  - @brains/http-host@0.2.0-alpha.908
  - @brains/recurring-checks@0.2.0-alpha.908
  - @brains/runtime-state@0.2.0-alpha.908
  - @brains/scheduler@0.2.0-alpha.908
  - @brains/templates@0.2.0-alpha.908
  - @brains/operation-context@0.2.0-alpha.908

## 0.2.0-alpha.907

### Patch Changes

- Updated dependencies [[`ab81d6b`](https://github.com/rizom-ai/brains/commit/ab81d6bd3a4d7c85db86b630dbab5515925879cb)]:
  - @brains/plugins@0.2.0-alpha.907
  - @brains/image@0.2.0-alpha.907
  - @brains/http-host@0.2.0-alpha.907
  - @brains/atproto-contracts@0.2.0-alpha.907
  - @brains/contracts@0.2.0-alpha.907
  - @brains/operation-context@0.2.0-alpha.907
  - @brains/site-composition@0.2.0-alpha.907
  - @brains/utils@0.2.0-alpha.907
  - @brains/recurring-checks@0.2.0-alpha.907
  - @brains/runtime-state@0.2.0-alpha.907
  - @brains/scheduler@0.2.0-alpha.907
  - @brains/templates@0.2.0-alpha.907

## 0.2.0-alpha.906

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.906
  - @brains/contracts@0.2.0-alpha.906
  - @brains/image@0.2.0-alpha.906
  - @brains/operation-context@0.2.0-alpha.906
  - @brains/site-composition@0.2.0-alpha.906
  - @brains/utils@0.2.0-alpha.906
  - @brains/http-host@0.2.0-alpha.906
  - @brains/plugins@0.2.0-alpha.906
  - @brains/recurring-checks@0.2.0-alpha.906
  - @brains/runtime-state@0.2.0-alpha.906
  - @brains/scheduler@0.2.0-alpha.906
  - @brains/templates@0.2.0-alpha.906

## 0.2.0-alpha.905

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.905
  - @brains/contracts@0.2.0-alpha.905
  - @brains/image@0.2.0-alpha.905
  - @brains/operation-context@0.2.0-alpha.905
  - @brains/site-composition@0.2.0-alpha.905
  - @brains/utils@0.2.0-alpha.905
  - @brains/http-host@0.2.0-alpha.905
  - @brains/plugins@0.2.0-alpha.905
  - @brains/recurring-checks@0.2.0-alpha.905
  - @brains/runtime-state@0.2.0-alpha.905
  - @brains/scheduler@0.2.0-alpha.905
  - @brains/templates@0.2.0-alpha.905

## 0.2.0-alpha.904

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.904
  - @brains/contracts@0.2.0-alpha.904
  - @brains/image@0.2.0-alpha.904
  - @brains/operation-context@0.2.0-alpha.904
  - @brains/site-composition@0.2.0-alpha.904
  - @brains/utils@0.2.0-alpha.904
  - @brains/http-host@0.2.0-alpha.904
  - @brains/plugins@0.2.0-alpha.904
  - @brains/recurring-checks@0.2.0-alpha.904
  - @brains/runtime-state@0.2.0-alpha.904
  - @brains/scheduler@0.2.0-alpha.904
  - @brains/templates@0.2.0-alpha.904

## 0.2.0-alpha.903

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.903
  - @brains/contracts@0.2.0-alpha.903
  - @brains/image@0.2.0-alpha.903
  - @brains/operation-context@0.2.0-alpha.903
  - @brains/site-composition@0.2.0-alpha.903
  - @brains/utils@0.2.0-alpha.903
  - @brains/http-host@0.2.0-alpha.903
  - @brains/plugins@0.2.0-alpha.903
  - @brains/recurring-checks@0.2.0-alpha.903
  - @brains/runtime-state@0.2.0-alpha.903
  - @brains/scheduler@0.2.0-alpha.903
  - @brains/templates@0.2.0-alpha.903

## 0.2.0-alpha.902

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.902
  - @brains/contracts@0.2.0-alpha.902
  - @brains/image@0.2.0-alpha.902
  - @brains/operation-context@0.2.0-alpha.902
  - @brains/site-composition@0.2.0-alpha.902
  - @brains/utils@0.2.0-alpha.902
  - @brains/http-host@0.2.0-alpha.902
  - @brains/plugins@0.2.0-alpha.902
  - @brains/recurring-checks@0.2.0-alpha.902
  - @brains/runtime-state@0.2.0-alpha.902
  - @brains/scheduler@0.2.0-alpha.902
  - @brains/templates@0.2.0-alpha.902

## 0.2.0-alpha.901

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.901
  - @brains/contracts@0.2.0-alpha.901
  - @brains/image@0.2.0-alpha.901
  - @brains/operation-context@0.2.0-alpha.901
  - @brains/site-composition@0.2.0-alpha.901
  - @brains/utils@0.2.0-alpha.901
  - @brains/http-host@0.2.0-alpha.901
  - @brains/plugins@0.2.0-alpha.901
  - @brains/recurring-checks@0.2.0-alpha.901
  - @brains/runtime-state@0.2.0-alpha.901
  - @brains/scheduler@0.2.0-alpha.901
  - @brains/templates@0.2.0-alpha.901

## 0.2.0-alpha.900

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.900
  - @brains/contracts@0.2.0-alpha.900
  - @brains/image@0.2.0-alpha.900
  - @brains/operation-context@0.2.0-alpha.900
  - @brains/site-composition@0.2.0-alpha.900
  - @brains/utils@0.2.0-alpha.900
  - @brains/http-host@0.2.0-alpha.900
  - @brains/plugins@0.2.0-alpha.900
  - @brains/recurring-checks@0.2.0-alpha.900
  - @brains/runtime-state@0.2.0-alpha.900
  - @brains/scheduler@0.2.0-alpha.900
  - @brains/templates@0.2.0-alpha.900

## 0.2.0-alpha.899

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.899
  - @brains/contracts@0.2.0-alpha.899
  - @brains/image@0.2.0-alpha.899
  - @brains/operation-context@0.2.0-alpha.899
  - @brains/site-composition@0.2.0-alpha.899
  - @brains/utils@0.2.0-alpha.899
  - @brains/http-host@0.2.0-alpha.899
  - @brains/plugins@0.2.0-alpha.899
  - @brains/recurring-checks@0.2.0-alpha.899
  - @brains/runtime-state@0.2.0-alpha.899
  - @brains/scheduler@0.2.0-alpha.899
  - @brains/templates@0.2.0-alpha.899

## 0.2.0-alpha.898

### Patch Changes

- Updated dependencies [[`cf08c46`](https://github.com/rizom-ai/brains/commit/cf08c46051d6499bb3331d0b2ae4716079f8e0d4)]:
  - @brains/contracts@0.2.0-alpha.898
  - @brains/atproto-contracts@0.2.0-alpha.898
  - @brains/operation-context@0.2.0-alpha.898
  - @brains/site-composition@0.2.0-alpha.898
  - @brains/http-host@0.2.0-alpha.898
  - @brains/plugins@0.2.0-alpha.898
  - @brains/templates@0.2.0-alpha.898
  - @brains/image@0.2.0-alpha.898
  - @brains/recurring-checks@0.2.0-alpha.898
  - @brains/utils@0.2.0-alpha.898
  - @brains/runtime-state@0.2.0-alpha.898
  - @brains/scheduler@0.2.0-alpha.898

## 0.2.0-alpha.897

### Patch Changes

- [#1281](https://github.com/rizom-ai/brains/pull/1281) [`9eea980`](https://github.com/rizom-ai/brains/commit/9eea9806e435e286f42e4680210c97a4e86cc5a3) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The shell now encrypts the secrets a brain stores. It reads the deployment's key from `BRAIN_ENCRYPTION_KEY`, which replaces `ACCOUNT_SETTINGS_ENCRYPTION_KEY`; the old name is no longer read. For each purpose the shell derives a separate key, and it gives plugins a sealer for their purpose, never the key itself. Per-account plugin settings and the Matrix keys a brain holds now use these sealers. Matrix keys stored before this still open. A stored value that isn't sealed is refused. Account settings switch to the shared sealed format: none were stored in the fleet.
- Updated dependencies [[`9eea980`](https://github.com/rizom-ai/brains/commit/9eea9806e435e286f42e4680210c97a4e86cc5a3)]:
  - @brains/plugins@0.2.0-alpha.897
  - @brains/image@0.2.0-alpha.897
  - @brains/http-host@0.2.0-alpha.897
  - @brains/atproto-contracts@0.2.0-alpha.897
  - @brains/contracts@0.2.0-alpha.897
  - @brains/operation-context@0.2.0-alpha.897
  - @brains/site-composition@0.2.0-alpha.897
  - @brains/utils@0.2.0-alpha.897
  - @brains/recurring-checks@0.2.0-alpha.897
  - @brains/runtime-state@0.2.0-alpha.897
  - @brains/scheduler@0.2.0-alpha.897
  - @brains/templates@0.2.0-alpha.897

## 0.2.0-alpha.896

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.896
  - @brains/contracts@0.2.0-alpha.896
  - @brains/image@0.2.0-alpha.896
  - @brains/operation-context@0.2.0-alpha.896
  - @brains/site-composition@0.2.0-alpha.896
  - @brains/utils@0.2.0-alpha.896
  - @brains/http-host@0.2.0-alpha.896
  - @brains/plugins@0.2.0-alpha.896
  - @brains/recurring-checks@0.2.0-alpha.896
  - @brains/runtime-state@0.2.0-alpha.896
  - @brains/scheduler@0.2.0-alpha.896
  - @brains/templates@0.2.0-alpha.896

## 0.2.0-alpha.895

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.895
  - @brains/contracts@0.2.0-alpha.895
  - @brains/image@0.2.0-alpha.895
  - @brains/operation-context@0.2.0-alpha.895
  - @brains/site-composition@0.2.0-alpha.895
  - @brains/utils@0.2.0-alpha.895
  - @brains/http-host@0.2.0-alpha.895
  - @brains/plugins@0.2.0-alpha.895
  - @brains/recurring-checks@0.2.0-alpha.895
  - @brains/runtime-state@0.2.0-alpha.895
  - @brains/scheduler@0.2.0-alpha.895
  - @brains/templates@0.2.0-alpha.895

## 0.2.0-alpha.894

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.894
  - @brains/contracts@0.2.0-alpha.894
  - @brains/image@0.2.0-alpha.894
  - @brains/operation-context@0.2.0-alpha.894
  - @brains/site-composition@0.2.0-alpha.894
  - @brains/utils@0.2.0-alpha.894
  - @brains/http-host@0.2.0-alpha.894
  - @brains/plugins@0.2.0-alpha.894
  - @brains/recurring-checks@0.2.0-alpha.894
  - @brains/runtime-state@0.2.0-alpha.894
  - @brains/scheduler@0.2.0-alpha.894
  - @brains/templates@0.2.0-alpha.894

## 0.2.0-alpha.893

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.893
  - @brains/contracts@0.2.0-alpha.893
  - @brains/image@0.2.0-alpha.893
  - @brains/operation-context@0.2.0-alpha.893
  - @brains/site-composition@0.2.0-alpha.893
  - @brains/utils@0.2.0-alpha.893
  - @brains/http-host@0.2.0-alpha.893
  - @brains/plugins@0.2.0-alpha.893
  - @brains/recurring-checks@0.2.0-alpha.893
  - @brains/runtime-state@0.2.0-alpha.893
  - @brains/scheduler@0.2.0-alpha.893
  - @brains/templates@0.2.0-alpha.893

## 0.2.0-alpha.892

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.892
  - @brains/contracts@0.2.0-alpha.892
  - @brains/image@0.2.0-alpha.892
  - @brains/operation-context@0.2.0-alpha.892
  - @brains/site-composition@0.2.0-alpha.892
  - @brains/utils@0.2.0-alpha.892
  - @brains/http-host@0.2.0-alpha.892
  - @brains/plugins@0.2.0-alpha.892
  - @brains/recurring-checks@0.2.0-alpha.892
  - @brains/runtime-state@0.2.0-alpha.892
  - @brains/scheduler@0.2.0-alpha.892
  - @brains/templates@0.2.0-alpha.892

## 0.2.0-alpha.891

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.891
  - @brains/contracts@0.2.0-alpha.891
  - @brains/image@0.2.0-alpha.891
  - @brains/operation-context@0.2.0-alpha.891
  - @brains/site-composition@0.2.0-alpha.891
  - @brains/utils@0.2.0-alpha.891
  - @brains/http-host@0.2.0-alpha.891
  - @brains/plugins@0.2.0-alpha.891
  - @brains/recurring-checks@0.2.0-alpha.891
  - @brains/runtime-state@0.2.0-alpha.891
  - @brains/scheduler@0.2.0-alpha.891
  - @brains/templates@0.2.0-alpha.891

## 0.2.0-alpha.890

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.890
  - @brains/contracts@0.2.0-alpha.890
  - @brains/image@0.2.0-alpha.890
  - @brains/operation-context@0.2.0-alpha.890
  - @brains/site-composition@0.2.0-alpha.890
  - @brains/utils@0.2.0-alpha.890
  - @brains/http-host@0.2.0-alpha.890
  - @brains/plugins@0.2.0-alpha.890
  - @brains/recurring-checks@0.2.0-alpha.890
  - @brains/runtime-state@0.2.0-alpha.890
  - @brains/scheduler@0.2.0-alpha.890
  - @brains/templates@0.2.0-alpha.890

## 0.2.0-alpha.889

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.889
  - @brains/contracts@0.2.0-alpha.889
  - @brains/image@0.2.0-alpha.889
  - @brains/operation-context@0.2.0-alpha.889
  - @brains/site-composition@0.2.0-alpha.889
  - @brains/utils@0.2.0-alpha.889
  - @brains/http-host@0.2.0-alpha.889
  - @brains/plugins@0.2.0-alpha.889
  - @brains/recurring-checks@0.2.0-alpha.889
  - @brains/runtime-state@0.2.0-alpha.889
  - @brains/scheduler@0.2.0-alpha.889
  - @brains/templates@0.2.0-alpha.889

## 0.2.0-alpha.888

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.888
  - @brains/contracts@0.2.0-alpha.888
  - @brains/image@0.2.0-alpha.888
  - @brains/operation-context@0.2.0-alpha.888
  - @brains/site-composition@0.2.0-alpha.888
  - @brains/utils@0.2.0-alpha.888
  - @brains/http-host@0.2.0-alpha.888
  - @brains/plugins@0.2.0-alpha.888
  - @brains/recurring-checks@0.2.0-alpha.888
  - @brains/runtime-state@0.2.0-alpha.888
  - @brains/scheduler@0.2.0-alpha.888
  - @brains/templates@0.2.0-alpha.888

## 0.2.0-alpha.887

### Patch Changes

- Updated dependencies [[`59d822e`](https://github.com/rizom-ai/brains/commit/59d822e80f82fdedf64ffbd6a38c91632d2e4011)]:
  - @brains/plugins@0.2.0-alpha.887
  - @brains/image@0.2.0-alpha.887
  - @brains/http-host@0.2.0-alpha.887
  - @brains/atproto-contracts@0.2.0-alpha.887
  - @brains/contracts@0.2.0-alpha.887
  - @brains/operation-context@0.2.0-alpha.887
  - @brains/site-composition@0.2.0-alpha.887
  - @brains/utils@0.2.0-alpha.887
  - @brains/recurring-checks@0.2.0-alpha.887
  - @brains/runtime-state@0.2.0-alpha.887
  - @brains/scheduler@0.2.0-alpha.887
  - @brains/templates@0.2.0-alpha.887

## 0.2.0-alpha.886

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.886
  - @brains/contracts@0.2.0-alpha.886
  - @brains/image@0.2.0-alpha.886
  - @brains/operation-context@0.2.0-alpha.886
  - @brains/site-composition@0.2.0-alpha.886
  - @brains/utils@0.2.0-alpha.886
  - @brains/http-host@0.2.0-alpha.886
  - @brains/plugins@0.2.0-alpha.886
  - @brains/recurring-checks@0.2.0-alpha.886
  - @brains/runtime-state@0.2.0-alpha.886
  - @brains/scheduler@0.2.0-alpha.886
  - @brains/templates@0.2.0-alpha.886

## 0.2.0-alpha.885

### Patch Changes

- Updated dependencies [[`fa887ff`](https://github.com/rizom-ai/brains/commit/fa887ff3af9052cd4d6f7d5ff1803b1be93ad9e1)]:
  - @brains/contracts@0.2.0-alpha.885
  - @brains/atproto-contracts@0.2.0-alpha.885
  - @brains/operation-context@0.2.0-alpha.885
  - @brains/site-composition@0.2.0-alpha.885
  - @brains/http-host@0.2.0-alpha.885
  - @brains/plugins@0.2.0-alpha.885
  - @brains/templates@0.2.0-alpha.885
  - @brains/image@0.2.0-alpha.885
  - @brains/recurring-checks@0.2.0-alpha.885
  - @brains/utils@0.2.0-alpha.885
  - @brains/runtime-state@0.2.0-alpha.885
  - @brains/scheduler@0.2.0-alpha.885

## 0.2.0-alpha.884

### Patch Changes

- Updated dependencies [[`a147aaf`](https://github.com/rizom-ai/brains/commit/a147aafb11ad32ec8bfa53fd8e1845bac803aefd)]:
  - @brains/contracts@0.2.0-alpha.884
  - @brains/atproto-contracts@0.2.0-alpha.884
  - @brains/operation-context@0.2.0-alpha.884
  - @brains/site-composition@0.2.0-alpha.884
  - @brains/http-host@0.2.0-alpha.884
  - @brains/plugins@0.2.0-alpha.884
  - @brains/templates@0.2.0-alpha.884
  - @brains/image@0.2.0-alpha.884
  - @brains/recurring-checks@0.2.0-alpha.884
  - @brains/utils@0.2.0-alpha.884
  - @brains/runtime-state@0.2.0-alpha.884
  - @brains/scheduler@0.2.0-alpha.884

## 0.2.0-alpha.883

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.883
  - @brains/contracts@0.2.0-alpha.883
  - @brains/image@0.2.0-alpha.883
  - @brains/operation-context@0.2.0-alpha.883
  - @brains/site-composition@0.2.0-alpha.883
  - @brains/utils@0.2.0-alpha.883
  - @brains/http-host@0.2.0-alpha.883
  - @brains/plugins@0.2.0-alpha.883
  - @brains/recurring-checks@0.2.0-alpha.883
  - @brains/runtime-state@0.2.0-alpha.883
  - @brains/scheduler@0.2.0-alpha.883
  - @brains/templates@0.2.0-alpha.883

## 0.2.0-alpha.882

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.882
  - @brains/contracts@0.2.0-alpha.882
  - @brains/image@0.2.0-alpha.882
  - @brains/operation-context@0.2.0-alpha.882
  - @brains/site-composition@0.2.0-alpha.882
  - @brains/utils@0.2.0-alpha.882
  - @brains/http-host@0.2.0-alpha.882
  - @brains/plugins@0.2.0-alpha.882
  - @brains/recurring-checks@0.2.0-alpha.882
  - @brains/runtime-state@0.2.0-alpha.882
  - @brains/scheduler@0.2.0-alpha.882
  - @brains/templates@0.2.0-alpha.882

## 0.2.0-alpha.881

### Patch Changes

- Updated dependencies [[`f567749`](https://github.com/rizom-ai/brains/commit/f567749b865fc1c1d6b91274b039e24cac15e704)]:
  - @brains/contracts@0.2.0-alpha.881
  - @brains/atproto-contracts@0.2.0-alpha.881
  - @brains/operation-context@0.2.0-alpha.881
  - @brains/site-composition@0.2.0-alpha.881
  - @brains/http-host@0.2.0-alpha.881
  - @brains/plugins@0.2.0-alpha.881
  - @brains/templates@0.2.0-alpha.881
  - @brains/image@0.2.0-alpha.881
  - @brains/recurring-checks@0.2.0-alpha.881
  - @brains/utils@0.2.0-alpha.881
  - @brains/runtime-state@0.2.0-alpha.881
  - @brains/scheduler@0.2.0-alpha.881

## 0.2.0-alpha.880

### Patch Changes

- Updated dependencies [[`39e18a1`](https://github.com/rizom-ai/brains/commit/39e18a11d87bb343645f7112684561335d64e5af)]:
  - @brains/contracts@0.2.0-alpha.880
  - @brains/atproto-contracts@0.2.0-alpha.880
  - @brains/operation-context@0.2.0-alpha.880
  - @brains/site-composition@0.2.0-alpha.880
  - @brains/http-host@0.2.0-alpha.880
  - @brains/plugins@0.2.0-alpha.880
  - @brains/templates@0.2.0-alpha.880
  - @brains/image@0.2.0-alpha.880
  - @brains/recurring-checks@0.2.0-alpha.880
  - @brains/utils@0.2.0-alpha.880
  - @brains/runtime-state@0.2.0-alpha.880
  - @brains/scheduler@0.2.0-alpha.880

## 0.2.0-alpha.879

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.879
  - @brains/contracts@0.2.0-alpha.879
  - @brains/image@0.2.0-alpha.879
  - @brains/operation-context@0.2.0-alpha.879
  - @brains/site-composition@0.2.0-alpha.879
  - @brains/utils@0.2.0-alpha.879
  - @brains/http-host@0.2.0-alpha.879
  - @brains/plugins@0.2.0-alpha.879
  - @brains/recurring-checks@0.2.0-alpha.879
  - @brains/runtime-state@0.2.0-alpha.879
  - @brains/scheduler@0.2.0-alpha.879
  - @brains/templates@0.2.0-alpha.879

## 0.2.0-alpha.878

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.878
  - @brains/contracts@0.2.0-alpha.878
  - @brains/image@0.2.0-alpha.878
  - @brains/operation-context@0.2.0-alpha.878
  - @brains/site-composition@0.2.0-alpha.878
  - @brains/utils@0.2.0-alpha.878
  - @brains/http-host@0.2.0-alpha.878
  - @brains/plugins@0.2.0-alpha.878
  - @brains/recurring-checks@0.2.0-alpha.878
  - @brains/runtime-state@0.2.0-alpha.878
  - @brains/scheduler@0.2.0-alpha.878
  - @brains/templates@0.2.0-alpha.878

## 0.2.0-alpha.877

### Patch Changes

- Updated dependencies [[`79f87e8`](https://github.com/rizom-ai/brains/commit/79f87e8cadb05f65ca1f565784ace8ce0c0d48ac)]:
  - @brains/plugins@0.2.0-alpha.877
  - @brains/image@0.2.0-alpha.877
  - @brains/http-host@0.2.0-alpha.877
  - @brains/atproto-contracts@0.2.0-alpha.877
  - @brains/contracts@0.2.0-alpha.877
  - @brains/operation-context@0.2.0-alpha.877
  - @brains/site-composition@0.2.0-alpha.877
  - @brains/utils@0.2.0-alpha.877
  - @brains/recurring-checks@0.2.0-alpha.877
  - @brains/runtime-state@0.2.0-alpha.877
  - @brains/scheduler@0.2.0-alpha.877
  - @brains/templates@0.2.0-alpha.877

## 0.2.0-alpha.876

### Patch Changes

- Updated dependencies [[`c7f3521`](https://github.com/rizom-ai/brains/commit/c7f35218c1b541ca195fccf3aff7d3ad3baeaa64)]:
  - @brains/plugins@0.2.0-alpha.876
  - @brains/image@0.2.0-alpha.876
  - @brains/http-host@0.2.0-alpha.876
  - @brains/atproto-contracts@0.2.0-alpha.876
  - @brains/contracts@0.2.0-alpha.876
  - @brains/operation-context@0.2.0-alpha.876
  - @brains/site-composition@0.2.0-alpha.876
  - @brains/utils@0.2.0-alpha.876
  - @brains/recurring-checks@0.2.0-alpha.876
  - @brains/runtime-state@0.2.0-alpha.876
  - @brains/scheduler@0.2.0-alpha.876
  - @brains/templates@0.2.0-alpha.876

## 0.2.0-alpha.875

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.875
  - @brains/contracts@0.2.0-alpha.875
  - @brains/image@0.2.0-alpha.875
  - @brains/operation-context@0.2.0-alpha.875
  - @brains/site-composition@0.2.0-alpha.875
  - @brains/utils@0.2.0-alpha.875
  - @brains/http-host@0.2.0-alpha.875
  - @brains/plugins@0.2.0-alpha.875
  - @brains/recurring-checks@0.2.0-alpha.875
  - @brains/runtime-state@0.2.0-alpha.875
  - @brains/scheduler@0.2.0-alpha.875
  - @brains/templates@0.2.0-alpha.875

## 0.2.0-alpha.874

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.874
  - @brains/contracts@0.2.0-alpha.874
  - @brains/image@0.2.0-alpha.874
  - @brains/operation-context@0.2.0-alpha.874
  - @brains/site-composition@0.2.0-alpha.874
  - @brains/utils@0.2.0-alpha.874
  - @brains/http-host@0.2.0-alpha.874
  - @brains/plugins@0.2.0-alpha.874
  - @brains/recurring-checks@0.2.0-alpha.874
  - @brains/runtime-state@0.2.0-alpha.874
  - @brains/scheduler@0.2.0-alpha.874
  - @brains/templates@0.2.0-alpha.874

## 0.2.0-alpha.873

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.873
  - @brains/contracts@0.2.0-alpha.873
  - @brains/image@0.2.0-alpha.873
  - @brains/operation-context@0.2.0-alpha.873
  - @brains/site-composition@0.2.0-alpha.873
  - @brains/utils@0.2.0-alpha.873
  - @brains/http-host@0.2.0-alpha.873
  - @brains/plugins@0.2.0-alpha.873
  - @brains/recurring-checks@0.2.0-alpha.873
  - @brains/runtime-state@0.2.0-alpha.873
  - @brains/scheduler@0.2.0-alpha.873
  - @brains/templates@0.2.0-alpha.873

## 0.2.0-alpha.872

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.872
  - @brains/contracts@0.2.0-alpha.872
  - @brains/image@0.2.0-alpha.872
  - @brains/operation-context@0.2.0-alpha.872
  - @brains/site-composition@0.2.0-alpha.872
  - @brains/utils@0.2.0-alpha.872
  - @brains/http-host@0.2.0-alpha.872
  - @brains/plugins@0.2.0-alpha.872
  - @brains/recurring-checks@0.2.0-alpha.872
  - @brains/runtime-state@0.2.0-alpha.872
  - @brains/scheduler@0.2.0-alpha.872
  - @brains/templates@0.2.0-alpha.872

## 0.2.0-alpha.871

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.871
  - @brains/contracts@0.2.0-alpha.871
  - @brains/image@0.2.0-alpha.871
  - @brains/operation-context@0.2.0-alpha.871
  - @brains/site-composition@0.2.0-alpha.871
  - @brains/utils@0.2.0-alpha.871
  - @brains/http-host@0.2.0-alpha.871
  - @brains/plugins@0.2.0-alpha.871
  - @brains/recurring-checks@0.2.0-alpha.871
  - @brains/runtime-state@0.2.0-alpha.871
  - @brains/scheduler@0.2.0-alpha.871
  - @brains/templates@0.2.0-alpha.871

## 0.2.0-alpha.870

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.870
  - @brains/contracts@0.2.0-alpha.870
  - @brains/image@0.2.0-alpha.870
  - @brains/operation-context@0.2.0-alpha.870
  - @brains/site-composition@0.2.0-alpha.870
  - @brains/utils@0.2.0-alpha.870
  - @brains/http-host@0.2.0-alpha.870
  - @brains/plugins@0.2.0-alpha.870
  - @brains/recurring-checks@0.2.0-alpha.870
  - @brains/runtime-state@0.2.0-alpha.870
  - @brains/scheduler@0.2.0-alpha.870
  - @brains/templates@0.2.0-alpha.870

## 0.2.0-alpha.869

### Patch Changes

- Updated dependencies [[`22db4dc`](https://github.com/rizom-ai/brains/commit/22db4dc0b507720924d040aa9184144678c57d76)]:
  - @brains/plugins@0.2.0-alpha.869
  - @brains/image@0.2.0-alpha.869
  - @brains/http-host@0.2.0-alpha.869
  - @brains/atproto-contracts@0.2.0-alpha.869
  - @brains/contracts@0.2.0-alpha.869
  - @brains/operation-context@0.2.0-alpha.869
  - @brains/site-composition@0.2.0-alpha.869
  - @brains/utils@0.2.0-alpha.869
  - @brains/recurring-checks@0.2.0-alpha.869
  - @brains/runtime-state@0.2.0-alpha.869
  - @brains/scheduler@0.2.0-alpha.869
  - @brains/templates@0.2.0-alpha.869

## 0.2.0-alpha.868

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.868
  - @brains/contracts@0.2.0-alpha.868
  - @brains/image@0.2.0-alpha.868
  - @brains/operation-context@0.2.0-alpha.868
  - @brains/site-composition@0.2.0-alpha.868
  - @brains/utils@0.2.0-alpha.868
  - @brains/http-host@0.2.0-alpha.868
  - @brains/plugins@0.2.0-alpha.868
  - @brains/recurring-checks@0.2.0-alpha.868
  - @brains/runtime-state@0.2.0-alpha.868
  - @brains/scheduler@0.2.0-alpha.868
  - @brains/templates@0.2.0-alpha.868

## 0.2.0-alpha.867

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.867
  - @brains/contracts@0.2.0-alpha.867
  - @brains/image@0.2.0-alpha.867
  - @brains/operation-context@0.2.0-alpha.867
  - @brains/site-composition@0.2.0-alpha.867
  - @brains/utils@0.2.0-alpha.867
  - @brains/http-host@0.2.0-alpha.867
  - @brains/plugins@0.2.0-alpha.867
  - @brains/recurring-checks@0.2.0-alpha.867
  - @brains/runtime-state@0.2.0-alpha.867
  - @brains/scheduler@0.2.0-alpha.867
  - @brains/templates@0.2.0-alpha.867

## 0.2.0-alpha.866

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.866
  - @brains/contracts@0.2.0-alpha.866
  - @brains/image@0.2.0-alpha.866
  - @brains/operation-context@0.2.0-alpha.866
  - @brains/site-composition@0.2.0-alpha.866
  - @brains/utils@0.2.0-alpha.866
  - @brains/http-host@0.2.0-alpha.866
  - @brains/plugins@0.2.0-alpha.866
  - @brains/recurring-checks@0.2.0-alpha.866
  - @brains/runtime-state@0.2.0-alpha.866
  - @brains/scheduler@0.2.0-alpha.866
  - @brains/templates@0.2.0-alpha.866

## 0.2.0-alpha.865

### Patch Changes

- [#1217](https://github.com/rizom-ai/brains/pull/1217) [`0a55afd`](https://github.com/rizom-ai/brains/commit/0a55afd3c06fdfb8ef665d88d67ce1f24e024230) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `system_convert-links` sees every entry its admin caller may see. It listed entries without a scope, which the entity service reads as public only, so on a team brain it found none of the links that sit in team-only notes and reported nothing to convert.
- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.865
  - @brains/contracts@0.2.0-alpha.865
  - @brains/image@0.2.0-alpha.865
  - @brains/operation-context@0.2.0-alpha.865
  - @brains/site-composition@0.2.0-alpha.865
  - @brains/utils@0.2.0-alpha.865
  - @brains/http-host@0.2.0-alpha.865
  - @brains/plugins@0.2.0-alpha.865
  - @brains/recurring-checks@0.2.0-alpha.865
  - @brains/runtime-state@0.2.0-alpha.865
  - @brains/scheduler@0.2.0-alpha.865
  - @brains/templates@0.2.0-alpha.865

## 0.2.0-alpha.864

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.864
  - @brains/contracts@0.2.0-alpha.864
  - @brains/image@0.2.0-alpha.864
  - @brains/operation-context@0.2.0-alpha.864
  - @brains/site-composition@0.2.0-alpha.864
  - @brains/utils@0.2.0-alpha.864
  - @brains/http-host@0.2.0-alpha.864
  - @brains/plugins@0.2.0-alpha.864
  - @brains/recurring-checks@0.2.0-alpha.864
  - @brains/runtime-state@0.2.0-alpha.864
  - @brains/scheduler@0.2.0-alpha.864
  - @brains/templates@0.2.0-alpha.864

## 0.2.0-alpha.863

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.863
  - @brains/contracts@0.2.0-alpha.863
  - @brains/image@0.2.0-alpha.863
  - @brains/operation-context@0.2.0-alpha.863
  - @brains/site-composition@0.2.0-alpha.863
  - @brains/utils@0.2.0-alpha.863
  - @brains/http-host@0.2.0-alpha.863
  - @brains/plugins@0.2.0-alpha.863
  - @brains/recurring-checks@0.2.0-alpha.863
  - @brains/runtime-state@0.2.0-alpha.863
  - @brains/scheduler@0.2.0-alpha.863
  - @brains/templates@0.2.0-alpha.863

## 0.2.0-alpha.862

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.862
  - @brains/contracts@0.2.0-alpha.862
  - @brains/image@0.2.0-alpha.862
  - @brains/operation-context@0.2.0-alpha.862
  - @brains/site-composition@0.2.0-alpha.862
  - @brains/utils@0.2.0-alpha.862
  - @brains/http-host@0.2.0-alpha.862
  - @brains/plugins@0.2.0-alpha.862
  - @brains/recurring-checks@0.2.0-alpha.862
  - @brains/runtime-state@0.2.0-alpha.862
  - @brains/scheduler@0.2.0-alpha.862
  - @brains/templates@0.2.0-alpha.862

## 0.2.0-alpha.861

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.861
  - @brains/contracts@0.2.0-alpha.861
  - @brains/image@0.2.0-alpha.861
  - @brains/operation-context@0.2.0-alpha.861
  - @brains/site-composition@0.2.0-alpha.861
  - @brains/utils@0.2.0-alpha.861
  - @brains/http-host@0.2.0-alpha.861
  - @brains/plugins@0.2.0-alpha.861
  - @brains/recurring-checks@0.2.0-alpha.861
  - @brains/runtime-state@0.2.0-alpha.861
  - @brains/scheduler@0.2.0-alpha.861
  - @brains/templates@0.2.0-alpha.861

## 0.2.0-alpha.860

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.860
  - @brains/image@0.2.0-alpha.860
  - @brains/http-host@0.2.0-alpha.860
  - @brains/atproto-contracts@0.2.0-alpha.860
  - @brains/contracts@0.2.0-alpha.860
  - @brains/operation-context@0.2.0-alpha.860
  - @brains/site-composition@0.2.0-alpha.860
  - @brains/utils@0.2.0-alpha.860
  - @brains/recurring-checks@0.2.0-alpha.860
  - @brains/runtime-state@0.2.0-alpha.860
  - @brains/scheduler@0.2.0-alpha.860
  - @brains/templates@0.2.0-alpha.860

## 0.2.0-alpha.859

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.859
  - @brains/contracts@0.2.0-alpha.859
  - @brains/image@0.2.0-alpha.859
  - @brains/operation-context@0.2.0-alpha.859
  - @brains/site-composition@0.2.0-alpha.859
  - @brains/utils@0.2.0-alpha.859
  - @brains/http-host@0.2.0-alpha.859
  - @brains/plugins@0.2.0-alpha.859
  - @brains/recurring-checks@0.2.0-alpha.859
  - @brains/runtime-state@0.2.0-alpha.859
  - @brains/scheduler@0.2.0-alpha.859
  - @brains/templates@0.2.0-alpha.859

## 0.2.0-alpha.858

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.858
  - @brains/contracts@0.2.0-alpha.858
  - @brains/image@0.2.0-alpha.858
  - @brains/operation-context@0.2.0-alpha.858
  - @brains/site-composition@0.2.0-alpha.858
  - @brains/utils@0.2.0-alpha.858
  - @brains/http-host@0.2.0-alpha.858
  - @brains/plugins@0.2.0-alpha.858
  - @brains/recurring-checks@0.2.0-alpha.858
  - @brains/runtime-state@0.2.0-alpha.858
  - @brains/scheduler@0.2.0-alpha.858
  - @brains/templates@0.2.0-alpha.858

## 0.2.0-alpha.857

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.857
  - @brains/contracts@0.2.0-alpha.857
  - @brains/image@0.2.0-alpha.857
  - @brains/operation-context@0.2.0-alpha.857
  - @brains/site-composition@0.2.0-alpha.857
  - @brains/utils@0.2.0-alpha.857
  - @brains/http-host@0.2.0-alpha.857
  - @brains/plugins@0.2.0-alpha.857
  - @brains/recurring-checks@0.2.0-alpha.857
  - @brains/runtime-state@0.2.0-alpha.857
  - @brains/scheduler@0.2.0-alpha.857
  - @brains/templates@0.2.0-alpha.857

## 0.2.0-alpha.856

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.856
  - @brains/contracts@0.2.0-alpha.856
  - @brains/image@0.2.0-alpha.856
  - @brains/operation-context@0.2.0-alpha.856
  - @brains/site-composition@0.2.0-alpha.856
  - @brains/utils@0.2.0-alpha.856
  - @brains/http-host@0.2.0-alpha.856
  - @brains/plugins@0.2.0-alpha.856
  - @brains/recurring-checks@0.2.0-alpha.856
  - @brains/runtime-state@0.2.0-alpha.856
  - @brains/scheduler@0.2.0-alpha.856
  - @brains/templates@0.2.0-alpha.856

## 0.2.0-alpha.855

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.855
  - @brains/contracts@0.2.0-alpha.855
  - @brains/image@0.2.0-alpha.855
  - @brains/operation-context@0.2.0-alpha.855
  - @brains/site-composition@0.2.0-alpha.855
  - @brains/utils@0.2.0-alpha.855
  - @brains/http-host@0.2.0-alpha.855
  - @brains/plugins@0.2.0-alpha.855
  - @brains/recurring-checks@0.2.0-alpha.855
  - @brains/runtime-state@0.2.0-alpha.855
  - @brains/scheduler@0.2.0-alpha.855
  - @brains/templates@0.2.0-alpha.855

## 0.2.0-alpha.854

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.854
  - @brains/contracts@0.2.0-alpha.854
  - @brains/image@0.2.0-alpha.854
  - @brains/operation-context@0.2.0-alpha.854
  - @brains/site-composition@0.2.0-alpha.854
  - @brains/utils@0.2.0-alpha.854
  - @brains/http-host@0.2.0-alpha.854
  - @brains/plugins@0.2.0-alpha.854
  - @brains/recurring-checks@0.2.0-alpha.854
  - @brains/runtime-state@0.2.0-alpha.854
  - @brains/scheduler@0.2.0-alpha.854
  - @brains/templates@0.2.0-alpha.854

## 0.2.0-alpha.853

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.853
  - @brains/contracts@0.2.0-alpha.853
  - @brains/image@0.2.0-alpha.853
  - @brains/operation-context@0.2.0-alpha.853
  - @brains/site-composition@0.2.0-alpha.853
  - @brains/utils@0.2.0-alpha.853
  - @brains/http-host@0.2.0-alpha.853
  - @brains/plugins@0.2.0-alpha.853
  - @brains/recurring-checks@0.2.0-alpha.853
  - @brains/runtime-state@0.2.0-alpha.853
  - @brains/scheduler@0.2.0-alpha.853
  - @brains/templates@0.2.0-alpha.853

## 0.2.0-alpha.852

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.852
  - @brains/contracts@0.2.0-alpha.852
  - @brains/image@0.2.0-alpha.852
  - @brains/operation-context@0.2.0-alpha.852
  - @brains/site-composition@0.2.0-alpha.852
  - @brains/utils@0.2.0-alpha.852
  - @brains/http-host@0.2.0-alpha.852
  - @brains/plugins@0.2.0-alpha.852
  - @brains/recurring-checks@0.2.0-alpha.852
  - @brains/runtime-state@0.2.0-alpha.852
  - @brains/scheduler@0.2.0-alpha.852
  - @brains/templates@0.2.0-alpha.852

## 0.2.0-alpha.851

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.851
  - @brains/contracts@0.2.0-alpha.851
  - @brains/image@0.2.0-alpha.851
  - @brains/operation-context@0.2.0-alpha.851
  - @brains/site-composition@0.2.0-alpha.851
  - @brains/utils@0.2.0-alpha.851
  - @brains/http-host@0.2.0-alpha.851
  - @brains/plugins@0.2.0-alpha.851
  - @brains/recurring-checks@0.2.0-alpha.851
  - @brains/runtime-state@0.2.0-alpha.851
  - @brains/scheduler@0.2.0-alpha.851
  - @brains/templates@0.2.0-alpha.851

## 0.2.0-alpha.850

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.850
  - @brains/contracts@0.2.0-alpha.850
  - @brains/image@0.2.0-alpha.850
  - @brains/operation-context@0.2.0-alpha.850
  - @brains/site-composition@0.2.0-alpha.850
  - @brains/utils@0.2.0-alpha.850
  - @brains/http-host@0.2.0-alpha.850
  - @brains/plugins@0.2.0-alpha.850
  - @brains/recurring-checks@0.2.0-alpha.850
  - @brains/runtime-state@0.2.0-alpha.850
  - @brains/scheduler@0.2.0-alpha.850
  - @brains/templates@0.2.0-alpha.850

## 0.2.0-alpha.849

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.849
  - @brains/contracts@0.2.0-alpha.849
  - @brains/image@0.2.0-alpha.849
  - @brains/operation-context@0.2.0-alpha.849
  - @brains/site-composition@0.2.0-alpha.849
  - @brains/utils@0.2.0-alpha.849
  - @brains/http-host@0.2.0-alpha.849
  - @brains/plugins@0.2.0-alpha.849
  - @brains/recurring-checks@0.2.0-alpha.849
  - @brains/runtime-state@0.2.0-alpha.849
  - @brains/scheduler@0.2.0-alpha.849
  - @brains/templates@0.2.0-alpha.849

## 0.2.0-alpha.848

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.848
  - @brains/contracts@0.2.0-alpha.848
  - @brains/image@0.2.0-alpha.848
  - @brains/operation-context@0.2.0-alpha.848
  - @brains/site-composition@0.2.0-alpha.848
  - @brains/utils@0.2.0-alpha.848
  - @brains/http-host@0.2.0-alpha.848
  - @brains/plugins@0.2.0-alpha.848
  - @brains/recurring-checks@0.2.0-alpha.848
  - @brains/runtime-state@0.2.0-alpha.848
  - @brains/scheduler@0.2.0-alpha.848
  - @brains/templates@0.2.0-alpha.848

## 0.2.0-alpha.847

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.847
  - @brains/contracts@0.2.0-alpha.847
  - @brains/image@0.2.0-alpha.847
  - @brains/operation-context@0.2.0-alpha.847
  - @brains/site-composition@0.2.0-alpha.847
  - @brains/utils@0.2.0-alpha.847
  - @brains/http-host@0.2.0-alpha.847
  - @brains/plugins@0.2.0-alpha.847
  - @brains/recurring-checks@0.2.0-alpha.847
  - @brains/runtime-state@0.2.0-alpha.847
  - @brains/scheduler@0.2.0-alpha.847
  - @brains/templates@0.2.0-alpha.847

## 0.2.0-alpha.846

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.846
  - @brains/contracts@0.2.0-alpha.846
  - @brains/image@0.2.0-alpha.846
  - @brains/operation-context@0.2.0-alpha.846
  - @brains/site-composition@0.2.0-alpha.846
  - @brains/utils@0.2.0-alpha.846
  - @brains/http-host@0.2.0-alpha.846
  - @brains/plugins@0.2.0-alpha.846
  - @brains/recurring-checks@0.2.0-alpha.846
  - @brains/runtime-state@0.2.0-alpha.846
  - @brains/scheduler@0.2.0-alpha.846
  - @brains/templates@0.2.0-alpha.846

## 0.2.0-alpha.845

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.845
  - @brains/contracts@0.2.0-alpha.845
  - @brains/image@0.2.0-alpha.845
  - @brains/operation-context@0.2.0-alpha.845
  - @brains/site-composition@0.2.0-alpha.845
  - @brains/utils@0.2.0-alpha.845
  - @brains/http-host@0.2.0-alpha.845
  - @brains/plugins@0.2.0-alpha.845
  - @brains/recurring-checks@0.2.0-alpha.845
  - @brains/runtime-state@0.2.0-alpha.845
  - @brains/scheduler@0.2.0-alpha.845
  - @brains/templates@0.2.0-alpha.845

## 0.2.0-alpha.844

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.844
  - @brains/contracts@0.2.0-alpha.844
  - @brains/image@0.2.0-alpha.844
  - @brains/operation-context@0.2.0-alpha.844
  - @brains/site-composition@0.2.0-alpha.844
  - @brains/utils@0.2.0-alpha.844
  - @brains/http-host@0.2.0-alpha.844
  - @brains/plugins@0.2.0-alpha.844
  - @brains/recurring-checks@0.2.0-alpha.844
  - @brains/runtime-state@0.2.0-alpha.844
  - @brains/scheduler@0.2.0-alpha.844
  - @brains/templates@0.2.0-alpha.844

## 0.2.0-alpha.843

### Patch Changes

- Updated dependencies [[`19896e0`](https://github.com/rizom-ai/brains/commit/19896e02417d44a40fb954ad2a67ffa23493e95b)]:
  - @brains/contracts@0.2.0-alpha.843
  - @brains/atproto-contracts@0.2.0-alpha.843
  - @brains/operation-context@0.2.0-alpha.843
  - @brains/site-composition@0.2.0-alpha.843
  - @brains/http-host@0.2.0-alpha.843
  - @brains/plugins@0.2.0-alpha.843
  - @brains/templates@0.2.0-alpha.843
  - @brains/image@0.2.0-alpha.843
  - @brains/recurring-checks@0.2.0-alpha.843
  - @brains/utils@0.2.0-alpha.843
  - @brains/runtime-state@0.2.0-alpha.843
  - @brains/scheduler@0.2.0-alpha.843

## 0.2.0-alpha.842

### Minor Changes

- [#1161](https://github.com/rizom-ai/brains/pull/1161) [`9537af7`](https://github.com/rizom-ai/brains/commit/9537af7ec22a3dc90cb4d302982788bc9c625192) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `system_convert-links` writes a brain's links to entries in the one form, `[[type/id|words]]`. A short `[[id]]` gains its type, and a link without words gains the entry's title. The first call reports every change and every link it cannot place (no such entry, or an id several types share) and writes nothing. Only the confirmed call rewrites, and each entry only if it is unchanged since it was read. Admin only: an admin asks for it in chat, and its report comes as the confirmation.

### Patch Changes

- Updated dependencies [[`9537af7`](https://github.com/rizom-ai/brains/commit/9537af7ec22a3dc90cb4d302982788bc9c625192)]:
  - @brains/utils@0.2.0-alpha.842
  - @brains/atproto-contracts@0.2.0-alpha.842
  - @brains/contracts@0.2.0-alpha.842
  - @brains/image@0.2.0-alpha.842
  - @brains/site-composition@0.2.0-alpha.842
  - @brains/http-host@0.2.0-alpha.842
  - @brains/plugins@0.2.0-alpha.842
  - @brains/recurring-checks@0.2.0-alpha.842
  - @brains/runtime-state@0.2.0-alpha.842
  - @brains/scheduler@0.2.0-alpha.842
  - @brains/templates@0.2.0-alpha.842
  - @brains/operation-context@0.2.0-alpha.842

## 0.2.0-alpha.841

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.841
  - @brains/contracts@0.2.0-alpha.841
  - @brains/image@0.2.0-alpha.841
  - @brains/operation-context@0.2.0-alpha.841
  - @brains/site-composition@0.2.0-alpha.841
  - @brains/utils@0.2.0-alpha.841
  - @brains/http-host@0.2.0-alpha.841
  - @brains/plugins@0.2.0-alpha.841
  - @brains/recurring-checks@0.2.0-alpha.841
  - @brains/runtime-state@0.2.0-alpha.841
  - @brains/scheduler@0.2.0-alpha.841
  - @brains/templates@0.2.0-alpha.841

## 0.2.0-alpha.840

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.840
  - @brains/contracts@0.2.0-alpha.840
  - @brains/image@0.2.0-alpha.840
  - @brains/operation-context@0.2.0-alpha.840
  - @brains/site-composition@0.2.0-alpha.840
  - @brains/utils@0.2.0-alpha.840
  - @brains/http-host@0.2.0-alpha.840
  - @brains/plugins@0.2.0-alpha.840
  - @brains/recurring-checks@0.2.0-alpha.840
  - @brains/runtime-state@0.2.0-alpha.840
  - @brains/scheduler@0.2.0-alpha.840
  - @brains/templates@0.2.0-alpha.840

## 0.2.0-alpha.839

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.839
  - @brains/contracts@0.2.0-alpha.839
  - @brains/image@0.2.0-alpha.839
  - @brains/operation-context@0.2.0-alpha.839
  - @brains/site-composition@0.2.0-alpha.839
  - @brains/utils@0.2.0-alpha.839
  - @brains/http-host@0.2.0-alpha.839
  - @brains/plugins@0.2.0-alpha.839
  - @brains/recurring-checks@0.2.0-alpha.839
  - @brains/runtime-state@0.2.0-alpha.839
  - @brains/scheduler@0.2.0-alpha.839
  - @brains/templates@0.2.0-alpha.839

## 0.2.0-alpha.838

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.838
  - @brains/contracts@0.2.0-alpha.838
  - @brains/image@0.2.0-alpha.838
  - @brains/operation-context@0.2.0-alpha.838
  - @brains/site-composition@0.2.0-alpha.838
  - @brains/utils@0.2.0-alpha.838
  - @brains/http-host@0.2.0-alpha.838
  - @brains/plugins@0.2.0-alpha.838
  - @brains/recurring-checks@0.2.0-alpha.838
  - @brains/runtime-state@0.2.0-alpha.838
  - @brains/scheduler@0.2.0-alpha.838
  - @brains/templates@0.2.0-alpha.838

## 0.2.0-alpha.837

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.837
  - @brains/contracts@0.2.0-alpha.837
  - @brains/image@0.2.0-alpha.837
  - @brains/operation-context@0.2.0-alpha.837
  - @brains/site-composition@0.2.0-alpha.837
  - @brains/utils@0.2.0-alpha.837
  - @brains/http-host@0.2.0-alpha.837
  - @brains/plugins@0.2.0-alpha.837
  - @brains/recurring-checks@0.2.0-alpha.837
  - @brains/runtime-state@0.2.0-alpha.837
  - @brains/scheduler@0.2.0-alpha.837
  - @brains/templates@0.2.0-alpha.837

## 0.2.0-alpha.836

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.836
  - @brains/contracts@0.2.0-alpha.836
  - @brains/image@0.2.0-alpha.836
  - @brains/operation-context@0.2.0-alpha.836
  - @brains/site-composition@0.2.0-alpha.836
  - @brains/utils@0.2.0-alpha.836
  - @brains/http-host@0.2.0-alpha.836
  - @brains/plugins@0.2.0-alpha.836
  - @brains/recurring-checks@0.2.0-alpha.836
  - @brains/runtime-state@0.2.0-alpha.836
  - @brains/scheduler@0.2.0-alpha.836
  - @brains/templates@0.2.0-alpha.836

## 0.2.0-alpha.835

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.835
  - @brains/contracts@0.2.0-alpha.835
  - @brains/image@0.2.0-alpha.835
  - @brains/operation-context@0.2.0-alpha.835
  - @brains/site-composition@0.2.0-alpha.835
  - @brains/utils@0.2.0-alpha.835
  - @brains/http-host@0.2.0-alpha.835
  - @brains/plugins@0.2.0-alpha.835
  - @brains/recurring-checks@0.2.0-alpha.835
  - @brains/runtime-state@0.2.0-alpha.835
  - @brains/scheduler@0.2.0-alpha.835
  - @brains/templates@0.2.0-alpha.835

## 0.2.0-alpha.834

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.834
  - @brains/contracts@0.2.0-alpha.834
  - @brains/image@0.2.0-alpha.834
  - @brains/operation-context@0.2.0-alpha.834
  - @brains/site-composition@0.2.0-alpha.834
  - @brains/utils@0.2.0-alpha.834
  - @brains/http-host@0.2.0-alpha.834
  - @brains/plugins@0.2.0-alpha.834
  - @brains/recurring-checks@0.2.0-alpha.834
  - @brains/runtime-state@0.2.0-alpha.834
  - @brains/scheduler@0.2.0-alpha.834
  - @brains/templates@0.2.0-alpha.834

## 0.2.0-alpha.833

### Patch Changes

- [#1148](https://github.com/rizom-ai/brains/pull/1148) [`8832507`](https://github.com/rizom-ai/brains/commit/883250733a620b482699f495fda695bd4435855a) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A running brain uses about 270 MB less memory. The supervisor no longer loads the brain: it runs the migrations in a child that exits, then starts web and worker. Loading `brain.js` no longer evaluates every command and the whole canonical brain, so `brain --version` and every command but `start`'s app roles load a fraction of it.
- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.833
  - @brains/image@0.2.0-alpha.833
  - @brains/http-host@0.2.0-alpha.833
  - @brains/atproto-contracts@0.2.0-alpha.833
  - @brains/contracts@0.2.0-alpha.833
  - @brains/operation-context@0.2.0-alpha.833
  - @brains/site-composition@0.2.0-alpha.833
  - @brains/utils@0.2.0-alpha.833
  - @brains/recurring-checks@0.2.0-alpha.833
  - @brains/runtime-state@0.2.0-alpha.833
  - @brains/scheduler@0.2.0-alpha.833
  - @brains/templates@0.2.0-alpha.833

## 0.2.0-alpha.832

### Patch Changes

- Updated dependencies [[`6d12a5d`](https://github.com/rizom-ai/brains/commit/6d12a5d3938c48f47957e2f85ab8c4209e20c973)]:
  - @brains/contracts@0.2.0-alpha.832
  - @brains/plugins@0.2.0-alpha.832
  - @brains/atproto-contracts@0.2.0-alpha.832
  - @brains/operation-context@0.2.0-alpha.832
  - @brains/site-composition@0.2.0-alpha.832
  - @brains/http-host@0.2.0-alpha.832
  - @brains/templates@0.2.0-alpha.832
  - @brains/image@0.2.0-alpha.832
  - @brains/recurring-checks@0.2.0-alpha.832
  - @brains/utils@0.2.0-alpha.832
  - @brains/runtime-state@0.2.0-alpha.832
  - @brains/scheduler@0.2.0-alpha.832

## 0.2.0-alpha.831

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.831
  - @brains/contracts@0.2.0-alpha.831
  - @brains/image@0.2.0-alpha.831
  - @brains/operation-context@0.2.0-alpha.831
  - @brains/site-composition@0.2.0-alpha.831
  - @brains/utils@0.2.0-alpha.831
  - @brains/http-host@0.2.0-alpha.831
  - @brains/plugins@0.2.0-alpha.831
  - @brains/recurring-checks@0.2.0-alpha.831
  - @brains/runtime-state@0.2.0-alpha.831
  - @brains/scheduler@0.2.0-alpha.831
  - @brains/templates@0.2.0-alpha.831

## 0.2.0-alpha.830

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.830
  - @brains/contracts@0.2.0-alpha.830
  - @brains/image@0.2.0-alpha.830
  - @brains/operation-context@0.2.0-alpha.830
  - @brains/site-composition@0.2.0-alpha.830
  - @brains/utils@0.2.0-alpha.830
  - @brains/http-host@0.2.0-alpha.830
  - @brains/plugins@0.2.0-alpha.830
  - @brains/recurring-checks@0.2.0-alpha.830
  - @brains/runtime-state@0.2.0-alpha.830
  - @brains/scheduler@0.2.0-alpha.830
  - @brains/templates@0.2.0-alpha.830

## 0.2.0-alpha.829

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.829
  - @brains/contracts@0.2.0-alpha.829
  - @brains/image@0.2.0-alpha.829
  - @brains/operation-context@0.2.0-alpha.829
  - @brains/site-composition@0.2.0-alpha.829
  - @brains/utils@0.2.0-alpha.829
  - @brains/http-host@0.2.0-alpha.829
  - @brains/plugins@0.2.0-alpha.829
  - @brains/recurring-checks@0.2.0-alpha.829
  - @brains/runtime-state@0.2.0-alpha.829
  - @brains/scheduler@0.2.0-alpha.829
  - @brains/templates@0.2.0-alpha.829

## 0.2.0-alpha.828

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.828
  - @brains/contracts@0.2.0-alpha.828
  - @brains/image@0.2.0-alpha.828
  - @brains/operation-context@0.2.0-alpha.828
  - @brains/site-composition@0.2.0-alpha.828
  - @brains/utils@0.2.0-alpha.828
  - @brains/http-host@0.2.0-alpha.828
  - @brains/plugins@0.2.0-alpha.828
  - @brains/recurring-checks@0.2.0-alpha.828
  - @brains/runtime-state@0.2.0-alpha.828
  - @brains/scheduler@0.2.0-alpha.828
  - @brains/templates@0.2.0-alpha.828

## 0.2.0-alpha.827

### Patch Changes

- Updated dependencies [[`2b36e22`](https://github.com/rizom-ai/brains/commit/2b36e229352a1627e4141d3f5d37eff40e2fcfa3)]:
  - @brains/plugins@0.2.0-alpha.827
  - @brains/image@0.2.0-alpha.827
  - @brains/http-host@0.2.0-alpha.827
  - @brains/atproto-contracts@0.2.0-alpha.827
  - @brains/contracts@0.2.0-alpha.827
  - @brains/operation-context@0.2.0-alpha.827
  - @brains/site-composition@0.2.0-alpha.827
  - @brains/utils@0.2.0-alpha.827
  - @brains/recurring-checks@0.2.0-alpha.827
  - @brains/runtime-state@0.2.0-alpha.827
  - @brains/scheduler@0.2.0-alpha.827
  - @brains/templates@0.2.0-alpha.827

## 0.2.0-alpha.826

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.826
  - @brains/image@0.2.0-alpha.826
  - @brains/http-host@0.2.0-alpha.826
  - @brains/atproto-contracts@0.2.0-alpha.826
  - @brains/contracts@0.2.0-alpha.826
  - @brains/operation-context@0.2.0-alpha.826
  - @brains/site-composition@0.2.0-alpha.826
  - @brains/utils@0.2.0-alpha.826
  - @brains/recurring-checks@0.2.0-alpha.826
  - @brains/runtime-state@0.2.0-alpha.826
  - @brains/scheduler@0.2.0-alpha.826
  - @brains/templates@0.2.0-alpha.826

## 0.2.0-alpha.825

### Patch Changes

- Updated dependencies [[`ff3596f`](https://github.com/rizom-ai/brains/commit/ff3596f31013f1b0a2da9670f640255f967b0f5d)]:
  - @brains/plugins@0.2.0-alpha.825
  - @brains/image@0.2.0-alpha.825
  - @brains/http-host@0.2.0-alpha.825
  - @brains/atproto-contracts@0.2.0-alpha.825
  - @brains/contracts@0.2.0-alpha.825
  - @brains/operation-context@0.2.0-alpha.825
  - @brains/site-composition@0.2.0-alpha.825
  - @brains/utils@0.2.0-alpha.825
  - @brains/recurring-checks@0.2.0-alpha.825
  - @brains/runtime-state@0.2.0-alpha.825
  - @brains/scheduler@0.2.0-alpha.825
  - @brains/templates@0.2.0-alpha.825

## 0.2.0-alpha.824

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.824
  - @brains/contracts@0.2.0-alpha.824
  - @brains/image@0.2.0-alpha.824
  - @brains/operation-context@0.2.0-alpha.824
  - @brains/site-composition@0.2.0-alpha.824
  - @brains/utils@0.2.0-alpha.824
  - @brains/http-host@0.2.0-alpha.824
  - @brains/plugins@0.2.0-alpha.824
  - @brains/recurring-checks@0.2.0-alpha.824
  - @brains/runtime-state@0.2.0-alpha.824
  - @brains/scheduler@0.2.0-alpha.824
  - @brains/templates@0.2.0-alpha.824

## 0.2.0-alpha.823

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.823
  - @brains/contracts@0.2.0-alpha.823
  - @brains/image@0.2.0-alpha.823
  - @brains/operation-context@0.2.0-alpha.823
  - @brains/site-composition@0.2.0-alpha.823
  - @brains/utils@0.2.0-alpha.823
  - @brains/http-host@0.2.0-alpha.823
  - @brains/plugins@0.2.0-alpha.823
  - @brains/recurring-checks@0.2.0-alpha.823
  - @brains/runtime-state@0.2.0-alpha.823
  - @brains/scheduler@0.2.0-alpha.823
  - @brains/templates@0.2.0-alpha.823

## 0.2.0-alpha.822

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.822
  - @brains/contracts@0.2.0-alpha.822
  - @brains/image@0.2.0-alpha.822
  - @brains/operation-context@0.2.0-alpha.822
  - @brains/site-composition@0.2.0-alpha.822
  - @brains/utils@0.2.0-alpha.822
  - @brains/http-host@0.2.0-alpha.822
  - @brains/plugins@0.2.0-alpha.822
  - @brains/recurring-checks@0.2.0-alpha.822
  - @brains/runtime-state@0.2.0-alpha.822
  - @brains/scheduler@0.2.0-alpha.822
  - @brains/templates@0.2.0-alpha.822

## 0.2.0-alpha.821

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.821
  - @brains/contracts@0.2.0-alpha.821
  - @brains/image@0.2.0-alpha.821
  - @brains/operation-context@0.2.0-alpha.821
  - @brains/site-composition@0.2.0-alpha.821
  - @brains/utils@0.2.0-alpha.821
  - @brains/http-host@0.2.0-alpha.821
  - @brains/plugins@0.2.0-alpha.821
  - @brains/recurring-checks@0.2.0-alpha.821
  - @brains/runtime-state@0.2.0-alpha.821
  - @brains/scheduler@0.2.0-alpha.821
  - @brains/templates@0.2.0-alpha.821

## 0.2.0-alpha.820

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.820
  - @brains/contracts@0.2.0-alpha.820
  - @brains/image@0.2.0-alpha.820
  - @brains/operation-context@0.2.0-alpha.820
  - @brains/site-composition@0.2.0-alpha.820
  - @brains/utils@0.2.0-alpha.820
  - @brains/http-host@0.2.0-alpha.820
  - @brains/plugins@0.2.0-alpha.820
  - @brains/recurring-checks@0.2.0-alpha.820
  - @brains/runtime-state@0.2.0-alpha.820
  - @brains/scheduler@0.2.0-alpha.820
  - @brains/templates@0.2.0-alpha.820

## 0.2.0-alpha.819

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.819
  - @brains/contracts@0.2.0-alpha.819
  - @brains/image@0.2.0-alpha.819
  - @brains/operation-context@0.2.0-alpha.819
  - @brains/site-composition@0.2.0-alpha.819
  - @brains/utils@0.2.0-alpha.819
  - @brains/http-host@0.2.0-alpha.819
  - @brains/plugins@0.2.0-alpha.819
  - @brains/recurring-checks@0.2.0-alpha.819
  - @brains/runtime-state@0.2.0-alpha.819
  - @brains/scheduler@0.2.0-alpha.819
  - @brains/templates@0.2.0-alpha.819

## 0.2.0-alpha.818

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.818
  - @brains/contracts@0.2.0-alpha.818
  - @brains/image@0.2.0-alpha.818
  - @brains/operation-context@0.2.0-alpha.818
  - @brains/site-composition@0.2.0-alpha.818
  - @brains/utils@0.2.0-alpha.818
  - @brains/http-host@0.2.0-alpha.818
  - @brains/plugins@0.2.0-alpha.818
  - @brains/recurring-checks@0.2.0-alpha.818
  - @brains/runtime-state@0.2.0-alpha.818
  - @brains/scheduler@0.2.0-alpha.818
  - @brains/templates@0.2.0-alpha.818

## 0.2.0-alpha.817

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.817
  - @brains/contracts@0.2.0-alpha.817
  - @brains/image@0.2.0-alpha.817
  - @brains/operation-context@0.2.0-alpha.817
  - @brains/site-composition@0.2.0-alpha.817
  - @brains/utils@0.2.0-alpha.817
  - @brains/http-host@0.2.0-alpha.817
  - @brains/plugins@0.2.0-alpha.817
  - @brains/recurring-checks@0.2.0-alpha.817
  - @brains/runtime-state@0.2.0-alpha.817
  - @brains/scheduler@0.2.0-alpha.817
  - @brains/templates@0.2.0-alpha.817

## 0.2.0-alpha.816

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.816
  - @brains/contracts@0.2.0-alpha.816
  - @brains/image@0.2.0-alpha.816
  - @brains/operation-context@0.2.0-alpha.816
  - @brains/site-composition@0.2.0-alpha.816
  - @brains/utils@0.2.0-alpha.816
  - @brains/http-host@0.2.0-alpha.816
  - @brains/plugins@0.2.0-alpha.816
  - @brains/recurring-checks@0.2.0-alpha.816
  - @brains/runtime-state@0.2.0-alpha.816
  - @brains/scheduler@0.2.0-alpha.816
  - @brains/templates@0.2.0-alpha.816

## 0.2.0-alpha.815

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.815
  - @brains/contracts@0.2.0-alpha.815
  - @brains/image@0.2.0-alpha.815
  - @brains/operation-context@0.2.0-alpha.815
  - @brains/site-composition@0.2.0-alpha.815
  - @brains/utils@0.2.0-alpha.815
  - @brains/http-host@0.2.0-alpha.815
  - @brains/plugins@0.2.0-alpha.815
  - @brains/recurring-checks@0.2.0-alpha.815
  - @brains/runtime-state@0.2.0-alpha.815
  - @brains/scheduler@0.2.0-alpha.815
  - @brains/templates@0.2.0-alpha.815

## 0.2.0-alpha.814

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.814
  - @brains/contracts@0.2.0-alpha.814
  - @brains/image@0.2.0-alpha.814
  - @brains/operation-context@0.2.0-alpha.814
  - @brains/site-composition@0.2.0-alpha.814
  - @brains/utils@0.2.0-alpha.814
  - @brains/http-host@0.2.0-alpha.814
  - @brains/plugins@0.2.0-alpha.814
  - @brains/recurring-checks@0.2.0-alpha.814
  - @brains/runtime-state@0.2.0-alpha.814
  - @brains/scheduler@0.2.0-alpha.814
  - @brains/templates@0.2.0-alpha.814

## 0.2.0-alpha.813

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.813
  - @brains/contracts@0.2.0-alpha.813
  - @brains/image@0.2.0-alpha.813
  - @brains/operation-context@0.2.0-alpha.813
  - @brains/site-composition@0.2.0-alpha.813
  - @brains/utils@0.2.0-alpha.813
  - @brains/http-host@0.2.0-alpha.813
  - @brains/plugins@0.2.0-alpha.813
  - @brains/recurring-checks@0.2.0-alpha.813
  - @brains/runtime-state@0.2.0-alpha.813
  - @brains/scheduler@0.2.0-alpha.813
  - @brains/templates@0.2.0-alpha.813

## 0.2.0-alpha.812

### Patch Changes

- Updated dependencies [[`bcc97a0`](https://github.com/rizom-ai/brains/commit/bcc97a0dec23b6c283bbec9ffe365490c4ef2662), [`d23cae4`](https://github.com/rizom-ai/brains/commit/d23cae458380fee94c98efd06f25c297f5b86635), [`dfac03d`](https://github.com/rizom-ai/brains/commit/dfac03d683045ff29739080e53cfb802c8a39dff)]:
  - @brains/contracts@0.2.0-alpha.812
  - @brains/plugins@0.2.0-alpha.812
  - @brains/atproto-contracts@0.2.0-alpha.812
  - @brains/operation-context@0.2.0-alpha.812
  - @brains/site-composition@0.2.0-alpha.812
  - @brains/http-host@0.2.0-alpha.812
  - @brains/templates@0.2.0-alpha.812
  - @brains/image@0.2.0-alpha.812
  - @brains/recurring-checks@0.2.0-alpha.812
  - @brains/utils@0.2.0-alpha.812
  - @brains/runtime-state@0.2.0-alpha.812
  - @brains/scheduler@0.2.0-alpha.812

## 0.2.0-alpha.811

### Patch Changes

- Updated dependencies [[`1a339c7`](https://github.com/rizom-ai/brains/commit/1a339c72e4ecf6554503ccb51479d73bfd9e592b)]:
  - @brains/plugins@0.2.0-alpha.811
  - @brains/image@0.2.0-alpha.811
  - @brains/http-host@0.2.0-alpha.811
  - @brains/atproto-contracts@0.2.0-alpha.811
  - @brains/contracts@0.2.0-alpha.811
  - @brains/operation-context@0.2.0-alpha.811
  - @brains/site-composition@0.2.0-alpha.811
  - @brains/utils@0.2.0-alpha.811
  - @brains/recurring-checks@0.2.0-alpha.811
  - @brains/runtime-state@0.2.0-alpha.811
  - @brains/scheduler@0.2.0-alpha.811
  - @brains/templates@0.2.0-alpha.811

## 0.2.0-alpha.810

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.810
  - @brains/contracts@0.2.0-alpha.810
  - @brains/image@0.2.0-alpha.810
  - @brains/operation-context@0.2.0-alpha.810
  - @brains/site-composition@0.2.0-alpha.810
  - @brains/utils@0.2.0-alpha.810
  - @brains/http-host@0.2.0-alpha.810
  - @brains/plugins@0.2.0-alpha.810
  - @brains/recurring-checks@0.2.0-alpha.810
  - @brains/runtime-state@0.2.0-alpha.810
  - @brains/scheduler@0.2.0-alpha.810
  - @brains/templates@0.2.0-alpha.810

## 0.2.0-alpha.809

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.809
  - @brains/contracts@0.2.0-alpha.809
  - @brains/image@0.2.0-alpha.809
  - @brains/operation-context@0.2.0-alpha.809
  - @brains/site-composition@0.2.0-alpha.809
  - @brains/utils@0.2.0-alpha.809
  - @brains/http-host@0.2.0-alpha.809
  - @brains/plugins@0.2.0-alpha.809
  - @brains/recurring-checks@0.2.0-alpha.809
  - @brains/runtime-state@0.2.0-alpha.809
  - @brains/scheduler@0.2.0-alpha.809
  - @brains/templates@0.2.0-alpha.809

## 0.2.0-alpha.808

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.808
  - @brains/contracts@0.2.0-alpha.808
  - @brains/image@0.2.0-alpha.808
  - @brains/operation-context@0.2.0-alpha.808
  - @brains/site-composition@0.2.0-alpha.808
  - @brains/utils@0.2.0-alpha.808
  - @brains/http-host@0.2.0-alpha.808
  - @brains/plugins@0.2.0-alpha.808
  - @brains/recurring-checks@0.2.0-alpha.808
  - @brains/runtime-state@0.2.0-alpha.808
  - @brains/scheduler@0.2.0-alpha.808
  - @brains/templates@0.2.0-alpha.808

## 0.2.0-alpha.807

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.807
  - @brains/contracts@0.2.0-alpha.807
  - @brains/image@0.2.0-alpha.807
  - @brains/operation-context@0.2.0-alpha.807
  - @brains/site-composition@0.2.0-alpha.807
  - @brains/utils@0.2.0-alpha.807
  - @brains/http-host@0.2.0-alpha.807
  - @brains/plugins@0.2.0-alpha.807
  - @brains/recurring-checks@0.2.0-alpha.807
  - @brains/runtime-state@0.2.0-alpha.807
  - @brains/scheduler@0.2.0-alpha.807
  - @brains/templates@0.2.0-alpha.807

## 0.2.0-alpha.806

### Patch Changes

- Updated dependencies [[`53ff509`](https://github.com/rizom-ai/brains/commit/53ff5094be9e95fbfa5ff39d1e0b153dac72b736)]:
  - @brains/plugins@0.2.0-alpha.806
  - @brains/image@0.2.0-alpha.806
  - @brains/http-host@0.2.0-alpha.806
  - @brains/atproto-contracts@0.2.0-alpha.806
  - @brains/contracts@0.2.0-alpha.806
  - @brains/operation-context@0.2.0-alpha.806
  - @brains/site-composition@0.2.0-alpha.806
  - @brains/utils@0.2.0-alpha.806
  - @brains/recurring-checks@0.2.0-alpha.806
  - @brains/runtime-state@0.2.0-alpha.806
  - @brains/scheduler@0.2.0-alpha.806
  - @brains/templates@0.2.0-alpha.806

## 0.2.0-alpha.805

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.805
  - @brains/contracts@0.2.0-alpha.805
  - @brains/image@0.2.0-alpha.805
  - @brains/operation-context@0.2.0-alpha.805
  - @brains/site-composition@0.2.0-alpha.805
  - @brains/utils@0.2.0-alpha.805
  - @brains/http-host@0.2.0-alpha.805
  - @brains/plugins@0.2.0-alpha.805
  - @brains/recurring-checks@0.2.0-alpha.805
  - @brains/runtime-state@0.2.0-alpha.805
  - @brains/scheduler@0.2.0-alpha.805
  - @brains/templates@0.2.0-alpha.805

## 0.2.0-alpha.804

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.804
  - @brains/contracts@0.2.0-alpha.804
  - @brains/image@0.2.0-alpha.804
  - @brains/operation-context@0.2.0-alpha.804
  - @brains/site-composition@0.2.0-alpha.804
  - @brains/utils@0.2.0-alpha.804
  - @brains/http-host@0.2.0-alpha.804
  - @brains/plugins@0.2.0-alpha.804
  - @brains/recurring-checks@0.2.0-alpha.804
  - @brains/runtime-state@0.2.0-alpha.804
  - @brains/scheduler@0.2.0-alpha.804
  - @brains/templates@0.2.0-alpha.804

## 0.2.0-alpha.803

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.803
  - @brains/contracts@0.2.0-alpha.803
  - @brains/image@0.2.0-alpha.803
  - @brains/operation-context@0.2.0-alpha.803
  - @brains/site-composition@0.2.0-alpha.803
  - @brains/utils@0.2.0-alpha.803
  - @brains/http-host@0.2.0-alpha.803
  - @brains/plugins@0.2.0-alpha.803
  - @brains/recurring-checks@0.2.0-alpha.803
  - @brains/runtime-state@0.2.0-alpha.803
  - @brains/scheduler@0.2.0-alpha.803
  - @brains/templates@0.2.0-alpha.803

## 0.2.0-alpha.802

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.802
  - @brains/contracts@0.2.0-alpha.802
  - @brains/image@0.2.0-alpha.802
  - @brains/operation-context@0.2.0-alpha.802
  - @brains/site-composition@0.2.0-alpha.802
  - @brains/utils@0.2.0-alpha.802
  - @brains/http-host@0.2.0-alpha.802
  - @brains/plugins@0.2.0-alpha.802
  - @brains/recurring-checks@0.2.0-alpha.802
  - @brains/runtime-state@0.2.0-alpha.802
  - @brains/scheduler@0.2.0-alpha.802
  - @brains/templates@0.2.0-alpha.802

## 0.2.0-alpha.801

### Patch Changes

- Updated dependencies [[`5e2c373`](https://github.com/rizom-ai/brains/commit/5e2c3736ff82b900ecfb6f689fe067b94cb4766c)]:
  - @brains/contracts@0.2.0-alpha.801
  - @brains/atproto-contracts@0.2.0-alpha.801
  - @brains/operation-context@0.2.0-alpha.801
  - @brains/site-composition@0.2.0-alpha.801
  - @brains/http-host@0.2.0-alpha.801
  - @brains/plugins@0.2.0-alpha.801
  - @brains/templates@0.2.0-alpha.801
  - @brains/image@0.2.0-alpha.801
  - @brains/recurring-checks@0.2.0-alpha.801
  - @brains/utils@0.2.0-alpha.801
  - @brains/runtime-state@0.2.0-alpha.801
  - @brains/scheduler@0.2.0-alpha.801

## 0.2.0-alpha.800

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.800
  - @brains/contracts@0.2.0-alpha.800
  - @brains/image@0.2.0-alpha.800
  - @brains/operation-context@0.2.0-alpha.800
  - @brains/site-composition@0.2.0-alpha.800
  - @brains/utils@0.2.0-alpha.800
  - @brains/http-host@0.2.0-alpha.800
  - @brains/plugins@0.2.0-alpha.800
  - @brains/recurring-checks@0.2.0-alpha.800
  - @brains/runtime-state@0.2.0-alpha.800
  - @brains/scheduler@0.2.0-alpha.800
  - @brains/templates@0.2.0-alpha.800

## 0.2.0-alpha.799

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.799
  - @brains/contracts@0.2.0-alpha.799
  - @brains/image@0.2.0-alpha.799
  - @brains/operation-context@0.2.0-alpha.799
  - @brains/site-composition@0.2.0-alpha.799
  - @brains/utils@0.2.0-alpha.799
  - @brains/http-host@0.2.0-alpha.799
  - @brains/plugins@0.2.0-alpha.799
  - @brains/recurring-checks@0.2.0-alpha.799
  - @brains/runtime-state@0.2.0-alpha.799
  - @brains/scheduler@0.2.0-alpha.799
  - @brains/templates@0.2.0-alpha.799

## 0.2.0-alpha.798

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.798
  - @brains/contracts@0.2.0-alpha.798
  - @brains/image@0.2.0-alpha.798
  - @brains/operation-context@0.2.0-alpha.798
  - @brains/site-composition@0.2.0-alpha.798
  - @brains/utils@0.2.0-alpha.798
  - @brains/http-host@0.2.0-alpha.798
  - @brains/plugins@0.2.0-alpha.798
  - @brains/recurring-checks@0.2.0-alpha.798
  - @brains/runtime-state@0.2.0-alpha.798
  - @brains/scheduler@0.2.0-alpha.798
  - @brains/templates@0.2.0-alpha.798

## 0.2.0-alpha.797

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.797
  - @brains/contracts@0.2.0-alpha.797
  - @brains/image@0.2.0-alpha.797
  - @brains/operation-context@0.2.0-alpha.797
  - @brains/site-composition@0.2.0-alpha.797
  - @brains/utils@0.2.0-alpha.797
  - @brains/http-host@0.2.0-alpha.797
  - @brains/plugins@0.2.0-alpha.797
  - @brains/recurring-checks@0.2.0-alpha.797
  - @brains/runtime-state@0.2.0-alpha.797
  - @brains/scheduler@0.2.0-alpha.797
  - @brains/templates@0.2.0-alpha.797

## 0.2.0-alpha.796

### Patch Changes

- Updated dependencies [[`bc2a12d`](https://github.com/rizom-ai/brains/commit/bc2a12dd42e5b90b532d2212f1b5ca92e23ca5d8)]:
  - @brains/plugins@0.2.0-alpha.796
  - @brains/atproto-contracts@0.2.0-alpha.796
  - @brains/image@0.2.0-alpha.796
  - @brains/http-host@0.2.0-alpha.796
  - @brains/contracts@0.2.0-alpha.796
  - @brains/operation-context@0.2.0-alpha.796
  - @brains/site-composition@0.2.0-alpha.796
  - @brains/utils@0.2.0-alpha.796
  - @brains/recurring-checks@0.2.0-alpha.796
  - @brains/runtime-state@0.2.0-alpha.796
  - @brains/scheduler@0.2.0-alpha.796
  - @brains/templates@0.2.0-alpha.796

## 0.2.0-alpha.795

### Patch Changes

- Updated dependencies [[`fd4b85e`](https://github.com/rizom-ai/brains/commit/fd4b85e54f30fdfdfb84a8485d23c0d95dc480c9)]:
  - @brains/plugins@0.2.0-alpha.795
  - @brains/image@0.2.0-alpha.795
  - @brains/http-host@0.2.0-alpha.795
  - @brains/atproto-contracts@0.2.0-alpha.795
  - @brains/contracts@0.2.0-alpha.795
  - @brains/operation-context@0.2.0-alpha.795
  - @brains/site-composition@0.2.0-alpha.795
  - @brains/utils@0.2.0-alpha.795
  - @brains/recurring-checks@0.2.0-alpha.795
  - @brains/runtime-state@0.2.0-alpha.795
  - @brains/scheduler@0.2.0-alpha.795
  - @brains/templates@0.2.0-alpha.795

## 0.2.0-alpha.794

### Patch Changes

- Updated dependencies [[`6cf28c6`](https://github.com/rizom-ai/brains/commit/6cf28c6fe5e38b4569b4ff0dc9b328cff20c0205)]:
  - @brains/contracts@0.2.0-alpha.794
  - @brains/atproto-contracts@0.2.0-alpha.794
  - @brains/operation-context@0.2.0-alpha.794
  - @brains/site-composition@0.2.0-alpha.794
  - @brains/http-host@0.2.0-alpha.794
  - @brains/plugins@0.2.0-alpha.794
  - @brains/templates@0.2.0-alpha.794
  - @brains/image@0.2.0-alpha.794
  - @brains/recurring-checks@0.2.0-alpha.794
  - @brains/utils@0.2.0-alpha.794
  - @brains/runtime-state@0.2.0-alpha.794
  - @brains/scheduler@0.2.0-alpha.794

## 0.2.0-alpha.793

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.793
  - @brains/contracts@0.2.0-alpha.793
  - @brains/image@0.2.0-alpha.793
  - @brains/operation-context@0.2.0-alpha.793
  - @brains/site-composition@0.2.0-alpha.793
  - @brains/utils@0.2.0-alpha.793
  - @brains/http-host@0.2.0-alpha.793
  - @brains/plugins@0.2.0-alpha.793
  - @brains/recurring-checks@0.2.0-alpha.793
  - @brains/runtime-state@0.2.0-alpha.793
  - @brains/scheduler@0.2.0-alpha.793
  - @brains/templates@0.2.0-alpha.793

## 0.2.0-alpha.792

### Patch Changes

- Updated dependencies [[`a52afd8`](https://github.com/rizom-ai/brains/commit/a52afd851a87a7333c51dfec485d59136dbf418e)]:
  - @brains/contracts@0.2.0-alpha.792
  - @brains/atproto-contracts@0.2.0-alpha.792
  - @brains/operation-context@0.2.0-alpha.792
  - @brains/site-composition@0.2.0-alpha.792
  - @brains/http-host@0.2.0-alpha.792
  - @brains/plugins@0.2.0-alpha.792
  - @brains/templates@0.2.0-alpha.792
  - @brains/image@0.2.0-alpha.792
  - @brains/recurring-checks@0.2.0-alpha.792
  - @brains/utils@0.2.0-alpha.792
  - @brains/runtime-state@0.2.0-alpha.792
  - @brains/scheduler@0.2.0-alpha.792

## 0.2.0-alpha.791

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.791
  - @brains/contracts@0.2.0-alpha.791
  - @brains/image@0.2.0-alpha.791
  - @brains/operation-context@0.2.0-alpha.791
  - @brains/site-composition@0.2.0-alpha.791
  - @brains/utils@0.2.0-alpha.791
  - @brains/http-host@0.2.0-alpha.791
  - @brains/plugins@0.2.0-alpha.791
  - @brains/recurring-checks@0.2.0-alpha.791
  - @brains/runtime-state@0.2.0-alpha.791
  - @brains/scheduler@0.2.0-alpha.791
  - @brains/templates@0.2.0-alpha.791

## 0.2.0-alpha.790

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.790
  - @brains/contracts@0.2.0-alpha.790
  - @brains/image@0.2.0-alpha.790
  - @brains/operation-context@0.2.0-alpha.790
  - @brains/site-composition@0.2.0-alpha.790
  - @brains/utils@0.2.0-alpha.790
  - @brains/http-host@0.2.0-alpha.790
  - @brains/plugins@0.2.0-alpha.790
  - @brains/recurring-checks@0.2.0-alpha.790
  - @brains/runtime-state@0.2.0-alpha.790
  - @brains/scheduler@0.2.0-alpha.790
  - @brains/templates@0.2.0-alpha.790

## 0.2.0-alpha.789

### Patch Changes

- Updated dependencies [[`a5be1aa`](https://github.com/rizom-ai/brains/commit/a5be1aa11f9f800c98551ee091ac3ef6fb397158)]:
  - @brains/plugins@0.2.0-alpha.789
  - @brains/contracts@0.2.0-alpha.789
  - @brains/atproto-contracts@0.2.0-alpha.789
  - @brains/image@0.2.0-alpha.789
  - @brains/http-host@0.2.0-alpha.789
  - @brains/operation-context@0.2.0-alpha.789
  - @brains/site-composition@0.2.0-alpha.789
  - @brains/templates@0.2.0-alpha.789
  - @brains/recurring-checks@0.2.0-alpha.789
  - @brains/utils@0.2.0-alpha.789
  - @brains/runtime-state@0.2.0-alpha.789
  - @brains/scheduler@0.2.0-alpha.789

## 0.2.0-alpha.788

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.788
  - @brains/contracts@0.2.0-alpha.788
  - @brains/image@0.2.0-alpha.788
  - @brains/operation-context@0.2.0-alpha.788
  - @brains/site-composition@0.2.0-alpha.788
  - @brains/utils@0.2.0-alpha.788
  - @brains/http-host@0.2.0-alpha.788
  - @brains/plugins@0.2.0-alpha.788
  - @brains/recurring-checks@0.2.0-alpha.788
  - @brains/runtime-state@0.2.0-alpha.788
  - @brains/scheduler@0.2.0-alpha.788
  - @brains/templates@0.2.0-alpha.788

## 0.2.0-alpha.787

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.787
  - @brains/contracts@0.2.0-alpha.787
  - @brains/image@0.2.0-alpha.787
  - @brains/operation-context@0.2.0-alpha.787
  - @brains/site-composition@0.2.0-alpha.787
  - @brains/utils@0.2.0-alpha.787
  - @brains/http-host@0.2.0-alpha.787
  - @brains/plugins@0.2.0-alpha.787
  - @brains/recurring-checks@0.2.0-alpha.787
  - @brains/runtime-state@0.2.0-alpha.787
  - @brains/scheduler@0.2.0-alpha.787
  - @brains/templates@0.2.0-alpha.787

## 0.2.0-alpha.786

### Patch Changes

- Updated dependencies [[`d7c683c`](https://github.com/rizom-ai/brains/commit/d7c683c94c2b1dce52ff205736602f34ce94e043)]:
  - @brains/plugins@0.2.0-alpha.786
  - @brains/image@0.2.0-alpha.786
  - @brains/http-host@0.2.0-alpha.786
  - @brains/atproto-contracts@0.2.0-alpha.786
  - @brains/contracts@0.2.0-alpha.786
  - @brains/operation-context@0.2.0-alpha.786
  - @brains/site-composition@0.2.0-alpha.786
  - @brains/utils@0.2.0-alpha.786
  - @brains/recurring-checks@0.2.0-alpha.786
  - @brains/runtime-state@0.2.0-alpha.786
  - @brains/scheduler@0.2.0-alpha.786
  - @brains/templates@0.2.0-alpha.786

## 0.2.0-alpha.785

### Patch Changes

- Updated dependencies [[`cb60a08`](https://github.com/rizom-ai/brains/commit/cb60a08f9fce15bc93c936eec65a5b34fd5f979a)]:
  - @brains/plugins@0.2.0-alpha.785
  - @brains/image@0.2.0-alpha.785
  - @brains/http-host@0.2.0-alpha.785
  - @brains/atproto-contracts@0.2.0-alpha.785
  - @brains/contracts@0.2.0-alpha.785
  - @brains/operation-context@0.2.0-alpha.785
  - @brains/site-composition@0.2.0-alpha.785
  - @brains/utils@0.2.0-alpha.785
  - @brains/recurring-checks@0.2.0-alpha.785
  - @brains/runtime-state@0.2.0-alpha.785
  - @brains/scheduler@0.2.0-alpha.785
  - @brains/templates@0.2.0-alpha.785

## 0.2.0-alpha.784

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.784
  - @brains/contracts@0.2.0-alpha.784
  - @brains/image@0.2.0-alpha.784
  - @brains/operation-context@0.2.0-alpha.784
  - @brains/site-composition@0.2.0-alpha.784
  - @brains/utils@0.2.0-alpha.784
  - @brains/http-host@0.2.0-alpha.784
  - @brains/plugins@0.2.0-alpha.784
  - @brains/recurring-checks@0.2.0-alpha.784
  - @brains/runtime-state@0.2.0-alpha.784
  - @brains/scheduler@0.2.0-alpha.784
  - @brains/templates@0.2.0-alpha.784

## 0.2.0-alpha.783

### Patch Changes

- [#1063](https://github.com/rizom-ai/brains/pull/1063) [`375b33c`](https://github.com/rizom-ai/brains/commit/375b33c14e11cbef1e3caef02fced51f2fd6039b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Permission to publish is no longer permission to edit. A write that moves a record into one of its publish statuses, or writes a record already in one, needed only the `publish` action, so it could change the record's body or other fields on a type whose `update` was refused. Such a write now needs `update` as well when it changes anything besides the status, on every path: `system_update`, a Studio save, a save on the drive, a conflict resolution and a generation over a published destination. A type nobody may update is published as it stands.
- Updated dependencies [[`375b33c`](https://github.com/rizom-ai/brains/commit/375b33c14e11cbef1e3caef02fced51f2fd6039b)]:
  - @brains/plugins@0.2.0-alpha.783
  - @brains/atproto-contracts@0.2.0-alpha.783
  - @brains/image@0.2.0-alpha.783
  - @brains/http-host@0.2.0-alpha.783
  - @brains/contracts@0.2.0-alpha.783
  - @brains/operation-context@0.2.0-alpha.783
  - @brains/site-composition@0.2.0-alpha.783
  - @brains/utils@0.2.0-alpha.783
  - @brains/recurring-checks@0.2.0-alpha.783
  - @brains/runtime-state@0.2.0-alpha.783
  - @brains/scheduler@0.2.0-alpha.783
  - @brains/templates@0.2.0-alpha.783

## 0.2.0-alpha.782

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.782
  - @brains/contracts@0.2.0-alpha.782
  - @brains/image@0.2.0-alpha.782
  - @brains/operation-context@0.2.0-alpha.782
  - @brains/site-composition@0.2.0-alpha.782
  - @brains/utils@0.2.0-alpha.782
  - @brains/http-host@0.2.0-alpha.782
  - @brains/plugins@0.2.0-alpha.782
  - @brains/recurring-checks@0.2.0-alpha.782
  - @brains/runtime-state@0.2.0-alpha.782
  - @brains/scheduler@0.2.0-alpha.782
  - @brains/templates@0.2.0-alpha.782

## 0.2.0-alpha.781

### Patch Changes

- Updated dependencies [[`6a9fe95`](https://github.com/rizom-ai/brains/commit/6a9fe9533aa608c32c586f3eb10d27fc532f58b9), [`b1b08de`](https://github.com/rizom-ai/brains/commit/b1b08de76f5779cbb32b6f0d0e5e5f20a798f7ab)]:
  - @brains/plugins@0.2.0-alpha.781
  - @brains/contracts@0.2.0-alpha.781
  - @brains/image@0.2.0-alpha.781
  - @brains/http-host@0.2.0-alpha.781
  - @brains/atproto-contracts@0.2.0-alpha.781
  - @brains/operation-context@0.2.0-alpha.781
  - @brains/site-composition@0.2.0-alpha.781
  - @brains/templates@0.2.0-alpha.781
  - @brains/recurring-checks@0.2.0-alpha.781
  - @brains/utils@0.2.0-alpha.781
  - @brains/runtime-state@0.2.0-alpha.781
  - @brains/scheduler@0.2.0-alpha.781

## 0.2.0-alpha.780

### Patch Changes

- Updated dependencies [[`f9aae55`](https://github.com/rizom-ai/brains/commit/f9aae553b12c1de03839ef758e1321cf6b86c5cc)]:
  - @brains/contracts@0.2.0-alpha.780
  - @brains/atproto-contracts@0.2.0-alpha.780
  - @brains/operation-context@0.2.0-alpha.780
  - @brains/site-composition@0.2.0-alpha.780
  - @brains/http-host@0.2.0-alpha.780
  - @brains/plugins@0.2.0-alpha.780
  - @brains/templates@0.2.0-alpha.780
  - @brains/image@0.2.0-alpha.780
  - @brains/recurring-checks@0.2.0-alpha.780
  - @brains/utils@0.2.0-alpha.780
  - @brains/runtime-state@0.2.0-alpha.780
  - @brains/scheduler@0.2.0-alpha.780

## 0.2.0-alpha.779

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.779
  - @brains/contracts@0.2.0-alpha.779
  - @brains/image@0.2.0-alpha.779
  - @brains/operation-context@0.2.0-alpha.779
  - @brains/site-composition@0.2.0-alpha.779
  - @brains/utils@0.2.0-alpha.779
  - @brains/http-host@0.2.0-alpha.779
  - @brains/plugins@0.2.0-alpha.779
  - @brains/recurring-checks@0.2.0-alpha.779
  - @brains/runtime-state@0.2.0-alpha.779
  - @brains/scheduler@0.2.0-alpha.779
  - @brains/templates@0.2.0-alpha.779

## 0.2.0-alpha.778

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.778
  - @brains/contracts@0.2.0-alpha.778
  - @brains/image@0.2.0-alpha.778
  - @brains/operation-context@0.2.0-alpha.778
  - @brains/site-composition@0.2.0-alpha.778
  - @brains/utils@0.2.0-alpha.778
  - @brains/http-host@0.2.0-alpha.778
  - @brains/plugins@0.2.0-alpha.778
  - @brains/recurring-checks@0.2.0-alpha.778
  - @brains/runtime-state@0.2.0-alpha.778
  - @brains/scheduler@0.2.0-alpha.778
  - @brains/templates@0.2.0-alpha.778

## 0.2.0-alpha.777

### Patch Changes

- Updated dependencies [[`0a8b563`](https://github.com/rizom-ai/brains/commit/0a8b5632c175ac618101aed5ae9fa727a6408743)]:
  - @brains/contracts@0.2.0-alpha.777
  - @brains/atproto-contracts@0.2.0-alpha.777
  - @brains/operation-context@0.2.0-alpha.777
  - @brains/site-composition@0.2.0-alpha.777
  - @brains/http-host@0.2.0-alpha.777
  - @brains/plugins@0.2.0-alpha.777
  - @brains/templates@0.2.0-alpha.777
  - @brains/image@0.2.0-alpha.777
  - @brains/recurring-checks@0.2.0-alpha.777
  - @brains/utils@0.2.0-alpha.777
  - @brains/runtime-state@0.2.0-alpha.777
  - @brains/scheduler@0.2.0-alpha.777

## 0.2.0-alpha.776

### Patch Changes

- Updated dependencies [[`fab1f73`](https://github.com/rizom-ai/brains/commit/fab1f73985b8fc7f63f332f252d233b20c5f4be5)]:
  - @brains/contracts@0.2.0-alpha.776
  - @brains/atproto-contracts@0.2.0-alpha.776
  - @brains/operation-context@0.2.0-alpha.776
  - @brains/site-composition@0.2.0-alpha.776
  - @brains/http-host@0.2.0-alpha.776
  - @brains/plugins@0.2.0-alpha.776
  - @brains/templates@0.2.0-alpha.776
  - @brains/image@0.2.0-alpha.776
  - @brains/recurring-checks@0.2.0-alpha.776
  - @brains/utils@0.2.0-alpha.776
  - @brains/runtime-state@0.2.0-alpha.776
  - @brains/scheduler@0.2.0-alpha.776

## 0.2.0-alpha.775

### Patch Changes

- Updated dependencies [[`8158b6a`](https://github.com/rizom-ai/brains/commit/8158b6a3d2153258161cc3781a5fe31de74e94a2)]:
  - @brains/contracts@0.2.0-alpha.775
  - @brains/plugins@0.2.0-alpha.775
  - @brains/atproto-contracts@0.2.0-alpha.775
  - @brains/operation-context@0.2.0-alpha.775
  - @brains/site-composition@0.2.0-alpha.775
  - @brains/http-host@0.2.0-alpha.775
  - @brains/templates@0.2.0-alpha.775
  - @brains/image@0.2.0-alpha.775
  - @brains/recurring-checks@0.2.0-alpha.775
  - @brains/utils@0.2.0-alpha.775
  - @brains/runtime-state@0.2.0-alpha.775
  - @brains/scheduler@0.2.0-alpha.775

## 0.2.0-alpha.774

### Patch Changes

- Updated dependencies [[`5f4f490`](https://github.com/rizom-ai/brains/commit/5f4f4906df85ca3a208b3b20f820cb23dbe6679d)]:
  - @brains/plugins@0.2.0-alpha.774
  - @brains/image@0.2.0-alpha.774
  - @brains/http-host@0.2.0-alpha.774
  - @brains/atproto-contracts@0.2.0-alpha.774
  - @brains/contracts@0.2.0-alpha.774
  - @brains/operation-context@0.2.0-alpha.774
  - @brains/site-composition@0.2.0-alpha.774
  - @brains/utils@0.2.0-alpha.774
  - @brains/recurring-checks@0.2.0-alpha.774
  - @brains/runtime-state@0.2.0-alpha.774
  - @brains/scheduler@0.2.0-alpha.774
  - @brains/templates@0.2.0-alpha.774

## 0.2.0-alpha.773

### Patch Changes

- Updated dependencies [[`eacc803`](https://github.com/rizom-ai/brains/commit/eacc803d541ffa9f20c74278176c20abc85b6778)]:
  - @brains/plugins@0.2.0-alpha.773
  - @brains/image@0.2.0-alpha.773
  - @brains/http-host@0.2.0-alpha.773
  - @brains/atproto-contracts@0.2.0-alpha.773
  - @brains/contracts@0.2.0-alpha.773
  - @brains/operation-context@0.2.0-alpha.773
  - @brains/site-composition@0.2.0-alpha.773
  - @brains/utils@0.2.0-alpha.773
  - @brains/recurring-checks@0.2.0-alpha.773
  - @brains/runtime-state@0.2.0-alpha.773
  - @brains/scheduler@0.2.0-alpha.773
  - @brains/templates@0.2.0-alpha.773

## 0.2.0-alpha.772

### Patch Changes

- Updated dependencies [[`cb6fc29`](https://github.com/rizom-ai/brains/commit/cb6fc29dd5bed47a6d619d5e0eaeb477110d7fb3), [`08e8ee5`](https://github.com/rizom-ai/brains/commit/08e8ee536d674ee23a1abb5fd0d0a8205a12a3d4), [`74901a1`](https://github.com/rizom-ai/brains/commit/74901a1e43935e5e64ecaab090c0824689bf0631)]:
  - @brains/plugins@0.2.0-alpha.772
  - @brains/contracts@0.2.0-alpha.772
  - @brains/atproto-contracts@0.2.0-alpha.772
  - @brains/image@0.2.0-alpha.772
  - @brains/http-host@0.2.0-alpha.772
  - @brains/operation-context@0.2.0-alpha.772
  - @brains/site-composition@0.2.0-alpha.772
  - @brains/templates@0.2.0-alpha.772
  - @brains/recurring-checks@0.2.0-alpha.772
  - @brains/utils@0.2.0-alpha.772
  - @brains/runtime-state@0.2.0-alpha.772
  - @brains/scheduler@0.2.0-alpha.772

## 0.2.0-alpha.771

### Patch Changes

- Updated dependencies [[`467ecd3`](https://github.com/rizom-ai/brains/commit/467ecd37abf6121b3ef0f2b2095426f9158c2ed7)]:
  - @brains/atproto-contracts@0.2.0-alpha.771
  - @brains/plugins@0.2.0-alpha.771
  - @brains/image@0.2.0-alpha.771
  - @brains/http-host@0.2.0-alpha.771
  - @brains/contracts@0.2.0-alpha.771
  - @brains/operation-context@0.2.0-alpha.771
  - @brains/site-composition@0.2.0-alpha.771
  - @brains/utils@0.2.0-alpha.771
  - @brains/recurring-checks@0.2.0-alpha.771
  - @brains/runtime-state@0.2.0-alpha.771
  - @brains/scheduler@0.2.0-alpha.771
  - @brains/templates@0.2.0-alpha.771

## 0.2.0-alpha.770

### Patch Changes

- Updated dependencies [[`2c7ccfd`](https://github.com/rizom-ai/brains/commit/2c7ccfddef74cab5c2b9ab408c336ea5688f1e7e), [`d0330b2`](https://github.com/rizom-ai/brains/commit/d0330b229ba3f9ca20c81a538d67d0e05550d741)]:
  - @brains/atproto-contracts@0.2.0-alpha.770
  - @brains/plugins@0.2.0-alpha.770
  - @brains/image@0.2.0-alpha.770
  - @brains/http-host@0.2.0-alpha.770
  - @brains/contracts@0.2.0-alpha.770
  - @brains/operation-context@0.2.0-alpha.770
  - @brains/site-composition@0.2.0-alpha.770
  - @brains/utils@0.2.0-alpha.770
  - @brains/recurring-checks@0.2.0-alpha.770
  - @brains/runtime-state@0.2.0-alpha.770
  - @brains/scheduler@0.2.0-alpha.770
  - @brains/templates@0.2.0-alpha.770

## 0.2.0-alpha.769

### Patch Changes

- [#1028](https://github.com/rizom-ai/brains/pull/1028) [`f388015`](https://github.com/rizom-ai/brains/commit/f3880158840d002dfd99e8f776302f36b63b2a76) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A brain mounted as a drive and opened as an Obsidian vault keeps the vault's settings. Obsidian's `.obsidian` folder was a temporary item like any other hidden folder, gone ten minutes after its last use and on every restart, so the vault forgot its open tabs, settings and plugins. It is now stored per person with the brain's runtime state, 32 MiB at most, and is there after a restart and from that person's other devices. Other hidden folders stay temporary.

  Renaming a note's file on the drive renames the note. The brain had no rename: a file name was an id fixed at creation, and the drive refused the request, which left a mount showing a name the brain did not have. A note is now renamed in one step that keeps its text, metadata, visibility, creation date and embedding, announced as `entity:renamed` rather than as a delete and a create. Its file in `brain-data/` moves with it. Other types keep their names.

- [#1028](https://github.com/rizom-ai/brains/pull/1028) [`dbdacf0`](https://github.com/rizom-ai/brains/commit/dbdacf0ad7012517a1b8b767393f43e0d734a399) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The brain tells its plugins it is stopping (`system:shutting-down`) first of all, before the HTTP host stops admitting requests and drains the ones in flight. A plugin that holds a request open until something happens lets it go there. The drive's change feed does: a sync client waiting for changes is answered at once, so a brain with a vault connected stops without waiting out the host's five-second drain.
- Updated dependencies [[`f388015`](https://github.com/rizom-ai/brains/commit/f3880158840d002dfd99e8f776302f36b63b2a76), [`dbdacf0`](https://github.com/rizom-ai/brains/commit/dbdacf0ad7012517a1b8b767393f43e0d734a399)]:
  - @brains/contracts@0.2.0-alpha.769
  - @brains/plugins@0.2.0-alpha.769
  - @brains/atproto-contracts@0.2.0-alpha.769
  - @brains/operation-context@0.2.0-alpha.769
  - @brains/site-composition@0.2.0-alpha.769
  - @brains/http-host@0.2.0-alpha.769
  - @brains/templates@0.2.0-alpha.769
  - @brains/image@0.2.0-alpha.769
  - @brains/recurring-checks@0.2.0-alpha.769
  - @brains/utils@0.2.0-alpha.769
  - @brains/runtime-state@0.2.0-alpha.769
  - @brains/scheduler@0.2.0-alpha.769

## 0.2.0-alpha.768

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.768
  - @brains/contracts@0.2.0-alpha.768
  - @brains/image@0.2.0-alpha.768
  - @brains/operation-context@0.2.0-alpha.768
  - @brains/site-composition@0.2.0-alpha.768
  - @brains/utils@0.2.0-alpha.768
  - @brains/http-host@0.2.0-alpha.768
  - @brains/plugins@0.2.0-alpha.768
  - @brains/recurring-checks@0.2.0-alpha.768
  - @brains/runtime-state@0.2.0-alpha.768
  - @brains/scheduler@0.2.0-alpha.768
  - @brains/templates@0.2.0-alpha.768

## 0.2.0-alpha.767

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.767
  - @brains/contracts@0.2.0-alpha.767
  - @brains/image@0.2.0-alpha.767
  - @brains/operation-context@0.2.0-alpha.767
  - @brains/site-composition@0.2.0-alpha.767
  - @brains/utils@0.2.0-alpha.767
  - @brains/http-host@0.2.0-alpha.767
  - @brains/plugins@0.2.0-alpha.767
  - @brains/recurring-checks@0.2.0-alpha.767
  - @brains/runtime-state@0.2.0-alpha.767
  - @brains/scheduler@0.2.0-alpha.767
  - @brains/templates@0.2.0-alpha.767

## 0.2.0-alpha.766

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.766
  - @brains/contracts@0.2.0-alpha.766
  - @brains/image@0.2.0-alpha.766
  - @brains/operation-context@0.2.0-alpha.766
  - @brains/site-composition@0.2.0-alpha.766
  - @brains/utils@0.2.0-alpha.766
  - @brains/http-host@0.2.0-alpha.766
  - @brains/plugins@0.2.0-alpha.766
  - @brains/recurring-checks@0.2.0-alpha.766
  - @brains/runtime-state@0.2.0-alpha.766
  - @brains/scheduler@0.2.0-alpha.766
  - @brains/templates@0.2.0-alpha.766

## 0.2.0-alpha.765

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.765
  - @brains/contracts@0.2.0-alpha.765
  - @brains/image@0.2.0-alpha.765
  - @brains/operation-context@0.2.0-alpha.765
  - @brains/site-composition@0.2.0-alpha.765
  - @brains/utils@0.2.0-alpha.765
  - @brains/http-host@0.2.0-alpha.765
  - @brains/plugins@0.2.0-alpha.765
  - @brains/recurring-checks@0.2.0-alpha.765
  - @brains/runtime-state@0.2.0-alpha.765
  - @brains/scheduler@0.2.0-alpha.765
  - @brains/templates@0.2.0-alpha.765

## 0.2.0-alpha.764

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.764
  - @brains/contracts@0.2.0-alpha.764
  - @brains/image@0.2.0-alpha.764
  - @brains/operation-context@0.2.0-alpha.764
  - @brains/site-composition@0.2.0-alpha.764
  - @brains/utils@0.2.0-alpha.764
  - @brains/http-host@0.2.0-alpha.764
  - @brains/plugins@0.2.0-alpha.764
  - @brains/recurring-checks@0.2.0-alpha.764
  - @brains/runtime-state@0.2.0-alpha.764
  - @brains/scheduler@0.2.0-alpha.764
  - @brains/templates@0.2.0-alpha.764

## 0.2.0-alpha.763

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.763
  - @brains/contracts@0.2.0-alpha.763
  - @brains/image@0.2.0-alpha.763
  - @brains/operation-context@0.2.0-alpha.763
  - @brains/site-composition@0.2.0-alpha.763
  - @brains/utils@0.2.0-alpha.763
  - @brains/http-host@0.2.0-alpha.763
  - @brains/plugins@0.2.0-alpha.763
  - @brains/recurring-checks@0.2.0-alpha.763
  - @brains/runtime-state@0.2.0-alpha.763
  - @brains/scheduler@0.2.0-alpha.763
  - @brains/templates@0.2.0-alpha.763

## 0.2.0-alpha.762

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.762
  - @brains/contracts@0.2.0-alpha.762
  - @brains/image@0.2.0-alpha.762
  - @brains/operation-context@0.2.0-alpha.762
  - @brains/site-composition@0.2.0-alpha.762
  - @brains/utils@0.2.0-alpha.762
  - @brains/http-host@0.2.0-alpha.762
  - @brains/plugins@0.2.0-alpha.762
  - @brains/recurring-checks@0.2.0-alpha.762
  - @brains/runtime-state@0.2.0-alpha.762
  - @brains/scheduler@0.2.0-alpha.762
  - @brains/templates@0.2.0-alpha.762

## 0.2.0-alpha.761

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.761
  - @brains/contracts@0.2.0-alpha.761
  - @brains/image@0.2.0-alpha.761
  - @brains/operation-context@0.2.0-alpha.761
  - @brains/site-composition@0.2.0-alpha.761
  - @brains/utils@0.2.0-alpha.761
  - @brains/http-host@0.2.0-alpha.761
  - @brains/plugins@0.2.0-alpha.761
  - @brains/recurring-checks@0.2.0-alpha.761
  - @brains/runtime-state@0.2.0-alpha.761
  - @brains/scheduler@0.2.0-alpha.761
  - @brains/templates@0.2.0-alpha.761

## 0.2.0-alpha.760

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.760
  - @brains/contracts@0.2.0-alpha.760
  - @brains/image@0.2.0-alpha.760
  - @brains/operation-context@0.2.0-alpha.760
  - @brains/site-composition@0.2.0-alpha.760
  - @brains/utils@0.2.0-alpha.760
  - @brains/http-host@0.2.0-alpha.760
  - @brains/plugins@0.2.0-alpha.760
  - @brains/recurring-checks@0.2.0-alpha.760
  - @brains/runtime-state@0.2.0-alpha.760
  - @brains/scheduler@0.2.0-alpha.760
  - @brains/templates@0.2.0-alpha.760

## 0.2.0-alpha.759

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.759
  - @brains/contracts@0.2.0-alpha.759
  - @brains/image@0.2.0-alpha.759
  - @brains/operation-context@0.2.0-alpha.759
  - @brains/site-composition@0.2.0-alpha.759
  - @brains/utils@0.2.0-alpha.759
  - @brains/http-host@0.2.0-alpha.759
  - @brains/plugins@0.2.0-alpha.759
  - @brains/recurring-checks@0.2.0-alpha.759
  - @brains/runtime-state@0.2.0-alpha.759
  - @brains/scheduler@0.2.0-alpha.759
  - @brains/templates@0.2.0-alpha.759

## 0.2.0-alpha.758

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.758
  - @brains/contracts@0.2.0-alpha.758
  - @brains/image@0.2.0-alpha.758
  - @brains/operation-context@0.2.0-alpha.758
  - @brains/site-composition@0.2.0-alpha.758
  - @brains/utils@0.2.0-alpha.758
  - @brains/http-host@0.2.0-alpha.758
  - @brains/plugins@0.2.0-alpha.758
  - @brains/recurring-checks@0.2.0-alpha.758
  - @brains/runtime-state@0.2.0-alpha.758
  - @brains/scheduler@0.2.0-alpha.758
  - @brains/templates@0.2.0-alpha.758

## 0.2.0-alpha.757

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.757
  - @brains/contracts@0.2.0-alpha.757
  - @brains/image@0.2.0-alpha.757
  - @brains/operation-context@0.2.0-alpha.757
  - @brains/site-composition@0.2.0-alpha.757
  - @brains/utils@0.2.0-alpha.757
  - @brains/http-host@0.2.0-alpha.757
  - @brains/plugins@0.2.0-alpha.757
  - @brains/recurring-checks@0.2.0-alpha.757
  - @brains/runtime-state@0.2.0-alpha.757
  - @brains/scheduler@0.2.0-alpha.757
  - @brains/templates@0.2.0-alpha.757

## 0.2.0-alpha.756

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.756
  - @brains/contracts@0.2.0-alpha.756
  - @brains/image@0.2.0-alpha.756
  - @brains/operation-context@0.2.0-alpha.756
  - @brains/site-composition@0.2.0-alpha.756
  - @brains/utils@0.2.0-alpha.756
  - @brains/http-host@0.2.0-alpha.756
  - @brains/plugins@0.2.0-alpha.756
  - @brains/recurring-checks@0.2.0-alpha.756
  - @brains/runtime-state@0.2.0-alpha.756
  - @brains/scheduler@0.2.0-alpha.756
  - @brains/templates@0.2.0-alpha.756

## 0.2.0-alpha.755

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.755
  - @brains/contracts@0.2.0-alpha.755
  - @brains/image@0.2.0-alpha.755
  - @brains/operation-context@0.2.0-alpha.755
  - @brains/site-composition@0.2.0-alpha.755
  - @brains/utils@0.2.0-alpha.755
  - @brains/http-host@0.2.0-alpha.755
  - @brains/plugins@0.2.0-alpha.755
  - @brains/recurring-checks@0.2.0-alpha.755
  - @brains/runtime-state@0.2.0-alpha.755
  - @brains/scheduler@0.2.0-alpha.755
  - @brains/templates@0.2.0-alpha.755

## 0.2.0-alpha.754

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.754
  - @brains/contracts@0.2.0-alpha.754
  - @brains/image@0.2.0-alpha.754
  - @brains/operation-context@0.2.0-alpha.754
  - @brains/site-composition@0.2.0-alpha.754
  - @brains/utils@0.2.0-alpha.754
  - @brains/http-host@0.2.0-alpha.754
  - @brains/plugins@0.2.0-alpha.754
  - @brains/recurring-checks@0.2.0-alpha.754
  - @brains/runtime-state@0.2.0-alpha.754
  - @brains/scheduler@0.2.0-alpha.754
  - @brains/templates@0.2.0-alpha.754

## 0.2.0-alpha.753

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.753
  - @brains/contracts@0.2.0-alpha.753
  - @brains/image@0.2.0-alpha.753
  - @brains/operation-context@0.2.0-alpha.753
  - @brains/site-composition@0.2.0-alpha.753
  - @brains/utils@0.2.0-alpha.753
  - @brains/http-host@0.2.0-alpha.753
  - @brains/plugins@0.2.0-alpha.753
  - @brains/recurring-checks@0.2.0-alpha.753
  - @brains/runtime-state@0.2.0-alpha.753
  - @brains/scheduler@0.2.0-alpha.753
  - @brains/templates@0.2.0-alpha.753

## 0.2.0-alpha.752

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.752
  - @brains/image@0.2.0-alpha.752
  - @brains/http-host@0.2.0-alpha.752
  - @brains/atproto-contracts@0.2.0-alpha.752
  - @brains/contracts@0.2.0-alpha.752
  - @brains/operation-context@0.2.0-alpha.752
  - @brains/site-composition@0.2.0-alpha.752
  - @brains/utils@0.2.0-alpha.752
  - @brains/recurring-checks@0.2.0-alpha.752
  - @brains/runtime-state@0.2.0-alpha.752
  - @brains/scheduler@0.2.0-alpha.752
  - @brains/templates@0.2.0-alpha.752

## 0.2.0-alpha.751

### Patch Changes

- [#1010](https://github.com/rizom-ai/brains/pull/1010) [`d418e07`](https://github.com/rizom-ai/brains/commit/d418e07980b6e04278135d66bb0d9538bd0839bf) Thanks [@yeehaa123](https://github.com/yeehaa123)! - system_status no longer names the dashboard as an example surface, and tells the agent to report only the paths it lists. Asked for a surface the status does not list, the agent says its path was not reported instead of guessing one, such as a dashboard path a brain does not serve.
- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.751
  - @brains/contracts@0.2.0-alpha.751
  - @brains/image@0.2.0-alpha.751
  - @brains/operation-context@0.2.0-alpha.751
  - @brains/site-composition@0.2.0-alpha.751
  - @brains/utils@0.2.0-alpha.751
  - @brains/http-host@0.2.0-alpha.751
  - @brains/plugins@0.2.0-alpha.751
  - @brains/recurring-checks@0.2.0-alpha.751
  - @brains/runtime-state@0.2.0-alpha.751
  - @brains/scheduler@0.2.0-alpha.751
  - @brains/templates@0.2.0-alpha.751

## 0.2.0-alpha.750

### Patch Changes

- [#1009](https://github.com/rizom-ai/brains/pull/1009) [`9ab415d`](https://github.com/rizom-ai/brains/commit/9ab415d6281ec94491c30b645651738084eb55a7) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The agent's tool choice holds on requests it used to settle by chance:

  - An uploaded file the user asks to turn into a note is always extracted with system_create on the upload, transform extract-markdown, never generated from, however little text it holds; the document instructions say the same for uploaded PDFs.
  - An upload saved without a title the user named takes the first heading of the file as its title, instead of a title guessed from its filename.
  - A Trusted caller asked to delete refuses directly, without reading or searching for the target.
  - A typed search that already returned the type's entities is not repeated with a lower minScore any more than with added words.
  - A field the user did not state, such as the section of a doc, is left out for the tool to ask about, instead of filled in with a guess.
  - directory_sync syncs only when the user asks to sync, refresh, pull, or back up the content directory, so saving an attached file never starts a sync; its status says when git is not configured.

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.750
  - @brains/image@0.2.0-alpha.750
  - @brains/http-host@0.2.0-alpha.750
  - @brains/atproto-contracts@0.2.0-alpha.750
  - @brains/contracts@0.2.0-alpha.750
  - @brains/operation-context@0.2.0-alpha.750
  - @brains/site-composition@0.2.0-alpha.750
  - @brains/utils@0.2.0-alpha.750
  - @brains/recurring-checks@0.2.0-alpha.750
  - @brains/runtime-state@0.2.0-alpha.750
  - @brains/scheduler@0.2.0-alpha.750
  - @brains/templates@0.2.0-alpha.750

## 0.2.0-alpha.749

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.749
  - @brains/contracts@0.2.0-alpha.749
  - @brains/image@0.2.0-alpha.749
  - @brains/operation-context@0.2.0-alpha.749
  - @brains/site-composition@0.2.0-alpha.749
  - @brains/utils@0.2.0-alpha.749
  - @brains/http-host@0.2.0-alpha.749
  - @brains/plugins@0.2.0-alpha.749
  - @brains/recurring-checks@0.2.0-alpha.749
  - @brains/runtime-state@0.2.0-alpha.749
  - @brains/scheduler@0.2.0-alpha.749
  - @brains/templates@0.2.0-alpha.749

## 0.2.0-alpha.748

### Patch Changes

- [#1007](https://github.com/rizom-ai/brains/pull/1007) [`1769bfb`](https://github.com/rizom-ai/brains/commit/1769bfbdf261b5e966d9dd831a81ae8b691fe686) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The agent's entity-type list leaves out a type that no system tool can write or find, such as conflicts and traffic snapshots, which their own Inbox or analytics tools handle. A conflict's description no longer says only an admin resolves it: whoever made the edit settles it from the editor, and an admin settles any conflict from the Inbox.
- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.748
  - @brains/contracts@0.2.0-alpha.748
  - @brains/image@0.2.0-alpha.748
  - @brains/operation-context@0.2.0-alpha.748
  - @brains/site-composition@0.2.0-alpha.748
  - @brains/utils@0.2.0-alpha.748
  - @brains/http-host@0.2.0-alpha.748
  - @brains/plugins@0.2.0-alpha.748
  - @brains/recurring-checks@0.2.0-alpha.748
  - @brains/runtime-state@0.2.0-alpha.748
  - @brains/scheduler@0.2.0-alpha.748
  - @brains/templates@0.2.0-alpha.748

## 0.2.0-alpha.747

### Patch Changes

- Updated dependencies [[`2aaa9d1`](https://github.com/rizom-ai/brains/commit/2aaa9d14fb6facf57d4767663729d8e983428f9a)]:
  - @brains/contracts@0.2.0-alpha.747
  - @brains/utils@0.2.0-alpha.747
  - @brains/atproto-contracts@0.2.0-alpha.747
  - @brains/operation-context@0.2.0-alpha.747
  - @brains/site-composition@0.2.0-alpha.747
  - @brains/http-host@0.2.0-alpha.747
  - @brains/plugins@0.2.0-alpha.747
  - @brains/templates@0.2.0-alpha.747
  - @brains/image@0.2.0-alpha.747
  - @brains/recurring-checks@0.2.0-alpha.747
  - @brains/runtime-state@0.2.0-alpha.747
  - @brains/scheduler@0.2.0-alpha.747

## 0.2.0-alpha.746

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.746
  - @brains/contracts@0.2.0-alpha.746
  - @brains/image@0.2.0-alpha.746
  - @brains/operation-context@0.2.0-alpha.746
  - @brains/site-composition@0.2.0-alpha.746
  - @brains/utils@0.2.0-alpha.746
  - @brains/http-host@0.2.0-alpha.746
  - @brains/plugins@0.2.0-alpha.746
  - @brains/recurring-checks@0.2.0-alpha.746
  - @brains/runtime-state@0.2.0-alpha.746
  - @brains/scheduler@0.2.0-alpha.746
  - @brains/templates@0.2.0-alpha.746

## 0.2.0-alpha.745

### Patch Changes

- [#1001](https://github.com/rizom-ai/brains/pull/1001) [`0875c14`](https://github.com/rizom-ai/brains/commit/0875c14c126c95e76cc5c9df7401a44412a4ef9b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A brain can describe an image for its alt text. The new `image:image-describe` job asks the image-reading model (the configured local `visionModel`, else a cloud model, which reads images itself) for one sentence of at most 125 characters, and stores it with `altSource: "generated"`. Alt text the owner wrote (`altSource: "owner"`) is never replaced; SVG images and brains with no model that reads images keep their fallback. Entity jobs reach the model through `images.canDescribe()` and `images.describe()`.
- Updated dependencies [[`f0bee6f`](https://github.com/rizom-ai/brains/commit/f0bee6f03f08ef0be00b1cd9eacfbf5393c3fb40), [`0875c14`](https://github.com/rizom-ai/brains/commit/0875c14c126c95e76cc5c9df7401a44412a4ef9b), [`8393f8e`](https://github.com/rizom-ai/brains/commit/8393f8e871f863905249e550cfae2f58c2fc4e64)]:
  - @brains/image@0.2.0-alpha.745
  - @brains/plugins@0.2.0-alpha.745
  - @brains/contracts@0.2.0-alpha.745
  - @brains/http-host@0.2.0-alpha.745
  - @brains/atproto-contracts@0.2.0-alpha.745
  - @brains/operation-context@0.2.0-alpha.745
  - @brains/site-composition@0.2.0-alpha.745
  - @brains/templates@0.2.0-alpha.745
  - @brains/recurring-checks@0.2.0-alpha.745
  - @brains/utils@0.2.0-alpha.745
  - @brains/runtime-state@0.2.0-alpha.745
  - @brains/scheduler@0.2.0-alpha.745

## 0.2.0-alpha.744

### Patch Changes

- [#1002](https://github.com/rizom-ai/brains/pull/1002) [`a4a8107`](https://github.com/rizom-ai/brains/commit/a4a810724f580cfefcf1e260b2f456ddbf8c2d0d) Thanks [@yeehaa123](https://github.com/yeehaa123)! - When a typed system_search returns that type's entities but not a detail the user asked about, the agent answers from what the results say and names what is missing, instead of searching the same type again with added words. A question about something the saved content does not state no longer costs extra model steps.
- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.744
  - @brains/contracts@0.2.0-alpha.744
  - @brains/image@0.2.0-alpha.744
  - @brains/operation-context@0.2.0-alpha.744
  - @brains/site-composition@0.2.0-alpha.744
  - @brains/utils@0.2.0-alpha.744
  - @brains/http-host@0.2.0-alpha.744
  - @brains/plugins@0.2.0-alpha.744
  - @brains/recurring-checks@0.2.0-alpha.744
  - @brains/runtime-state@0.2.0-alpha.744
  - @brains/scheduler@0.2.0-alpha.744
  - @brains/templates@0.2.0-alpha.744

## 0.2.0-alpha.743

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.743
  - @brains/contracts@0.2.0-alpha.743
  - @brains/image@0.2.0-alpha.743
  - @brains/operation-context@0.2.0-alpha.743
  - @brains/site-composition@0.2.0-alpha.743
  - @brains/utils@0.2.0-alpha.743
  - @brains/http-host@0.2.0-alpha.743
  - @brains/plugins@0.2.0-alpha.743
  - @brains/recurring-checks@0.2.0-alpha.743
  - @brains/runtime-state@0.2.0-alpha.743
  - @brains/scheduler@0.2.0-alpha.743
  - @brains/templates@0.2.0-alpha.743

## 0.2.0-alpha.742

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.742
  - @brains/image@0.2.0-alpha.742
  - @brains/plugins@0.2.0-alpha.742
  - @brains/http-host@0.2.0-alpha.742
  - @brains/contracts@0.2.0-alpha.742
  - @brains/operation-context@0.2.0-alpha.742
  - @brains/site-composition@0.2.0-alpha.742
  - @brains/utils@0.2.0-alpha.742
  - @brains/recurring-checks@0.2.0-alpha.742
  - @brains/runtime-state@0.2.0-alpha.742
  - @brains/scheduler@0.2.0-alpha.742
  - @brains/templates@0.2.0-alpha.742

## 0.2.0-alpha.741

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.741
  - @brains/contracts@0.2.0-alpha.741
  - @brains/image@0.2.0-alpha.741
  - @brains/operation-context@0.2.0-alpha.741
  - @brains/site-composition@0.2.0-alpha.741
  - @brains/utils@0.2.0-alpha.741
  - @brains/http-host@0.2.0-alpha.741
  - @brains/plugins@0.2.0-alpha.741
  - @brains/recurring-checks@0.2.0-alpha.741
  - @brains/runtime-state@0.2.0-alpha.741
  - @brains/scheduler@0.2.0-alpha.741
  - @brains/templates@0.2.0-alpha.741

## 0.2.0-alpha.740

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.740
  - @brains/contracts@0.2.0-alpha.740
  - @brains/image@0.2.0-alpha.740
  - @brains/operation-context@0.2.0-alpha.740
  - @brains/site-composition@0.2.0-alpha.740
  - @brains/utils@0.2.0-alpha.740
  - @brains/http-host@0.2.0-alpha.740
  - @brains/plugins@0.2.0-alpha.740
  - @brains/recurring-checks@0.2.0-alpha.740
  - @brains/runtime-state@0.2.0-alpha.740
  - @brains/scheduler@0.2.0-alpha.740
  - @brains/templates@0.2.0-alpha.740

## 0.2.0-alpha.739

### Patch Changes

- [#996](https://github.com/rizom-ai/brains/pull/996) [`1901b1e`](https://github.com/rizom-ai/brains/commit/1901b1e98ccce59c9bd4828f3ec86521348c96c5) Thanks [@yeehaa123](https://github.com/yeehaa123)! - system_create and system_update no longer offer the fields of an entity type the brain's action policy never lets system tools write, such as action items on create, conversation summaries on create, and analytics traffic snapshots. Every trusted and admin model call that shows those tools sends less: about 960 input tokens fewer on a team brain.
- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.739
  - @brains/contracts@0.2.0-alpha.739
  - @brains/image@0.2.0-alpha.739
  - @brains/operation-context@0.2.0-alpha.739
  - @brains/site-composition@0.2.0-alpha.739
  - @brains/utils@0.2.0-alpha.739
  - @brains/http-host@0.2.0-alpha.739
  - @brains/plugins@0.2.0-alpha.739
  - @brains/recurring-checks@0.2.0-alpha.739
  - @brains/runtime-state@0.2.0-alpha.739
  - @brains/scheduler@0.2.0-alpha.739
  - @brains/templates@0.2.0-alpha.739

## 0.2.0-alpha.738

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.738
  - @brains/contracts@0.2.0-alpha.738
  - @brains/image@0.2.0-alpha.738
  - @brains/operation-context@0.2.0-alpha.738
  - @brains/site-composition@0.2.0-alpha.738
  - @brains/utils@0.2.0-alpha.738
  - @brains/http-host@0.2.0-alpha.738
  - @brains/plugins@0.2.0-alpha.738
  - @brains/recurring-checks@0.2.0-alpha.738
  - @brains/runtime-state@0.2.0-alpha.738
  - @brains/scheduler@0.2.0-alpha.738
  - @brains/templates@0.2.0-alpha.738

## 0.2.0-alpha.737

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.737
  - @brains/contracts@0.2.0-alpha.737
  - @brains/image@0.2.0-alpha.737
  - @brains/operation-context@0.2.0-alpha.737
  - @brains/site-composition@0.2.0-alpha.737
  - @brains/utils@0.2.0-alpha.737
  - @brains/http-host@0.2.0-alpha.737
  - @brains/plugins@0.2.0-alpha.737
  - @brains/recurring-checks@0.2.0-alpha.737
  - @brains/runtime-state@0.2.0-alpha.737
  - @brains/scheduler@0.2.0-alpha.737
  - @brains/templates@0.2.0-alpha.737

## 0.2.0-alpha.736

### Patch Changes

- Updated dependencies [[`1692317`](https://github.com/rizom-ai/brains/commit/16923178f2424787d96961720f56f0a0ebaa1ab2)]:
  - @brains/plugins@0.2.0-alpha.736
  - @brains/contracts@0.2.0-alpha.736
  - @brains/image@0.2.0-alpha.736
  - @brains/http-host@0.2.0-alpha.736
  - @brains/atproto-contracts@0.2.0-alpha.736
  - @brains/operation-context@0.2.0-alpha.736
  - @brains/site-composition@0.2.0-alpha.736
  - @brains/templates@0.2.0-alpha.736
  - @brains/recurring-checks@0.2.0-alpha.736
  - @brains/utils@0.2.0-alpha.736
  - @brains/runtime-state@0.2.0-alpha.736
  - @brains/scheduler@0.2.0-alpha.736

## 0.2.0-alpha.735

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.735
  - @brains/contracts@0.2.0-alpha.735
  - @brains/image@0.2.0-alpha.735
  - @brains/operation-context@0.2.0-alpha.735
  - @brains/site-composition@0.2.0-alpha.735
  - @brains/utils@0.2.0-alpha.735
  - @brains/http-host@0.2.0-alpha.735
  - @brains/plugins@0.2.0-alpha.735
  - @brains/recurring-checks@0.2.0-alpha.735
  - @brains/runtime-state@0.2.0-alpha.735
  - @brains/scheduler@0.2.0-alpha.735
  - @brains/templates@0.2.0-alpha.735

## 0.2.0-alpha.734

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.734
  - @brains/contracts@0.2.0-alpha.734
  - @brains/image@0.2.0-alpha.734
  - @brains/operation-context@0.2.0-alpha.734
  - @brains/site-composition@0.2.0-alpha.734
  - @brains/utils@0.2.0-alpha.734
  - @brains/http-host@0.2.0-alpha.734
  - @brains/plugins@0.2.0-alpha.734
  - @brains/recurring-checks@0.2.0-alpha.734
  - @brains/runtime-state@0.2.0-alpha.734
  - @brains/scheduler@0.2.0-alpha.734
  - @brains/templates@0.2.0-alpha.734

## 0.2.0-alpha.733

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.733
  - @brains/contracts@0.2.0-alpha.733
  - @brains/image@0.2.0-alpha.733
  - @brains/operation-context@0.2.0-alpha.733
  - @brains/site-composition@0.2.0-alpha.733
  - @brains/utils@0.2.0-alpha.733
  - @brains/http-host@0.2.0-alpha.733
  - @brains/plugins@0.2.0-alpha.733
  - @brains/recurring-checks@0.2.0-alpha.733
  - @brains/runtime-state@0.2.0-alpha.733
  - @brains/scheduler@0.2.0-alpha.733
  - @brains/templates@0.2.0-alpha.733

## 0.2.0-alpha.732

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.732
  - @brains/contracts@0.2.0-alpha.732
  - @brains/image@0.2.0-alpha.732
  - @brains/operation-context@0.2.0-alpha.732
  - @brains/site-composition@0.2.0-alpha.732
  - @brains/utils@0.2.0-alpha.732
  - @brains/http-host@0.2.0-alpha.732
  - @brains/plugins@0.2.0-alpha.732
  - @brains/recurring-checks@0.2.0-alpha.732
  - @brains/runtime-state@0.2.0-alpha.732
  - @brains/scheduler@0.2.0-alpha.732
  - @brains/templates@0.2.0-alpha.732

## 0.2.0-alpha.731

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.731
  - @brains/contracts@0.2.0-alpha.731
  - @brains/image@0.2.0-alpha.731
  - @brains/operation-context@0.2.0-alpha.731
  - @brains/site-composition@0.2.0-alpha.731
  - @brains/utils@0.2.0-alpha.731
  - @brains/http-host@0.2.0-alpha.731
  - @brains/plugins@0.2.0-alpha.731
  - @brains/recurring-checks@0.2.0-alpha.731
  - @brains/runtime-state@0.2.0-alpha.731
  - @brains/scheduler@0.2.0-alpha.731
  - @brains/templates@0.2.0-alpha.731

## 0.2.0-alpha.730

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.730
  - @brains/contracts@0.2.0-alpha.730
  - @brains/image@0.2.0-alpha.730
  - @brains/operation-context@0.2.0-alpha.730
  - @brains/site-composition@0.2.0-alpha.730
  - @brains/utils@0.2.0-alpha.730
  - @brains/http-host@0.2.0-alpha.730
  - @brains/plugins@0.2.0-alpha.730
  - @brains/recurring-checks@0.2.0-alpha.730
  - @brains/runtime-state@0.2.0-alpha.730
  - @brains/scheduler@0.2.0-alpha.730
  - @brains/templates@0.2.0-alpha.730

## 0.2.0-alpha.729

### Patch Changes

- Updated dependencies [[`a4b9043`](https://github.com/rizom-ai/brains/commit/a4b9043d23201ce8519f19115771951832f00735)]:
  - @brains/plugins@0.2.0-alpha.729
  - @brains/image@0.2.0-alpha.729
  - @brains/http-host@0.2.0-alpha.729
  - @brains/atproto-contracts@0.2.0-alpha.729
  - @brains/contracts@0.2.0-alpha.729
  - @brains/operation-context@0.2.0-alpha.729
  - @brains/site-composition@0.2.0-alpha.729
  - @brains/utils@0.2.0-alpha.729
  - @brains/recurring-checks@0.2.0-alpha.729
  - @brains/runtime-state@0.2.0-alpha.729
  - @brains/scheduler@0.2.0-alpha.729
  - @brains/templates@0.2.0-alpha.729

## 0.2.0-alpha.728

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.728
  - @brains/image@0.2.0-alpha.728
  - @brains/plugins@0.2.0-alpha.728
  - @brains/http-host@0.2.0-alpha.728
  - @brains/contracts@0.2.0-alpha.728
  - @brains/operation-context@0.2.0-alpha.728
  - @brains/site-composition@0.2.0-alpha.728
  - @brains/utils@0.2.0-alpha.728
  - @brains/recurring-checks@0.2.0-alpha.728
  - @brains/runtime-state@0.2.0-alpha.728
  - @brains/scheduler@0.2.0-alpha.728
  - @brains/templates@0.2.0-alpha.728

## 0.2.0-alpha.727

### Patch Changes

- [#966](https://github.com/rizom-ai/brains/pull/966) [`a57b365`](https://github.com/rizom-ai/brains/commit/a57b365b06adc462b6c4323d17e7046119f0a90b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Notes come in two levels. A `refined-note` is one worked-out note written from one or more plain notes, which it replaces: `system_generate` with `prompt-from-source`, `entityType: "refined-note"` and the note as source writes a title, a one-sentence summary and a body from the note's text, saves it under `refined-note/`, no more visibly than the note, and then deletes the note. The confirmation names the note and says it will be removed; a caller who may not delete notes gets the delete permission error, and a failed generation keeps the note. A refined note must state its `title` and `summary`. It is in the `core` bundle; on a team brain creating and updating one needs Trusted, deleting one Admin, as for a note.

  `prompt` is optional on `prompt-from-source` for every type: without it the entity is written from the source alone, and its id is taken from the source's id. A type that uses its sources up is named after its first source with a prompt too, since there the prompt directs the writing and names nothing. The operation also takes `additionalSourceIds`, further sources of the same type, so one entity can be written from several: one refined note from three notes, with one confirmation that names all three.

  A type declares the source types its generation uses up with `config.consumesSources`. The runtime deletes those sources after the generated entity is saved, as the requester and under their delete policy, and `system_generate` refuses a source of any other type for it. A source that could not be deleted fails the job, which keeps what it wrote and names the source.

  A type declares that its records must belong somewhere with `config.requiresGroupingMembership`. Where at least one grouping applies to the type, every create and update is refused unless the file states a value in one of them; a brain with no grouping for the type asks nothing more, and a generation's placeholder is exempt. A generation of such a type that states no membership is placed by the runtime: the brain chooses one grouping and one value, from the values a closed grouping allows or the values an open one holds. A refined note declares it. A grouping in the registry now carries `multiple` and `values`, which Studio publishes from its definitions.

  Studio's library refines by hand. In a collection whose entries can be refined, each row's number is the mark it is picked with; while entries are picked the page's action is Refine instead of New, and one confirmation lists the picked entries, takes an optional direction and says they will be removed. Studio then moves to where the refined entry is written and says so until it is, and a refusal is shown in the brain's words with nothing changed. `POST /studio/api/refine` carries it, and the type list states `refinesInto` for a collection the signed-in person may refine. The system answers `generate:from-sources` on the bus with the same confirmation and refusals as `system_generate`; an approval runs only the request it was given for, so a direction stated after the confirmation opened is asked for again before it runs.

  An entity named by the name it was saved under is found when that name survives only as its id: `system_get`, `system_update`, `system_delete` and a generation's source resolve "Dashboard drop-off" to the plain note `dashboard-drop-off`, whose file states no title. An entry titled exactly so still wins.

- Updated dependencies [[`a57b365`](https://github.com/rizom-ai/brains/commit/a57b365b06adc462b6c4323d17e7046119f0a90b)]:
  - @brains/plugins@0.2.0-alpha.727
  - @brains/contracts@0.2.0-alpha.727
  - @brains/image@0.2.0-alpha.727
  - @brains/http-host@0.2.0-alpha.727
  - @brains/atproto-contracts@0.2.0-alpha.727
  - @brains/operation-context@0.2.0-alpha.727
  - @brains/site-composition@0.2.0-alpha.727
  - @brains/templates@0.2.0-alpha.727
  - @brains/recurring-checks@0.2.0-alpha.727
  - @brains/utils@0.2.0-alpha.727
  - @brains/runtime-state@0.2.0-alpha.727
  - @brains/scheduler@0.2.0-alpha.727

## 0.2.0-alpha.726

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.726
  - @brains/contracts@0.2.0-alpha.726
  - @brains/image@0.2.0-alpha.726
  - @brains/operation-context@0.2.0-alpha.726
  - @brains/site-composition@0.2.0-alpha.726
  - @brains/utils@0.2.0-alpha.726
  - @brains/http-host@0.2.0-alpha.726
  - @brains/plugins@0.2.0-alpha.726
  - @brains/recurring-checks@0.2.0-alpha.726
  - @brains/runtime-state@0.2.0-alpha.726
  - @brains/scheduler@0.2.0-alpha.726
  - @brains/templates@0.2.0-alpha.726

## 0.2.0-alpha.725

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.725
  - @brains/contracts@0.2.0-alpha.725
  - @brains/image@0.2.0-alpha.725
  - @brains/operation-context@0.2.0-alpha.725
  - @brains/site-composition@0.2.0-alpha.725
  - @brains/utils@0.2.0-alpha.725
  - @brains/http-host@0.2.0-alpha.725
  - @brains/plugins@0.2.0-alpha.725
  - @brains/recurring-checks@0.2.0-alpha.725
  - @brains/runtime-state@0.2.0-alpha.725
  - @brains/scheduler@0.2.0-alpha.725
  - @brains/templates@0.2.0-alpha.725

## 0.2.0-alpha.724

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.724
  - @brains/contracts@0.2.0-alpha.724
  - @brains/image@0.2.0-alpha.724
  - @brains/operation-context@0.2.0-alpha.724
  - @brains/site-composition@0.2.0-alpha.724
  - @brains/utils@0.2.0-alpha.724
  - @brains/http-host@0.2.0-alpha.724
  - @brains/plugins@0.2.0-alpha.724
  - @brains/recurring-checks@0.2.0-alpha.724
  - @brains/runtime-state@0.2.0-alpha.724
  - @brains/scheduler@0.2.0-alpha.724
  - @brains/templates@0.2.0-alpha.724

## 0.2.0-alpha.723

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.723
  - @brains/contracts@0.2.0-alpha.723
  - @brains/image@0.2.0-alpha.723
  - @brains/operation-context@0.2.0-alpha.723
  - @brains/site-composition@0.2.0-alpha.723
  - @brains/utils@0.2.0-alpha.723
  - @brains/http-host@0.2.0-alpha.723
  - @brains/plugins@0.2.0-alpha.723
  - @brains/recurring-checks@0.2.0-alpha.723
  - @brains/runtime-state@0.2.0-alpha.723
  - @brains/scheduler@0.2.0-alpha.723
  - @brains/templates@0.2.0-alpha.723

## 0.2.0-alpha.722

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.722
  - @brains/contracts@0.2.0-alpha.722
  - @brains/image@0.2.0-alpha.722
  - @brains/operation-context@0.2.0-alpha.722
  - @brains/site-composition@0.2.0-alpha.722
  - @brains/utils@0.2.0-alpha.722
  - @brains/http-host@0.2.0-alpha.722
  - @brains/plugins@0.2.0-alpha.722
  - @brains/recurring-checks@0.2.0-alpha.722
  - @brains/runtime-state@0.2.0-alpha.722
  - @brains/scheduler@0.2.0-alpha.722
  - @brains/templates@0.2.0-alpha.722

## 0.2.0-alpha.721

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.721
  - @brains/contracts@0.2.0-alpha.721
  - @brains/image@0.2.0-alpha.721
  - @brains/operation-context@0.2.0-alpha.721
  - @brains/site-composition@0.2.0-alpha.721
  - @brains/utils@0.2.0-alpha.721
  - @brains/http-host@0.2.0-alpha.721
  - @brains/plugins@0.2.0-alpha.721
  - @brains/recurring-checks@0.2.0-alpha.721
  - @brains/runtime-state@0.2.0-alpha.721
  - @brains/scheduler@0.2.0-alpha.721
  - @brains/templates@0.2.0-alpha.721

## 0.2.0-alpha.720

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.720
  - @brains/contracts@0.2.0-alpha.720
  - @brains/image@0.2.0-alpha.720
  - @brains/operation-context@0.2.0-alpha.720
  - @brains/site-composition@0.2.0-alpha.720
  - @brains/utils@0.2.0-alpha.720
  - @brains/http-host@0.2.0-alpha.720
  - @brains/plugins@0.2.0-alpha.720
  - @brains/recurring-checks@0.2.0-alpha.720
  - @brains/runtime-state@0.2.0-alpha.720
  - @brains/scheduler@0.2.0-alpha.720
  - @brains/templates@0.2.0-alpha.720

## 0.2.0-alpha.719

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.719
  - @brains/contracts@0.2.0-alpha.719
  - @brains/image@0.2.0-alpha.719
  - @brains/operation-context@0.2.0-alpha.719
  - @brains/site-composition@0.2.0-alpha.719
  - @brains/utils@0.2.0-alpha.719
  - @brains/http-host@0.2.0-alpha.719
  - @brains/plugins@0.2.0-alpha.719
  - @brains/recurring-checks@0.2.0-alpha.719
  - @brains/runtime-state@0.2.0-alpha.719
  - @brains/scheduler@0.2.0-alpha.719
  - @brains/templates@0.2.0-alpha.719

## 0.2.0-alpha.718

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.718
  - @brains/contracts@0.2.0-alpha.718
  - @brains/image@0.2.0-alpha.718
  - @brains/operation-context@0.2.0-alpha.718
  - @brains/site-composition@0.2.0-alpha.718
  - @brains/utils@0.2.0-alpha.718
  - @brains/http-host@0.2.0-alpha.718
  - @brains/plugins@0.2.0-alpha.718
  - @brains/recurring-checks@0.2.0-alpha.718
  - @brains/runtime-state@0.2.0-alpha.718
  - @brains/scheduler@0.2.0-alpha.718
  - @brains/templates@0.2.0-alpha.718

## 0.2.0-alpha.717

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.717
  - @brains/contracts@0.2.0-alpha.717
  - @brains/image@0.2.0-alpha.717
  - @brains/operation-context@0.2.0-alpha.717
  - @brains/site-composition@0.2.0-alpha.717
  - @brains/utils@0.2.0-alpha.717
  - @brains/http-host@0.2.0-alpha.717
  - @brains/plugins@0.2.0-alpha.717
  - @brains/recurring-checks@0.2.0-alpha.717
  - @brains/runtime-state@0.2.0-alpha.717
  - @brains/scheduler@0.2.0-alpha.717
  - @brains/templates@0.2.0-alpha.717

## 0.2.0-alpha.716

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.716
  - @brains/contracts@0.2.0-alpha.716
  - @brains/image@0.2.0-alpha.716
  - @brains/operation-context@0.2.0-alpha.716
  - @brains/site-composition@0.2.0-alpha.716
  - @brains/utils@0.2.0-alpha.716
  - @brains/http-host@0.2.0-alpha.716
  - @brains/plugins@0.2.0-alpha.716
  - @brains/recurring-checks@0.2.0-alpha.716
  - @brains/runtime-state@0.2.0-alpha.716
  - @brains/scheduler@0.2.0-alpha.716
  - @brains/templates@0.2.0-alpha.716

## 0.2.0-alpha.715

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.715
  - @brains/contracts@0.2.0-alpha.715
  - @brains/image@0.2.0-alpha.715
  - @brains/operation-context@0.2.0-alpha.715
  - @brains/site-composition@0.2.0-alpha.715
  - @brains/utils@0.2.0-alpha.715
  - @brains/http-host@0.2.0-alpha.715
  - @brains/plugins@0.2.0-alpha.715
  - @brains/recurring-checks@0.2.0-alpha.715
  - @brains/runtime-state@0.2.0-alpha.715
  - @brains/scheduler@0.2.0-alpha.715
  - @brains/templates@0.2.0-alpha.715

## 0.2.0-alpha.714

### Patch Changes

- [#954](https://github.com/rizom-ai/brains/pull/954) [`9bd95ad`](https://github.com/rizom-ai/brains/commit/9bd95ade782101ba4ead0e9686ba866c80c91bd9) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Image readers read stored references and load bytes explicitly, only for a record read at the caller's scope. Chat delivery, the Studio preview, the ATProto and social cover, site image preparation, OG composition and entity-reference expansion read the image's reference and then its bytes; a restricted image is never served through another image that shares its bytes. Studio previews stream from storage into object URLs, and its image field offers only PNG, JPEG, GIF and WebP. System reads, listings and insights that mask or ignore content no longer load image bytes.

  Directory sync exports an asset-backed image by streaming its chunks to a temporary file renamed into place, and leaves a file that already holds those bytes untouched. A markdown image file stays the image's only file: left byte for byte when it decodes to the stored bytes, rewritten as a data URL only when they change. An image awaiting its bytes writes no file, and content that is not a base64 data URL is refused instead of being decoded into a corrupt file.

- [#954](https://github.com/rizom-ai/brains/pull/954) [`3e82a18`](https://github.com/rizom-ai/brains/commit/3e82a18e9850f3257ba1683919e877110d75bdcc) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Store uploaded images as staged assets instead of data URLs. Image entities switch to asset-backed storage and leave full-text search; an upload is staged, then published with its image, and its format, media type, size and dimensions come from the bytes (25 MiB limit). A pending or failed image holds no payload. Only PNG, JPEG, GIF and WebP uploads become images.

  Entity reads take a `binaryContent` mode: the default materializes an asset reference back into the data URL inline storage returned, counted by read surface and entity type, while `"reference"` returns the stored reference. Updates and deletes through the system tools, and owned writes, read the stored reference, so they never write bytes back inline. The web chat image route reads the image at the caller's scope and streams only that image's stored chunks, and directory sync no longer re-imports an image whose file matches its stored asset.

- Updated dependencies [[`5b12579`](https://github.com/rizom-ai/brains/commit/5b12579dd395a093fc5b4d140a054eaa0321730b), [`0741d0b`](https://github.com/rizom-ai/brains/commit/0741d0bf34ec3f086221ced6f212b57256fc4ca8), [`2bfaa22`](https://github.com/rizom-ai/brains/commit/2bfaa22afbd9afc63918c495698ad93d12de063f), [`9bd95ad`](https://github.com/rizom-ai/brains/commit/9bd95ade782101ba4ead0e9686ba866c80c91bd9), [`178a524`](https://github.com/rizom-ai/brains/commit/178a524e797981b5435c8bdec297ee48bd374651), [`3e82a18`](https://github.com/rizom-ai/brains/commit/3e82a18e9850f3257ba1683919e877110d75bdcc)]:
  - @brains/image@0.2.0-alpha.714
  - @brains/plugins@0.2.0-alpha.714
  - @brains/atproto-contracts@0.2.0-alpha.714
  - @brains/http-host@0.2.0-alpha.714
  - @brains/contracts@0.2.0-alpha.714
  - @brains/operation-context@0.2.0-alpha.714
  - @brains/site-composition@0.2.0-alpha.714
  - @brains/utils@0.2.0-alpha.714
  - @brains/recurring-checks@0.2.0-alpha.714
  - @brains/runtime-state@0.2.0-alpha.714
  - @brains/scheduler@0.2.0-alpha.714
  - @brains/templates@0.2.0-alpha.714

## 0.2.0-alpha.713

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.713
  - @brains/contracts@0.2.0-alpha.713
  - @brains/image@0.2.0-alpha.713
  - @brains/operation-context@0.2.0-alpha.713
  - @brains/site-composition@0.2.0-alpha.713
  - @brains/utils@0.2.0-alpha.713
  - @brains/http-host@0.2.0-alpha.713
  - @brains/plugins@0.2.0-alpha.713
  - @brains/recurring-checks@0.2.0-alpha.713
  - @brains/runtime-state@0.2.0-alpha.713
  - @brains/scheduler@0.2.0-alpha.713
  - @brains/templates@0.2.0-alpha.713

## 0.2.0-alpha.712

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.712
  - @brains/contracts@0.2.0-alpha.712
  - @brains/image@0.2.0-alpha.712
  - @brains/operation-context@0.2.0-alpha.712
  - @brains/site-composition@0.2.0-alpha.712
  - @brains/utils@0.2.0-alpha.712
  - @brains/http-host@0.2.0-alpha.712
  - @brains/plugins@0.2.0-alpha.712
  - @brains/recurring-checks@0.2.0-alpha.712
  - @brains/runtime-state@0.2.0-alpha.712
  - @brains/scheduler@0.2.0-alpha.712
  - @brains/templates@0.2.0-alpha.712

## 0.2.0-alpha.711

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.711
  - @brains/contracts@0.2.0-alpha.711
  - @brains/image@0.2.0-alpha.711
  - @brains/operation-context@0.2.0-alpha.711
  - @brains/site-composition@0.2.0-alpha.711
  - @brains/utils@0.2.0-alpha.711
  - @brains/http-host@0.2.0-alpha.711
  - @brains/plugins@0.2.0-alpha.711
  - @brains/recurring-checks@0.2.0-alpha.711
  - @brains/runtime-state@0.2.0-alpha.711
  - @brains/scheduler@0.2.0-alpha.711
  - @brains/templates@0.2.0-alpha.711

## 0.2.0-alpha.710

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.710
  - @brains/contracts@0.2.0-alpha.710
  - @brains/image@0.2.0-alpha.710
  - @brains/operation-context@0.2.0-alpha.710
  - @brains/site-composition@0.2.0-alpha.710
  - @brains/utils@0.2.0-alpha.710
  - @brains/http-host@0.2.0-alpha.710
  - @brains/plugins@0.2.0-alpha.710
  - @brains/recurring-checks@0.2.0-alpha.710
  - @brains/runtime-state@0.2.0-alpha.710
  - @brains/scheduler@0.2.0-alpha.710
  - @brains/templates@0.2.0-alpha.710

## 0.2.0-alpha.709

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.709
  - @brains/contracts@0.2.0-alpha.709
  - @brains/image@0.2.0-alpha.709
  - @brains/operation-context@0.2.0-alpha.709
  - @brains/site-composition@0.2.0-alpha.709
  - @brains/utils@0.2.0-alpha.709
  - @brains/http-host@0.2.0-alpha.709
  - @brains/plugins@0.2.0-alpha.709
  - @brains/recurring-checks@0.2.0-alpha.709
  - @brains/runtime-state@0.2.0-alpha.709
  - @brains/scheduler@0.2.0-alpha.709
  - @brains/templates@0.2.0-alpha.709

## 0.2.0-alpha.708

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.708
  - @brains/contracts@0.2.0-alpha.708
  - @brains/image@0.2.0-alpha.708
  - @brains/operation-context@0.2.0-alpha.708
  - @brains/site-composition@0.2.0-alpha.708
  - @brains/utils@0.2.0-alpha.708
  - @brains/http-host@0.2.0-alpha.708
  - @brains/plugins@0.2.0-alpha.708
  - @brains/recurring-checks@0.2.0-alpha.708
  - @brains/runtime-state@0.2.0-alpha.708
  - @brains/scheduler@0.2.0-alpha.708
  - @brains/templates@0.2.0-alpha.708

## 0.2.0-alpha.707

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.707
  - @brains/contracts@0.2.0-alpha.707
  - @brains/image@0.2.0-alpha.707
  - @brains/operation-context@0.2.0-alpha.707
  - @brains/site-composition@0.2.0-alpha.707
  - @brains/utils@0.2.0-alpha.707
  - @brains/http-host@0.2.0-alpha.707
  - @brains/plugins@0.2.0-alpha.707
  - @brains/recurring-checks@0.2.0-alpha.707
  - @brains/runtime-state@0.2.0-alpha.707
  - @brains/scheduler@0.2.0-alpha.707
  - @brains/templates@0.2.0-alpha.707

## 0.2.0-alpha.706

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.706
  - @brains/contracts@0.2.0-alpha.706
  - @brains/image@0.2.0-alpha.706
  - @brains/operation-context@0.2.0-alpha.706
  - @brains/site-composition@0.2.0-alpha.706
  - @brains/utils@0.2.0-alpha.706
  - @brains/http-host@0.2.0-alpha.706
  - @brains/plugins@0.2.0-alpha.706
  - @brains/recurring-checks@0.2.0-alpha.706
  - @brains/runtime-state@0.2.0-alpha.706
  - @brains/scheduler@0.2.0-alpha.706
  - @brains/templates@0.2.0-alpha.706

## 0.2.0-alpha.705

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.705
  - @brains/contracts@0.2.0-alpha.705
  - @brains/image@0.2.0-alpha.705
  - @brains/operation-context@0.2.0-alpha.705
  - @brains/site-composition@0.2.0-alpha.705
  - @brains/utils@0.2.0-alpha.705
  - @brains/http-host@0.2.0-alpha.705
  - @brains/plugins@0.2.0-alpha.705
  - @brains/recurring-checks@0.2.0-alpha.705
  - @brains/runtime-state@0.2.0-alpha.705
  - @brains/scheduler@0.2.0-alpha.705
  - @brains/templates@0.2.0-alpha.705

## 0.2.0-alpha.704

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.704
  - @brains/contracts@0.2.0-alpha.704
  - @brains/image@0.2.0-alpha.704
  - @brains/operation-context@0.2.0-alpha.704
  - @brains/site-composition@0.2.0-alpha.704
  - @brains/utils@0.2.0-alpha.704
  - @brains/http-host@0.2.0-alpha.704
  - @brains/plugins@0.2.0-alpha.704
  - @brains/recurring-checks@0.2.0-alpha.704
  - @brains/runtime-state@0.2.0-alpha.704
  - @brains/scheduler@0.2.0-alpha.704
  - @brains/templates@0.2.0-alpha.704

## 0.2.0-alpha.703

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.703
  - @brains/contracts@0.2.0-alpha.703
  - @brains/image@0.2.0-alpha.703
  - @brains/operation-context@0.2.0-alpha.703
  - @brains/site-composition@0.2.0-alpha.703
  - @brains/utils@0.2.0-alpha.703
  - @brains/http-host@0.2.0-alpha.703
  - @brains/plugins@0.2.0-alpha.703
  - @brains/recurring-checks@0.2.0-alpha.703
  - @brains/runtime-state@0.2.0-alpha.703
  - @brains/scheduler@0.2.0-alpha.703
  - @brains/templates@0.2.0-alpha.703

## 0.2.0-alpha.702

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.702
  - @brains/contracts@0.2.0-alpha.702
  - @brains/image@0.2.0-alpha.702
  - @brains/operation-context@0.2.0-alpha.702
  - @brains/site-composition@0.2.0-alpha.702
  - @brains/utils@0.2.0-alpha.702
  - @brains/http-host@0.2.0-alpha.702
  - @brains/plugins@0.2.0-alpha.702
  - @brains/recurring-checks@0.2.0-alpha.702
  - @brains/runtime-state@0.2.0-alpha.702
  - @brains/scheduler@0.2.0-alpha.702
  - @brains/templates@0.2.0-alpha.702

## 0.2.0-alpha.701

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.701
  - @brains/contracts@0.2.0-alpha.701
  - @brains/image@0.2.0-alpha.701
  - @brains/operation-context@0.2.0-alpha.701
  - @brains/site-composition@0.2.0-alpha.701
  - @brains/utils@0.2.0-alpha.701
  - @brains/http-host@0.2.0-alpha.701
  - @brains/plugins@0.2.0-alpha.701
  - @brains/recurring-checks@0.2.0-alpha.701
  - @brains/runtime-state@0.2.0-alpha.701
  - @brains/scheduler@0.2.0-alpha.701
  - @brains/templates@0.2.0-alpha.701

## 0.2.0-alpha.700

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.700
  - @brains/contracts@0.2.0-alpha.700
  - @brains/image@0.2.0-alpha.700
  - @brains/operation-context@0.2.0-alpha.700
  - @brains/site-composition@0.2.0-alpha.700
  - @brains/utils@0.2.0-alpha.700
  - @brains/http-host@0.2.0-alpha.700
  - @brains/plugins@0.2.0-alpha.700
  - @brains/recurring-checks@0.2.0-alpha.700
  - @brains/runtime-state@0.2.0-alpha.700
  - @brains/scheduler@0.2.0-alpha.700
  - @brains/templates@0.2.0-alpha.700

## 0.2.0-alpha.699

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.699
  - @brains/contracts@0.2.0-alpha.699
  - @brains/image@0.2.0-alpha.699
  - @brains/operation-context@0.2.0-alpha.699
  - @brains/site-composition@0.2.0-alpha.699
  - @brains/utils@0.2.0-alpha.699
  - @brains/http-host@0.2.0-alpha.699
  - @brains/plugins@0.2.0-alpha.699
  - @brains/recurring-checks@0.2.0-alpha.699
  - @brains/runtime-state@0.2.0-alpha.699
  - @brains/scheduler@0.2.0-alpha.699
  - @brains/templates@0.2.0-alpha.699

## 0.2.0-alpha.698

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.698
  - @brains/contracts@0.2.0-alpha.698
  - @brains/image@0.2.0-alpha.698
  - @brains/operation-context@0.2.0-alpha.698
  - @brains/site-composition@0.2.0-alpha.698
  - @brains/utils@0.2.0-alpha.698
  - @brains/http-host@0.2.0-alpha.698
  - @brains/plugins@0.2.0-alpha.698
  - @brains/recurring-checks@0.2.0-alpha.698
  - @brains/runtime-state@0.2.0-alpha.698
  - @brains/scheduler@0.2.0-alpha.698
  - @brains/templates@0.2.0-alpha.698

## 0.2.0-alpha.697

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.697
  - @brains/contracts@0.2.0-alpha.697
  - @brains/image@0.2.0-alpha.697
  - @brains/operation-context@0.2.0-alpha.697
  - @brains/site-composition@0.2.0-alpha.697
  - @brains/utils@0.2.0-alpha.697
  - @brains/http-host@0.2.0-alpha.697
  - @brains/plugins@0.2.0-alpha.697
  - @brains/recurring-checks@0.2.0-alpha.697
  - @brains/runtime-state@0.2.0-alpha.697
  - @brains/scheduler@0.2.0-alpha.697
  - @brains/templates@0.2.0-alpha.697

## 0.2.0-alpha.696

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.696
  - @brains/contracts@0.2.0-alpha.696
  - @brains/image@0.2.0-alpha.696
  - @brains/operation-context@0.2.0-alpha.696
  - @brains/site-composition@0.2.0-alpha.696
  - @brains/utils@0.2.0-alpha.696
  - @brains/http-host@0.2.0-alpha.696
  - @brains/plugins@0.2.0-alpha.696
  - @brains/recurring-checks@0.2.0-alpha.696
  - @brains/runtime-state@0.2.0-alpha.696
  - @brains/scheduler@0.2.0-alpha.696
  - @brains/templates@0.2.0-alpha.696

## 0.2.0-alpha.695

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.695
  - @brains/contracts@0.2.0-alpha.695
  - @brains/image@0.2.0-alpha.695
  - @brains/operation-context@0.2.0-alpha.695
  - @brains/site-composition@0.2.0-alpha.695
  - @brains/utils@0.2.0-alpha.695
  - @brains/http-host@0.2.0-alpha.695
  - @brains/plugins@0.2.0-alpha.695
  - @brains/recurring-checks@0.2.0-alpha.695
  - @brains/runtime-state@0.2.0-alpha.695
  - @brains/scheduler@0.2.0-alpha.695
  - @brains/templates@0.2.0-alpha.695

## 0.2.0-alpha.694

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.694
  - @brains/contracts@0.2.0-alpha.694
  - @brains/image@0.2.0-alpha.694
  - @brains/operation-context@0.2.0-alpha.694
  - @brains/site-composition@0.2.0-alpha.694
  - @brains/utils@0.2.0-alpha.694
  - @brains/http-host@0.2.0-alpha.694
  - @brains/plugins@0.2.0-alpha.694
  - @brains/recurring-checks@0.2.0-alpha.694
  - @brains/runtime-state@0.2.0-alpha.694
  - @brains/scheduler@0.2.0-alpha.694
  - @brains/templates@0.2.0-alpha.694

## 0.2.0-alpha.693

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.693
  - @brains/contracts@0.2.0-alpha.693
  - @brains/image@0.2.0-alpha.693
  - @brains/operation-context@0.2.0-alpha.693
  - @brains/site-composition@0.2.0-alpha.693
  - @brains/utils@0.2.0-alpha.693
  - @brains/http-host@0.2.0-alpha.693
  - @brains/plugins@0.2.0-alpha.693
  - @brains/recurring-checks@0.2.0-alpha.693
  - @brains/runtime-state@0.2.0-alpha.693
  - @brains/scheduler@0.2.0-alpha.693
  - @brains/templates@0.2.0-alpha.693

## 0.2.0-alpha.692

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.692
  - @brains/contracts@0.2.0-alpha.692
  - @brains/image@0.2.0-alpha.692
  - @brains/operation-context@0.2.0-alpha.692
  - @brains/site-composition@0.2.0-alpha.692
  - @brains/utils@0.2.0-alpha.692
  - @brains/http-host@0.2.0-alpha.692
  - @brains/plugins@0.2.0-alpha.692
  - @brains/recurring-checks@0.2.0-alpha.692
  - @brains/runtime-state@0.2.0-alpha.692
  - @brains/scheduler@0.2.0-alpha.692
  - @brains/templates@0.2.0-alpha.692

## 0.2.0-alpha.691

### Patch Changes

- Updated dependencies [[`dd6b1c7`](https://github.com/rizom-ai/brains/commit/dd6b1c722f7502a7fcfb2915a35dbf578a136298)]:
  - @brains/contracts@0.2.0-alpha.691
  - @brains/plugins@0.2.0-alpha.691
  - @brains/atproto-contracts@0.2.0-alpha.691
  - @brains/operation-context@0.2.0-alpha.691
  - @brains/site-composition@0.2.0-alpha.691
  - @brains/http-host@0.2.0-alpha.691
  - @brains/templates@0.2.0-alpha.691
  - @brains/image@0.2.0-alpha.691
  - @brains/recurring-checks@0.2.0-alpha.691
  - @brains/utils@0.2.0-alpha.691
  - @brains/runtime-state@0.2.0-alpha.691
  - @brains/scheduler@0.2.0-alpha.691

## 0.2.0-alpha.690

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.690
  - @brains/contracts@0.2.0-alpha.690
  - @brains/image@0.2.0-alpha.690
  - @brains/operation-context@0.2.0-alpha.690
  - @brains/site-composition@0.2.0-alpha.690
  - @brains/utils@0.2.0-alpha.690
  - @brains/http-host@0.2.0-alpha.690
  - @brains/plugins@0.2.0-alpha.690
  - @brains/recurring-checks@0.2.0-alpha.690
  - @brains/runtime-state@0.2.0-alpha.690
  - @brains/scheduler@0.2.0-alpha.690
  - @brains/templates@0.2.0-alpha.690

## 0.2.0-alpha.689

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.689
  - @brains/contracts@0.2.0-alpha.689
  - @brains/image@0.2.0-alpha.689
  - @brains/operation-context@0.2.0-alpha.689
  - @brains/site-composition@0.2.0-alpha.689
  - @brains/utils@0.2.0-alpha.689
  - @brains/http-host@0.2.0-alpha.689
  - @brains/plugins@0.2.0-alpha.689
  - @brains/recurring-checks@0.2.0-alpha.689
  - @brains/runtime-state@0.2.0-alpha.689
  - @brains/scheduler@0.2.0-alpha.689
  - @brains/templates@0.2.0-alpha.689

## 0.2.0-alpha.688

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.688
  - @brains/contracts@0.2.0-alpha.688
  - @brains/image@0.2.0-alpha.688
  - @brains/operation-context@0.2.0-alpha.688
  - @brains/site-composition@0.2.0-alpha.688
  - @brains/utils@0.2.0-alpha.688
  - @brains/http-host@0.2.0-alpha.688
  - @brains/plugins@0.2.0-alpha.688
  - @brains/recurring-checks@0.2.0-alpha.688
  - @brains/runtime-state@0.2.0-alpha.688
  - @brains/scheduler@0.2.0-alpha.688
  - @brains/templates@0.2.0-alpha.688

## 0.2.0-alpha.687

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.687
  - @brains/contracts@0.2.0-alpha.687
  - @brains/image@0.2.0-alpha.687
  - @brains/operation-context@0.2.0-alpha.687
  - @brains/site-composition@0.2.0-alpha.687
  - @brains/utils@0.2.0-alpha.687
  - @brains/http-host@0.2.0-alpha.687
  - @brains/plugins@0.2.0-alpha.687
  - @brains/recurring-checks@0.2.0-alpha.687
  - @brains/runtime-state@0.2.0-alpha.687
  - @brains/scheduler@0.2.0-alpha.687
  - @brains/templates@0.2.0-alpha.687

## 0.2.0-alpha.686

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.686
  - @brains/contracts@0.2.0-alpha.686
  - @brains/image@0.2.0-alpha.686
  - @brains/operation-context@0.2.0-alpha.686
  - @brains/site-composition@0.2.0-alpha.686
  - @brains/utils@0.2.0-alpha.686
  - @brains/http-host@0.2.0-alpha.686
  - @brains/plugins@0.2.0-alpha.686
  - @brains/recurring-checks@0.2.0-alpha.686
  - @brains/runtime-state@0.2.0-alpha.686
  - @brains/scheduler@0.2.0-alpha.686
  - @brains/templates@0.2.0-alpha.686

## 0.2.0-alpha.685

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.685
  - @brains/contracts@0.2.0-alpha.685
  - @brains/image@0.2.0-alpha.685
  - @brains/operation-context@0.2.0-alpha.685
  - @brains/site-composition@0.2.0-alpha.685
  - @brains/utils@0.2.0-alpha.685
  - @brains/http-host@0.2.0-alpha.685
  - @brains/plugins@0.2.0-alpha.685
  - @brains/recurring-checks@0.2.0-alpha.685
  - @brains/runtime-state@0.2.0-alpha.685
  - @brains/scheduler@0.2.0-alpha.685
  - @brains/templates@0.2.0-alpha.685

## 0.2.0-alpha.684

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.684
  - @brains/contracts@0.2.0-alpha.684
  - @brains/image@0.2.0-alpha.684
  - @brains/operation-context@0.2.0-alpha.684
  - @brains/site-composition@0.2.0-alpha.684
  - @brains/utils@0.2.0-alpha.684
  - @brains/http-host@0.2.0-alpha.684
  - @brains/plugins@0.2.0-alpha.684
  - @brains/recurring-checks@0.2.0-alpha.684
  - @brains/runtime-state@0.2.0-alpha.684
  - @brains/scheduler@0.2.0-alpha.684
  - @brains/templates@0.2.0-alpha.684

## 0.2.0-alpha.683

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.683
  - @brains/contracts@0.2.0-alpha.683
  - @brains/image@0.2.0-alpha.683
  - @brains/operation-context@0.2.0-alpha.683
  - @brains/site-composition@0.2.0-alpha.683
  - @brains/utils@0.2.0-alpha.683
  - @brains/http-host@0.2.0-alpha.683
  - @brains/plugins@0.2.0-alpha.683
  - @brains/recurring-checks@0.2.0-alpha.683
  - @brains/runtime-state@0.2.0-alpha.683
  - @brains/scheduler@0.2.0-alpha.683
  - @brains/templates@0.2.0-alpha.683

## 0.2.0-alpha.682

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.682
  - @brains/contracts@0.2.0-alpha.682
  - @brains/image@0.2.0-alpha.682
  - @brains/operation-context@0.2.0-alpha.682
  - @brains/site-composition@0.2.0-alpha.682
  - @brains/utils@0.2.0-alpha.682
  - @brains/http-host@0.2.0-alpha.682
  - @brains/plugins@0.2.0-alpha.682
  - @brains/recurring-checks@0.2.0-alpha.682
  - @brains/runtime-state@0.2.0-alpha.682
  - @brains/scheduler@0.2.0-alpha.682
  - @brains/templates@0.2.0-alpha.682

## 0.2.0-alpha.681

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.681
  - @brains/contracts@0.2.0-alpha.681
  - @brains/image@0.2.0-alpha.681
  - @brains/operation-context@0.2.0-alpha.681
  - @brains/site-composition@0.2.0-alpha.681
  - @brains/utils@0.2.0-alpha.681
  - @brains/http-host@0.2.0-alpha.681
  - @brains/plugins@0.2.0-alpha.681
  - @brains/recurring-checks@0.2.0-alpha.681
  - @brains/runtime-state@0.2.0-alpha.681
  - @brains/scheduler@0.2.0-alpha.681
  - @brains/templates@0.2.0-alpha.681

## 0.2.0-alpha.680

### Patch Changes

- [#786](https://github.com/rizom-ai/brains/pull/786) [`212e346`](https://github.com/rizom-ai/brains/commit/212e34652bb525cab2a0f9eb0812f9caa288f413) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `brain.yaml` takes `embeddingModel` to choose the model that builds the semantic index: `openai:text-embedding-3-small` (the default) or `openai:text-embedding-3-large`. The index records the model, dimensions and prompt revision it was built with; at the next start after `embeddingModel` changes, the brain drops the index, re-embeds every entity with the new model, and holds chat until the rebuilt index is ready. Existing indexes are read as `text-embedding-3-small` and are kept. A `provider:` prefix on `model` is now kept, and a text or embedding model of an unknown provider, or an embedding model without a profile, fails config validation instead of falling back to Anthropic. Guest pricing covers `text-embedding-3-large`, and embedding usage is logged under the configured model.

  An embedding that failed for good, for example during a provider outage longer than the job retries, is retried at the next start instead of being skipped until its content changes; restarting the brain after an outage completes its index.

- [#786](https://github.com/rizom-ai/brains/pull/786) [`b0cc6e4`](https://github.com/rizom-ai/brains/commit/b0cc6e41d1e84468bd3c8536796bc95a2fdea856) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `embeddingModel: local:embeddinggemma-2:270m` indexes with Google's EmbeddingGemma 2 from a model runtime next to the brain: any server with the OpenAI-compatible `/v1/embeddings` API at `modelRuntime.url` in `brain.yaml`, such as Ollama (`ollama pull embeddinggemma-2:270m`). Queries and documents are framed with the model's retrieval prompts, documents carry their title, and long documents are chunked within the runtime's default 2,048-token context. A `local:` model without `modelRuntime.url` fails config validation. Bare `llama`, `mistral`, `phi-` and `qwen` model names now resolve to the `local` provider.

  Guest turns price embeddings from the local model runtime at zero.

  `local:nomic-embed-text:v1.5` is also supported, with its `search_query:`/`search_document:` prefixes.

- [#786](https://github.com/rizom-ai/brains/pull/786) [`d288c2e`](https://github.com/rizom-ai/brains/commit/d288c2e8f2f94dd71a9d361c80f7d64fef8eae81) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `model: local:<name>` runs the brain's agent on a text model from the model runtime, over its OpenAI-compatible `/v1/chat/completions` API; a local text model without a model runtime URL fails config validation. Runtime model tags keep their colon (`qwen3:4b`), and evals run `local:` models without an API key.

  Object generation on a local text model sends its JSON schema to the runtime, which constrains the output to it.

  `brain start` no longer requires `AI_API_KEY` when `brain.yaml` names `local:` models for both `model` and `embeddingModel`.

  `reasoningEffort` in `brain.yaml` reaches local text models as the runtime's `reasoning_effort`; `reasoningEffort: none` turns a model's thinking off.

  A local text model thinks while it chooses its tools and answers a tool result without thinking; on a runtime that generates about 20 tokens a second this removes most of a turn's answer time. Its searches return five hits of at most 800 characters each instead of ten of 3,000, so the model reads results in seconds.

  `answerModel` in `brain.yaml` names a `local:` model that writes while `model` chooses the tools: it answers tool results and runs text and object generation, such as background derivations, so a reasoning model makes the calls and a fast one writes. The deploy pulls it with the other local models.

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.680
  - @brains/atproto-contracts@0.2.0-alpha.680
  - @brains/image@0.2.0-alpha.680
  - @brains/http-host@0.2.0-alpha.680
  - @brains/contracts@0.2.0-alpha.680
  - @brains/operation-context@0.2.0-alpha.680
  - @brains/site-composition@0.2.0-alpha.680
  - @brains/utils@0.2.0-alpha.680
  - @brains/recurring-checks@0.2.0-alpha.680
  - @brains/runtime-state@0.2.0-alpha.680
  - @brains/scheduler@0.2.0-alpha.680
  - @brains/templates@0.2.0-alpha.680

## 0.2.0-alpha.679

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.679
  - @brains/contracts@0.2.0-alpha.679
  - @brains/image@0.2.0-alpha.679
  - @brains/operation-context@0.2.0-alpha.679
  - @brains/site-composition@0.2.0-alpha.679
  - @brains/utils@0.2.0-alpha.679
  - @brains/http-host@0.2.0-alpha.679
  - @brains/plugins@0.2.0-alpha.679
  - @brains/recurring-checks@0.2.0-alpha.679
  - @brains/runtime-state@0.2.0-alpha.679
  - @brains/scheduler@0.2.0-alpha.679
  - @brains/templates@0.2.0-alpha.679

## 0.2.0-alpha.678

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.678
  - @brains/contracts@0.2.0-alpha.678
  - @brains/image@0.2.0-alpha.678
  - @brains/operation-context@0.2.0-alpha.678
  - @brains/site-composition@0.2.0-alpha.678
  - @brains/utils@0.2.0-alpha.678
  - @brains/http-host@0.2.0-alpha.678
  - @brains/plugins@0.2.0-alpha.678
  - @brains/recurring-checks@0.2.0-alpha.678
  - @brains/runtime-state@0.2.0-alpha.678
  - @brains/scheduler@0.2.0-alpha.678
  - @brains/templates@0.2.0-alpha.678

## 0.2.0-alpha.677

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.677
  - @brains/contracts@0.2.0-alpha.677
  - @brains/image@0.2.0-alpha.677
  - @brains/operation-context@0.2.0-alpha.677
  - @brains/site-composition@0.2.0-alpha.677
  - @brains/utils@0.2.0-alpha.677
  - @brains/http-host@0.2.0-alpha.677
  - @brains/plugins@0.2.0-alpha.677
  - @brains/recurring-checks@0.2.0-alpha.677
  - @brains/runtime-state@0.2.0-alpha.677
  - @brains/scheduler@0.2.0-alpha.677
  - @brains/templates@0.2.0-alpha.677

## 0.2.0-alpha.676

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.676
  - @brains/contracts@0.2.0-alpha.676
  - @brains/image@0.2.0-alpha.676
  - @brains/operation-context@0.2.0-alpha.676
  - @brains/site-composition@0.2.0-alpha.676
  - @brains/utils@0.2.0-alpha.676
  - @brains/plugins@0.2.0-alpha.676
  - @brains/recurring-checks@0.2.0-alpha.676
  - @brains/runtime-state@0.2.0-alpha.676
  - @brains/scheduler@0.2.0-alpha.676
  - @brains/templates@0.2.0-alpha.676

## 0.2.0-alpha.675

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.675
  - @brains/contracts@0.2.0-alpha.675
  - @brains/image@0.2.0-alpha.675
  - @brains/operation-context@0.2.0-alpha.675
  - @brains/site-composition@0.2.0-alpha.675
  - @brains/utils@0.2.0-alpha.675
  - @brains/plugins@0.2.0-alpha.675
  - @brains/recurring-checks@0.2.0-alpha.675
  - @brains/runtime-state@0.2.0-alpha.675
  - @brains/scheduler@0.2.0-alpha.675
  - @brains/templates@0.2.0-alpha.675

## 0.2.0-alpha.674

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.674
  - @brains/contracts@0.2.0-alpha.674
  - @brains/image@0.2.0-alpha.674
  - @brains/operation-context@0.2.0-alpha.674
  - @brains/site-composition@0.2.0-alpha.674
  - @brains/utils@0.2.0-alpha.674
  - @brains/plugins@0.2.0-alpha.674
  - @brains/recurring-checks@0.2.0-alpha.674
  - @brains/runtime-state@0.2.0-alpha.674
  - @brains/scheduler@0.2.0-alpha.674
  - @brains/templates@0.2.0-alpha.674

## 0.2.0-alpha.673

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.673
  - @brains/contracts@0.2.0-alpha.673
  - @brains/image@0.2.0-alpha.673
  - @brains/operation-context@0.2.0-alpha.673
  - @brains/site-composition@0.2.0-alpha.673
  - @brains/utils@0.2.0-alpha.673
  - @brains/plugins@0.2.0-alpha.673
  - @brains/recurring-checks@0.2.0-alpha.673
  - @brains/runtime-state@0.2.0-alpha.673
  - @brains/scheduler@0.2.0-alpha.673
  - @brains/templates@0.2.0-alpha.673

## 0.2.0-alpha.672

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.672
  - @brains/contracts@0.2.0-alpha.672
  - @brains/image@0.2.0-alpha.672
  - @brains/operation-context@0.2.0-alpha.672
  - @brains/site-composition@0.2.0-alpha.672
  - @brains/utils@0.2.0-alpha.672
  - @brains/plugins@0.2.0-alpha.672
  - @brains/recurring-checks@0.2.0-alpha.672
  - @brains/runtime-state@0.2.0-alpha.672
  - @brains/scheduler@0.2.0-alpha.672
  - @brains/templates@0.2.0-alpha.672

## 0.2.0-alpha.671

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.671
  - @brains/contracts@0.2.0-alpha.671
  - @brains/image@0.2.0-alpha.671
  - @brains/operation-context@0.2.0-alpha.671
  - @brains/site-composition@0.2.0-alpha.671
  - @brains/utils@0.2.0-alpha.671
  - @brains/plugins@0.2.0-alpha.671
  - @brains/recurring-checks@0.2.0-alpha.671
  - @brains/runtime-state@0.2.0-alpha.671
  - @brains/scheduler@0.2.0-alpha.671
  - @brains/templates@0.2.0-alpha.671

## 0.2.0-alpha.670

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.670
  - @brains/contracts@0.2.0-alpha.670
  - @brains/image@0.2.0-alpha.670
  - @brains/operation-context@0.2.0-alpha.670
  - @brains/site-composition@0.2.0-alpha.670
  - @brains/utils@0.2.0-alpha.670
  - @brains/plugins@0.2.0-alpha.670
  - @brains/recurring-checks@0.2.0-alpha.670
  - @brains/runtime-state@0.2.0-alpha.670
  - @brains/scheduler@0.2.0-alpha.670
  - @brains/templates@0.2.0-alpha.670

## 0.2.0-alpha.669

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.669
  - @brains/contracts@0.2.0-alpha.669
  - @brains/image@0.2.0-alpha.669
  - @brains/operation-context@0.2.0-alpha.669
  - @brains/site-composition@0.2.0-alpha.669
  - @brains/utils@0.2.0-alpha.669
  - @brains/plugins@0.2.0-alpha.669
  - @brains/recurring-checks@0.2.0-alpha.669
  - @brains/runtime-state@0.2.0-alpha.669
  - @brains/scheduler@0.2.0-alpha.669
  - @brains/templates@0.2.0-alpha.669

## 0.2.0-alpha.668

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.668
  - @brains/contracts@0.2.0-alpha.668
  - @brains/image@0.2.0-alpha.668
  - @brains/operation-context@0.2.0-alpha.668
  - @brains/site-composition@0.2.0-alpha.668
  - @brains/utils@0.2.0-alpha.668
  - @brains/plugins@0.2.0-alpha.668
  - @brains/recurring-checks@0.2.0-alpha.668
  - @brains/runtime-state@0.2.0-alpha.668
  - @brains/scheduler@0.2.0-alpha.668
  - @brains/templates@0.2.0-alpha.668

## 0.2.0-alpha.667

### Patch Changes

- [#813](https://github.com/rizom-ai/brains/pull/813) [`d726625`](https://github.com/rizom-ai/brains/commit/d72662546b43ab95f286ca2a408bc85ab677e309) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A brain whose plugin set changed while a projection wave was still running now starts. Before, the next boot failed with `Projection wave "…" graph fingerprint does not match the finalized graph` and the web process exited before it was ready. The unfinished wave is now superseded: its inputs go back to the pending queue and a fresh wave plans them against the new plugin set. Jobs the old wave had queued for a removed plugin's rules finish as superseded instead of failing through their retries, including a job that a worker on the new plugin set picks up before any sweep has superseded the wave: that job supersedes the wave itself. In a brain with separate web and worker processes, the projection sweep no longer logs `Cannot claim projection wave while "…" is running` when the other process claimed the next wave first; it leaves that wave to the process that claimed it.
- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.667
  - @brains/image@0.2.0-alpha.667
  - @brains/plugins@0.2.0-alpha.667
  - @brains/contracts@0.2.0-alpha.667
  - @brains/operation-context@0.2.0-alpha.667
  - @brains/site-composition@0.2.0-alpha.667
  - @brains/utils@0.2.0-alpha.667
  - @brains/recurring-checks@0.2.0-alpha.667
  - @brains/runtime-state@0.2.0-alpha.667
  - @brains/scheduler@0.2.0-alpha.667
  - @brains/templates@0.2.0-alpha.667

## 0.2.0-alpha.666

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.666
  - @brains/contracts@0.2.0-alpha.666
  - @brains/image@0.2.0-alpha.666
  - @brains/operation-context@0.2.0-alpha.666
  - @brains/site-composition@0.2.0-alpha.666
  - @brains/utils@0.2.0-alpha.666
  - @brains/plugins@0.2.0-alpha.666
  - @brains/recurring-checks@0.2.0-alpha.666
  - @brains/runtime-state@0.2.0-alpha.666
  - @brains/scheduler@0.2.0-alpha.666
  - @brains/templates@0.2.0-alpha.666

## 0.2.0-alpha.665

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.665
  - @brains/contracts@0.2.0-alpha.665
  - @brains/image@0.2.0-alpha.665
  - @brains/operation-context@0.2.0-alpha.665
  - @brains/site-composition@0.2.0-alpha.665
  - @brains/utils@0.2.0-alpha.665
  - @brains/plugins@0.2.0-alpha.665
  - @brains/recurring-checks@0.2.0-alpha.665
  - @brains/runtime-state@0.2.0-alpha.665
  - @brains/scheduler@0.2.0-alpha.665
  - @brains/templates@0.2.0-alpha.665

## 0.2.0-alpha.664

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.664
  - @brains/contracts@0.2.0-alpha.664
  - @brains/image@0.2.0-alpha.664
  - @brains/operation-context@0.2.0-alpha.664
  - @brains/site-composition@0.2.0-alpha.664
  - @brains/utils@0.2.0-alpha.664
  - @brains/plugins@0.2.0-alpha.664
  - @brains/recurring-checks@0.2.0-alpha.664
  - @brains/runtime-state@0.2.0-alpha.664
  - @brains/scheduler@0.2.0-alpha.664
  - @brains/templates@0.2.0-alpha.664

## 0.2.0-alpha.663

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.663
  - @brains/contracts@0.2.0-alpha.663
  - @brains/image@0.2.0-alpha.663
  - @brains/operation-context@0.2.0-alpha.663
  - @brains/site-composition@0.2.0-alpha.663
  - @brains/utils@0.2.0-alpha.663
  - @brains/plugins@0.2.0-alpha.663
  - @brains/recurring-checks@0.2.0-alpha.663
  - @brains/runtime-state@0.2.0-alpha.663
  - @brains/scheduler@0.2.0-alpha.663
  - @brains/templates@0.2.0-alpha.663

## 0.2.0-alpha.662

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.662
  - @brains/contracts@0.2.0-alpha.662
  - @brains/image@0.2.0-alpha.662
  - @brains/operation-context@0.2.0-alpha.662
  - @brains/site-composition@0.2.0-alpha.662
  - @brains/utils@0.2.0-alpha.662
  - @brains/plugins@0.2.0-alpha.662
  - @brains/recurring-checks@0.2.0-alpha.662
  - @brains/runtime-state@0.2.0-alpha.662
  - @brains/scheduler@0.2.0-alpha.662
  - @brains/templates@0.2.0-alpha.662

## 0.2.0-alpha.661

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.661
  - @brains/contracts@0.2.0-alpha.661
  - @brains/image@0.2.0-alpha.661
  - @brains/operation-context@0.2.0-alpha.661
  - @brains/site-composition@0.2.0-alpha.661
  - @brains/utils@0.2.0-alpha.661
  - @brains/plugins@0.2.0-alpha.661
  - @brains/recurring-checks@0.2.0-alpha.661
  - @brains/runtime-state@0.2.0-alpha.661
  - @brains/scheduler@0.2.0-alpha.661
  - @brains/templates@0.2.0-alpha.661

## 0.2.0-alpha.660

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.660
  - @brains/contracts@0.2.0-alpha.660
  - @brains/image@0.2.0-alpha.660
  - @brains/operation-context@0.2.0-alpha.660
  - @brains/site-composition@0.2.0-alpha.660
  - @brains/utils@0.2.0-alpha.660
  - @brains/plugins@0.2.0-alpha.660
  - @brains/recurring-checks@0.2.0-alpha.660
  - @brains/runtime-state@0.2.0-alpha.660
  - @brains/scheduler@0.2.0-alpha.660
  - @brains/templates@0.2.0-alpha.660

## 0.2.0-alpha.659

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.659
  - @brains/contracts@0.2.0-alpha.659
  - @brains/image@0.2.0-alpha.659
  - @brains/operation-context@0.2.0-alpha.659
  - @brains/site-composition@0.2.0-alpha.659
  - @brains/utils@0.2.0-alpha.659
  - @brains/plugins@0.2.0-alpha.659
  - @brains/recurring-checks@0.2.0-alpha.659
  - @brains/runtime-state@0.2.0-alpha.659
  - @brains/scheduler@0.2.0-alpha.659
  - @brains/templates@0.2.0-alpha.659

## 0.2.0-alpha.658

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.658
  - @brains/contracts@0.2.0-alpha.658
  - @brains/image@0.2.0-alpha.658
  - @brains/operation-context@0.2.0-alpha.658
  - @brains/site-composition@0.2.0-alpha.658
  - @brains/utils@0.2.0-alpha.658
  - @brains/plugins@0.2.0-alpha.658
  - @brains/recurring-checks@0.2.0-alpha.658
  - @brains/runtime-state@0.2.0-alpha.658
  - @brains/scheduler@0.2.0-alpha.658
  - @brains/templates@0.2.0-alpha.658

## 0.2.0-alpha.657

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.657
  - @brains/contracts@0.2.0-alpha.657
  - @brains/image@0.2.0-alpha.657
  - @brains/operation-context@0.2.0-alpha.657
  - @brains/site-composition@0.2.0-alpha.657
  - @brains/utils@0.2.0-alpha.657
  - @brains/plugins@0.2.0-alpha.657
  - @brains/recurring-checks@0.2.0-alpha.657
  - @brains/runtime-state@0.2.0-alpha.657
  - @brains/scheduler@0.2.0-alpha.657
  - @brains/templates@0.2.0-alpha.657

## 0.2.0-alpha.656

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.656
  - @brains/contracts@0.2.0-alpha.656
  - @brains/image@0.2.0-alpha.656
  - @brains/operation-context@0.2.0-alpha.656
  - @brains/site-composition@0.2.0-alpha.656
  - @brains/utils@0.2.0-alpha.656
  - @brains/plugins@0.2.0-alpha.656
  - @brains/recurring-checks@0.2.0-alpha.656
  - @brains/runtime-state@0.2.0-alpha.656
  - @brains/scheduler@0.2.0-alpha.656
  - @brains/templates@0.2.0-alpha.656

## 0.2.0-alpha.655

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.655
  - @brains/contracts@0.2.0-alpha.655
  - @brains/image@0.2.0-alpha.655
  - @brains/operation-context@0.2.0-alpha.655
  - @brains/site-composition@0.2.0-alpha.655
  - @brains/utils@0.2.0-alpha.655
  - @brains/plugins@0.2.0-alpha.655
  - @brains/recurring-checks@0.2.0-alpha.655
  - @brains/runtime-state@0.2.0-alpha.655
  - @brains/scheduler@0.2.0-alpha.655
  - @brains/templates@0.2.0-alpha.655

## 0.2.0-alpha.654

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.654
  - @brains/contracts@0.2.0-alpha.654
  - @brains/image@0.2.0-alpha.654
  - @brains/operation-context@0.2.0-alpha.654
  - @brains/site-composition@0.2.0-alpha.654
  - @brains/utils@0.2.0-alpha.654
  - @brains/plugins@0.2.0-alpha.654
  - @brains/recurring-checks@0.2.0-alpha.654
  - @brains/runtime-state@0.2.0-alpha.654
  - @brains/scheduler@0.2.0-alpha.654
  - @brains/templates@0.2.0-alpha.654

## 0.2.0-alpha.653

### Patch Changes

- [#852](https://github.com/rizom-ai/brains/pull/852) [`8db0c6d`](https://github.com/rizom-ai/brains/commit/8db0c6dec369bceb061939f3633f3b9846ba483f) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `@rizom/brain/testing` runs a package's own tests on the runtime itself. `startTestBrain({ plugins: [use(definition)] })` starts a brain in the test's process, on the runtime's own services and a temporary storage of its own, running the packages under the name the working directory's `package.json` gives them and holding that package to its `@rizom/brain` peer range. The brain calls a tool as `brain tool` does, as its operator, and answers in the tool's public form; it asks a contract as the brain asks, serves a `Request` through the routes its packages declare, reads every stored record through an `EntityReader`, and waits for a queued job's status by the job's definition. It reaches no AI provider and computes no embeddings, and `stop()` deletes what it stored.
- Updated dependencies [[`8db0c6d`](https://github.com/rizom-ai/brains/commit/8db0c6dec369bceb061939f3633f3b9846ba483f)]:
  - @brains/plugins@0.2.0-alpha.653
  - @brains/runtime-state@0.2.0-alpha.653
  - @brains/image@0.2.0-alpha.653
  - @brains/atproto-contracts@0.2.0-alpha.653
  - @brains/recurring-checks@0.2.0-alpha.653
  - @brains/contracts@0.2.0-alpha.653
  - @brains/operation-context@0.2.0-alpha.653
  - @brains/site-composition@0.2.0-alpha.653
  - @brains/utils@0.2.0-alpha.653
  - @brains/scheduler@0.2.0-alpha.653
  - @brains/templates@0.2.0-alpha.653

## 0.2.0-alpha.652

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.652
  - @brains/contracts@0.2.0-alpha.652
  - @brains/image@0.2.0-alpha.652
  - @brains/operation-context@0.2.0-alpha.652
  - @brains/site-composition@0.2.0-alpha.652
  - @brains/utils@0.2.0-alpha.652
  - @brains/plugins@0.2.0-alpha.652
  - @brains/recurring-checks@0.2.0-alpha.652
  - @brains/runtime-state@0.2.0-alpha.652
  - @brains/scheduler@0.2.0-alpha.652
  - @brains/templates@0.2.0-alpha.652

## 0.2.0-alpha.651

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.651
  - @brains/contracts@0.2.0-alpha.651
  - @brains/image@0.2.0-alpha.651
  - @brains/operation-context@0.2.0-alpha.651
  - @brains/site-composition@0.2.0-alpha.651
  - @brains/utils@0.2.0-alpha.651
  - @brains/plugins@0.2.0-alpha.651
  - @brains/recurring-checks@0.2.0-alpha.651
  - @brains/runtime-state@0.2.0-alpha.651
  - @brains/scheduler@0.2.0-alpha.651
  - @brains/templates@0.2.0-alpha.651

## 0.2.0-alpha.650

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.650
  - @brains/contracts@0.2.0-alpha.650
  - @brains/image@0.2.0-alpha.650
  - @brains/operation-context@0.2.0-alpha.650
  - @brains/site-composition@0.2.0-alpha.650
  - @brains/utils@0.2.0-alpha.650
  - @brains/plugins@0.2.0-alpha.650
  - @brains/recurring-checks@0.2.0-alpha.650
  - @brains/runtime-state@0.2.0-alpha.650
  - @brains/scheduler@0.2.0-alpha.650
  - @brains/templates@0.2.0-alpha.650

## 0.2.0-alpha.649

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.649
  - @brains/contracts@0.2.0-alpha.649
  - @brains/image@0.2.0-alpha.649
  - @brains/operation-context@0.2.0-alpha.649
  - @brains/site-composition@0.2.0-alpha.649
  - @brains/utils@0.2.0-alpha.649
  - @brains/plugins@0.2.0-alpha.649
  - @brains/recurring-checks@0.2.0-alpha.649
  - @brains/runtime-state@0.2.0-alpha.649
  - @brains/scheduler@0.2.0-alpha.649
  - @brains/templates@0.2.0-alpha.649

## 0.2.0-alpha.648

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.648
  - @brains/contracts@0.2.0-alpha.648
  - @brains/image@0.2.0-alpha.648
  - @brains/operation-context@0.2.0-alpha.648
  - @brains/site-composition@0.2.0-alpha.648
  - @brains/utils@0.2.0-alpha.648
  - @brains/plugins@0.2.0-alpha.648
  - @brains/recurring-checks@0.2.0-alpha.648
  - @brains/runtime-state@0.2.0-alpha.648
  - @brains/scheduler@0.2.0-alpha.648
  - @brains/templates@0.2.0-alpha.648

## 0.2.0-alpha.647

### Patch Changes

- Updated dependencies [[`5be493b`](https://github.com/rizom-ai/brains/commit/5be493b073fdffbfa34d0e7cbb5c56b3755d4710), [`881a78d`](https://github.com/rizom-ai/brains/commit/881a78d94b08a4118f9b48adb5df7af50b275476), [`52e956e`](https://github.com/rizom-ai/brains/commit/52e956e691d81534c8b95fcbc944ec9bc5c08f57), [`a2e7db7`](https://github.com/rizom-ai/brains/commit/a2e7db724ee73b295aab8270caf39559ca462242), [`8a8ff2b`](https://github.com/rizom-ai/brains/commit/8a8ff2b51b74e71441aeebff7057a768152fc0de), [`468104b`](https://github.com/rizom-ai/brains/commit/468104beef91e82a3635e582396ee4d3f0d0d47b)]:
  - @brains/plugins@0.2.0-alpha.647
  - @brains/image@0.2.0-alpha.647
  - @brains/atproto-contracts@0.2.0-alpha.647
  - @brains/contracts@0.2.0-alpha.647
  - @brains/operation-context@0.2.0-alpha.647
  - @brains/site-composition@0.2.0-alpha.647
  - @brains/utils@0.2.0-alpha.647
  - @brains/recurring-checks@0.2.0-alpha.647
  - @brains/runtime-state@0.2.0-alpha.647
  - @brains/scheduler@0.2.0-alpha.647
  - @brains/templates@0.2.0-alpha.647

## 0.2.0-alpha.646

### Patch Changes

- [#845](https://github.com/rizom-ai/brains/pull/845) [`74f58e6`](https://github.com/rizom-ai/brains/commit/74f58e6a99d1b60d5323a0da623db98a43a8a8ff) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A message interface's inbound attachments are kept as chat keeps its uploads. Each is a `url` the runtime fetches or, new, a `read()` the interface answers with the bytes as a `Uint8Array`, for a platform whose media needs its credentials; never both. Only a trusted sender's or an admin's attachments are read. Each is checked by the message upload policy, kept in the runtime's shared upload store attributed to its sender and channel, and handed to the turn with an `upload` reference a later turn restores. A refused or unreadable attachment is skipped and the sender told, instead of failing the turn, and a message with nothing left to answer starts none. The shared upload store is named once, for the writers and readers that use it.
- Updated dependencies [[`d17741e`](https://github.com/rizom-ai/brains/commit/d17741ee9a90fe7a93ee10aed0fcb7e3d326a620), [`e2c6e83`](https://github.com/rizom-ai/brains/commit/e2c6e8328fb9ba84dfed78bd63933ed33efd50b0), [`74f58e6`](https://github.com/rizom-ai/brains/commit/74f58e6a99d1b60d5323a0da623db98a43a8a8ff), [`8429386`](https://github.com/rizom-ai/brains/commit/84293863b22d4be8a5cf1ac2341fd28bd13d8573), [`0e95b92`](https://github.com/rizom-ai/brains/commit/0e95b92f0a40a3b0943d8650c77321431a04b5e9)]:
  - @brains/plugins@0.2.0-alpha.646
  - @brains/image@0.2.0-alpha.646
  - @brains/atproto-contracts@0.2.0-alpha.646
  - @brains/contracts@0.2.0-alpha.646
  - @brains/operation-context@0.2.0-alpha.646
  - @brains/site-composition@0.2.0-alpha.646
  - @brains/utils@0.2.0-alpha.646
  - @brains/recurring-checks@0.2.0-alpha.646
  - @brains/runtime-state@0.2.0-alpha.646
  - @brains/scheduler@0.2.0-alpha.646
  - @brains/templates@0.2.0-alpha.646

## 0.2.0-alpha.645

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.645
  - @brains/contracts@0.2.0-alpha.645
  - @brains/image@0.2.0-alpha.645
  - @brains/operation-context@0.2.0-alpha.645
  - @brains/site-composition@0.2.0-alpha.645
  - @brains/utils@0.2.0-alpha.645
  - @brains/plugins@0.2.0-alpha.645
  - @brains/recurring-checks@0.2.0-alpha.645
  - @brains/runtime-state@0.2.0-alpha.645
  - @brains/scheduler@0.2.0-alpha.645
  - @brains/templates@0.2.0-alpha.645

## 0.2.0-alpha.644

### Patch Changes

- [#840](https://github.com/rizom-ai/brains/pull/840) [`916c62b`](https://github.com/rizom-ai/brains/commit/916c62b52017fe7c34a1ee46bd7d07f3d3d28763) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A bus contract's failure reaches the asker in its public form. `BusResult`'s `failed` carries `error: SdkErrorData` (`{ code, message }`) and `BusCollection.failures` is `SdkErrorData[]`: an owner that throws an `SdkError` keeps its code and public message, any other error is `handler_failed`, an answer outside the contract is `invalid_response` and an invalid request `invalid_input`. The message a failure was thrown with stays in the owner's log. Askers that pass a failure on raise it again with `sdkErrorFrom`, keeping its code. The A2A ask and call owners report a directory refusal as `permission_denied`, a timeout as `deadline_exceeded` and a peer's refusal in its own words, cut to the public bound with `clipPublicMessage`; Studio's workspace host refuses a reserved id as `invalid_input` and a taken one as `conflict`. Studio's ask-agent route answers a failure with `{ error, code }` and the code's HTTP status, and `network_ask` gives each unanswered peer's public message as its reason.
- Updated dependencies [[`916c62b`](https://github.com/rizom-ai/brains/commit/916c62b52017fe7c34a1ee46bd7d07f3d3d28763), [`8d9a2e1`](https://github.com/rizom-ai/brains/commit/8d9a2e1dcd4135d25c71763af4d5587e9e825c98), [`fbee77b`](https://github.com/rizom-ai/brains/commit/fbee77b9444be83e8f1282a249430da4c907ced7), [`309fed6`](https://github.com/rizom-ai/brains/commit/309fed693c3ae04ad23a279d06bca8058c1d480b), [`c33189f`](https://github.com/rizom-ai/brains/commit/c33189f0b2527fbf7419a17fca015ff418652639), [`d697803`](https://github.com/rizom-ai/brains/commit/d697803dd88bad270aeca682009b91e3ba678fcd), [`ec7c939`](https://github.com/rizom-ai/brains/commit/ec7c939a4b4389478ac4b0fe0fc7c73347356db1), [`29ac442`](https://github.com/rizom-ai/brains/commit/29ac442e4f090c25f28b1e87228a2a5fb8f467bc), [`7963f25`](https://github.com/rizom-ai/brains/commit/7963f256c4c11009fd333643bffc805a0e9119d8), [`e18c7c2`](https://github.com/rizom-ai/brains/commit/e18c7c25309f4c489f295c00890d6af9a61828e9), [`a7178d0`](https://github.com/rizom-ai/brains/commit/a7178d0d135ba4222d8d5c62736786550e1e0403), [`8e4928d`](https://github.com/rizom-ai/brains/commit/8e4928d751ff6addabfbb4b463e20dcc5543aa06), [`2302529`](https://github.com/rizom-ai/brains/commit/230252986476b8752489a681a87da122ebd6eb51), [`04b829a`](https://github.com/rizom-ai/brains/commit/04b829a4586ac2cf75a0e48d7175e73307346c30), [`4a8d3c7`](https://github.com/rizom-ai/brains/commit/4a8d3c708b793f738f7fb95d29b7d9254ccacee6), [`4f8e07e`](https://github.com/rizom-ai/brains/commit/4f8e07ea9afdd7aea384403373287698ae4371e0), [`b46228c`](https://github.com/rizom-ai/brains/commit/b46228cfa648da9e988fe4e66ad1c21876fcd135)]:
  - @brains/contracts@0.2.0-alpha.644
  - @brains/plugins@0.2.0-alpha.644
  - @brains/utils@0.2.0-alpha.644
  - @brains/runtime-state@0.2.0-alpha.644
  - @brains/operation-context@0.2.0-alpha.644
  - @brains/site-composition@0.2.0-alpha.644
  - @brains/templates@0.2.0-alpha.644
  - @brains/image@0.2.0-alpha.644
  - @brains/recurring-checks@0.2.0-alpha.644
  - @brains/atproto-contracts@0.2.0-alpha.644
  - @brains/scheduler@0.2.0-alpha.644

## 0.2.0-alpha.643

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.643
  - @brains/contracts@0.2.0-alpha.643
  - @brains/image@0.2.0-alpha.643
  - @brains/operation-context@0.2.0-alpha.643
  - @brains/site-composition@0.2.0-alpha.643
  - @brains/utils@0.2.0-alpha.643
  - @brains/plugins@0.2.0-alpha.643
  - @brains/recurring-checks@0.2.0-alpha.643
  - @brains/runtime-state@0.2.0-alpha.643
  - @brains/scheduler@0.2.0-alpha.643
  - @brains/templates@0.2.0-alpha.643

## 0.2.0-alpha.642

### Patch Changes

- Updated dependencies [[`53da557`](https://github.com/rizom-ai/brains/commit/53da557991ad676545a4674600f0aca4c00fa1ba), [`fa7dd0e`](https://github.com/rizom-ai/brains/commit/fa7dd0e07df1d9d4fd74c8e9d9255220a5cfb628), [`2e10c13`](https://github.com/rizom-ai/brains/commit/2e10c1388c32a44d301dbf115dd169a4328b5acf), [`72403d7`](https://github.com/rizom-ai/brains/commit/72403d7d7ff7422f0a59db708955c267225ab7a3), [`386fc50`](https://github.com/rizom-ai/brains/commit/386fc505b04e29932e70cbda82171dacd915d494), [`821fdf7`](https://github.com/rizom-ai/brains/commit/821fdf7451ec6fb80ff3cd70d7164cd672aee288)]:
  - @brains/plugins@0.2.0-alpha.642
  - @brains/site-composition@0.2.0-alpha.642
  - @brains/image@0.2.0-alpha.642
  - @brains/atproto-contracts@0.2.0-alpha.642
  - @brains/contracts@0.2.0-alpha.642
  - @brains/operation-context@0.2.0-alpha.642
  - @brains/utils@0.2.0-alpha.642
  - @brains/recurring-checks@0.2.0-alpha.642
  - @brains/runtime-state@0.2.0-alpha.642
  - @brains/scheduler@0.2.0-alpha.642
  - @brains/templates@0.2.0-alpha.642

## 0.2.0-alpha.641

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.641
  - @brains/contracts@0.2.0-alpha.641
  - @brains/image@0.2.0-alpha.641
  - @brains/operation-context@0.2.0-alpha.641
  - @brains/site-composition@0.2.0-alpha.641
  - @brains/utils@0.2.0-alpha.641
  - @brains/plugins@0.2.0-alpha.641
  - @brains/recurring-checks@0.2.0-alpha.641
  - @brains/runtime-state@0.2.0-alpha.641
  - @brains/scheduler@0.2.0-alpha.641
  - @brains/templates@0.2.0-alpha.641

## 0.2.0-alpha.640

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.640
  - @brains/contracts@0.2.0-alpha.640
  - @brains/image@0.2.0-alpha.640
  - @brains/operation-context@0.2.0-alpha.640
  - @brains/site-composition@0.2.0-alpha.640
  - @brains/utils@0.2.0-alpha.640
  - @brains/plugins@0.2.0-alpha.640
  - @brains/recurring-checks@0.2.0-alpha.640
  - @brains/runtime-state@0.2.0-alpha.640
  - @brains/scheduler@0.2.0-alpha.640
  - @brains/templates@0.2.0-alpha.640

## 0.2.0-alpha.639

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.639
  - @brains/contracts@0.2.0-alpha.639
  - @brains/image@0.2.0-alpha.639
  - @brains/operation-context@0.2.0-alpha.639
  - @brains/site-composition@0.2.0-alpha.639
  - @brains/utils@0.2.0-alpha.639
  - @brains/plugins@0.2.0-alpha.639
  - @brains/recurring-checks@0.2.0-alpha.639
  - @brains/runtime-state@0.2.0-alpha.639
  - @brains/scheduler@0.2.0-alpha.639
  - @brains/templates@0.2.0-alpha.639

## 0.2.0-alpha.638

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.638
  - @brains/contracts@0.2.0-alpha.638
  - @brains/image@0.2.0-alpha.638
  - @brains/operation-context@0.2.0-alpha.638
  - @brains/site-composition@0.2.0-alpha.638
  - @brains/utils@0.2.0-alpha.638
  - @brains/plugins@0.2.0-alpha.638
  - @brains/recurring-checks@0.2.0-alpha.638
  - @brains/runtime-state@0.2.0-alpha.638
  - @brains/scheduler@0.2.0-alpha.638
  - @brains/templates@0.2.0-alpha.638

## 0.2.0-alpha.637

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.637
  - @brains/contracts@0.2.0-alpha.637
  - @brains/image@0.2.0-alpha.637
  - @brains/operation-context@0.2.0-alpha.637
  - @brains/site-composition@0.2.0-alpha.637
  - @brains/utils@0.2.0-alpha.637
  - @brains/plugins@0.2.0-alpha.637
  - @brains/recurring-checks@0.2.0-alpha.637
  - @brains/runtime-state@0.2.0-alpha.637
  - @brains/scheduler@0.2.0-alpha.637
  - @brains/templates@0.2.0-alpha.637

## 0.2.0-alpha.636

### Patch Changes

- [#831](https://github.com/rizom-ai/brains/pull/831) [`11b7280`](https://github.com/rizom-ai/brains/commit/11b72805aacd377e1ea1db3b36109c57c541eca5) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The authoring surface moves into a new `@brains/sdk` package, and the `@rizom/brain`, `/plugins`, `/entities`, `/services`, `/interfaces` and `/templates` entries re-export it. The published surface is unchanged. `defineBrain`, `defineBundle`, `use` and the brain-definition contract move from `@brains/app` into the SDK, and `reasoningEffortSchema` now lives once in `@brains/contracts`.
- Updated dependencies [[`11b7280`](https://github.com/rizom-ai/brains/commit/11b72805aacd377e1ea1db3b36109c57c541eca5)]:
  - @brains/contracts@0.2.0-alpha.636
  - @brains/operation-context@0.2.0-alpha.636
  - @brains/site-composition@0.2.0-alpha.636
  - @brains/plugins@0.2.0-alpha.636
  - @brains/templates@0.2.0-alpha.636
  - @brains/atproto-contracts@0.2.0-alpha.636
  - @brains/image@0.2.0-alpha.636
  - @brains/recurring-checks@0.2.0-alpha.636
  - @brains/utils@0.2.0-alpha.636
  - @brains/runtime-state@0.2.0-alpha.636
  - @brains/scheduler@0.2.0-alpha.636

## 0.2.0-alpha.635

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.635
  - @brains/contracts@0.2.0-alpha.635
  - @brains/image@0.2.0-alpha.635
  - @brains/operation-context@0.2.0-alpha.635
  - @brains/site-composition@0.2.0-alpha.635
  - @brains/utils@0.2.0-alpha.635
  - @brains/plugins@0.2.0-alpha.635
  - @brains/recurring-checks@0.2.0-alpha.635
  - @brains/runtime-state@0.2.0-alpha.635
  - @brains/scheduler@0.2.0-alpha.635
  - @brains/templates@0.2.0-alpha.635

## 0.2.0-alpha.634

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.634
  - @brains/contracts@0.2.0-alpha.634
  - @brains/image@0.2.0-alpha.634
  - @brains/operation-context@0.2.0-alpha.634
  - @brains/site-composition@0.2.0-alpha.634
  - @brains/utils@0.2.0-alpha.634
  - @brains/plugins@0.2.0-alpha.634
  - @brains/recurring-checks@0.2.0-alpha.634
  - @brains/runtime-state@0.2.0-alpha.634
  - @brains/scheduler@0.2.0-alpha.634
  - @brains/templates@0.2.0-alpha.634

## 0.2.0-alpha.633

### Patch Changes

- Updated dependencies [[`a449334`](https://github.com/rizom-ai/brains/commit/a449334d9d2fd31f95a161444008e3ab5b959891)]:
  - @brains/contracts@0.2.0-alpha.633
  - @brains/utils@0.2.0-alpha.633
  - @brains/operation-context@0.2.0-alpha.633
  - @brains/site-composition@0.2.0-alpha.633
  - @brains/plugins@0.2.0-alpha.633
  - @brains/templates@0.2.0-alpha.633
  - @brains/atproto-contracts@0.2.0-alpha.633
  - @brains/image@0.2.0-alpha.633
  - @brains/recurring-checks@0.2.0-alpha.633
  - @brains/runtime-state@0.2.0-alpha.633
  - @brains/scheduler@0.2.0-alpha.633

## 0.2.0-alpha.632

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.632
  - @brains/contracts@0.2.0-alpha.632
  - @brains/image@0.2.0-alpha.632
  - @brains/operation-context@0.2.0-alpha.632
  - @brains/site-composition@0.2.0-alpha.632
  - @brains/utils@0.2.0-alpha.632
  - @brains/plugins@0.2.0-alpha.632
  - @brains/recurring-checks@0.2.0-alpha.632
  - @brains/runtime-state@0.2.0-alpha.632
  - @brains/scheduler@0.2.0-alpha.632
  - @brains/templates@0.2.0-alpha.632

## 0.2.0-alpha.631

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.631
  - @brains/contracts@0.2.0-alpha.631
  - @brains/image@0.2.0-alpha.631
  - @brains/operation-context@0.2.0-alpha.631
  - @brains/site-composition@0.2.0-alpha.631
  - @brains/utils@0.2.0-alpha.631
  - @brains/plugins@0.2.0-alpha.631
  - @brains/recurring-checks@0.2.0-alpha.631
  - @brains/runtime-state@0.2.0-alpha.631
  - @brains/scheduler@0.2.0-alpha.631
  - @brains/templates@0.2.0-alpha.631

## 0.2.0-alpha.630

### Patch Changes

- Updated dependencies []:
  - @brains/atproto-contracts@0.2.0-alpha.630
  - @brains/contracts@0.2.0-alpha.630
  - @brains/image@0.2.0-alpha.630
  - @brains/operation-context@0.2.0-alpha.630
  - @brains/site-composition@0.2.0-alpha.630
  - @brains/utils@0.2.0-alpha.630
  - @brains/plugins@0.2.0-alpha.630
  - @brains/recurring-checks@0.2.0-alpha.630
  - @brains/runtime-state@0.2.0-alpha.630
  - @brains/scheduler@0.2.0-alpha.630
  - @brains/templates@0.2.0-alpha.630

## 0.2.0-alpha.629

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.629
  - @brains/image@0.2.0-alpha.629
  - @brains/operation-context@0.2.0-alpha.629
  - @brains/site-composition@0.2.0-alpha.629
  - @brains/utils@0.2.0-alpha.629
  - @brains/plugins@0.2.0-alpha.629
  - @brains/recurring-checks@0.2.0-alpha.629
  - @brains/runtime-state@0.2.0-alpha.629
  - @brains/scheduler@0.2.0-alpha.629
  - @brains/templates@0.2.0-alpha.629

## 0.2.0-alpha.628

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.628
  - @brains/image@0.2.0-alpha.628
  - @brains/operation-context@0.2.0-alpha.628
  - @brains/site-composition@0.2.0-alpha.628
  - @brains/utils@0.2.0-alpha.628
  - @brains/plugins@0.2.0-alpha.628
  - @brains/recurring-checks@0.2.0-alpha.628
  - @brains/runtime-state@0.2.0-alpha.628
  - @brains/scheduler@0.2.0-alpha.628
  - @brains/templates@0.2.0-alpha.628

## 0.2.0-alpha.627

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.627
  - @brains/recurring-checks@0.2.0-alpha.627
  - @brains/image@0.2.0-alpha.627
  - @brains/contracts@0.2.0-alpha.627
  - @brains/operation-context@0.2.0-alpha.627
  - @brains/site-composition@0.2.0-alpha.627
  - @brains/utils@0.2.0-alpha.627
  - @brains/runtime-state@0.2.0-alpha.627
  - @brains/scheduler@0.2.0-alpha.627
  - @brains/templates@0.2.0-alpha.627

## 0.2.0-alpha.626

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.626
  - @brains/image@0.2.0-alpha.626
  - @brains/contracts@0.2.0-alpha.626
  - @brains/operation-context@0.2.0-alpha.626
  - @brains/site-composition@0.2.0-alpha.626
  - @brains/utils@0.2.0-alpha.626
  - @brains/recurring-checks@0.2.0-alpha.626
  - @brains/runtime-state@0.2.0-alpha.626
  - @brains/scheduler@0.2.0-alpha.626
  - @brains/templates@0.2.0-alpha.626

## 0.2.0-alpha.625

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.625
  - @brains/image@0.2.0-alpha.625
  - @brains/operation-context@0.2.0-alpha.625
  - @brains/site-composition@0.2.0-alpha.625
  - @brains/utils@0.2.0-alpha.625
  - @brains/plugins@0.2.0-alpha.625
  - @brains/recurring-checks@0.2.0-alpha.625
  - @brains/runtime-state@0.2.0-alpha.625
  - @brains/scheduler@0.2.0-alpha.625
  - @brains/templates@0.2.0-alpha.625

## 0.2.0-alpha.624

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.624
  - @brains/image@0.2.0-alpha.624
  - @brains/operation-context@0.2.0-alpha.624
  - @brains/site-composition@0.2.0-alpha.624
  - @brains/utils@0.2.0-alpha.624
  - @brains/plugins@0.2.0-alpha.624
  - @brains/recurring-checks@0.2.0-alpha.624
  - @brains/runtime-state@0.2.0-alpha.624
  - @brains/scheduler@0.2.0-alpha.624
  - @brains/templates@0.2.0-alpha.624

## 0.2.0-alpha.623

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.623
  - @brains/image@0.2.0-alpha.623
  - @brains/operation-context@0.2.0-alpha.623
  - @brains/site-composition@0.2.0-alpha.623
  - @brains/utils@0.2.0-alpha.623
  - @brains/plugins@0.2.0-alpha.623
  - @brains/recurring-checks@0.2.0-alpha.623
  - @brains/runtime-state@0.2.0-alpha.623
  - @brains/scheduler@0.2.0-alpha.623
  - @brains/templates@0.2.0-alpha.623

## 0.2.0-alpha.622

### Patch Changes

- [#799](https://github.com/rizom-ai/brains/pull/799) [`adb2416`](https://github.com/rizom-ai/brains/commit/adb241616ff6bcc28b92a00d9538c6a2668fb8ad) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Saving pasted text as a portfolio project, a deck, a doc or a post now asks for a missing year, section, title or slide break before the brain asks you to approve the save, in plain words. You answer, then approve once, and the approval shows the complete save: the title and the description, year or section the brain filled in. Approving no longer ends in "Failed: Create" with instructions meant for the agent, and you no longer approve twice. Entity plugins check a create before it is confirmed by overriding `checkCreate`.
- Updated dependencies [[`adb2416`](https://github.com/rizom-ai/brains/commit/adb241616ff6bcc28b92a00d9538c6a2668fb8ad)]:
  - @brains/plugins@0.2.0-alpha.622
  - @brains/image@0.2.0-alpha.622
  - @brains/contracts@0.2.0-alpha.622
  - @brains/operation-context@0.2.0-alpha.622
  - @brains/site-composition@0.2.0-alpha.622
  - @brains/utils@0.2.0-alpha.622
  - @brains/recurring-checks@0.2.0-alpha.622
  - @brains/runtime-state@0.2.0-alpha.622
  - @brains/scheduler@0.2.0-alpha.622
  - @brains/templates@0.2.0-alpha.622

## 0.2.0-alpha.621

### Patch Changes

- [#798](https://github.com/rizom-ai/brains/pull/798) [`16a68c4`](https://github.com/rizom-ai/brains/commit/16a68c4dd12f75c316ebcc9d62d43d9df8bb3534) Thanks [@yeehaa123](https://github.com/yeehaa123)! - An older brain's worker no longer runs jobs a newer brain queued. A rolling deploy runs the old and new containers side by side on one job queue, and the old worker could claim the new brain's startup work. Every job now records the version of the brain that queued it; a worker never claims or recovers a job a newer brain queued, and once a newer brain's worker is live, an older worker takes no new work while its in-flight jobs finish. A newer brain asking again for an older brain's pending job hands that job to itself. Each version runs its own worker slot, so the new worker no longer supersedes the old one mid-job. Jobs queued before this release carry no version and stay claimable by any worker; the gate takes effect from the deploy after the one that ships it.
- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.621
  - @brains/recurring-checks@0.2.0-alpha.621
  - @brains/image@0.2.0-alpha.621
  - @brains/contracts@0.2.0-alpha.621
  - @brains/operation-context@0.2.0-alpha.621
  - @brains/site-composition@0.2.0-alpha.621
  - @brains/utils@0.2.0-alpha.621
  - @brains/runtime-state@0.2.0-alpha.621
  - @brains/scheduler@0.2.0-alpha.621
  - @brains/templates@0.2.0-alpha.621

## 0.2.0-alpha.620

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.620
  - @brains/image@0.2.0-alpha.620
  - @brains/operation-context@0.2.0-alpha.620
  - @brains/site-composition@0.2.0-alpha.620
  - @brains/utils@0.2.0-alpha.620
  - @brains/plugins@0.2.0-alpha.620
  - @brains/recurring-checks@0.2.0-alpha.620
  - @brains/runtime-state@0.2.0-alpha.620
  - @brains/scheduler@0.2.0-alpha.620
  - @brains/templates@0.2.0-alpha.620

## 0.2.0-alpha.619

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.619
  - @brains/image@0.2.0-alpha.619
  - @brains/operation-context@0.2.0-alpha.619
  - @brains/site-composition@0.2.0-alpha.619
  - @brains/utils@0.2.0-alpha.619
  - @brains/plugins@0.2.0-alpha.619
  - @brains/recurring-checks@0.2.0-alpha.619
  - @brains/runtime-state@0.2.0-alpha.619
  - @brains/scheduler@0.2.0-alpha.619
  - @brains/templates@0.2.0-alpha.619

## 0.2.0-alpha.618

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.618
  - @brains/image@0.2.0-alpha.618
  - @brains/operation-context@0.2.0-alpha.618
  - @brains/site-composition@0.2.0-alpha.618
  - @brains/utils@0.2.0-alpha.618
  - @brains/plugins@0.2.0-alpha.618
  - @brains/recurring-checks@0.2.0-alpha.618
  - @brains/runtime-state@0.2.0-alpha.618
  - @brains/scheduler@0.2.0-alpha.618
  - @brains/templates@0.2.0-alpha.618

## 0.2.0-alpha.617

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.617
  - @brains/image@0.2.0-alpha.617
  - @brains/operation-context@0.2.0-alpha.617
  - @brains/site-composition@0.2.0-alpha.617
  - @brains/utils@0.2.0-alpha.617
  - @brains/plugins@0.2.0-alpha.617
  - @brains/recurring-checks@0.2.0-alpha.617
  - @brains/runtime-state@0.2.0-alpha.617
  - @brains/scheduler@0.2.0-alpha.617
  - @brains/templates@0.2.0-alpha.617

## 0.2.0-alpha.616

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.616
  - @brains/image@0.2.0-alpha.616
  - @brains/recurring-checks@0.2.0-alpha.616
  - @brains/contracts@0.2.0-alpha.616
  - @brains/operation-context@0.2.0-alpha.616
  - @brains/site-composition@0.2.0-alpha.616
  - @brains/utils@0.2.0-alpha.616
  - @brains/runtime-state@0.2.0-alpha.616
  - @brains/scheduler@0.2.0-alpha.616
  - @brains/templates@0.2.0-alpha.616

## 0.2.0-alpha.615

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.615
  - @brains/image@0.2.0-alpha.615
  - @brains/contracts@0.2.0-alpha.615
  - @brains/operation-context@0.2.0-alpha.615
  - @brains/site-composition@0.2.0-alpha.615
  - @brains/utils@0.2.0-alpha.615
  - @brains/recurring-checks@0.2.0-alpha.615
  - @brains/runtime-state@0.2.0-alpha.615
  - @brains/scheduler@0.2.0-alpha.615
  - @brains/templates@0.2.0-alpha.615

## 0.2.0-alpha.614

### Patch Changes

- [#788](https://github.com/rizom-ai/brains/pull/788) [`e32ef03`](https://github.com/rizom-ai/brains/commit/e32ef03b11da06ded05a1a039be2ad64dd715706) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Text pasted to be saved as a portfolio project, a deck or a doc is kept as written, the way posts are. A leading `# Title` heading becomes the title, and the brain fills in what the type needs: a project gets a card description and the year the text names, saved as a draft; a deck is split into slides on its headings when the text has no `---` separators, keeps its first heading as the title slide, and gets a description; a doc goes after the last page, in the docs' only section or the one the user names. When the year, the section, the title or the slide breaks cannot be derived, the brain asks once, and the save after the answer stores the originally pasted text unchanged, whatever the agent resends; a deck can take a slide per paragraph. A project page shows a body written outside the case-study sections, and listing projects shows each one's description. Generating a deck from a prompt works again: its placeholder kept no slide and failed every generation. A new deck without slide separators gets a validation message in Studio instead of a server error.
- Updated dependencies [[`e32ef03`](https://github.com/rizom-ai/brains/commit/e32ef03b11da06ded05a1a039be2ad64dd715706)]:
  - @brains/plugins@0.2.0-alpha.614
  - @brains/image@0.2.0-alpha.614
  - @brains/contracts@0.2.0-alpha.614
  - @brains/operation-context@0.2.0-alpha.614
  - @brains/site-composition@0.2.0-alpha.614
  - @brains/utils@0.2.0-alpha.614
  - @brains/recurring-checks@0.2.0-alpha.614
  - @brains/runtime-state@0.2.0-alpha.614
  - @brains/scheduler@0.2.0-alpha.614
  - @brains/templates@0.2.0-alpha.614

## 0.2.0-alpha.613

### Patch Changes

- [#787](https://github.com/rizom-ai/brains/pull/787) [`3eb382a`](https://github.com/rizom-ai/brains/commit/3eb382a06f8b849b5dee6a10467b71037edd162e) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Each agent step sends a smaller prompt: about 3,300 fewer input tokens per step on both a team brain (from about 14,200 to 10,900) and a personal brain (from about 11,900 to 8,600). The agent resends its whole prompt on every step of a turn, and much of it said the same thing twice. Each system tool's guidance now lives only in that tool's description, which the agent receives with the tool and only when the caller may use it. The Entity CRUD instructions keep the rules that span the tools and the entity type list. The agent-to-agent guidance moved into the `agent_call` description, the site build guidance into `site-builder_build-site`, and the publishing guidance into `publishing_manage`; the identity section no longer repeats the write confirmation rules. The image and document instructions name the current `system_generate` operations. Tool schemas no longer carry the `$schema` draft URI or a confirmation's `expiresAt`.
- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.613
  - @brains/image@0.2.0-alpha.613
  - @brains/contracts@0.2.0-alpha.613
  - @brains/operation-context@0.2.0-alpha.613
  - @brains/site-composition@0.2.0-alpha.613
  - @brains/utils@0.2.0-alpha.613
  - @brains/recurring-checks@0.2.0-alpha.613
  - @brains/runtime-state@0.2.0-alpha.613
  - @brains/scheduler@0.2.0-alpha.613
  - @brains/templates@0.2.0-alpha.613

## 0.2.0-alpha.612

### Patch Changes

- [#777](https://github.com/rizom-ai/brains/pull/777) [`6fe5a04`](https://github.com/rizom-ai/brains/commit/6fe5a044ac5315e0c29075e9d810d0989217822f) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Brains can carry moving-in guides: a `guides` plugin with a `guide` entity type for walkthroughs addressed to one kind of user. A guide's frontmatter names who it is for, the recipe it starts from, optionally what it uses from that recipe (`brings`, shown in place of the recipe's own lines), and the material that user already has with what each part becomes; its body is markdown, one `##` stage per heading. Guides render inside the docs chrome at `/guides/<slug>`, with an index of every guide at `/guides`; the docs header links to it. The plugin also offers `guides:guide-band`, the guides as a band for a docs page composed of sections, and the docs plugin offers the docs home in two parts (`docs:doc-home-hero`, `docs:doc-home-sections`) so a site can set such a band between them. The plugin is off by default; a brain adds it with `add: [guides]`.

  The agent answers from them. Someone who says who they are and asks where to start, or how to run a brain of their own, gets the matching guide: the agent lists the guides, reads the one whose metadata fits the person and names it by its title; a how-to question is searched in the docs first. `network_ask` asks peer brains only after this brain's own search found little, and is offered to the agent only while the brain has an approved peer to ask: a tool can declare `isAvailable`, checked as each agent turn starts. An answer's sources include a result whose page the answer links, as well as those it names by title.

  A `system_search` result for a long entity (more than 3,000 characters of text) no longer carries its whole content: its `excerpt` holds the sections that best match the query, within that bound, and `excerpted: true` marks it; `system_get` reads the entity whole. A search scoped to a type the index leaves out (`embeddable: false`, such as `site-info`) answers with `notSearchable` and a hint to list and read that type, instead of an empty result, and the agent is told to search each entity type a user names in one step rather than after a broad search.

  Eval suites in `brain.eval.yaml` can set the `site` and `domain` a suite renders with, and a case can assert the sources a reply shows with `expectedSources` (`id`, optional exact `url`, `cited: false` for a source that must not appear). The requirement judge reads a prohibition ("does not claim X") as met when the reply does not do it. The `docs` suite evaluates the doc-brain composition with its docs and guides; its seed is the docs sync's output for the files it holds (`bun run docs:seed` rewrites them, and `docs:check` fails when they drift).

- [#777](https://github.com/rizom-ai/brains/pull/777) [`f56e414`](https://github.com/rizom-ai/brains/commit/f56e414707fb949357b90164a89a3b1e2ae3bb2e) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A writer's own text becomes a post as written. Saving an essay as a post completes what a post needs around the text: a leading `# Title` heading becomes the title, and the brain adds the excerpt, author and draft status. An essay already published elsewhere comes in published, with its original date, and its original address as the page's canonical link. Turning a note into a post keeps the note's text; asking for a post written from a note now writes it from that note's content. Publishing a post keeps a publication date it already has. Saving or replacing with text pasted in the conversation tolerates how agents point at it: empty optional source fields count as omitted, a boundary whose spacing differs from the message still matches when it is unique, and a pasted document with frontmatter starts at its opening fence rather than at the blank lines before it. `boundaryMode: "frontmatter"` selects a pasted document from its opening fence without naming any boundary, and an agent that names the document's own `---` fences as boundaries gets the same selection when those fences are the message's only `---` lines.
- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.612
  - @brains/image@0.2.0-alpha.612
  - @brains/recurring-checks@0.2.0-alpha.612
  - @brains/contracts@0.2.0-alpha.612
  - @brains/operation-context@0.2.0-alpha.612
  - @brains/site-composition@0.2.0-alpha.612
  - @brains/utils@0.2.0-alpha.612
  - @brains/runtime-state@0.2.0-alpha.612
  - @brains/scheduler@0.2.0-alpha.612
  - @brains/templates@0.2.0-alpha.612

## 0.2.0-alpha.611

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.611
  - @brains/image@0.2.0-alpha.611
  - @brains/operation-context@0.2.0-alpha.611
  - @brains/site-composition@0.2.0-alpha.611
  - @brains/utils@0.2.0-alpha.611
  - @brains/plugins@0.2.0-alpha.611
  - @brains/recurring-checks@0.2.0-alpha.611
  - @brains/runtime-state@0.2.0-alpha.611
  - @brains/scheduler@0.2.0-alpha.611
  - @brains/templates@0.2.0-alpha.611

## 0.2.0-alpha.610

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.610
  - @brains/image@0.2.0-alpha.610
  - @brains/operation-context@0.2.0-alpha.610
  - @brains/site-composition@0.2.0-alpha.610
  - @brains/utils@0.2.0-alpha.610
  - @brains/plugins@0.2.0-alpha.610
  - @brains/recurring-checks@0.2.0-alpha.610
  - @brains/runtime-state@0.2.0-alpha.610
  - @brains/scheduler@0.2.0-alpha.610
  - @brains/templates@0.2.0-alpha.610

## 0.2.0-alpha.609

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.609
  - @brains/image@0.2.0-alpha.609
  - @brains/operation-context@0.2.0-alpha.609
  - @brains/site-composition@0.2.0-alpha.609
  - @brains/utils@0.2.0-alpha.609
  - @brains/plugins@0.2.0-alpha.609
  - @brains/recurring-checks@0.2.0-alpha.609
  - @brains/runtime-state@0.2.0-alpha.609
  - @brains/scheduler@0.2.0-alpha.609
  - @brains/templates@0.2.0-alpha.609

## 0.2.0-alpha.608

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.608
  - @brains/image@0.2.0-alpha.608
  - @brains/operation-context@0.2.0-alpha.608
  - @brains/site-composition@0.2.0-alpha.608
  - @brains/utils@0.2.0-alpha.608
  - @brains/plugins@0.2.0-alpha.608
  - @brains/recurring-checks@0.2.0-alpha.608
  - @brains/runtime-state@0.2.0-alpha.608
  - @brains/scheduler@0.2.0-alpha.608
  - @brains/templates@0.2.0-alpha.608

## 0.2.0-alpha.607

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.607
  - @brains/image@0.2.0-alpha.607
  - @brains/operation-context@0.2.0-alpha.607
  - @brains/site-composition@0.2.0-alpha.607
  - @brains/utils@0.2.0-alpha.607
  - @brains/plugins@0.2.0-alpha.607
  - @brains/recurring-checks@0.2.0-alpha.607
  - @brains/runtime-state@0.2.0-alpha.607
  - @brains/scheduler@0.2.0-alpha.607
  - @brains/templates@0.2.0-alpha.607

## 0.2.0-alpha.606

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.606
  - @brains/image@0.2.0-alpha.606
  - @brains/operation-context@0.2.0-alpha.606
  - @brains/site-composition@0.2.0-alpha.606
  - @brains/utils@0.2.0-alpha.606
  - @brains/plugins@0.2.0-alpha.606
  - @brains/recurring-checks@0.2.0-alpha.606
  - @brains/runtime-state@0.2.0-alpha.606
  - @brains/scheduler@0.2.0-alpha.606
  - @brains/templates@0.2.0-alpha.606

## 0.2.0-alpha.605

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.605
  - @brains/image@0.2.0-alpha.605
  - @brains/operation-context@0.2.0-alpha.605
  - @brains/site-composition@0.2.0-alpha.605
  - @brains/utils@0.2.0-alpha.605
  - @brains/plugins@0.2.0-alpha.605
  - @brains/recurring-checks@0.2.0-alpha.605
  - @brains/runtime-state@0.2.0-alpha.605
  - @brains/scheduler@0.2.0-alpha.605
  - @brains/templates@0.2.0-alpha.605

## 0.2.0-alpha.604

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.604
  - @brains/image@0.2.0-alpha.604
  - @brains/operation-context@0.2.0-alpha.604
  - @brains/site-composition@0.2.0-alpha.604
  - @brains/utils@0.2.0-alpha.604
  - @brains/plugins@0.2.0-alpha.604
  - @brains/recurring-checks@0.2.0-alpha.604
  - @brains/runtime-state@0.2.0-alpha.604
  - @brains/scheduler@0.2.0-alpha.604
  - @brains/templates@0.2.0-alpha.604

## 0.2.0-alpha.603

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.603
  - @brains/image@0.2.0-alpha.603
  - @brains/operation-context@0.2.0-alpha.603
  - @brains/site-composition@0.2.0-alpha.603
  - @brains/utils@0.2.0-alpha.603
  - @brains/plugins@0.2.0-alpha.603
  - @brains/recurring-checks@0.2.0-alpha.603
  - @brains/runtime-state@0.2.0-alpha.603
  - @brains/scheduler@0.2.0-alpha.603
  - @brains/templates@0.2.0-alpha.603

## 0.2.0-alpha.602

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.602
  - @brains/image@0.2.0-alpha.602
  - @brains/operation-context@0.2.0-alpha.602
  - @brains/site-composition@0.2.0-alpha.602
  - @brains/utils@0.2.0-alpha.602
  - @brains/plugins@0.2.0-alpha.602
  - @brains/recurring-checks@0.2.0-alpha.602
  - @brains/runtime-state@0.2.0-alpha.602
  - @brains/scheduler@0.2.0-alpha.602
  - @brains/templates@0.2.0-alpha.602

## 0.2.0-alpha.601

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.601
  - @brains/image@0.2.0-alpha.601
  - @brains/operation-context@0.2.0-alpha.601
  - @brains/site-composition@0.2.0-alpha.601
  - @brains/utils@0.2.0-alpha.601
  - @brains/plugins@0.2.0-alpha.601
  - @brains/recurring-checks@0.2.0-alpha.601
  - @brains/runtime-state@0.2.0-alpha.601
  - @brains/scheduler@0.2.0-alpha.601
  - @brains/templates@0.2.0-alpha.601

## 0.2.0-alpha.600

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.600
  - @brains/image@0.2.0-alpha.600
  - @brains/operation-context@0.2.0-alpha.600
  - @brains/site-composition@0.2.0-alpha.600
  - @brains/utils@0.2.0-alpha.600
  - @brains/plugins@0.2.0-alpha.600
  - @brains/recurring-checks@0.2.0-alpha.600
  - @brains/runtime-state@0.2.0-alpha.600
  - @brains/scheduler@0.2.0-alpha.600
  - @brains/templates@0.2.0-alpha.600

## 0.2.0-alpha.599

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.599
  - @brains/image@0.2.0-alpha.599
  - @brains/operation-context@0.2.0-alpha.599
  - @brains/site-composition@0.2.0-alpha.599
  - @brains/utils@0.2.0-alpha.599
  - @brains/plugins@0.2.0-alpha.599
  - @brains/recurring-checks@0.2.0-alpha.599
  - @brains/runtime-state@0.2.0-alpha.599
  - @brains/scheduler@0.2.0-alpha.599
  - @brains/templates@0.2.0-alpha.599

## 0.2.0-alpha.598

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.598
  - @brains/image@0.2.0-alpha.598
  - @brains/operation-context@0.2.0-alpha.598
  - @brains/site-composition@0.2.0-alpha.598
  - @brains/utils@0.2.0-alpha.598
  - @brains/plugins@0.2.0-alpha.598
  - @brains/recurring-checks@0.2.0-alpha.598
  - @brains/runtime-state@0.2.0-alpha.598
  - @brains/scheduler@0.2.0-alpha.598
  - @brains/templates@0.2.0-alpha.598

## 0.2.0-alpha.597

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.597
  - @brains/image@0.2.0-alpha.597
  - @brains/operation-context@0.2.0-alpha.597
  - @brains/site-composition@0.2.0-alpha.597
  - @brains/utils@0.2.0-alpha.597
  - @brains/plugins@0.2.0-alpha.597
  - @brains/recurring-checks@0.2.0-alpha.597
  - @brains/runtime-state@0.2.0-alpha.597
  - @brains/scheduler@0.2.0-alpha.597
  - @brains/templates@0.2.0-alpha.597

## 0.2.0-alpha.596

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.596
  - @brains/image@0.2.0-alpha.596
  - @brains/operation-context@0.2.0-alpha.596
  - @brains/site-composition@0.2.0-alpha.596
  - @brains/utils@0.2.0-alpha.596
  - @brains/plugins@0.2.0-alpha.596
  - @brains/recurring-checks@0.2.0-alpha.596
  - @brains/runtime-state@0.2.0-alpha.596
  - @brains/scheduler@0.2.0-alpha.596
  - @brains/templates@0.2.0-alpha.596

## 0.2.0-alpha.595

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.595
  - @brains/image@0.2.0-alpha.595
  - @brains/operation-context@0.2.0-alpha.595
  - @brains/site-composition@0.2.0-alpha.595
  - @brains/utils@0.2.0-alpha.595
  - @brains/plugins@0.2.0-alpha.595
  - @brains/recurring-checks@0.2.0-alpha.595
  - @brains/runtime-state@0.2.0-alpha.595
  - @brains/scheduler@0.2.0-alpha.595
  - @brains/templates@0.2.0-alpha.595

## 0.2.0-alpha.594

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.594
  - @brains/image@0.2.0-alpha.594
  - @brains/operation-context@0.2.0-alpha.594
  - @brains/site-composition@0.2.0-alpha.594
  - @brains/utils@0.2.0-alpha.594
  - @brains/plugins@0.2.0-alpha.594
  - @brains/recurring-checks@0.2.0-alpha.594
  - @brains/runtime-state@0.2.0-alpha.594
  - @brains/scheduler@0.2.0-alpha.594
  - @brains/templates@0.2.0-alpha.594

## 0.2.0-alpha.593

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.593
  - @brains/image@0.2.0-alpha.593
  - @brains/operation-context@0.2.0-alpha.593
  - @brains/site-composition@0.2.0-alpha.593
  - @brains/utils@0.2.0-alpha.593
  - @brains/plugins@0.2.0-alpha.593
  - @brains/recurring-checks@0.2.0-alpha.593
  - @brains/runtime-state@0.2.0-alpha.593
  - @brains/scheduler@0.2.0-alpha.593
  - @brains/templates@0.2.0-alpha.593

## 0.2.0-alpha.592

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.592
  - @brains/image@0.2.0-alpha.592
  - @brains/operation-context@0.2.0-alpha.592
  - @brains/site-composition@0.2.0-alpha.592
  - @brains/utils@0.2.0-alpha.592
  - @brains/plugins@0.2.0-alpha.592
  - @brains/recurring-checks@0.2.0-alpha.592
  - @brains/runtime-state@0.2.0-alpha.592
  - @brains/scheduler@0.2.0-alpha.592
  - @brains/templates@0.2.0-alpha.592

## 0.2.0-alpha.591

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.591
  - @brains/image@0.2.0-alpha.591
  - @brains/operation-context@0.2.0-alpha.591
  - @brains/site-composition@0.2.0-alpha.591
  - @brains/utils@0.2.0-alpha.591
  - @brains/plugins@0.2.0-alpha.591
  - @brains/recurring-checks@0.2.0-alpha.591
  - @brains/runtime-state@0.2.0-alpha.591
  - @brains/scheduler@0.2.0-alpha.591
  - @brains/templates@0.2.0-alpha.591

## 0.2.0-alpha.590

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.590
  - @brains/image@0.2.0-alpha.590
  - @brains/operation-context@0.2.0-alpha.590
  - @brains/site-composition@0.2.0-alpha.590
  - @brains/utils@0.2.0-alpha.590
  - @brains/plugins@0.2.0-alpha.590
  - @brains/recurring-checks@0.2.0-alpha.590
  - @brains/runtime-state@0.2.0-alpha.590
  - @brains/scheduler@0.2.0-alpha.590
  - @brains/templates@0.2.0-alpha.590

## 0.2.0-alpha.589

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.589
  - @brains/image@0.2.0-alpha.589
  - @brains/operation-context@0.2.0-alpha.589
  - @brains/site-composition@0.2.0-alpha.589
  - @brains/utils@0.2.0-alpha.589
  - @brains/plugins@0.2.0-alpha.589
  - @brains/recurring-checks@0.2.0-alpha.589
  - @brains/runtime-state@0.2.0-alpha.589
  - @brains/scheduler@0.2.0-alpha.589
  - @brains/templates@0.2.0-alpha.589

## 0.2.0-alpha.588

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.588
  - @brains/image@0.2.0-alpha.588
  - @brains/operation-context@0.2.0-alpha.588
  - @brains/site-composition@0.2.0-alpha.588
  - @brains/utils@0.2.0-alpha.588
  - @brains/plugins@0.2.0-alpha.588
  - @brains/recurring-checks@0.2.0-alpha.588
  - @brains/runtime-state@0.2.0-alpha.588
  - @brains/scheduler@0.2.0-alpha.588
  - @brains/templates@0.2.0-alpha.588

## 0.2.0-alpha.587

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.587
  - @brains/image@0.2.0-alpha.587
  - @brains/operation-context@0.2.0-alpha.587
  - @brains/site-composition@0.2.0-alpha.587
  - @brains/utils@0.2.0-alpha.587
  - @brains/plugins@0.2.0-alpha.587
  - @brains/recurring-checks@0.2.0-alpha.587
  - @brains/runtime-state@0.2.0-alpha.587
  - @brains/scheduler@0.2.0-alpha.587
  - @brains/templates@0.2.0-alpha.587

## 0.2.0-alpha.586

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.586
  - @brains/image@0.2.0-alpha.586
  - @brains/operation-context@0.2.0-alpha.586
  - @brains/site-composition@0.2.0-alpha.586
  - @brains/utils@0.2.0-alpha.586
  - @brains/plugins@0.2.0-alpha.586
  - @brains/recurring-checks@0.2.0-alpha.586
  - @brains/runtime-state@0.2.0-alpha.586
  - @brains/scheduler@0.2.0-alpha.586
  - @brains/templates@0.2.0-alpha.586

## 0.2.0-alpha.585

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.585
  - @brains/image@0.2.0-alpha.585
  - @brains/operation-context@0.2.0-alpha.585
  - @brains/site-composition@0.2.0-alpha.585
  - @brains/utils@0.2.0-alpha.585
  - @brains/plugins@0.2.0-alpha.585
  - @brains/recurring-checks@0.2.0-alpha.585
  - @brains/runtime-state@0.2.0-alpha.585
  - @brains/scheduler@0.2.0-alpha.585
  - @brains/templates@0.2.0-alpha.585

## 0.2.0-alpha.584

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.584
  - @brains/image@0.2.0-alpha.584
  - @brains/operation-context@0.2.0-alpha.584
  - @brains/site-composition@0.2.0-alpha.584
  - @brains/utils@0.2.0-alpha.584
  - @brains/plugins@0.2.0-alpha.584
  - @brains/recurring-checks@0.2.0-alpha.584
  - @brains/runtime-state@0.2.0-alpha.584
  - @brains/scheduler@0.2.0-alpha.584
  - @brains/templates@0.2.0-alpha.584

## 0.2.0-alpha.583

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.583
  - @brains/image@0.2.0-alpha.583
  - @brains/operation-context@0.2.0-alpha.583
  - @brains/site-composition@0.2.0-alpha.583
  - @brains/utils@0.2.0-alpha.583
  - @brains/plugins@0.2.0-alpha.583
  - @brains/recurring-checks@0.2.0-alpha.583
  - @brains/runtime-state@0.2.0-alpha.583
  - @brains/scheduler@0.2.0-alpha.583
  - @brains/templates@0.2.0-alpha.583

## 0.2.0-alpha.582

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.582
  - @brains/image@0.2.0-alpha.582
  - @brains/operation-context@0.2.0-alpha.582
  - @brains/site-composition@0.2.0-alpha.582
  - @brains/utils@0.2.0-alpha.582
  - @brains/plugins@0.2.0-alpha.582
  - @brains/recurring-checks@0.2.0-alpha.582
  - @brains/runtime-state@0.2.0-alpha.582
  - @brains/scheduler@0.2.0-alpha.582
  - @brains/templates@0.2.0-alpha.582

## 0.2.0-alpha.581

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.581
  - @brains/image@0.2.0-alpha.581
  - @brains/operation-context@0.2.0-alpha.581
  - @brains/site-composition@0.2.0-alpha.581
  - @brains/utils@0.2.0-alpha.581
  - @brains/plugins@0.2.0-alpha.581
  - @brains/recurring-checks@0.2.0-alpha.581
  - @brains/runtime-state@0.2.0-alpha.581
  - @brains/scheduler@0.2.0-alpha.581
  - @brains/templates@0.2.0-alpha.581

## 0.2.0-alpha.580

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.580
  - @brains/image@0.2.0-alpha.580
  - @brains/operation-context@0.2.0-alpha.580
  - @brains/site-composition@0.2.0-alpha.580
  - @brains/utils@0.2.0-alpha.580
  - @brains/plugins@0.2.0-alpha.580
  - @brains/recurring-checks@0.2.0-alpha.580
  - @brains/runtime-state@0.2.0-alpha.580
  - @brains/scheduler@0.2.0-alpha.580
  - @brains/templates@0.2.0-alpha.580

## 0.2.0-alpha.579

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.579
  - @brains/image@0.2.0-alpha.579
  - @brains/operation-context@0.2.0-alpha.579
  - @brains/site-composition@0.2.0-alpha.579
  - @brains/utils@0.2.0-alpha.579
  - @brains/plugins@0.2.0-alpha.579
  - @brains/recurring-checks@0.2.0-alpha.579
  - @brains/runtime-state@0.2.0-alpha.579
  - @brains/scheduler@0.2.0-alpha.579
  - @brains/templates@0.2.0-alpha.579

## 0.2.0-alpha.578

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.578
  - @brains/image@0.2.0-alpha.578
  - @brains/operation-context@0.2.0-alpha.578
  - @brains/site-composition@0.2.0-alpha.578
  - @brains/utils@0.2.0-alpha.578
  - @brains/plugins@0.2.0-alpha.578
  - @brains/recurring-checks@0.2.0-alpha.578
  - @brains/runtime-state@0.2.0-alpha.578
  - @brains/scheduler@0.2.0-alpha.578
  - @brains/templates@0.2.0-alpha.578

## 0.2.0-alpha.577

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.577
  - @brains/image@0.2.0-alpha.577
  - @brains/operation-context@0.2.0-alpha.577
  - @brains/site-composition@0.2.0-alpha.577
  - @brains/utils@0.2.0-alpha.577
  - @brains/plugins@0.2.0-alpha.577
  - @brains/recurring-checks@0.2.0-alpha.577
  - @brains/runtime-state@0.2.0-alpha.577
  - @brains/scheduler@0.2.0-alpha.577
  - @brains/templates@0.2.0-alpha.577

## 0.2.0-alpha.576

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.576
  - @brains/image@0.2.0-alpha.576
  - @brains/operation-context@0.2.0-alpha.576
  - @brains/site-composition@0.2.0-alpha.576
  - @brains/utils@0.2.0-alpha.576
  - @brains/plugins@0.2.0-alpha.576
  - @brains/recurring-checks@0.2.0-alpha.576
  - @brains/runtime-state@0.2.0-alpha.576
  - @brains/scheduler@0.2.0-alpha.576
  - @brains/templates@0.2.0-alpha.576

## 0.2.0-alpha.575

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.575
  - @brains/image@0.2.0-alpha.575
  - @brains/operation-context@0.2.0-alpha.575
  - @brains/site-composition@0.2.0-alpha.575
  - @brains/utils@0.2.0-alpha.575
  - @brains/plugins@0.2.0-alpha.575
  - @brains/recurring-checks@0.2.0-alpha.575
  - @brains/runtime-state@0.2.0-alpha.575
  - @brains/scheduler@0.2.0-alpha.575
  - @brains/templates@0.2.0-alpha.575

## 0.2.0-alpha.574

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.574
  - @brains/image@0.2.0-alpha.574
  - @brains/operation-context@0.2.0-alpha.574
  - @brains/site-composition@0.2.0-alpha.574
  - @brains/utils@0.2.0-alpha.574
  - @brains/plugins@0.2.0-alpha.574
  - @brains/recurring-checks@0.2.0-alpha.574
  - @brains/runtime-state@0.2.0-alpha.574
  - @brains/scheduler@0.2.0-alpha.574
  - @brains/templates@0.2.0-alpha.574

## 0.2.0-alpha.573

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.573
  - @brains/image@0.2.0-alpha.573
  - @brains/operation-context@0.2.0-alpha.573
  - @brains/site-composition@0.2.0-alpha.573
  - @brains/utils@0.2.0-alpha.573
  - @brains/plugins@0.2.0-alpha.573
  - @brains/recurring-checks@0.2.0-alpha.573
  - @brains/runtime-state@0.2.0-alpha.573
  - @brains/scheduler@0.2.0-alpha.573
  - @brains/templates@0.2.0-alpha.573

## 0.2.0-alpha.572

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.572
  - @brains/image@0.2.0-alpha.572
  - @brains/operation-context@0.2.0-alpha.572
  - @brains/site-composition@0.2.0-alpha.572
  - @brains/utils@0.2.0-alpha.572
  - @brains/plugins@0.2.0-alpha.572
  - @brains/recurring-checks@0.2.0-alpha.572
  - @brains/runtime-state@0.2.0-alpha.572
  - @brains/scheduler@0.2.0-alpha.572
  - @brains/templates@0.2.0-alpha.572

## 0.2.0-alpha.571

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.571
  - @brains/image@0.2.0-alpha.571
  - @brains/operation-context@0.2.0-alpha.571
  - @brains/site-composition@0.2.0-alpha.571
  - @brains/utils@0.2.0-alpha.571
  - @brains/plugins@0.2.0-alpha.571
  - @brains/recurring-checks@0.2.0-alpha.571
  - @brains/runtime-state@0.2.0-alpha.571
  - @brains/scheduler@0.2.0-alpha.571
  - @brains/templates@0.2.0-alpha.571

## 0.2.0-alpha.570

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.570
  - @brains/image@0.2.0-alpha.570
  - @brains/operation-context@0.2.0-alpha.570
  - @brains/site-composition@0.2.0-alpha.570
  - @brains/utils@0.2.0-alpha.570
  - @brains/plugins@0.2.0-alpha.570
  - @brains/recurring-checks@0.2.0-alpha.570
  - @brains/runtime-state@0.2.0-alpha.570
  - @brains/scheduler@0.2.0-alpha.570
  - @brains/templates@0.2.0-alpha.570

## 0.2.0-alpha.569

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.569
  - @brains/image@0.2.0-alpha.569
  - @brains/operation-context@0.2.0-alpha.569
  - @brains/site-composition@0.2.0-alpha.569
  - @brains/utils@0.2.0-alpha.569
  - @brains/plugins@0.2.0-alpha.569
  - @brains/recurring-checks@0.2.0-alpha.569
  - @brains/runtime-state@0.2.0-alpha.569
  - @brains/scheduler@0.2.0-alpha.569
  - @brains/templates@0.2.0-alpha.569

## 0.2.0-alpha.568

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.568
  - @brains/image@0.2.0-alpha.568
  - @brains/operation-context@0.2.0-alpha.568
  - @brains/site-composition@0.2.0-alpha.568
  - @brains/utils@0.2.0-alpha.568
  - @brains/plugins@0.2.0-alpha.568
  - @brains/recurring-checks@0.2.0-alpha.568
  - @brains/runtime-state@0.2.0-alpha.568
  - @brains/scheduler@0.2.0-alpha.568
  - @brains/templates@0.2.0-alpha.568

## 0.2.0-alpha.567

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.567
  - @brains/image@0.2.0-alpha.567
  - @brains/operation-context@0.2.0-alpha.567
  - @brains/site-composition@0.2.0-alpha.567
  - @brains/utils@0.2.0-alpha.567
  - @brains/plugins@0.2.0-alpha.567
  - @brains/recurring-checks@0.2.0-alpha.567
  - @brains/runtime-state@0.2.0-alpha.567
  - @brains/scheduler@0.2.0-alpha.567
  - @brains/templates@0.2.0-alpha.567

## 0.2.0-alpha.566

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.566
  - @brains/image@0.2.0-alpha.566
  - @brains/operation-context@0.2.0-alpha.566
  - @brains/site-composition@0.2.0-alpha.566
  - @brains/utils@0.2.0-alpha.566
  - @brains/plugins@0.2.0-alpha.566
  - @brains/recurring-checks@0.2.0-alpha.566
  - @brains/runtime-state@0.2.0-alpha.566
  - @brains/scheduler@0.2.0-alpha.566
  - @brains/templates@0.2.0-alpha.566

## 0.2.0-alpha.565

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.565
  - @brains/image@0.2.0-alpha.565
  - @brains/operation-context@0.2.0-alpha.565
  - @brains/site-composition@0.2.0-alpha.565
  - @brains/utils@0.2.0-alpha.565
  - @brains/plugins@0.2.0-alpha.565
  - @brains/recurring-checks@0.2.0-alpha.565
  - @brains/runtime-state@0.2.0-alpha.565
  - @brains/scheduler@0.2.0-alpha.565
  - @brains/templates@0.2.0-alpha.565

## 0.2.0-alpha.564

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.564
  - @brains/image@0.2.0-alpha.564
  - @brains/operation-context@0.2.0-alpha.564
  - @brains/site-composition@0.2.0-alpha.564
  - @brains/utils@0.2.0-alpha.564
  - @brains/plugins@0.2.0-alpha.564
  - @brains/recurring-checks@0.2.0-alpha.564
  - @brains/runtime-state@0.2.0-alpha.564
  - @brains/scheduler@0.2.0-alpha.564
  - @brains/templates@0.2.0-alpha.564

## 0.2.0-alpha.563

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.563
  - @brains/image@0.2.0-alpha.563
  - @brains/operation-context@0.2.0-alpha.563
  - @brains/site-composition@0.2.0-alpha.563
  - @brains/utils@0.2.0-alpha.563
  - @brains/plugins@0.2.0-alpha.563
  - @brains/recurring-checks@0.2.0-alpha.563
  - @brains/runtime-state@0.2.0-alpha.563
  - @brains/scheduler@0.2.0-alpha.563
  - @brains/templates@0.2.0-alpha.563

## 0.2.0-alpha.562

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.562
  - @brains/image@0.2.0-alpha.562
  - @brains/operation-context@0.2.0-alpha.562
  - @brains/site-composition@0.2.0-alpha.562
  - @brains/utils@0.2.0-alpha.562
  - @brains/plugins@0.2.0-alpha.562
  - @brains/recurring-checks@0.2.0-alpha.562
  - @brains/runtime-state@0.2.0-alpha.562
  - @brains/scheduler@0.2.0-alpha.562
  - @brains/templates@0.2.0-alpha.562

## 0.2.0-alpha.561

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.561
  - @brains/image@0.2.0-alpha.561
  - @brains/operation-context@0.2.0-alpha.561
  - @brains/site-composition@0.2.0-alpha.561
  - @brains/utils@0.2.0-alpha.561
  - @brains/plugins@0.2.0-alpha.561
  - @brains/recurring-checks@0.2.0-alpha.561
  - @brains/runtime-state@0.2.0-alpha.561
  - @brains/scheduler@0.2.0-alpha.561
  - @brains/templates@0.2.0-alpha.561

## 0.2.0-alpha.560

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.560
  - @brains/image@0.2.0-alpha.560
  - @brains/operation-context@0.2.0-alpha.560
  - @brains/site-composition@0.2.0-alpha.560
  - @brains/utils@0.2.0-alpha.560
  - @brains/plugins@0.2.0-alpha.560
  - @brains/recurring-checks@0.2.0-alpha.560
  - @brains/runtime-state@0.2.0-alpha.560
  - @brains/scheduler@0.2.0-alpha.560
  - @brains/templates@0.2.0-alpha.560

## 0.2.0-alpha.559

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.559
  - @brains/image@0.2.0-alpha.559
  - @brains/operation-context@0.2.0-alpha.559
  - @brains/site-composition@0.2.0-alpha.559
  - @brains/utils@0.2.0-alpha.559
  - @brains/plugins@0.2.0-alpha.559
  - @brains/recurring-checks@0.2.0-alpha.559
  - @brains/runtime-state@0.2.0-alpha.559
  - @brains/scheduler@0.2.0-alpha.559
  - @brains/templates@0.2.0-alpha.559

## 0.2.0-alpha.558

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.558
  - @brains/image@0.2.0-alpha.558
  - @brains/operation-context@0.2.0-alpha.558
  - @brains/site-composition@0.2.0-alpha.558
  - @brains/utils@0.2.0-alpha.558
  - @brains/plugins@0.2.0-alpha.558
  - @brains/recurring-checks@0.2.0-alpha.558
  - @brains/runtime-state@0.2.0-alpha.558
  - @brains/scheduler@0.2.0-alpha.558
  - @brains/templates@0.2.0-alpha.558

## 0.2.0-alpha.557

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.557
  - @brains/image@0.2.0-alpha.557
  - @brains/operation-context@0.2.0-alpha.557
  - @brains/site-composition@0.2.0-alpha.557
  - @brains/utils@0.2.0-alpha.557
  - @brains/plugins@0.2.0-alpha.557
  - @brains/recurring-checks@0.2.0-alpha.557
  - @brains/runtime-state@0.2.0-alpha.557
  - @brains/scheduler@0.2.0-alpha.557
  - @brains/templates@0.2.0-alpha.557

## 0.2.0-alpha.556

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.556
  - @brains/image@0.2.0-alpha.556
  - @brains/operation-context@0.2.0-alpha.556
  - @brains/site-composition@0.2.0-alpha.556
  - @brains/utils@0.2.0-alpha.556
  - @brains/plugins@0.2.0-alpha.556
  - @brains/recurring-checks@0.2.0-alpha.556
  - @brains/runtime-state@0.2.0-alpha.556
  - @brains/scheduler@0.2.0-alpha.556
  - @brains/templates@0.2.0-alpha.556

## 0.2.0-alpha.555

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.555
  - @brains/image@0.2.0-alpha.555
  - @brains/operation-context@0.2.0-alpha.555
  - @brains/site-composition@0.2.0-alpha.555
  - @brains/utils@0.2.0-alpha.555
  - @brains/plugins@0.2.0-alpha.555
  - @brains/recurring-checks@0.2.0-alpha.555
  - @brains/runtime-state@0.2.0-alpha.555
  - @brains/scheduler@0.2.0-alpha.555
  - @brains/templates@0.2.0-alpha.555

## 0.2.0-alpha.554

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.554
  - @brains/image@0.2.0-alpha.554
  - @brains/operation-context@0.2.0-alpha.554
  - @brains/site-composition@0.2.0-alpha.554
  - @brains/utils@0.2.0-alpha.554
  - @brains/plugins@0.2.0-alpha.554
  - @brains/recurring-checks@0.2.0-alpha.554
  - @brains/runtime-state@0.2.0-alpha.554
  - @brains/scheduler@0.2.0-alpha.554
  - @brains/templates@0.2.0-alpha.554

## 0.2.0-alpha.553

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.553
  - @brains/image@0.2.0-alpha.553
  - @brains/operation-context@0.2.0-alpha.553
  - @brains/site-composition@0.2.0-alpha.553
  - @brains/utils@0.2.0-alpha.553
  - @brains/plugins@0.2.0-alpha.553
  - @brains/recurring-checks@0.2.0-alpha.553
  - @brains/runtime-state@0.2.0-alpha.553
  - @brains/scheduler@0.2.0-alpha.553
  - @brains/templates@0.2.0-alpha.553

## 0.2.0-alpha.552

### Patch Changes

- Updated dependencies [[`fc9c13a`](https://github.com/rizom-ai/brains/commit/fc9c13abe1c72c6c132c0e3c95ffe745f4930333)]:
  - @brains/utils@0.2.0-alpha.552
  - @brains/contracts@0.2.0-alpha.552
  - @brains/image@0.2.0-alpha.552
  - @brains/site-composition@0.2.0-alpha.552
  - @brains/plugins@0.2.0-alpha.552
  - @brains/recurring-checks@0.2.0-alpha.552
  - @brains/runtime-state@0.2.0-alpha.552
  - @brains/scheduler@0.2.0-alpha.552
  - @brains/templates@0.2.0-alpha.552
  - @brains/operation-context@0.2.0-alpha.552

## 0.2.0-alpha.551

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.551
  - @brains/image@0.2.0-alpha.551
  - @brains/operation-context@0.2.0-alpha.551
  - @brains/site-composition@0.2.0-alpha.551
  - @brains/utils@0.2.0-alpha.551
  - @brains/plugins@0.2.0-alpha.551
  - @brains/recurring-checks@0.2.0-alpha.551
  - @brains/runtime-state@0.2.0-alpha.551
  - @brains/scheduler@0.2.0-alpha.551
  - @brains/templates@0.2.0-alpha.551

## 0.2.0-alpha.550

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.550
  - @brains/image@0.2.0-alpha.550
  - @brains/operation-context@0.2.0-alpha.550
  - @brains/site-composition@0.2.0-alpha.550
  - @brains/utils@0.2.0-alpha.550
  - @brains/plugins@0.2.0-alpha.550
  - @brains/recurring-checks@0.2.0-alpha.550
  - @brains/runtime-state@0.2.0-alpha.550
  - @brains/scheduler@0.2.0-alpha.550
  - @brains/templates@0.2.0-alpha.550

## 0.2.0-alpha.549

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.549
  - @brains/image@0.2.0-alpha.549
  - @brains/operation-context@0.2.0-alpha.549
  - @brains/site-composition@0.2.0-alpha.549
  - @brains/utils@0.2.0-alpha.549
  - @brains/plugins@0.2.0-alpha.549
  - @brains/recurring-checks@0.2.0-alpha.549
  - @brains/runtime-state@0.2.0-alpha.549
  - @brains/scheduler@0.2.0-alpha.549
  - @brains/templates@0.2.0-alpha.549

## 0.2.0-alpha.548

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.548
  - @brains/image@0.2.0-alpha.548
  - @brains/operation-context@0.2.0-alpha.548
  - @brains/site-composition@0.2.0-alpha.548
  - @brains/utils@0.2.0-alpha.548
  - @brains/plugins@0.2.0-alpha.548
  - @brains/recurring-checks@0.2.0-alpha.548
  - @brains/runtime-state@0.2.0-alpha.548
  - @brains/scheduler@0.2.0-alpha.548
  - @brains/templates@0.2.0-alpha.548

## 0.2.0-alpha.547

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.547
  - @brains/image@0.2.0-alpha.547
  - @brains/operation-context@0.2.0-alpha.547
  - @brains/site-composition@0.2.0-alpha.547
  - @brains/utils@0.2.0-alpha.547
  - @brains/plugins@0.2.0-alpha.547
  - @brains/recurring-checks@0.2.0-alpha.547
  - @brains/runtime-state@0.2.0-alpha.547
  - @brains/scheduler@0.2.0-alpha.547
  - @brains/templates@0.2.0-alpha.547

## 0.2.0-alpha.546

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.546
  - @brains/image@0.2.0-alpha.546
  - @brains/operation-context@0.2.0-alpha.546
  - @brains/site-composition@0.2.0-alpha.546
  - @brains/utils@0.2.0-alpha.546
  - @brains/plugins@0.2.0-alpha.546
  - @brains/recurring-checks@0.2.0-alpha.546
  - @brains/runtime-state@0.2.0-alpha.546
  - @brains/scheduler@0.2.0-alpha.546
  - @brains/templates@0.2.0-alpha.546

## 0.2.0-alpha.545

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.545
  - @brains/image@0.2.0-alpha.545
  - @brains/operation-context@0.2.0-alpha.545
  - @brains/site-composition@0.2.0-alpha.545
  - @brains/utils@0.2.0-alpha.545
  - @brains/plugins@0.2.0-alpha.545
  - @brains/recurring-checks@0.2.0-alpha.545
  - @brains/runtime-state@0.2.0-alpha.545
  - @brains/scheduler@0.2.0-alpha.545
  - @brains/templates@0.2.0-alpha.545

## 0.2.0-alpha.544

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.544
  - @brains/image@0.2.0-alpha.544
  - @brains/operation-context@0.2.0-alpha.544
  - @brains/site-composition@0.2.0-alpha.544
  - @brains/utils@0.2.0-alpha.544
  - @brains/plugins@0.2.0-alpha.544
  - @brains/recurring-checks@0.2.0-alpha.544
  - @brains/runtime-state@0.2.0-alpha.544
  - @brains/scheduler@0.2.0-alpha.544
  - @brains/templates@0.2.0-alpha.544

## 0.2.0-alpha.543

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.543
  - @brains/image@0.2.0-alpha.543
  - @brains/operation-context@0.2.0-alpha.543
  - @brains/site-composition@0.2.0-alpha.543
  - @brains/utils@0.2.0-alpha.543
  - @brains/plugins@0.2.0-alpha.543
  - @brains/recurring-checks@0.2.0-alpha.543
  - @brains/runtime-state@0.2.0-alpha.543
  - @brains/scheduler@0.2.0-alpha.543
  - @brains/templates@0.2.0-alpha.543

## 0.2.0-alpha.542

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.542
  - @brains/image@0.2.0-alpha.542
  - @brains/operation-context@0.2.0-alpha.542
  - @brains/site-composition@0.2.0-alpha.542
  - @brains/utils@0.2.0-alpha.542
  - @brains/plugins@0.2.0-alpha.542
  - @brains/recurring-checks@0.2.0-alpha.542
  - @brains/runtime-state@0.2.0-alpha.542
  - @brains/scheduler@0.2.0-alpha.542
  - @brains/templates@0.2.0-alpha.542

## 0.2.0-alpha.541

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.541
  - @brains/image@0.2.0-alpha.541
  - @brains/operation-context@0.2.0-alpha.541
  - @brains/site-composition@0.2.0-alpha.541
  - @brains/utils@0.2.0-alpha.541
  - @brains/plugins@0.2.0-alpha.541
  - @brains/recurring-checks@0.2.0-alpha.541
  - @brains/runtime-state@0.2.0-alpha.541
  - @brains/scheduler@0.2.0-alpha.541
  - @brains/templates@0.2.0-alpha.541

## 0.2.0-alpha.540

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.540
  - @brains/image@0.2.0-alpha.540
  - @brains/operation-context@0.2.0-alpha.540
  - @brains/site-composition@0.2.0-alpha.540
  - @brains/utils@0.2.0-alpha.540
  - @brains/plugins@0.2.0-alpha.540
  - @brains/recurring-checks@0.2.0-alpha.540
  - @brains/runtime-state@0.2.0-alpha.540
  - @brains/scheduler@0.2.0-alpha.540
  - @brains/templates@0.2.0-alpha.540

## 0.2.0-alpha.539

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.539
  - @brains/image@0.2.0-alpha.539
  - @brains/operation-context@0.2.0-alpha.539
  - @brains/site-composition@0.2.0-alpha.539
  - @brains/utils@0.2.0-alpha.539
  - @brains/plugins@0.2.0-alpha.539
  - @brains/recurring-checks@0.2.0-alpha.539
  - @brains/runtime-state@0.2.0-alpha.539
  - @brains/scheduler@0.2.0-alpha.539
  - @brains/templates@0.2.0-alpha.539

## 0.2.0-alpha.538

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.538
  - @brains/image@0.2.0-alpha.538
  - @brains/operation-context@0.2.0-alpha.538
  - @brains/site-composition@0.2.0-alpha.538
  - @brains/utils@0.2.0-alpha.538
  - @brains/plugins@0.2.0-alpha.538
  - @brains/recurring-checks@0.2.0-alpha.538
  - @brains/runtime-state@0.2.0-alpha.538
  - @brains/scheduler@0.2.0-alpha.538
  - @brains/templates@0.2.0-alpha.538

## 0.2.0-alpha.537

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.537
  - @brains/image@0.2.0-alpha.537
  - @brains/operation-context@0.2.0-alpha.537
  - @brains/site-composition@0.2.0-alpha.537
  - @brains/utils@0.2.0-alpha.537
  - @brains/plugins@0.2.0-alpha.537
  - @brains/recurring-checks@0.2.0-alpha.537
  - @brains/runtime-state@0.2.0-alpha.537
  - @brains/scheduler@0.2.0-alpha.537
  - @brains/templates@0.2.0-alpha.537

## 0.2.0-alpha.536

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.536
  - @brains/image@0.2.0-alpha.536
  - @brains/operation-context@0.2.0-alpha.536
  - @brains/site-composition@0.2.0-alpha.536
  - @brains/utils@0.2.0-alpha.536
  - @brains/plugins@0.2.0-alpha.536
  - @brains/recurring-checks@0.2.0-alpha.536
  - @brains/runtime-state@0.2.0-alpha.536
  - @brains/scheduler@0.2.0-alpha.536
  - @brains/templates@0.2.0-alpha.536

## 0.2.0-alpha.535

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.535
  - @brains/image@0.2.0-alpha.535
  - @brains/operation-context@0.2.0-alpha.535
  - @brains/site-composition@0.2.0-alpha.535
  - @brains/utils@0.2.0-alpha.535
  - @brains/plugins@0.2.0-alpha.535
  - @brains/recurring-checks@0.2.0-alpha.535
  - @brains/runtime-state@0.2.0-alpha.535
  - @brains/scheduler@0.2.0-alpha.535
  - @brains/templates@0.2.0-alpha.535

## 0.2.0-alpha.534

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.534
  - @brains/image@0.2.0-alpha.534
  - @brains/operation-context@0.2.0-alpha.534
  - @brains/site-composition@0.2.0-alpha.534
  - @brains/utils@0.2.0-alpha.534
  - @brains/plugins@0.2.0-alpha.534
  - @brains/recurring-checks@0.2.0-alpha.534
  - @brains/runtime-state@0.2.0-alpha.534
  - @brains/scheduler@0.2.0-alpha.534
  - @brains/templates@0.2.0-alpha.534

## 0.2.0-alpha.533

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.533
  - @brains/image@0.2.0-alpha.533
  - @brains/operation-context@0.2.0-alpha.533
  - @brains/site-composition@0.2.0-alpha.533
  - @brains/utils@0.2.0-alpha.533
  - @brains/plugins@0.2.0-alpha.533
  - @brains/recurring-checks@0.2.0-alpha.533
  - @brains/runtime-state@0.2.0-alpha.533
  - @brains/scheduler@0.2.0-alpha.533
  - @brains/templates@0.2.0-alpha.533

## 0.2.0-alpha.532

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.532
  - @brains/image@0.2.0-alpha.532
  - @brains/operation-context@0.2.0-alpha.532
  - @brains/site-composition@0.2.0-alpha.532
  - @brains/utils@0.2.0-alpha.532
  - @brains/plugins@0.2.0-alpha.532
  - @brains/recurring-checks@0.2.0-alpha.532
  - @brains/runtime-state@0.2.0-alpha.532
  - @brains/scheduler@0.2.0-alpha.532
  - @brains/templates@0.2.0-alpha.532

## 0.2.0-alpha.531

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.531
  - @brains/image@0.2.0-alpha.531
  - @brains/operation-context@0.2.0-alpha.531
  - @brains/site-composition@0.2.0-alpha.531
  - @brains/utils@0.2.0-alpha.531
  - @brains/plugins@0.2.0-alpha.531
  - @brains/recurring-checks@0.2.0-alpha.531
  - @brains/runtime-state@0.2.0-alpha.531
  - @brains/scheduler@0.2.0-alpha.531
  - @brains/templates@0.2.0-alpha.531

## 0.2.0-alpha.530

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.530
  - @brains/image@0.2.0-alpha.530
  - @brains/operation-context@0.2.0-alpha.530
  - @brains/site-composition@0.2.0-alpha.530
  - @brains/utils@0.2.0-alpha.530
  - @brains/plugins@0.2.0-alpha.530
  - @brains/recurring-checks@0.2.0-alpha.530
  - @brains/runtime-state@0.2.0-alpha.530
  - @brains/scheduler@0.2.0-alpha.530
  - @brains/templates@0.2.0-alpha.530

## 0.2.0-alpha.529

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.529
  - @brains/image@0.2.0-alpha.529
  - @brains/operation-context@0.2.0-alpha.529
  - @brains/site-composition@0.2.0-alpha.529
  - @brains/utils@0.2.0-alpha.529
  - @brains/plugins@0.2.0-alpha.529
  - @brains/recurring-checks@0.2.0-alpha.529
  - @brains/runtime-state@0.2.0-alpha.529
  - @brains/scheduler@0.2.0-alpha.529
  - @brains/templates@0.2.0-alpha.529

## 0.2.0-alpha.528

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.528
  - @brains/image@0.2.0-alpha.528
  - @brains/operation-context@0.2.0-alpha.528
  - @brains/site-composition@0.2.0-alpha.528
  - @brains/utils@0.2.0-alpha.528
  - @brains/plugins@0.2.0-alpha.528
  - @brains/recurring-checks@0.2.0-alpha.528
  - @brains/runtime-state@0.2.0-alpha.528
  - @brains/scheduler@0.2.0-alpha.528
  - @brains/templates@0.2.0-alpha.528

## 0.2.0-alpha.527

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.527
  - @brains/image@0.2.0-alpha.527
  - @brains/operation-context@0.2.0-alpha.527
  - @brains/site-composition@0.2.0-alpha.527
  - @brains/utils@0.2.0-alpha.527
  - @brains/plugins@0.2.0-alpha.527
  - @brains/recurring-checks@0.2.0-alpha.527
  - @brains/runtime-state@0.2.0-alpha.527
  - @brains/scheduler@0.2.0-alpha.527
  - @brains/templates@0.2.0-alpha.527

## 0.2.0-alpha.526

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.526
  - @brains/image@0.2.0-alpha.526
  - @brains/operation-context@0.2.0-alpha.526
  - @brains/site-composition@0.2.0-alpha.526
  - @brains/utils@0.2.0-alpha.526
  - @brains/plugins@0.2.0-alpha.526
  - @brains/recurring-checks@0.2.0-alpha.526
  - @brains/runtime-state@0.2.0-alpha.526
  - @brains/scheduler@0.2.0-alpha.526
  - @brains/templates@0.2.0-alpha.526

## 0.2.0-alpha.525

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.525
  - @brains/image@0.2.0-alpha.525
  - @brains/operation-context@0.2.0-alpha.525
  - @brains/site-composition@0.2.0-alpha.525
  - @brains/utils@0.2.0-alpha.525
  - @brains/plugins@0.2.0-alpha.525
  - @brains/recurring-checks@0.2.0-alpha.525
  - @brains/runtime-state@0.2.0-alpha.525
  - @brains/scheduler@0.2.0-alpha.525
  - @brains/templates@0.2.0-alpha.525

## 0.2.0-alpha.524

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.524
  - @brains/image@0.2.0-alpha.524
  - @brains/operation-context@0.2.0-alpha.524
  - @brains/site-composition@0.2.0-alpha.524
  - @brains/utils@0.2.0-alpha.524
  - @brains/plugins@0.2.0-alpha.524
  - @brains/recurring-checks@0.2.0-alpha.524
  - @brains/runtime-state@0.2.0-alpha.524
  - @brains/scheduler@0.2.0-alpha.524
  - @brains/templates@0.2.0-alpha.524

## 0.2.0-alpha.523

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.523
  - @brains/image@0.2.0-alpha.523
  - @brains/operation-context@0.2.0-alpha.523
  - @brains/site-composition@0.2.0-alpha.523
  - @brains/utils@0.2.0-alpha.523
  - @brains/plugins@0.2.0-alpha.523
  - @brains/recurring-checks@0.2.0-alpha.523
  - @brains/runtime-state@0.2.0-alpha.523
  - @brains/scheduler@0.2.0-alpha.523
  - @brains/templates@0.2.0-alpha.523

## 0.2.0-alpha.522

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.522
  - @brains/image@0.2.0-alpha.522
  - @brains/operation-context@0.2.0-alpha.522
  - @brains/site-composition@0.2.0-alpha.522
  - @brains/utils@0.2.0-alpha.522
  - @brains/plugins@0.2.0-alpha.522
  - @brains/recurring-checks@0.2.0-alpha.522
  - @brains/runtime-state@0.2.0-alpha.522
  - @brains/scheduler@0.2.0-alpha.522
  - @brains/templates@0.2.0-alpha.522

## 0.2.0-alpha.521

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.521
  - @brains/image@0.2.0-alpha.521
  - @brains/operation-context@0.2.0-alpha.521
  - @brains/site-composition@0.2.0-alpha.521
  - @brains/utils@0.2.0-alpha.521
  - @brains/plugins@0.2.0-alpha.521
  - @brains/recurring-checks@0.2.0-alpha.521
  - @brains/runtime-state@0.2.0-alpha.521
  - @brains/scheduler@0.2.0-alpha.521
  - @brains/templates@0.2.0-alpha.521

## 0.2.0-alpha.520

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.520
  - @brains/image@0.2.0-alpha.520
  - @brains/operation-context@0.2.0-alpha.520
  - @brains/site-composition@0.2.0-alpha.520
  - @brains/utils@0.2.0-alpha.520
  - @brains/plugins@0.2.0-alpha.520
  - @brains/recurring-checks@0.2.0-alpha.520
  - @brains/runtime-state@0.2.0-alpha.520
  - @brains/scheduler@0.2.0-alpha.520
  - @brains/templates@0.2.0-alpha.520

## 0.2.0-alpha.519

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.519
  - @brains/image@0.2.0-alpha.519
  - @brains/operation-context@0.2.0-alpha.519
  - @brains/site-composition@0.2.0-alpha.519
  - @brains/utils@0.2.0-alpha.519
  - @brains/plugins@0.2.0-alpha.519
  - @brains/recurring-checks@0.2.0-alpha.519
  - @brains/runtime-state@0.2.0-alpha.519
  - @brains/scheduler@0.2.0-alpha.519
  - @brains/templates@0.2.0-alpha.519

## 0.2.0-alpha.518

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.518
  - @brains/image@0.2.0-alpha.518
  - @brains/operation-context@0.2.0-alpha.518
  - @brains/site-composition@0.2.0-alpha.518
  - @brains/utils@0.2.0-alpha.518
  - @brains/plugins@0.2.0-alpha.518
  - @brains/recurring-checks@0.2.0-alpha.518
  - @brains/runtime-state@0.2.0-alpha.518
  - @brains/scheduler@0.2.0-alpha.518
  - @brains/templates@0.2.0-alpha.518

## 0.2.0-alpha.517

### Patch Changes

- Updated dependencies [[`3e65a69`](https://github.com/rizom-ai/brains/commit/3e65a693af743469a11a12e493f8ee5e3f8092fb)]:
  - @brains/contracts@0.2.0-alpha.517
  - @brains/operation-context@0.2.0-alpha.517
  - @brains/site-composition@0.2.0-alpha.517
  - @brains/plugins@0.2.0-alpha.517
  - @brains/templates@0.2.0-alpha.517
  - @brains/image@0.2.0-alpha.517
  - @brains/recurring-checks@0.2.0-alpha.517
  - @brains/utils@0.2.0-alpha.517
  - @brains/runtime-state@0.2.0-alpha.517
  - @brains/scheduler@0.2.0-alpha.517

## 0.2.0-alpha.516

### Minor Changes

- [#557](https://github.com/rizom-ai/brains/pull/557) [`4f055f3`](https://github.com/rizom-ai/brains/commit/4f055f34a33f2a869b58413d30aa18a07dbc1a84) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `system_update` takes exactly one typed `operation`: `{ kind: "fields", fields }`, `{ kind: "content", content }`, `{ kind: "edits", edits }`, or `{ kind: "source", source }`. The flat `fields`, `content`, `edits`, and `source` arguments are removed, and unknown or mixed arguments are rejected by the schema instead of being stripped or reconciled in the handler. Direct callers migrate to the typed operation.

  JSON in a content replacement is stored literally; it is no longer inferred as a field update. A confirmation must replay the exact approval args the proposal returned; a confirmed call that omits the operation is rejected instead of being recovered from the pending approval. Approval still pins a user-message source to its message and content hash.

  Agent and MCP tool schemas are strict at the root and inside operation branches while plugin-owned field maps stay open, so models and clients see the same contract the handler enforces.

### Patch Changes

- [#557](https://github.com/rizom-ai/brains/pull/557) [`ce66cd5`](https://github.com/rizom-ai/brains/commit/ce66cd5195a0f020ed78096debc8e82069951454) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `system_get` accepts `part: "body"` to return the stored Markdown without its leading frontmatter, stripped by the host. A request to show or copy a note's body verbatim no longer depends on the model removing frontmatter correctly. The default (`full`) is unchanged.

- Updated dependencies [[`6d8e2c8`](https://github.com/rizom-ai/brains/commit/6d8e2c8aebd9a3012c9ba5a2cc8b3e360927788a)]:
  - @brains/plugins@0.2.0-alpha.516
  - @brains/image@0.2.0-alpha.516
  - @brains/recurring-checks@0.2.0-alpha.516
  - @brains/contracts@0.2.0-alpha.516
  - @brains/operation-context@0.2.0-alpha.516
  - @brains/site-composition@0.2.0-alpha.516
  - @brains/utils@0.2.0-alpha.516
  - @brains/runtime-state@0.2.0-alpha.516
  - @brains/scheduler@0.2.0-alpha.516
  - @brains/templates@0.2.0-alpha.516

## 0.2.0-alpha.515

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.515
  - @brains/image@0.2.0-alpha.515
  - @brains/operation-context@0.2.0-alpha.515
  - @brains/site-composition@0.2.0-alpha.515
  - @brains/utils@0.2.0-alpha.515
  - @brains/plugins@0.2.0-alpha.515
  - @brains/recurring-checks@0.2.0-alpha.515
  - @brains/runtime-state@0.2.0-alpha.515
  - @brains/scheduler@0.2.0-alpha.515
  - @brains/templates@0.2.0-alpha.515

## 0.2.0-alpha.514

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.514
  - @brains/image@0.2.0-alpha.514
  - @brains/operation-context@0.2.0-alpha.514
  - @brains/site-composition@0.2.0-alpha.514
  - @brains/utils@0.2.0-alpha.514
  - @brains/plugins@0.2.0-alpha.514
  - @brains/recurring-checks@0.2.0-alpha.514
  - @brains/runtime-state@0.2.0-alpha.514
  - @brains/scheduler@0.2.0-alpha.514
  - @brains/templates@0.2.0-alpha.514

## 0.2.0-alpha.513

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.513
  - @brains/image@0.2.0-alpha.513
  - @brains/operation-context@0.2.0-alpha.513
  - @brains/site-composition@0.2.0-alpha.513
  - @brains/utils@0.2.0-alpha.513
  - @brains/plugins@0.2.0-alpha.513
  - @brains/recurring-checks@0.2.0-alpha.513
  - @brains/runtime-state@0.2.0-alpha.513
  - @brains/scheduler@0.2.0-alpha.513
  - @brains/templates@0.2.0-alpha.513

## 0.2.0-alpha.512

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.512
  - @brains/image@0.2.0-alpha.512
  - @brains/operation-context@0.2.0-alpha.512
  - @brains/site-composition@0.2.0-alpha.512
  - @brains/utils@0.2.0-alpha.512
  - @brains/plugins@0.2.0-alpha.512
  - @brains/recurring-checks@0.2.0-alpha.512
  - @brains/runtime-state@0.2.0-alpha.512
  - @brains/scheduler@0.2.0-alpha.512
  - @brains/templates@0.2.0-alpha.512

## 0.2.0-alpha.511

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.511
  - @brains/image@0.2.0-alpha.511
  - @brains/contracts@0.2.0-alpha.511
  - @brains/operation-context@0.2.0-alpha.511
  - @brains/site-composition@0.2.0-alpha.511
  - @brains/utils@0.2.0-alpha.511
  - @brains/recurring-checks@0.2.0-alpha.511
  - @brains/runtime-state@0.2.0-alpha.511
  - @brains/scheduler@0.2.0-alpha.511
  - @brains/templates@0.2.0-alpha.511

## 0.2.0-alpha.510

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.510
  - @brains/image@0.2.0-alpha.510
  - @brains/operation-context@0.2.0-alpha.510
  - @brains/site-composition@0.2.0-alpha.510
  - @brains/utils@0.2.0-alpha.510
  - @brains/plugins@0.2.0-alpha.510
  - @brains/recurring-checks@0.2.0-alpha.510
  - @brains/runtime-state@0.2.0-alpha.510
  - @brains/scheduler@0.2.0-alpha.510
  - @brains/templates@0.2.0-alpha.510

## 0.2.0-alpha.509

### Patch Changes

- Updated dependencies [[`010d171`](https://github.com/rizom-ai/brains/commit/010d1713adba894a2151af948016a2073f0cc72c)]:
  - @brains/utils@0.2.0-alpha.509
  - @brains/site-composition@0.2.0-alpha.509
  - @brains/plugins@0.2.0-alpha.509
  - @brains/templates@0.2.0-alpha.509
  - @brains/contracts@0.2.0-alpha.509
  - @brains/image@0.2.0-alpha.509
  - @brains/recurring-checks@0.2.0-alpha.509
  - @brains/runtime-state@0.2.0-alpha.509
  - @brains/scheduler@0.2.0-alpha.509
  - @brains/operation-context@0.2.0-alpha.509

## 0.2.0-alpha.508

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.508
  - @brains/image@0.2.0-alpha.508
  - @brains/operation-context@0.2.0-alpha.508
  - @brains/site-composition@0.2.0-alpha.508
  - @brains/utils@0.2.0-alpha.508
  - @brains/plugins@0.2.0-alpha.508
  - @brains/recurring-checks@0.2.0-alpha.508
  - @brains/runtime-state@0.2.0-alpha.508
  - @brains/scheduler@0.2.0-alpha.508
  - @brains/templates@0.2.0-alpha.508

## 0.2.0-alpha.507

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.507
  - @brains/image@0.2.0-alpha.507
  - @brains/operation-context@0.2.0-alpha.507
  - @brains/site-composition@0.2.0-alpha.507
  - @brains/utils@0.2.0-alpha.507
  - @brains/plugins@0.2.0-alpha.507
  - @brains/recurring-checks@0.2.0-alpha.507
  - @brains/runtime-state@0.2.0-alpha.507
  - @brains/scheduler@0.2.0-alpha.507
  - @brains/templates@0.2.0-alpha.507

## 0.2.0-alpha.506

### Patch Changes

- [#574](https://github.com/rizom-ai/brains/pull/574) [`392a783`](https://github.com/rizom-ai/brains/commit/392a7831c91f0b7a1b154eaec506b128821c1004) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The system_update replacement preview bounds its line diff by a fixed number of changed lines instead of a 100 ms clock, so the same replacement previews the same way on a loaded machine; the omitted-diff note names the bound.

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.506
  - @brains/image@0.2.0-alpha.506
  - @brains/operation-context@0.2.0-alpha.506
  - @brains/site-composition@0.2.0-alpha.506
  - @brains/utils@0.2.0-alpha.506
  - @brains/plugins@0.2.0-alpha.506
  - @brains/recurring-checks@0.2.0-alpha.506
  - @brains/runtime-state@0.2.0-alpha.506
  - @brains/scheduler@0.2.0-alpha.506
  - @brains/templates@0.2.0-alpha.506

## 0.2.0-alpha.505

### Patch Changes

- Updated dependencies [[`44addbc`](https://github.com/rizom-ai/brains/commit/44addbc8095c8be96762f7eabeadd291c00a253b)]:
  - @brains/contracts@0.2.0-alpha.505
  - @brains/plugins@0.2.0-alpha.505
  - @brains/operation-context@0.2.0-alpha.505
  - @brains/site-composition@0.2.0-alpha.505
  - @brains/templates@0.2.0-alpha.505
  - @brains/image@0.2.0-alpha.505
  - @brains/recurring-checks@0.2.0-alpha.505
  - @brains/utils@0.2.0-alpha.505
  - @brains/runtime-state@0.2.0-alpha.505
  - @brains/scheduler@0.2.0-alpha.505

## 0.2.0-alpha.504

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.504
  - @brains/image@0.2.0-alpha.504
  - @brains/operation-context@0.2.0-alpha.504
  - @brains/site-composition@0.2.0-alpha.504
  - @brains/utils@0.2.0-alpha.504
  - @brains/plugins@0.2.0-alpha.504
  - @brains/recurring-checks@0.2.0-alpha.504
  - @brains/runtime-state@0.2.0-alpha.504
  - @brains/scheduler@0.2.0-alpha.504
  - @brains/templates@0.2.0-alpha.504

## 0.2.0-alpha.503

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.503
  - @brains/image@0.2.0-alpha.503
  - @brains/operation-context@0.2.0-alpha.503
  - @brains/site-composition@0.2.0-alpha.503
  - @brains/utils@0.2.0-alpha.503
  - @brains/plugins@0.2.0-alpha.503
  - @brains/recurring-checks@0.2.0-alpha.503
  - @brains/runtime-state@0.2.0-alpha.503
  - @brains/scheduler@0.2.0-alpha.503
  - @brains/templates@0.2.0-alpha.503

## 0.2.0-alpha.502

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.502
  - @brains/image@0.2.0-alpha.502
  - @brains/operation-context@0.2.0-alpha.502
  - @brains/site-composition@0.2.0-alpha.502
  - @brains/utils@0.2.0-alpha.502
  - @brains/plugins@0.2.0-alpha.502
  - @brains/recurring-checks@0.2.0-alpha.502
  - @brains/runtime-state@0.2.0-alpha.502
  - @brains/scheduler@0.2.0-alpha.502
  - @brains/templates@0.2.0-alpha.502

## 0.2.0-alpha.501

### Patch Changes

- Updated dependencies [[`8932425`](https://github.com/rizom-ai/brains/commit/8932425101438c3eef1f60ac0f584b2974e9a465)]:
  - @brains/scheduler@0.2.0-alpha.501
  - @brains/plugins@0.2.0-alpha.501
  - @brains/recurring-checks@0.2.0-alpha.501
  - @brains/image@0.2.0-alpha.501
  - @brains/contracts@0.2.0-alpha.501
  - @brains/operation-context@0.2.0-alpha.501
  - @brains/site-composition@0.2.0-alpha.501
  - @brains/utils@0.2.0-alpha.501
  - @brains/runtime-state@0.2.0-alpha.501
  - @brains/templates@0.2.0-alpha.501

## 0.2.0-alpha.500

### Patch Changes

- Updated dependencies [[`c7614c9`](https://github.com/rizom-ai/brains/commit/c7614c957ae37e258ada6647b1090d5a6d86bf65)]:
  - @brains/recurring-checks@0.2.0-alpha.500
  - @brains/plugins@0.2.0-alpha.500
  - @brains/image@0.2.0-alpha.500
  - @brains/contracts@0.2.0-alpha.500
  - @brains/operation-context@0.2.0-alpha.500
  - @brains/site-composition@0.2.0-alpha.500
  - @brains/utils@0.2.0-alpha.500
  - @brains/runtime-state@0.2.0-alpha.500
  - @brains/scheduler@0.2.0-alpha.500
  - @brains/templates@0.2.0-alpha.500

## 0.2.0-alpha.499

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.499
  - @brains/image@0.2.0-alpha.499
  - @brains/operation-context@0.2.0-alpha.499
  - @brains/site-composition@0.2.0-alpha.499
  - @brains/utils@0.2.0-alpha.499
  - @brains/plugins@0.2.0-alpha.499
  - @brains/recurring-checks@0.2.0-alpha.499
  - @brains/runtime-state@0.2.0-alpha.499
  - @brains/scheduler@0.2.0-alpha.499
  - @brains/templates@0.2.0-alpha.499

## 0.2.0-alpha.498

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.498
  - @brains/image@0.2.0-alpha.498
  - @brains/operation-context@0.2.0-alpha.498
  - @brains/site-composition@0.2.0-alpha.498
  - @brains/utils@0.2.0-alpha.498
  - @brains/plugins@0.2.0-alpha.498
  - @brains/recurring-checks@0.2.0-alpha.498
  - @brains/runtime-state@0.2.0-alpha.498
  - @brains/scheduler@0.2.0-alpha.498
  - @brains/templates@0.2.0-alpha.498

## 0.2.0-alpha.497

### Patch Changes

- [#549](https://github.com/rizom-ai/brains/pull/549) [`769c063`](https://github.com/rizom-ai/brains/commit/769c063b4f2fa550a6f63548df8bbfe8e98630f5) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Replace full-corpus topic projection waves with bounded, resumable per-source voting jobs and role-weighted topic selection. Stronger challengers can replace weak topics at the cap once every source has been read, while unchanged sources avoid AI calls. A failing source is retried alone and abstains after repeated failures instead of blocking extraction. Forward job cancellation through template generation, heal stale votes on settled startup, and release retired topic projection ownership without deleting existing content.

- Updated dependencies [[`769c063`](https://github.com/rizom-ai/brains/commit/769c063b4f2fa550a6f63548df8bbfe8e98630f5)]:
  - @brains/plugins@0.2.0-alpha.497
  - @brains/image@0.2.0-alpha.497
  - @brains/contracts@0.2.0-alpha.497
  - @brains/operation-context@0.2.0-alpha.497
  - @brains/site-composition@0.2.0-alpha.497
  - @brains/utils@0.2.0-alpha.497
  - @brains/recurring-checks@0.2.0-alpha.497
  - @brains/runtime-state@0.2.0-alpha.497
  - @brains/scheduler@0.2.0-alpha.497
  - @brains/templates@0.2.0-alpha.497

## 0.2.0-alpha.496

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.496
  - @brains/image@0.2.0-alpha.496
  - @brains/operation-context@0.2.0-alpha.496
  - @brains/site-composition@0.2.0-alpha.496
  - @brains/utils@0.2.0-alpha.496
  - @brains/plugins@0.2.0-alpha.496
  - @brains/recurring-checks@0.2.0-alpha.496
  - @brains/runtime-state@0.2.0-alpha.496
  - @brains/scheduler@0.2.0-alpha.496
  - @brains/templates@0.2.0-alpha.496

## 0.2.0-alpha.495

### Patch Changes

- [`205f50c`](https://github.com/rizom-ai/brains/commit/205f50c0a65228c259206b2ac8ebd7d28db807ae) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Remove the obsolete Effect v3 Promise-failure wrapper and use Effect v4's native Promise runner for shell, daemon, and job-runtime ownership. Preserve original failure values, all-siblings-settled startup phases, declaration-order failure selection, and shared cleanup barriers for concurrent shutdown callers.

- Updated dependencies [[`a3f4b3d`](https://github.com/rizom-ai/brains/commit/a3f4b3de998dd79d4dc58f0c4bc3956960c42892), [`7d956d4`](https://github.com/rizom-ai/brains/commit/7d956d4310615b3b04d005ff11281e897731efde)]:
  - @brains/utils@0.2.0-alpha.495
  - @brains/contracts@0.2.0-alpha.495
  - @brains/image@0.2.0-alpha.495
  - @brains/site-composition@0.2.0-alpha.495
  - @brains/plugins@0.2.0-alpha.495
  - @brains/recurring-checks@0.2.0-alpha.495
  - @brains/runtime-state@0.2.0-alpha.495
  - @brains/scheduler@0.2.0-alpha.495
  - @brains/templates@0.2.0-alpha.495
  - @brains/operation-context@0.2.0-alpha.495

## 0.2.0-alpha.494

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.494
  - @brains/image@0.2.0-alpha.494
  - @brains/operation-context@0.2.0-alpha.494
  - @brains/site-composition@0.2.0-alpha.494
  - @brains/utils@0.2.0-alpha.494
  - @brains/plugins@0.2.0-alpha.494
  - @brains/recurring-checks@0.2.0-alpha.494
  - @brains/runtime-state@0.2.0-alpha.494
  - @brains/scheduler@0.2.0-alpha.494
  - @brains/templates@0.2.0-alpha.494

## 0.2.0-alpha.493

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.493
  - @brains/recurring-checks@0.2.0-alpha.493
  - @brains/image@0.2.0-alpha.493
  - @brains/contracts@0.2.0-alpha.493
  - @brains/operation-context@0.2.0-alpha.493
  - @brains/site-composition@0.2.0-alpha.493
  - @brains/utils@0.2.0-alpha.493
  - @brains/runtime-state@0.2.0-alpha.493
  - @brains/scheduler@0.2.0-alpha.493
  - @brains/templates@0.2.0-alpha.493

## 0.2.0-alpha.492

### Patch Changes

- Updated dependencies [[`f3d28c7`](https://github.com/rizom-ai/brains/commit/f3d28c7e7a42182edef83b05780b16c4713e7b3a)]:
  - @brains/contracts@0.2.0-alpha.492
  - @brains/operation-context@0.2.0-alpha.492
  - @brains/site-composition@0.2.0-alpha.492
  - @brains/plugins@0.2.0-alpha.492
  - @brains/templates@0.2.0-alpha.492
  - @brains/image@0.2.0-alpha.492
  - @brains/recurring-checks@0.2.0-alpha.492
  - @brains/utils@0.2.0-alpha.492
  - @brains/runtime-state@0.2.0-alpha.492
  - @brains/scheduler@0.2.0-alpha.492

## 0.2.0-alpha.491

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.491
  - @brains/image@0.2.0-alpha.491
  - @brains/operation-context@0.2.0-alpha.491
  - @brains/site-composition@0.2.0-alpha.491
  - @brains/utils@0.2.0-alpha.491
  - @brains/plugins@0.2.0-alpha.491
  - @brains/recurring-checks@0.2.0-alpha.491
  - @brains/runtime-state@0.2.0-alpha.491
  - @brains/scheduler@0.2.0-alpha.491
  - @brains/templates@0.2.0-alpha.491

## 0.2.0-alpha.490

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.490
  - @brains/image@0.2.0-alpha.490
  - @brains/operation-context@0.2.0-alpha.490
  - @brains/site-composition@0.2.0-alpha.490
  - @brains/utils@0.2.0-alpha.490
  - @brains/plugins@0.2.0-alpha.490
  - @brains/recurring-checks@0.2.0-alpha.490
  - @brains/runtime-state@0.2.0-alpha.490
  - @brains/scheduler@0.2.0-alpha.490
  - @brains/templates@0.2.0-alpha.490

## 0.2.0-alpha.489

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.489
  - @brains/image@0.2.0-alpha.489
  - @brains/operation-context@0.2.0-alpha.489
  - @brains/site-composition@0.2.0-alpha.489
  - @brains/utils@0.2.0-alpha.489
  - @brains/plugins@0.2.0-alpha.489
  - @brains/recurring-checks@0.2.0-alpha.489
  - @brains/runtime-state@0.2.0-alpha.489
  - @brains/scheduler@0.2.0-alpha.489
  - @brains/templates@0.2.0-alpha.489

## 0.2.0-alpha.488

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.488
  - @brains/image@0.2.0-alpha.488
  - @brains/operation-context@0.2.0-alpha.488
  - @brains/site-composition@0.2.0-alpha.488
  - @brains/utils@0.2.0-alpha.488
  - @brains/plugins@0.2.0-alpha.488
  - @brains/recurring-checks@0.2.0-alpha.488
  - @brains/runtime-state@0.2.0-alpha.488
  - @brains/scheduler@0.2.0-alpha.488
  - @brains/templates@0.2.0-alpha.488

## 0.2.0-alpha.487

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.487
  - @brains/image@0.2.0-alpha.487
  - @brains/operation-context@0.2.0-alpha.487
  - @brains/site-composition@0.2.0-alpha.487
  - @brains/utils@0.2.0-alpha.487
  - @brains/plugins@0.2.0-alpha.487
  - @brains/recurring-checks@0.2.0-alpha.487
  - @brains/runtime-state@0.2.0-alpha.487
  - @brains/scheduler@0.2.0-alpha.487
  - @brains/templates@0.2.0-alpha.487

## 0.2.0-alpha.486

### Patch Changes

- Updated dependencies [[`284bc37`](https://github.com/rizom-ai/brains/commit/284bc3738665e4e452fabb6af41d161292cd8a76), [`f513b77`](https://github.com/rizom-ai/brains/commit/f513b779dfcbba13ff48bec3f0ba373855f030e3)]:
  - @brains/contracts@0.2.0-alpha.486
  - @brains/operation-context@0.2.0-alpha.486
  - @brains/site-composition@0.2.0-alpha.486
  - @brains/plugins@0.2.0-alpha.486
  - @brains/templates@0.2.0-alpha.486
  - @brains/image@0.2.0-alpha.486
  - @brains/recurring-checks@0.2.0-alpha.486
  - @brains/utils@0.2.0-alpha.486
  - @brains/runtime-state@0.2.0-alpha.486
  - @brains/scheduler@0.2.0-alpha.486

## 0.2.0-alpha.485

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.485
  - @brains/image@0.2.0-alpha.485
  - @brains/operation-context@0.2.0-alpha.485
  - @brains/site-composition@0.2.0-alpha.485
  - @brains/utils@0.2.0-alpha.485
  - @brains/plugins@0.2.0-alpha.485
  - @brains/recurring-checks@0.2.0-alpha.485
  - @brains/runtime-state@0.2.0-alpha.485
  - @brains/scheduler@0.2.0-alpha.485
  - @brains/templates@0.2.0-alpha.485

## 0.2.0-alpha.484

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.484
  - @brains/image@0.2.0-alpha.484
  - @brains/operation-context@0.2.0-alpha.484
  - @brains/site-composition@0.2.0-alpha.484
  - @brains/utils@0.2.0-alpha.484
  - @brains/plugins@0.2.0-alpha.484
  - @brains/recurring-checks@0.2.0-alpha.484
  - @brains/runtime-state@0.2.0-alpha.484
  - @brains/scheduler@0.2.0-alpha.484
  - @brains/templates@0.2.0-alpha.484

## 0.2.0-alpha.483

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.483
  - @brains/image@0.2.0-alpha.483
  - @brains/operation-context@0.2.0-alpha.483
  - @brains/site-composition@0.2.0-alpha.483
  - @brains/utils@0.2.0-alpha.483
  - @brains/plugins@0.2.0-alpha.483
  - @brains/recurring-checks@0.2.0-alpha.483
  - @brains/runtime-state@0.2.0-alpha.483
  - @brains/scheduler@0.2.0-alpha.483
  - @brains/templates@0.2.0-alpha.483

## 0.2.0-alpha.482

### Minor Changes

- [#502](https://github.com/rizom-ai/brains/pull/502) [`8635261`](https://github.com/rizom-ai/brains/commit/8635261cde1caacac56e009c2b976b3ceabff53b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `system_update` can take a full replacement verbatim from the user's message: `source: { kind: "user-message", startAfter, endBefore, boundaryMode?, messageId? }`, the same source `system_create` accepts, as an alternative to `fields`, `content` or `edits` (exactly one of the four). The server reads the text from the stored message, so a large rewrite the user supplied is no longer re-typed by the model and cannot drift. The proposal shows the normal diff; approval replays the source pinned to its message and content hash, and fails if that message text changed instead of writing other text.

  Replacement text without frontmatter, from `content` or `source`, now replaces the body and keeps the entity's stored frontmatter; text with frontmatter still replaces the whole document. Previously body-only text dropped a note's frontmatter and was rejected for types with structured frontmatter. Types without a body reject body-only text.

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.482
  - @brains/image@0.2.0-alpha.482
  - @brains/operation-context@0.2.0-alpha.482
  - @brains/site-composition@0.2.0-alpha.482
  - @brains/utils@0.2.0-alpha.482
  - @brains/plugins@0.2.0-alpha.482
  - @brains/recurring-checks@0.2.0-alpha.482
  - @brains/runtime-state@0.2.0-alpha.482
  - @brains/scheduler@0.2.0-alpha.482
  - @brains/templates@0.2.0-alpha.482

## 0.2.0-alpha.481

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.481
  - @brains/image@0.2.0-alpha.481
  - @brains/contracts@0.2.0-alpha.481
  - @brains/operation-context@0.2.0-alpha.481
  - @brains/site-composition@0.2.0-alpha.481
  - @brains/utils@0.2.0-alpha.481
  - @brains/recurring-checks@0.2.0-alpha.481
  - @brains/runtime-state@0.2.0-alpha.481
  - @brains/scheduler@0.2.0-alpha.481
  - @brains/templates@0.2.0-alpha.481

## 0.2.0-alpha.480

### Patch Changes

- Updated dependencies []:
  - @brains/runtime-state@0.2.0-alpha.480
  - @brains/image@0.2.0-alpha.480
  - @brains/plugins@0.2.0-alpha.480
  - @brains/recurring-checks@0.2.0-alpha.480
  - @brains/contracts@0.2.0-alpha.480
  - @brains/operation-context@0.2.0-alpha.480
  - @brains/site-composition@0.2.0-alpha.480
  - @brains/utils@0.2.0-alpha.480
  - @brains/scheduler@0.2.0-alpha.480
  - @brains/templates@0.2.0-alpha.480

## 0.2.0-alpha.479

### Patch Changes

- [#495](https://github.com/rizom-ai/brains/pull/495) [`17991cc`](https://github.com/rizom-ai/brains/commit/17991cc010e1d0b647e636d4714fc7dede69717a) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Entity lookups by id, slug or title return stored content. The id lookup used a read that resolves `entity://image/...` references into data URLs, and its callers write the entity back: setting a generated or rendered image on a post, or a `system_update`, replaced an inline image reference in the post body with its bytes, in the database and in the synced Markdown file, and embedding then failed on the oversized body. `system_get` and `system_generate` now see a body's image references rather than its inlined bytes.

- Updated dependencies [[`9072132`](https://github.com/rizom-ai/brains/commit/9072132dd1bac2e39c19d1274b29252abf9adf63)]:
  - @brains/image@0.2.0-alpha.479
  - @brains/plugins@0.2.0-alpha.479
  - @brains/runtime-state@0.2.0-alpha.479
  - @brains/recurring-checks@0.2.0-alpha.479
  - @brains/contracts@0.2.0-alpha.479
  - @brains/operation-context@0.2.0-alpha.479
  - @brains/site-composition@0.2.0-alpha.479
  - @brains/utils@0.2.0-alpha.479
  - @brains/scheduler@0.2.0-alpha.479
  - @brains/templates@0.2.0-alpha.479

## 0.2.0-alpha.478

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.478
  - @brains/image@0.2.0-alpha.478
  - @brains/operation-context@0.2.0-alpha.478
  - @brains/site-composition@0.2.0-alpha.478
  - @brains/utils@0.2.0-alpha.478
  - @brains/plugins@0.2.0-alpha.478
  - @brains/recurring-checks@0.2.0-alpha.478
  - @brains/runtime-state@0.2.0-alpha.478
  - @brains/scheduler@0.2.0-alpha.478
  - @brains/templates@0.2.0-alpha.478

## 0.2.0-alpha.477

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.477
  - @brains/recurring-checks@0.2.0-alpha.477
  - @brains/image@0.2.0-alpha.477
  - @brains/runtime-state@0.2.0-alpha.477
  - @brains/contracts@0.2.0-alpha.477
  - @brains/operation-context@0.2.0-alpha.477
  - @brains/site-composition@0.2.0-alpha.477
  - @brains/utils@0.2.0-alpha.477
  - @brains/scheduler@0.2.0-alpha.477
  - @brains/templates@0.2.0-alpha.477

## 0.2.0-alpha.476

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.476
  - @brains/image@0.2.0-alpha.476
  - @brains/operation-context@0.2.0-alpha.476
  - @brains/site-composition@0.2.0-alpha.476
  - @brains/utils@0.2.0-alpha.476
  - @brains/plugins@0.2.0-alpha.476
  - @brains/recurring-checks@0.2.0-alpha.476
  - @brains/runtime-state@0.2.0-alpha.476
  - @brains/scheduler@0.2.0-alpha.476
  - @brains/templates@0.2.0-alpha.476

## 0.2.0-alpha.475

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.475
  - @brains/image@0.2.0-alpha.475
  - @brains/operation-context@0.2.0-alpha.475
  - @brains/site-composition@0.2.0-alpha.475
  - @brains/utils@0.2.0-alpha.475
  - @brains/plugins@0.2.0-alpha.475
  - @brains/recurring-checks@0.2.0-alpha.475
  - @brains/runtime-state@0.2.0-alpha.475
  - @brains/scheduler@0.2.0-alpha.475
  - @brains/templates@0.2.0-alpha.475

## 0.2.0-alpha.474

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.474
  - @brains/image@0.2.0-alpha.474
  - @brains/operation-context@0.2.0-alpha.474
  - @brains/site-composition@0.2.0-alpha.474
  - @brains/utils@0.2.0-alpha.474
  - @brains/plugins@0.2.0-alpha.474
  - @brains/recurring-checks@0.2.0-alpha.474
  - @brains/runtime-state@0.2.0-alpha.474
  - @brains/scheduler@0.2.0-alpha.474
  - @brains/templates@0.2.0-alpha.474

## 0.2.0-alpha.473

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.473
  - @brains/image@0.2.0-alpha.473
  - @brains/operation-context@0.2.0-alpha.473
  - @brains/site-composition@0.2.0-alpha.473
  - @brains/utils@0.2.0-alpha.473
  - @brains/plugins@0.2.0-alpha.473
  - @brains/recurring-checks@0.2.0-alpha.473
  - @brains/runtime-state@0.2.0-alpha.473
  - @brains/scheduler@0.2.0-alpha.473
  - @brains/templates@0.2.0-alpha.473

## 0.2.0-alpha.472

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.472
  - @brains/image@0.2.0-alpha.472
  - @brains/operation-context@0.2.0-alpha.472
  - @brains/site-composition@0.2.0-alpha.472
  - @brains/utils@0.2.0-alpha.472
  - @brains/plugins@0.2.0-alpha.472
  - @brains/recurring-checks@0.2.0-alpha.472
  - @brains/runtime-state@0.2.0-alpha.472
  - @brains/scheduler@0.2.0-alpha.472
  - @brains/templates@0.2.0-alpha.472

## 0.2.0-alpha.471

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.471
  - @brains/image@0.2.0-alpha.471
  - @brains/operation-context@0.2.0-alpha.471
  - @brains/site-composition@0.2.0-alpha.471
  - @brains/utils@0.2.0-alpha.471
  - @brains/plugins@0.2.0-alpha.471
  - @brains/recurring-checks@0.2.0-alpha.471
  - @brains/runtime-state@0.2.0-alpha.471
  - @brains/scheduler@0.2.0-alpha.471
  - @brains/templates@0.2.0-alpha.471

## 0.2.0-alpha.470

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.470
  - @brains/image@0.2.0-alpha.470
  - @brains/operation-context@0.2.0-alpha.470
  - @brains/site-composition@0.2.0-alpha.470
  - @brains/utils@0.2.0-alpha.470
  - @brains/plugins@0.2.0-alpha.470
  - @brains/recurring-checks@0.2.0-alpha.470
  - @brains/runtime-state@0.2.0-alpha.470
  - @brains/scheduler@0.2.0-alpha.470
  - @brains/templates@0.2.0-alpha.470

## 0.2.0-alpha.469

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.469
  - @brains/image@0.2.0-alpha.469
  - @brains/operation-context@0.2.0-alpha.469
  - @brains/site-composition@0.2.0-alpha.469
  - @brains/utils@0.2.0-alpha.469
  - @brains/plugins@0.2.0-alpha.469
  - @brains/recurring-checks@0.2.0-alpha.469
  - @brains/runtime-state@0.2.0-alpha.469
  - @brains/scheduler@0.2.0-alpha.469
  - @brains/templates@0.2.0-alpha.469

## 0.2.0-alpha.468

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.468
  - @brains/image@0.2.0-alpha.468
  - @brains/operation-context@0.2.0-alpha.468
  - @brains/site-composition@0.2.0-alpha.468
  - @brains/utils@0.2.0-alpha.468
  - @brains/plugins@0.2.0-alpha.468
  - @brains/recurring-checks@0.2.0-alpha.468
  - @brains/runtime-state@0.2.0-alpha.468
  - @brains/scheduler@0.2.0-alpha.468
  - @brains/templates@0.2.0-alpha.468

## 0.2.0-alpha.467

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.467
  - @brains/image@0.2.0-alpha.467
  - @brains/operation-context@0.2.0-alpha.467
  - @brains/site-composition@0.2.0-alpha.467
  - @brains/utils@0.2.0-alpha.467
  - @brains/plugins@0.2.0-alpha.467
  - @brains/recurring-checks@0.2.0-alpha.467
  - @brains/runtime-state@0.2.0-alpha.467
  - @brains/scheduler@0.2.0-alpha.467
  - @brains/templates@0.2.0-alpha.467

## 0.2.0-alpha.466

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.466
  - @brains/image@0.2.0-alpha.466
  - @brains/operation-context@0.2.0-alpha.466
  - @brains/site-composition@0.2.0-alpha.466
  - @brains/utils@0.2.0-alpha.466
  - @brains/plugins@0.2.0-alpha.466
  - @brains/recurring-checks@0.2.0-alpha.466
  - @brains/runtime-state@0.2.0-alpha.466
  - @brains/scheduler@0.2.0-alpha.466
  - @brains/templates@0.2.0-alpha.466

## 0.2.0-alpha.465

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.465
  - @brains/image@0.2.0-alpha.465
  - @brains/operation-context@0.2.0-alpha.465
  - @brains/site-composition@0.2.0-alpha.465
  - @brains/utils@0.2.0-alpha.465
  - @brains/plugins@0.2.0-alpha.465
  - @brains/recurring-checks@0.2.0-alpha.465
  - @brains/runtime-state@0.2.0-alpha.465
  - @brains/scheduler@0.2.0-alpha.465
  - @brains/templates@0.2.0-alpha.465

## 0.2.0-alpha.464

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.464
  - @brains/image@0.2.0-alpha.464
  - @brains/operation-context@0.2.0-alpha.464
  - @brains/site-composition@0.2.0-alpha.464
  - @brains/utils@0.2.0-alpha.464
  - @brains/plugins@0.2.0-alpha.464
  - @brains/recurring-checks@0.2.0-alpha.464
  - @brains/runtime-state@0.2.0-alpha.464
  - @brains/scheduler@0.2.0-alpha.464
  - @brains/templates@0.2.0-alpha.464

## 0.2.0-alpha.463

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.463
  - @brains/image@0.2.0-alpha.463
  - @brains/operation-context@0.2.0-alpha.463
  - @brains/site-composition@0.2.0-alpha.463
  - @brains/utils@0.2.0-alpha.463
  - @brains/plugins@0.2.0-alpha.463
  - @brains/recurring-checks@0.2.0-alpha.463
  - @brains/runtime-state@0.2.0-alpha.463
  - @brains/scheduler@0.2.0-alpha.463
  - @brains/templates@0.2.0-alpha.463

## 0.2.0-alpha.462

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.462
  - @brains/image@0.2.0-alpha.462
  - @brains/operation-context@0.2.0-alpha.462
  - @brains/site-composition@0.2.0-alpha.462
  - @brains/utils@0.2.0-alpha.462
  - @brains/plugins@0.2.0-alpha.462
  - @brains/recurring-checks@0.2.0-alpha.462
  - @brains/runtime-state@0.2.0-alpha.462
  - @brains/scheduler@0.2.0-alpha.462
  - @brains/templates@0.2.0-alpha.462

## 0.2.0-alpha.461

### Patch Changes

- [`a294aa5`](https://github.com/rizom-ai/brains/commit/a294aa5756acd7a44d55971e30c62becf15708e0) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Harden shell registration, acknowledgement barriers, and resource teardown:

  - Reject duplicate MCP capabilities without overwriting their owners, and propagate registration failures for plugin rollback.
  - Retain failed message collection acknowledgements so successful subscribers cannot hide a failed projection-wave completion effect.
  - Reject scoped plugin acquisition before registry mutation and keep attachment release handles bound to their own registrations.
  - Drain admitted durable progress polling before runtime teardown; progress monitor stop is now terminal and Promise-based.
  - Clear runtime-state prefixes atomically without parsing stale values, preserving literal wildcard, Unicode, and embedded-NUL matching.
  - Separate operator runtime contracts, schemas, action normalization, block normalization, and diagnostics into private responsibility-owned modules without changing rendered output.

- Updated dependencies [[`23f916d`](https://github.com/rizom-ai/brains/commit/23f916d1dcb42d4d4511a6167ebfbd41eabc37d2), [`815edf3`](https://github.com/rizom-ai/brains/commit/815edf384e2acec98043b510c5b93568e2991cfe), [`a294aa5`](https://github.com/rizom-ai/brains/commit/a294aa5756acd7a44d55971e30c62becf15708e0)]:
  - @brains/recurring-checks@0.2.0-alpha.461
  - @brains/plugins@0.2.0-alpha.461
  - @brains/runtime-state@0.2.0-alpha.461
  - @brains/utils@0.2.0-alpha.461
  - @brains/image@0.2.0-alpha.461
  - @brains/contracts@0.2.0-alpha.461
  - @brains/site-composition@0.2.0-alpha.461
  - @brains/scheduler@0.2.0-alpha.461
  - @brains/templates@0.2.0-alpha.461
  - @brains/operation-context@0.2.0-alpha.461

## 0.2.0-alpha.460

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.460
  - @brains/image@0.2.0-alpha.460
  - @brains/operation-context@0.2.0-alpha.460
  - @brains/site-composition@0.2.0-alpha.460
  - @brains/utils@0.2.0-alpha.460
  - @brains/plugins@0.2.0-alpha.460
  - @brains/recurring-checks@0.2.0-alpha.460
  - @brains/runtime-state@0.2.0-alpha.460
  - @brains/scheduler@0.2.0-alpha.460
  - @brains/templates@0.2.0-alpha.460

## 0.2.0-alpha.459

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.459
  - @brains/image@0.2.0-alpha.459
  - @brains/operation-context@0.2.0-alpha.459
  - @brains/site-composition@0.2.0-alpha.459
  - @brains/utils@0.2.0-alpha.459
  - @brains/plugins@0.2.0-alpha.459
  - @brains/recurring-checks@0.2.0-alpha.459
  - @brains/runtime-state@0.2.0-alpha.459
  - @brains/scheduler@0.2.0-alpha.459
  - @brains/templates@0.2.0-alpha.459

## 0.2.0-alpha.458

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.458
  - @brains/image@0.2.0-alpha.458
  - @brains/operation-context@0.2.0-alpha.458
  - @brains/site-composition@0.2.0-alpha.458
  - @brains/utils@0.2.0-alpha.458
  - @brains/plugins@0.2.0-alpha.458
  - @brains/recurring-checks@0.2.0-alpha.458
  - @brains/runtime-state@0.2.0-alpha.458
  - @brains/scheduler@0.2.0-alpha.458
  - @brains/templates@0.2.0-alpha.458

## 0.2.0-alpha.457

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.457
  - @brains/image@0.2.0-alpha.457
  - @brains/operation-context@0.2.0-alpha.457
  - @brains/site-composition@0.2.0-alpha.457
  - @brains/utils@0.2.0-alpha.457
  - @brains/plugins@0.2.0-alpha.457
  - @brains/recurring-checks@0.2.0-alpha.457
  - @brains/runtime-state@0.2.0-alpha.457
  - @brains/scheduler@0.2.0-alpha.457
  - @brains/templates@0.2.0-alpha.457

## 0.2.0-alpha.456

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.456
  - @brains/image@0.2.0-alpha.456
  - @brains/operation-context@0.2.0-alpha.456
  - @brains/site-composition@0.2.0-alpha.456
  - @brains/utils@0.2.0-alpha.456
  - @brains/plugins@0.2.0-alpha.456
  - @brains/recurring-checks@0.2.0-alpha.456
  - @brains/runtime-state@0.2.0-alpha.456
  - @brains/scheduler@0.2.0-alpha.456
  - @brains/templates@0.2.0-alpha.456

## 0.2.0-alpha.455

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.455
  - @brains/image@0.2.0-alpha.455
  - @brains/operation-context@0.2.0-alpha.455
  - @brains/site-composition@0.2.0-alpha.455
  - @brains/utils@0.2.0-alpha.455
  - @brains/plugins@0.2.0-alpha.455
  - @brains/recurring-checks@0.2.0-alpha.455
  - @brains/runtime-state@0.2.0-alpha.455
  - @brains/scheduler@0.2.0-alpha.455
  - @brains/templates@0.2.0-alpha.455

## 0.2.0-alpha.454

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.454
  - @brains/image@0.2.0-alpha.454
  - @brains/operation-context@0.2.0-alpha.454
  - @brains/site-composition@0.2.0-alpha.454
  - @brains/utils@0.2.0-alpha.454
  - @brains/plugins@0.2.0-alpha.454
  - @brains/recurring-checks@0.2.0-alpha.454
  - @brains/runtime-state@0.2.0-alpha.454
  - @brains/scheduler@0.2.0-alpha.454
  - @brains/templates@0.2.0-alpha.454

## 0.2.0-alpha.453

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.453
  - @brains/image@0.2.0-alpha.453
  - @brains/operation-context@0.2.0-alpha.453
  - @brains/site-composition@0.2.0-alpha.453
  - @brains/utils@0.2.0-alpha.453
  - @brains/plugins@0.2.0-alpha.453
  - @brains/recurring-checks@0.2.0-alpha.453
  - @brains/runtime-state@0.2.0-alpha.453
  - @brains/scheduler@0.2.0-alpha.453
  - @brains/templates@0.2.0-alpha.453

## 0.2.0-alpha.452

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.452
  - @brains/image@0.2.0-alpha.452
  - @brains/operation-context@0.2.0-alpha.452
  - @brains/site-composition@0.2.0-alpha.452
  - @brains/utils@0.2.0-alpha.452
  - @brains/plugins@0.2.0-alpha.452
  - @brains/recurring-checks@0.2.0-alpha.452
  - @brains/runtime-state@0.2.0-alpha.452
  - @brains/scheduler@0.2.0-alpha.452
  - @brains/templates@0.2.0-alpha.452

## 0.2.0-alpha.451

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.451
  - @brains/image@0.2.0-alpha.451
  - @brains/operation-context@0.2.0-alpha.451
  - @brains/site-composition@0.2.0-alpha.451
  - @brains/utils@0.2.0-alpha.451
  - @brains/plugins@0.2.0-alpha.451
  - @brains/recurring-checks@0.2.0-alpha.451
  - @brains/runtime-state@0.2.0-alpha.451
  - @brains/scheduler@0.2.0-alpha.451
  - @brains/templates@0.2.0-alpha.451

## 0.2.0-alpha.450

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.450
  - @brains/image@0.2.0-alpha.450
  - @brains/operation-context@0.2.0-alpha.450
  - @brains/site-composition@0.2.0-alpha.450
  - @brains/utils@0.2.0-alpha.450
  - @brains/plugins@0.2.0-alpha.450
  - @brains/recurring-checks@0.2.0-alpha.450
  - @brains/runtime-state@0.2.0-alpha.450
  - @brains/scheduler@0.2.0-alpha.450
  - @brains/templates@0.2.0-alpha.450

## 0.2.0-alpha.449

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.449
  - @brains/image@0.2.0-alpha.449
  - @brains/operation-context@0.2.0-alpha.449
  - @brains/site-composition@0.2.0-alpha.449
  - @brains/utils@0.2.0-alpha.449
  - @brains/plugins@0.2.0-alpha.449
  - @brains/recurring-checks@0.2.0-alpha.449
  - @brains/runtime-state@0.2.0-alpha.449
  - @brains/scheduler@0.2.0-alpha.449
  - @brains/templates@0.2.0-alpha.449

## 0.2.0-alpha.448

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.448
  - @brains/image@0.2.0-alpha.448
  - @brains/operation-context@0.2.0-alpha.448
  - @brains/site-composition@0.2.0-alpha.448
  - @brains/utils@0.2.0-alpha.448
  - @brains/plugins@0.2.0-alpha.448
  - @brains/recurring-checks@0.2.0-alpha.448
  - @brains/runtime-state@0.2.0-alpha.448
  - @brains/scheduler@0.2.0-alpha.448
  - @brains/templates@0.2.0-alpha.448

## 0.2.0-alpha.447

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.447
  - @brains/image@0.2.0-alpha.447
  - @brains/operation-context@0.2.0-alpha.447
  - @brains/site-composition@0.2.0-alpha.447
  - @brains/utils@0.2.0-alpha.447
  - @brains/plugins@0.2.0-alpha.447
  - @brains/recurring-checks@0.2.0-alpha.447
  - @brains/runtime-state@0.2.0-alpha.447
  - @brains/scheduler@0.2.0-alpha.447
  - @brains/templates@0.2.0-alpha.447

## 0.2.0-alpha.446

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.446
  - @brains/image@0.2.0-alpha.446
  - @brains/operation-context@0.2.0-alpha.446
  - @brains/site-composition@0.2.0-alpha.446
  - @brains/utils@0.2.0-alpha.446
  - @brains/plugins@0.2.0-alpha.446
  - @brains/recurring-checks@0.2.0-alpha.446
  - @brains/runtime-state@0.2.0-alpha.446
  - @brains/scheduler@0.2.0-alpha.446
  - @brains/templates@0.2.0-alpha.446

## 0.2.0-alpha.445

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.445
  - @brains/image@0.2.0-alpha.445
  - @brains/operation-context@0.2.0-alpha.445
  - @brains/site-composition@0.2.0-alpha.445
  - @brains/utils@0.2.0-alpha.445
  - @brains/plugins@0.2.0-alpha.445
  - @brains/recurring-checks@0.2.0-alpha.445
  - @brains/runtime-state@0.2.0-alpha.445
  - @brains/scheduler@0.2.0-alpha.445
  - @brains/templates@0.2.0-alpha.445

## 0.2.0-alpha.444

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.444
  - @brains/image@0.2.0-alpha.444
  - @brains/operation-context@0.2.0-alpha.444
  - @brains/site-composition@0.2.0-alpha.444
  - @brains/utils@0.2.0-alpha.444
  - @brains/plugins@0.2.0-alpha.444
  - @brains/recurring-checks@0.2.0-alpha.444
  - @brains/runtime-state@0.2.0-alpha.444
  - @brains/scheduler@0.2.0-alpha.444
  - @brains/templates@0.2.0-alpha.444

## 0.2.0-alpha.443

### Patch Changes

- [#425](https://github.com/rizom-ai/brains/pull/425) [`1568508`](https://github.com/rizom-ai/brains/commit/1568508c68a65ded3e89b3a89a188ff870a2cce5) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Save pasted content through a `system_create` user-message source reference instead of making the model reproduce the body. Resolve exact, unique text boundaries in the stored conversation, preserve the selected source text, and bind confirmation to its message ID and content hash. Whole-line delimiter selection preserves intervening whitespace and LF/CRLF line endings, including final newlines. Reject ambiguous boundaries, inaccessible sources, and source changes after proposal. Existing entity visibility, canonical Markdown handling, and approval safeguards still apply.

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.443
  - @brains/image@0.2.0-alpha.443
  - @brains/operation-context@0.2.0-alpha.443
  - @brains/site-composition@0.2.0-alpha.443
  - @brains/utils@0.2.0-alpha.443
  - @brains/plugins@0.2.0-alpha.443
  - @brains/recurring-checks@0.2.0-alpha.443
  - @brains/runtime-state@0.2.0-alpha.443
  - @brains/scheduler@0.2.0-alpha.443
  - @brains/templates@0.2.0-alpha.443

## 0.2.0-alpha.442

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.442
  - @brains/image@0.2.0-alpha.442
  - @brains/operation-context@0.2.0-alpha.442
  - @brains/site-composition@0.2.0-alpha.442
  - @brains/utils@0.2.0-alpha.442
  - @brains/plugins@0.2.0-alpha.442
  - @brains/recurring-checks@0.2.0-alpha.442
  - @brains/runtime-state@0.2.0-alpha.442
  - @brains/scheduler@0.2.0-alpha.442
  - @brains/templates@0.2.0-alpha.442

## 0.2.0-alpha.441

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.441
  - @brains/image@0.2.0-alpha.441
  - @brains/operation-context@0.2.0-alpha.441
  - @brains/site-composition@0.2.0-alpha.441
  - @brains/utils@0.2.0-alpha.441
  - @brains/plugins@0.2.0-alpha.441
  - @brains/recurring-checks@0.2.0-alpha.441
  - @brains/runtime-state@0.2.0-alpha.441
  - @brains/scheduler@0.2.0-alpha.441
  - @brains/templates@0.2.0-alpha.441

## 0.2.0-alpha.440

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.440
  - @brains/image@0.2.0-alpha.440
  - @brains/operation-context@0.2.0-alpha.440
  - @brains/site-composition@0.2.0-alpha.440
  - @brains/utils@0.2.0-alpha.440
  - @brains/plugins@0.2.0-alpha.440
  - @brains/recurring-checks@0.2.0-alpha.440
  - @brains/runtime-state@0.2.0-alpha.440
  - @brains/scheduler@0.2.0-alpha.440
  - @brains/templates@0.2.0-alpha.440

## 0.2.0-alpha.439

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.439
  - @brains/image@0.2.0-alpha.439
  - @brains/operation-context@0.2.0-alpha.439
  - @brains/site-composition@0.2.0-alpha.439
  - @brains/utils@0.2.0-alpha.439
  - @brains/plugins@0.2.0-alpha.439
  - @brains/recurring-checks@0.2.0-alpha.439
  - @brains/runtime-state@0.2.0-alpha.439
  - @brains/scheduler@0.2.0-alpha.439
  - @brains/templates@0.2.0-alpha.439

## 0.2.0-alpha.438

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.438
  - @brains/image@0.2.0-alpha.438
  - @brains/operation-context@0.2.0-alpha.438
  - @brains/site-composition@0.2.0-alpha.438
  - @brains/utils@0.2.0-alpha.438
  - @brains/plugins@0.2.0-alpha.438
  - @brains/recurring-checks@0.2.0-alpha.438
  - @brains/runtime-state@0.2.0-alpha.438
  - @brains/scheduler@0.2.0-alpha.438
  - @brains/templates@0.2.0-alpha.438

## 0.2.0-alpha.437

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.437
  - @brains/image@0.2.0-alpha.437
  - @brains/operation-context@0.2.0-alpha.437
  - @brains/site-composition@0.2.0-alpha.437
  - @brains/utils@0.2.0-alpha.437
  - @brains/plugins@0.2.0-alpha.437
  - @brains/recurring-checks@0.2.0-alpha.437
  - @brains/runtime-state@0.2.0-alpha.437
  - @brains/scheduler@0.2.0-alpha.437
  - @brains/templates@0.2.0-alpha.437

## 0.2.0-alpha.436

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.436
  - @brains/image@0.2.0-alpha.436
  - @brains/operation-context@0.2.0-alpha.436
  - @brains/site-composition@0.2.0-alpha.436
  - @brains/utils@0.2.0-alpha.436
  - @brains/plugins@0.2.0-alpha.436
  - @brains/recurring-checks@0.2.0-alpha.436
  - @brains/runtime-state@0.2.0-alpha.436
  - @brains/scheduler@0.2.0-alpha.436
  - @brains/templates@0.2.0-alpha.436

## 0.2.0-alpha.435

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.435
  - @brains/image@0.2.0-alpha.435
  - @brains/operation-context@0.2.0-alpha.435
  - @brains/site-composition@0.2.0-alpha.435
  - @brains/utils@0.2.0-alpha.435
  - @brains/plugins@0.2.0-alpha.435
  - @brains/recurring-checks@0.2.0-alpha.435
  - @brains/runtime-state@0.2.0-alpha.435
  - @brains/scheduler@0.2.0-alpha.435
  - @brains/templates@0.2.0-alpha.435

## 0.2.0-alpha.434

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.434
  - @brains/image@0.2.0-alpha.434
  - @brains/operation-context@0.2.0-alpha.434
  - @brains/site-composition@0.2.0-alpha.434
  - @brains/utils@0.2.0-alpha.434
  - @brains/plugins@0.2.0-alpha.434
  - @brains/recurring-checks@0.2.0-alpha.434
  - @brains/runtime-state@0.2.0-alpha.434
  - @brains/scheduler@0.2.0-alpha.434
  - @brains/templates@0.2.0-alpha.434

## 0.2.0-alpha.433

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.433
  - @brains/image@0.2.0-alpha.433
  - @brains/operation-context@0.2.0-alpha.433
  - @brains/site-composition@0.2.0-alpha.433
  - @brains/utils@0.2.0-alpha.433
  - @brains/plugins@0.2.0-alpha.433
  - @brains/recurring-checks@0.2.0-alpha.433
  - @brains/runtime-state@0.2.0-alpha.433
  - @brains/scheduler@0.2.0-alpha.433
  - @brains/templates@0.2.0-alpha.433

## 0.2.0-alpha.432

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.432
  - @brains/image@0.2.0-alpha.432
  - @brains/operation-context@0.2.0-alpha.432
  - @brains/site-composition@0.2.0-alpha.432
  - @brains/utils@0.2.0-alpha.432
  - @brains/plugins@0.2.0-alpha.432
  - @brains/recurring-checks@0.2.0-alpha.432
  - @brains/runtime-state@0.2.0-alpha.432
  - @brains/scheduler@0.2.0-alpha.432
  - @brains/templates@0.2.0-alpha.432

## 0.2.0-alpha.431

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.431
  - @brains/image@0.2.0-alpha.431
  - @brains/operation-context@0.2.0-alpha.431
  - @brains/site-composition@0.2.0-alpha.431
  - @brains/utils@0.2.0-alpha.431
  - @brains/plugins@0.2.0-alpha.431
  - @brains/recurring-checks@0.2.0-alpha.431
  - @brains/runtime-state@0.2.0-alpha.431
  - @brains/scheduler@0.2.0-alpha.431
  - @brains/templates@0.2.0-alpha.431

## 0.2.0-alpha.430

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.430
  - @brains/image@0.2.0-alpha.430
  - @brains/operation-context@0.2.0-alpha.430
  - @brains/site-composition@0.2.0-alpha.430
  - @brains/utils@0.2.0-alpha.430
  - @brains/plugins@0.2.0-alpha.430
  - @brains/recurring-checks@0.2.0-alpha.430
  - @brains/runtime-state@0.2.0-alpha.430
  - @brains/scheduler@0.2.0-alpha.430
  - @brains/templates@0.2.0-alpha.430

## 0.2.0-alpha.429

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.429
  - @brains/image@0.2.0-alpha.429
  - @brains/operation-context@0.2.0-alpha.429
  - @brains/site-composition@0.2.0-alpha.429
  - @brains/utils@0.2.0-alpha.429
  - @brains/plugins@0.2.0-alpha.429
  - @brains/recurring-checks@0.2.0-alpha.429
  - @brains/runtime-state@0.2.0-alpha.429
  - @brains/scheduler@0.2.0-alpha.429
  - @brains/templates@0.2.0-alpha.429

## 0.2.0-alpha.428

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.428
  - @brains/image@0.2.0-alpha.428
  - @brains/operation-context@0.2.0-alpha.428
  - @brains/site-composition@0.2.0-alpha.428
  - @brains/utils@0.2.0-alpha.428
  - @brains/plugins@0.2.0-alpha.428
  - @brains/recurring-checks@0.2.0-alpha.428
  - @brains/runtime-state@0.2.0-alpha.428
  - @brains/scheduler@0.2.0-alpha.428
  - @brains/templates@0.2.0-alpha.428

## 0.2.0-alpha.427

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.427
  - @brains/image@0.2.0-alpha.427
  - @brains/operation-context@0.2.0-alpha.427
  - @brains/site-composition@0.2.0-alpha.427
  - @brains/utils@0.2.0-alpha.427
  - @brains/plugins@0.2.0-alpha.427
  - @brains/recurring-checks@0.2.0-alpha.427
  - @brains/runtime-state@0.2.0-alpha.427
  - @brains/scheduler@0.2.0-alpha.427
  - @brains/templates@0.2.0-alpha.427

## 0.2.0-alpha.426

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.426
  - @brains/image@0.2.0-alpha.426
  - @brains/operation-context@0.2.0-alpha.426
  - @brains/site-composition@0.2.0-alpha.426
  - @brains/utils@0.2.0-alpha.426
  - @brains/plugins@0.2.0-alpha.426
  - @brains/recurring-checks@0.2.0-alpha.426
  - @brains/runtime-state@0.2.0-alpha.426
  - @brains/scheduler@0.2.0-alpha.426
  - @brains/templates@0.2.0-alpha.426

## 0.2.0-alpha.425

### Patch Changes

- [#383](https://github.com/rizom-ai/brains/pull/383) [`fb6d178`](https://github.com/rizom-ai/brains/commit/fb6d178aebdfde6ab0544bd97ac1fc425e0ba937) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Activate the shared Groupings document after contributor registration. Derive Studio labels, contributor descriptors and all four open/closed and one/several membership modes from its source. Refresh current rules after refused saves without discarding local drafts.

  Reject the removed Studio `groupings` configuration and competing static declarations. Remove the vocabulary entity and runtime readers, and update canonical permissions to `grouping-definitions`. There is no compatibility reader, alias, dual write or startup conversion. The old feature is used only on the smoke test site; its test setup will use the new document directly, without a legacy converter or conversion rehearsal.

  Check schema-admitted entities when probing field-tool persistence. Source-only definition fields must not appear to save when validation would strip them: use full Markdown replacement instead. Cover source activation through real plugin/session/editor integration and the exact packed Brain CLI, including refused writes and unchanged drafts/source. Smoke deployment and running-app acceptance remain separate from this code change.

- Updated dependencies [[`125d96f`](https://github.com/rizom-ai/brains/commit/125d96f90cf388ab7e5eaef26d341c40bd4b0f1c), [`c55e0ea`](https://github.com/rizom-ai/brains/commit/c55e0ea460cf0c5a605b1adaf61061a910d8f4b2), [`6c9ccfb`](https://github.com/rizom-ai/brains/commit/6c9ccfbf70b0ae49cd038a0ebba41527b56ccf8f), [`89a70c1`](https://github.com/rizom-ai/brains/commit/89a70c1f048aa9d1ba9e895e837a4dfb6764ac5f)]:
  - @brains/plugins@0.2.0-alpha.425
  - @brains/utils@0.2.0-alpha.425
  - @brains/image@0.2.0-alpha.425
  - @brains/contracts@0.2.0-alpha.425
  - @brains/site-composition@0.2.0-alpha.425
  - @brains/recurring-checks@0.2.0-alpha.425
  - @brains/runtime-state@0.2.0-alpha.425
  - @brains/scheduler@0.2.0-alpha.425
  - @brains/templates@0.2.0-alpha.425
  - @brains/operation-context@0.2.0-alpha.425

## 0.2.0-alpha.424

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.424
  - @brains/image@0.2.0-alpha.424
  - @brains/operation-context@0.2.0-alpha.424
  - @brains/site-composition@0.2.0-alpha.424
  - @brains/utils@0.2.0-alpha.424
  - @brains/plugins@0.2.0-alpha.424
  - @brains/recurring-checks@0.2.0-alpha.424
  - @brains/runtime-state@0.2.0-alpha.424
  - @brains/scheduler@0.2.0-alpha.424
  - @brains/templates@0.2.0-alpha.424

## 0.2.0-alpha.423

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.423
  - @brains/image@0.2.0-alpha.423
  - @brains/operation-context@0.2.0-alpha.423
  - @brains/site-composition@0.2.0-alpha.423
  - @brains/utils@0.2.0-alpha.423
  - @brains/plugins@0.2.0-alpha.423
  - @brains/recurring-checks@0.2.0-alpha.423
  - @brains/runtime-state@0.2.0-alpha.423
  - @brains/scheduler@0.2.0-alpha.423
  - @brains/templates@0.2.0-alpha.423

## 0.2.0-alpha.422

### Patch Changes

- [#376](https://github.com/rizom-ai/brains/pull/376) [`39cc6eb`](https://github.com/rizom-ai/brains/commit/39cc6eb4cde86fc1a2adb38c85d45fab6fe98319) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add exact-match `edits` to agent-backed `system_update` so small changes do not require regenerating an entire document. Reject missing, ambiguous, overlapping, and mixed-mode edits; preserve confirmation and content-conflict protection. Refresh changed source-derived metadata so a note heading edit also updates its title. Reject entity updates that supply both fields and content instead of silently discarding content. Align confirmation preview lines so insertions and deletions do not mark an unchanged suffix as rewritten, and preserve visible blank-line changes. Add long-note coverage for exact content and backslash preservation through confirmation.

  Add agent evals for 7, 14, and 17 KB note edits and combined title/body edits. Exact tool-result assertions verify stored Markdown after cancellation and approval, rather than relying on the assistant's success claims.

- Updated dependencies [[`39cc6eb`](https://github.com/rizom-ai/brains/commit/39cc6eb4cde86fc1a2adb38c85d45fab6fe98319)]:
  - @brains/plugins@0.2.0-alpha.422
  - @brains/image@0.2.0-alpha.422
  - @brains/contracts@0.2.0-alpha.422
  - @brains/operation-context@0.2.0-alpha.422
  - @brains/site-composition@0.2.0-alpha.422
  - @brains/utils@0.2.0-alpha.422
  - @brains/recurring-checks@0.2.0-alpha.422
  - @brains/runtime-state@0.2.0-alpha.422
  - @brains/scheduler@0.2.0-alpha.422
  - @brains/templates@0.2.0-alpha.422

## 0.2.0-alpha.421

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.421
  - @brains/image@0.2.0-alpha.421
  - @brains/operation-context@0.2.0-alpha.421
  - @brains/site-composition@0.2.0-alpha.421
  - @brains/utils@0.2.0-alpha.421
  - @brains/plugins@0.2.0-alpha.421
  - @brains/recurring-checks@0.2.0-alpha.421
  - @brains/runtime-state@0.2.0-alpha.421
  - @brains/scheduler@0.2.0-alpha.421
  - @brains/templates@0.2.0-alpha.421

## 0.2.0-alpha.420

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.420
  - @brains/image@0.2.0-alpha.420
  - @brains/operation-context@0.2.0-alpha.420
  - @brains/site-composition@0.2.0-alpha.420
  - @brains/utils@0.2.0-alpha.420
  - @brains/plugins@0.2.0-alpha.420
  - @brains/recurring-checks@0.2.0-alpha.420
  - @brains/runtime-state@0.2.0-alpha.420
  - @brains/scheduler@0.2.0-alpha.420
  - @brains/templates@0.2.0-alpha.420

## 0.2.0-alpha.419

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.419
  - @brains/image@0.2.0-alpha.419
  - @brains/operation-context@0.2.0-alpha.419
  - @brains/site-composition@0.2.0-alpha.419
  - @brains/utils@0.2.0-alpha.419
  - @brains/plugins@0.2.0-alpha.419
  - @brains/recurring-checks@0.2.0-alpha.419
  - @brains/runtime-state@0.2.0-alpha.419
  - @brains/scheduler@0.2.0-alpha.419
  - @brains/templates@0.2.0-alpha.419

## 0.2.0-alpha.418

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.418
  - @brains/image@0.2.0-alpha.418
  - @brains/operation-context@0.2.0-alpha.418
  - @brains/site-composition@0.2.0-alpha.418
  - @brains/utils@0.2.0-alpha.418
  - @brains/plugins@0.2.0-alpha.418
  - @brains/recurring-checks@0.2.0-alpha.418
  - @brains/runtime-state@0.2.0-alpha.418
  - @brains/scheduler@0.2.0-alpha.418
  - @brains/templates@0.2.0-alpha.418

## 0.2.0-alpha.417

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.417
  - @brains/image@0.2.0-alpha.417
  - @brains/operation-context@0.2.0-alpha.417
  - @brains/site-composition@0.2.0-alpha.417
  - @brains/utils@0.2.0-alpha.417
  - @brains/plugins@0.2.0-alpha.417
  - @brains/recurring-checks@0.2.0-alpha.417
  - @brains/runtime-state@0.2.0-alpha.417
  - @brains/scheduler@0.2.0-alpha.417
  - @brains/templates@0.2.0-alpha.417

## 0.2.0-alpha.416

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.416
  - @brains/image@0.2.0-alpha.416
  - @brains/operation-context@0.2.0-alpha.416
  - @brains/site-composition@0.2.0-alpha.416
  - @brains/utils@0.2.0-alpha.416
  - @brains/plugins@0.2.0-alpha.416
  - @brains/recurring-checks@0.2.0-alpha.416
  - @brains/runtime-state@0.2.0-alpha.416
  - @brains/scheduler@0.2.0-alpha.416
  - @brains/templates@0.2.0-alpha.416

## 0.2.0-alpha.415

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.415
  - @brains/image@0.2.0-alpha.415
  - @brains/operation-context@0.2.0-alpha.415
  - @brains/site-composition@0.2.0-alpha.415
  - @brains/utils@0.2.0-alpha.415
  - @brains/plugins@0.2.0-alpha.415
  - @brains/recurring-checks@0.2.0-alpha.415
  - @brains/runtime-state@0.2.0-alpha.415
  - @brains/scheduler@0.2.0-alpha.415
  - @brains/templates@0.2.0-alpha.415

## 0.2.0-alpha.414

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.414
  - @brains/image@0.2.0-alpha.414
  - @brains/operation-context@0.2.0-alpha.414
  - @brains/site-composition@0.2.0-alpha.414
  - @brains/utils@0.2.0-alpha.414
  - @brains/plugins@0.2.0-alpha.414
  - @brains/recurring-checks@0.2.0-alpha.414
  - @brains/runtime-state@0.2.0-alpha.414
  - @brains/scheduler@0.2.0-alpha.414
  - @brains/templates@0.2.0-alpha.414

## 0.2.0-alpha.413

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.413
  - @brains/image@0.2.0-alpha.413
  - @brains/operation-context@0.2.0-alpha.413
  - @brains/site-composition@0.2.0-alpha.413
  - @brains/utils@0.2.0-alpha.413
  - @brains/plugins@0.2.0-alpha.413
  - @brains/recurring-checks@0.2.0-alpha.413
  - @brains/runtime-state@0.2.0-alpha.413
  - @brains/scheduler@0.2.0-alpha.413
  - @brains/templates@0.2.0-alpha.413

## 0.2.0-alpha.412

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.412
  - @brains/image@0.2.0-alpha.412
  - @brains/operation-context@0.2.0-alpha.412
  - @brains/site-composition@0.2.0-alpha.412
  - @brains/utils@0.2.0-alpha.412
  - @brains/plugins@0.2.0-alpha.412
  - @brains/recurring-checks@0.2.0-alpha.412
  - @brains/runtime-state@0.2.0-alpha.412
  - @brains/scheduler@0.2.0-alpha.412
  - @brains/templates@0.2.0-alpha.412

## 0.2.0-alpha.411

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.411
  - @brains/image@0.2.0-alpha.411
  - @brains/operation-context@0.2.0-alpha.411
  - @brains/site-composition@0.2.0-alpha.411
  - @brains/utils@0.2.0-alpha.411
  - @brains/plugins@0.2.0-alpha.411
  - @brains/recurring-checks@0.2.0-alpha.411
  - @brains/runtime-state@0.2.0-alpha.411
  - @brains/scheduler@0.2.0-alpha.411
  - @brains/templates@0.2.0-alpha.411

## 0.2.0-alpha.410

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.410
  - @brains/image@0.2.0-alpha.410
  - @brains/operation-context@0.2.0-alpha.410
  - @brains/site-composition@0.2.0-alpha.410
  - @brains/utils@0.2.0-alpha.410
  - @brains/plugins@0.2.0-alpha.410
  - @brains/recurring-checks@0.2.0-alpha.410
  - @brains/runtime-state@0.2.0-alpha.410
  - @brains/scheduler@0.2.0-alpha.410
  - @brains/templates@0.2.0-alpha.410

## 0.2.0-alpha.409

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.409
  - @brains/image@0.2.0-alpha.409
  - @brains/operation-context@0.2.0-alpha.409
  - @brains/site-composition@0.2.0-alpha.409
  - @brains/utils@0.2.0-alpha.409
  - @brains/plugins@0.2.0-alpha.409
  - @brains/recurring-checks@0.2.0-alpha.409
  - @brains/runtime-state@0.2.0-alpha.409
  - @brains/scheduler@0.2.0-alpha.409
  - @brains/templates@0.2.0-alpha.409

## 0.2.0-alpha.408

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.408
  - @brains/image@0.2.0-alpha.408
  - @brains/operation-context@0.2.0-alpha.408
  - @brains/site-composition@0.2.0-alpha.408
  - @brains/utils@0.2.0-alpha.408
  - @brains/plugins@0.2.0-alpha.408
  - @brains/recurring-checks@0.2.0-alpha.408
  - @brains/runtime-state@0.2.0-alpha.408
  - @brains/scheduler@0.2.0-alpha.408
  - @brains/templates@0.2.0-alpha.408

## 0.2.0-alpha.407

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.407
  - @brains/image@0.2.0-alpha.407
  - @brains/operation-context@0.2.0-alpha.407
  - @brains/site-composition@0.2.0-alpha.407
  - @brains/utils@0.2.0-alpha.407
  - @brains/plugins@0.2.0-alpha.407
  - @brains/recurring-checks@0.2.0-alpha.407
  - @brains/runtime-state@0.2.0-alpha.407
  - @brains/scheduler@0.2.0-alpha.407
  - @brains/templates@0.2.0-alpha.407

## 0.2.0-alpha.406

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.406
  - @brains/image@0.2.0-alpha.406
  - @brains/operation-context@0.2.0-alpha.406
  - @brains/site-composition@0.2.0-alpha.406
  - @brains/utils@0.2.0-alpha.406
  - @brains/plugins@0.2.0-alpha.406
  - @brains/recurring-checks@0.2.0-alpha.406
  - @brains/runtime-state@0.2.0-alpha.406
  - @brains/scheduler@0.2.0-alpha.406
  - @brains/templates@0.2.0-alpha.406

## 0.2.0-alpha.405

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.405
  - @brains/recurring-checks@0.2.0-alpha.405
  - @brains/image@0.2.0-alpha.405
  - @brains/contracts@0.2.0-alpha.405
  - @brains/operation-context@0.2.0-alpha.405
  - @brains/site-composition@0.2.0-alpha.405
  - @brains/utils@0.2.0-alpha.405
  - @brains/runtime-state@0.2.0-alpha.405
  - @brains/scheduler@0.2.0-alpha.405
  - @brains/templates@0.2.0-alpha.405

## 0.2.0-alpha.404

### Patch Changes

- [#302](https://github.com/rizom-ai/brains/pull/302) [`18f2586`](https://github.com/rizom-ai/brains/commit/18f2586ba20a15400402d34d4289d6035c6f9e3b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A registered entity type can now carry its own `actionPolicy` floor, so an admin-only type stays admin-only in a brain assembled without the bundle carrying its rule. Each action preserves the stricter of the type's minimum and the wildcard policy, including `never`; an explicit per-type entry still overrides the result. Primary buttons keep a visible hover cue when motion is reduced. System forms omit empty field sections, including the Groupings reader's empty Access section.

  Add admin-managed grouping vocabularies in Studio's System → Structure area. Admins can close a grouping to an exact list of values and choose single or multiple membership without restarting. Trusted editors choose from dropdowns or checkboxes; open groupings keep literal input. The vocabulary is always shared so the editors it constrains can read it. Create/update persistence enforces closed lists across Studio, tools, MCP and imports.

  **Derived projection upserts are now validated.** They previously wrote without owner validation or persist validators; they now reconstruct the adapter's fields, project membership from the full source, and run both inside the admitted rule transaction. A rule can no longer write an entity its own type would reject, and supplied metadata cannot invent membership the source does not carry. A refusal rolls back the entire rule result, including export intents and ownership claims, and completed rule reports stay idempotent. Queued directory imports and cleanup retain their durable batch identity through the active-service facade rather than attempting to open unrelated nested batches. Policy-refused imports fail without quarantining valid source. Existing out-of-list values stay visible and marked, never rewritten. Persist validators compose with owner constraints instead of replacing them. Validation field issues survive separate runtime/plugin module copies. Primary buttons retain their contrast-tested colors on hover, and membership warnings stay visible on phones.

  Add configurable, visibility-scoped virtual collections across entity types, with source-authoritative frontmatter membership, startup reprojection, and Studio browsing and editor return navigation. Multiple grouping fields and multiple values per field are supported without copying entities or changing file placement.

  Notes use the normal frontmatter/Properties editor while their type participates in any registered grouping, including Notes with no membership. Notes without a grouping retain whole-document Markdown editing. Removing configuration preserves authored fields. Grouping inputs preserve literal commas and whitespace with explicit Enter/Add submission, mark spaces a reader could not otherwise see, and offer the values that already exist so exact matching does not fragment one group into several. Ordinary tag inputs and stored memberships are unchanged.

  **Behaviour change for every frontmatter entity type:** ordinary frontmatter-form saves and entity exports now preserve existing unclaimed, non-policy frontmatter keys instead of dropping them, including inactive grouping fields. Preservation does not authorize arbitrary new form fields, and explicit full-source replacement remains authoritative. Field-update tools author registered extension fields in Markdown and show their actual previous source values in confirmation previews.

  Each registered field is validated against its own schema entry, so frontmatter the entity owner rejects elsewhere in the document no longer removes an entity from its collections. The bounded startup pass runs on each serving start, including after register-only writes with grouping disabled or changed field constraints. It commits metadata updates in bounded 200-row pages instead of one transaction per entity, retaining per-row source/revision checks, bounded conflict retries, and no-resurrection guarantees. Reusable owner fields are compared conservatively without dropping runtime checks. Failed suggestion refetches discard previously readable values, and the empty-value display marker cannot collide with a literal authored name.

- Updated dependencies [[`18f2586`](https://github.com/rizom-ai/brains/commit/18f2586ba20a15400402d34d4289d6035c6f9e3b), [`18f2586`](https://github.com/rizom-ai/brains/commit/18f2586ba20a15400402d34d4289d6035c6f9e3b), [`18f2586`](https://github.com/rizom-ai/brains/commit/18f2586ba20a15400402d34d4289d6035c6f9e3b)]:
  - @brains/utils@0.2.0-alpha.404
  - @brains/contracts@0.2.0-alpha.404
  - @brains/plugins@0.2.0-alpha.404
  - @brains/templates@0.2.0-alpha.404
  - @brains/image@0.2.0-alpha.404
  - @brains/site-composition@0.2.0-alpha.404
  - @brains/recurring-checks@0.2.0-alpha.404
  - @brains/runtime-state@0.2.0-alpha.404
  - @brains/scheduler@0.2.0-alpha.404
  - @brains/operation-context@0.2.0-alpha.404

## 0.2.0-alpha.403

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.403
  - @brains/image@0.2.0-alpha.403
  - @brains/operation-context@0.2.0-alpha.403
  - @brains/site-composition@0.2.0-alpha.403
  - @brains/utils@0.2.0-alpha.403
  - @brains/plugins@0.2.0-alpha.403
  - @brains/recurring-checks@0.2.0-alpha.403
  - @brains/runtime-state@0.2.0-alpha.403
  - @brains/scheduler@0.2.0-alpha.403
  - @brains/templates@0.2.0-alpha.403

## 0.2.0-alpha.402

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.402
  - @brains/image@0.2.0-alpha.402
  - @brains/operation-context@0.2.0-alpha.402
  - @brains/site-composition@0.2.0-alpha.402
  - @brains/utils@0.2.0-alpha.402
  - @brains/plugins@0.2.0-alpha.402
  - @brains/recurring-checks@0.2.0-alpha.402
  - @brains/runtime-state@0.2.0-alpha.402
  - @brains/scheduler@0.2.0-alpha.402
  - @brains/templates@0.2.0-alpha.402

## 0.2.0-alpha.401

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.401
  - @brains/image@0.2.0-alpha.401
  - @brains/operation-context@0.2.0-alpha.401
  - @brains/site-composition@0.2.0-alpha.401
  - @brains/utils@0.2.0-alpha.401
  - @brains/plugins@0.2.0-alpha.401
  - @brains/recurring-checks@0.2.0-alpha.401
  - @brains/runtime-state@0.2.0-alpha.401
  - @brains/scheduler@0.2.0-alpha.401
  - @brains/templates@0.2.0-alpha.401

## 0.2.0-alpha.400

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.400
  - @brains/recurring-checks@0.2.0-alpha.400
  - @brains/image@0.2.0-alpha.400
  - @brains/contracts@0.2.0-alpha.400
  - @brains/operation-context@0.2.0-alpha.400
  - @brains/site-composition@0.2.0-alpha.400
  - @brains/utils@0.2.0-alpha.400
  - @brains/runtime-state@0.2.0-alpha.400
  - @brains/scheduler@0.2.0-alpha.400
  - @brains/templates@0.2.0-alpha.400

## 0.2.0-alpha.399

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.399
  - @brains/recurring-checks@0.2.0-alpha.399
  - @brains/image@0.2.0-alpha.399
  - @brains/contracts@0.2.0-alpha.399
  - @brains/operation-context@0.2.0-alpha.399
  - @brains/site-composition@0.2.0-alpha.399
  - @brains/utils@0.2.0-alpha.399
  - @brains/runtime-state@0.2.0-alpha.399
  - @brains/scheduler@0.2.0-alpha.399
  - @brains/templates@0.2.0-alpha.399

## 0.2.0-alpha.398

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.398
  - @brains/image@0.2.0-alpha.398
  - @brains/operation-context@0.2.0-alpha.398
  - @brains/site-composition@0.2.0-alpha.398
  - @brains/utils@0.2.0-alpha.398
  - @brains/plugins@0.2.0-alpha.398
  - @brains/recurring-checks@0.2.0-alpha.398
  - @brains/runtime-state@0.2.0-alpha.398
  - @brains/scheduler@0.2.0-alpha.398
  - @brains/templates@0.2.0-alpha.398

## 0.2.0-alpha.397

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.397
  - @brains/recurring-checks@0.2.0-alpha.397
  - @brains/image@0.2.0-alpha.397
  - @brains/contracts@0.2.0-alpha.397
  - @brains/operation-context@0.2.0-alpha.397
  - @brains/site-composition@0.2.0-alpha.397
  - @brains/utils@0.2.0-alpha.397
  - @brains/runtime-state@0.2.0-alpha.397
  - @brains/scheduler@0.2.0-alpha.397
  - @brains/templates@0.2.0-alpha.397

## 0.2.0-alpha.396

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.396
  - @brains/image@0.2.0-alpha.396
  - @brains/operation-context@0.2.0-alpha.396
  - @brains/site-composition@0.2.0-alpha.396
  - @brains/utils@0.2.0-alpha.396
  - @brains/plugins@0.2.0-alpha.396
  - @brains/recurring-checks@0.2.0-alpha.396
  - @brains/runtime-state@0.2.0-alpha.396
  - @brains/scheduler@0.2.0-alpha.396
  - @brains/templates@0.2.0-alpha.396

## 0.2.0-alpha.395

### Patch Changes

- Updated dependencies []:
  - @brains/image@0.2.0-alpha.395
  - @brains/plugins@0.2.0-alpha.395
  - @brains/contracts@0.2.0-alpha.395
  - @brains/operation-context@0.2.0-alpha.395
  - @brains/site-composition@0.2.0-alpha.395
  - @brains/utils@0.2.0-alpha.395
  - @brains/recurring-checks@0.2.0-alpha.395
  - @brains/runtime-state@0.2.0-alpha.395
  - @brains/scheduler@0.2.0-alpha.395
  - @brains/templates@0.2.0-alpha.395

## 0.2.0-alpha.394

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.394
  - @brains/image@0.2.0-alpha.394
  - @brains/operation-context@0.2.0-alpha.394
  - @brains/site-composition@0.2.0-alpha.394
  - @brains/utils@0.2.0-alpha.394
  - @brains/plugins@0.2.0-alpha.394
  - @brains/recurring-checks@0.2.0-alpha.394
  - @brains/runtime-state@0.2.0-alpha.394
  - @brains/scheduler@0.2.0-alpha.394
  - @brains/templates@0.2.0-alpha.394

## 0.2.0-alpha.393

### Patch Changes

- Updated dependencies []:
  - @brains/image@0.2.0-alpha.393
  - @brains/plugins@0.2.0-alpha.393
  - @brains/contracts@0.2.0-alpha.393
  - @brains/operation-context@0.2.0-alpha.393
  - @brains/site-composition@0.2.0-alpha.393
  - @brains/utils@0.2.0-alpha.393
  - @brains/recurring-checks@0.2.0-alpha.393
  - @brains/runtime-state@0.2.0-alpha.393
  - @brains/scheduler@0.2.0-alpha.393
  - @brains/templates@0.2.0-alpha.393

## 0.2.0-alpha.392

### Patch Changes

- Updated dependencies []:
  - @brains/image@0.2.0-alpha.392
  - @brains/plugins@0.2.0-alpha.392
  - @brains/contracts@0.2.0-alpha.392
  - @brains/operation-context@0.2.0-alpha.392
  - @brains/site-composition@0.2.0-alpha.392
  - @brains/utils@0.2.0-alpha.392
  - @brains/recurring-checks@0.2.0-alpha.392
  - @brains/runtime-state@0.2.0-alpha.392
  - @brains/scheduler@0.2.0-alpha.392
  - @brains/templates@0.2.0-alpha.392

## 0.2.0-alpha.391

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.391
  - @brains/image@0.2.0-alpha.391
  - @brains/operation-context@0.2.0-alpha.391
  - @brains/site-composition@0.2.0-alpha.391
  - @brains/utils@0.2.0-alpha.391
  - @brains/plugins@0.2.0-alpha.391
  - @brains/recurring-checks@0.2.0-alpha.391
  - @brains/runtime-state@0.2.0-alpha.391
  - @brains/scheduler@0.2.0-alpha.391
  - @brains/templates@0.2.0-alpha.391

## 0.2.0-alpha.390

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.390
  - @brains/image@0.2.0-alpha.390
  - @brains/operation-context@0.2.0-alpha.390
  - @brains/site-composition@0.2.0-alpha.390
  - @brains/utils@0.2.0-alpha.390
  - @brains/plugins@0.2.0-alpha.390
  - @brains/recurring-checks@0.2.0-alpha.390
  - @brains/runtime-state@0.2.0-alpha.390
  - @brains/scheduler@0.2.0-alpha.390
  - @brains/templates@0.2.0-alpha.390

## 0.2.0-alpha.389

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.389
  - @brains/image@0.2.0-alpha.389
  - @brains/operation-context@0.2.0-alpha.389
  - @brains/site-composition@0.2.0-alpha.389
  - @brains/utils@0.2.0-alpha.389
  - @brains/plugins@0.2.0-alpha.389
  - @brains/recurring-checks@0.2.0-alpha.389
  - @brains/runtime-state@0.2.0-alpha.389
  - @brains/scheduler@0.2.0-alpha.389
  - @brains/templates@0.2.0-alpha.389

## 0.2.0-alpha.388

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.388
  - @brains/contracts@0.2.0-alpha.388
  - @brains/image@0.2.0-alpha.388
  - @brains/operation-context@0.2.0-alpha.388
  - @brains/site-composition@0.2.0-alpha.388
  - @brains/utils@0.2.0-alpha.388
  - @brains/recurring-checks@0.2.0-alpha.388
  - @brains/runtime-state@0.2.0-alpha.388
  - @brains/scheduler@0.2.0-alpha.388
  - @brains/templates@0.2.0-alpha.388

## 0.2.0-alpha.387

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.387
  - @brains/image@0.2.0-alpha.387
  - @brains/operation-context@0.2.0-alpha.387
  - @brains/site-composition@0.2.0-alpha.387
  - @brains/utils@0.2.0-alpha.387
  - @brains/plugins@0.2.0-alpha.387
  - @brains/recurring-checks@0.2.0-alpha.387
  - @brains/runtime-state@0.2.0-alpha.387
  - @brains/scheduler@0.2.0-alpha.387
  - @brains/templates@0.2.0-alpha.387

## 0.2.0-alpha.386

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.386
  - @brains/image@0.2.0-alpha.386
  - @brains/operation-context@0.2.0-alpha.386
  - @brains/site-composition@0.2.0-alpha.386
  - @brains/utils@0.2.0-alpha.386
  - @brains/plugins@0.2.0-alpha.386
  - @brains/recurring-checks@0.2.0-alpha.386
  - @brains/runtime-state@0.2.0-alpha.386
  - @brains/scheduler@0.2.0-alpha.386
  - @brains/templates@0.2.0-alpha.386

## 0.2.0-alpha.385

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.385
  - @brains/image@0.2.0-alpha.385
  - @brains/operation-context@0.2.0-alpha.385
  - @brains/site-composition@0.2.0-alpha.385
  - @brains/utils@0.2.0-alpha.385
  - @brains/plugins@0.2.0-alpha.385
  - @brains/recurring-checks@0.2.0-alpha.385
  - @brains/runtime-state@0.2.0-alpha.385
  - @brains/scheduler@0.2.0-alpha.385
  - @brains/templates@0.2.0-alpha.385

## 0.2.0-alpha.384

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.384
  - @brains/image@0.2.0-alpha.384
  - @brains/operation-context@0.2.0-alpha.384
  - @brains/site-composition@0.2.0-alpha.384
  - @brains/utils@0.2.0-alpha.384
  - @brains/plugins@0.2.0-alpha.384
  - @brains/recurring-checks@0.2.0-alpha.384
  - @brains/runtime-state@0.2.0-alpha.384
  - @brains/scheduler@0.2.0-alpha.384
  - @brains/templates@0.2.0-alpha.384

## 0.2.0-alpha.383

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.383
  - @brains/image@0.2.0-alpha.383
  - @brains/operation-context@0.2.0-alpha.383
  - @brains/site-composition@0.2.0-alpha.383
  - @brains/utils@0.2.0-alpha.383
  - @brains/plugins@0.2.0-alpha.383
  - @brains/recurring-checks@0.2.0-alpha.383
  - @brains/runtime-state@0.2.0-alpha.383
  - @brains/scheduler@0.2.0-alpha.383
  - @brains/templates@0.2.0-alpha.383

## 0.2.0-alpha.382

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.382
  - @brains/image@0.2.0-alpha.382
  - @brains/operation-context@0.2.0-alpha.382
  - @brains/site-composition@0.2.0-alpha.382
  - @brains/utils@0.2.0-alpha.382
  - @brains/plugins@0.2.0-alpha.382
  - @brains/recurring-checks@0.2.0-alpha.382
  - @brains/runtime-state@0.2.0-alpha.382
  - @brains/scheduler@0.2.0-alpha.382
  - @brains/templates@0.2.0-alpha.382

## 0.2.0-alpha.381

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.381
  - @brains/image@0.2.0-alpha.381
  - @brains/operation-context@0.2.0-alpha.381
  - @brains/site-composition@0.2.0-alpha.381
  - @brains/utils@0.2.0-alpha.381
  - @brains/plugins@0.2.0-alpha.381
  - @brains/recurring-checks@0.2.0-alpha.381
  - @brains/runtime-state@0.2.0-alpha.381
  - @brains/scheduler@0.2.0-alpha.381
  - @brains/templates@0.2.0-alpha.381

## 0.2.0-alpha.380

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.380
  - @brains/image@0.2.0-alpha.380
  - @brains/operation-context@0.2.0-alpha.380
  - @brains/site-composition@0.2.0-alpha.380
  - @brains/utils@0.2.0-alpha.380
  - @brains/plugins@0.2.0-alpha.380
  - @brains/recurring-checks@0.2.0-alpha.380
  - @brains/runtime-state@0.2.0-alpha.380
  - @brains/scheduler@0.2.0-alpha.380
  - @brains/templates@0.2.0-alpha.380

## 0.2.0-alpha.379

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.379
  - @brains/image@0.2.0-alpha.379
  - @brains/operation-context@0.2.0-alpha.379
  - @brains/site-composition@0.2.0-alpha.379
  - @brains/utils@0.2.0-alpha.379
  - @brains/plugins@0.2.0-alpha.379
  - @brains/recurring-checks@0.2.0-alpha.379
  - @brains/runtime-state@0.2.0-alpha.379
  - @brains/scheduler@0.2.0-alpha.379
  - @brains/templates@0.2.0-alpha.379

## 0.2.0-alpha.378

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.378
  - @brains/image@0.2.0-alpha.378
  - @brains/operation-context@0.2.0-alpha.378
  - @brains/site-composition@0.2.0-alpha.378
  - @brains/utils@0.2.0-alpha.378
  - @brains/plugins@0.2.0-alpha.378
  - @brains/recurring-checks@0.2.0-alpha.378
  - @brains/runtime-state@0.2.0-alpha.378
  - @brains/scheduler@0.2.0-alpha.378
  - @brains/templates@0.2.0-alpha.378

## 0.2.0-alpha.377

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.377
  - @brains/image@0.2.0-alpha.377
  - @brains/operation-context@0.2.0-alpha.377
  - @brains/site-composition@0.2.0-alpha.377
  - @brains/utils@0.2.0-alpha.377
  - @brains/plugins@0.2.0-alpha.377
  - @brains/recurring-checks@0.2.0-alpha.377
  - @brains/runtime-state@0.2.0-alpha.377
  - @brains/scheduler@0.2.0-alpha.377
  - @brains/templates@0.2.0-alpha.377

## 0.2.0-alpha.376

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.376
  - @brains/image@0.2.0-alpha.376
  - @brains/operation-context@0.2.0-alpha.376
  - @brains/site-composition@0.2.0-alpha.376
  - @brains/utils@0.2.0-alpha.376
  - @brains/plugins@0.2.0-alpha.376
  - @brains/recurring-checks@0.2.0-alpha.376
  - @brains/runtime-state@0.2.0-alpha.376
  - @brains/scheduler@0.2.0-alpha.376
  - @brains/templates@0.2.0-alpha.376

## 0.2.0-alpha.375

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.375
  - @brains/image@0.2.0-alpha.375
  - @brains/operation-context@0.2.0-alpha.375
  - @brains/site-composition@0.2.0-alpha.375
  - @brains/utils@0.2.0-alpha.375
  - @brains/plugins@0.2.0-alpha.375
  - @brains/recurring-checks@0.2.0-alpha.375
  - @brains/runtime-state@0.2.0-alpha.375
  - @brains/scheduler@0.2.0-alpha.375
  - @brains/templates@0.2.0-alpha.375

## 0.2.0-alpha.374

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.374
  - @brains/image@0.2.0-alpha.374
  - @brains/operation-context@0.2.0-alpha.374
  - @brains/site-composition@0.2.0-alpha.374
  - @brains/utils@0.2.0-alpha.374
  - @brains/plugins@0.2.0-alpha.374
  - @brains/recurring-checks@0.2.0-alpha.374
  - @brains/runtime-state@0.2.0-alpha.374
  - @brains/scheduler@0.2.0-alpha.374
  - @brains/templates@0.2.0-alpha.374

## 0.2.0-alpha.373

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.373
  - @brains/image@0.2.0-alpha.373
  - @brains/operation-context@0.2.0-alpha.373
  - @brains/site-composition@0.2.0-alpha.373
  - @brains/utils@0.2.0-alpha.373
  - @brains/plugins@0.2.0-alpha.373
  - @brains/recurring-checks@0.2.0-alpha.373
  - @brains/runtime-state@0.2.0-alpha.373
  - @brains/scheduler@0.2.0-alpha.373
  - @brains/templates@0.2.0-alpha.373

## 0.2.0-alpha.372

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.372
  - @brains/image@0.2.0-alpha.372
  - @brains/operation-context@0.2.0-alpha.372
  - @brains/site-composition@0.2.0-alpha.372
  - @brains/utils@0.2.0-alpha.372
  - @brains/plugins@0.2.0-alpha.372
  - @brains/recurring-checks@0.2.0-alpha.372
  - @brains/runtime-state@0.2.0-alpha.372
  - @brains/scheduler@0.2.0-alpha.372
  - @brains/templates@0.2.0-alpha.372

## 0.2.0-alpha.371

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.371
  - @brains/image@0.2.0-alpha.371
  - @brains/operation-context@0.2.0-alpha.371
  - @brains/site-composition@0.2.0-alpha.371
  - @brains/utils@0.2.0-alpha.371
  - @brains/plugins@0.2.0-alpha.371
  - @brains/recurring-checks@0.2.0-alpha.371
  - @brains/runtime-state@0.2.0-alpha.371
  - @brains/scheduler@0.2.0-alpha.371
  - @brains/templates@0.2.0-alpha.371

## 0.2.0-alpha.370

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.370
  - @brains/image@0.2.0-alpha.370
  - @brains/operation-context@0.2.0-alpha.370
  - @brains/site-composition@0.2.0-alpha.370
  - @brains/utils@0.2.0-alpha.370
  - @brains/plugins@0.2.0-alpha.370
  - @brains/recurring-checks@0.2.0-alpha.370
  - @brains/runtime-state@0.2.0-alpha.370
  - @brains/scheduler@0.2.0-alpha.370
  - @brains/templates@0.2.0-alpha.370

## 0.2.0-alpha.369

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.369
  - @brains/image@0.2.0-alpha.369
  - @brains/operation-context@0.2.0-alpha.369
  - @brains/site-composition@0.2.0-alpha.369
  - @brains/utils@0.2.0-alpha.369
  - @brains/plugins@0.2.0-alpha.369
  - @brains/recurring-checks@0.2.0-alpha.369
  - @brains/runtime-state@0.2.0-alpha.369
  - @brains/scheduler@0.2.0-alpha.369
  - @brains/templates@0.2.0-alpha.369

## 0.2.0-alpha.368

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.368
  - @brains/image@0.2.0-alpha.368
  - @brains/operation-context@0.2.0-alpha.368
  - @brains/site-composition@0.2.0-alpha.368
  - @brains/utils@0.2.0-alpha.368
  - @brains/plugins@0.2.0-alpha.368
  - @brains/recurring-checks@0.2.0-alpha.368
  - @brains/runtime-state@0.2.0-alpha.368
  - @brains/scheduler@0.2.0-alpha.368
  - @brains/templates@0.2.0-alpha.368

## 0.2.0-alpha.367

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.367
  - @brains/image@0.2.0-alpha.367
  - @brains/operation-context@0.2.0-alpha.367
  - @brains/site-composition@0.2.0-alpha.367
  - @brains/utils@0.2.0-alpha.367
  - @brains/plugins@0.2.0-alpha.367
  - @brains/recurring-checks@0.2.0-alpha.367
  - @brains/runtime-state@0.2.0-alpha.367
  - @brains/scheduler@0.2.0-alpha.367
  - @brains/templates@0.2.0-alpha.367

## 0.2.0-alpha.366

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.366
  - @brains/image@0.2.0-alpha.366
  - @brains/operation-context@0.2.0-alpha.366
  - @brains/site-composition@0.2.0-alpha.366
  - @brains/utils@0.2.0-alpha.366
  - @brains/plugins@0.2.0-alpha.366
  - @brains/recurring-checks@0.2.0-alpha.366
  - @brains/runtime-state@0.2.0-alpha.366
  - @brains/scheduler@0.2.0-alpha.366
  - @brains/templates@0.2.0-alpha.366

## 0.2.0-alpha.365

### Patch Changes

- Updated dependencies [[`4dba750`](https://github.com/rizom-ai/brains/commit/4dba750e83322faa22aa608c32504c115ea15907)]:
  - @brains/plugins@0.2.0-alpha.365
  - @brains/image@0.2.0-alpha.365
  - @brains/contracts@0.2.0-alpha.365
  - @brains/operation-context@0.2.0-alpha.365
  - @brains/site-composition@0.2.0-alpha.365
  - @brains/utils@0.2.0-alpha.365
  - @brains/recurring-checks@0.2.0-alpha.365
  - @brains/runtime-state@0.2.0-alpha.365
  - @brains/scheduler@0.2.0-alpha.365
  - @brains/templates@0.2.0-alpha.365

## 0.2.0-alpha.364

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.364
  - @brains/image@0.2.0-alpha.364
  - @brains/operation-context@0.2.0-alpha.364
  - @brains/site-composition@0.2.0-alpha.364
  - @brains/utils@0.2.0-alpha.364
  - @brains/plugins@0.2.0-alpha.364
  - @brains/recurring-checks@0.2.0-alpha.364
  - @brains/runtime-state@0.2.0-alpha.364
  - @brains/scheduler@0.2.0-alpha.364
  - @brains/templates@0.2.0-alpha.364

## 0.2.0-alpha.363

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.363
  - @brains/image@0.2.0-alpha.363
  - @brains/operation-context@0.2.0-alpha.363
  - @brains/site-composition@0.2.0-alpha.363
  - @brains/utils@0.2.0-alpha.363
  - @brains/plugins@0.2.0-alpha.363
  - @brains/recurring-checks@0.2.0-alpha.363
  - @brains/runtime-state@0.2.0-alpha.363
  - @brains/scheduler@0.2.0-alpha.363
  - @brains/templates@0.2.0-alpha.363

## 0.2.0-alpha.362

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.362
  - @brains/image@0.2.0-alpha.362
  - @brains/operation-context@0.2.0-alpha.362
  - @brains/site-composition@0.2.0-alpha.362
  - @brains/utils@0.2.0-alpha.362
  - @brains/plugins@0.2.0-alpha.362
  - @brains/recurring-checks@0.2.0-alpha.362
  - @brains/runtime-state@0.2.0-alpha.362
  - @brains/scheduler@0.2.0-alpha.362
  - @brains/templates@0.2.0-alpha.362

## 0.2.0-alpha.361

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.361
  - @brains/image@0.2.0-alpha.361
  - @brains/operation-context@0.2.0-alpha.361
  - @brains/site-composition@0.2.0-alpha.361
  - @brains/utils@0.2.0-alpha.361
  - @brains/plugins@0.2.0-alpha.361
  - @brains/recurring-checks@0.2.0-alpha.361
  - @brains/runtime-state@0.2.0-alpha.361
  - @brains/scheduler@0.2.0-alpha.361
  - @brains/templates@0.2.0-alpha.361

## 0.2.0-alpha.360

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.360
  - @brains/image@0.2.0-alpha.360
  - @brains/operation-context@0.2.0-alpha.360
  - @brains/site-composition@0.2.0-alpha.360
  - @brains/utils@0.2.0-alpha.360
  - @brains/plugins@0.2.0-alpha.360
  - @brains/recurring-checks@0.2.0-alpha.360
  - @brains/runtime-state@0.2.0-alpha.360
  - @brains/scheduler@0.2.0-alpha.360
  - @brains/templates@0.2.0-alpha.360

## 0.2.0-alpha.359

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.359
  - @brains/image@0.2.0-alpha.359
  - @brains/operation-context@0.2.0-alpha.359
  - @brains/site-composition@0.2.0-alpha.359
  - @brains/utils@0.2.0-alpha.359
  - @brains/plugins@0.2.0-alpha.359
  - @brains/recurring-checks@0.2.0-alpha.359
  - @brains/runtime-state@0.2.0-alpha.359
  - @brains/scheduler@0.2.0-alpha.359
  - @brains/templates@0.2.0-alpha.359

## 0.2.0-alpha.358

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.358
  - @brains/image@0.2.0-alpha.358
  - @brains/operation-context@0.2.0-alpha.358
  - @brains/site-composition@0.2.0-alpha.358
  - @brains/utils@0.2.0-alpha.358
  - @brains/plugins@0.2.0-alpha.358
  - @brains/recurring-checks@0.2.0-alpha.358
  - @brains/runtime-state@0.2.0-alpha.358
  - @brains/scheduler@0.2.0-alpha.358
  - @brains/templates@0.2.0-alpha.358

## 0.2.0-alpha.357

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.357
  - @brains/image@0.2.0-alpha.357
  - @brains/operation-context@0.2.0-alpha.357
  - @brains/site-composition@0.2.0-alpha.357
  - @brains/utils@0.2.0-alpha.357
  - @brains/plugins@0.2.0-alpha.357
  - @brains/recurring-checks@0.2.0-alpha.357
  - @brains/runtime-state@0.2.0-alpha.357
  - @brains/scheduler@0.2.0-alpha.357
  - @brains/templates@0.2.0-alpha.357

## 0.2.0-alpha.356

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.356
  - @brains/image@0.2.0-alpha.356
  - @brains/operation-context@0.2.0-alpha.356
  - @brains/site-composition@0.2.0-alpha.356
  - @brains/utils@0.2.0-alpha.356
  - @brains/plugins@0.2.0-alpha.356
  - @brains/recurring-checks@0.2.0-alpha.356
  - @brains/runtime-state@0.2.0-alpha.356
  - @brains/scheduler@0.2.0-alpha.356
  - @brains/templates@0.2.0-alpha.356

## 0.2.0-alpha.355

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.355
  - @brains/image@0.2.0-alpha.355
  - @brains/operation-context@0.2.0-alpha.355
  - @brains/site-composition@0.2.0-alpha.355
  - @brains/utils@0.2.0-alpha.355
  - @brains/plugins@0.2.0-alpha.355
  - @brains/recurring-checks@0.2.0-alpha.355
  - @brains/runtime-state@0.2.0-alpha.355
  - @brains/scheduler@0.2.0-alpha.355
  - @brains/templates@0.2.0-alpha.355

## 0.2.0-alpha.354

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.354
  - @brains/image@0.2.0-alpha.354
  - @brains/operation-context@0.2.0-alpha.354
  - @brains/site-composition@0.2.0-alpha.354
  - @brains/utils@0.2.0-alpha.354
  - @brains/plugins@0.2.0-alpha.354
  - @brains/recurring-checks@0.2.0-alpha.354
  - @brains/runtime-state@0.2.0-alpha.354
  - @brains/scheduler@0.2.0-alpha.354
  - @brains/templates@0.2.0-alpha.354

## 0.2.0-alpha.353

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.353
  - @brains/image@0.2.0-alpha.353
  - @brains/operation-context@0.2.0-alpha.353
  - @brains/site-composition@0.2.0-alpha.353
  - @brains/utils@0.2.0-alpha.353
  - @brains/plugins@0.2.0-alpha.353
  - @brains/recurring-checks@0.2.0-alpha.353
  - @brains/runtime-state@0.2.0-alpha.353
  - @brains/scheduler@0.2.0-alpha.353
  - @brains/templates@0.2.0-alpha.353

## 0.2.0-alpha.352

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.352
  - @brains/image@0.2.0-alpha.352
  - @brains/operation-context@0.2.0-alpha.352
  - @brains/site-composition@0.2.0-alpha.352
  - @brains/utils@0.2.0-alpha.352
  - @brains/plugins@0.2.0-alpha.352
  - @brains/recurring-checks@0.2.0-alpha.352
  - @brains/runtime-state@0.2.0-alpha.352
  - @brains/scheduler@0.2.0-alpha.352
  - @brains/templates@0.2.0-alpha.352

## 0.2.0-alpha.351

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.351
  - @brains/image@0.2.0-alpha.351
  - @brains/operation-context@0.2.0-alpha.351
  - @brains/site-composition@0.2.0-alpha.351
  - @brains/utils@0.2.0-alpha.351
  - @brains/plugins@0.2.0-alpha.351
  - @brains/recurring-checks@0.2.0-alpha.351
  - @brains/runtime-state@0.2.0-alpha.351
  - @brains/scheduler@0.2.0-alpha.351
  - @brains/templates@0.2.0-alpha.351

## 0.2.0-alpha.350

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.350
  - @brains/image@0.2.0-alpha.350
  - @brains/operation-context@0.2.0-alpha.350
  - @brains/site-composition@0.2.0-alpha.350
  - @brains/utils@0.2.0-alpha.350
  - @brains/plugins@0.2.0-alpha.350
  - @brains/recurring-checks@0.2.0-alpha.350
  - @brains/runtime-state@0.2.0-alpha.350
  - @brains/scheduler@0.2.0-alpha.350
  - @brains/templates@0.2.0-alpha.350

## 0.2.0-alpha.349

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.349
  - @brains/image@0.2.0-alpha.349
  - @brains/operation-context@0.2.0-alpha.349
  - @brains/site-composition@0.2.0-alpha.349
  - @brains/utils@0.2.0-alpha.349
  - @brains/plugins@0.2.0-alpha.349
  - @brains/recurring-checks@0.2.0-alpha.349
  - @brains/runtime-state@0.2.0-alpha.349
  - @brains/scheduler@0.2.0-alpha.349
  - @brains/templates@0.2.0-alpha.349

## 0.2.0-alpha.348

### Patch Changes

- [#212](https://github.com/rizom-ai/brains/pull/212) [`a83bc11`](https://github.com/rizom-ai/brains/commit/a83bc11cb9af7e1f499d58dd8cb4cf3538807823) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Detect active durable jobs whose types are absent from the finalized execution inventory and report operational health as degraded. Add an exact, confirmation-gated operator recovery command that can terminally retire only known pre-scheduler projection jobs after atomically proving they have no attempt ownership or partial progress.

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.348
  - @brains/image@0.2.0-alpha.348
  - @brains/operation-context@0.2.0-alpha.348
  - @brains/site-composition@0.2.0-alpha.348
  - @brains/utils@0.2.0-alpha.348
  - @brains/plugins@0.2.0-alpha.348
  - @brains/recurring-checks@0.2.0-alpha.348
  - @brains/runtime-state@0.2.0-alpha.348
  - @brains/scheduler@0.2.0-alpha.348
  - @brains/templates@0.2.0-alpha.348

## 0.2.0-alpha.347

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.347
  - @brains/image@0.2.0-alpha.347
  - @brains/operation-context@0.2.0-alpha.347
  - @brains/site-composition@0.2.0-alpha.347
  - @brains/utils@0.2.0-alpha.347
  - @brains/plugins@0.2.0-alpha.347
  - @brains/recurring-checks@0.2.0-alpha.347
  - @brains/runtime-state@0.2.0-alpha.347
  - @brains/scheduler@0.2.0-alpha.347
  - @brains/templates@0.2.0-alpha.347

## 0.2.0-alpha.346

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.346
  - @brains/image@0.2.0-alpha.346
  - @brains/operation-context@0.2.0-alpha.346
  - @brains/site-composition@0.2.0-alpha.346
  - @brains/utils@0.2.0-alpha.346
  - @brains/plugins@0.2.0-alpha.346
  - @brains/recurring-checks@0.2.0-alpha.346
  - @brains/runtime-state@0.2.0-alpha.346
  - @brains/scheduler@0.2.0-alpha.346
  - @brains/templates@0.2.0-alpha.346

## 0.2.0-alpha.345

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.345
  - @brains/image@0.2.0-alpha.345
  - @brains/operation-context@0.2.0-alpha.345
  - @brains/site-composition@0.2.0-alpha.345
  - @brains/utils@0.2.0-alpha.345
  - @brains/plugins@0.2.0-alpha.345
  - @brains/recurring-checks@0.2.0-alpha.345
  - @brains/runtime-state@0.2.0-alpha.345
  - @brains/scheduler@0.2.0-alpha.345
  - @brains/templates@0.2.0-alpha.345

## 0.2.0-alpha.344

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.344
  - @brains/image@0.2.0-alpha.344
  - @brains/operation-context@0.2.0-alpha.344
  - @brains/site-composition@0.2.0-alpha.344
  - @brains/utils@0.2.0-alpha.344
  - @brains/plugins@0.2.0-alpha.344
  - @brains/recurring-checks@0.2.0-alpha.344
  - @brains/runtime-state@0.2.0-alpha.344
  - @brains/scheduler@0.2.0-alpha.344
  - @brains/templates@0.2.0-alpha.344

## 0.2.0-alpha.343

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.343
  - @brains/image@0.2.0-alpha.343
  - @brains/operation-context@0.2.0-alpha.343
  - @brains/site-composition@0.2.0-alpha.343
  - @brains/utils@0.2.0-alpha.343
  - @brains/plugins@0.2.0-alpha.343
  - @brains/recurring-checks@0.2.0-alpha.343
  - @brains/runtime-state@0.2.0-alpha.343
  - @brains/scheduler@0.2.0-alpha.343
  - @brains/templates@0.2.0-alpha.343

## 0.2.0-alpha.342

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.342
  - @brains/image@0.2.0-alpha.342
  - @brains/operation-context@0.2.0-alpha.342
  - @brains/site-composition@0.2.0-alpha.342
  - @brains/utils@0.2.0-alpha.342
  - @brains/plugins@0.2.0-alpha.342
  - @brains/recurring-checks@0.2.0-alpha.342
  - @brains/runtime-state@0.2.0-alpha.342
  - @brains/scheduler@0.2.0-alpha.342
  - @brains/templates@0.2.0-alpha.342

## 0.2.0-alpha.341

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.341
  - @brains/image@0.2.0-alpha.341
  - @brains/operation-context@0.2.0-alpha.341
  - @brains/site-composition@0.2.0-alpha.341
  - @brains/utils@0.2.0-alpha.341
  - @brains/plugins@0.2.0-alpha.341
  - @brains/recurring-checks@0.2.0-alpha.341
  - @brains/runtime-state@0.2.0-alpha.341
  - @brains/scheduler@0.2.0-alpha.341
  - @brains/templates@0.2.0-alpha.341

## 0.2.0-alpha.340

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.340
  - @brains/image@0.2.0-alpha.340
  - @brains/operation-context@0.2.0-alpha.340
  - @brains/site-composition@0.2.0-alpha.340
  - @brains/utils@0.2.0-alpha.340
  - @brains/plugins@0.2.0-alpha.340
  - @brains/recurring-checks@0.2.0-alpha.340
  - @brains/runtime-state@0.2.0-alpha.340
  - @brains/scheduler@0.2.0-alpha.340
  - @brains/templates@0.2.0-alpha.340

## 0.2.0-alpha.339

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.339
  - @brains/image@0.2.0-alpha.339
  - @brains/operation-context@0.2.0-alpha.339
  - @brains/site-composition@0.2.0-alpha.339
  - @brains/utils@0.2.0-alpha.339
  - @brains/plugins@0.2.0-alpha.339
  - @brains/recurring-checks@0.2.0-alpha.339
  - @brains/runtime-state@0.2.0-alpha.339
  - @brains/scheduler@0.2.0-alpha.339
  - @brains/templates@0.2.0-alpha.339

## 0.2.0-alpha.338

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.338
  - @brains/image@0.2.0-alpha.338
  - @brains/operation-context@0.2.0-alpha.338
  - @brains/site-composition@0.2.0-alpha.338
  - @brains/utils@0.2.0-alpha.338
  - @brains/plugins@0.2.0-alpha.338
  - @brains/recurring-checks@0.2.0-alpha.338
  - @brains/runtime-state@0.2.0-alpha.338
  - @brains/scheduler@0.2.0-alpha.338
  - @brains/templates@0.2.0-alpha.338

## 0.2.0-alpha.337

### Patch Changes

- Updated dependencies []:
  - @brains/runtime-state@0.2.0-alpha.337
  - @brains/image@0.2.0-alpha.337
  - @brains/plugins@0.2.0-alpha.337
  - @brains/recurring-checks@0.2.0-alpha.337
  - @brains/contracts@0.2.0-alpha.337
  - @brains/operation-context@0.2.0-alpha.337
  - @brains/site-composition@0.2.0-alpha.337
  - @brains/utils@0.2.0-alpha.337
  - @brains/scheduler@0.2.0-alpha.337
  - @brains/templates@0.2.0-alpha.337

## 0.2.0-alpha.336

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.336
  - @brains/image@0.2.0-alpha.336
  - @brains/operation-context@0.2.0-alpha.336
  - @brains/site-composition@0.2.0-alpha.336
  - @brains/utils@0.2.0-alpha.336
  - @brains/plugins@0.2.0-alpha.336
  - @brains/recurring-checks@0.2.0-alpha.336
  - @brains/runtime-state@0.2.0-alpha.336
  - @brains/scheduler@0.2.0-alpha.336
  - @brains/templates@0.2.0-alpha.336

## 0.2.0-alpha.335

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.335
  - @brains/image@0.2.0-alpha.335
  - @brains/operation-context@0.2.0-alpha.335
  - @brains/site-composition@0.2.0-alpha.335
  - @brains/utils@0.2.0-alpha.335
  - @brains/plugins@0.2.0-alpha.335
  - @brains/recurring-checks@0.2.0-alpha.335
  - @brains/runtime-state@0.2.0-alpha.335
  - @brains/scheduler@0.2.0-alpha.335
  - @brains/templates@0.2.0-alpha.335

## 0.2.0-alpha.334

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.334
  - @brains/image@0.2.0-alpha.334
  - @brains/operation-context@0.2.0-alpha.334
  - @brains/site-composition@0.2.0-alpha.334
  - @brains/utils@0.2.0-alpha.334
  - @brains/plugins@0.2.0-alpha.334
  - @brains/recurring-checks@0.2.0-alpha.334
  - @brains/runtime-state@0.2.0-alpha.334
  - @brains/scheduler@0.2.0-alpha.334
  - @brains/templates@0.2.0-alpha.334

## 0.2.0-alpha.333

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.333
  - @brains/image@0.2.0-alpha.333
  - @brains/operation-context@0.2.0-alpha.333
  - @brains/site-composition@0.2.0-alpha.333
  - @brains/utils@0.2.0-alpha.333
  - @brains/plugins@0.2.0-alpha.333
  - @brains/recurring-checks@0.2.0-alpha.333
  - @brains/runtime-state@0.2.0-alpha.333
  - @brains/scheduler@0.2.0-alpha.333
  - @brains/templates@0.2.0-alpha.333

## 0.2.0-alpha.332

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.332
  - @brains/image@0.2.0-alpha.332
  - @brains/operation-context@0.2.0-alpha.332
  - @brains/site-composition@0.2.0-alpha.332
  - @brains/utils@0.2.0-alpha.332
  - @brains/plugins@0.2.0-alpha.332
  - @brains/recurring-checks@0.2.0-alpha.332
  - @brains/runtime-state@0.2.0-alpha.332
  - @brains/scheduler@0.2.0-alpha.332
  - @brains/templates@0.2.0-alpha.332

## 0.2.0-alpha.331

### Patch Changes

- Updated dependencies [[`62db779`](https://github.com/rizom-ai/brains/commit/62db77946a964aaba655d5fc68b40a13e1e9139d)]:
  - @brains/plugins@0.2.0-alpha.331
  - @brains/contracts@0.2.0-alpha.331
  - @brains/image@0.2.0-alpha.331
  - @brains/operation-context@0.2.0-alpha.331
  - @brains/site-composition@0.2.0-alpha.331
  - @brains/utils@0.2.0-alpha.331
  - @brains/recurring-checks@0.2.0-alpha.331
  - @brains/runtime-state@0.2.0-alpha.331
  - @brains/scheduler@0.2.0-alpha.331
  - @brains/templates@0.2.0-alpha.331

## 0.2.0-alpha.330

### Patch Changes

- Updated dependencies []:
  - @brains/runtime-state@0.2.0-alpha.330
  - @brains/plugins@0.2.0-alpha.330
  - @brains/image@0.2.0-alpha.330
  - @brains/recurring-checks@0.2.0-alpha.330
  - @brains/contracts@0.2.0-alpha.330
  - @brains/operation-context@0.2.0-alpha.330
  - @brains/site-composition@0.2.0-alpha.330
  - @brains/utils@0.2.0-alpha.330
  - @brains/scheduler@0.2.0-alpha.330
  - @brains/templates@0.2.0-alpha.330

## 0.2.0-alpha.329

### Patch Changes

- [#177](https://github.com/rizom-ai/brains/pull/177) [`32e1a8c`](https://github.com/rizom-ai/brains/commit/32e1a8ce5ec6d3c146b6a2a54d527ea8a0a0b698) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Reject `system_update` field updates that the entity adapter would discard. The persistence probe now compares requested values with both extracted metadata and serialized frontmatter, while allowing valid metadata deletions. The tool explains silent no-ops and points callers at full content replacement.

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.329
  - @brains/image@0.2.0-alpha.329
  - @brains/operation-context@0.2.0-alpha.329
  - @brains/site-composition@0.2.0-alpha.329
  - @brains/utils@0.2.0-alpha.329
  - @brains/plugins@0.2.0-alpha.329
  - @brains/recurring-checks@0.2.0-alpha.329
  - @brains/runtime-state@0.2.0-alpha.329
  - @brains/scheduler@0.2.0-alpha.329
  - @brains/templates@0.2.0-alpha.329

## 0.2.0-alpha.328

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.328
  - @brains/image@0.2.0-alpha.328
  - @brains/operation-context@0.2.0-alpha.328
  - @brains/site-composition@0.2.0-alpha.328
  - @brains/utils@0.2.0-alpha.328
  - @brains/plugins@0.2.0-alpha.328
  - @brains/recurring-checks@0.2.0-alpha.328
  - @brains/runtime-state@0.2.0-alpha.328
  - @brains/scheduler@0.2.0-alpha.328
  - @brains/templates@0.2.0-alpha.328

## 0.2.0-alpha.327

### Patch Changes

- Updated dependencies [[`27fb6be`](https://github.com/rizom-ai/brains/commit/27fb6beee8c2fb4b4c60a95114b8560ac5620cad)]:
  - @brains/plugins@0.2.0-alpha.327
  - @brains/contracts@0.2.0-alpha.327
  - @brains/image@0.2.0-alpha.327
  - @brains/operation-context@0.2.0-alpha.327
  - @brains/site-composition@0.2.0-alpha.327
  - @brains/utils@0.2.0-alpha.327
  - @brains/recurring-checks@0.2.0-alpha.327
  - @brains/runtime-state@0.2.0-alpha.327
  - @brains/scheduler@0.2.0-alpha.327
  - @brains/templates@0.2.0-alpha.327

## 0.2.0-alpha.326

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.326
  - @brains/image@0.2.0-alpha.326
  - @brains/operation-context@0.2.0-alpha.326
  - @brains/site-composition@0.2.0-alpha.326
  - @brains/utils@0.2.0-alpha.326
  - @brains/plugins@0.2.0-alpha.326
  - @brains/recurring-checks@0.2.0-alpha.326
  - @brains/runtime-state@0.2.0-alpha.326
  - @brains/scheduler@0.2.0-alpha.326
  - @brains/templates@0.2.0-alpha.326

## 0.2.0-alpha.325

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.325
  - @brains/image@0.2.0-alpha.325
  - @brains/operation-context@0.2.0-alpha.325
  - @brains/site-composition@0.2.0-alpha.325
  - @brains/utils@0.2.0-alpha.325
  - @brains/plugins@0.2.0-alpha.325
  - @brains/recurring-checks@0.2.0-alpha.325
  - @brains/runtime-state@0.2.0-alpha.325
  - @brains/scheduler@0.2.0-alpha.325
  - @brains/templates@0.2.0-alpha.325

## 0.2.0-alpha.324

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.324
  - @brains/image@0.2.0-alpha.324
  - @brains/operation-context@0.2.0-alpha.324
  - @brains/site-composition@0.2.0-alpha.324
  - @brains/utils@0.2.0-alpha.324
  - @brains/plugins@0.2.0-alpha.324
  - @brains/recurring-checks@0.2.0-alpha.324
  - @brains/runtime-state@0.2.0-alpha.324
  - @brains/scheduler@0.2.0-alpha.324
  - @brains/templates@0.2.0-alpha.324

## 0.2.0-alpha.323

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.323
  - @brains/image@0.2.0-alpha.323
  - @brains/operation-context@0.2.0-alpha.323
  - @brains/site-composition@0.2.0-alpha.323
  - @brains/utils@0.2.0-alpha.323
  - @brains/plugins@0.2.0-alpha.323
  - @brains/recurring-checks@0.2.0-alpha.323
  - @brains/runtime-state@0.2.0-alpha.323
  - @brains/scheduler@0.2.0-alpha.323
  - @brains/templates@0.2.0-alpha.323

## 0.2.0-alpha.322

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.322
  - @brains/image@0.2.0-alpha.322
  - @brains/operation-context@0.2.0-alpha.322
  - @brains/site-composition@0.2.0-alpha.322
  - @brains/utils@0.2.0-alpha.322
  - @brains/plugins@0.2.0-alpha.322
  - @brains/recurring-checks@0.2.0-alpha.322
  - @brains/runtime-state@0.2.0-alpha.322
  - @brains/scheduler@0.2.0-alpha.322
  - @brains/templates@0.2.0-alpha.322

## 0.2.0-alpha.321

### Patch Changes

- Updated dependencies []:
  - @brains/image@0.2.0-alpha.321
  - @brains/plugins@0.2.0-alpha.321
  - @brains/contracts@0.2.0-alpha.321
  - @brains/operation-context@0.2.0-alpha.321
  - @brains/site-composition@0.2.0-alpha.321
  - @brains/utils@0.2.0-alpha.321
  - @brains/recurring-checks@0.2.0-alpha.321
  - @brains/runtime-state@0.2.0-alpha.321
  - @brains/scheduler@0.2.0-alpha.321
  - @brains/templates@0.2.0-alpha.321

## 0.2.0-alpha.320

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.320
  - @brains/image@0.2.0-alpha.320
  - @brains/operation-context@0.2.0-alpha.320
  - @brains/site-composition@0.2.0-alpha.320
  - @brains/utils@0.2.0-alpha.320
  - @brains/plugins@0.2.0-alpha.320
  - @brains/recurring-checks@0.2.0-alpha.320
  - @brains/runtime-state@0.2.0-alpha.320
  - @brains/scheduler@0.2.0-alpha.320
  - @brains/templates@0.2.0-alpha.320

## 0.2.0-alpha.319

### Patch Changes

- Updated dependencies [[`df1af02`](https://github.com/rizom-ai/brains/commit/df1af02e2e0f0e1c3c7fe0580bde1aa65edbccc7)]:
  - @brains/plugins@0.2.0-alpha.319
  - @brains/contracts@0.2.0-alpha.319
  - @brains/image@0.2.0-alpha.319
  - @brains/operation-context@0.2.0-alpha.319
  - @brains/site-composition@0.2.0-alpha.319
  - @brains/utils@0.2.0-alpha.319
  - @brains/recurring-checks@0.2.0-alpha.319
  - @brains/runtime-state@0.2.0-alpha.319
  - @brains/scheduler@0.2.0-alpha.319
  - @brains/templates@0.2.0-alpha.319

## 0.2.0-alpha.318

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.318
  - @brains/image@0.2.0-alpha.318
  - @brains/operation-context@0.2.0-alpha.318
  - @brains/site-composition@0.2.0-alpha.318
  - @brains/utils@0.2.0-alpha.318
  - @brains/plugins@0.2.0-alpha.318
  - @brains/recurring-checks@0.2.0-alpha.318
  - @brains/runtime-state@0.2.0-alpha.318
  - @brains/scheduler@0.2.0-alpha.318
  - @brains/templates@0.2.0-alpha.318

## 0.2.0-alpha.317

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.317
  - @brains/image@0.2.0-alpha.317
  - @brains/operation-context@0.2.0-alpha.317
  - @brains/site-composition@0.2.0-alpha.317
  - @brains/utils@0.2.0-alpha.317
  - @brains/plugins@0.2.0-alpha.317
  - @brains/recurring-checks@0.2.0-alpha.317
  - @brains/runtime-state@0.2.0-alpha.317
  - @brains/scheduler@0.2.0-alpha.317
  - @brains/templates@0.2.0-alpha.317

## 0.2.0-alpha.316

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.316
  - @brains/image@0.2.0-alpha.316
  - @brains/operation-context@0.2.0-alpha.316
  - @brains/site-composition@0.2.0-alpha.316
  - @brains/utils@0.2.0-alpha.316
  - @brains/plugins@0.2.0-alpha.316
  - @brains/recurring-checks@0.2.0-alpha.316
  - @brains/runtime-state@0.2.0-alpha.316
  - @brains/scheduler@0.2.0-alpha.316
  - @brains/templates@0.2.0-alpha.316

## 0.2.0-alpha.315

### Patch Changes

- [`efa711c`](https://github.com/rizom-ai/brains/commit/efa711cfa7a63fc9fac9da586f9e7f749fe53b76) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Make public package-load, configuration, and composition-conflict diagnostics identify the failing owner and field or capability with a corrective action. Inventory and typecheck every stable authoring TypeScript example, and add an exact-version, credential-gated live authoring harness for semantic retrieval, agent conversation and confirmation, lazy attachments, durable progress, bounded shutdown, and secret-safe diagnostics.

- Updated dependencies [[`efa711c`](https://github.com/rizom-ai/brains/commit/efa711cfa7a63fc9fac9da586f9e7f749fe53b76)]:
  - @brains/plugins@0.2.0-alpha.315
  - @brains/contracts@0.2.0-alpha.315
  - @brains/image@0.2.0-alpha.315
  - @brains/operation-context@0.2.0-alpha.315
  - @brains/site-composition@0.2.0-alpha.315
  - @brains/utils@0.2.0-alpha.315
  - @brains/recurring-checks@0.2.0-alpha.315
  - @brains/runtime-state@0.2.0-alpha.315
  - @brains/scheduler@0.2.0-alpha.315
  - @brains/templates@0.2.0-alpha.315

## 0.2.0-alpha.314

### Patch Changes

- [`d339319`](https://github.com/rizom-ai/brains/commit/d339319dabea7f856b69c829e46d3937254880d3) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Fold `@brains/notification-contracts` into `@brains/contracts`.

  A private 67-line package with three in-repo consumers has no cohesion argument
  under the single-brain model — the email contracts already live inside
  `@brains/contracts`, and this was the only contracts module holding its own
  package boundary without lexicons or assets to justify it. The module moves to
  `shared/contracts/src/notification.ts` with its types now derived from the
  schemas (`z.input`/`z.output`) instead of hand-mirrored beside them.

- [`9636536`](https://github.com/rizom-ai/brains/commit/9636536389923425cbf6ee21c3063e35eed9b5e6) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Collapse the remaining duplicate type declarations onto their canonical homes.

  - The `JsonValue`/`JsonObject` family was declared independently in ai-service,
    auth-service, and site-engine; all three now use `@brains/contracts`, whose
    copy is the tested one (the published-SDK copy keeps its parity guard).
  - `@brains/core` exported `SerializableEntity`, its schema, and the identity
    alias `SerializableQueryResult` with zero consumers anywhere — deleted.
  - job-queue declared `JobProgressEvent` twice: a 30-line hand-written interface
    in `schemas.ts` and a `z.output` alias in the progress monitor. The schema is
    now the single source; the public type derives from it.

- [`497fbc0`](https://github.com/rizom-ai/brains/commit/497fbc0f6d672e23afd5263a519c4e73a740c2c5) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Declare the site-build manifest filename once, in `@brains/contracts`.

  The manifest must never be served: the webserver blocks its path and the HTTP
  route registry reserves it. But the filename was a string literal in three
  packages that cannot import each other, so renaming it in the site builder
  would have left two dead reservations behind and silently started serving the
  build manifest publicly. All three now derive from one constant next to the
  other site-build contracts.

- Updated dependencies [[`9bd1925`](https://github.com/rizom-ai/brains/commit/9bd192562923351e62909c7a0662eeeb46453303), [`ae06107`](https://github.com/rizom-ai/brains/commit/ae06107694a825378e23183c26261c91166edfdf), [`d339319`](https://github.com/rizom-ai/brains/commit/d339319dabea7f856b69c829e46d3937254880d3), [`ae06107`](https://github.com/rizom-ai/brains/commit/ae06107694a825378e23183c26261c91166edfdf), [`ae06107`](https://github.com/rizom-ai/brains/commit/ae06107694a825378e23183c26261c91166edfdf), [`17507e8`](https://github.com/rizom-ai/brains/commit/17507e806efc5fde1c30496700de74b53575d350), [`fd2855e`](https://github.com/rizom-ai/brains/commit/fd2855ea09d880ebf4268ce6f9a53d4cb9289c07), [`497fbc0`](https://github.com/rizom-ai/brains/commit/497fbc0f6d672e23afd5263a519c4e73a740c2c5), [`ae06107`](https://github.com/rizom-ai/brains/commit/ae06107694a825378e23183c26261c91166edfdf)]:
  - @brains/contracts@0.2.0-alpha.314
  - @brains/plugins@0.2.0-alpha.314
  - @brains/runtime-state@0.2.0-alpha.314
  - @brains/site-composition@0.2.0-alpha.314
  - @brains/operation-context@0.2.0-alpha.314
  - @brains/templates@0.2.0-alpha.314
  - @brains/recurring-checks@0.2.0-alpha.314
  - @brains/image@0.2.0-alpha.314
  - @brains/utils@0.2.0-alpha.314
  - @brains/scheduler@0.2.0-alpha.314

## 0.2.0-alpha.313

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.313
  - @brains/image@0.2.0-alpha.313
  - @brains/notification-contracts@0.2.0-alpha.313
  - @brains/operation-context@0.2.0-alpha.313
  - @brains/site-composition@0.2.0-alpha.313
  - @brains/utils@0.2.0-alpha.313
  - @brains/plugins@0.2.0-alpha.313
  - @brains/recurring-checks@0.2.0-alpha.313
  - @brains/runtime-state@0.2.0-alpha.313
  - @brains/scheduler@0.2.0-alpha.313
  - @brains/templates@0.2.0-alpha.313

## 0.2.0-alpha.312

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.312
  - @brains/image@0.2.0-alpha.312
  - @brains/notification-contracts@0.2.0-alpha.312
  - @brains/operation-context@0.2.0-alpha.312
  - @brains/site-composition@0.2.0-alpha.312
  - @brains/utils@0.2.0-alpha.312
  - @brains/plugins@0.2.0-alpha.312
  - @brains/recurring-checks@0.2.0-alpha.312
  - @brains/runtime-state@0.2.0-alpha.312
  - @brains/scheduler@0.2.0-alpha.312
  - @brains/templates@0.2.0-alpha.312

## 0.2.0-alpha.311

### Patch Changes

- Updated dependencies [[`0b4d2bc`](https://github.com/rizom-ai/brains/commit/0b4d2bca39b83d60183c0040f63f4bb9c2f9d029)]:
  - @brains/utils@0.2.0-alpha.311
  - @brains/contracts@0.2.0-alpha.311
  - @brains/image@0.2.0-alpha.311
  - @brains/notification-contracts@0.2.0-alpha.311
  - @brains/site-composition@0.2.0-alpha.311
  - @brains/plugins@0.2.0-alpha.311
  - @brains/recurring-checks@0.2.0-alpha.311
  - @brains/runtime-state@0.2.0-alpha.311
  - @brains/scheduler@0.2.0-alpha.311
  - @brains/templates@0.2.0-alpha.311
  - @brains/operation-context@0.2.0-alpha.311

## 0.2.0-alpha.310

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.310
  - @brains/image@0.2.0-alpha.310
  - @brains/notification-contracts@0.2.0-alpha.310
  - @brains/operation-context@0.2.0-alpha.310
  - @brains/site-composition@0.2.0-alpha.310
  - @brains/utils@0.2.0-alpha.310
  - @brains/plugins@0.2.0-alpha.310
  - @brains/recurring-checks@0.2.0-alpha.310
  - @brains/runtime-state@0.2.0-alpha.310
  - @brains/scheduler@0.2.0-alpha.310
  - @brains/templates@0.2.0-alpha.310

## 0.2.0-alpha.309

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.309
  - @brains/image@0.2.0-alpha.309
  - @brains/notification-contracts@0.2.0-alpha.309
  - @brains/operation-context@0.2.0-alpha.309
  - @brains/site-composition@0.2.0-alpha.309
  - @brains/utils@0.2.0-alpha.309
  - @brains/plugins@0.2.0-alpha.309
  - @brains/recurring-checks@0.2.0-alpha.309
  - @brains/runtime-state@0.2.0-alpha.309
  - @brains/scheduler@0.2.0-alpha.309
  - @brains/templates@0.2.0-alpha.309

## 0.2.0-alpha.308

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.308
  - @brains/image@0.2.0-alpha.308
  - @brains/notification-contracts@0.2.0-alpha.308
  - @brains/operation-context@0.2.0-alpha.308
  - @brains/site-composition@0.2.0-alpha.308
  - @brains/utils@0.2.0-alpha.308
  - @brains/plugins@0.2.0-alpha.308
  - @brains/recurring-checks@0.2.0-alpha.308
  - @brains/runtime-state@0.2.0-alpha.308
  - @brains/scheduler@0.2.0-alpha.308
  - @brains/templates@0.2.0-alpha.308

## 0.2.0-alpha.307

### Patch Changes

- [`947bd44`](https://github.com/rizom-ai/brains/commit/947bd44edf379b9dfa70732dfd0b98c2655dae38) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Hand the Git broker's absolute checkout path to every app role alongside its socket.

  Directory Sync now uses the broker-owned path instead of resolving a relative shell data directory again in another process. This prevents development and supervised runtimes from failing plugin initialization with `This broker owns no checkout` when their process working directories differ.

- Updated dependencies [[`947bd44`](https://github.com/rizom-ai/brains/commit/947bd44edf379b9dfa70732dfd0b98c2655dae38)]:
  - @brains/plugins@0.2.0-alpha.307
  - @brains/contracts@0.2.0-alpha.307
  - @brains/image@0.2.0-alpha.307
  - @brains/notification-contracts@0.2.0-alpha.307
  - @brains/operation-context@0.2.0-alpha.307
  - @brains/site-composition@0.2.0-alpha.307
  - @brains/utils@0.2.0-alpha.307
  - @brains/recurring-checks@0.2.0-alpha.307
  - @brains/runtime-state@0.2.0-alpha.307
  - @brains/scheduler@0.2.0-alpha.307
  - @brains/templates@0.2.0-alpha.307

## 0.2.0-alpha.306

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.306
  - @brains/image@0.2.0-alpha.306
  - @brains/notification-contracts@0.2.0-alpha.306
  - @brains/operation-context@0.2.0-alpha.306
  - @brains/site-composition@0.2.0-alpha.306
  - @brains/utils@0.2.0-alpha.306
  - @brains/plugins@0.2.0-alpha.306
  - @brains/recurring-checks@0.2.0-alpha.306
  - @brains/runtime-state@0.2.0-alpha.306
  - @brains/scheduler@0.2.0-alpha.306
  - @brains/templates@0.2.0-alpha.306

## 0.2.0-alpha.305

### Patch Changes

- [`f89fd53`](https://github.com/rizom-ai/brains/commit/f89fd530a426c949f5d056faa3bced55756f99ed) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Replace generic recurring-check Inbox rollups for agent sightings with individual, informative Agent sightings items. Each item identifies the agent and introducers, exposes bounded public-card context for discussion, links to its source entity, and offers confirmation-gated Connect or Dismiss actions.

  Allow an individual recurring alert to remain channel-only without suppressing the same check's other Inbox alerts, and label generic recurring-alert acknowledgement honestly as **Dismiss**.

- Updated dependencies [[`f89fd53`](https://github.com/rizom-ai/brains/commit/f89fd530a426c949f5d056faa3bced55756f99ed)]:
  - @brains/recurring-checks@0.2.0-alpha.305
  - @brains/plugins@0.2.0-alpha.305
  - @brains/contracts@0.2.0-alpha.305
  - @brains/image@0.2.0-alpha.305
  - @brains/notification-contracts@0.2.0-alpha.305
  - @brains/operation-context@0.2.0-alpha.305
  - @brains/site-composition@0.2.0-alpha.305
  - @brains/utils@0.2.0-alpha.305
  - @brains/runtime-state@0.2.0-alpha.305
  - @brains/scheduler@0.2.0-alpha.305
  - @brains/templates@0.2.0-alpha.305

## 0.2.0-alpha.304

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.304
  - @brains/image@0.2.0-alpha.304
  - @brains/notification-contracts@0.2.0-alpha.304
  - @brains/operation-context@0.2.0-alpha.304
  - @brains/site-composition@0.2.0-alpha.304
  - @brains/utils@0.2.0-alpha.304
  - @brains/plugins@0.2.0-alpha.304
  - @brains/recurring-checks@0.2.0-alpha.304
  - @brains/runtime-state@0.2.0-alpha.304
  - @brains/scheduler@0.2.0-alpha.304
  - @brains/templates@0.2.0-alpha.304

## 0.2.0-alpha.303

### Patch Changes

- [`5ff2420`](https://github.com/rizom-ai/brains/commit/5ff2420e2173df8b9add5bfc05a91033ddd1d976) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Own every managed Git operation in a supervised broker process.

  Web and worker no longer execute Git. A broker owns each checkout, serializes
  complete operations rather than individual commands, and is started before any
  Git-capable role — so two processes can no longer interleave inside one commit.
  A lost Git completion fails closed: the operation stays owned and is never
  retried or unlocked in place. The supervisor detects a wedged owner by
  heartbeat silence or stale operation progress, terminates its process group,
  and starts one replacement only after an OS probe proves that group absent;
  when absence cannot be proven it exits the runtime for external cleanup rather
  than risking a second writer.

  Credentials are supplied per process and never persisted: a token configured in
  a remote URL is separated from the address before anything logs, clones,
  fingerprints, or configures `origin`, and inherited credential helpers are
  refused. Managed operations run with repository hooks and automatic maintenance
  disabled.

- Updated dependencies [[`5ff2420`](https://github.com/rizom-ai/brains/commit/5ff2420e2173df8b9add5bfc05a91033ddd1d976)]:
  - @brains/plugins@0.2.0-alpha.303
  - @brains/contracts@0.2.0-alpha.303
  - @brains/image@0.2.0-alpha.303
  - @brains/notification-contracts@0.2.0-alpha.303
  - @brains/operation-context@0.2.0-alpha.303
  - @brains/site-composition@0.2.0-alpha.303
  - @brains/utils@0.2.0-alpha.303
  - @brains/recurring-checks@0.2.0-alpha.303
  - @brains/runtime-state@0.2.0-alpha.303
  - @brains/scheduler@0.2.0-alpha.303
  - @brains/templates@0.2.0-alpha.303

## 0.2.0-alpha.302

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.302
  - @brains/image@0.2.0-alpha.302
  - @brains/notification-contracts@0.2.0-alpha.302
  - @brains/operation-context@0.2.0-alpha.302
  - @brains/site-composition@0.2.0-alpha.302
  - @brains/utils@0.2.0-alpha.302
  - @brains/plugins@0.2.0-alpha.302
  - @brains/recurring-checks@0.2.0-alpha.302
  - @brains/runtime-state@0.2.0-alpha.302
  - @brains/scheduler@0.2.0-alpha.302
  - @brains/templates@0.2.0-alpha.302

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
  - @brains/plugins@0.2.0-alpha.301
  - @brains/recurring-checks@0.2.0-alpha.301
  - @brains/image@0.2.0-alpha.301
  - @brains/contracts@0.2.0-alpha.301
  - @brains/notification-contracts@0.2.0-alpha.301
  - @brains/operation-context@0.2.0-alpha.301
  - @brains/site-composition@0.2.0-alpha.301
  - @brains/utils@0.2.0-alpha.301
  - @brains/runtime-state@0.2.0-alpha.301
  - @brains/scheduler@0.2.0-alpha.301
  - @brains/templates@0.2.0-alpha.301

## 0.2.0-alpha.300

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.300
  - @brains/image@0.2.0-alpha.300
  - @brains/notification-contracts@0.2.0-alpha.300
  - @brains/operation-context@0.2.0-alpha.300
  - @brains/site-composition@0.2.0-alpha.300
  - @brains/utils@0.2.0-alpha.300
  - @brains/plugins@0.2.0-alpha.300
  - @brains/recurring-checks@0.2.0-alpha.300
  - @brains/runtime-state@0.2.0-alpha.300
  - @brains/scheduler@0.2.0-alpha.300
  - @brains/templates@0.2.0-alpha.300

## 0.2.0-alpha.299

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.299
  - @brains/image@0.2.0-alpha.299
  - @brains/notification-contracts@0.2.0-alpha.299
  - @brains/operation-context@0.2.0-alpha.299
  - @brains/site-composition@0.2.0-alpha.299
  - @brains/utils@0.2.0-alpha.299
  - @brains/plugins@0.2.0-alpha.299
  - @brains/recurring-checks@0.2.0-alpha.299
  - @brains/runtime-state@0.2.0-alpha.299
  - @brains/scheduler@0.2.0-alpha.299
  - @brains/templates@0.2.0-alpha.299

## 0.2.0-alpha.298

### Patch Changes

- Updated dependencies [[`9666d4a`](https://github.com/rizom-ai/brains/commit/9666d4af711d4a65ea2f071e757178f2639c6325)]:
  - @brains/plugins@0.2.0-alpha.298
  - @brains/contracts@0.2.0-alpha.298
  - @brains/image@0.2.0-alpha.298
  - @brains/notification-contracts@0.2.0-alpha.298
  - @brains/operation-context@0.2.0-alpha.298
  - @brains/site-composition@0.2.0-alpha.298
  - @brains/utils@0.2.0-alpha.298
  - @brains/recurring-checks@0.2.0-alpha.298
  - @brains/runtime-state@0.2.0-alpha.298
  - @brains/scheduler@0.2.0-alpha.298
  - @brains/templates@0.2.0-alpha.298

## 0.2.0-alpha.297

### Patch Changes

- Updated dependencies [[`f6d93c7`](https://github.com/rizom-ai/brains/commit/f6d93c7aa49acccd691b049b090a7fdbbe7b6a1a)]:
  - @brains/contracts@0.2.0-alpha.297
  - @brains/plugins@0.2.0-alpha.297
  - @brains/operation-context@0.2.0-alpha.297
  - @brains/templates@0.2.0-alpha.297
  - @brains/site-composition@0.2.0-alpha.297
  - @brains/image@0.2.0-alpha.297
  - @brains/recurring-checks@0.2.0-alpha.297
  - @brains/notification-contracts@0.2.0-alpha.297
  - @brains/utils@0.2.0-alpha.297
  - @brains/runtime-state@0.2.0-alpha.297
  - @brains/scheduler@0.2.0-alpha.297

## 0.2.0-alpha.296

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.296
  - @brains/image@0.2.0-alpha.296
  - @brains/notification-contracts@0.2.0-alpha.296
  - @brains/operation-context@0.2.0-alpha.296
  - @brains/site-composition@0.2.0-alpha.296
  - @brains/utils@0.2.0-alpha.296
  - @brains/plugins@0.2.0-alpha.296
  - @brains/recurring-checks@0.2.0-alpha.296
  - @brains/runtime-state@0.2.0-alpha.296
  - @brains/scheduler@0.2.0-alpha.296
  - @brains/templates@0.2.0-alpha.296

## 0.2.0-alpha.295

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.295
  - @brains/recurring-checks@0.2.0-alpha.295
  - @brains/image@0.2.0-alpha.295
  - @brains/contracts@0.2.0-alpha.295
  - @brains/notification-contracts@0.2.0-alpha.295
  - @brains/operation-context@0.2.0-alpha.295
  - @brains/site-composition@0.2.0-alpha.295
  - @brains/utils@0.2.0-alpha.295
  - @brains/runtime-state@0.2.0-alpha.295
  - @brains/scheduler@0.2.0-alpha.295
  - @brains/templates@0.2.0-alpha.295

## 0.2.0-alpha.294

### Patch Changes

- Updated dependencies [[`995d491`](https://github.com/rizom-ai/brains/commit/995d4910a2d6b10e3524664dd557ce2100d48173)]:
  - @brains/plugins@0.2.0-alpha.294
  - @brains/contracts@0.2.0-alpha.294
  - @brains/image@0.2.0-alpha.294
  - @brains/notification-contracts@0.2.0-alpha.294
  - @brains/operation-context@0.2.0-alpha.294
  - @brains/site-composition@0.2.0-alpha.294
  - @brains/utils@0.2.0-alpha.294
  - @brains/recurring-checks@0.2.0-alpha.294
  - @brains/runtime-state@0.2.0-alpha.294
  - @brains/scheduler@0.2.0-alpha.294
  - @brains/templates@0.2.0-alpha.294

## 0.2.0-alpha.293

### Patch Changes

- Updated dependencies [[`f25b201`](https://github.com/rizom-ai/brains/commit/f25b2017de7be3a7eb117166ca3458237055137b)]:
  - @brains/plugins@0.2.0-alpha.293
  - @brains/recurring-checks@0.2.0-alpha.293
  - @brains/image@0.2.0-alpha.293
  - @brains/contracts@0.2.0-alpha.293
  - @brains/notification-contracts@0.2.0-alpha.293
  - @brains/operation-context@0.2.0-alpha.293
  - @brains/site-composition@0.2.0-alpha.293
  - @brains/utils@0.2.0-alpha.293
  - @brains/runtime-state@0.2.0-alpha.293
  - @brains/scheduler@0.2.0-alpha.293
  - @brains/templates@0.2.0-alpha.293

## 0.2.0-alpha.292

### Patch Changes

- Updated dependencies [[`7fc21a2`](https://github.com/rizom-ai/brains/commit/7fc21a277c3e81779c65d9a95809c0d53682406f)]:
  - @brains/plugins@0.2.0-alpha.292
  - @brains/contracts@0.2.0-alpha.292
  - @brains/image@0.2.0-alpha.292
  - @brains/notification-contracts@0.2.0-alpha.292
  - @brains/operation-context@0.2.0-alpha.292
  - @brains/site-composition@0.2.0-alpha.292
  - @brains/utils@0.2.0-alpha.292
  - @brains/recurring-checks@0.2.0-alpha.292
  - @brains/runtime-state@0.2.0-alpha.292
  - @brains/scheduler@0.2.0-alpha.292
  - @brains/templates@0.2.0-alpha.292

## 0.2.0-alpha.291

### Patch Changes

- [#136](https://github.com/rizom-ai/brains/pull/136) [`3ed9cfe`](https://github.com/rizom-ai/brains/commit/3ed9cfe0636ee55dac9bf74506d743a6a84eb6f8) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Run background jobs with schema-configured bounded parallelism and honor the existing topic source-change batch delay before projection-wave admission, preventing parallel imports from causing repeated full-corpus topic extraction.

- Updated dependencies [[`3ed9cfe`](https://github.com/rizom-ai/brains/commit/3ed9cfe0636ee55dac9bf74506d743a6a84eb6f8)]:
  - @brains/plugins@0.2.0-alpha.291
  - @brains/recurring-checks@0.2.0-alpha.291
  - @brains/image@0.2.0-alpha.291
  - @brains/contracts@0.2.0-alpha.291
  - @brains/notification-contracts@0.2.0-alpha.291
  - @brains/operation-context@0.2.0-alpha.291
  - @brains/site-composition@0.2.0-alpha.291
  - @brains/utils@0.2.0-alpha.291
  - @brains/runtime-state@0.2.0-alpha.291
  - @brains/scheduler@0.2.0-alpha.291
  - @brains/templates@0.2.0-alpha.291

## 0.2.0-alpha.290

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.290
  - @brains/recurring-checks@0.2.0-alpha.290
  - @brains/image@0.2.0-alpha.290
  - @brains/contracts@0.2.0-alpha.290
  - @brains/notification-contracts@0.2.0-alpha.290
  - @brains/operation-context@0.2.0-alpha.290
  - @brains/site-composition@0.2.0-alpha.290
  - @brains/utils@0.2.0-alpha.290
  - @brains/runtime-state@0.2.0-alpha.290
  - @brains/scheduler@0.2.0-alpha.290
  - @brains/templates@0.2.0-alpha.290

## 0.2.0-alpha.289

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.289
  - @brains/image@0.2.0-alpha.289
  - @brains/notification-contracts@0.2.0-alpha.289
  - @brains/operation-context@0.2.0-alpha.289
  - @brains/site-composition@0.2.0-alpha.289
  - @brains/utils@0.2.0-alpha.289
  - @brains/plugins@0.2.0-alpha.289
  - @brains/recurring-checks@0.2.0-alpha.289
  - @brains/runtime-state@0.2.0-alpha.289
  - @brains/scheduler@0.2.0-alpha.289
  - @brains/templates@0.2.0-alpha.289

## 0.2.0-alpha.288

### Minor Changes

- [#128](https://github.com/rizom-ai/brains/pull/128) [`b06bc78`](https://github.com/rizom-ai/brains/commit/b06bc78514aa163b3a86c5c6d62d4500aa7c7e3b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add destination-owned Inbox follow-up kinds with finalized app-scoped registration, permission- and capability-gated universal launches, bounded same-origin history-state handoffs, CMS note capture and source-entity navigation, and web-chat composer prefill without automatic send or save.

### Patch Changes

- Updated dependencies [[`b06bc78`](https://github.com/rizom-ai/brains/commit/b06bc78514aa163b3a86c5c6d62d4500aa7c7e3b)]:
  - @brains/plugins@0.2.0-alpha.288
  - @brains/contracts@0.2.0-alpha.288
  - @brains/image@0.2.0-alpha.288
  - @brains/notification-contracts@0.2.0-alpha.288
  - @brains/operation-context@0.2.0-alpha.288
  - @brains/site-composition@0.2.0-alpha.288
  - @brains/utils@0.2.0-alpha.288
  - @brains/recurring-checks@0.2.0-alpha.288
  - @brains/runtime-state@0.2.0-alpha.288
  - @brains/scheduler@0.2.0-alpha.288
  - @brains/templates@0.2.0-alpha.288

## 0.2.0-alpha.287

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.287
  - @brains/image@0.2.0-alpha.287
  - @brains/notification-contracts@0.2.0-alpha.287
  - @brains/operation-context@0.2.0-alpha.287
  - @brains/site-composition@0.2.0-alpha.287
  - @brains/utils@0.2.0-alpha.287
  - @brains/plugins@0.2.0-alpha.287
  - @brains/recurring-checks@0.2.0-alpha.287
  - @brains/runtime-state@0.2.0-alpha.287
  - @brains/scheduler@0.2.0-alpha.287
  - @brains/templates@0.2.0-alpha.287

## 0.2.0-alpha.286

### Patch Changes

- Updated dependencies [[`b7cda6c`](https://github.com/rizom-ai/brains/commit/b7cda6cd64c1a7400b16bf4faacb36d0244c58f9)]:
  - @brains/plugins@0.2.0-alpha.286
  - @brains/contracts@0.2.0-alpha.286
  - @brains/image@0.2.0-alpha.286
  - @brains/notification-contracts@0.2.0-alpha.286
  - @brains/operation-context@0.2.0-alpha.286
  - @brains/site-composition@0.2.0-alpha.286
  - @brains/utils@0.2.0-alpha.286
  - @brains/recurring-checks@0.2.0-alpha.286
  - @brains/runtime-state@0.2.0-alpha.286
  - @brains/scheduler@0.2.0-alpha.286
  - @brains/templates@0.2.0-alpha.286

## 0.2.0-alpha.285

### Patch Changes

- Updated dependencies [[`c41168e`](https://github.com/rizom-ai/brains/commit/c41168ea6058686541e3bd3abde1699d86687eb0)]:
  - @brains/plugins@0.2.0-alpha.285
  - @brains/contracts@0.2.0-alpha.285
  - @brains/image@0.2.0-alpha.285
  - @brains/notification-contracts@0.2.0-alpha.285
  - @brains/operation-context@0.2.0-alpha.285
  - @brains/site-composition@0.2.0-alpha.285
  - @brains/utils@0.2.0-alpha.285
  - @brains/recurring-checks@0.2.0-alpha.285
  - @brains/runtime-state@0.2.0-alpha.285
  - @brains/scheduler@0.2.0-alpha.285
  - @brains/templates@0.2.0-alpha.285

## 0.2.0-alpha.284

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.284
  - @brains/image@0.2.0-alpha.284
  - @brains/notification-contracts@0.2.0-alpha.284
  - @brains/operation-context@0.2.0-alpha.284
  - @brains/site-composition@0.2.0-alpha.284
  - @brains/utils@0.2.0-alpha.284
  - @brains/plugins@0.2.0-alpha.284
  - @brains/recurring-checks@0.2.0-alpha.284
  - @brains/runtime-state@0.2.0-alpha.284
  - @brains/scheduler@0.2.0-alpha.284
  - @brains/templates@0.2.0-alpha.284

## 0.2.0-alpha.283

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.283
  - @brains/image@0.2.0-alpha.283
  - @brains/notification-contracts@0.2.0-alpha.283
  - @brains/operation-context@0.2.0-alpha.283
  - @brains/site-composition@0.2.0-alpha.283
  - @brains/utils@0.2.0-alpha.283
  - @brains/plugins@0.2.0-alpha.283
  - @brains/recurring-checks@0.2.0-alpha.283
  - @brains/runtime-state@0.2.0-alpha.283
  - @brains/scheduler@0.2.0-alpha.283
  - @brains/templates@0.2.0-alpha.283

## 0.2.0-alpha.282

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.282
  - @brains/image@0.2.0-alpha.282
  - @brains/notification-contracts@0.2.0-alpha.282
  - @brains/operation-context@0.2.0-alpha.282
  - @brains/site-composition@0.2.0-alpha.282
  - @brains/utils@0.2.0-alpha.282
  - @brains/plugins@0.2.0-alpha.282
  - @brains/recurring-checks@0.2.0-alpha.282
  - @brains/runtime-state@0.2.0-alpha.282
  - @brains/scheduler@0.2.0-alpha.282
  - @brains/templates@0.2.0-alpha.282

## 0.2.0-alpha.281

### Patch Changes

- Updated dependencies [[`c6b44ae`](https://github.com/rizom-ai/brains/commit/c6b44ae420bc0c4c92c2081bfbc320c00987db79)]:
  - @brains/plugins@0.2.0-alpha.281
  - @brains/image@0.2.0-alpha.281
  - @brains/contracts@0.2.0-alpha.281
  - @brains/notification-contracts@0.2.0-alpha.281
  - @brains/operation-context@0.2.0-alpha.281
  - @brains/site-composition@0.2.0-alpha.281
  - @brains/utils@0.2.0-alpha.281
  - @brains/recurring-checks@0.2.0-alpha.281
  - @brains/runtime-state@0.2.0-alpha.281
  - @brains/scheduler@0.2.0-alpha.281
  - @brains/templates@0.2.0-alpha.281

## 0.2.0-alpha.280

### Patch Changes

- [#112](https://github.com/rizom-ai/brains/pull/112) [`2e931c3`](https://github.com/rizom-ai/brains/commit/2e931c339065860f31a034f3ad5b3bc10852dffc) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Project recurring-check alerts into the unified Inbox independently of notification availability, with durable Admin resolution, channel retry deduplication, and channel-only digest support.

- Updated dependencies [[`2e931c3`](https://github.com/rizom-ai/brains/commit/2e931c339065860f31a034f3ad5b3bc10852dffc)]:
  - @brains/recurring-checks@0.2.0-alpha.280
  - @brains/plugins@0.2.0-alpha.280
  - @brains/contracts@0.2.0-alpha.280
  - @brains/image@0.2.0-alpha.280
  - @brains/notification-contracts@0.2.0-alpha.280
  - @brains/operation-context@0.2.0-alpha.280
  - @brains/site-composition@0.2.0-alpha.280
  - @brains/utils@0.2.0-alpha.280
  - @brains/runtime-state@0.2.0-alpha.280
  - @brains/scheduler@0.2.0-alpha.280
  - @brains/templates@0.2.0-alpha.280

## 0.2.0-alpha.279

### Patch Changes

- Updated dependencies [[`bd1eb47`](https://github.com/rizom-ai/brains/commit/bd1eb4768ee154570f5ba144f59a145c7f00aa51), [`d0211d9`](https://github.com/rizom-ai/brains/commit/d0211d97253360ead7cfdeb957650e7ff8369afc)]:
  - @brains/contracts@0.2.0-alpha.279
  - @brains/plugins@0.2.0-alpha.279
  - @brains/image@0.2.0-alpha.279
  - @brains/operation-context@0.2.0-alpha.279
  - @brains/templates@0.2.0-alpha.279
  - @brains/site-composition@0.2.0-alpha.279
  - @brains/recurring-checks@0.2.0-alpha.279
  - @brains/notification-contracts@0.2.0-alpha.279
  - @brains/utils@0.2.0-alpha.279
  - @brains/runtime-state@0.2.0-alpha.279
  - @brains/scheduler@0.2.0-alpha.279

## 0.2.0-alpha.278

### Patch Changes

- Updated dependencies [[`f2d2775`](https://github.com/rizom-ai/brains/commit/f2d2775d61177d5af16e3a839aed6d18de10a511)]:
  - @brains/plugins@0.2.0-alpha.278
  - @brains/contracts@0.2.0-alpha.278
  - @brains/image@0.2.0-alpha.278
  - @brains/notification-contracts@0.2.0-alpha.278
  - @brains/operation-context@0.2.0-alpha.278
  - @brains/site-composition@0.2.0-alpha.278
  - @brains/utils@0.2.0-alpha.278
  - @brains/recurring-checks@0.2.0-alpha.278
  - @brains/runtime-state@0.2.0-alpha.278
  - @brains/scheduler@0.2.0-alpha.278
  - @brains/templates@0.2.0-alpha.278

## 0.2.0-alpha.277

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.277
  - @brains/image@0.2.0-alpha.277
  - @brains/notification-contracts@0.2.0-alpha.277
  - @brains/operation-context@0.2.0-alpha.277
  - @brains/site-composition@0.2.0-alpha.277
  - @brains/utils@0.2.0-alpha.277
  - @brains/plugins@0.2.0-alpha.277
  - @brains/recurring-checks@0.2.0-alpha.277
  - @brains/runtime-state@0.2.0-alpha.277
  - @brains/scheduler@0.2.0-alpha.277
  - @brains/templates@0.2.0-alpha.277

## 0.2.0-alpha.276

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.276
  - @brains/image@0.2.0-alpha.276
  - @brains/notification-contracts@0.2.0-alpha.276
  - @brains/operation-context@0.2.0-alpha.276
  - @brains/site-composition@0.2.0-alpha.276
  - @brains/utils@0.2.0-alpha.276
  - @brains/plugins@0.2.0-alpha.276
  - @brains/recurring-checks@0.2.0-alpha.276
  - @brains/runtime-state@0.2.0-alpha.276
  - @brains/scheduler@0.2.0-alpha.276
  - @brains/templates@0.2.0-alpha.276

## 0.2.0-alpha.275

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.275
  - @brains/image@0.2.0-alpha.275
  - @brains/notification-contracts@0.2.0-alpha.275
  - @brains/operation-context@0.2.0-alpha.275
  - @brains/site-composition@0.2.0-alpha.275
  - @brains/utils@0.2.0-alpha.275
  - @brains/plugins@0.2.0-alpha.275
  - @brains/recurring-checks@0.2.0-alpha.275
  - @brains/runtime-state@0.2.0-alpha.275
  - @brains/scheduler@0.2.0-alpha.275
  - @brains/templates@0.2.0-alpha.275

## 0.2.0-alpha.274

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.274
  - @brains/image@0.2.0-alpha.274
  - @brains/notification-contracts@0.2.0-alpha.274
  - @brains/operation-context@0.2.0-alpha.274
  - @brains/site-composition@0.2.0-alpha.274
  - @brains/utils@0.2.0-alpha.274
  - @brains/plugins@0.2.0-alpha.274
  - @brains/recurring-checks@0.2.0-alpha.274
  - @brains/runtime-state@0.2.0-alpha.274
  - @brains/scheduler@0.2.0-alpha.274
  - @brains/templates@0.2.0-alpha.274

## 0.2.0-alpha.273

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.273
  - @brains/image@0.2.0-alpha.273
  - @brains/notification-contracts@0.2.0-alpha.273
  - @brains/operation-context@0.2.0-alpha.273
  - @brains/site-composition@0.2.0-alpha.273
  - @brains/utils@0.2.0-alpha.273
  - @brains/plugins@0.2.0-alpha.273
  - @brains/recurring-checks@0.2.0-alpha.273
  - @brains/runtime-state@0.2.0-alpha.273
  - @brains/scheduler@0.2.0-alpha.273
  - @brains/templates@0.2.0-alpha.273

## 0.2.0-alpha.272

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.272
  - @brains/image@0.2.0-alpha.272
  - @brains/notification-contracts@0.2.0-alpha.272
  - @brains/operation-context@0.2.0-alpha.272
  - @brains/site-composition@0.2.0-alpha.272
  - @brains/utils@0.2.0-alpha.272
  - @brains/plugins@0.2.0-alpha.272
  - @brains/recurring-checks@0.2.0-alpha.272
  - @brains/runtime-state@0.2.0-alpha.272
  - @brains/scheduler@0.2.0-alpha.272
  - @brains/templates@0.2.0-alpha.272

## 0.2.0-alpha.271

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.271
  - @brains/image@0.2.0-alpha.271
  - @brains/notification-contracts@0.2.0-alpha.271
  - @brains/operation-context@0.2.0-alpha.271
  - @brains/site-composition@0.2.0-alpha.271
  - @brains/utils@0.2.0-alpha.271
  - @brains/plugins@0.2.0-alpha.271
  - @brains/recurring-checks@0.2.0-alpha.271
  - @brains/runtime-state@0.2.0-alpha.271
  - @brains/scheduler@0.2.0-alpha.271
  - @brains/templates@0.2.0-alpha.271

## 0.2.0-alpha.270

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.270
  - @brains/image@0.2.0-alpha.270
  - @brains/notification-contracts@0.2.0-alpha.270
  - @brains/operation-context@0.2.0-alpha.270
  - @brains/site-composition@0.2.0-alpha.270
  - @brains/utils@0.2.0-alpha.270
  - @brains/plugins@0.2.0-alpha.270
  - @brains/recurring-checks@0.2.0-alpha.270
  - @brains/runtime-state@0.2.0-alpha.270
  - @brains/scheduler@0.2.0-alpha.270
  - @brains/templates@0.2.0-alpha.270

## 0.2.0-alpha.269

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.269
  - @brains/image@0.2.0-alpha.269
  - @brains/notification-contracts@0.2.0-alpha.269
  - @brains/operation-context@0.2.0-alpha.269
  - @brains/site-composition@0.2.0-alpha.269
  - @brains/utils@0.2.0-alpha.269
  - @brains/plugins@0.2.0-alpha.269
  - @brains/recurring-checks@0.2.0-alpha.269
  - @brains/runtime-state@0.2.0-alpha.269
  - @brains/scheduler@0.2.0-alpha.269
  - @brains/templates@0.2.0-alpha.269

## 0.2.0-alpha.268

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.268
  - @brains/image@0.2.0-alpha.268
  - @brains/notification-contracts@0.2.0-alpha.268
  - @brains/operation-context@0.2.0-alpha.268
  - @brains/site-composition@0.2.0-alpha.268
  - @brains/utils@0.2.0-alpha.268
  - @brains/plugins@0.2.0-alpha.268
  - @brains/recurring-checks@0.2.0-alpha.268
  - @brains/runtime-state@0.2.0-alpha.268
  - @brains/scheduler@0.2.0-alpha.268
  - @brains/templates@0.2.0-alpha.268

## 0.2.0-alpha.267

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.267
  - @brains/recurring-checks@0.2.0-alpha.267
  - @brains/image@0.2.0-alpha.267
  - @brains/contracts@0.2.0-alpha.267
  - @brains/notification-contracts@0.2.0-alpha.267
  - @brains/operation-context@0.2.0-alpha.267
  - @brains/site-composition@0.2.0-alpha.267
  - @brains/utils@0.2.0-alpha.267
  - @brains/runtime-state@0.2.0-alpha.267
  - @brains/scheduler@0.2.0-alpha.267
  - @brains/templates@0.2.0-alpha.267

## 0.2.0-alpha.266

### Patch Changes

- [`e70ab12`](https://github.com/rizom-ai/brains/commit/e70ab12745c6cf757f685389f4cd6de8991de95f) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Behavior-preserving quality refactors: shared SerialQueue/KeyedSerialQueue primitive in @brains/utils replacing five hand-rolled promise-tail mutexes; directory-sync stress system split into command runner, git checkout, and health monitor modules; job-queue worker heartbeat/deadline/error-callback dedup and table-generic schema column helpers; consolidated pilot starter staleness detection; single-pass HTTP route registry views; projection wave planning simplification with indexed graph edges.

- Updated dependencies [[`e70ab12`](https://github.com/rizom-ai/brains/commit/e70ab12745c6cf757f685389f4cd6de8991de95f)]:
  - @brains/utils@0.2.0-alpha.266
  - @brains/contracts@0.2.0-alpha.266
  - @brains/image@0.2.0-alpha.266
  - @brains/notification-contracts@0.2.0-alpha.266
  - @brains/site-composition@0.2.0-alpha.266
  - @brains/plugins@0.2.0-alpha.266
  - @brains/recurring-checks@0.2.0-alpha.266
  - @brains/runtime-state@0.2.0-alpha.266
  - @brains/scheduler@0.2.0-alpha.266
  - @brains/templates@0.2.0-alpha.266
  - @brains/operation-context@0.2.0-alpha.266

## 0.2.0-alpha.265

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.265
  - @brains/image@0.2.0-alpha.265
  - @brains/notification-contracts@0.2.0-alpha.265
  - @brains/operation-context@0.2.0-alpha.265
  - @brains/site-composition@0.2.0-alpha.265
  - @brains/utils@0.2.0-alpha.265
  - @brains/plugins@0.2.0-alpha.265
  - @brains/recurring-checks@0.2.0-alpha.265
  - @brains/runtime-state@0.2.0-alpha.265
  - @brains/scheduler@0.2.0-alpha.265
  - @brains/templates@0.2.0-alpha.265

## 0.2.0-alpha.264

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.264
  - @brains/recurring-checks@0.2.0-alpha.264
  - @brains/image@0.2.0-alpha.264
  - @brains/contracts@0.2.0-alpha.264
  - @brains/notification-contracts@0.2.0-alpha.264
  - @brains/operation-context@0.2.0-alpha.264
  - @brains/site-composition@0.2.0-alpha.264
  - @brains/utils@0.2.0-alpha.264
  - @brains/runtime-state@0.2.0-alpha.264
  - @brains/scheduler@0.2.0-alpha.264
  - @brains/templates@0.2.0-alpha.264

## 0.2.0-alpha.263

### Patch Changes

- [`cfbec3b`](https://github.com/rizom-ai/brains/commit/cfbec3b4dcafc5d67f7f905d2c4fd3bf082df600) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Serialize durable job deduplication in explicit database write transactions across queue clients and processes. Validate duplicate requests before selection, reserve projection budget only for committed inserts, and preserve in-flight enqueue transactions during service shutdown.

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.263
  - @brains/recurring-checks@0.2.0-alpha.263
  - @brains/image@0.2.0-alpha.263
  - @brains/contracts@0.2.0-alpha.263
  - @brains/notification-contracts@0.2.0-alpha.263
  - @brains/operation-context@0.2.0-alpha.263
  - @brains/site-composition@0.2.0-alpha.263
  - @brains/utils@0.2.0-alpha.263
  - @brains/runtime-state@0.2.0-alpha.263
  - @brains/scheduler@0.2.0-alpha.263
  - @brains/templates@0.2.0-alpha.263

## 0.2.0-alpha.262

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.262
  - @brains/recurring-checks@0.2.0-alpha.262
  - @brains/image@0.2.0-alpha.262
  - @brains/contracts@0.2.0-alpha.262
  - @brains/notification-contracts@0.2.0-alpha.262
  - @brains/operation-context@0.2.0-alpha.262
  - @brains/site-composition@0.2.0-alpha.262
  - @brains/utils@0.2.0-alpha.262
  - @brains/runtime-state@0.2.0-alpha.262
  - @brains/scheduler@0.2.0-alpha.262
  - @brains/templates@0.2.0-alpha.262

## 0.2.0-alpha.261

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.261
  - @brains/recurring-checks@0.2.0-alpha.261
  - @brains/image@0.2.0-alpha.261
  - @brains/contracts@0.2.0-alpha.261
  - @brains/notification-contracts@0.2.0-alpha.261
  - @brains/operation-context@0.2.0-alpha.261
  - @brains/site-composition@0.2.0-alpha.261
  - @brains/utils@0.2.0-alpha.261
  - @brains/runtime-state@0.2.0-alpha.261
  - @brains/scheduler@0.2.0-alpha.261
  - @brains/templates@0.2.0-alpha.261

## 0.2.0-alpha.260

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.260
  - @brains/image@0.2.0-alpha.260
  - @brains/notification-contracts@0.2.0-alpha.260
  - @brains/operation-context@0.2.0-alpha.260
  - @brains/site-composition@0.2.0-alpha.260
  - @brains/utils@0.2.0-alpha.260
  - @brains/plugins@0.2.0-alpha.260
  - @brains/recurring-checks@0.2.0-alpha.260
  - @brains/runtime-state@0.2.0-alpha.260
  - @brains/scheduler@0.2.0-alpha.260
  - @brains/templates@0.2.0-alpha.260

## 0.2.0-alpha.259

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.259
  - @brains/image@0.2.0-alpha.259
  - @brains/notification-contracts@0.2.0-alpha.259
  - @brains/operation-context@0.2.0-alpha.259
  - @brains/site-composition@0.2.0-alpha.259
  - @brains/utils@0.2.0-alpha.259
  - @brains/plugins@0.2.0-alpha.259
  - @brains/recurring-checks@0.2.0-alpha.259
  - @brains/runtime-state@0.2.0-alpha.259
  - @brains/scheduler@0.2.0-alpha.259
  - @brains/templates@0.2.0-alpha.259

## 0.2.0-alpha.258

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.258
  - @brains/image@0.2.0-alpha.258
  - @brains/notification-contracts@0.2.0-alpha.258
  - @brains/operation-context@0.2.0-alpha.258
  - @brains/site-composition@0.2.0-alpha.258
  - @brains/utils@0.2.0-alpha.258
  - @brains/plugins@0.2.0-alpha.258
  - @brains/recurring-checks@0.2.0-alpha.258
  - @brains/runtime-state@0.2.0-alpha.258
  - @brains/scheduler@0.2.0-alpha.258
  - @brains/templates@0.2.0-alpha.258

## 0.2.0-alpha.257

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.257
  - @brains/image@0.2.0-alpha.257
  - @brains/notification-contracts@0.2.0-alpha.257
  - @brains/operation-context@0.2.0-alpha.257
  - @brains/site-composition@0.2.0-alpha.257
  - @brains/utils@0.2.0-alpha.257
  - @brains/plugins@0.2.0-alpha.257
  - @brains/recurring-checks@0.2.0-alpha.257
  - @brains/runtime-state@0.2.0-alpha.257
  - @brains/scheduler@0.2.0-alpha.257
  - @brains/templates@0.2.0-alpha.257

## 0.2.0-alpha.256

### Patch Changes

- [#84](https://github.com/rizom-ai/brains/pull/84) [`b155d93`](https://github.com/rizom-ai/brains/commit/b155d938c240bcc9500c2395f11763ab49a017c9) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Separate web routing readiness from full operational health, expose durable worker-session degradation, and add `/health/operate` for operator alerting.

- [#84](https://github.com/rizom-ai/brains/pull/84) [`b155d93`](https://github.com/rizom-ai/brains/commit/b155d938c240bcc9500c2395f11763ab49a017c9) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Keep SWOT projection inputs JSON-compatible when optional evidence is absent, and start each durable projection wave with a fresh causal root so successor waves cannot falsely trip repeated-lineage circuits.

- [#84](https://github.com/rizom-ai/brains/pull/84) [`b155d93`](https://github.com/rizom-ai/brains/commit/b155d938c240bcc9500c2395f11763ab49a017c9) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Split the bundled runtime into supervised web and durable execution children, with immutable handler inventory, execution-only plugin registration, web-owned enqueue validation, and budgeted worker restart isolation.

- Updated dependencies [[`b155d93`](https://github.com/rizom-ai/brains/commit/b155d938c240bcc9500c2395f11763ab49a017c9), [`1e45eca`](https://github.com/rizom-ai/brains/commit/1e45ecaaed5351964cbf8a0754a301507b15c298), [`b155d93`](https://github.com/rizom-ai/brains/commit/b155d938c240bcc9500c2395f11763ab49a017c9), [`b155d93`](https://github.com/rizom-ai/brains/commit/b155d938c240bcc9500c2395f11763ab49a017c9)]:
  - @brains/plugins@0.2.0-alpha.256
  - @brains/utils@0.2.0-alpha.256
  - @brains/recurring-checks@0.2.0-alpha.256
  - @brains/contracts@0.2.0-alpha.256
  - @brains/image@0.2.0-alpha.256
  - @brains/notification-contracts@0.2.0-alpha.256
  - @brains/site-composition@0.2.0-alpha.256
  - @brains/runtime-state@0.2.0-alpha.256
  - @brains/scheduler@0.2.0-alpha.256
  - @brains/templates@0.2.0-alpha.256
  - @brains/operation-context@0.2.0-alpha.256

## 0.2.0-alpha.255

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.255
  - @brains/image@0.2.0-alpha.255
  - @brains/notification-contracts@0.2.0-alpha.255
  - @brains/site-composition@0.2.0-alpha.255
  - @brains/utils@0.2.0-alpha.255
  - @brains/plugins@0.2.0-alpha.255
  - @brains/recurring-checks@0.2.0-alpha.255
  - @brains/runtime-state@0.2.0-alpha.255
  - @brains/scheduler@0.2.0-alpha.255
  - @brains/templates@0.2.0-alpha.255

## 0.2.0-alpha.254

### Patch Changes

- [`a7e1a8f`](https://github.com/rizom-ai/brains/commit/a7e1a8f9d467ad7d04aafa5c49b50aa4cae2ca99) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Stop silently publishing restricted entities when replacement content omits `visibility`.

  `extractVisibilityFromMarkdown` used to collapse "the file declares no visibility" into `"public"`. Because export deliberately omits the key for public entities, absence is the ordinary shape of content rather than a demotion request — so any write path that merged parsed markdown over an existing entity would reset a restricted entity to public. It now returns `undefined` when the key is absent, and `deserializeEntity` leaves `visibility` unset in that case.

  Directory-sync import and `system_update` content replacement both keep the stored visibility when the file declares none. Moving an entity between tiers now requires an explicit `visibility:` value in frontmatter; entities created from markdown with no visibility still default to public.

- Updated dependencies []:
  - @brains/image@0.2.0-alpha.254
  - @brains/plugins@0.2.0-alpha.254
  - @brains/contracts@0.2.0-alpha.254
  - @brains/notification-contracts@0.2.0-alpha.254
  - @brains/site-composition@0.2.0-alpha.254
  - @brains/utils@0.2.0-alpha.254
  - @brains/recurring-checks@0.2.0-alpha.254
  - @brains/runtime-state@0.2.0-alpha.254
  - @brains/scheduler@0.2.0-alpha.254
  - @brains/templates@0.2.0-alpha.254

## 0.2.0-alpha.253

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.253
  - @brains/image@0.2.0-alpha.253
  - @brains/notification-contracts@0.2.0-alpha.253
  - @brains/site-composition@0.2.0-alpha.253
  - @brains/utils@0.2.0-alpha.253
  - @brains/plugins@0.2.0-alpha.253
  - @brains/recurring-checks@0.2.0-alpha.253
  - @brains/runtime-state@0.2.0-alpha.253
  - @brains/scheduler@0.2.0-alpha.253
  - @brains/templates@0.2.0-alpha.253

## 0.2.0-alpha.252

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.252
  - @brains/image@0.2.0-alpha.252
  - @brains/notification-contracts@0.2.0-alpha.252
  - @brains/site-composition@0.2.0-alpha.252
  - @brains/utils@0.2.0-alpha.252
  - @brains/plugins@0.2.0-alpha.252
  - @brains/recurring-checks@0.2.0-alpha.252
  - @brains/runtime-state@0.2.0-alpha.252
  - @brains/scheduler@0.2.0-alpha.252
  - @brains/templates@0.2.0-alpha.252

## 0.2.0-alpha.251

### Minor Changes

- [#81](https://github.com/rizom-ai/brains/pull/81) [`ca41276`](https://github.com/rizom-ai/brains/commit/ca412762e73ca8391d8a77a6c08b20c63b30848e) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add the schema-first unified-inbox source contract, finalized app-scoped registry, and opt-in failure-isolating live aggregation DataSource. Sources retain ownership of attention state; the inbox stores no duplicate items.

### Patch Changes

- Updated dependencies [[`ca41276`](https://github.com/rizom-ai/brains/commit/ca412762e73ca8391d8a77a6c08b20c63b30848e)]:
  - @brains/plugins@0.2.0-alpha.251
  - @brains/contracts@0.2.0-alpha.251
  - @brains/image@0.2.0-alpha.251
  - @brains/notification-contracts@0.2.0-alpha.251
  - @brains/site-composition@0.2.0-alpha.251
  - @brains/utils@0.2.0-alpha.251
  - @brains/recurring-checks@0.2.0-alpha.251
  - @brains/runtime-state@0.2.0-alpha.251
  - @brains/scheduler@0.2.0-alpha.251
  - @brains/templates@0.2.0-alpha.251

## 0.2.0-alpha.250

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.250
  - @brains/image@0.2.0-alpha.250
  - @brains/notification-contracts@0.2.0-alpha.250
  - @brains/site-composition@0.2.0-alpha.250
  - @brains/utils@0.2.0-alpha.250
  - @brains/plugins@0.2.0-alpha.250
  - @brains/recurring-checks@0.2.0-alpha.250
  - @brains/runtime-state@0.2.0-alpha.250
  - @brains/scheduler@0.2.0-alpha.250
  - @brains/templates@0.2.0-alpha.250

## 0.2.0-alpha.249

### Patch Changes

- Updated dependencies [[`84dca8c`](https://github.com/rizom-ai/brains/commit/84dca8c9ddf83fcf01784f54da479e2229eba09c)]:
  - @brains/contracts@0.2.0-alpha.249
  - @brains/plugins@0.2.0-alpha.249
  - @brains/templates@0.2.0-alpha.249
  - @brains/site-composition@0.2.0-alpha.249
  - @brains/image@0.2.0-alpha.249
  - @brains/recurring-checks@0.2.0-alpha.249
  - @brains/notification-contracts@0.2.0-alpha.249
  - @brains/utils@0.2.0-alpha.249
  - @brains/runtime-state@0.2.0-alpha.249
  - @brains/scheduler@0.2.0-alpha.249

## 0.2.0-alpha.248

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.248
  - @brains/image@0.2.0-alpha.248
  - @brains/notification-contracts@0.2.0-alpha.248
  - @brains/site-composition@0.2.0-alpha.248
  - @brains/utils@0.2.0-alpha.248
  - @brains/plugins@0.2.0-alpha.248
  - @brains/recurring-checks@0.2.0-alpha.248
  - @brains/runtime-state@0.2.0-alpha.248
  - @brains/scheduler@0.2.0-alpha.248
  - @brains/templates@0.2.0-alpha.248

## 0.2.0-alpha.247

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.247
  - @brains/image@0.2.0-alpha.247
  - @brains/notification-contracts@0.2.0-alpha.247
  - @brains/site-composition@0.2.0-alpha.247
  - @brains/utils@0.2.0-alpha.247
  - @brains/plugins@0.2.0-alpha.247
  - @brains/recurring-checks@0.2.0-alpha.247
  - @brains/runtime-state@0.2.0-alpha.247
  - @brains/scheduler@0.2.0-alpha.247
  - @brains/templates@0.2.0-alpha.247

## 0.2.0-alpha.246

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.246
  - @brains/image@0.2.0-alpha.246
  - @brains/notification-contracts@0.2.0-alpha.246
  - @brains/site-composition@0.2.0-alpha.246
  - @brains/utils@0.2.0-alpha.246
  - @brains/plugins@0.2.0-alpha.246
  - @brains/recurring-checks@0.2.0-alpha.246
  - @brains/runtime-state@0.2.0-alpha.246
  - @brains/scheduler@0.2.0-alpha.246
  - @brains/templates@0.2.0-alpha.246

## 0.2.0-alpha.245

### Patch Changes

- Updated dependencies [[`e2fa886`](https://github.com/rizom-ai/brains/commit/e2fa886134594d834582c5b55704e893fcb0988a)]:
  - @brains/contracts@0.2.0-alpha.245
  - @brains/plugins@0.2.0-alpha.245
  - @brains/templates@0.2.0-alpha.245
  - @brains/site-composition@0.2.0-alpha.245
  - @brains/image@0.2.0-alpha.245
  - @brains/recurring-checks@0.2.0-alpha.245
  - @brains/notification-contracts@0.2.0-alpha.245
  - @brains/utils@0.2.0-alpha.245
  - @brains/runtime-state@0.2.0-alpha.245
  - @brains/scheduler@0.2.0-alpha.245

## 0.2.0-alpha.244

### Patch Changes

- [#73](https://github.com/rizom-ai/brains/pull/73) [`e1b4422`](https://github.com/rizom-ai/brains/commit/e1b442233e18215f096ea4d758947761ffb4b89c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Activate the single canonical brain contract: require explicit fixed bundles, scaffold recipes into visible instance configuration with composition-owned profile kinds, consolidate eval and runtime assets with suite-specific fixture directories, compose every registered agent-context provider, remove built-in model/preset selection, and replace versioned fleet formats with one strict canonical desired-state contract. Require exact hosted site and external-theme package pins, add temporary secret-free offline crossover staging, and move onboarding to its model-neutral package. Harden canonical model validation by preserving judge evidence, recording failed tool results, aligning migrated fixtures with canonical tools, and clarifying unmet-request, generation, and playbook-status routing. Eval runs without a locally built database drain seed-content ingestion before running turns; `--build-db` remains the fast path and its databases stay out of version control.

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.244
  - @brains/recurring-checks@0.2.0-alpha.244
  - @brains/image@0.2.0-alpha.244
  - @brains/contracts@0.2.0-alpha.244
  - @brains/notification-contracts@0.2.0-alpha.244
  - @brains/site-composition@0.2.0-alpha.244
  - @brains/utils@0.2.0-alpha.244
  - @brains/runtime-state@0.2.0-alpha.244
  - @brains/scheduler@0.2.0-alpha.244
  - @brains/templates@0.2.0-alpha.244

## 0.2.0-alpha.243

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.243
  - @brains/image@0.2.0-alpha.243
  - @brains/notification-contracts@0.2.0-alpha.243
  - @brains/site-composition@0.2.0-alpha.243
  - @brains/utils@0.2.0-alpha.243
  - @brains/plugins@0.2.0-alpha.243
  - @brains/recurring-checks@0.2.0-alpha.243
  - @brains/runtime-state@0.2.0-alpha.243
  - @brains/scheduler@0.2.0-alpha.243
  - @brains/templates@0.2.0-alpha.243

## 0.2.0-alpha.242

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.242
  - @brains/image@0.2.0-alpha.242
  - @brains/notification-contracts@0.2.0-alpha.242
  - @brains/site-composition@0.2.0-alpha.242
  - @brains/utils@0.2.0-alpha.242
  - @brains/plugins@0.2.0-alpha.242
  - @brains/recurring-checks@0.2.0-alpha.242
  - @brains/runtime-state@0.2.0-alpha.242
  - @brains/scheduler@0.2.0-alpha.242
  - @brains/templates@0.2.0-alpha.242

## 0.2.0-alpha.241

### Patch Changes

- Updated dependencies [[`7f5c45f`](https://github.com/rizom-ai/brains/commit/7f5c45f4cac4556fdd2abcb939b48f1a76adbe62), [`7f5c45f`](https://github.com/rizom-ai/brains/commit/7f5c45f4cac4556fdd2abcb939b48f1a76adbe62)]:
  - @brains/contracts@0.2.0-alpha.241
  - @brains/plugins@0.2.0-alpha.241
  - @brains/templates@0.2.0-alpha.241
  - @brains/site-composition@0.2.0-alpha.241
  - @brains/image@0.2.0-alpha.241
  - @brains/recurring-checks@0.2.0-alpha.241
  - @brains/notification-contracts@0.2.0-alpha.241
  - @brains/utils@0.2.0-alpha.241
  - @brains/runtime-state@0.2.0-alpha.241
  - @brains/scheduler@0.2.0-alpha.241

## 0.2.0-alpha.240

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.240
  - @brains/image@0.2.0-alpha.240
  - @brains/notification-contracts@0.2.0-alpha.240
  - @brains/site-composition@0.2.0-alpha.240
  - @brains/utils@0.2.0-alpha.240
  - @brains/plugins@0.2.0-alpha.240
  - @brains/recurring-checks@0.2.0-alpha.240
  - @brains/runtime-state@0.2.0-alpha.240
  - @brains/scheduler@0.2.0-alpha.240
  - @brains/templates@0.2.0-alpha.240

## 0.2.0-alpha.239

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.239
  - @brains/image@0.2.0-alpha.239
  - @brains/notification-contracts@0.2.0-alpha.239
  - @brains/site-composition@0.2.0-alpha.239
  - @brains/utils@0.2.0-alpha.239
  - @brains/plugins@0.2.0-alpha.239
  - @brains/recurring-checks@0.2.0-alpha.239
  - @brains/runtime-state@0.2.0-alpha.239
  - @brains/scheduler@0.2.0-alpha.239
  - @brains/templates@0.2.0-alpha.239

## 0.2.0-alpha.238

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.238
  - @brains/image@0.2.0-alpha.238
  - @brains/notification-contracts@0.2.0-alpha.238
  - @brains/site-composition@0.2.0-alpha.238
  - @brains/utils@0.2.0-alpha.238
  - @brains/plugins@0.2.0-alpha.238
  - @brains/recurring-checks@0.2.0-alpha.238
  - @brains/runtime-state@0.2.0-alpha.238
  - @brains/scheduler@0.2.0-alpha.238
  - @brains/templates@0.2.0-alpha.238

## 0.2.0-alpha.237

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.237
  - @brains/image@0.2.0-alpha.237
  - @brains/notification-contracts@0.2.0-alpha.237
  - @brains/site-composition@0.2.0-alpha.237
  - @brains/utils@0.2.0-alpha.237
  - @brains/plugins@0.2.0-alpha.237
  - @brains/recurring-checks@0.2.0-alpha.237
  - @brains/runtime-state@0.2.0-alpha.237
  - @brains/scheduler@0.2.0-alpha.237
  - @brains/templates@0.2.0-alpha.237

## 0.2.0-alpha.236

### Patch Changes

- [`a6ca836`](https://github.com/rizom-ai/brains/commit/a6ca836f4cd5abef038584de13944765d7b4843a) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add the app-scoped channel descriptor and delivery-provider registry, registry-driven auth identities and Admin channel presentation, supervised invitation recovery, and explicit audited manual invitation delivery.

- Updated dependencies [[`a6ca836`](https://github.com/rizom-ai/brains/commit/a6ca836f4cd5abef038584de13944765d7b4843a), [`8bd7c18`](https://github.com/rizom-ai/brains/commit/8bd7c18678822bafdb796f20c44db3220a7c1d0f), [`9655faf`](https://github.com/rizom-ai/brains/commit/9655faf210917e322ce2bdce0a95adaabd816a8d)]:
  - @brains/plugins@0.2.0-alpha.236
  - @brains/notification-contracts@0.2.0-alpha.236
  - @brains/contracts@0.2.0-alpha.236
  - @brains/image@0.2.0-alpha.236
  - @brains/site-composition@0.2.0-alpha.236
  - @brains/utils@0.2.0-alpha.236
  - @brains/recurring-checks@0.2.0-alpha.236
  - @brains/runtime-state@0.2.0-alpha.236
  - @brains/scheduler@0.2.0-alpha.236
  - @brains/templates@0.2.0-alpha.236

## 0.2.0-alpha.235

### Patch Changes

- Updated dependencies [[`31e732a`](https://github.com/rizom-ai/brains/commit/31e732a79a394a4e385ce7b25015c3daa8bf0afd)]:
  - @brains/contracts@0.2.0-alpha.235
  - @brains/plugins@0.2.0-alpha.235
  - @brains/templates@0.2.0-alpha.235
  - @brains/site-composition@0.2.0-alpha.235
  - @brains/image@0.2.0-alpha.235
  - @brains/recurring-checks@0.2.0-alpha.235
  - @brains/notification-contracts@0.2.0-alpha.235
  - @brains/utils@0.2.0-alpha.235
  - @brains/runtime-state@0.2.0-alpha.235
  - @brains/scheduler@0.2.0-alpha.235

## 0.2.0-alpha.234

### Patch Changes

- [#72](https://github.com/rizom-ai/brains/pull/72) [`afa5cf4`](https://github.com/rizom-ai/brains/commit/afa5cf4cbdf75400b180d4bb89ed46dd4e6097cc) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Allow active Trusted principals to use the first-party CMS with principal-scoped reads, server-derived capabilities, policy-enforced writes, uploads, assists, and workspaces, authenticated actor attribution, and visibility-safe publication views while preserving Admin-only operational boundaries.

- Updated dependencies [[`afa5cf4`](https://github.com/rizom-ai/brains/commit/afa5cf4cbdf75400b180d4bb89ed46dd4e6097cc)]:
  - @brains/plugins@0.2.0-alpha.234
  - @brains/image@0.2.0-alpha.234
  - @brains/contracts@0.2.0-alpha.234
  - @brains/notification-contracts@0.2.0-alpha.234
  - @brains/site-composition@0.2.0-alpha.234
  - @brains/utils@0.2.0-alpha.234
  - @brains/recurring-checks@0.2.0-alpha.234
  - @brains/runtime-state@0.2.0-alpha.234
  - @brains/scheduler@0.2.0-alpha.234
  - @brains/templates@0.2.0-alpha.234

## 0.2.0-alpha.233

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.233
  - @brains/image@0.2.0-alpha.233
  - @brains/notification-contracts@0.2.0-alpha.233
  - @brains/site-composition@0.2.0-alpha.233
  - @brains/utils@0.2.0-alpha.233
  - @brains/plugins@0.2.0-alpha.233
  - @brains/recurring-checks@0.2.0-alpha.233
  - @brains/runtime-state@0.2.0-alpha.233
  - @brains/scheduler@0.2.0-alpha.233
  - @brains/templates@0.2.0-alpha.233

## 0.2.0-alpha.232

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.232
  - @brains/image@0.2.0-alpha.232
  - @brains/notification-contracts@0.2.0-alpha.232
  - @brains/site-composition@0.2.0-alpha.232
  - @brains/utils@0.2.0-alpha.232
  - @brains/plugins@0.2.0-alpha.232
  - @brains/recurring-checks@0.2.0-alpha.232
  - @brains/runtime-state@0.2.0-alpha.232
  - @brains/scheduler@0.2.0-alpha.232
  - @brains/templates@0.2.0-alpha.232

## 0.2.0-alpha.231

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.231
  - @brains/image@0.2.0-alpha.231
  - @brains/notification-contracts@0.2.0-alpha.231
  - @brains/site-composition@0.2.0-alpha.231
  - @brains/utils@0.2.0-alpha.231
  - @brains/plugins@0.2.0-alpha.231
  - @brains/recurring-checks@0.2.0-alpha.231
  - @brains/runtime-state@0.2.0-alpha.231
  - @brains/scheduler@0.2.0-alpha.231
  - @brains/templates@0.2.0-alpha.231

## 0.2.0-alpha.230

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.230
  - @brains/image@0.2.0-alpha.230
  - @brains/notification-contracts@0.2.0-alpha.230
  - @brains/site-composition@0.2.0-alpha.230
  - @brains/utils@0.2.0-alpha.230
  - @brains/plugins@0.2.0-alpha.230
  - @brains/recurring-checks@0.2.0-alpha.230
  - @brains/runtime-state@0.2.0-alpha.230
  - @brains/scheduler@0.2.0-alpha.230
  - @brains/templates@0.2.0-alpha.230

## 0.2.0-alpha.229

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.229
  - @brains/image@0.2.0-alpha.229
  - @brains/notification-contracts@0.2.0-alpha.229
  - @brains/site-composition@0.2.0-alpha.229
  - @brains/utils@0.2.0-alpha.229
  - @brains/plugins@0.2.0-alpha.229
  - @brains/recurring-checks@0.2.0-alpha.229
  - @brains/runtime-state@0.2.0-alpha.229
  - @brains/scheduler@0.2.0-alpha.229
  - @brains/templates@0.2.0-alpha.229

## 0.2.0-alpha.228

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.228
  - @brains/image@0.2.0-alpha.228
  - @brains/notification-contracts@0.2.0-alpha.228
  - @brains/site-composition@0.2.0-alpha.228
  - @brains/utils@0.2.0-alpha.228
  - @brains/plugins@0.2.0-alpha.228
  - @brains/recurring-checks@0.2.0-alpha.228
  - @brains/runtime-state@0.2.0-alpha.228
  - @brains/scheduler@0.2.0-alpha.228
  - @brains/templates@0.2.0-alpha.228

## 0.2.0-alpha.227

### Patch Changes

- [`500a6dc`](https://github.com/rizom-ai/brains/commit/500a6dc284a590e1e9bb6af9fa0995332eeb8c58) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Replace ambiguous flattened actor identifiers with a discriminated `ActorRef` model for authenticated users, opaque external identities, agents, and services. Require `ActorRef` through tool execution, MCP routing, AI call options, create interceptors, tool events, and job provenance; remove flattened `userId` and `canonicalId` tool-context fields rather than deprecating them. Jobs retain every requester as `requestedByActor` and project `requestedByUserId` only through the centralized authenticated-user policy. New messages and durable memory use the new model, while legacy persisted actor metadata is normalized at read boundaries.

- [`f7b3500`](https://github.com/rizom-ai/brains/commit/f7b350042c5bbcd6c5a43016d25e95e35ea3bfed) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Separate Admin authorization from Anchor ownership. Permission roles now use only `admin`, `trusted`, and `public`; a generated auth migration converts historical role rows and persists one person-or-collective brain Anchor. Principals expose `isAnchor` independently, personal Anchors must remain active Admins, collective brains can be run by any active Admin, and last-active-Admin protection stays atomic. Propagate both facets through authenticated and configured A2A, evaluation, chat, Discord, MCP, CLI, web-chat, action, tool, confirmation, and model-instruction contexts.

  Finish the standalone Admin console target model with an Anchor ownership card, Admin/Anchor member facets, profile and optional peer-brain sections, responsive roster/detail layouts, typed Anchor mutations, and a console-local TanStack Query cache with targeted mutation invalidation.

- [`500a6dc`](https://github.com/rizom-ai/brains/commit/500a6dc284a590e1e9bb6af9fa0995332eeb8c58) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add the Admin-only People section in the standalone Admin console and migrate browser authentication from legacy operator terminology to role-aware auth sessions. Existing session rows and legacy browser cookies remain compatible through an explicit, release-gated migration window. Legacy dashboard `needsOperator` registration inputs remain accepted and normalize to `needsAttention`.

- Updated dependencies [[`500a6dc`](https://github.com/rizom-ai/brains/commit/500a6dc284a590e1e9bb6af9fa0995332eeb8c58), [`f7b3500`](https://github.com/rizom-ai/brains/commit/f7b350042c5bbcd6c5a43016d25e95e35ea3bfed), [`500a6dc`](https://github.com/rizom-ai/brains/commit/500a6dc284a590e1e9bb6af9fa0995332eeb8c58), [`fa8e4eb`](https://github.com/rizom-ai/brains/commit/fa8e4eb3a237aaec54eeeb815f68e792d3a1715b), [`5c1bed1`](https://github.com/rizom-ai/brains/commit/5c1bed1134f92701f4ead9b25a6f432cd208ac29), [`20ac901`](https://github.com/rizom-ai/brains/commit/20ac901e319ef62b38bb291de8d026b9d8ae51d7)]:
  - @brains/contracts@0.2.0-alpha.227
  - @brains/plugins@0.2.0-alpha.227
  - @brains/templates@0.2.0-alpha.227
  - @brains/utils@0.2.0-alpha.227
  - @brains/image@0.2.0-alpha.227
  - @brains/recurring-checks@0.2.0-alpha.227
  - @brains/site-composition@0.2.0-alpha.227
  - @brains/notification-contracts@0.2.0-alpha.227
  - @brains/runtime-state@0.2.0-alpha.227
  - @brains/scheduler@0.2.0-alpha.227

## 0.2.0-alpha.226

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.226
  - @brains/image@0.2.0-alpha.226
  - @brains/notification-contracts@0.2.0-alpha.226
  - @brains/site-composition@0.2.0-alpha.226
  - @brains/utils@0.2.0-alpha.226
  - @brains/plugins@0.2.0-alpha.226
  - @brains/recurring-checks@0.2.0-alpha.226
  - @brains/runtime-state@0.2.0-alpha.226
  - @brains/scheduler@0.2.0-alpha.226
  - @brains/templates@0.2.0-alpha.226

## 0.2.0-alpha.225

### Patch Changes

- [`b0001fb`](https://github.com/rizom-ai/brains/commit/b0001fb102c030855586d92c4abef67004ae7987) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Move optional semantic profile kind selection into `brain.yaml`, derive a closed structural category through an app-scoped finalized registry, validate profile persistence with the selected kind schema, and publish the new `{ kind, category }` A2A and ATProto card contract.

- Updated dependencies [[`b0001fb`](https://github.com/rizom-ai/brains/commit/b0001fb102c030855586d92c4abef67004ae7987)]:
  - @brains/plugins@0.2.0-alpha.225
  - @brains/image@0.2.0-alpha.225
  - @brains/contracts@0.2.0-alpha.225
  - @brains/notification-contracts@0.2.0-alpha.225
  - @brains/site-composition@0.2.0-alpha.225
  - @brains/utils@0.2.0-alpha.225
  - @brains/recurring-checks@0.2.0-alpha.225
  - @brains/runtime-state@0.2.0-alpha.225
  - @brains/scheduler@0.2.0-alpha.225
  - @brains/templates@0.2.0-alpha.225

## 0.2.0-alpha.224

### Patch Changes

- Updated dependencies [[`b7c5df6`](https://github.com/rizom-ai/brains/commit/b7c5df61ebe0aa44f6b786695f16daa7ee151e61)]:
  - @brains/utils@0.2.0-alpha.224
  - @brains/contracts@0.2.0-alpha.224
  - @brains/image@0.2.0-alpha.224
  - @brains/notification-contracts@0.2.0-alpha.224
  - @brains/site-composition@0.2.0-alpha.224
  - @brains/plugins@0.2.0-alpha.224
  - @brains/recurring-checks@0.2.0-alpha.224
  - @brains/runtime-state@0.2.0-alpha.224
  - @brains/scheduler@0.2.0-alpha.224
  - @brains/templates@0.2.0-alpha.224

## 0.2.0-alpha.223

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.223
  - @brains/image@0.2.0-alpha.223
  - @brains/notification-contracts@0.2.0-alpha.223
  - @brains/site-composition@0.2.0-alpha.223
  - @brains/utils@0.2.0-alpha.223
  - @brains/plugins@0.2.0-alpha.223
  - @brains/recurring-checks@0.2.0-alpha.223
  - @brains/runtime-state@0.2.0-alpha.223
  - @brains/scheduler@0.2.0-alpha.223
  - @brains/templates@0.2.0-alpha.223

## 0.2.0-alpha.222

### Patch Changes

- Updated dependencies [[`4943d79`](https://github.com/rizom-ai/brains/commit/4943d79ecf4abefd4cf79a38a526e203ea32064a)]:
  - @brains/contracts@0.2.0-alpha.222
  - @brains/plugins@0.2.0-alpha.222
  - @brains/site-composition@0.2.0-alpha.222
  - @brains/templates@0.2.0-alpha.222
  - @brains/image@0.2.0-alpha.222
  - @brains/recurring-checks@0.2.0-alpha.222
  - @brains/notification-contracts@0.2.0-alpha.222
  - @brains/utils@0.2.0-alpha.222
  - @brains/runtime-state@0.2.0-alpha.222
  - @brains/scheduler@0.2.0-alpha.222

## 0.2.0-alpha.221

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.221
  - @brains/image@0.2.0-alpha.221
  - @brains/notification-contracts@0.2.0-alpha.221
  - @brains/site-composition@0.2.0-alpha.221
  - @brains/utils@0.2.0-alpha.221
  - @brains/plugins@0.2.0-alpha.221
  - @brains/recurring-checks@0.2.0-alpha.221
  - @brains/runtime-state@0.2.0-alpha.221
  - @brains/scheduler@0.2.0-alpha.221
  - @brains/templates@0.2.0-alpha.221

## 0.2.0-alpha.220

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.220
  - @brains/image@0.2.0-alpha.220
  - @brains/notification-contracts@0.2.0-alpha.220
  - @brains/site-composition@0.2.0-alpha.220
  - @brains/utils@0.2.0-alpha.220
  - @brains/plugins@0.2.0-alpha.220
  - @brains/recurring-checks@0.2.0-alpha.220
  - @brains/runtime-state@0.2.0-alpha.220
  - @brains/scheduler@0.2.0-alpha.220
  - @brains/templates@0.2.0-alpha.220

## 0.2.0-alpha.219

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.219
  - @brains/image@0.2.0-alpha.219
  - @brains/notification-contracts@0.2.0-alpha.219
  - @brains/site-composition@0.2.0-alpha.219
  - @brains/utils@0.2.0-alpha.219
  - @brains/plugins@0.2.0-alpha.219
  - @brains/recurring-checks@0.2.0-alpha.219
  - @brains/runtime-state@0.2.0-alpha.219
  - @brains/scheduler@0.2.0-alpha.219
  - @brains/templates@0.2.0-alpha.219

## 0.2.0-alpha.218

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.218
  - @brains/image@0.2.0-alpha.218
  - @brains/notification-contracts@0.2.0-alpha.218
  - @brains/site-composition@0.2.0-alpha.218
  - @brains/utils@0.2.0-alpha.218
  - @brains/plugins@0.2.0-alpha.218
  - @brains/recurring-checks@0.2.0-alpha.218
  - @brains/runtime-state@0.2.0-alpha.218
  - @brains/scheduler@0.2.0-alpha.218
  - @brains/templates@0.2.0-alpha.218

## 0.2.0-alpha.217

### Patch Changes

- Updated dependencies [[`b737ed9`](https://github.com/rizom-ai/brains/commit/b737ed9b37f0cd38b0e5387e2fb3795ca5eeec04)]:
  - @brains/plugins@0.2.0-alpha.217
  - @brains/contracts@0.2.0-alpha.217
  - @brains/image@0.2.0-alpha.217
  - @brains/notification-contracts@0.2.0-alpha.217
  - @brains/site-composition@0.2.0-alpha.217
  - @brains/utils@0.2.0-alpha.217
  - @brains/recurring-checks@0.2.0-alpha.217
  - @brains/runtime-state@0.2.0-alpha.217
  - @brains/scheduler@0.2.0-alpha.217
  - @brains/templates@0.2.0-alpha.217

## 0.2.0-alpha.216

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.216
  - @brains/image@0.2.0-alpha.216
  - @brains/notification-contracts@0.2.0-alpha.216
  - @brains/site-composition@0.2.0-alpha.216
  - @brains/utils@0.2.0-alpha.216
  - @brains/plugins@0.2.0-alpha.216
  - @brains/recurring-checks@0.2.0-alpha.216
  - @brains/runtime-state@0.2.0-alpha.216
  - @brains/scheduler@0.2.0-alpha.216
  - @brains/templates@0.2.0-alpha.216

## 0.2.0-alpha.215

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.215
  - @brains/image@0.2.0-alpha.215
  - @brains/notification-contracts@0.2.0-alpha.215
  - @brains/site-composition@0.2.0-alpha.215
  - @brains/utils@0.2.0-alpha.215
  - @brains/plugins@0.2.0-alpha.215
  - @brains/recurring-checks@0.2.0-alpha.215
  - @brains/runtime-state@0.2.0-alpha.215
  - @brains/scheduler@0.2.0-alpha.215
  - @brains/templates@0.2.0-alpha.215

## 0.2.0-alpha.214

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.214
  - @brains/image@0.2.0-alpha.214
  - @brains/notification-contracts@0.2.0-alpha.214
  - @brains/site-composition@0.2.0-alpha.214
  - @brains/utils@0.2.0-alpha.214
  - @brains/plugins@0.2.0-alpha.214
  - @brains/recurring-checks@0.2.0-alpha.214
  - @brains/runtime-state@0.2.0-alpha.214
  - @brains/scheduler@0.2.0-alpha.214
  - @brains/templates@0.2.0-alpha.214

## 0.2.0-alpha.213

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.213
  - @brains/image@0.2.0-alpha.213
  - @brains/notification-contracts@0.2.0-alpha.213
  - @brains/site-composition@0.2.0-alpha.213
  - @brains/utils@0.2.0-alpha.213
  - @brains/plugins@0.2.0-alpha.213
  - @brains/recurring-checks@0.2.0-alpha.213
  - @brains/runtime-state@0.2.0-alpha.213
  - @brains/scheduler@0.2.0-alpha.213
  - @brains/templates@0.2.0-alpha.213

## 0.2.0-alpha.212

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.212
  - @brains/image@0.2.0-alpha.212
  - @brains/notification-contracts@0.2.0-alpha.212
  - @brains/site-composition@0.2.0-alpha.212
  - @brains/utils@0.2.0-alpha.212
  - @brains/plugins@0.2.0-alpha.212
  - @brains/recurring-checks@0.2.0-alpha.212
  - @brains/runtime-state@0.2.0-alpha.212
  - @brains/scheduler@0.2.0-alpha.212
  - @brains/templates@0.2.0-alpha.212

## 0.2.0-alpha.211

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.211
  - @brains/image@0.2.0-alpha.211
  - @brains/notification-contracts@0.2.0-alpha.211
  - @brains/site-composition@0.2.0-alpha.211
  - @brains/utils@0.2.0-alpha.211
  - @brains/plugins@0.2.0-alpha.211
  - @brains/recurring-checks@0.2.0-alpha.211
  - @brains/runtime-state@0.2.0-alpha.211
  - @brains/scheduler@0.2.0-alpha.211
  - @brains/templates@0.2.0-alpha.211

## 0.2.0-alpha.210

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.210
  - @brains/image@0.2.0-alpha.210
  - @brains/notification-contracts@0.2.0-alpha.210
  - @brains/site-composition@0.2.0-alpha.210
  - @brains/utils@0.2.0-alpha.210
  - @brains/plugins@0.2.0-alpha.210
  - @brains/recurring-checks@0.2.0-alpha.210
  - @brains/runtime-state@0.2.0-alpha.210
  - @brains/scheduler@0.2.0-alpha.210
  - @brains/templates@0.2.0-alpha.210

## 0.2.0-alpha.209

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.209
  - @brains/image@0.2.0-alpha.209
  - @brains/notification-contracts@0.2.0-alpha.209
  - @brains/site-composition@0.2.0-alpha.209
  - @brains/utils@0.2.0-alpha.209
  - @brains/plugins@0.2.0-alpha.209
  - @brains/recurring-checks@0.2.0-alpha.209
  - @brains/runtime-state@0.2.0-alpha.209
  - @brains/scheduler@0.2.0-alpha.209
  - @brains/templates@0.2.0-alpha.209

## 0.2.0-alpha.208

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.208
  - @brains/image@0.2.0-alpha.208
  - @brains/notification-contracts@0.2.0-alpha.208
  - @brains/site-composition@0.2.0-alpha.208
  - @brains/utils@0.2.0-alpha.208
  - @brains/plugins@0.2.0-alpha.208
  - @brains/recurring-checks@0.2.0-alpha.208
  - @brains/runtime-state@0.2.0-alpha.208
  - @brains/scheduler@0.2.0-alpha.208
  - @brains/templates@0.2.0-alpha.208

## 0.2.0-alpha.207

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.207
  - @brains/image@0.2.0-alpha.207
  - @brains/notification-contracts@0.2.0-alpha.207
  - @brains/site-composition@0.2.0-alpha.207
  - @brains/utils@0.2.0-alpha.207
  - @brains/plugins@0.2.0-alpha.207
  - @brains/recurring-checks@0.2.0-alpha.207
  - @brains/runtime-state@0.2.0-alpha.207
  - @brains/scheduler@0.2.0-alpha.207
  - @brains/templates@0.2.0-alpha.207

## 0.2.0-alpha.206

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.206
  - @brains/image@0.2.0-alpha.206
  - @brains/notification-contracts@0.2.0-alpha.206
  - @brains/site-composition@0.2.0-alpha.206
  - @brains/utils@0.2.0-alpha.206
  - @brains/plugins@0.2.0-alpha.206
  - @brains/recurring-checks@0.2.0-alpha.206
  - @brains/runtime-state@0.2.0-alpha.206
  - @brains/scheduler@0.2.0-alpha.206
  - @brains/templates@0.2.0-alpha.206

## 0.2.0-alpha.205

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.205
  - @brains/image@0.2.0-alpha.205
  - @brains/notification-contracts@0.2.0-alpha.205
  - @brains/site-composition@0.2.0-alpha.205
  - @brains/utils@0.2.0-alpha.205
  - @brains/plugins@0.2.0-alpha.205
  - @brains/recurring-checks@0.2.0-alpha.205
  - @brains/runtime-state@0.2.0-alpha.205
  - @brains/scheduler@0.2.0-alpha.205
  - @brains/templates@0.2.0-alpha.205

## 0.2.0-alpha.204

### Patch Changes

- Updated dependencies [[`998a786`](https://github.com/rizom-ai/brains/commit/998a78694a06c7796fefcca09e258cc90eb62ce9)]:
  - @brains/plugins@0.2.0-alpha.204
  - @brains/contracts@0.2.0-alpha.204
  - @brains/image@0.2.0-alpha.204
  - @brains/notification-contracts@0.2.0-alpha.204
  - @brains/site-composition@0.2.0-alpha.204
  - @brains/utils@0.2.0-alpha.204
  - @brains/recurring-checks@0.2.0-alpha.204
  - @brains/runtime-state@0.2.0-alpha.204
  - @brains/scheduler@0.2.0-alpha.204
  - @brains/templates@0.2.0-alpha.204

## 0.2.0-alpha.203

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.203
  - @brains/contracts@0.2.0-alpha.203
  - @brains/image@0.2.0-alpha.203
  - @brains/notification-contracts@0.2.0-alpha.203
  - @brains/site-composition@0.2.0-alpha.203
  - @brains/utils@0.2.0-alpha.203
  - @brains/recurring-checks@0.2.0-alpha.203
  - @brains/runtime-state@0.2.0-alpha.203
  - @brains/scheduler@0.2.0-alpha.203
  - @brains/templates@0.2.0-alpha.203

## 0.2.0-alpha.202

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.202
  - @brains/image@0.2.0-alpha.202
  - @brains/notification-contracts@0.2.0-alpha.202
  - @brains/site-composition@0.2.0-alpha.202
  - @brains/utils@0.2.0-alpha.202
  - @brains/plugins@0.2.0-alpha.202
  - @brains/recurring-checks@0.2.0-alpha.202
  - @brains/runtime-state@0.2.0-alpha.202
  - @brains/scheduler@0.2.0-alpha.202
  - @brains/templates@0.2.0-alpha.202

## 0.2.0-alpha.201

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.201
  - @brains/image@0.2.0-alpha.201
  - @brains/notification-contracts@0.2.0-alpha.201
  - @brains/site-composition@0.2.0-alpha.201
  - @brains/utils@0.2.0-alpha.201
  - @brains/plugins@0.2.0-alpha.201
  - @brains/recurring-checks@0.2.0-alpha.201
  - @brains/runtime-state@0.2.0-alpha.201
  - @brains/scheduler@0.2.0-alpha.201
  - @brains/templates@0.2.0-alpha.201

## 0.2.0-alpha.200

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.200
  - @brains/image@0.2.0-alpha.200
  - @brains/notification-contracts@0.2.0-alpha.200
  - @brains/site-composition@0.2.0-alpha.200
  - @brains/utils@0.2.0-alpha.200
  - @brains/plugins@0.2.0-alpha.200
  - @brains/recurring-checks@0.2.0-alpha.200
  - @brains/runtime-state@0.2.0-alpha.200
  - @brains/scheduler@0.2.0-alpha.200
  - @brains/templates@0.2.0-alpha.200

## 0.2.0-alpha.199

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.199
  - @brains/image@0.2.0-alpha.199
  - @brains/notification-contracts@0.2.0-alpha.199
  - @brains/site-composition@0.2.0-alpha.199
  - @brains/utils@0.2.0-alpha.199
  - @brains/plugins@0.2.0-alpha.199
  - @brains/recurring-checks@0.2.0-alpha.199
  - @brains/runtime-state@0.2.0-alpha.199
  - @brains/scheduler@0.2.0-alpha.199
  - @brains/templates@0.2.0-alpha.199

## 0.2.0-alpha.198

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.198
  - @brains/image@0.2.0-alpha.198
  - @brains/notification-contracts@0.2.0-alpha.198
  - @brains/site-composition@0.2.0-alpha.198
  - @brains/utils@0.2.0-alpha.198
  - @brains/plugins@0.2.0-alpha.198
  - @brains/recurring-checks@0.2.0-alpha.198
  - @brains/runtime-state@0.2.0-alpha.198
  - @brains/scheduler@0.2.0-alpha.198
  - @brains/templates@0.2.0-alpha.198

## 0.2.0-alpha.197

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.197
  - @brains/image@0.2.0-alpha.197
  - @brains/notification-contracts@0.2.0-alpha.197
  - @brains/site-composition@0.2.0-alpha.197
  - @brains/utils@0.2.0-alpha.197
  - @brains/plugins@0.2.0-alpha.197
  - @brains/recurring-checks@0.2.0-alpha.197
  - @brains/runtime-state@0.2.0-alpha.197
  - @brains/scheduler@0.2.0-alpha.197
  - @brains/templates@0.2.0-alpha.197

## 0.2.0-alpha.196

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.196
  - @brains/image@0.2.0-alpha.196
  - @brains/notification-contracts@0.2.0-alpha.196
  - @brains/site-composition@0.2.0-alpha.196
  - @brains/utils@0.2.0-alpha.196
  - @brains/plugins@0.2.0-alpha.196
  - @brains/recurring-checks@0.2.0-alpha.196
  - @brains/runtime-state@0.2.0-alpha.196
  - @brains/scheduler@0.2.0-alpha.196
  - @brains/templates@0.2.0-alpha.196

## 0.2.0-alpha.195

### Patch Changes

- [`1ece871`](https://github.com/rizom-ai/brains/commit/1ece871c78c950ff91033cb62e34fe89987cfd2c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Make shell, daemon, worker, plugin, recurring-check, Discord-handler, site-rebuild, and conversation teardown transitions joinable and terminal; stop active agent work before plugin teardown; and prevent queued work from entering after shutdown.

- Updated dependencies [[`1ece871`](https://github.com/rizom-ai/brains/commit/1ece871c78c950ff91033cb62e34fe89987cfd2c)]:
  - @brains/plugins@0.2.0-alpha.195
  - @brains/recurring-checks@0.2.0-alpha.195
  - @brains/image@0.2.0-alpha.195
  - @brains/contracts@0.2.0-alpha.195
  - @brains/notification-contracts@0.2.0-alpha.195
  - @brains/site-composition@0.2.0-alpha.195
  - @brains/utils@0.2.0-alpha.195
  - @brains/runtime-state@0.2.0-alpha.195
  - @brains/scheduler@0.2.0-alpha.195
  - @brains/templates@0.2.0-alpha.195

## 0.2.0-alpha.194

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.194
  - @brains/image@0.2.0-alpha.194
  - @brains/notification-contracts@0.2.0-alpha.194
  - @brains/site-composition@0.2.0-alpha.194
  - @brains/utils@0.2.0-alpha.194
  - @brains/plugins@0.2.0-alpha.194
  - @brains/recurring-checks@0.2.0-alpha.194
  - @brains/runtime-state@0.2.0-alpha.194
  - @brains/scheduler@0.2.0-alpha.194
  - @brains/templates@0.2.0-alpha.194

## 0.2.0-alpha.193

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.193
  - @brains/image@0.2.0-alpha.193
  - @brains/notification-contracts@0.2.0-alpha.193
  - @brains/site-composition@0.2.0-alpha.193
  - @brains/utils@0.2.0-alpha.193
  - @brains/plugins@0.2.0-alpha.193
  - @brains/recurring-checks@0.2.0-alpha.193
  - @brains/runtime-state@0.2.0-alpha.193
  - @brains/scheduler@0.2.0-alpha.193
  - @brains/templates@0.2.0-alpha.193

## 0.2.0-alpha.192

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.192
  - @brains/image@0.2.0-alpha.192
  - @brains/notification-contracts@0.2.0-alpha.192
  - @brains/site-composition@0.2.0-alpha.192
  - @brains/utils@0.2.0-alpha.192
  - @brains/plugins@0.2.0-alpha.192
  - @brains/recurring-checks@0.2.0-alpha.192
  - @brains/runtime-state@0.2.0-alpha.192
  - @brains/scheduler@0.2.0-alpha.192
  - @brains/templates@0.2.0-alpha.192

## 0.2.0-alpha.191

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.191
  - @brains/image@0.2.0-alpha.191
  - @brains/notification-contracts@0.2.0-alpha.191
  - @brains/site-composition@0.2.0-alpha.191
  - @brains/utils@0.2.0-alpha.191
  - @brains/plugins@0.2.0-alpha.191
  - @brains/recurring-checks@0.2.0-alpha.191
  - @brains/runtime-state@0.2.0-alpha.191
  - @brains/scheduler@0.2.0-alpha.191
  - @brains/templates@0.2.0-alpha.191

## 0.2.0-alpha.190

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.190
  - @brains/image@0.2.0-alpha.190
  - @brains/notification-contracts@0.2.0-alpha.190
  - @brains/site-composition@0.2.0-alpha.190
  - @brains/utils@0.2.0-alpha.190
  - @brains/plugins@0.2.0-alpha.190
  - @brains/recurring-checks@0.2.0-alpha.190
  - @brains/runtime-state@0.2.0-alpha.190
  - @brains/scheduler@0.2.0-alpha.190
  - @brains/templates@0.2.0-alpha.190

## 0.2.0-alpha.189

### Patch Changes

- [`903c814`](https://github.com/rizom-ai/brains/commit/903c81480367046ac4a41fb64dc9a84f72e13435) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Keep edited-upload routing concise while preserving updates, distinguish failed pre-job requests from active jobs, and clarify agent and case-study tool selection.

- Updated dependencies [[`5294aec`](https://github.com/rizom-ai/brains/commit/5294aec7eab3b98ddfa68fc3aadc4b966355740e)]:
  - @brains/plugins@0.2.0-alpha.189
  - @brains/contracts@0.2.0-alpha.189
  - @brains/image@0.2.0-alpha.189
  - @brains/notification-contracts@0.2.0-alpha.189
  - @brains/site-composition@0.2.0-alpha.189
  - @brains/utils@0.2.0-alpha.189
  - @brains/recurring-checks@0.2.0-alpha.189
  - @brains/runtime-state@0.2.0-alpha.189
  - @brains/scheduler@0.2.0-alpha.189
  - @brains/templates@0.2.0-alpha.189

## 0.2.0-alpha.188

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.188
  - @brains/image@0.2.0-alpha.188
  - @brains/notification-contracts@0.2.0-alpha.188
  - @brains/site-composition@0.2.0-alpha.188
  - @brains/utils@0.2.0-alpha.188
  - @brains/plugins@0.2.0-alpha.188
  - @brains/recurring-checks@0.2.0-alpha.188
  - @brains/runtime-state@0.2.0-alpha.188
  - @brains/scheduler@0.2.0-alpha.188
  - @brains/templates@0.2.0-alpha.188

## 0.2.0-alpha.187

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.187
  - @brains/image@0.2.0-alpha.187
  - @brains/notification-contracts@0.2.0-alpha.187
  - @brains/site-composition@0.2.0-alpha.187
  - @brains/utils@0.2.0-alpha.187
  - @brains/plugins@0.2.0-alpha.187
  - @brains/recurring-checks@0.2.0-alpha.187
  - @brains/runtime-state@0.2.0-alpha.187
  - @brains/scheduler@0.2.0-alpha.187
  - @brains/templates@0.2.0-alpha.187

## 0.2.0-alpha.186

### Patch Changes

- [`143788b`](https://github.com/rizom-ai/brains/commit/143788beb9544649f3d1bac16bcea605c36cd94a) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Preserve user edits made while markdown uploads are still importing, and guide Rover to update the imported note instead of creating duplicate copies.

- Updated dependencies [[`45c57a1`](https://github.com/rizom-ai/brains/commit/45c57a1330e11fb79ea376a82924c9f02e4a84d4), [`143788b`](https://github.com/rizom-ai/brains/commit/143788beb9544649f3d1bac16bcea605c36cd94a)]:
  - @brains/plugins@0.2.0-alpha.186
  - @brains/image@0.2.0-alpha.186
  - @brains/contracts@0.2.0-alpha.186
  - @brains/notification-contracts@0.2.0-alpha.186
  - @brains/site-composition@0.2.0-alpha.186
  - @brains/utils@0.2.0-alpha.186
  - @brains/recurring-checks@0.2.0-alpha.186
  - @brains/runtime-state@0.2.0-alpha.186
  - @brains/scheduler@0.2.0-alpha.186
  - @brains/templates@0.2.0-alpha.186

## 0.2.0-alpha.185

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.185
  - @brains/image@0.2.0-alpha.185
  - @brains/notification-contracts@0.2.0-alpha.185
  - @brains/site-composition@0.2.0-alpha.185
  - @brains/utils@0.2.0-alpha.185
  - @brains/plugins@0.2.0-alpha.185
  - @brains/recurring-checks@0.2.0-alpha.185
  - @brains/runtime-state@0.2.0-alpha.185
  - @brains/scheduler@0.2.0-alpha.185
  - @brains/templates@0.2.0-alpha.185

## 0.2.0-alpha.184

### Patch Changes

- Updated dependencies [[`14cab1b`](https://github.com/rizom-ai/brains/commit/14cab1b4de0e2498129d0e00a6fe2df1d5bdfc5e)]:
  - @brains/site-composition@0.2.0-alpha.184
  - @brains/plugins@0.2.0-alpha.184
  - @brains/contracts@0.2.0-alpha.184
  - @brains/image@0.2.0-alpha.184
  - @brains/notification-contracts@0.2.0-alpha.184
  - @brains/utils@0.2.0-alpha.184
  - @brains/recurring-checks@0.2.0-alpha.184
  - @brains/runtime-state@0.2.0-alpha.184
  - @brains/scheduler@0.2.0-alpha.184
  - @brains/templates@0.2.0-alpha.184

## 0.2.0-alpha.183

### Patch Changes

- [`197cc09`](https://github.com/rizom-ai/brains/commit/197cc0988a47f80e3e21b5f4adf034003ea3527e) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Roll back recurring-check daemon/job registrations and entity embedding handlers when shell construction fails, while preserving normal shutdown order and exact-once cleanup.

- Updated dependencies [[`0383fc3`](https://github.com/rizom-ai/brains/commit/0383fc3f425465eb148a2c87dbff7c18ff777aa5), [`197cc09`](https://github.com/rizom-ai/brains/commit/197cc0988a47f80e3e21b5f4adf034003ea3527e)]:
  - @brains/recurring-checks@0.2.0-alpha.183
  - @brains/plugins@0.2.0-alpha.183
  - @brains/image@0.2.0-alpha.183
  - @brains/contracts@0.2.0-alpha.183
  - @brains/notification-contracts@0.2.0-alpha.183
  - @brains/site-composition@0.2.0-alpha.183
  - @brains/utils@0.2.0-alpha.183
  - @brains/runtime-state@0.2.0-alpha.183
  - @brains/scheduler@0.2.0-alpha.183
  - @brains/templates@0.2.0-alpha.183

## 0.2.0-alpha.182

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.182
  - @brains/image@0.2.0-alpha.182
  - @brains/notification-contracts@0.2.0-alpha.182
  - @brains/site-composition@0.2.0-alpha.182
  - @brains/utils@0.2.0-alpha.182
  - @brains/plugins@0.2.0-alpha.182
  - @brains/recurring-checks@0.2.0-alpha.182
  - @brains/runtime-state@0.2.0-alpha.182
  - @brains/scheduler@0.2.0-alpha.182
  - @brains/templates@0.2.0-alpha.182

## 0.2.0-alpha.181

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.181
  - @brains/image@0.2.0-alpha.181
  - @brains/notification-contracts@0.2.0-alpha.181
  - @brains/site-composition@0.2.0-alpha.181
  - @brains/utils@0.2.0-alpha.181
  - @brains/plugins@0.2.0-alpha.181
  - @brains/recurring-checks@0.2.0-alpha.181
  - @brains/runtime-state@0.2.0-alpha.181
  - @brains/scheduler@0.2.0-alpha.181
  - @brains/templates@0.2.0-alpha.181

## 0.2.0-alpha.180

### Patch Changes

- [`2499c50`](https://github.com/rizom-ai/brains/commit/2499c5055fa73b7bce87207a7e9db6fe4c52c4c3) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Own conversation-service database acquisition and release through a private package Effect Layer composed by the shell lifecycle.

- [`3a7bb4a`](https://github.com/rizom-ai/brains/commit/3a7bb4a6bce7789d4bf82e151aee1e35c66ac184) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Own entity-service acquisition and both entity databases through a private package Effect Layer, with transactional construction cleanup and original shell acquisition errors preserved.

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.180
  - @brains/image@0.2.0-alpha.180
  - @brains/contracts@0.2.0-alpha.180
  - @brains/notification-contracts@0.2.0-alpha.180
  - @brains/site-composition@0.2.0-alpha.180
  - @brains/utils@0.2.0-alpha.180
  - @brains/recurring-checks@0.2.0-alpha.180
  - @brains/runtime-state@0.2.0-alpha.180
  - @brains/scheduler@0.2.0-alpha.180
  - @brains/templates@0.2.0-alpha.180

## 0.2.0-alpha.179

### Patch Changes

- [`31866d8`](https://github.com/rizom-ai/brains/commit/31866d8598f83241217b9281419f36b67e9c1970) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Construct each shell from fresh service and initializer instances without resetting process-global singletons, honor entity service/registry overrides, and keep site-builder profile access bound to its owning shell.

- [`fed9280`](https://github.com/rizom-ai/brains/commit/fed9280ea2dac1bb8e5b6f087bb6bfb70b91f4a9) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Own runtime-state database acquisition and release through a private package Effect Layer composed by the shell lifecycle.

- Updated dependencies [[`fed9280`](https://github.com/rizom-ai/brains/commit/fed9280ea2dac1bb8e5b6f087bb6bfb70b91f4a9)]:
  - @brains/runtime-state@0.2.0-alpha.179
  - @brains/image@0.2.0-alpha.179
  - @brains/plugins@0.2.0-alpha.179
  - @brains/contracts@0.2.0-alpha.179
  - @brains/site-composition@0.2.0-alpha.179
  - @brains/utils@0.2.0-alpha.179
  - @brains/templates@0.2.0-alpha.179

## 0.2.0-alpha.178

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.178
  - @brains/effect-runtime@0.2.0-alpha.178
  - @brains/image@0.2.0-alpha.178
  - @brains/site-composition@0.2.0-alpha.178
  - @brains/utils@0.2.0-alpha.178
  - @brains/plugins@0.2.0-alpha.178
  - @brains/runtime-state@0.2.0-alpha.178
  - @brains/templates@0.2.0-alpha.178

## 0.2.0-alpha.177

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.177
  - @brains/effect-runtime@0.2.0-alpha.177
  - @brains/image@0.2.0-alpha.177
  - @brains/site-composition@0.2.0-alpha.177
  - @brains/utils@0.2.0-alpha.177
  - @brains/plugins@0.2.0-alpha.177
  - @brains/runtime-state@0.2.0-alpha.177
  - @brains/templates@0.2.0-alpha.177

## 0.2.0-alpha.176

### Patch Changes

- Updated dependencies [[`de494c9`](https://github.com/rizom-ai/brains/commit/de494c964bef7a85e4f6c88f17577d56fc1bc6fb)]:
  - @brains/plugins@0.2.0-alpha.176
  - @brains/contracts@0.2.0-alpha.176
  - @brains/effect-runtime@0.2.0-alpha.176
  - @brains/image@0.2.0-alpha.176
  - @brains/site-composition@0.2.0-alpha.176
  - @brains/utils@0.2.0-alpha.176
  - @brains/runtime-state@0.2.0-alpha.176
  - @brains/templates@0.2.0-alpha.176

## 0.2.0-alpha.175

### Patch Changes

- [#57](https://github.com/rizom-ai/brains/pull/57) [`b148151`](https://github.com/rizom-ai/brains/commit/b148151a76a1e7cab2030f0a9916375de40b74d1) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Move the internal job-service tags and scoped Layers into an `@brains/job-queue/effect` surface so shell packages can compose queue and runtime ownership across package boundaries without exposing Effect through public runtime APIs.

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.175
  - @brains/image@0.2.0-alpha.175
  - @brains/contracts@0.2.0-alpha.175
  - @brains/effect-runtime@0.2.0-alpha.175
  - @brains/site-composition@0.2.0-alpha.175
  - @brains/utils@0.2.0-alpha.175
  - @brains/runtime-state@0.2.0-alpha.175
  - @brains/templates@0.2.0-alpha.175

## 0.2.0-alpha.174

### Patch Changes

- Updated dependencies []:
  - @brains/image@0.2.0-alpha.174
  - @brains/plugins@0.2.0-alpha.174
  - @brains/contracts@0.2.0-alpha.174
  - @brains/effect-runtime@0.2.0-alpha.174
  - @brains/site-composition@0.2.0-alpha.174
  - @brains/utils@0.2.0-alpha.174
  - @brains/runtime-state@0.2.0-alpha.174
  - @brains/templates@0.2.0-alpha.174

## 0.2.0-alpha.173

### Patch Changes

- [#56](https://github.com/rizom-ai/brains/pull/56) [`8427031`](https://github.com/rizom-ai/brains/commit/84270311c343964449d96c4cd60e4066daac4aef) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Harden shell lifecycle ownership with a centralized Effect boundary, scoped job-service layers, supervised fibers, deterministic schedules, transactional startup rollback, terminal plugin teardown, graceful job draining, daemon rollback, and end-to-end `AbortSignal` cancellation for AI requests and agent turns. Build public package subpaths with shared chunks to avoid duplicating their runtime code.

- Updated dependencies [[`8427031`](https://github.com/rizom-ai/brains/commit/84270311c343964449d96c4cd60e4066daac4aef)]:
  - @brains/effect-runtime@0.2.0-alpha.173
  - @brains/plugins@0.2.0-alpha.173
  - @brains/runtime-state@0.2.0-alpha.173
  - @brains/image@0.2.0-alpha.173
  - @brains/contracts@0.2.0-alpha.173
  - @brains/site-composition@0.2.0-alpha.173
  - @brains/utils@0.2.0-alpha.173
  - @brains/templates@0.2.0-alpha.173

## 0.2.0-alpha.172

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.172
  - @brains/image@0.2.0-alpha.172
  - @brains/site-composition@0.2.0-alpha.172
  - @brains/utils@0.2.0-alpha.172
  - @brains/plugins@0.2.0-alpha.172
  - @brains/runtime-state@0.2.0-alpha.172
  - @brains/templates@0.2.0-alpha.172

## 0.2.0-alpha.171

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.171
  - @brains/image@0.2.0-alpha.171
  - @brains/site-composition@0.2.0-alpha.171
  - @brains/utils@0.2.0-alpha.171
  - @brains/plugins@0.2.0-alpha.171
  - @brains/runtime-state@0.2.0-alpha.171
  - @brains/templates@0.2.0-alpha.171

## 0.2.0-alpha.170

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.170
  - @brains/image@0.2.0-alpha.170
  - @brains/site-composition@0.2.0-alpha.170
  - @brains/utils@0.2.0-alpha.170
  - @brains/plugins@0.2.0-alpha.170
  - @brains/runtime-state@0.2.0-alpha.170
  - @brains/templates@0.2.0-alpha.170

## 0.2.0-alpha.169

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.169
  - @brains/image@0.2.0-alpha.169
  - @brains/site-composition@0.2.0-alpha.169
  - @brains/utils@0.2.0-alpha.169
  - @brains/plugins@0.2.0-alpha.169
  - @brains/runtime-state@0.2.0-alpha.169
  - @brains/templates@0.2.0-alpha.169

## 0.2.0-alpha.168

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.168
  - @brains/image@0.2.0-alpha.168
  - @brains/site-composition@0.2.0-alpha.168
  - @brains/utils@0.2.0-alpha.168
  - @brains/plugins@0.2.0-alpha.168
  - @brains/runtime-state@0.2.0-alpha.168
  - @brains/templates@0.2.0-alpha.168

## 0.2.0-alpha.167

### Patch Changes

- Updated dependencies [[`eba956f`](https://github.com/rizom-ai/brains/commit/eba956f9894d549e47c6ebe5d478bae0887a2990)]:
  - @brains/templates@0.2.0-alpha.167
  - @brains/site-composition@0.2.0-alpha.167
  - @brains/plugins@0.2.0-alpha.167
  - @brains/image@0.2.0-alpha.167
  - @brains/contracts@0.2.0-alpha.167
  - @brains/utils@0.2.0-alpha.167
  - @brains/runtime-state@0.2.0-alpha.167

## 0.2.0-alpha.166

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.166
  - @brains/image@0.2.0-alpha.166
  - @brains/site-composition@0.2.0-alpha.166
  - @brains/utils@0.2.0-alpha.166
  - @brains/plugins@0.2.0-alpha.166
  - @brains/runtime-state@0.2.0-alpha.166
  - @brains/templates@0.2.0-alpha.166

## 0.2.0-alpha.165

### Patch Changes

- Updated dependencies [[`6484d4b`](https://github.com/rizom-ai/brains/commit/6484d4b8dc4bc2182370ddfff3e0b8594aee2b33)]:
  - @brains/templates@0.2.0-alpha.165
  - @brains/site-composition@0.2.0-alpha.165
  - @brains/plugins@0.2.0-alpha.165
  - @brains/image@0.2.0-alpha.165
  - @brains/contracts@0.2.0-alpha.165
  - @brains/utils@0.2.0-alpha.165
  - @brains/runtime-state@0.2.0-alpha.165

## 0.2.0-alpha.164

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.164
  - @brains/image@0.2.0-alpha.164
  - @brains/site-composition@0.2.0-alpha.164
  - @brains/utils@0.2.0-alpha.164
  - @brains/plugins@0.2.0-alpha.164
  - @brains/runtime-state@0.2.0-alpha.164
  - @brains/templates@0.2.0-alpha.164

## 0.2.0-alpha.163

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.163
  - @brains/image@0.2.0-alpha.163
  - @brains/site-composition@0.2.0-alpha.163
  - @brains/utils@0.2.0-alpha.163
  - @brains/plugins@0.2.0-alpha.163
  - @brains/runtime-state@0.2.0-alpha.163
  - @brains/templates@0.2.0-alpha.163

## 0.2.0-alpha.162

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.162
  - @brains/image@0.2.0-alpha.162
  - @brains/site-composition@0.2.0-alpha.162
  - @brains/utils@0.2.0-alpha.162
  - @brains/plugins@0.2.0-alpha.162
  - @brains/runtime-state@0.2.0-alpha.162
  - @brains/templates@0.2.0-alpha.162

## 0.2.0-alpha.161

### Patch Changes

- Updated dependencies [[`61c6862`](https://github.com/rizom-ai/brains/commit/61c68624c0ae21f9d00d307db02ce5a1439d2765)]:
  - @brains/plugins@0.2.0-alpha.161
  - @brains/image@0.2.0-alpha.161
  - @brains/contracts@0.2.0-alpha.161
  - @brains/site-composition@0.2.0-alpha.161
  - @brains/utils@0.2.0-alpha.161
  - @brains/runtime-state@0.2.0-alpha.161
  - @brains/templates@0.2.0-alpha.161

## 0.2.0-alpha.160

### Patch Changes

- Updated dependencies []:
  - @brains/site-composition@0.2.0-alpha.160
  - @brains/plugins@0.2.0-alpha.160
  - @brains/contracts@0.2.0-alpha.160
  - @brains/image@0.2.0-alpha.160
  - @brains/utils@0.2.0-alpha.160
  - @brains/runtime-state@0.2.0-alpha.160
  - @brains/templates@0.2.0-alpha.160

## 0.2.0-alpha.159

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.159
  - @brains/image@0.2.0-alpha.159
  - @brains/site-composition@0.2.0-alpha.159
  - @brains/utils@0.2.0-alpha.159
  - @brains/plugins@0.2.0-alpha.159
  - @brains/runtime-state@0.2.0-alpha.159
  - @brains/templates@0.2.0-alpha.159

## 0.2.0-alpha.158

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.158
  - @brains/image@0.2.0-alpha.158
  - @brains/site-composition@0.2.0-alpha.158
  - @brains/utils@0.2.0-alpha.158
  - @brains/plugins@0.2.0-alpha.158
  - @brains/runtime-state@0.2.0-alpha.158
  - @brains/templates@0.2.0-alpha.158

## 0.2.0-alpha.157

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.157
  - @brains/image@0.2.0-alpha.157
  - @brains/site-composition@0.2.0-alpha.157
  - @brains/utils@0.2.0-alpha.157
  - @brains/plugins@0.2.0-alpha.157
  - @brains/runtime-state@0.2.0-alpha.157
  - @brains/templates@0.2.0-alpha.157

## 0.2.0-alpha.156

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.156
  - @brains/image@0.2.0-alpha.156
  - @brains/site-composition@0.2.0-alpha.156
  - @brains/utils@0.2.0-alpha.156
  - @brains/plugins@0.2.0-alpha.156
  - @brains/runtime-state@0.2.0-alpha.156
  - @brains/templates@0.2.0-alpha.156

## 0.2.0-alpha.155

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.155
  - @brains/image@0.2.0-alpha.155
  - @brains/contracts@0.2.0-alpha.155
  - @brains/site-composition@0.2.0-alpha.155
  - @brains/utils@0.2.0-alpha.155
  - @brains/runtime-state@0.2.0-alpha.155
  - @brains/templates@0.2.0-alpha.155

## 0.2.0-alpha.154

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.154
  - @brains/image@0.2.0-alpha.154
  - @brains/site-composition@0.2.0-alpha.154
  - @brains/utils@0.2.0-alpha.154
  - @brains/plugins@0.2.0-alpha.154
  - @brains/runtime-state@0.2.0-alpha.154
  - @brains/templates@0.2.0-alpha.154

## 0.2.0-alpha.153

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.153
  - @brains/image@0.2.0-alpha.153
  - @brains/site-composition@0.2.0-alpha.153
  - @brains/utils@0.2.0-alpha.153
  - @brains/plugins@0.2.0-alpha.153
  - @brains/runtime-state@0.2.0-alpha.153
  - @brains/templates@0.2.0-alpha.153

## 0.2.0-alpha.152

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.152
  - @brains/image@0.2.0-alpha.152
  - @brains/site-composition@0.2.0-alpha.152
  - @brains/utils@0.2.0-alpha.152
  - @brains/plugins@0.2.0-alpha.152
  - @brains/runtime-state@0.2.0-alpha.152
  - @brains/templates@0.2.0-alpha.152

## 0.2.0-alpha.151

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.151
  - @brains/image@0.2.0-alpha.151
  - @brains/site-composition@0.2.0-alpha.151
  - @brains/utils@0.2.0-alpha.151
  - @brains/plugins@0.2.0-alpha.151
  - @brains/runtime-state@0.2.0-alpha.151
  - @brains/templates@0.2.0-alpha.151

## 0.2.0-alpha.150

### Patch Changes

- [`a6c7004`](https://github.com/rizom-ai/brains/commit/a6c70040f23414a301c3f2c2fb3ddef11e7b825f) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Use GPT-5.6 Luna with low reasoning as the default brain model, add typed reasoning-effort configuration from brain definitions and instance overrides through the AI runtime, and simplify tool-routing prompts for more reliable status, trust, and agent recommendation workflows.

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.150
  - @brains/contracts@0.2.0-alpha.150
  - @brains/image@0.2.0-alpha.150
  - @brains/site-composition@0.2.0-alpha.150
  - @brains/utils@0.2.0-alpha.150
  - @brains/runtime-state@0.2.0-alpha.150
  - @brains/templates@0.2.0-alpha.150

## 0.2.0-alpha.149

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.149
  - @brains/image@0.2.0-alpha.149
  - @brains/site-composition@0.2.0-alpha.149
  - @brains/utils@0.2.0-alpha.149
  - @brains/plugins@0.2.0-alpha.149
  - @brains/runtime-state@0.2.0-alpha.149
  - @brains/templates@0.2.0-alpha.149

## 0.2.0-alpha.148

### Patch Changes

- Updated dependencies [[`d82b56c`](https://github.com/rizom-ai/brains/commit/d82b56cd9729a7a1d06a1232fea0674d9853da87)]:
  - @brains/plugins@0.2.0-alpha.148
  - @brains/contracts@0.2.0-alpha.148
  - @brains/image@0.2.0-alpha.148
  - @brains/site-composition@0.2.0-alpha.148
  - @brains/utils@0.2.0-alpha.148
  - @brains/runtime-state@0.2.0-alpha.148
  - @brains/templates@0.2.0-alpha.148

## 0.2.0-alpha.147

### Patch Changes

- Updated dependencies [[`6d95483`](https://github.com/rizom-ai/brains/commit/6d95483c589c3e77b23c42bf9516c03be8253e1f)]:
  - @brains/plugins@0.2.0-alpha.147
  - @brains/contracts@0.2.0-alpha.147
  - @brains/image@0.2.0-alpha.147
  - @brains/site-composition@0.2.0-alpha.147
  - @brains/utils@0.2.0-alpha.147
  - @brains/runtime-state@0.2.0-alpha.147
  - @brains/templates@0.2.0-alpha.147

## 0.2.0-alpha.146

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.146
  - @brains/image@0.2.0-alpha.146
  - @brains/site-composition@0.2.0-alpha.146
  - @brains/utils@0.2.0-alpha.146
  - @brains/plugins@0.2.0-alpha.146
  - @brains/runtime-state@0.2.0-alpha.146
  - @brains/templates@0.2.0-alpha.146

## 0.2.0-alpha.145

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.145
  - @brains/image@0.2.0-alpha.145
  - @brains/site-composition@0.2.0-alpha.145
  - @brains/utils@0.2.0-alpha.145
  - @brains/plugins@0.2.0-alpha.145
  - @brains/runtime-state@0.2.0-alpha.145
  - @brains/templates@0.2.0-alpha.145

## 0.2.0-alpha.144

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.144
  - @brains/image@0.2.0-alpha.144
  - @brains/site-composition@0.2.0-alpha.144
  - @brains/utils@0.2.0-alpha.144
  - @brains/plugins@0.2.0-alpha.144
  - @brains/runtime-state@0.2.0-alpha.144
  - @brains/templates@0.2.0-alpha.144

## 0.2.0-alpha.143

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.143
  - @brains/image@0.2.0-alpha.143
  - @brains/site-composition@0.2.0-alpha.143
  - @brains/utils@0.2.0-alpha.143
  - @brains/plugins@0.2.0-alpha.143
  - @brains/runtime-state@0.2.0-alpha.143
  - @brains/templates@0.2.0-alpha.143

## 0.2.0-alpha.142

### Patch Changes

- Updated dependencies [[`e789ec6`](https://github.com/rizom-ai/brains/commit/e789ec67cd3edc20ff1cf4ac9a7de08de0f415a5), [`6aa5d6c`](https://github.com/rizom-ai/brains/commit/6aa5d6c8f1eeec935e98e116e97f9ad64148d5ed)]:
  - @brains/site-composition@0.2.0-alpha.142
  - @brains/plugins@0.2.0-alpha.142
  - @brains/contracts@0.2.0-alpha.142
  - @brains/image@0.2.0-alpha.142
  - @brains/utils@0.2.0-alpha.142
  - @brains/runtime-state@0.2.0-alpha.142
  - @brains/templates@0.2.0-alpha.142

## 0.2.0-alpha.141

### Patch Changes

- [`96bd98f`](https://github.com/rizom-ai/brains/commit/96bd98f4fd20e54968c69285a69144158c460bd7) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Remove model-facing search guidance payloads and add score-based search cutoffs with a default system search threshold.

- Updated dependencies []:
  - @brains/image@0.2.0-alpha.141
  - @brains/plugins@0.2.0-alpha.141
  - @brains/contracts@0.2.0-alpha.141
  - @brains/site-composition@0.2.0-alpha.141
  - @brains/utils@0.2.0-alpha.141
  - @brains/runtime-state@0.2.0-alpha.141
  - @brains/templates@0.2.0-alpha.141

## 0.2.0-alpha.140

### Patch Changes

- Updated dependencies [[`070541b`](https://github.com/rizom-ai/brains/commit/070541b535e3977c8fe2d590ae7ad114cee09417), [`a30edc7`](https://github.com/rizom-ai/brains/commit/a30edc7ac66807c66cba2bc94e78206f133710d6), [`cea906c`](https://github.com/rizom-ai/brains/commit/cea906c689d40dee5f06ab949d5289c2660bfd37)]:
  - @brains/plugins@0.2.0-alpha.140
  - @brains/utils@0.2.0-alpha.140
  - @brains/image@0.2.0-alpha.140
  - @brains/templates@0.2.0-alpha.140
  - @brains/contracts@0.2.0-alpha.140
  - @brains/site-composition@0.2.0-alpha.140
  - @brains/runtime-state@0.2.0-alpha.140

## 0.2.0-alpha.139

### Patch Changes

- [`8b4587d`](https://github.com/rizom-ai/brains/commit/8b4587db69aac48b8f6966028c953d16225d681b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Clarify note capture and conservative cross-reference guidance for Rover eval stability.

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.139
  - @brains/image@0.2.0-alpha.139
  - @brains/site-composition@0.2.0-alpha.139
  - @brains/utils@0.2.0-alpha.139
  - @brains/plugins@0.2.0-alpha.139
  - @brains/runtime-state@0.2.0-alpha.139
  - @brains/templates@0.2.0-alpha.139

## 0.2.0-alpha.138

### Patch Changes

- [`a3f50f4`](https://github.com/rizom-ai/brains/commit/a3f50f44ec466620f8f1f4d27f71318773fd1614) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Strengthen system guidance so mutating tools create pending confirmations instead of asking for prose approval.

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.138
  - @brains/image@0.2.0-alpha.138
  - @brains/site-composition@0.2.0-alpha.138
  - @brains/utils@0.2.0-alpha.138
  - @brains/plugins@0.2.0-alpha.138
  - @brains/runtime-state@0.2.0-alpha.138
  - @brains/templates@0.2.0-alpha.138

## 0.2.0-alpha.137

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.137
  - @brains/image@0.2.0-alpha.137
  - @brains/site-composition@0.2.0-alpha.137
  - @brains/utils@0.2.0-alpha.137
  - @brains/plugins@0.2.0-alpha.137
  - @brains/runtime-state@0.2.0-alpha.137
  - @brains/templates@0.2.0-alpha.137

## 0.2.0-alpha.136

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.136
  - @brains/image@0.2.0-alpha.136
  - @brains/site-composition@0.2.0-alpha.136
  - @brains/utils@0.2.0-alpha.136
  - @brains/plugins@0.2.0-alpha.136
  - @brains/runtime-state@0.2.0-alpha.136
  - @brains/templates@0.2.0-alpha.136

## 0.2.0-alpha.135

### Patch Changes

- Updated dependencies [[`37db2bc`](https://github.com/rizom-ai/brains/commit/37db2bc759e606f42efacedd70056e9c2f440a4e)]:
  - @brains/plugins@0.2.0-alpha.135
  - @brains/contracts@0.2.0-alpha.135
  - @brains/image@0.2.0-alpha.135
  - @brains/site-composition@0.2.0-alpha.135
  - @brains/utils@0.2.0-alpha.135
  - @brains/runtime-state@0.2.0-alpha.135
  - @brains/templates@0.2.0-alpha.135

## 0.2.0-alpha.134

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.134
  - @brains/image@0.2.0-alpha.134
  - @brains/site-composition@0.2.0-alpha.134
  - @brains/utils@0.2.0-alpha.134
  - @brains/plugins@0.2.0-alpha.134
  - @brains/runtime-state@0.2.0-alpha.134
  - @brains/templates@0.2.0-alpha.134

## 0.2.0-alpha.133

### Patch Changes

- [`1660704`](https://github.com/rizom-ai/brains/commit/16607040dd9fd28b8a5463c8a88c6aa7ebe5b099) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Clarify system generation guidance so standalone generated images omit cover-target fields.

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.133
  - @brains/image@0.2.0-alpha.133
  - @brains/site-composition@0.2.0-alpha.133
  - @brains/utils@0.2.0-alpha.133
  - @brains/plugins@0.2.0-alpha.133
  - @brains/runtime-state@0.2.0-alpha.133
  - @brains/templates@0.2.0-alpha.133

## 0.2.0-alpha.132

### Patch Changes

- [`9988510`](https://github.com/rizom-ai/brains/commit/998851097b1606786e0b14a0ef3d2c606fbf08ea) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Split durable content generation into explicit generation tool flows so create/update/save paths can distinguish persisted user content from generated document and image artifacts.

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.132
  - @brains/image@0.2.0-alpha.132
  - @brains/contracts@0.2.0-alpha.132
  - @brains/site-composition@0.2.0-alpha.132
  - @brains/utils@0.2.0-alpha.132
  - @brains/runtime-state@0.2.0-alpha.132
  - @brains/templates@0.2.0-alpha.132

## 0.2.0-alpha.131

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.131
  - @brains/contracts@0.2.0-alpha.131
  - @brains/image@0.2.0-alpha.131
  - @brains/site-composition@0.2.0-alpha.131
  - @brains/utils@0.2.0-alpha.131
  - @brains/runtime-state@0.2.0-alpha.131
  - @brains/templates@0.2.0-alpha.131

## 0.2.0-alpha.130

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.130
  - @brains/image@0.2.0-alpha.130
  - @brains/site-composition@0.2.0-alpha.130
  - @brains/utils@0.2.0-alpha.130
  - @brains/plugins@0.2.0-alpha.130
  - @brains/runtime-state@0.2.0-alpha.130
  - @brains/templates@0.2.0-alpha.130

## 0.2.0-alpha.129

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.129
  - @brains/image@0.2.0-alpha.129
  - @brains/site-composition@0.2.0-alpha.129
  - @brains/utils@0.2.0-alpha.129
  - @brains/plugins@0.2.0-alpha.129
  - @brains/runtime-state@0.2.0-alpha.129
  - @brains/templates@0.2.0-alpha.129

## 0.2.0-alpha.128

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.128
  - @brains/image@0.2.0-alpha.128
  - @brains/site-composition@0.2.0-alpha.128
  - @brains/utils@0.2.0-alpha.128
  - @brains/plugins@0.2.0-alpha.128
  - @brains/runtime-state@0.2.0-alpha.128
  - @brains/templates@0.2.0-alpha.128

## 0.2.0-alpha.127

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.127
  - @brains/image@0.2.0-alpha.127
  - @brains/site-composition@0.2.0-alpha.127
  - @brains/utils@0.2.0-alpha.127
  - @brains/plugins@0.2.0-alpha.127
  - @brains/runtime-state@0.2.0-alpha.127
  - @brains/templates@0.2.0-alpha.127

## 0.2.0-alpha.126

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.126
  - @brains/image@0.2.0-alpha.126
  - @brains/site-composition@0.2.0-alpha.126
  - @brains/utils@0.2.0-alpha.126
  - @brains/plugins@0.2.0-alpha.126
  - @brains/runtime-state@0.2.0-alpha.126
  - @brains/templates@0.2.0-alpha.126

## 0.2.0-alpha.125

### Patch Changes

- [`f9d1dc9`](https://github.com/rizom-ai/brains/commit/f9d1dc9ed7ac15f131d912202ce9d44fb4f11e32) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Stabilize Rover eval flows by preserving listed entity IDs for follow-up reads, narrowing singular upload follow-ups to the latest upload ref, and rejecting placeholder cover-image updates before confirmation.

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.125
  - @brains/contracts@0.2.0-alpha.125
  - @brains/image@0.2.0-alpha.125
  - @brains/site-composition@0.2.0-alpha.125
  - @brains/utils@0.2.0-alpha.125
  - @brains/runtime-state@0.2.0-alpha.125
  - @brains/templates@0.2.0-alpha.125

## 0.2.0-alpha.124

### Patch Changes

- [`57b025e`](https://github.com/rizom-ai/brains/commit/57b025e2bf9015c3f3e46b91fbdbef766efc3d10) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add a confirmed `system_upload_save` path for preserving raw uploaded files as document or image entities while keeping `system_create` focused on generated content and markdown extraction.

- Updated dependencies [[`57b025e`](https://github.com/rizom-ai/brains/commit/57b025e2bf9015c3f3e46b91fbdbef766efc3d10)]:
  - @brains/plugins@0.2.0-alpha.124
  - @brains/image@0.2.0-alpha.124
  - @brains/contracts@0.2.0-alpha.124
  - @brains/site-composition@0.2.0-alpha.124
  - @brains/utils@0.2.0-alpha.124
  - @brains/runtime-state@0.2.0-alpha.124
  - @brains/templates@0.2.0-alpha.124

## 0.2.0-alpha.123

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.123
  - @brains/contracts@0.2.0-alpha.123
  - @brains/image@0.2.0-alpha.123
  - @brains/site-composition@0.2.0-alpha.123
  - @brains/utils@0.2.0-alpha.123
  - @brains/templates@0.2.0-alpha.123

## 0.2.0-alpha.122

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.122
  - @brains/image@0.2.0-alpha.122
  - @brains/site-composition@0.2.0-alpha.122
  - @brains/utils@0.2.0-alpha.122
  - @brains/plugins@0.2.0-alpha.122
  - @brains/templates@0.2.0-alpha.122

## 0.2.0-alpha.121

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.121
  - @brains/image@0.2.0-alpha.121
  - @brains/site-composition@0.2.0-alpha.121
  - @brains/utils@0.2.0-alpha.121
  - @brains/plugins@0.2.0-alpha.121
  - @brains/templates@0.2.0-alpha.121

## 0.2.0-alpha.120

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.120
  - @brains/image@0.2.0-alpha.120
  - @brains/site-composition@0.2.0-alpha.120
  - @brains/utils@0.2.0-alpha.120
  - @brains/plugins@0.2.0-alpha.120
  - @brains/templates@0.2.0-alpha.120

## 0.2.0-alpha.119

### Patch Changes

- [`d0716d4`](https://github.com/rizom-ai/brains/commit/d0716d40b16b33e63dcdcbd3e8dcb9c280aa6e58) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Avoid reusing stale upload refs when saving image discussions as notes or generating cover images from prior conversation context.

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.119
  - @brains/contracts@0.2.0-alpha.119
  - @brains/image@0.2.0-alpha.119
  - @brains/site-composition@0.2.0-alpha.119
  - @brains/utils@0.2.0-alpha.119
  - @brains/templates@0.2.0-alpha.119

## 0.2.0-alpha.118

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.118
  - @brains/contracts@0.2.0-alpha.118
  - @brains/image@0.2.0-alpha.118
  - @brains/site-composition@0.2.0-alpha.118
  - @brains/utils@0.2.0-alpha.118
  - @brains/templates@0.2.0-alpha.118

## 0.2.0-alpha.117

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.117
  - @brains/image@0.2.0-alpha.117
  - @brains/site-composition@0.2.0-alpha.117
  - @brains/utils@0.2.0-alpha.117
  - @brains/plugins@0.2.0-alpha.117
  - @brains/templates@0.2.0-alpha.117

## 0.2.0-alpha.116

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.116
  - @brains/contracts@0.2.0-alpha.116
  - @brains/image@0.2.0-alpha.116
  - @brains/site-composition@0.2.0-alpha.116
  - @brains/utils@0.2.0-alpha.116
  - @brains/templates@0.2.0-alpha.116

## 0.2.0-alpha.115

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.115
  - @brains/image@0.2.0-alpha.115
  - @brains/site-composition@0.2.0-alpha.115
  - @brains/utils@0.2.0-alpha.115
  - @brains/plugins@0.2.0-alpha.115
  - @brains/templates@0.2.0-alpha.115

## 0.2.0-alpha.114

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.114
  - @brains/image@0.2.0-alpha.114
  - @brains/site-composition@0.2.0-alpha.114
  - @brains/utils@0.2.0-alpha.114
  - @brains/plugins@0.2.0-alpha.114
  - @brains/templates@0.2.0-alpha.114

## 0.2.0-alpha.113

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.113
  - @brains/image@0.2.0-alpha.113
  - @brains/site-composition@0.2.0-alpha.113
  - @brains/utils@0.2.0-alpha.113
  - @brains/plugins@0.2.0-alpha.113
  - @brains/templates@0.2.0-alpha.113

## 0.2.0-alpha.112

### Patch Changes

- [`c6c7df5`](https://github.com/rizom-ai/brains/commit/c6c7df529c7fe7b23680934ce3dc1b1c1f4ae4f5) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Prevent generated document artifacts from creating oversized MCP tool names. Document IDs derived from dedup keys are now bounded with a short deterministic hash suffix instead of embedding full content hashes, and the entity-detail MCP resource template no longer enumerates every entity instance as a discoverable resource.

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.112
  - @brains/image@0.2.0-alpha.112
  - @brains/site-composition@0.2.0-alpha.112
  - @brains/utils@0.2.0-alpha.112
  - @brains/plugins@0.2.0-alpha.112
  - @brains/templates@0.2.0-alpha.112

## 0.2.0-alpha.111

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.111
  - @brains/image@0.2.0-alpha.111
  - @brains/site-composition@0.2.0-alpha.111
  - @brains/utils@0.2.0-alpha.111
  - @brains/plugins@0.2.0-alpha.111
  - @brains/templates@0.2.0-alpha.111

## 0.2.0-alpha.110

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.110
  - @brains/image@0.2.0-alpha.110
  - @brains/site-composition@0.2.0-alpha.110
  - @brains/utils@0.2.0-alpha.110
  - @brains/plugins@0.2.0-alpha.110
  - @brains/templates@0.2.0-alpha.110

## 0.2.0-alpha.109

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.109
  - @brains/image@0.2.0-alpha.109
  - @brains/site-composition@0.2.0-alpha.109
  - @brains/utils@0.2.0-alpha.109
  - @brains/plugins@0.2.0-alpha.109
  - @brains/templates@0.2.0-alpha.109

## 0.2.0-alpha.108

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.108
  - @brains/image@0.2.0-alpha.108
  - @brains/site-composition@0.2.0-alpha.108
  - @brains/utils@0.2.0-alpha.108
  - @brains/plugins@0.2.0-alpha.108
  - @brains/templates@0.2.0-alpha.108

## 0.2.0-alpha.107

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.107
  - @brains/image@0.2.0-alpha.107
  - @brains/site-composition@0.2.0-alpha.107
  - @brains/utils@0.2.0-alpha.107
  - @brains/plugins@0.2.0-alpha.107
  - @brains/templates@0.2.0-alpha.107

## 0.2.0-alpha.106

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.106
  - @brains/image@0.2.0-alpha.106
  - @brains/site-composition@0.2.0-alpha.106
  - @brains/utils@0.2.0-alpha.106
  - @brains/plugins@0.2.0-alpha.106
  - @brains/templates@0.2.0-alpha.106

## 0.2.0-alpha.105

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.105
  - @brains/image@0.2.0-alpha.105
  - @brains/site-composition@0.2.0-alpha.105
  - @brains/utils@0.2.0-alpha.105
  - @brains/plugins@0.2.0-alpha.105
  - @brains/templates@0.2.0-alpha.105

## 0.2.0-alpha.104

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.104
  - @brains/image@0.2.0-alpha.104
  - @brains/site-composition@0.2.0-alpha.104
  - @brains/utils@0.2.0-alpha.104
  - @brains/plugins@0.2.0-alpha.104
  - @brains/templates@0.2.0-alpha.104

## 0.2.0-alpha.103

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.103
  - @brains/image@0.2.0-alpha.103
  - @brains/site-composition@0.2.0-alpha.103
  - @brains/utils@0.2.0-alpha.103
  - @brains/plugins@0.2.0-alpha.103
  - @brains/templates@0.2.0-alpha.103

## 0.2.0-alpha.102

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.102
  - @brains/image@0.2.0-alpha.102
  - @brains/site-composition@0.2.0-alpha.102
  - @brains/utils@0.2.0-alpha.102
  - @brains/plugins@0.2.0-alpha.102
  - @brains/templates@0.2.0-alpha.102

## 0.2.0-alpha.101

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.101
  - @brains/image@0.2.0-alpha.101
  - @brains/site-composition@0.2.0-alpha.101
  - @brains/utils@0.2.0-alpha.101
  - @brains/plugins@0.2.0-alpha.101
  - @brains/templates@0.2.0-alpha.101

## 0.2.0-alpha.100

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.100
  - @brains/image@0.2.0-alpha.100
  - @brains/site-composition@0.2.0-alpha.100
  - @brains/utils@0.2.0-alpha.100
  - @brains/plugins@0.2.0-alpha.100
  - @brains/templates@0.2.0-alpha.100

## 0.2.0-alpha.99

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.99
  - @brains/image@0.2.0-alpha.99
  - @brains/site-composition@0.2.0-alpha.99
  - @brains/utils@0.2.0-alpha.99
  - @brains/plugins@0.2.0-alpha.99
  - @brains/templates@0.2.0-alpha.99

## 0.2.0-alpha.98

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.98
  - @brains/image@0.2.0-alpha.98
  - @brains/site-composition@0.2.0-alpha.98
  - @brains/utils@0.2.0-alpha.98
  - @brains/plugins@0.2.0-alpha.98
  - @brains/templates@0.2.0-alpha.98

## 0.2.0-alpha.97

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.97
  - @brains/image@0.2.0-alpha.97
  - @brains/site-composition@0.2.0-alpha.97
  - @brains/utils@0.2.0-alpha.97
  - @brains/plugins@0.2.0-alpha.97
  - @brains/templates@0.2.0-alpha.97

## 0.2.0-alpha.96

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.96
  - @brains/image@0.2.0-alpha.96
  - @brains/site-composition@0.2.0-alpha.96
  - @brains/utils@0.2.0-alpha.96
  - @brains/plugins@0.2.0-alpha.96
  - @brains/templates@0.2.0-alpha.96

## 0.2.0-alpha.95

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.95
  - @brains/image@0.2.0-alpha.95
  - @brains/site-composition@0.2.0-alpha.95
  - @brains/utils@0.2.0-alpha.95
  - @brains/plugins@0.2.0-alpha.95
  - @brains/templates@0.2.0-alpha.95

## 0.2.0-alpha.94

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.94
  - @brains/image@0.2.0-alpha.94
  - @brains/site-composition@0.2.0-alpha.94
  - @brains/utils@0.2.0-alpha.94
  - @brains/plugins@0.2.0-alpha.94
  - @brains/templates@0.2.0-alpha.94

## 0.2.0-alpha.93

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.93
  - @brains/image@0.2.0-alpha.93
  - @brains/site-composition@0.2.0-alpha.93
  - @brains/utils@0.2.0-alpha.93
  - @brains/plugins@0.2.0-alpha.93
  - @brains/templates@0.2.0-alpha.93

## 0.2.0-alpha.92

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.92
  - @brains/image@0.2.0-alpha.92
  - @brains/site-composition@0.2.0-alpha.92
  - @brains/utils@0.2.0-alpha.92
  - @brains/plugins@0.2.0-alpha.92
  - @brains/templates@0.2.0-alpha.92

## 0.2.0-alpha.91

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.91
  - @brains/image@0.2.0-alpha.91
  - @brains/site-composition@0.2.0-alpha.91
  - @brains/utils@0.2.0-alpha.91
  - @brains/plugins@0.2.0-alpha.91
  - @brains/templates@0.2.0-alpha.91

## 0.2.0-alpha.90

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.90
  - @brains/image@0.2.0-alpha.90
  - @brains/site-composition@0.2.0-alpha.90
  - @brains/utils@0.2.0-alpha.90
  - @brains/plugins@0.2.0-alpha.90
  - @brains/templates@0.2.0-alpha.90

## 0.2.0-alpha.89

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.89
  - @brains/image@0.2.0-alpha.89
  - @brains/site-composition@0.2.0-alpha.89
  - @brains/utils@0.2.0-alpha.89
  - @brains/plugins@0.2.0-alpha.89
  - @brains/templates@0.2.0-alpha.89

## 0.2.0-alpha.88

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.88
  - @brains/image@0.2.0-alpha.88
  - @brains/site-composition@0.2.0-alpha.88
  - @brains/utils@0.2.0-alpha.88
  - @brains/plugins@0.2.0-alpha.88
  - @brains/templates@0.2.0-alpha.88

## 0.2.0-alpha.87

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.87
  - @brains/image@0.2.0-alpha.87
  - @brains/site-composition@0.2.0-alpha.87
  - @brains/utils@0.2.0-alpha.87
  - @brains/plugins@0.2.0-alpha.87
  - @brains/templates@0.2.0-alpha.87

## 0.2.0-alpha.86

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.86
  - @brains/image@0.2.0-alpha.86
  - @brains/site-composition@0.2.0-alpha.86
  - @brains/utils@0.2.0-alpha.86
  - @brains/plugins@0.2.0-alpha.86
  - @brains/templates@0.2.0-alpha.86

## 0.2.0-alpha.85

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.85
  - @brains/image@0.2.0-alpha.85
  - @brains/site-composition@0.2.0-alpha.85
  - @brains/utils@0.2.0-alpha.85
  - @brains/plugins@0.2.0-alpha.85
  - @brains/templates@0.2.0-alpha.85

## 0.2.0-alpha.84

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.84
  - @brains/image@0.2.0-alpha.84
  - @brains/site-composition@0.2.0-alpha.84
  - @brains/utils@0.2.0-alpha.84
  - @brains/plugins@0.2.0-alpha.84
  - @brains/templates@0.2.0-alpha.84

## 0.2.0-alpha.83

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.83
  - @brains/image@0.2.0-alpha.83
  - @brains/site-composition@0.2.0-alpha.83
  - @brains/utils@0.2.0-alpha.83
  - @brains/plugins@0.2.0-alpha.83
  - @brains/templates@0.2.0-alpha.83

## 0.2.0-alpha.82

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.82
  - @brains/image@0.2.0-alpha.82
  - @brains/site-composition@0.2.0-alpha.82
  - @brains/utils@0.2.0-alpha.82
  - @brains/plugins@0.2.0-alpha.82
  - @brains/templates@0.2.0-alpha.82

## 0.2.0-alpha.81

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.81
  - @brains/image@0.2.0-alpha.81
  - @brains/site-composition@0.2.0-alpha.81
  - @brains/utils@0.2.0-alpha.81
  - @brains/plugins@0.2.0-alpha.81
  - @brains/templates@0.2.0-alpha.81

## 0.2.0-alpha.80

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.80
  - @brains/image@0.2.0-alpha.80
  - @brains/site-composition@0.2.0-alpha.80
  - @brains/utils@0.2.0-alpha.80
  - @brains/plugins@0.2.0-alpha.80
  - @brains/templates@0.2.0-alpha.80

## 0.2.0-alpha.79

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.79
  - @brains/image@0.2.0-alpha.79
  - @brains/site-composition@0.2.0-alpha.79
  - @brains/utils@0.2.0-alpha.79
  - @brains/plugins@0.2.0-alpha.79
  - @brains/templates@0.2.0-alpha.79

## 0.2.0-alpha.78

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.78
  - @brains/image@0.2.0-alpha.78
  - @brains/site-composition@0.2.0-alpha.78
  - @brains/utils@0.2.0-alpha.78
  - @brains/plugins@0.2.0-alpha.78
  - @brains/templates@0.2.0-alpha.78

## 0.2.0-alpha.77

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.77
  - @brains/image@0.2.0-alpha.77
  - @brains/site-composition@0.2.0-alpha.77
  - @brains/utils@0.2.0-alpha.77
  - @brains/plugins@0.2.0-alpha.77
  - @brains/templates@0.2.0-alpha.77

## 0.2.0-alpha.76

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.76
  - @brains/image@0.2.0-alpha.76
  - @brains/site-composition@0.2.0-alpha.76
  - @brains/utils@0.2.0-alpha.76
  - @brains/plugins@0.2.0-alpha.76
  - @brains/templates@0.2.0-alpha.76

## 0.2.0-alpha.75

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.75
  - @brains/image@0.2.0-alpha.75
  - @brains/site-composition@0.2.0-alpha.75
  - @brains/utils@0.2.0-alpha.75
  - @brains/plugins@0.2.0-alpha.75
  - @brains/templates@0.2.0-alpha.75

## 0.2.0-alpha.74

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.74
  - @brains/image@0.2.0-alpha.74
  - @brains/site-composition@0.2.0-alpha.74
  - @brains/utils@0.2.0-alpha.74
  - @brains/plugins@0.2.0-alpha.74
  - @brains/templates@0.2.0-alpha.74

## 0.2.0-alpha.73

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.73
  - @brains/image@0.2.0-alpha.73
  - @brains/site-composition@0.2.0-alpha.73
  - @brains/utils@0.2.0-alpha.73
  - @brains/plugins@0.2.0-alpha.73
  - @brains/templates@0.2.0-alpha.73

## 0.2.0-alpha.72

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.72
  - @brains/image@0.2.0-alpha.72
  - @brains/site-composition@0.2.0-alpha.72
  - @brains/utils@0.2.0-alpha.72
  - @brains/plugins@0.2.0-alpha.72
  - @brains/templates@0.2.0-alpha.72

## 0.2.0-alpha.71

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.71
  - @brains/image@0.2.0-alpha.71
  - @brains/site-composition@0.2.0-alpha.71
  - @brains/utils@0.2.0-alpha.71
  - @brains/plugins@0.2.0-alpha.71
  - @brains/templates@0.2.0-alpha.71

## 0.2.0-alpha.70

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.70
  - @brains/image@0.2.0-alpha.70
  - @brains/site-composition@0.2.0-alpha.70
  - @brains/utils@0.2.0-alpha.70
  - @brains/plugins@0.2.0-alpha.70
  - @brains/templates@0.2.0-alpha.70

## 0.2.0-alpha.69

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.69
  - @brains/image@0.2.0-alpha.69
  - @brains/site-composition@0.2.0-alpha.69
  - @brains/utils@0.2.0-alpha.69
  - @brains/plugins@0.2.0-alpha.69
  - @brains/templates@0.2.0-alpha.69

## 0.2.0-alpha.68

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.68
  - @brains/image@0.2.0-alpha.68
  - @brains/site-composition@0.2.0-alpha.68
  - @brains/utils@0.2.0-alpha.68
  - @brains/plugins@0.2.0-alpha.68
  - @brains/templates@0.2.0-alpha.68

## 0.2.0-alpha.67

### Patch Changes

- [`ace43f9`](https://github.com/rizom-ai/brains/commit/ace43f9c2c34db1159d6b91ba76411691e596c9f) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Default local development auth issuer URLs to the running localhost origin while preserving explicit and production issuer behavior.

- Updated dependencies [[`ace43f9`](https://github.com/rizom-ai/brains/commit/ace43f9c2c34db1159d6b91ba76411691e596c9f)]:
  - @brains/plugins@0.2.0-alpha.67
  - @brains/contracts@0.2.0-alpha.67
  - @brains/image@0.2.0-alpha.67
  - @brains/site-composition@0.2.0-alpha.67
  - @brains/utils@0.2.0-alpha.67
  - @brains/templates@0.2.0-alpha.67

## 0.2.0-alpha.66

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.66
  - @brains/image@0.2.0-alpha.66
  - @brains/site-composition@0.2.0-alpha.66
  - @brains/utils@0.2.0-alpha.66
  - @brains/plugins@0.2.0-alpha.66
  - @brains/templates@0.2.0-alpha.66

## 0.2.0-alpha.65

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.65
  - @brains/plugins@0.2.0-alpha.65
  - @brains/templates@0.2.0-alpha.65

## 0.2.0-alpha.64

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.64
  - @brains/plugins@0.2.0-alpha.64
  - @brains/templates@0.2.0-alpha.64

## 0.2.0-alpha.63

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.63
  - @brains/plugins@0.2.0-alpha.63
  - @brains/templates@0.2.0-alpha.63

## 0.2.0-alpha.62

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.62
  - @brains/plugins@0.2.0-alpha.62
  - @brains/templates@0.2.0-alpha.62

## 0.2.0-alpha.61

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.61
  - @brains/plugins@0.2.0-alpha.61
  - @brains/templates@0.2.0-alpha.61

## 0.2.0-alpha.60

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.60
  - @brains/plugins@0.2.0-alpha.60
  - @brains/templates@0.2.0-alpha.60

## 0.2.0-alpha.59

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.59
  - @brains/plugins@0.2.0-alpha.59
  - @brains/templates@0.2.0-alpha.59

## 0.2.0-alpha.58

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.58
  - @brains/plugins@0.2.0-alpha.58
  - @brains/templates@0.2.0-alpha.58

## 0.2.0-alpha.57

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.57
  - @brains/plugins@0.2.0-alpha.57
  - @brains/templates@0.2.0-alpha.57

## 0.2.0-alpha.56

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.56
  - @brains/plugins@0.2.0-alpha.56
  - @brains/templates@0.2.0-alpha.56

## 0.2.0-alpha.55

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.55
  - @brains/plugins@0.2.0-alpha.55
  - @brains/templates@0.2.0-alpha.55

## 0.2.0-alpha.54

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.54
  - @brains/plugins@0.2.0-alpha.54
  - @brains/templates@0.2.0-alpha.54

## 0.2.0-alpha.53

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.53
  - @brains/plugins@0.2.0-alpha.53
  - @brains/templates@0.2.0-alpha.53

## 0.2.0-alpha.52

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.52
  - @brains/plugins@0.2.0-alpha.52
  - @brains/templates@0.2.0-alpha.52

## 0.2.0-alpha.51

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.51
  - @brains/plugins@0.2.0-alpha.51
  - @brains/templates@0.2.0-alpha.51

## 0.2.0-alpha.50

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.50
  - @brains/plugins@0.2.0-alpha.50
  - @brains/templates@0.2.0-alpha.50

## 0.2.0-alpha.49

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.49
  - @brains/plugins@0.2.0-alpha.49
  - @brains/templates@0.2.0-alpha.49

## 0.2.0-alpha.48

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.48
  - @brains/plugins@0.2.0-alpha.48
  - @brains/templates@0.2.0-alpha.48

## 0.2.0-alpha.47

### Patch Changes

- [`a37e19e`](https://github.com/rizom-ai/brains/commit/a37e19e25194f9c8def483fd9dbc68159754229a) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Fix startup ordering so the webserver listens before heavy initial sync and singleton defaults are only created after initial content imports have had a chance to populate existing brain-data.

  This prevents cold starts with an empty runtime database from writing default anchor-profile, brain-character, or site-info entities over real markdown content, while preserving default creation for truly empty brains.

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.47
  - @brains/utils@0.2.0-alpha.47
  - @brains/templates@0.2.0-alpha.47

## 0.2.0-alpha.46

### Patch Changes

- [`f88e0ce`](https://github.com/rizom-ai/brains/commit/f88e0ce108a5e82aaa2412639718edd117b027cb) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Run initial topic and skill derivation through the job queue instead of doing heavy work inline during startup. Skill replace-all is now diff-based, unchanged skills are no longer deleted/recreated, and stale skill deletes run sequentially to avoid init-time mutation fanout and embedding-job storms. Initial topic/skill bootstrap derivation now skips when persisted derived entities already exist. Standard state database paths now honor `XDG_DATA_HOME` so container `/data` mounts are used by default.

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.46
  - @brains/plugins@0.2.0-alpha.46
  - @brains/templates@0.2.0-alpha.46

## 0.2.0-alpha.45

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.45
  - @brains/plugins@0.2.0-alpha.45
  - @brains/templates@0.2.0-alpha.45

## 0.2.0-alpha.44

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.44
  - @brains/plugins@0.2.0-alpha.44
  - @brains/templates@0.2.0-alpha.44

## 0.2.0-alpha.43

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.43
  - @brains/plugins@0.2.0-alpha.43
  - @brains/templates@0.2.0-alpha.43

## 0.2.0-alpha.42

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.42
  - @brains/plugins@0.2.0-alpha.42
  - @brains/templates@0.2.0-alpha.42

## 0.2.0-alpha.41

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.41
  - @brains/plugins@0.2.0-alpha.41
  - @brains/templates@0.2.0-alpha.41

## 0.2.0-alpha.40

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.40
  - @brains/plugins@0.2.0-alpha.40
  - @brains/templates@0.2.0-alpha.40

## 0.2.0-alpha.39

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.39
  - @brains/plugins@0.2.0-alpha.39
  - @brains/templates@0.2.0-alpha.39

## 0.2.0-alpha.38

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.38
  - @brains/plugins@0.2.0-alpha.38
  - @brains/templates@0.2.0-alpha.38

## 0.2.0-alpha.37

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.37
  - @brains/plugins@0.2.0-alpha.37
  - @brains/templates@0.2.0-alpha.37

## 0.2.0-alpha.36

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.36
  - @brains/plugins@0.2.0-alpha.36
  - @brains/templates@0.2.0-alpha.36

## 0.2.0-alpha.35

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.35
  - @brains/plugins@0.2.0-alpha.35
  - @brains/templates@0.2.0-alpha.35

## 0.2.0-alpha.34

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.34
  - @brains/plugins@0.2.0-alpha.34
  - @brains/templates@0.2.0-alpha.34

## 0.2.0-alpha.33

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.33
  - @brains/plugins@0.2.0-alpha.33
  - @brains/templates@0.2.0-alpha.33

## 0.2.0-alpha.32

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.32
  - @brains/plugins@0.2.0-alpha.32
  - @brains/templates@0.2.0-alpha.32

## 0.2.0-alpha.31

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.31
  - @brains/plugins@0.2.0-alpha.31
  - @brains/templates@0.2.0-alpha.31

## 0.2.0-alpha.30

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.30
  - @brains/plugins@0.2.0-alpha.30
  - @brains/templates@0.2.0-alpha.30

## 0.2.0-alpha.29

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.29
  - @brains/plugins@0.2.0-alpha.29
  - @brains/templates@0.2.0-alpha.29

## 0.2.0-alpha.28

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.28
  - @brains/plugins@0.2.0-alpha.28
  - @brains/templates@0.2.0-alpha.28

## 0.2.0-alpha.27

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.27
  - @brains/plugins@0.2.0-alpha.27
  - @brains/templates@0.2.0-alpha.27

## 0.2.0-alpha.26

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.26
  - @brains/plugins@0.2.0-alpha.26
  - @brains/templates@0.2.0-alpha.26

## 0.2.0-alpha.25

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.25
  - @brains/plugins@0.2.0-alpha.25
  - @brains/templates@0.2.0-alpha.25

## 0.2.0-alpha.24

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.24
  - @brains/plugins@0.2.0-alpha.24
  - @brains/templates@0.2.0-alpha.24

## 0.2.0-alpha.23

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.23
  - @brains/plugins@0.2.0-alpha.23
  - @brains/templates@0.2.0-alpha.23

## 0.2.0-alpha.22

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.22
  - @brains/plugins@0.2.0-alpha.22
  - @brains/templates@0.2.0-alpha.22

## 0.2.0-alpha.21

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.21
  - @brains/plugins@0.2.0-alpha.21
  - @brains/templates@0.2.0-alpha.21

## 0.2.0-alpha.20

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.20
  - @brains/plugins@0.2.0-alpha.20
  - @brains/templates@0.2.0-alpha.20

## 0.2.0-alpha.19

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.19
  - @brains/plugins@0.2.0-alpha.19
  - @brains/templates@0.2.0-alpha.19

## 0.2.0-alpha.18

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.18
  - @brains/plugins@0.2.0-alpha.18
  - @brains/templates@0.2.0-alpha.18

## 0.2.0-alpha.17

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.17
  - @brains/plugins@0.2.0-alpha.17
  - @brains/templates@0.2.0-alpha.17

## 0.2.0-alpha.16

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.16
  - @brains/plugins@0.2.0-alpha.16
  - @brains/templates@0.2.0-alpha.16

## 0.2.0-alpha.15

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.15
  - @brains/plugins@0.2.0-alpha.15
  - @brains/templates@0.2.0-alpha.15

## 0.2.0-alpha.14

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.14
  - @brains/plugins@0.2.0-alpha.14
  - @brains/templates@0.2.0-alpha.14

## 0.2.0-alpha.13

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.13
  - @brains/plugins@0.2.0-alpha.13
  - @brains/templates@0.2.0-alpha.13

## 0.2.0-alpha.12

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.12
  - @brains/plugins@0.2.0-alpha.12
  - @brains/templates@0.2.0-alpha.12

## 0.2.0-alpha.11

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.11
  - @brains/plugins@0.2.0-alpha.11
  - @brains/templates@0.2.0-alpha.11

## 0.2.0-alpha.10

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.10
  - @brains/plugins@0.2.0-alpha.10
  - @brains/templates@0.2.0-alpha.10

## 0.2.0-alpha.9

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.9
  - @brains/plugins@0.2.0-alpha.9
  - @brains/templates@0.2.0-alpha.9

## 0.2.0-alpha.8

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.8
  - @brains/plugins@0.2.0-alpha.8
  - @brains/templates@0.2.0-alpha.8

## 0.2.0-alpha.7

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.7
  - @brains/plugins@0.2.0-alpha.7
  - @brains/templates@0.2.0-alpha.7

## 0.2.0-alpha.6

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.6
  - @brains/plugins@0.2.0-alpha.6
  - @brains/templates@0.2.0-alpha.6

## 0.2.0-alpha.5

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.5
  - @brains/plugins@0.2.0-alpha.5
  - @brains/templates@0.2.0-alpha.5

## 0.2.0-alpha.4

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.4
  - @brains/plugins@0.2.0-alpha.4
  - @brains/templates@0.2.0-alpha.4

## 0.2.0-alpha.3

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.3
  - @brains/plugins@0.2.0-alpha.3
  - @brains/templates@0.2.0-alpha.3

## 0.2.0-alpha.2

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.2
  - @brains/plugins@0.2.0-alpha.2
  - @brains/templates@0.2.0-alpha.2

## 0.2.0-alpha.1

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.1
  - @brains/plugins@0.2.0-alpha.1
  - @brains/templates@0.2.0-alpha.1

## 1.0.1-alpha.17

### Patch Changes

- Updated dependencies []:
  - @brains/utils@1.0.1-alpha.17
  - @brains/plugins@1.0.1-alpha.17
  - @brains/templates@1.0.1-alpha.17
