# @brains/admin

## 0.2.0-alpha.1360

### Patch Changes

- [#2243](https://github.com/rizom-ai/brains/pull/2243) [`84dc45a`](https://github.com/rizom-ai/brains/commit/84dc45a6e9d3d7c903649a8745cd14e3b35bcf2a) Thanks [@yeehaa123](https://github.com/yeehaa123)! - One id with a stray percent sign, such as `did:web:100%.example`, no longer closes **People** and **Invitations**. An admin could link a brain under such an id, and from then on both pages failed to open, with the button to unlink it. The page now shows the id as it is written, and a new one that cannot be read is refused. The same slip is repaired elsewhere. An entry with an image at such an address opens in Studio again instead of showing "Something went wrong". A book with such a file name can be read. One such link no longer stops the conversion of a brain's links. A reference to an author whose id cannot be read takes the brain from the address of the page. A brain card with such an id is turned down instead of tried again.
- Updated dependencies [[`84dc45a`](https://github.com/rizom-ai/brains/commit/84dc45a6e9d3d7c903649a8745cd14e3b35bcf2a)]:
  - @brains/contracts@0.2.0-alpha.1360
  - @brains/utils@0.2.0-alpha.1360
  - @brains/sdk@0.2.0-alpha.1360

## 0.2.0-alpha.1359

### Patch Changes

- Updated dependencies [[`d0357e4`](https://github.com/rizom-ai/brains/commit/d0357e44b0a4ae6d525e547ca0719bd0ef230a1f)]:
  - @brains/utils@0.2.0-alpha.1359
  - @brains/sdk@0.2.0-alpha.1359
  - @brains/contracts@0.2.0-alpha.1359

## 0.2.0-alpha.1358

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1358
  - @brains/contracts@0.2.0-alpha.1358
  - @brains/utils@0.2.0-alpha.1358

## 0.2.0-alpha.1357

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1357
  - @brains/contracts@0.2.0-alpha.1357
  - @brains/utils@0.2.0-alpha.1357

## 0.2.0-alpha.1356

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1356
  - @brains/contracts@0.2.0-alpha.1356
  - @brains/utils@0.2.0-alpha.1356

## 0.2.0-alpha.1355

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1355
  - @brains/contracts@0.2.0-alpha.1355
  - @brains/utils@0.2.0-alpha.1355

## 0.2.0-alpha.1354

### Patch Changes

- [#2237](https://github.com/rizom-ai/brains/pull/2237) [`72338be`](https://github.com/rizom-ai/brains/commit/72338bef691707579761359cfc6734948624205f) Thanks [@yeehaa123](https://github.com/yeehaa123)! - **Confirm delivered** stays on an invitation after the brain restarts. When you invite someone by hand and pass the link on yourself, they can register only once you confirm it. A restart or a deploy in between took the button away, and the person was told that the link was not confirmed. The brain now reads the waiting delivery from its database, so the button is there until you use it, cancel the invitation or make a new link.
- Updated dependencies [[`72338be`](https://github.com/rizom-ai/brains/commit/72338bef691707579761359cfc6734948624205f)]:
  - @brains/contracts@0.2.0-alpha.1354
  - @brains/sdk@0.2.0-alpha.1354
  - @brains/utils@0.2.0-alpha.1354

## 0.2.0-alpha.1353

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1353
  - @brains/contracts@0.2.0-alpha.1353
  - @brains/utils@0.2.0-alpha.1353

## 0.2.0-alpha.1352

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1352
  - @brains/contracts@0.2.0-alpha.1352
  - @brains/utils@0.2.0-alpha.1352

## 0.2.0-alpha.1351

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1351
  - @brains/contracts@0.2.0-alpha.1351
  - @brains/utils@0.2.0-alpha.1351

## 0.2.0-alpha.1350

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1350
  - @brains/contracts@0.2.0-alpha.1350
  - @brains/utils@0.2.0-alpha.1350

## 0.2.0-alpha.1349

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1349
  - @brains/contracts@0.2.0-alpha.1349
  - @brains/utils@0.2.0-alpha.1349

## 0.2.0-alpha.1348

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1348
  - @brains/contracts@0.2.0-alpha.1348
  - @brains/utils@0.2.0-alpha.1348

## 0.2.0-alpha.1347

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1347
  - @brains/contracts@0.2.0-alpha.1347
  - @brains/utils@0.2.0-alpha.1347

## 0.2.0-alpha.1346

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1346
  - @brains/contracts@0.2.0-alpha.1346
  - @brains/utils@0.2.0-alpha.1346

## 0.2.0-alpha.1345

### Patch Changes

- Updated dependencies [[`0f62681`](https://github.com/rizom-ai/brains/commit/0f62681098b09a8f371b3fe6dffe70eb7c735926)]:
  - @brains/utils@0.2.0-alpha.1345
  - @brains/sdk@0.2.0-alpha.1345
  - @brains/contracts@0.2.0-alpha.1345

## 0.2.0-alpha.1344

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1344
  - @brains/contracts@0.2.0-alpha.1344
  - @brains/utils@0.2.0-alpha.1344

## 0.2.0-alpha.1343

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1343
  - @brains/contracts@0.2.0-alpha.1343
  - @brains/utils@0.2.0-alpha.1343

## 0.2.0-alpha.1342

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1342
  - @brains/contracts@0.2.0-alpha.1342
  - @brains/utils@0.2.0-alpha.1342

## 0.2.0-alpha.1341

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1341
  - @brains/contracts@0.2.0-alpha.1341
  - @brains/utils@0.2.0-alpha.1341

## 0.2.0-alpha.1340

### Patch Changes

- Updated dependencies [[`c259d59`](https://github.com/rizom-ai/brains/commit/c259d5931ae8bb263a49a8e2b05f44b4f9a593e9)]:
  - @brains/sdk@0.2.0-alpha.1340
  - @brains/contracts@0.2.0-alpha.1340
  - @brains/utils@0.2.0-alpha.1340

## 0.2.0-alpha.1339

### Patch Changes

- Updated dependencies [[`01fa09d`](https://github.com/rizom-ai/brains/commit/01fa09da44267035417b58dcc399f27e5dc24bb5)]:
  - @brains/sdk@0.2.0-alpha.1339
  - @brains/contracts@0.2.0-alpha.1339
  - @brains/utils@0.2.0-alpha.1339

## 0.2.0-alpha.1338

### Patch Changes

- Updated dependencies [[`3c906d3`](https://github.com/rizom-ai/brains/commit/3c906d3552eb6341d9e3a396ee40c56e3d4f5923)]:
  - @brains/utils@0.2.0-alpha.1338
  - @brains/sdk@0.2.0-alpha.1338
  - @brains/contracts@0.2.0-alpha.1338

## 0.2.0-alpha.1337

### Patch Changes

- Updated dependencies [[`d6a5ff8`](https://github.com/rizom-ai/brains/commit/d6a5ff8dd772eb3ec5dd0567cc4491e17d99966c)]:
  - @brains/utils@0.2.0-alpha.1337
  - @brains/contracts@0.2.0-alpha.1337
  - @brains/sdk@0.2.0-alpha.1337

## 0.2.0-alpha.1336

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1336
  - @brains/contracts@0.2.0-alpha.1336
  - @brains/utils@0.2.0-alpha.1336

## 0.2.0-alpha.1335

### Patch Changes

- Updated dependencies [[`2d489d1`](https://github.com/rizom-ai/brains/commit/2d489d140dcf5a7e165014896bfbaff9df57c73d)]:
  - @brains/sdk@0.2.0-alpha.1335
  - @brains/contracts@0.2.0-alpha.1335
  - @brains/utils@0.2.0-alpha.1335

## 0.2.0-alpha.1334

### Patch Changes

- [#2202](https://github.com/rizom-ai/brains/pull/2202) [`dccbd86`](https://github.com/rizom-ai/brains/commit/dccbd86e15c220185667b51febc84030a3ab6ddf) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Failed sign-ins can no longer fill **Access activity** or the brain's database. Anyone could send wrong passkeys, or made-up returns from another brain, without end, and each one got an entry of its own. Now the first 20 failures of a day are listed (5 from one network), and the rest share one entry that says how many there were at least. After 30 failures in ten minutes from one network, or 1,000 from all of them, nothing more is written down and a wrong passkey is answered with "too many requests". A passkey that belongs to the brain always signs in, also from a network that used up its limit, and setup links keep working.
- Updated dependencies [[`2fe6fd8`](https://github.com/rizom-ai/brains/commit/2fe6fd8a0ffade0382524023be055b1325f1e768), [`6919c88`](https://github.com/rizom-ai/brains/commit/6919c885131914f44b615586d0f0b46f3dfb2cda)]:
  - @brains/contracts@0.2.0-alpha.1334
  - @brains/utils@0.2.0-alpha.1334
  - @brains/sdk@0.2.0-alpha.1334

## 0.2.0-alpha.1333

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1333
  - @brains/contracts@0.2.0-alpha.1333
  - @brains/utils@0.2.0-alpha.1333

## 0.2.0-alpha.1332

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1332
  - @brains/contracts@0.2.0-alpha.1332
  - @brains/utils@0.2.0-alpha.1332

## 0.2.0-alpha.1331

### Patch Changes

- Updated dependencies [[`3d0feee`](https://github.com/rizom-ai/brains/commit/3d0feee3ccbf26c2e31f19a5a67a9159676bf253)]:
  - @brains/utils@0.2.0-alpha.1331
  - @brains/sdk@0.2.0-alpha.1331
  - @brains/contracts@0.2.0-alpha.1331

## 0.2.0-alpha.1330

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1330
  - @brains/contracts@0.2.0-alpha.1330
  - @brains/utils@0.2.0-alpha.1330

## 0.2.0-alpha.1329

### Patch Changes

- Updated dependencies [[`4d1b89d`](https://github.com/rizom-ai/brains/commit/4d1b89dcc0a89a1088b561afbb20a8554ddb71ba)]:
  - @brains/contracts@0.2.0-alpha.1329
  - @brains/sdk@0.2.0-alpha.1329
  - @brains/utils@0.2.0-alpha.1329

## 0.2.0-alpha.1328

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1328
  - @brains/contracts@0.2.0-alpha.1328
  - @brains/utils@0.2.0-alpha.1328

## 0.2.0-alpha.1327

### Patch Changes

- Updated dependencies [[`90e364f`](https://github.com/rizom-ai/brains/commit/90e364f323e6aecf3e1e1720e57646ad4d92dcb5)]:
  - @brains/utils@0.2.0-alpha.1327
  - @brains/contracts@0.2.0-alpha.1327
  - @brains/sdk@0.2.0-alpha.1327

## 0.2.0-alpha.1326

### Patch Changes

- Updated dependencies [[`49c0851`](https://github.com/rizom-ai/brains/commit/49c0851032ecbc048f08aa3975628b7d7dedf709)]:
  - @brains/contracts@0.2.0-alpha.1326
  - @brains/utils@0.2.0-alpha.1326
  - @brains/sdk@0.2.0-alpha.1326

## 0.2.0-alpha.1325

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1325
  - @brains/contracts@0.2.0-alpha.1325
  - @brains/utils@0.2.0-alpha.1325

## 0.2.0-alpha.1324

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1324
  - @brains/contracts@0.2.0-alpha.1324
  - @brains/utils@0.2.0-alpha.1324

## 0.2.0-alpha.1323

### Patch Changes

- Updated dependencies [[`01a0985`](https://github.com/rizom-ai/brains/commit/01a0985dcca0b01918c8580e0570ee6055d5594a)]:
  - @brains/utils@0.2.0-alpha.1323
  - @brains/sdk@0.2.0-alpha.1323
  - @brains/contracts@0.2.0-alpha.1323

## 0.2.0-alpha.1322

### Patch Changes

- [#2179](https://github.com/rizom-ai/brains/pull/2179) [`4cacfeb`](https://github.com/rizom-ai/brains/commit/4cacfeb94af485d090f28feb1dd3defc75a1796c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - One long title or name, or one list with more rows than a page has room for, no longer closes a whole Studio page or empties a dashboard widget. The page shows the text shortened, or the first rows with a notice saying how many there are.

  People and Memory list their entries a page at a time. Entries with a long id keep their links. A person's display name can be up to 160 characters, and a longer one is refused where it is set.

- Updated dependencies [[`4cacfeb`](https://github.com/rizom-ai/brains/commit/4cacfeb94af485d090f28feb1dd3defc75a1796c)]:
  - @brains/contracts@0.2.0-alpha.1322
  - @brains/sdk@0.2.0-alpha.1322
  - @brains/utils@0.2.0-alpha.1322

## 0.2.0-alpha.1321

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1321
  - @brains/contracts@0.2.0-alpha.1321
  - @brains/utils@0.2.0-alpha.1321

## 0.2.0-alpha.1320

### Patch Changes

- Updated dependencies [[`82cabaf`](https://github.com/rizom-ai/brains/commit/82cabafa11d9e9f0a01c3d996ec31611e67d7cb3), [`9985f8d`](https://github.com/rizom-ai/brains/commit/9985f8d4f5610d96407bcda981a32b306a8aead4)]:
  - @brains/contracts@0.2.0-alpha.1320
  - @brains/sdk@0.2.0-alpha.1320
  - @brains/utils@0.2.0-alpha.1320

## 0.2.0-alpha.1319

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1319
  - @brains/contracts@0.2.0-alpha.1319
  - @brains/utils@0.2.0-alpha.1319

## 0.2.0-alpha.1318

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1318
  - @brains/contracts@0.2.0-alpha.1318
  - @brains/utils@0.2.0-alpha.1318

## 0.2.0-alpha.1317

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1317
  - @brains/contracts@0.2.0-alpha.1317
  - @brains/utils@0.2.0-alpha.1317

## 0.2.0-alpha.1316

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1316
  - @brains/contracts@0.2.0-alpha.1316
  - @brains/utils@0.2.0-alpha.1316

## 0.2.0-alpha.1315

### Patch Changes

- Updated dependencies [[`b1e3b74`](https://github.com/rizom-ai/brains/commit/b1e3b74a77c1a1de39275dc2bc25e15484f551f6), [`3d41b1b`](https://github.com/rizom-ai/brains/commit/3d41b1bc4e2dfcde946fb50e47779cbd41af63f4)]:
  - @brains/utils@0.2.0-alpha.1315
  - @brains/sdk@0.2.0-alpha.1315
  - @brains/contracts@0.2.0-alpha.1315

## 0.2.0-alpha.1314

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1314
  - @brains/contracts@0.2.0-alpha.1314
  - @brains/utils@0.2.0-alpha.1314

## 0.2.0-alpha.1313

### Patch Changes

- Updated dependencies [[`6d7061f`](https://github.com/rizom-ai/brains/commit/6d7061f8be7c784564d94672f662d7e24dd60f9b)]:
  - @brains/contracts@0.2.0-alpha.1313
  - @brains/utils@0.2.0-alpha.1313
  - @brains/sdk@0.2.0-alpha.1313

## 0.2.0-alpha.1312

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1312
  - @brains/contracts@0.2.0-alpha.1312
  - @brains/utils@0.2.0-alpha.1312

## 0.2.0-alpha.1311

### Patch Changes

- Updated dependencies [[`83d1988`](https://github.com/rizom-ai/brains/commit/83d198857027cb15f0bf7c8dd5bb4e492b35c471)]:
  - @brains/contracts@0.2.0-alpha.1311
  - @brains/sdk@0.2.0-alpha.1311
  - @brains/utils@0.2.0-alpha.1311

## 0.2.0-alpha.1310

### Patch Changes

- [#2159](https://github.com/rizom-ai/brains/pull/2159) [`4883bd5`](https://github.com/rizom-ai/brains/commit/4883bd52b121bbce395a25c53772196e601fe549) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Studio's menu has seven sections: Home, Work, Library, Publishing, Chat, Brain and Settings. Every page has one place and one name, the same in the menu, in the path at the top and in search. A section's name opens its own page: Work shows what is due and what moved, Library the newest entries, Publishing what is on its way out and what went out. The arrow beside a name lists the section's pages without leaving where you are.

  Pages about one thing are now tabs of one page, such as Identity. A page's settings are behind ••• beside the path. On a phone, ☰ opens the same menu. Projects can also be seen as a board, and the publishing queue as a board or a calendar. Administration is now called People, Content sync is Sync, Publishing is Queue and History is Activity. Decisions and newsletters are listed by their title everywhere instead of their file name.

- Updated dependencies [[`4883bd5`](https://github.com/rizom-ai/brains/commit/4883bd52b121bbce395a25c53772196e601fe549)]:
  - @brains/contracts@0.2.0-alpha.1310
  - @brains/sdk@0.2.0-alpha.1310
  - @brains/utils@0.2.0-alpha.1310

## 0.2.0-alpha.1309

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1309
  - @brains/contracts@0.2.0-alpha.1309
  - @brains/utils@0.2.0-alpha.1309

## 0.2.0-alpha.1308

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1308
  - @brains/contracts@0.2.0-alpha.1308
  - @brains/utils@0.2.0-alpha.1308

## 0.2.0-alpha.1307

### Patch Changes

- Updated dependencies [[`0b76a80`](https://github.com/rizom-ai/brains/commit/0b76a803cc953060d04506654327b6c482106841)]:
  - @brains/sdk@0.2.0-alpha.1307
  - @brains/contracts@0.2.0-alpha.1307
  - @brains/utils@0.2.0-alpha.1307

## 0.2.0-alpha.1306

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1306
  - @brains/contracts@0.2.0-alpha.1306
  - @brains/utils@0.2.0-alpha.1306

## 0.2.0-alpha.1305

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1305
  - @brains/contracts@0.2.0-alpha.1305
  - @brains/utils@0.2.0-alpha.1305

## 0.2.0-alpha.1304

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1304
  - @brains/contracts@0.2.0-alpha.1304
  - @brains/utils@0.2.0-alpha.1304

## 0.2.0-alpha.1303

### Patch Changes

- Updated dependencies [[`c712559`](https://github.com/rizom-ai/brains/commit/c7125598aac4b58bbd33fe6da9a620a7ecb16fb1)]:
  - @brains/contracts@0.2.0-alpha.1303
  - @brains/utils@0.2.0-alpha.1303
  - @brains/sdk@0.2.0-alpha.1303

## 0.2.0-alpha.1302

### Patch Changes

- Updated dependencies [[`71cb95b`](https://github.com/rizom-ai/brains/commit/71cb95b9e2ac5a6eccc5fcea46a6cba5fcaed13b)]:
  - @brains/contracts@0.2.0-alpha.1302
  - @brains/sdk@0.2.0-alpha.1302
  - @brains/utils@0.2.0-alpha.1302

## 0.2.0-alpha.1301

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1301
  - @brains/contracts@0.2.0-alpha.1301
  - @brains/utils@0.2.0-alpha.1301

## 0.2.0-alpha.1300

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1300
  - @brains/contracts@0.2.0-alpha.1300
  - @brains/utils@0.2.0-alpha.1300

## 0.2.0-alpha.1299

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1299
  - @brains/contracts@0.2.0-alpha.1299
  - @brains/utils@0.2.0-alpha.1299

## 0.2.0-alpha.1298

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1298
  - @brains/contracts@0.2.0-alpha.1298
  - @brains/utils@0.2.0-alpha.1298

## 0.2.0-alpha.1297

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1297
  - @brains/contracts@0.2.0-alpha.1297
  - @brains/utils@0.2.0-alpha.1297

## 0.2.0-alpha.1296

### Patch Changes

- Updated dependencies [[`ac1949a`](https://github.com/rizom-ai/brains/commit/ac1949aa065dd8dd138d0485baf54bc1985b3dea)]:
  - @brains/contracts@0.2.0-alpha.1296
  - @brains/sdk@0.2.0-alpha.1296
  - @brains/utils@0.2.0-alpha.1296

## 0.2.0-alpha.1295

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1295
  - @brains/contracts@0.2.0-alpha.1295
  - @brains/utils@0.2.0-alpha.1295

## 0.2.0-alpha.1294

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1294
  - @brains/contracts@0.2.0-alpha.1294
  - @brains/utils@0.2.0-alpha.1294

## 0.2.0-alpha.1293

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1293
  - @brains/contracts@0.2.0-alpha.1293
  - @brains/utils@0.2.0-alpha.1293

## 0.2.0-alpha.1292

### Patch Changes

- Updated dependencies [[`1de49c2`](https://github.com/rizom-ai/brains/commit/1de49c221bbcbf3472504c9ac41b0c4e52e04164)]:
  - @brains/contracts@0.2.0-alpha.1292
  - @brains/sdk@0.2.0-alpha.1292
  - @brains/utils@0.2.0-alpha.1292

## 0.2.0-alpha.1291

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1291
  - @brains/contracts@0.2.0-alpha.1291
  - @brains/utils@0.2.0-alpha.1291

## 0.2.0-alpha.1290

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1290
  - @brains/contracts@0.2.0-alpha.1290
  - @brains/utils@0.2.0-alpha.1290

## 0.2.0-alpha.1289

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1289
  - @brains/contracts@0.2.0-alpha.1289
  - @brains/utils@0.2.0-alpha.1289

## 0.2.0-alpha.1288

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1288
  - @brains/contracts@0.2.0-alpha.1288
  - @brains/utils@0.2.0-alpha.1288

## 0.2.0-alpha.1287

### Patch Changes

- Updated dependencies [[`50aa052`](https://github.com/rizom-ai/brains/commit/50aa0521376485f6407057d279c0eb9193195f6c)]:
  - @brains/sdk@0.2.0-alpha.1287
  - @brains/contracts@0.2.0-alpha.1287
  - @brains/utils@0.2.0-alpha.1287

## 0.2.0-alpha.1286

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1286
  - @brains/contracts@0.2.0-alpha.1286
  - @brains/utils@0.2.0-alpha.1286

## 0.2.0-alpha.1285

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1285
  - @brains/contracts@0.2.0-alpha.1285
  - @brains/utils@0.2.0-alpha.1285

## 0.2.0-alpha.1284

### Patch Changes

- Updated dependencies [[`c501c01`](https://github.com/rizom-ai/brains/commit/c501c01f3e7bed44797a0ea54e23b144a3a2fafb)]:
  - @brains/utils@0.2.0-alpha.1284
  - @brains/sdk@0.2.0-alpha.1284
  - @brains/contracts@0.2.0-alpha.1284

## 0.2.0-alpha.1283

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1283
  - @brains/contracts@0.2.0-alpha.1283
  - @brains/utils@0.2.0-alpha.1283

## 0.2.0-alpha.1282

### Patch Changes

- Updated dependencies [[`d3f2822`](https://github.com/rizom-ai/brains/commit/d3f2822882a16960deb769309fd81e555c1fe812)]:
  - @brains/contracts@0.2.0-alpha.1282
  - @brains/sdk@0.2.0-alpha.1282
  - @brains/utils@0.2.0-alpha.1282

## 0.2.0-alpha.1281

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1281
  - @brains/contracts@0.2.0-alpha.1281
  - @brains/utils@0.2.0-alpha.1281

## 0.2.0-alpha.1280

### Patch Changes

- Updated dependencies [[`dae4710`](https://github.com/rizom-ai/brains/commit/dae47107f43bea8127ea9c5a7cdfe7059edc0d8c)]:
  - @brains/contracts@0.2.0-alpha.1280
  - @brains/sdk@0.2.0-alpha.1280
  - @brains/utils@0.2.0-alpha.1280

## 0.2.0-alpha.1279

### Patch Changes

- Updated dependencies [[`2bdee85`](https://github.com/rizom-ai/brains/commit/2bdee85435b05d9cd307fdf6a98b2d77dc89d64a)]:
  - @brains/sdk@0.2.0-alpha.1279
  - @brains/contracts@0.2.0-alpha.1279
  - @brains/utils@0.2.0-alpha.1279

## 0.2.0-alpha.1278

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1278
  - @brains/contracts@0.2.0-alpha.1278
  - @brains/utils@0.2.0-alpha.1278

## 0.2.0-alpha.1277

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1277
  - @brains/contracts@0.2.0-alpha.1277
  - @brains/utils@0.2.0-alpha.1277

## 0.2.0-alpha.1276

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1276
  - @brains/contracts@0.2.0-alpha.1276
  - @brains/utils@0.2.0-alpha.1276

## 0.2.0-alpha.1275

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1275
  - @brains/contracts@0.2.0-alpha.1275
  - @brains/utils@0.2.0-alpha.1275

## 0.2.0-alpha.1274

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1274
  - @brains/contracts@0.2.0-alpha.1274
  - @brains/utils@0.2.0-alpha.1274

## 0.2.0-alpha.1273

### Patch Changes

- Updated dependencies [[`01914a6`](https://github.com/rizom-ai/brains/commit/01914a6b14396b94c8421a632471cc5c2414d741)]:
  - @brains/contracts@0.2.0-alpha.1273
  - @brains/sdk@0.2.0-alpha.1273
  - @brains/utils@0.2.0-alpha.1273

## 0.2.0-alpha.1272

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1272
  - @brains/contracts@0.2.0-alpha.1272
  - @brains/utils@0.2.0-alpha.1272

## 0.2.0-alpha.1271

### Patch Changes

- Updated dependencies [[`5fab596`](https://github.com/rizom-ai/brains/commit/5fab596504979290360ac4f17f8cc21118beea8a), [`38fb9c8`](https://github.com/rizom-ai/brains/commit/38fb9c871d0f5462c6da10dfaee828c4bce47cb3)]:
  - @brains/contracts@0.2.0-alpha.1271
  - @brains/utils@0.2.0-alpha.1271
  - @brains/sdk@0.2.0-alpha.1271

## 0.2.0-alpha.1270

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1270
  - @brains/contracts@0.2.0-alpha.1270
  - @brains/utils@0.2.0-alpha.1270

## 0.2.0-alpha.1269

### Patch Changes

- Updated dependencies [[`2ead0d0`](https://github.com/rizom-ai/brains/commit/2ead0d024242effe14bad40ce68f3263f81f5b20)]:
  - @brains/contracts@0.2.0-alpha.1269
  - @brains/sdk@0.2.0-alpha.1269
  - @brains/utils@0.2.0-alpha.1269

## 0.2.0-alpha.1268

### Patch Changes

- Updated dependencies [[`1930b86`](https://github.com/rizom-ai/brains/commit/1930b868b0775ad18ef17321408e0c6e026b34d0)]:
  - @brains/contracts@0.2.0-alpha.1268
  - @brains/sdk@0.2.0-alpha.1268
  - @brains/utils@0.2.0-alpha.1268

## 0.2.0-alpha.1267

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1267
  - @brains/contracts@0.2.0-alpha.1267
  - @brains/utils@0.2.0-alpha.1267

## 0.2.0-alpha.1266

### Patch Changes

- Updated dependencies [[`48feaed`](https://github.com/rizom-ai/brains/commit/48feaed2260a46a3cda68e48af26f0d0cb110226)]:
  - @brains/contracts@0.2.0-alpha.1266
  - @brains/utils@0.2.0-alpha.1266
  - @brains/sdk@0.2.0-alpha.1266

## 0.2.0-alpha.1265

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1265
  - @brains/contracts@0.2.0-alpha.1265
  - @brains/utils@0.2.0-alpha.1265

## 0.2.0-alpha.1264

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1264
  - @brains/contracts@0.2.0-alpha.1264
  - @brains/utils@0.2.0-alpha.1264

## 0.2.0-alpha.1263

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1263
  - @brains/contracts@0.2.0-alpha.1263
  - @brains/utils@0.2.0-alpha.1263

## 0.2.0-alpha.1262

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1262
  - @brains/contracts@0.2.0-alpha.1262
  - @brains/utils@0.2.0-alpha.1262

## 0.2.0-alpha.1261

### Patch Changes

- Updated dependencies [[`6337b44`](https://github.com/rizom-ai/brains/commit/6337b441292c78843f4bbf587b24e483fbd5178c)]:
  - @brains/utils@0.2.0-alpha.1261
  - @brains/sdk@0.2.0-alpha.1261
  - @brains/contracts@0.2.0-alpha.1261

## 0.2.0-alpha.1260

### Patch Changes

- Updated dependencies [[`cfeac43`](https://github.com/rizom-ai/brains/commit/cfeac436d4cf4c4d0f76afa8deccc2a80ddd81c8)]:
  - @brains/contracts@0.2.0-alpha.1260
  - @brains/sdk@0.2.0-alpha.1260
  - @brains/utils@0.2.0-alpha.1260

## 0.2.0-alpha.1259

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1259
  - @brains/contracts@0.2.0-alpha.1259
  - @brains/utils@0.2.0-alpha.1259

## 0.2.0-alpha.1258

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1258
  - @brains/contracts@0.2.0-alpha.1258
  - @brains/utils@0.2.0-alpha.1258

## 0.2.0-alpha.1257

### Patch Changes

- Updated dependencies [[`243a4e0`](https://github.com/rizom-ai/brains/commit/243a4e0a2648ded52e107c97d03df4512b2b5a13)]:
  - @brains/contracts@0.2.0-alpha.1257
  - @brains/sdk@0.2.0-alpha.1257
  - @brains/utils@0.2.0-alpha.1257

## 0.2.0-alpha.1256

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1256
  - @brains/contracts@0.2.0-alpha.1256
  - @brains/utils@0.2.0-alpha.1256

## 0.2.0-alpha.1255

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1255
  - @brains/contracts@0.2.0-alpha.1255
  - @brains/utils@0.2.0-alpha.1255

## 0.2.0-alpha.1254

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1254
  - @brains/contracts@0.2.0-alpha.1254
  - @brains/utils@0.2.0-alpha.1254

## 0.2.0-alpha.1253

### Patch Changes

- Updated dependencies [[`d841daf`](https://github.com/rizom-ai/brains/commit/d841dafd75d5d2fbb69c5abb770778531a271277)]:
  - @brains/contracts@0.2.0-alpha.1253
  - @brains/sdk@0.2.0-alpha.1253
  - @brains/utils@0.2.0-alpha.1253

## 0.2.0-alpha.1252

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1252
  - @brains/contracts@0.2.0-alpha.1252
  - @brains/utils@0.2.0-alpha.1252

## 0.2.0-alpha.1251

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1251
  - @brains/contracts@0.2.0-alpha.1251
  - @brains/utils@0.2.0-alpha.1251

## 0.2.0-alpha.1250

### Patch Changes

- Updated dependencies [[`2b6b5e0`](https://github.com/rizom-ai/brains/commit/2b6b5e022d4f2d47862c78a1b19f5dee095f3540)]:
  - @brains/contracts@0.2.0-alpha.1250
  - @brains/sdk@0.2.0-alpha.1250
  - @brains/utils@0.2.0-alpha.1250

## 0.2.0-alpha.1249

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.1249
  - @brains/sdk@0.2.0-alpha.1249
  - @brains/utils@0.2.0-alpha.1249

## 0.2.0-alpha.1248

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1248
  - @brains/contracts@0.2.0-alpha.1248
  - @brains/utils@0.2.0-alpha.1248

## 0.2.0-alpha.1247

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1247
  - @brains/contracts@0.2.0-alpha.1247
  - @brains/utils@0.2.0-alpha.1247

## 0.2.0-alpha.1246

### Patch Changes

- Updated dependencies [[`1a97837`](https://github.com/rizom-ai/brains/commit/1a97837a0b77c861bd998974f5cbdd6bc3d157c3)]:
  - @brains/contracts@0.2.0-alpha.1246
  - @brains/sdk@0.2.0-alpha.1246
  - @brains/utils@0.2.0-alpha.1246

## 0.2.0-alpha.1245

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1245
  - @brains/contracts@0.2.0-alpha.1245
  - @brains/utils@0.2.0-alpha.1245

## 0.2.0-alpha.1244

### Patch Changes

- Updated dependencies [[`a305067`](https://github.com/rizom-ai/brains/commit/a3050675012185e7a9f93b1a8400903337c80a33)]:
  - @brains/utils@0.2.0-alpha.1244
  - @brains/sdk@0.2.0-alpha.1244
  - @brains/contracts@0.2.0-alpha.1244

## 0.2.0-alpha.1243

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1243
  - @brains/contracts@0.2.0-alpha.1243
  - @brains/utils@0.2.0-alpha.1243

## 0.2.0-alpha.1242

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1242
  - @brains/contracts@0.2.0-alpha.1242
  - @brains/utils@0.2.0-alpha.1242

## 0.2.0-alpha.1241

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1241
  - @brains/contracts@0.2.0-alpha.1241
  - @brains/utils@0.2.0-alpha.1241

## 0.2.0-alpha.1240

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1240
  - @brains/contracts@0.2.0-alpha.1240
  - @brains/utils@0.2.0-alpha.1240

## 0.2.0-alpha.1239

### Patch Changes

- Updated dependencies [[`cbd4d5a`](https://github.com/rizom-ai/brains/commit/cbd4d5a0952fe53e34b12e1fac46843106495f4f)]:
  - @brains/utils@0.2.0-alpha.1239
  - @brains/sdk@0.2.0-alpha.1239
  - @brains/contracts@0.2.0-alpha.1239

## 0.2.0-alpha.1238

### Patch Changes

- Updated dependencies [[`3d25131`](https://github.com/rizom-ai/brains/commit/3d25131b83074cf4707c304b8d4b7e68870234a3)]:
  - @brains/utils@0.2.0-alpha.1238
  - @brains/sdk@0.2.0-alpha.1238
  - @brains/contracts@0.2.0-alpha.1238

## 0.2.0-alpha.1237

### Patch Changes

- Updated dependencies [[`a150aa4`](https://github.com/rizom-ai/brains/commit/a150aa4a29a3b76193ad691e29ea8d5b99a8e348)]:
  - @brains/sdk@0.2.0-alpha.1237
  - @brains/contracts@0.2.0-alpha.1237
  - @brains/utils@0.2.0-alpha.1237

## 0.2.0-alpha.1236

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1236
  - @brains/contracts@0.2.0-alpha.1236
  - @brains/utils@0.2.0-alpha.1236

## 0.2.0-alpha.1235

### Patch Changes

- Updated dependencies [[`2897cec`](https://github.com/rizom-ai/brains/commit/2897cec266fa6c849ebbbf5cd258bac26e6cd799)]:
  - @brains/contracts@0.2.0-alpha.1235
  - @brains/sdk@0.2.0-alpha.1235
  - @brains/utils@0.2.0-alpha.1235

## 0.2.0-alpha.1234

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1234
  - @brains/contracts@0.2.0-alpha.1234
  - @brains/utils@0.2.0-alpha.1234

## 0.2.0-alpha.1233

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1233
  - @brains/contracts@0.2.0-alpha.1233
  - @brains/utils@0.2.0-alpha.1233

## 0.2.0-alpha.1232

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1232
  - @brains/contracts@0.2.0-alpha.1232
  - @brains/utils@0.2.0-alpha.1232

## 0.2.0-alpha.1231

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1231
  - @brains/contracts@0.2.0-alpha.1231
  - @brains/utils@0.2.0-alpha.1231

## 0.2.0-alpha.1230

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1230
  - @brains/contracts@0.2.0-alpha.1230
  - @brains/utils@0.2.0-alpha.1230

## 0.2.0-alpha.1229

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1229
  - @brains/contracts@0.2.0-alpha.1229
  - @brains/utils@0.2.0-alpha.1229

## 0.2.0-alpha.1228

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1228
  - @brains/contracts@0.2.0-alpha.1228
  - @brains/utils@0.2.0-alpha.1228

## 0.2.0-alpha.1227

### Patch Changes

- Updated dependencies [[`3554ee1`](https://github.com/rizom-ai/brains/commit/3554ee11a4d77ce51548dec37c2b3ecf9018ebce)]:
  - @brains/sdk@0.2.0-alpha.1227
  - @brains/contracts@0.2.0-alpha.1227
  - @brains/utils@0.2.0-alpha.1227

## 0.2.0-alpha.1226

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1226
  - @brains/contracts@0.2.0-alpha.1226
  - @brains/utils@0.2.0-alpha.1226

## 0.2.0-alpha.1225

### Patch Changes

- Updated dependencies [[`e934570`](https://github.com/rizom-ai/brains/commit/e93457061fed259f8256bf2a77e065b171c1d3f0), [`a9d457e`](https://github.com/rizom-ai/brains/commit/a9d457e472a1bf1eb62de518983cf9815ac7beaa), [`3ee6d24`](https://github.com/rizom-ai/brains/commit/3ee6d24d506ea81520f6337481157659bde7c903)]:
  - @brains/contracts@0.2.0-alpha.1225
  - @brains/sdk@0.2.0-alpha.1225
  - @brains/utils@0.2.0-alpha.1225

## 0.2.0-alpha.1224

### Patch Changes

- Updated dependencies [[`d3144a1`](https://github.com/rizom-ai/brains/commit/d3144a1573eb34ab00e63e44180083f9a8002e33)]:
  - @brains/contracts@0.2.0-alpha.1224
  - @brains/sdk@0.2.0-alpha.1224
  - @brains/utils@0.2.0-alpha.1224

## 0.2.0-alpha.1223

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1223
  - @brains/contracts@0.2.0-alpha.1223
  - @brains/utils@0.2.0-alpha.1223

## 0.2.0-alpha.1222

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1222
  - @brains/contracts@0.2.0-alpha.1222
  - @brains/utils@0.2.0-alpha.1222

## 0.2.0-alpha.1221

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1221
  - @brains/contracts@0.2.0-alpha.1221
  - @brains/utils@0.2.0-alpha.1221

## 0.2.0-alpha.1220

### Patch Changes

- Updated dependencies [[`6597fdd`](https://github.com/rizom-ai/brains/commit/6597fdd9c58684dd53fe208aaa666aea85f81656), [`de78a6e`](https://github.com/rizom-ai/brains/commit/de78a6e2a79621aef3c6955e745d0c5fe2f130b3)]:
  - @brains/contracts@0.2.0-alpha.1220
  - @brains/utils@0.2.0-alpha.1220
  - @brains/sdk@0.2.0-alpha.1220

## 0.2.0-alpha.1219

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1219
  - @brains/contracts@0.2.0-alpha.1219
  - @brains/utils@0.2.0-alpha.1219

## 0.2.0-alpha.1218

### Patch Changes

- Updated dependencies [[`9373eb9`](https://github.com/rizom-ai/brains/commit/9373eb975b00a69391cc91720cccd8d26a4b194c)]:
  - @brains/utils@0.2.0-alpha.1218
  - @brains/sdk@0.2.0-alpha.1218
  - @brains/contracts@0.2.0-alpha.1218

## 0.2.0-alpha.1217

### Patch Changes

- Updated dependencies [[`11fc963`](https://github.com/rizom-ai/brains/commit/11fc96353b60baad22721fa74f4f55fd82ccfab2)]:
  - @brains/contracts@0.2.0-alpha.1217
  - @brains/sdk@0.2.0-alpha.1217
  - @brains/utils@0.2.0-alpha.1217

## 0.2.0-alpha.1216

### Patch Changes

- Updated dependencies [[`46b3c97`](https://github.com/rizom-ai/brains/commit/46b3c979433de0f9a076d8b27b10f186638debf3)]:
  - @brains/contracts@0.2.0-alpha.1216
  - @brains/sdk@0.2.0-alpha.1216
  - @brains/utils@0.2.0-alpha.1216

## 0.2.0-alpha.1215

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1215
  - @brains/contracts@0.2.0-alpha.1215
  - @brains/utils@0.2.0-alpha.1215

## 0.2.0-alpha.1214

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1214
  - @brains/contracts@0.2.0-alpha.1214
  - @brains/utils@0.2.0-alpha.1214

## 0.2.0-alpha.1213

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1213
  - @brains/contracts@0.2.0-alpha.1213
  - @brains/utils@0.2.0-alpha.1213

## 0.2.0-alpha.1212

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1212
  - @brains/contracts@0.2.0-alpha.1212
  - @brains/utils@0.2.0-alpha.1212

## 0.2.0-alpha.1211

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1211
  - @brains/contracts@0.2.0-alpha.1211
  - @brains/utils@0.2.0-alpha.1211

## 0.2.0-alpha.1210

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1210
  - @brains/contracts@0.2.0-alpha.1210
  - @brains/utils@0.2.0-alpha.1210

## 0.2.0-alpha.1209

### Patch Changes

- Updated dependencies [[`b981ead`](https://github.com/rizom-ai/brains/commit/b981ead656ce702293aeee686945a95a5c23b507), [`d449229`](https://github.com/rizom-ai/brains/commit/d44922915f6fd935979de1084d472337866f52e1), [`e7004bb`](https://github.com/rizom-ai/brains/commit/e7004bb103ace89107aed2d3c8b2bde005a3441e)]:
  - @brains/utils@0.2.0-alpha.1209
  - @brains/contracts@0.2.0-alpha.1209
  - @brains/sdk@0.2.0-alpha.1209

## 0.2.0-alpha.1208

### Patch Changes

- Updated dependencies [[`3017966`](https://github.com/rizom-ai/brains/commit/301796612877418df759158f8ddac70731c80eee)]:
  - @brains/utils@0.2.0-alpha.1208
  - @brains/sdk@0.2.0-alpha.1208
  - @brains/contracts@0.2.0-alpha.1208

## 0.2.0-alpha.1207

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1207
  - @brains/contracts@0.2.0-alpha.1207
  - @brains/utils@0.2.0-alpha.1207

## 0.2.0-alpha.1206

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1206
  - @brains/contracts@0.2.0-alpha.1206
  - @brains/utils@0.2.0-alpha.1206

## 0.2.0-alpha.1205

### Patch Changes

- Updated dependencies [[`0e391cb`](https://github.com/rizom-ai/brains/commit/0e391cb129ffcc1ac467eb378979346da15fbd63)]:
  - @brains/contracts@0.2.0-alpha.1205
  - @brains/sdk@0.2.0-alpha.1205
  - @brains/utils@0.2.0-alpha.1205

## 0.2.0-alpha.1204

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1204
  - @brains/contracts@0.2.0-alpha.1204
  - @brains/utils@0.2.0-alpha.1204

## 0.2.0-alpha.1203

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1203
  - @brains/contracts@0.2.0-alpha.1203
  - @brains/utils@0.2.0-alpha.1203

## 0.2.0-alpha.1202

### Patch Changes

- Updated dependencies [[`f322445`](https://github.com/rizom-ai/brains/commit/f3224458ade1eda6a6e19d945e5b4c933910e2f4), [`2e9beb4`](https://github.com/rizom-ai/brains/commit/2e9beb4fb7dbbf7f019cafe9ae2f44ed944e4d87)]:
  - @brains/contracts@0.2.0-alpha.1202
  - @brains/utils@0.2.0-alpha.1202
  - @brains/sdk@0.2.0-alpha.1202

## 0.2.0-alpha.1201

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1201
  - @brains/contracts@0.2.0-alpha.1201
  - @brains/utils@0.2.0-alpha.1201

## 0.2.0-alpha.1200

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1200
  - @brains/contracts@0.2.0-alpha.1200
  - @brains/utils@0.2.0-alpha.1200

## 0.2.0-alpha.1199

### Patch Changes

- Updated dependencies [[`adb4260`](https://github.com/rizom-ai/brains/commit/adb4260db07b4565f5fdeb73b6cf034a3b6ef35d)]:
  - @brains/contracts@0.2.0-alpha.1199
  - @brains/sdk@0.2.0-alpha.1199
  - @brains/utils@0.2.0-alpha.1199

## 0.2.0-alpha.1198

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1198
  - @brains/contracts@0.2.0-alpha.1198
  - @brains/utils@0.2.0-alpha.1198

## 0.2.0-alpha.1197

### Patch Changes

- Updated dependencies [[`b85dd62`](https://github.com/rizom-ai/brains/commit/b85dd620b03c5b724ff3f9ad51acc4b90d6d0647)]:
  - @brains/contracts@0.2.0-alpha.1197
  - @brains/sdk@0.2.0-alpha.1197
  - @brains/utils@0.2.0-alpha.1197

## 0.2.0-alpha.1196

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1196
  - @brains/contracts@0.2.0-alpha.1196
  - @brains/utils@0.2.0-alpha.1196

## 0.2.0-alpha.1195

### Patch Changes

- Updated dependencies [[`23b1085`](https://github.com/rizom-ai/brains/commit/23b1085581c0705f0cd04c60262a76ccef5486e7), [`8e4bafd`](https://github.com/rizom-ai/brains/commit/8e4bafd3bd679250feef454e2ae155435b3343ab), [`cd1a4b6`](https://github.com/rizom-ai/brains/commit/cd1a4b6ddc9a0e4869cd8075f6f7118fdbfa4dd5)]:
  - @brains/contracts@0.2.0-alpha.1195
  - @brains/sdk@0.2.0-alpha.1195
  - @brains/utils@0.2.0-alpha.1195

## 0.2.0-alpha.1194

### Patch Changes

- Updated dependencies [[`3c64e6b`](https://github.com/rizom-ai/brains/commit/3c64e6b67126529558824658dbbfaedea4be1bb2), [`8778dfa`](https://github.com/rizom-ai/brains/commit/8778dfa3ba839467a823f823fe647b0a3a791829), [`2cbd04e`](https://github.com/rizom-ai/brains/commit/2cbd04e1daf5cd3c14a2c5c724492b421d739e3e), [`eef6bca`](https://github.com/rizom-ai/brains/commit/eef6bcae218846d2edd27305e24d80d8d52aa3df)]:
  - @brains/contracts@0.2.0-alpha.1194
  - @brains/utils@0.2.0-alpha.1194
  - @brains/sdk@0.2.0-alpha.1194

## 0.2.0-alpha.1193

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1193
  - @brains/contracts@0.2.0-alpha.1193
  - @brains/utils@0.2.0-alpha.1193

## 0.2.0-alpha.1192

### Patch Changes

- [#1911](https://github.com/rizom-ai/brains/pull/1911) [`b16eb8f`](https://github.com/rizom-ai/brains/commit/b16eb8f8b92b7e2633b388ac9ef306245e03b984) Thanks [@yeehaa123](https://github.com/yeehaa123)! - On OpenAI, the chat agent loads the detailed Administration action form when needed instead of sending it on every Admin request. Access checks and approvals are unchanged. Small read tools remain directly available.
- Updated dependencies [[`d7d725c`](https://github.com/rizom-ai/brains/commit/d7d725c5c1079f31bdd590dfa8b24b875a733c34)]:
  - @brains/contracts@0.2.0-alpha.1192
  - @brains/sdk@0.2.0-alpha.1192
  - @brains/utils@0.2.0-alpha.1192

## 0.2.0-alpha.1191

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1191
  - @brains/contracts@0.2.0-alpha.1191
  - @brains/utils@0.2.0-alpha.1191

## 0.2.0-alpha.1190

### Patch Changes

- Updated dependencies [[`b61d2b9`](https://github.com/rizom-ai/brains/commit/b61d2b9e52fee08251882a73d85497a521f2f43b)]:
  - @brains/contracts@0.2.0-alpha.1190
  - @brains/sdk@0.2.0-alpha.1190
  - @brains/utils@0.2.0-alpha.1190

## 0.2.0-alpha.1189

### Patch Changes

- Updated dependencies [[`8b5e2f3`](https://github.com/rizom-ai/brains/commit/8b5e2f321154042370fcea27f5b18231ff8cfc45)]:
  - @brains/contracts@0.2.0-alpha.1189
  - @brains/sdk@0.2.0-alpha.1189
  - @brains/utils@0.2.0-alpha.1189

## 0.2.0-alpha.1188

### Patch Changes

- Updated dependencies [[`7552b5f`](https://github.com/rizom-ai/brains/commit/7552b5fadf8d6b330a7ac6e41d10534d2b8a14f6)]:
  - @brains/contracts@0.2.0-alpha.1188
  - @brains/sdk@0.2.0-alpha.1188
  - @brains/utils@0.2.0-alpha.1188

## 0.2.0-alpha.1187

### Patch Changes

- Updated dependencies [[`d8aaab0`](https://github.com/rizom-ai/brains/commit/d8aaab0e7d9adda94218c1287c190425116644e0)]:
  - @brains/contracts@0.2.0-alpha.1187
  - @brains/sdk@0.2.0-alpha.1187
  - @brains/utils@0.2.0-alpha.1187

## 0.2.0-alpha.1186

### Patch Changes

- Updated dependencies [[`2ccf956`](https://github.com/rizom-ai/brains/commit/2ccf9569923ef1893f7f75337e15019e7909803b)]:
  - @brains/utils@0.2.0-alpha.1186
  - @brains/sdk@0.2.0-alpha.1186
  - @brains/contracts@0.2.0-alpha.1186

## 0.2.0-alpha.1185

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1185
  - @brains/contracts@0.2.0-alpha.1185
  - @brains/utils@0.2.0-alpha.1185

## 0.2.0-alpha.1184

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.1184
  - @brains/sdk@0.2.0-alpha.1184
  - @brains/utils@0.2.0-alpha.1184

## 0.2.0-alpha.1183

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1183
  - @brains/contracts@0.2.0-alpha.1183
  - @brains/utils@0.2.0-alpha.1183

## 0.2.0-alpha.1182

### Patch Changes

- Updated dependencies [[`84bd71b`](https://github.com/rizom-ai/brains/commit/84bd71b0de75a05e6a2b8094f3c06e540cc77782)]:
  - @brains/contracts@0.2.0-alpha.1182
  - @brains/sdk@0.2.0-alpha.1182
  - @brains/utils@0.2.0-alpha.1182

## 0.2.0-alpha.1181

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1181
  - @brains/contracts@0.2.0-alpha.1181
  - @brains/utils@0.2.0-alpha.1181

## 0.2.0-alpha.1180

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1180
  - @brains/contracts@0.2.0-alpha.1180
  - @brains/utils@0.2.0-alpha.1180

## 0.2.0-alpha.1179

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1179
  - @brains/contracts@0.2.0-alpha.1179
  - @brains/utils@0.2.0-alpha.1179

## 0.2.0-alpha.1178

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1178
  - @brains/contracts@0.2.0-alpha.1178
  - @brains/utils@0.2.0-alpha.1178

## 0.2.0-alpha.1177

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1177
  - @brains/contracts@0.2.0-alpha.1177
  - @brains/utils@0.2.0-alpha.1177

## 0.2.0-alpha.1176

### Patch Changes

- Updated dependencies [[`79e3545`](https://github.com/rizom-ai/brains/commit/79e35456c0ba8121942c209e10422f7845d89cac)]:
  - @brains/contracts@0.2.0-alpha.1176
  - @brains/sdk@0.2.0-alpha.1176
  - @brains/utils@0.2.0-alpha.1176

## 0.2.0-alpha.1175

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1175
  - @brains/contracts@0.2.0-alpha.1175
  - @brains/utils@0.2.0-alpha.1175

## 0.2.0-alpha.1174

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1174
  - @brains/contracts@0.2.0-alpha.1174
  - @brains/utils@0.2.0-alpha.1174

## 0.2.0-alpha.1173

### Patch Changes

- Updated dependencies [[`09430c3`](https://github.com/rizom-ai/brains/commit/09430c3e0a644babb7812055643bb8e08f7b873a), [`54ac68a`](https://github.com/rizom-ai/brains/commit/54ac68a06f48ce8c4e63133f9ef09e7af2fd8bb5)]:
  - @brains/utils@0.2.0-alpha.1173
  - @brains/contracts@0.2.0-alpha.1173
  - @brains/sdk@0.2.0-alpha.1173

## 0.2.0-alpha.1172

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1172
  - @brains/contracts@0.2.0-alpha.1172
  - @brains/utils@0.2.0-alpha.1172

## 0.2.0-alpha.1171

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1171
  - @brains/contracts@0.2.0-alpha.1171
  - @brains/utils@0.2.0-alpha.1171

## 0.2.0-alpha.1170

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1170
  - @brains/contracts@0.2.0-alpha.1170
  - @brains/utils@0.2.0-alpha.1170

## 0.2.0-alpha.1169

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1169
  - @brains/contracts@0.2.0-alpha.1169
  - @brains/utils@0.2.0-alpha.1169

## 0.2.0-alpha.1168

### Patch Changes

- Updated dependencies [[`6efcee2`](https://github.com/rizom-ai/brains/commit/6efcee2bff413db77f45147a5fc3dc30dbfe61d6), [`52cbc87`](https://github.com/rizom-ai/brains/commit/52cbc87e80e8da297fceebad43ba5625f3730fda)]:
  - @brains/contracts@0.2.0-alpha.1168
  - @brains/utils@0.2.0-alpha.1168
  - @brains/sdk@0.2.0-alpha.1168

## 0.2.0-alpha.1167

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1167
  - @brains/contracts@0.2.0-alpha.1167
  - @brains/utils@0.2.0-alpha.1167

## 0.2.0-alpha.1166

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1166
  - @brains/contracts@0.2.0-alpha.1166
  - @brains/utils@0.2.0-alpha.1166

## 0.2.0-alpha.1165

### Patch Changes

- Updated dependencies [[`7a5a795`](https://github.com/rizom-ai/brains/commit/7a5a7953dbb8f0212fdbc6a2189a72071afa4212)]:
  - @brains/contracts@0.2.0-alpha.1165
  - @brains/sdk@0.2.0-alpha.1165
  - @brains/utils@0.2.0-alpha.1165

## 0.2.0-alpha.1164

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1164
  - @brains/contracts@0.2.0-alpha.1164
  - @brains/utils@0.2.0-alpha.1164

## 0.2.0-alpha.1163

### Patch Changes

- Updated dependencies [[`73707b2`](https://github.com/rizom-ai/brains/commit/73707b2391673b8e778e191cea4f32d602857d03)]:
  - @brains/contracts@0.2.0-alpha.1163
  - @brains/sdk@0.2.0-alpha.1163
  - @brains/utils@0.2.0-alpha.1163

## 0.2.0-alpha.1162

### Patch Changes

- Updated dependencies [[`0ab7739`](https://github.com/rizom-ai/brains/commit/0ab77395c6168312a1d9008cea940bd318ee0e76)]:
  - @brains/contracts@0.2.0-alpha.1162
  - @brains/sdk@0.2.0-alpha.1162
  - @brains/utils@0.2.0-alpha.1162

## 0.2.0-alpha.1161

### Patch Changes

- Updated dependencies [[`a166ff7`](https://github.com/rizom-ai/brains/commit/a166ff7ce2944883ae588ea9bfb6688737b37501)]:
  - @brains/contracts@0.2.0-alpha.1161
  - @brains/sdk@0.2.0-alpha.1161
  - @brains/utils@0.2.0-alpha.1161

## 0.2.0-alpha.1160

### Patch Changes

- [#1814](https://github.com/rizom-ai/brains/pull/1814) [`e29e759`](https://github.com/rizom-ai/brains/commit/e29e7596905e368abd145a07da2863355c7ec213) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Admins can share a record with a group of people at once. Create a group such as Board under **Administration → Groups** and add its members, then choose the group in a record's **Share** dialog, which lists who is in it. Membership is live: someone added to the group later reads everything already shared with it, and someone removed from it stops reading those records. Current members are sent the same private notice as individual readers.
- Updated dependencies [[`e29e759`](https://github.com/rizom-ai/brains/commit/e29e7596905e368abd145a07da2863355c7ec213)]:
  - @brains/contracts@0.2.0-alpha.1160
  - @brains/sdk@0.2.0-alpha.1160
  - @brains/utils@0.2.0-alpha.1160

## 0.2.0-alpha.1159

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1159
  - @brains/contracts@0.2.0-alpha.1159
  - @brains/utils@0.2.0-alpha.1159

## 0.2.0-alpha.1158

### Patch Changes

- Updated dependencies [[`cd0f4b8`](https://github.com/rizom-ai/brains/commit/cd0f4b89a6353f67e75a15d5ae52a9f4bc7e96a5)]:
  - @brains/contracts@0.2.0-alpha.1158
  - @brains/sdk@0.2.0-alpha.1158
  - @brains/utils@0.2.0-alpha.1158

## 0.2.0-alpha.1157

### Patch Changes

- Updated dependencies [[`4646e0d`](https://github.com/rizom-ai/brains/commit/4646e0d034feb054d1bb72472a33c5d6391599e8)]:
  - @brains/utils@0.2.0-alpha.1157
  - @brains/sdk@0.2.0-alpha.1157
  - @brains/contracts@0.2.0-alpha.1157

## 0.2.0-alpha.1156

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1156
  - @brains/contracts@0.2.0-alpha.1156
  - @brains/utils@0.2.0-alpha.1156

## 0.2.0-alpha.1155

### Patch Changes

- Updated dependencies [[`df9e349`](https://github.com/rizom-ai/brains/commit/df9e349f3cb9951c72f1e43c932d72c1ed696bb3), [`6e0fe03`](https://github.com/rizom-ai/brains/commit/6e0fe030802edf1f045296e187b50584aa3bfb9b)]:
  - @brains/contracts@0.2.0-alpha.1155
  - @brains/sdk@0.2.0-alpha.1155
  - @brains/utils@0.2.0-alpha.1155

## 0.2.0-alpha.1154

### Patch Changes

- [#1823](https://github.com/rizom-ai/brains/pull/1823) [`48f574a`](https://github.com/rizom-ai/brains/commit/48f574acc80d018643d21594943331578a47d79c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A person can remove a brain they sign in through, under Account → Security, and an admin can on the People page. Removing it ends the person's sessions, Claude connections and app passwords. A person keeps at least one passkey or linked brain, so the last passkey can now go while a linked brain remains.

  Linking a brain, or signing in through one already linked, also links the person's Matrix account on that brain and invites it to the rooms they share with the bot. Only an account on that brain's own homeserver is accepted. It goes when the brain is removed, unless the person also linked it by hand. The one-time link stays for Matrix accounts that are not on a linked brain.

  `brain auth reset-passkeys` now removes linked brains too.

- Updated dependencies [[`48f574a`](https://github.com/rizom-ai/brains/commit/48f574acc80d018643d21594943331578a47d79c)]:
  - @brains/contracts@0.2.0-alpha.1154
  - @brains/sdk@0.2.0-alpha.1154
  - @brains/utils@0.2.0-alpha.1154

## 0.2.0-alpha.1153

### Patch Changes

- Updated dependencies [[`d668be6`](https://github.com/rizom-ai/brains/commit/d668be68fc590862c52c0966ca1c7cf93e6a9f3a), [`6e15aac`](https://github.com/rizom-ai/brains/commit/6e15aace95c190464b0c43e8c500871d18c94acc)]:
  - @brains/contracts@0.2.0-alpha.1153
  - @brains/sdk@0.2.0-alpha.1153
  - @brains/utils@0.2.0-alpha.1153

## 0.2.0-alpha.1152

### Patch Changes

- Updated dependencies [[`baa9006`](https://github.com/rizom-ai/brains/commit/baa90060913e39ca0e3c22d5fd45ca5cf7ecc504)]:
  - @brains/contracts@0.2.0-alpha.1152
  - @brains/sdk@0.2.0-alpha.1152
  - @brains/utils@0.2.0-alpha.1152

## 0.2.0-alpha.1151

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1151
  - @brains/contracts@0.2.0-alpha.1151
  - @brains/utils@0.2.0-alpha.1151

## 0.2.0-alpha.1150

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1150
  - @brains/contracts@0.2.0-alpha.1150
  - @brains/utils@0.2.0-alpha.1150

## 0.2.0-alpha.1149

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1149
  - @brains/contracts@0.2.0-alpha.1149
  - @brains/utils@0.2.0-alpha.1149

## 0.2.0-alpha.1148

### Patch Changes

- Updated dependencies [[`979c660`](https://github.com/rizom-ai/brains/commit/979c66062670b581cc20c549046a3f5a6351f0ec)]:
  - @brains/utils@0.2.0-alpha.1148
  - @brains/sdk@0.2.0-alpha.1148
  - @brains/contracts@0.2.0-alpha.1148

## 0.2.0-alpha.1147

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1147
  - @brains/contracts@0.2.0-alpha.1147
  - @brains/utils@0.2.0-alpha.1147

## 0.2.0-alpha.1146

### Patch Changes

- Updated dependencies [[`064180b`](https://github.com/rizom-ai/brains/commit/064180b2b55ce1e43399b332ae72113368d71f14), [`1bf335e`](https://github.com/rizom-ai/brains/commit/1bf335ed94d2b253519abe30e638ad5eb28bc3e0)]:
  - @brains/utils@0.2.0-alpha.1146
  - @brains/sdk@0.2.0-alpha.1146
  - @brains/contracts@0.2.0-alpha.1146

## 0.2.0-alpha.1145

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1145
  - @brains/contracts@0.2.0-alpha.1145
  - @brains/utils@0.2.0-alpha.1145

## 0.2.0-alpha.1144

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1144
  - @brains/contracts@0.2.0-alpha.1144
  - @brains/utils@0.2.0-alpha.1144

## 0.2.0-alpha.1143

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1143
  - @brains/contracts@0.2.0-alpha.1143
  - @brains/utils@0.2.0-alpha.1143

## 0.2.0-alpha.1142

### Patch Changes

- Updated dependencies [[`1ae8c96`](https://github.com/rizom-ai/brains/commit/1ae8c962fcdfe7eecd76daf680d12cd0471e4f7b)]:
  - @brains/contracts@0.2.0-alpha.1142
  - @brains/sdk@0.2.0-alpha.1142
  - @brains/utils@0.2.0-alpha.1142

## 0.2.0-alpha.1141

### Patch Changes

- Updated dependencies [[`c036206`](https://github.com/rizom-ai/brains/commit/c03620658bbe190cc79be72d94ac5dfda12305be)]:
  - @brains/contracts@0.2.0-alpha.1141
  - @brains/sdk@0.2.0-alpha.1141
  - @brains/utils@0.2.0-alpha.1141

## 0.2.0-alpha.1140

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1140
  - @brains/contracts@0.2.0-alpha.1140
  - @brains/utils@0.2.0-alpha.1140

## 0.2.0-alpha.1139

### Patch Changes

- Updated dependencies [[`74531c2`](https://github.com/rizom-ai/brains/commit/74531c2e8065435f03fc8485cc1593c53a71ee8e), [`6bdcc2d`](https://github.com/rizom-ai/brains/commit/6bdcc2dc6ac248182b6610d8e1aae7e7fef21427)]:
  - @brains/contracts@0.2.0-alpha.1139
  - @brains/utils@0.2.0-alpha.1139
  - @brains/sdk@0.2.0-alpha.1139

## 0.2.0-alpha.1138

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1138
  - @brains/contracts@0.2.0-alpha.1138
  - @brains/utils@0.2.0-alpha.1138

## 0.2.0-alpha.1137

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1137
  - @brains/contracts@0.2.0-alpha.1137
  - @brains/utils@0.2.0-alpha.1137

## 0.2.0-alpha.1136

### Patch Changes

- Updated dependencies [[`1c1efd4`](https://github.com/rizom-ai/brains/commit/1c1efd4f76e2bfc6f198cee0447dddd9df067ea6)]:
  - @brains/contracts@0.2.0-alpha.1136
  - @brains/sdk@0.2.0-alpha.1136
  - @brains/utils@0.2.0-alpha.1136

## 0.2.0-alpha.1135

### Patch Changes

- Updated dependencies [[`354aefd`](https://github.com/rizom-ai/brains/commit/354aefdd72cb9d89e828a57803dbcb3344bbb357)]:
  - @brains/contracts@0.2.0-alpha.1135
  - @brains/sdk@0.2.0-alpha.1135
  - @brains/utils@0.2.0-alpha.1135

## 0.2.0-alpha.1134

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1134
  - @brains/contracts@0.2.0-alpha.1134
  - @brains/utils@0.2.0-alpha.1134

## 0.2.0-alpha.1133

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1133
  - @brains/contracts@0.2.0-alpha.1133
  - @brains/utils@0.2.0-alpha.1133

## 0.2.0-alpha.1132

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1132
  - @brains/contracts@0.2.0-alpha.1132
  - @brains/utils@0.2.0-alpha.1132

## 0.2.0-alpha.1131

### Patch Changes

- Updated dependencies [[`8577cc7`](https://github.com/rizom-ai/brains/commit/8577cc7dccc17516011e4a1dfd5b5c2db7216f54), [`fc15364`](https://github.com/rizom-ai/brains/commit/fc15364400d7064c7dee6750833197b5d54dbfbe), [`4390df3`](https://github.com/rizom-ai/brains/commit/4390df39df87dd07ee33bfa26535d443b5ea4d49)]:
  - @brains/utils@0.2.0-alpha.1131
  - @brains/contracts@0.2.0-alpha.1131
  - @brains/sdk@0.2.0-alpha.1131

## 0.2.0-alpha.1130

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1130
  - @brains/contracts@0.2.0-alpha.1130
  - @brains/utils@0.2.0-alpha.1130

## 0.2.0-alpha.1129

### Patch Changes

- Updated dependencies [[`8fa17ec`](https://github.com/rizom-ai/brains/commit/8fa17ec9e1ac7a1069534746719f9eccc976285d)]:
  - @brains/contracts@0.2.0-alpha.1129
  - @brains/sdk@0.2.0-alpha.1129
  - @brains/utils@0.2.0-alpha.1129

## 0.2.0-alpha.1128

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1128
  - @brains/contracts@0.2.0-alpha.1128
  - @brains/utils@0.2.0-alpha.1128

## 0.2.0-alpha.1127

### Patch Changes

- Updated dependencies [[`62e82c3`](https://github.com/rizom-ai/brains/commit/62e82c3e9f373e29f7fa914806a7c6b47712d8c7)]:
  - @brains/sdk@0.2.0-alpha.1127
  - @brains/contracts@0.2.0-alpha.1127
  - @brains/utils@0.2.0-alpha.1127

## 0.2.0-alpha.1126

### Patch Changes

- Updated dependencies [[`1efdb89`](https://github.com/rizom-ai/brains/commit/1efdb894973da76825f1fc0af3404fef9701b201)]:
  - @brains/contracts@0.2.0-alpha.1126
  - @brains/sdk@0.2.0-alpha.1126
  - @brains/utils@0.2.0-alpha.1126

## 0.2.0-alpha.1125

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1125
  - @brains/contracts@0.2.0-alpha.1125
  - @brains/utils@0.2.0-alpha.1125

## 0.2.0-alpha.1124

### Patch Changes

- Updated dependencies [[`bd301a3`](https://github.com/rizom-ai/brains/commit/bd301a3972aceadedcbd3199222e8019c200555b)]:
  - @brains/contracts@0.2.0-alpha.1124
  - @brains/sdk@0.2.0-alpha.1124
  - @brains/utils@0.2.0-alpha.1124

## 0.2.0-alpha.1123

### Patch Changes

- Updated dependencies [[`040b21f`](https://github.com/rizom-ai/brains/commit/040b21f4a609c1513a5e55ceb37b23b522d54549)]:
  - @brains/contracts@0.2.0-alpha.1123
  - @brains/sdk@0.2.0-alpha.1123
  - @brains/utils@0.2.0-alpha.1123

## 0.2.0-alpha.1122

### Patch Changes

- Updated dependencies [[`143a1f9`](https://github.com/rizom-ai/brains/commit/143a1f9712905c54aa6e147626777ff6cbc6033b)]:
  - @brains/contracts@0.2.0-alpha.1122
  - @brains/sdk@0.2.0-alpha.1122
  - @brains/utils@0.2.0-alpha.1122

## 0.2.0-alpha.1121

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1121
  - @brains/contracts@0.2.0-alpha.1121
  - @brains/utils@0.2.0-alpha.1121

## 0.2.0-alpha.1120

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1120
  - @brains/contracts@0.2.0-alpha.1120
  - @brains/utils@0.2.0-alpha.1120

## 0.2.0-alpha.1119

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1119
  - @brains/contracts@0.2.0-alpha.1119
  - @brains/utils@0.2.0-alpha.1119

## 0.2.0-alpha.1118

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1118
  - @brains/contracts@0.2.0-alpha.1118
  - @brains/utils@0.2.0-alpha.1118

## 0.2.0-alpha.1117

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1117
  - @brains/contracts@0.2.0-alpha.1117
  - @brains/utils@0.2.0-alpha.1117

## 0.2.0-alpha.1116

### Patch Changes

- Updated dependencies [[`74c4996`](https://github.com/rizom-ai/brains/commit/74c49968932f9957858d3a8c3e9c32e7704ae0ec)]:
  - @brains/contracts@0.2.0-alpha.1116
  - @brains/sdk@0.2.0-alpha.1116
  - @brains/utils@0.2.0-alpha.1116

## 0.2.0-alpha.1115

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1115
  - @brains/contracts@0.2.0-alpha.1115
  - @brains/utils@0.2.0-alpha.1115

## 0.2.0-alpha.1114

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1114
  - @brains/contracts@0.2.0-alpha.1114
  - @brains/utils@0.2.0-alpha.1114

## 0.2.0-alpha.1113

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1113
  - @brains/contracts@0.2.0-alpha.1113
  - @brains/utils@0.2.0-alpha.1113

## 0.2.0-alpha.1112

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1112
  - @brains/contracts@0.2.0-alpha.1112
  - @brains/utils@0.2.0-alpha.1112

## 0.2.0-alpha.1111

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1111
  - @brains/contracts@0.2.0-alpha.1111
  - @brains/utils@0.2.0-alpha.1111

## 0.2.0-alpha.1110

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1110
  - @brains/contracts@0.2.0-alpha.1110
  - @brains/utils@0.2.0-alpha.1110

## 0.2.0-alpha.1109

### Patch Changes

- Updated dependencies [[`6982937`](https://github.com/rizom-ai/brains/commit/69829371a0474cd402d24dcfa1eba6a6797a25e4)]:
  - @brains/utils@0.2.0-alpha.1109
  - @brains/sdk@0.2.0-alpha.1109
  - @brains/contracts@0.2.0-alpha.1109

## 0.2.0-alpha.1108

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1108
  - @brains/contracts@0.2.0-alpha.1108
  - @brains/utils@0.2.0-alpha.1108

## 0.2.0-alpha.1107

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1107
  - @brains/contracts@0.2.0-alpha.1107
  - @brains/utils@0.2.0-alpha.1107

## 0.2.0-alpha.1106

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1106
  - @brains/contracts@0.2.0-alpha.1106
  - @brains/utils@0.2.0-alpha.1106

## 0.2.0-alpha.1105

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1105
  - @brains/contracts@0.2.0-alpha.1105
  - @brains/utils@0.2.0-alpha.1105

## 0.2.0-alpha.1104

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1104
  - @brains/contracts@0.2.0-alpha.1104
  - @brains/utils@0.2.0-alpha.1104

## 0.2.0-alpha.1103

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1103
  - @brains/contracts@0.2.0-alpha.1103
  - @brains/utils@0.2.0-alpha.1103

## 0.2.0-alpha.1102

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1102
  - @brains/contracts@0.2.0-alpha.1102
  - @brains/utils@0.2.0-alpha.1102

## 0.2.0-alpha.1101

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1101
  - @brains/contracts@0.2.0-alpha.1101
  - @brains/utils@0.2.0-alpha.1101

## 0.2.0-alpha.1100

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1100
  - @brains/contracts@0.2.0-alpha.1100
  - @brains/utils@0.2.0-alpha.1100

## 0.2.0-alpha.1099

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1099
  - @brains/contracts@0.2.0-alpha.1099
  - @brains/utils@0.2.0-alpha.1099

## 0.2.0-alpha.1098

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1098
  - @brains/contracts@0.2.0-alpha.1098
  - @brains/utils@0.2.0-alpha.1098

## 0.2.0-alpha.1097

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1097
  - @brains/contracts@0.2.0-alpha.1097
  - @brains/utils@0.2.0-alpha.1097

## 0.2.0-alpha.1096

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1096
  - @brains/contracts@0.2.0-alpha.1096
  - @brains/utils@0.2.0-alpha.1096

## 0.2.0-alpha.1095

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1095
  - @brains/contracts@0.2.0-alpha.1095
  - @brains/utils@0.2.0-alpha.1095

## 0.2.0-alpha.1094

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1094
  - @brains/contracts@0.2.0-alpha.1094
  - @brains/utils@0.2.0-alpha.1094

## 0.2.0-alpha.1093

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1093
  - @brains/contracts@0.2.0-alpha.1093
  - @brains/utils@0.2.0-alpha.1093

## 0.2.0-alpha.1092

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1092
  - @brains/contracts@0.2.0-alpha.1092
  - @brains/utils@0.2.0-alpha.1092

## 0.2.0-alpha.1091

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1091
  - @brains/contracts@0.2.0-alpha.1091
  - @brains/utils@0.2.0-alpha.1091

## 0.2.0-alpha.1090

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1090
  - @brains/contracts@0.2.0-alpha.1090
  - @brains/utils@0.2.0-alpha.1090

## 0.2.0-alpha.1089

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1089
  - @brains/contracts@0.2.0-alpha.1089
  - @brains/utils@0.2.0-alpha.1089

## 0.2.0-alpha.1088

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1088
  - @brains/contracts@0.2.0-alpha.1088
  - @brains/utils@0.2.0-alpha.1088

## 0.2.0-alpha.1087

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1087
  - @brains/contracts@0.2.0-alpha.1087
  - @brains/utils@0.2.0-alpha.1087

## 0.2.0-alpha.1086

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1086
  - @brains/contracts@0.2.0-alpha.1086
  - @brains/utils@0.2.0-alpha.1086

## 0.2.0-alpha.1085

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1085
  - @brains/contracts@0.2.0-alpha.1085
  - @brains/utils@0.2.0-alpha.1085

## 0.2.0-alpha.1084

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1084
  - @brains/contracts@0.2.0-alpha.1084
  - @brains/utils@0.2.0-alpha.1084

## 0.2.0-alpha.1083

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1083
  - @brains/contracts@0.2.0-alpha.1083
  - @brains/utils@0.2.0-alpha.1083

## 0.2.0-alpha.1082

### Patch Changes

- [#1605](https://github.com/rizom-ai/brains/pull/1605) [`1f17b89`](https://github.com/rizom-ai/brains/commit/1f17b8915c79a253386e1b5e748605dcf6c07117) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Admins can share a note, reference page, PDF or EPUB with an individual reader without changing the reader’s role or the item’s visibility. Readers can open and search those items in **Account → Shared with me**. Readers who already have Chat access can ask about selected items in a separate private conversation when encryption is configured. Revoking access also hides replies and summaries that depended on it.
- Updated dependencies [[`1f17b89`](https://github.com/rizom-ai/brains/commit/1f17b8915c79a253386e1b5e748605dcf6c07117)]:
  - @brains/contracts@0.2.0-alpha.1082
  - @brains/sdk@0.2.0-alpha.1082
  - @brains/utils@0.2.0-alpha.1082

## 0.2.0-alpha.1081

### Patch Changes

- [#1602](https://github.com/rizom-ai/brains/pull/1602) [`5c03105`](https://github.com/rizom-ai/brains/commit/5c0310522449834525e5f81b8610f9d232a26757) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Explain that a manually sent invitation only works after the administrator confirms delivery. Show the next step on the invitation receipt and when reviewing a pending invitation. Check delivery before asking the browser to save a passkey and again at registration.
- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1081
  - @brains/contracts@0.2.0-alpha.1081
  - @brains/utils@0.2.0-alpha.1081

## 0.2.0-alpha.1080

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1080
  - @brains/contracts@0.2.0-alpha.1080
  - @brains/utils@0.2.0-alpha.1080

## 0.2.0-alpha.1079

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1079
  - @brains/contracts@0.2.0-alpha.1079
  - @brains/utils@0.2.0-alpha.1079

## 0.2.0-alpha.1078

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1078
  - @brains/contracts@0.2.0-alpha.1078
  - @brains/utils@0.2.0-alpha.1078

## 0.2.0-alpha.1077

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1077
  - @brains/contracts@0.2.0-alpha.1077
  - @brains/utils@0.2.0-alpha.1077

## 0.2.0-alpha.1076

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1076
  - @brains/contracts@0.2.0-alpha.1076
  - @brains/utils@0.2.0-alpha.1076

## 0.2.0-alpha.1075

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1075
  - @brains/contracts@0.2.0-alpha.1075
  - @brains/utils@0.2.0-alpha.1075

## 0.2.0-alpha.1074

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1074
  - @brains/contracts@0.2.0-alpha.1074
  - @brains/utils@0.2.0-alpha.1074

## 0.2.0-alpha.1073

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1073
  - @brains/contracts@0.2.0-alpha.1073
  - @brains/utils@0.2.0-alpha.1073

## 0.2.0-alpha.1072

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1072
  - @brains/contracts@0.2.0-alpha.1072
  - @brains/utils@0.2.0-alpha.1072

## 0.2.0-alpha.1071

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1071
  - @brains/contracts@0.2.0-alpha.1071
  - @brains/utils@0.2.0-alpha.1071

## 0.2.0-alpha.1070

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1070
  - @brains/contracts@0.2.0-alpha.1070
  - @brains/utils@0.2.0-alpha.1070

## 0.2.0-alpha.1069

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1069
  - @brains/contracts@0.2.0-alpha.1069
  - @brains/utils@0.2.0-alpha.1069

## 0.2.0-alpha.1068

### Patch Changes

- Updated dependencies [[`ce22989`](https://github.com/rizom-ai/brains/commit/ce22989793927184f25e0b755df7cb52dfb73d7a)]:
  - @brains/contracts@0.2.0-alpha.1068
  - @brains/sdk@0.2.0-alpha.1068
  - @brains/utils@0.2.0-alpha.1068

## 0.2.0-alpha.1067

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1067
  - @brains/contracts@0.2.0-alpha.1067
  - @brains/utils@0.2.0-alpha.1067

## 0.2.0-alpha.1066

### Patch Changes

- Updated dependencies [[`f21ca58`](https://github.com/rizom-ai/brains/commit/f21ca589fe5219ef5e0850f33c6175e955716353)]:
  - @brains/utils@0.2.0-alpha.1066
  - @brains/sdk@0.2.0-alpha.1066
  - @brains/contracts@0.2.0-alpha.1066

## 0.2.0-alpha.1065

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1065
  - @brains/contracts@0.2.0-alpha.1065
  - @brains/utils@0.2.0-alpha.1065

## 0.2.0-alpha.1064

### Patch Changes

- Updated dependencies [[`fe26752`](https://github.com/rizom-ai/brains/commit/fe267520aa91cd58c9c52c692aed36bd878e714b)]:
  - @brains/utils@0.2.0-alpha.1064
  - @brains/sdk@0.2.0-alpha.1064
  - @brains/contracts@0.2.0-alpha.1064

## 0.2.0-alpha.1063

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1063
  - @brains/contracts@0.2.0-alpha.1063
  - @brains/utils@0.2.0-alpha.1063

## 0.2.0-alpha.1062

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1062
  - @brains/contracts@0.2.0-alpha.1062
  - @brains/utils@0.2.0-alpha.1062

## 0.2.0-alpha.1061

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1061
  - @brains/contracts@0.2.0-alpha.1061
  - @brains/utils@0.2.0-alpha.1061

## 0.2.0-alpha.1060

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1060
  - @brains/contracts@0.2.0-alpha.1060
  - @brains/utils@0.2.0-alpha.1060

## 0.2.0-alpha.1059

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1059
  - @brains/contracts@0.2.0-alpha.1059
  - @brains/utils@0.2.0-alpha.1059

## 0.2.0-alpha.1058

### Patch Changes

- Updated dependencies [[`1bbfe78`](https://github.com/rizom-ai/brains/commit/1bbfe7852ee4d3d3b847453387a2695fdaf594bf)]:
  - @brains/contracts@0.2.0-alpha.1058
  - @brains/sdk@0.2.0-alpha.1058
  - @brains/utils@0.2.0-alpha.1058

## 0.2.0-alpha.1057

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1057
  - @brains/contracts@0.2.0-alpha.1057
  - @brains/utils@0.2.0-alpha.1057

## 0.2.0-alpha.1056

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1056
  - @brains/contracts@0.2.0-alpha.1056
  - @brains/utils@0.2.0-alpha.1056

## 0.2.0-alpha.1055

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1055
  - @brains/contracts@0.2.0-alpha.1055
  - @brains/utils@0.2.0-alpha.1055

## 0.2.0-alpha.1054

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1054
  - @brains/contracts@0.2.0-alpha.1054
  - @brains/utils@0.2.0-alpha.1054

## 0.2.0-alpha.1053

### Patch Changes

- [#1535](https://github.com/rizom-ai/brains/pull/1535) [`0f8094a`](https://github.com/rizom-ai/brains/commit/0f8094a989821504cbb775a748d419cf5c31083f) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Studio opens unambiguous inline citations at their source card destinations and keeps manual invitation links available to copy after creation. Published posts show the supplied author. New professional and team Brains keep optional examples outside first-boot content.
- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1053
  - @brains/contracts@0.2.0-alpha.1053
  - @brains/utils@0.2.0-alpha.1053

## 0.2.0-alpha.1052

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1052
  - @brains/contracts@0.2.0-alpha.1052
  - @brains/utils@0.2.0-alpha.1052

## 0.2.0-alpha.1051

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1051
  - @brains/contracts@0.2.0-alpha.1051
  - @brains/utils@0.2.0-alpha.1051

## 0.2.0-alpha.1050

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1050
  - @brains/contracts@0.2.0-alpha.1050
  - @brains/utils@0.2.0-alpha.1050

## 0.2.0-alpha.1049

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1049
  - @brains/contracts@0.2.0-alpha.1049
  - @brains/utils@0.2.0-alpha.1049

## 0.2.0-alpha.1048

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1048
  - @brains/contracts@0.2.0-alpha.1048
  - @brains/utils@0.2.0-alpha.1048

## 0.2.0-alpha.1047

### Patch Changes

- Updated dependencies [[`5989bc9`](https://github.com/rizom-ai/brains/commit/5989bc94c422c0990e06a233460700ee3e191c99)]:
  - @brains/utils@0.2.0-alpha.1047
  - @brains/sdk@0.2.0-alpha.1047
  - @brains/contracts@0.2.0-alpha.1047

## 0.2.0-alpha.1046

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1046
  - @brains/contracts@0.2.0-alpha.1046
  - @brains/utils@0.2.0-alpha.1046

## 0.2.0-alpha.1045

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1045
  - @brains/contracts@0.2.0-alpha.1045
  - @brains/utils@0.2.0-alpha.1045

## 0.2.0-alpha.1044

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1044
  - @brains/contracts@0.2.0-alpha.1044
  - @brains/utils@0.2.0-alpha.1044

## 0.2.0-alpha.1043

### Patch Changes

- Updated dependencies [[`a48b5fb`](https://github.com/rizom-ai/brains/commit/a48b5fb00680c1c259ef1bb4f8233b6fde8f4604)]:
  - @brains/contracts@0.2.0-alpha.1043
  - @brains/sdk@0.2.0-alpha.1043
  - @brains/utils@0.2.0-alpha.1043

## 0.2.0-alpha.1042

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1042
  - @brains/contracts@0.2.0-alpha.1042
  - @brains/utils@0.2.0-alpha.1042

## 0.2.0-alpha.1041

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1041
  - @brains/contracts@0.2.0-alpha.1041
  - @brains/utils@0.2.0-alpha.1041

## 0.2.0-alpha.1040

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1040
  - @brains/contracts@0.2.0-alpha.1040
  - @brains/utils@0.2.0-alpha.1040

## 0.2.0-alpha.1039

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1039
  - @brains/contracts@0.2.0-alpha.1039
  - @brains/utils@0.2.0-alpha.1039

## 0.2.0-alpha.1038

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1038
  - @brains/contracts@0.2.0-alpha.1038
  - @brains/utils@0.2.0-alpha.1038

## 0.2.0-alpha.1037

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1037
  - @brains/contracts@0.2.0-alpha.1037
  - @brains/utils@0.2.0-alpha.1037

## 0.2.0-alpha.1036

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1036
  - @brains/contracts@0.2.0-alpha.1036
  - @brains/utils@0.2.0-alpha.1036

## 0.2.0-alpha.1035

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1035
  - @brains/contracts@0.2.0-alpha.1035
  - @brains/utils@0.2.0-alpha.1035

## 0.2.0-alpha.1034

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1034
  - @brains/contracts@0.2.0-alpha.1034
  - @brains/utils@0.2.0-alpha.1034

## 0.2.0-alpha.1033

### Patch Changes

- [#1508](https://github.com/rizom-ai/brains/pull/1508) [`5507ad0`](https://github.com/rizom-ai/brains/commit/5507ad0ffbcfd06c26f6e6e428c3be6fc00882e3) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Put shared settings first in the Brain menu on desktop and phone. Find pages by what you want to manage, including people, access, passkeys, automation, guest AI budget and site settings.
- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1033
  - @brains/contracts@0.2.0-alpha.1033
  - @brains/utils@0.2.0-alpha.1033

## 0.2.0-alpha.1032

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1032
  - @brains/contracts@0.2.0-alpha.1032
  - @brains/utils@0.2.0-alpha.1032

## 0.2.0-alpha.1031

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1031
  - @brains/contracts@0.2.0-alpha.1031
  - @brains/utils@0.2.0-alpha.1031

## 0.2.0-alpha.1030

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1030
  - @brains/contracts@0.2.0-alpha.1030
  - @brains/utils@0.2.0-alpha.1030

## 0.2.0-alpha.1029

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1029
  - @brains/contracts@0.2.0-alpha.1029
  - @brains/utils@0.2.0-alpha.1029

## 0.2.0-alpha.1028

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1028
  - @brains/contracts@0.2.0-alpha.1028
  - @brains/utils@0.2.0-alpha.1028

## 0.2.0-alpha.1027

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1027
  - @brains/contracts@0.2.0-alpha.1027
  - @brains/utils@0.2.0-alpha.1027

## 0.2.0-alpha.1026

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1026
  - @brains/contracts@0.2.0-alpha.1026
  - @brains/utils@0.2.0-alpha.1026

## 0.2.0-alpha.1025

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1025
  - @brains/contracts@0.2.0-alpha.1025
  - @brains/utils@0.2.0-alpha.1025

## 0.2.0-alpha.1024

### Patch Changes

- Updated dependencies [[`9b9302f`](https://github.com/rizom-ai/brains/commit/9b9302f552afc2f80387ec3e162d425e4d287b54)]:
  - @brains/contracts@0.2.0-alpha.1024
  - @brains/sdk@0.2.0-alpha.1024
  - @brains/utils@0.2.0-alpha.1024

## 0.2.0-alpha.1023

### Patch Changes

- Updated dependencies [[`46eec78`](https://github.com/rizom-ai/brains/commit/46eec78f15d95e670f33b5970236c292dc768b50)]:
  - @brains/contracts@0.2.0-alpha.1023
  - @brains/sdk@0.2.0-alpha.1023
  - @brains/utils@0.2.0-alpha.1023

## 0.2.0-alpha.1022

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1022
  - @brains/contracts@0.2.0-alpha.1022
  - @brains/utils@0.2.0-alpha.1022

## 0.2.0-alpha.1021

### Patch Changes

- Updated dependencies [[`3987c2c`](https://github.com/rizom-ai/brains/commit/3987c2c7143f1f9190dd14085ef73e2675d47918)]:
  - @brains/contracts@0.2.0-alpha.1021
  - @brains/sdk@0.2.0-alpha.1021
  - @brains/utils@0.2.0-alpha.1021

## 0.2.0-alpha.1020

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1020
  - @brains/contracts@0.2.0-alpha.1020
  - @brains/utils@0.2.0-alpha.1020

## 0.2.0-alpha.1019

### Patch Changes

- Updated dependencies [[`69f451a`](https://github.com/rizom-ai/brains/commit/69f451abdf85faa4e62784b3d98be576de990dee)]:
  - @brains/contracts@0.2.0-alpha.1019
  - @brains/sdk@0.2.0-alpha.1019
  - @brains/utils@0.2.0-alpha.1019

## 0.2.0-alpha.1018

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1018
  - @brains/contracts@0.2.0-alpha.1018
  - @brains/utils@0.2.0-alpha.1018

## 0.2.0-alpha.1017

### Patch Changes

- Updated dependencies [[`e30222b`](https://github.com/rizom-ai/brains/commit/e30222bd3016aec284cdc161a3117bacede3914c)]:
  - @brains/contracts@0.2.0-alpha.1017
  - @brains/sdk@0.2.0-alpha.1017
  - @brains/utils@0.2.0-alpha.1017

## 0.2.0-alpha.1016

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1016
  - @brains/contracts@0.2.0-alpha.1016
  - @brains/utils@0.2.0-alpha.1016

## 0.2.0-alpha.1015

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1015
  - @brains/contracts@0.2.0-alpha.1015
  - @brains/utils@0.2.0-alpha.1015

## 0.2.0-alpha.1014

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1014
  - @brains/contracts@0.2.0-alpha.1014
  - @brains/utils@0.2.0-alpha.1014

## 0.2.0-alpha.1013

### Patch Changes

- Updated dependencies [[`a1107a0`](https://github.com/rizom-ai/brains/commit/a1107a0b7fbb1ff9f70f9c654732113c8a589f16)]:
  - @brains/sdk@0.2.0-alpha.1013
  - @brains/contracts@0.2.0-alpha.1013
  - @brains/utils@0.2.0-alpha.1013

## 0.2.0-alpha.1012

### Patch Changes

- Updated dependencies [[`c375c00`](https://github.com/rizom-ai/brains/commit/c375c006135f3d1e87b65e7f3334de9b4721d415)]:
  - @brains/sdk@0.2.0-alpha.1012
  - @brains/contracts@0.2.0-alpha.1012
  - @brains/utils@0.2.0-alpha.1012

## 0.2.0-alpha.1011

### Patch Changes

- Updated dependencies [[`e98aa6c`](https://github.com/rizom-ai/brains/commit/e98aa6c6724196355561fb802abb6d4419844c7a)]:
  - @brains/utils@0.2.0-alpha.1011
  - @brains/sdk@0.2.0-alpha.1011
  - @brains/contracts@0.2.0-alpha.1011

## 0.2.0-alpha.1010

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1010
  - @brains/contracts@0.2.0-alpha.1010
  - @brains/utils@0.2.0-alpha.1010

## 0.2.0-alpha.1009

### Patch Changes

- Updated dependencies [[`04ff979`](https://github.com/rizom-ai/brains/commit/04ff979c91c7d27c02f775d86623f58515f59264), [`f0350f4`](https://github.com/rizom-ai/brains/commit/f0350f4cd30eccdacbb04fb72e34359884c1206d)]:
  - @brains/contracts@0.2.0-alpha.1009
  - @brains/utils@0.2.0-alpha.1009
  - @brains/sdk@0.2.0-alpha.1009

## 0.2.0-alpha.1008

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1008
  - @brains/contracts@0.2.0-alpha.1008
  - @brains/utils@0.2.0-alpha.1008

## 0.2.0-alpha.1007

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1007
  - @brains/contracts@0.2.0-alpha.1007
  - @brains/utils@0.2.0-alpha.1007

## 0.2.0-alpha.1006

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1006
  - @brains/contracts@0.2.0-alpha.1006
  - @brains/utils@0.2.0-alpha.1006

## 0.2.0-alpha.1005

### Patch Changes

- Updated dependencies [[`841b5b3`](https://github.com/rizom-ai/brains/commit/841b5b384dc7c0d8e66898d3ed51060bc9235292), [`4a30f40`](https://github.com/rizom-ai/brains/commit/4a30f40e7a3ace0af2d7b2a7bc0a1a9e6d948ca4)]:
  - @brains/contracts@0.2.0-alpha.1005
  - @brains/sdk@0.2.0-alpha.1005
  - @brains/utils@0.2.0-alpha.1005

## 0.2.0-alpha.1004

### Patch Changes

- Updated dependencies [[`c10e3b5`](https://github.com/rizom-ai/brains/commit/c10e3b57b4c195c067ad8988cf9534a93d9f6d83)]:
  - @brains/contracts@0.2.0-alpha.1004
  - @brains/sdk@0.2.0-alpha.1004
  - @brains/utils@0.2.0-alpha.1004

## 0.2.0-alpha.1003

### Patch Changes

- Updated dependencies [[`5efb898`](https://github.com/rizom-ai/brains/commit/5efb898864de78b70f194505b2c14475d4e3dbb2)]:
  - @brains/utils@0.2.0-alpha.1003
  - @brains/sdk@0.2.0-alpha.1003
  - @brains/contracts@0.2.0-alpha.1003

## 0.2.0-alpha.1002

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1002
  - @brains/contracts@0.2.0-alpha.1002
  - @brains/utils@0.2.0-alpha.1002

## 0.2.0-alpha.1001

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1001
  - @brains/contracts@0.2.0-alpha.1001
  - @brains/utils@0.2.0-alpha.1001

## 0.2.0-alpha.1000

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.1000
  - @brains/contracts@0.2.0-alpha.1000
  - @brains/utils@0.2.0-alpha.1000

## 0.2.0-alpha.999

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.999
  - @brains/contracts@0.2.0-alpha.999
  - @brains/utils@0.2.0-alpha.999

## 0.2.0-alpha.998

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.998
  - @brains/contracts@0.2.0-alpha.998
  - @brains/utils@0.2.0-alpha.998

## 0.2.0-alpha.997

### Patch Changes

- Updated dependencies [[`20c0126`](https://github.com/rizom-ai/brains/commit/20c012601fb2161db2d272ffff544c889f207ea0)]:
  - @brains/sdk@0.2.0-alpha.997
  - @brains/contracts@0.2.0-alpha.997
  - @brains/utils@0.2.0-alpha.997

## 0.2.0-alpha.996

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.996
  - @brains/contracts@0.2.0-alpha.996
  - @brains/utils@0.2.0-alpha.996

## 0.2.0-alpha.995

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.995
  - @brains/contracts@0.2.0-alpha.995
  - @brains/utils@0.2.0-alpha.995

## 0.2.0-alpha.994

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.994
  - @brains/contracts@0.2.0-alpha.994
  - @brains/utils@0.2.0-alpha.994

## 0.2.0-alpha.993

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.993
  - @brains/contracts@0.2.0-alpha.993
  - @brains/utils@0.2.0-alpha.993

## 0.2.0-alpha.992

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.992
  - @brains/contracts@0.2.0-alpha.992
  - @brains/utils@0.2.0-alpha.992

## 0.2.0-alpha.991

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.991
  - @brains/contracts@0.2.0-alpha.991
  - @brains/utils@0.2.0-alpha.991

## 0.2.0-alpha.990

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.990
  - @brains/contracts@0.2.0-alpha.990
  - @brains/utils@0.2.0-alpha.990

## 0.2.0-alpha.989

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.989
  - @brains/contracts@0.2.0-alpha.989
  - @brains/utils@0.2.0-alpha.989

## 0.2.0-alpha.988

### Patch Changes

- Updated dependencies [[`89375d2`](https://github.com/rizom-ai/brains/commit/89375d258ea637a3fffea3a60672d6abc8823c2d)]:
  - @brains/sdk@0.2.0-alpha.988
  - @brains/contracts@0.2.0-alpha.988
  - @brains/utils@0.2.0-alpha.988

## 0.2.0-alpha.987

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.987
  - @brains/contracts@0.2.0-alpha.987
  - @brains/utils@0.2.0-alpha.987

## 0.2.0-alpha.986

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.986
  - @brains/contracts@0.2.0-alpha.986
  - @brains/utils@0.2.0-alpha.986

## 0.2.0-alpha.985

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.985
  - @brains/contracts@0.2.0-alpha.985
  - @brains/utils@0.2.0-alpha.985

## 0.2.0-alpha.984

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.984
  - @brains/contracts@0.2.0-alpha.984
  - @brains/utils@0.2.0-alpha.984

## 0.2.0-alpha.983

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.983
  - @brains/contracts@0.2.0-alpha.983
  - @brains/utils@0.2.0-alpha.983

## 0.2.0-alpha.982

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.982
  - @brains/contracts@0.2.0-alpha.982
  - @brains/utils@0.2.0-alpha.982

## 0.2.0-alpha.981

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.981
  - @brains/contracts@0.2.0-alpha.981
  - @brains/utils@0.2.0-alpha.981

## 0.2.0-alpha.980

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.980
  - @brains/contracts@0.2.0-alpha.980
  - @brains/utils@0.2.0-alpha.980

## 0.2.0-alpha.979

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.979
  - @brains/contracts@0.2.0-alpha.979
  - @brains/utils@0.2.0-alpha.979

## 0.2.0-alpha.978

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.978
  - @brains/contracts@0.2.0-alpha.978
  - @brains/utils@0.2.0-alpha.978

## 0.2.0-alpha.977

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.977
  - @brains/contracts@0.2.0-alpha.977
  - @brains/utils@0.2.0-alpha.977

## 0.2.0-alpha.976

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.976
  - @brains/contracts@0.2.0-alpha.976
  - @brains/utils@0.2.0-alpha.976

## 0.2.0-alpha.975

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.975
  - @brains/contracts@0.2.0-alpha.975
  - @brains/utils@0.2.0-alpha.975

## 0.2.0-alpha.974

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.974
  - @brains/contracts@0.2.0-alpha.974
  - @brains/utils@0.2.0-alpha.974

## 0.2.0-alpha.973

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.973
  - @brains/contracts@0.2.0-alpha.973
  - @brains/utils@0.2.0-alpha.973

## 0.2.0-alpha.972

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.972
  - @brains/contracts@0.2.0-alpha.972
  - @brains/utils@0.2.0-alpha.972

## 0.2.0-alpha.971

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.971
  - @brains/contracts@0.2.0-alpha.971
  - @brains/utils@0.2.0-alpha.971

## 0.2.0-alpha.970

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.970
  - @brains/contracts@0.2.0-alpha.970
  - @brains/utils@0.2.0-alpha.970

## 0.2.0-alpha.969

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.969
  - @brains/contracts@0.2.0-alpha.969
  - @brains/utils@0.2.0-alpha.969

## 0.2.0-alpha.968

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.968
  - @brains/contracts@0.2.0-alpha.968
  - @brains/utils@0.2.0-alpha.968

## 0.2.0-alpha.967

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.967
  - @brains/contracts@0.2.0-alpha.967
  - @brains/utils@0.2.0-alpha.967

## 0.2.0-alpha.966

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.966
  - @brains/contracts@0.2.0-alpha.966
  - @brains/utils@0.2.0-alpha.966

## 0.2.0-alpha.965

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.965
  - @brains/contracts@0.2.0-alpha.965
  - @brains/utils@0.2.0-alpha.965

## 0.2.0-alpha.964

### Patch Changes

- Updated dependencies [[`5d6b22d`](https://github.com/rizom-ai/brains/commit/5d6b22db490292a703dbf9cb70bc241010d1674b)]:
  - @brains/contracts@0.2.0-alpha.964
  - @brains/sdk@0.2.0-alpha.964
  - @brains/utils@0.2.0-alpha.964

## 0.2.0-alpha.963

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.963
  - @brains/contracts@0.2.0-alpha.963
  - @brains/utils@0.2.0-alpha.963

## 0.2.0-alpha.962

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.962
  - @brains/contracts@0.2.0-alpha.962
  - @brains/utils@0.2.0-alpha.962

## 0.2.0-alpha.961

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.961
  - @brains/contracts@0.2.0-alpha.961
  - @brains/utils@0.2.0-alpha.961

## 0.2.0-alpha.960

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.960
  - @brains/contracts@0.2.0-alpha.960
  - @brains/utils@0.2.0-alpha.960

## 0.2.0-alpha.959

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.959
  - @brains/contracts@0.2.0-alpha.959
  - @brains/utils@0.2.0-alpha.959

## 0.2.0-alpha.958

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.958
  - @brains/contracts@0.2.0-alpha.958
  - @brains/utils@0.2.0-alpha.958

## 0.2.0-alpha.957

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.957
  - @brains/contracts@0.2.0-alpha.957
  - @brains/utils@0.2.0-alpha.957

## 0.2.0-alpha.956

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.956
  - @brains/contracts@0.2.0-alpha.956
  - @brains/utils@0.2.0-alpha.956

## 0.2.0-alpha.955

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.955
  - @brains/contracts@0.2.0-alpha.955
  - @brains/utils@0.2.0-alpha.955

## 0.2.0-alpha.954

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.954
  - @brains/contracts@0.2.0-alpha.954
  - @brains/utils@0.2.0-alpha.954

## 0.2.0-alpha.953

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.953
  - @brains/contracts@0.2.0-alpha.953
  - @brains/utils@0.2.0-alpha.953

## 0.2.0-alpha.952

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.952
  - @brains/contracts@0.2.0-alpha.952
  - @brains/utils@0.2.0-alpha.952

## 0.2.0-alpha.951

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.951
  - @brains/contracts@0.2.0-alpha.951
  - @brains/utils@0.2.0-alpha.951

## 0.2.0-alpha.950

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.950
  - @brains/contracts@0.2.0-alpha.950
  - @brains/utils@0.2.0-alpha.950

## 0.2.0-alpha.949

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.949
  - @brains/contracts@0.2.0-alpha.949
  - @brains/utils@0.2.0-alpha.949

## 0.2.0-alpha.948

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.948
  - @brains/contracts@0.2.0-alpha.948
  - @brains/utils@0.2.0-alpha.948

## 0.2.0-alpha.947

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.947
  - @brains/contracts@0.2.0-alpha.947
  - @brains/utils@0.2.0-alpha.947

## 0.2.0-alpha.946

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.946
  - @brains/contracts@0.2.0-alpha.946
  - @brains/utils@0.2.0-alpha.946

## 0.2.0-alpha.945

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.945
  - @brains/contracts@0.2.0-alpha.945
  - @brains/utils@0.2.0-alpha.945

## 0.2.0-alpha.944

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.944
  - @brains/contracts@0.2.0-alpha.944
  - @brains/utils@0.2.0-alpha.944

## 0.2.0-alpha.943

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.943
  - @brains/contracts@0.2.0-alpha.943
  - @brains/utils@0.2.0-alpha.943

## 0.2.0-alpha.942

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.942
  - @brains/contracts@0.2.0-alpha.942
  - @brains/utils@0.2.0-alpha.942

## 0.2.0-alpha.941

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.941
  - @brains/contracts@0.2.0-alpha.941
  - @brains/utils@0.2.0-alpha.941

## 0.2.0-alpha.940

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.940
  - @brains/contracts@0.2.0-alpha.940
  - @brains/utils@0.2.0-alpha.940

## 0.2.0-alpha.939

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.939
  - @brains/contracts@0.2.0-alpha.939
  - @brains/utils@0.2.0-alpha.939

## 0.2.0-alpha.938

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.938
  - @brains/contracts@0.2.0-alpha.938
  - @brains/utils@0.2.0-alpha.938

## 0.2.0-alpha.937

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.937
  - @brains/contracts@0.2.0-alpha.937
  - @brains/utils@0.2.0-alpha.937

## 0.2.0-alpha.936

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.936
  - @brains/contracts@0.2.0-alpha.936
  - @brains/utils@0.2.0-alpha.936

## 0.2.0-alpha.935

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.935
  - @brains/contracts@0.2.0-alpha.935
  - @brains/utils@0.2.0-alpha.935

## 0.2.0-alpha.934

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.934
  - @brains/contracts@0.2.0-alpha.934
  - @brains/utils@0.2.0-alpha.934

## 0.2.0-alpha.933

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.933
  - @brains/contracts@0.2.0-alpha.933
  - @brains/utils@0.2.0-alpha.933

## 0.2.0-alpha.932

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.932
  - @brains/contracts@0.2.0-alpha.932
  - @brains/utils@0.2.0-alpha.932

## 0.2.0-alpha.931

### Patch Changes

- Updated dependencies [[`3cf043c`](https://github.com/rizom-ai/brains/commit/3cf043c60185e58aeb478b449903af4ad6a804f0)]:
  - @brains/contracts@0.2.0-alpha.931
  - @brains/sdk@0.2.0-alpha.931
  - @brains/utils@0.2.0-alpha.931

## 0.2.0-alpha.930

### Patch Changes

- Updated dependencies [[`fe692e7`](https://github.com/rizom-ai/brains/commit/fe692e7ad571a1ebf608480c7cb02cd95c0c7944)]:
  - @brains/utils@0.2.0-alpha.930
  - @brains/contracts@0.2.0-alpha.930
  - @brains/sdk@0.2.0-alpha.930

## 0.2.0-alpha.929

### Patch Changes

- Updated dependencies [[`5577ad7`](https://github.com/rizom-ai/brains/commit/5577ad76cc46eec0a5209dbbcb7f7201a5c299c8)]:
  - @brains/contracts@0.2.0-alpha.929
  - @brains/sdk@0.2.0-alpha.929
  - @brains/utils@0.2.0-alpha.929

## 0.2.0-alpha.928

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.928
  - @brains/contracts@0.2.0-alpha.928
  - @brains/utils@0.2.0-alpha.928

## 0.2.0-alpha.927

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.927
  - @brains/contracts@0.2.0-alpha.927
  - @brains/utils@0.2.0-alpha.927

## 0.2.0-alpha.926

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.926
  - @brains/contracts@0.2.0-alpha.926
  - @brains/utils@0.2.0-alpha.926

## 0.2.0-alpha.925

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.925
  - @brains/contracts@0.2.0-alpha.925
  - @brains/utils@0.2.0-alpha.925

## 0.2.0-alpha.924

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.924
  - @brains/contracts@0.2.0-alpha.924
  - @brains/utils@0.2.0-alpha.924

## 0.2.0-alpha.923

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.923
  - @brains/contracts@0.2.0-alpha.923
  - @brains/utils@0.2.0-alpha.923

## 0.2.0-alpha.922

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.922
  - @brains/contracts@0.2.0-alpha.922
  - @brains/utils@0.2.0-alpha.922

## 0.2.0-alpha.921

### Patch Changes

- Updated dependencies [[`8e790b1`](https://github.com/rizom-ai/brains/commit/8e790b13f6921d899f6e989fc705932e6959329d), [`b37a06c`](https://github.com/rizom-ai/brains/commit/b37a06c5f4564d78e836d79186fa8201f0a50aac)]:
  - @brains/utils@0.2.0-alpha.921
  - @brains/contracts@0.2.0-alpha.921
  - @brains/sdk@0.2.0-alpha.921

## 0.2.0-alpha.920

### Patch Changes

- [#1310](https://github.com/rizom-ai/brains/pull/1310) [`6301cce`](https://github.com/rizom-ai/brains/commit/6301cce8018ed9b6620a96d9af5e39858713526d) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Studio's Administration page now offers "Add a person" on the People tab as well as on Invitations, so you can add someone from the list of everyone who has access.
- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.920
  - @brains/contracts@0.2.0-alpha.920
  - @brains/utils@0.2.0-alpha.920

## 0.2.0-alpha.919

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.919
  - @brains/contracts@0.2.0-alpha.919
  - @brains/utils@0.2.0-alpha.919

## 0.2.0-alpha.918

### Patch Changes

- Updated dependencies [[`19122c2`](https://github.com/rizom-ai/brains/commit/19122c27d0473ac7363131f02daeb9b8e4291cdc)]:
  - @brains/contracts@0.2.0-alpha.918
  - @brains/sdk@0.2.0-alpha.918
  - @brains/utils@0.2.0-alpha.918

## 0.2.0-alpha.917

### Patch Changes

- Updated dependencies [[`f9c463e`](https://github.com/rizom-ai/brains/commit/f9c463ea0e8609c0912f941c0fe5ba7306f64cc2)]:
  - @brains/contracts@0.2.0-alpha.917
  - @brains/sdk@0.2.0-alpha.917
  - @brains/utils@0.2.0-alpha.917

## 0.2.0-alpha.916

### Patch Changes

- Updated dependencies [[`db7735f`](https://github.com/rizom-ai/brains/commit/db7735f58704c5b911775c6e31f5799203036fdf)]:
  - @brains/contracts@0.2.0-alpha.916
  - @brains/sdk@0.2.0-alpha.916
  - @brains/utils@0.2.0-alpha.916

## 0.2.0-alpha.915

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.915
  - @brains/contracts@0.2.0-alpha.915
  - @brains/utils@0.2.0-alpha.915

## 0.2.0-alpha.914

### Patch Changes

- Updated dependencies [[`1afee20`](https://github.com/rizom-ai/brains/commit/1afee20a470570468962b7dc922215e0d53ee551)]:
  - @brains/contracts@0.2.0-alpha.914
  - @brains/sdk@0.2.0-alpha.914
  - @brains/utils@0.2.0-alpha.914

## 0.2.0-alpha.913

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.913
  - @brains/contracts@0.2.0-alpha.913
  - @brains/utils@0.2.0-alpha.913

## 0.2.0-alpha.912

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.912
  - @brains/contracts@0.2.0-alpha.912
  - @brains/utils@0.2.0-alpha.912

## 0.2.0-alpha.911

### Patch Changes

- Updated dependencies [[`7606608`](https://github.com/rizom-ai/brains/commit/76066082b68edb22bd50ec9c4d0441424247b8e2)]:
  - @brains/contracts@0.2.0-alpha.911
  - @brains/sdk@0.2.0-alpha.911
  - @brains/utils@0.2.0-alpha.911

## 0.2.0-alpha.910

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.910
  - @brains/contracts@0.2.0-alpha.910
  - @brains/utils@0.2.0-alpha.910

## 0.2.0-alpha.909

### Patch Changes

- Updated dependencies [[`ad7eec6`](https://github.com/rizom-ai/brains/commit/ad7eec601ed0f88066c6fa6cc128b4ebf87b0753)]:
  - @brains/contracts@0.2.0-alpha.909
  - @brains/sdk@0.2.0-alpha.909
  - @brains/utils@0.2.0-alpha.909

## 0.2.0-alpha.908

### Patch Changes

- Updated dependencies [[`c267c1e`](https://github.com/rizom-ai/brains/commit/c267c1e8df267d8c8f2dc3e1df0913a8ebe2ad5d)]:
  - @brains/utils@0.2.0-alpha.908
  - @brains/contracts@0.2.0-alpha.908
  - @brains/sdk@0.2.0-alpha.908

## 0.2.0-alpha.907

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.907
  - @brains/contracts@0.2.0-alpha.907
  - @brains/utils@0.2.0-alpha.907

## 0.2.0-alpha.906

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.906
  - @brains/contracts@0.2.0-alpha.906
  - @brains/utils@0.2.0-alpha.906

## 0.2.0-alpha.905

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.905
  - @brains/contracts@0.2.0-alpha.905
  - @brains/utils@0.2.0-alpha.905

## 0.2.0-alpha.904

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.904
  - @brains/contracts@0.2.0-alpha.904
  - @brains/utils@0.2.0-alpha.904

## 0.2.0-alpha.903

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.903
  - @brains/contracts@0.2.0-alpha.903
  - @brains/utils@0.2.0-alpha.903

## 0.2.0-alpha.902

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.902
  - @brains/contracts@0.2.0-alpha.902
  - @brains/utils@0.2.0-alpha.902

## 0.2.0-alpha.901

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.901
  - @brains/contracts@0.2.0-alpha.901
  - @brains/utils@0.2.0-alpha.901

## 0.2.0-alpha.900

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.900
  - @brains/contracts@0.2.0-alpha.900
  - @brains/utils@0.2.0-alpha.900

## 0.2.0-alpha.899

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.899
  - @brains/contracts@0.2.0-alpha.899
  - @brains/utils@0.2.0-alpha.899

## 0.2.0-alpha.898

### Patch Changes

- Updated dependencies [[`cf08c46`](https://github.com/rizom-ai/brains/commit/cf08c46051d6499bb3331d0b2ae4716079f8e0d4)]:
  - @brains/contracts@0.2.0-alpha.898
  - @brains/sdk@0.2.0-alpha.898
  - @brains/utils@0.2.0-alpha.898

## 0.2.0-alpha.897

### Patch Changes

- Updated dependencies [[`9eea980`](https://github.com/rizom-ai/brains/commit/9eea9806e435e286f42e4680210c97a4e86cc5a3)]:
  - @brains/sdk@0.2.0-alpha.897
  - @brains/contracts@0.2.0-alpha.897
  - @brains/utils@0.2.0-alpha.897

## 0.2.0-alpha.896

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.896
  - @brains/contracts@0.2.0-alpha.896
  - @brains/utils@0.2.0-alpha.896

## 0.2.0-alpha.895

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.895
  - @brains/contracts@0.2.0-alpha.895
  - @brains/utils@0.2.0-alpha.895

## 0.2.0-alpha.894

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.894
  - @brains/contracts@0.2.0-alpha.894
  - @brains/utils@0.2.0-alpha.894

## 0.2.0-alpha.893

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.893
  - @brains/contracts@0.2.0-alpha.893
  - @brains/utils@0.2.0-alpha.893

## 0.2.0-alpha.892

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.892
  - @brains/contracts@0.2.0-alpha.892
  - @brains/utils@0.2.0-alpha.892

## 0.2.0-alpha.891

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.891
  - @brains/contracts@0.2.0-alpha.891
  - @brains/utils@0.2.0-alpha.891

## 0.2.0-alpha.890

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.890
  - @brains/contracts@0.2.0-alpha.890
  - @brains/utils@0.2.0-alpha.890

## 0.2.0-alpha.889

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.889
  - @brains/contracts@0.2.0-alpha.889
  - @brains/utils@0.2.0-alpha.889

## 0.2.0-alpha.888

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.888
  - @brains/contracts@0.2.0-alpha.888
  - @brains/utils@0.2.0-alpha.888

## 0.2.0-alpha.887

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.887
  - @brains/contracts@0.2.0-alpha.887
  - @brains/utils@0.2.0-alpha.887

## 0.2.0-alpha.886

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.886
  - @brains/contracts@0.2.0-alpha.886
  - @brains/utils@0.2.0-alpha.886

## 0.2.0-alpha.885

### Patch Changes

- [#1256](https://github.com/rizom-ai/brains/pull/1256) [`fa887ff`](https://github.com/rizom-ai/brains/commit/fa887ff3af9052cd4d6f7d5ff1803b1be93ad9e1) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A person can rename their own passkeys, such as "MacBook" or "Phone", to tell them apart. On Studio's account page each passkey has a quiet Rename link beside its name: it turns the name into a field, Enter saves and Escape puts it back. A name is 1 to 60 characters. Nobody can rename another person's passkey. Administration shows the same name in People. A passkey that was never renamed keeps "Synced passkey" or "Device passkey".
- Updated dependencies [[`fa887ff`](https://github.com/rizom-ai/brains/commit/fa887ff3af9052cd4d6f7d5ff1803b1be93ad9e1)]:
  - @brains/contracts@0.2.0-alpha.885
  - @brains/sdk@0.2.0-alpha.885
  - @brains/utils@0.2.0-alpha.885

## 0.2.0-alpha.884

### Patch Changes

- Updated dependencies [[`a147aaf`](https://github.com/rizom-ai/brains/commit/a147aafb11ad32ec8bfa53fd8e1845bac803aefd)]:
  - @brains/contracts@0.2.0-alpha.884
  - @brains/sdk@0.2.0-alpha.884
  - @brains/utils@0.2.0-alpha.884

## 0.2.0-alpha.883

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.883
  - @brains/contracts@0.2.0-alpha.883
  - @brains/utils@0.2.0-alpha.883

## 0.2.0-alpha.882

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.882
  - @brains/contracts@0.2.0-alpha.882
  - @brains/utils@0.2.0-alpha.882

## 0.2.0-alpha.881

### Patch Changes

- Updated dependencies [[`f567749`](https://github.com/rizom-ai/brains/commit/f567749b865fc1c1d6b91274b039e24cac15e704)]:
  - @brains/contracts@0.2.0-alpha.881
  - @brains/sdk@0.2.0-alpha.881
  - @brains/utils@0.2.0-alpha.881

## 0.2.0-alpha.880

### Patch Changes

- Updated dependencies [[`39e18a1`](https://github.com/rizom-ai/brains/commit/39e18a11d87bb343645f7112684561335d64e5af)]:
  - @brains/contracts@0.2.0-alpha.880
  - @brains/sdk@0.2.0-alpha.880
  - @brains/utils@0.2.0-alpha.880

## 0.2.0-alpha.879

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.879
  - @brains/contracts@0.2.0-alpha.879
  - @brains/utils@0.2.0-alpha.879

## 0.2.0-alpha.878

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.878
  - @brains/contracts@0.2.0-alpha.878
  - @brains/utils@0.2.0-alpha.878

## 0.2.0-alpha.877

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.877
  - @brains/contracts@0.2.0-alpha.877
  - @brains/utils@0.2.0-alpha.877

## 0.2.0-alpha.876

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.876
  - @brains/contracts@0.2.0-alpha.876
  - @brains/utils@0.2.0-alpha.876

## 0.2.0-alpha.875

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.875
  - @brains/contracts@0.2.0-alpha.875
  - @brains/utils@0.2.0-alpha.875

## 0.2.0-alpha.874

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.874
  - @brains/contracts@0.2.0-alpha.874
  - @brains/utils@0.2.0-alpha.874

## 0.2.0-alpha.873

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.873
  - @brains/contracts@0.2.0-alpha.873
  - @brains/utils@0.2.0-alpha.873

## 0.2.0-alpha.872

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.872
  - @brains/contracts@0.2.0-alpha.872
  - @brains/utils@0.2.0-alpha.872

## 0.2.0-alpha.871

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.871
  - @brains/contracts@0.2.0-alpha.871
  - @brains/utils@0.2.0-alpha.871

## 0.2.0-alpha.870

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.870
  - @brains/contracts@0.2.0-alpha.870
  - @brains/utils@0.2.0-alpha.870

## 0.2.0-alpha.869

### Minor Changes

- [#1228](https://github.com/rizom-ai/brains/pull/1228) [`22db4dc`](https://github.com/rizom-ai/brains/commit/22db4dc0b507720924d040aa9184144678c57d76) Thanks [@yeehaa123](https://github.com/yeehaa123)! - An action that asks for confirmation is no longer drawn as a danger button for that reason alone. A workspace action, or one control of it, declares `destructive: true` when it deletes, cancels or revokes something, and only that draws the red button. "Publish site" and "Publish now" are primary again. Deleting a person, cancelling an invitation, revoking passkeys or sessions, detaching a channel, unlinking a peer, dropping an action item and suspending a person are red. Reactivating a person is not.

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.869
  - @brains/contracts@0.2.0-alpha.869
  - @brains/utils@0.2.0-alpha.869

## 0.2.0-alpha.868

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.868
  - @brains/contracts@0.2.0-alpha.868
  - @brains/utils@0.2.0-alpha.868

## 0.2.0-alpha.867

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.867
  - @brains/contracts@0.2.0-alpha.867
  - @brains/utils@0.2.0-alpha.867

## 0.2.0-alpha.866

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.866
  - @brains/contracts@0.2.0-alpha.866
  - @brains/utils@0.2.0-alpha.866

## 0.2.0-alpha.865

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.865
  - @brains/contracts@0.2.0-alpha.865
  - @brains/utils@0.2.0-alpha.865

## 0.2.0-alpha.864

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.864
  - @brains/contracts@0.2.0-alpha.864
  - @brains/utils@0.2.0-alpha.864

## 0.2.0-alpha.863

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.863
  - @brains/contracts@0.2.0-alpha.863
  - @brains/utils@0.2.0-alpha.863

## 0.2.0-alpha.862

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.862
  - @brains/contracts@0.2.0-alpha.862
  - @brains/utils@0.2.0-alpha.862

## 0.2.0-alpha.861

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.861
  - @brains/contracts@0.2.0-alpha.861
  - @brains/utils@0.2.0-alpha.861

## 0.2.0-alpha.860

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.860
  - @brains/contracts@0.2.0-alpha.860
  - @brains/utils@0.2.0-alpha.860

## 0.2.0-alpha.859

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.859
  - @brains/contracts@0.2.0-alpha.859
  - @brains/utils@0.2.0-alpha.859

## 0.2.0-alpha.858

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.858
  - @brains/contracts@0.2.0-alpha.858
  - @brains/utils@0.2.0-alpha.858

## 0.2.0-alpha.857

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.857
  - @brains/contracts@0.2.0-alpha.857
  - @brains/utils@0.2.0-alpha.857

## 0.2.0-alpha.856

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.856
  - @brains/contracts@0.2.0-alpha.856
  - @brains/utils@0.2.0-alpha.856

## 0.2.0-alpha.855

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.855
  - @brains/contracts@0.2.0-alpha.855
  - @brains/utils@0.2.0-alpha.855

## 0.2.0-alpha.854

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.854
  - @brains/contracts@0.2.0-alpha.854
  - @brains/utils@0.2.0-alpha.854

## 0.2.0-alpha.853

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.853
  - @brains/contracts@0.2.0-alpha.853
  - @brains/utils@0.2.0-alpha.853

## 0.2.0-alpha.852

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.852
  - @brains/contracts@0.2.0-alpha.852
  - @brains/utils@0.2.0-alpha.852

## 0.2.0-alpha.851

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.851
  - @brains/contracts@0.2.0-alpha.851
  - @brains/utils@0.2.0-alpha.851

## 0.2.0-alpha.850

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.850
  - @brains/contracts@0.2.0-alpha.850
  - @brains/utils@0.2.0-alpha.850

## 0.2.0-alpha.849

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.849
  - @brains/contracts@0.2.0-alpha.849
  - @brains/utils@0.2.0-alpha.849

## 0.2.0-alpha.848

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.848
  - @brains/contracts@0.2.0-alpha.848
  - @brains/utils@0.2.0-alpha.848

## 0.2.0-alpha.847

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.847
  - @brains/contracts@0.2.0-alpha.847
  - @brains/utils@0.2.0-alpha.847

## 0.2.0-alpha.846

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.846
  - @brains/contracts@0.2.0-alpha.846
  - @brains/utils@0.2.0-alpha.846

## 0.2.0-alpha.845

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.845
  - @brains/contracts@0.2.0-alpha.845
  - @brains/utils@0.2.0-alpha.845

## 0.2.0-alpha.844

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.844
  - @brains/contracts@0.2.0-alpha.844
  - @brains/utils@0.2.0-alpha.844

## 0.2.0-alpha.843

### Patch Changes

- Updated dependencies [[`19896e0`](https://github.com/rizom-ai/brains/commit/19896e02417d44a40fb954ad2a67ffa23493e95b)]:
  - @brains/contracts@0.2.0-alpha.843
  - @brains/sdk@0.2.0-alpha.843
  - @brains/utils@0.2.0-alpha.843

## 0.2.0-alpha.842

### Patch Changes

- Updated dependencies [[`9537af7`](https://github.com/rizom-ai/brains/commit/9537af7ec22a3dc90cb4d302982788bc9c625192)]:
  - @brains/utils@0.2.0-alpha.842
  - @brains/sdk@0.2.0-alpha.842
  - @brains/contracts@0.2.0-alpha.842

## 0.2.0-alpha.841

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.841
  - @brains/contracts@0.2.0-alpha.841
  - @brains/utils@0.2.0-alpha.841

## 0.2.0-alpha.840

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.840
  - @brains/contracts@0.2.0-alpha.840
  - @brains/utils@0.2.0-alpha.840

## 0.2.0-alpha.839

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.839
  - @brains/contracts@0.2.0-alpha.839
  - @brains/utils@0.2.0-alpha.839

## 0.2.0-alpha.838

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.838
  - @brains/contracts@0.2.0-alpha.838
  - @brains/utils@0.2.0-alpha.838

## 0.2.0-alpha.837

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.837
  - @brains/contracts@0.2.0-alpha.837
  - @brains/utils@0.2.0-alpha.837

## 0.2.0-alpha.836

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.836
  - @brains/contracts@0.2.0-alpha.836
  - @brains/utils@0.2.0-alpha.836

## 0.2.0-alpha.835

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.835
  - @brains/contracts@0.2.0-alpha.835
  - @brains/utils@0.2.0-alpha.835

## 0.2.0-alpha.834

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.834
  - @brains/contracts@0.2.0-alpha.834
  - @brains/utils@0.2.0-alpha.834

## 0.2.0-alpha.833

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.833
  - @brains/contracts@0.2.0-alpha.833
  - @brains/utils@0.2.0-alpha.833

## 0.2.0-alpha.832

### Patch Changes

- Updated dependencies [[`6d12a5d`](https://github.com/rizom-ai/brains/commit/6d12a5d3938c48f47957e2f85ab8c4209e20c973)]:
  - @brains/contracts@0.2.0-alpha.832
  - @brains/sdk@0.2.0-alpha.832
  - @brains/utils@0.2.0-alpha.832

## 0.2.0-alpha.831

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.831
  - @brains/contracts@0.2.0-alpha.831
  - @brains/utils@0.2.0-alpha.831

## 0.2.0-alpha.830

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.830
  - @brains/contracts@0.2.0-alpha.830
  - @brains/utils@0.2.0-alpha.830

## 0.2.0-alpha.829

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.829
  - @brains/contracts@0.2.0-alpha.829
  - @brains/utils@0.2.0-alpha.829

## 0.2.0-alpha.828

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.828
  - @brains/contracts@0.2.0-alpha.828
  - @brains/utils@0.2.0-alpha.828

## 0.2.0-alpha.827

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.827
  - @brains/contracts@0.2.0-alpha.827
  - @brains/utils@0.2.0-alpha.827

## 0.2.0-alpha.826

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.826
  - @brains/contracts@0.2.0-alpha.826
  - @brains/utils@0.2.0-alpha.826

## 0.2.0-alpha.825

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.825
  - @brains/contracts@0.2.0-alpha.825
  - @brains/utils@0.2.0-alpha.825

## 0.2.0-alpha.824

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.824
  - @brains/contracts@0.2.0-alpha.824
  - @brains/utils@0.2.0-alpha.824

## 0.2.0-alpha.823

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.823
  - @brains/contracts@0.2.0-alpha.823
  - @brains/utils@0.2.0-alpha.823

## 0.2.0-alpha.822

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.822
  - @brains/contracts@0.2.0-alpha.822
  - @brains/utils@0.2.0-alpha.822

## 0.2.0-alpha.821

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.821
  - @brains/contracts@0.2.0-alpha.821
  - @brains/utils@0.2.0-alpha.821

## 0.2.0-alpha.820

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.820
  - @brains/contracts@0.2.0-alpha.820
  - @brains/utils@0.2.0-alpha.820

## 0.2.0-alpha.819

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.819
  - @brains/contracts@0.2.0-alpha.819
  - @brains/utils@0.2.0-alpha.819

## 0.2.0-alpha.818

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.818
  - @brains/contracts@0.2.0-alpha.818
  - @brains/utils@0.2.0-alpha.818

## 0.2.0-alpha.817

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.817
  - @brains/contracts@0.2.0-alpha.817
  - @brains/utils@0.2.0-alpha.817

## 0.2.0-alpha.816

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.816
  - @brains/contracts@0.2.0-alpha.816
  - @brains/utils@0.2.0-alpha.816

## 0.2.0-alpha.815

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.815
  - @brains/contracts@0.2.0-alpha.815
  - @brains/utils@0.2.0-alpha.815

## 0.2.0-alpha.814

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.814
  - @brains/contracts@0.2.0-alpha.814
  - @brains/utils@0.2.0-alpha.814

## 0.2.0-alpha.813

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.813
  - @brains/contracts@0.2.0-alpha.813
  - @brains/utils@0.2.0-alpha.813

## 0.2.0-alpha.812

### Patch Changes

- Updated dependencies [[`bcc97a0`](https://github.com/rizom-ai/brains/commit/bcc97a0dec23b6c283bbec9ffe365490c4ef2662), [`d23cae4`](https://github.com/rizom-ai/brains/commit/d23cae458380fee94c98efd06f25c297f5b86635)]:
  - @brains/contracts@0.2.0-alpha.812
  - @brains/sdk@0.2.0-alpha.812
  - @brains/utils@0.2.0-alpha.812

## 0.2.0-alpha.811

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.811
  - @brains/contracts@0.2.0-alpha.811
  - @brains/utils@0.2.0-alpha.811

## 0.2.0-alpha.810

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.810
  - @brains/contracts@0.2.0-alpha.810
  - @brains/utils@0.2.0-alpha.810

## 0.2.0-alpha.809

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.809
  - @brains/contracts@0.2.0-alpha.809
  - @brains/utils@0.2.0-alpha.809

## 0.2.0-alpha.808

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.808
  - @brains/contracts@0.2.0-alpha.808
  - @brains/utils@0.2.0-alpha.808

## 0.2.0-alpha.807

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.807
  - @brains/contracts@0.2.0-alpha.807
  - @brains/utils@0.2.0-alpha.807

## 0.2.0-alpha.806

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.806
  - @brains/contracts@0.2.0-alpha.806
  - @brains/utils@0.2.0-alpha.806

## 0.2.0-alpha.805

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.805
  - @brains/contracts@0.2.0-alpha.805
  - @brains/utils@0.2.0-alpha.805

## 0.2.0-alpha.804

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.804
  - @brains/contracts@0.2.0-alpha.804
  - @brains/utils@0.2.0-alpha.804

## 0.2.0-alpha.803

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.803
  - @brains/contracts@0.2.0-alpha.803
  - @brains/utils@0.2.0-alpha.803

## 0.2.0-alpha.802

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.802
  - @brains/contracts@0.2.0-alpha.802
  - @brains/utils@0.2.0-alpha.802

## 0.2.0-alpha.801

### Patch Changes

- Updated dependencies [[`5e2c373`](https://github.com/rizom-ai/brains/commit/5e2c3736ff82b900ecfb6f689fe067b94cb4766c)]:
  - @brains/contracts@0.2.0-alpha.801
  - @brains/sdk@0.2.0-alpha.801
  - @brains/utils@0.2.0-alpha.801

## 0.2.0-alpha.800

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.800
  - @brains/contracts@0.2.0-alpha.800
  - @brains/utils@0.2.0-alpha.800

## 0.2.0-alpha.799

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.799
  - @brains/contracts@0.2.0-alpha.799
  - @brains/utils@0.2.0-alpha.799

## 0.2.0-alpha.798

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.798
  - @brains/contracts@0.2.0-alpha.798
  - @brains/utils@0.2.0-alpha.798

## 0.2.0-alpha.797

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.797
  - @brains/contracts@0.2.0-alpha.797
  - @brains/utils@0.2.0-alpha.797

## 0.2.0-alpha.796

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.796
  - @brains/contracts@0.2.0-alpha.796
  - @brains/utils@0.2.0-alpha.796

## 0.2.0-alpha.795

### Minor Changes

- [#1076](https://github.com/rizom-ai/brains/pull/1076) [`fd4b85e`](https://github.com/rizom-ai/brains/commit/fd4b85e54f30fdfdfb84a8485d23c0d95dc480c9) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Studio opens on Home, and the event log moves to History.

  - Home replaces Overview. It opens on one sentence that says how much needs you, and a box that saves a note or asks Chat. Below are three bands. "Needs you" lists only what waits, each item with the verb that clears it. "Continue" brings back recent drafts and conversations, and "Recently published" lists what went out. The brain's health is one line at the bottom, linking to History.
  - Workspaces can say what needs the person. A registration's `attentionProvider` (or a declarative workspace's `attention`) returns items with a title, detail, severity and the verb that opens the page that clears them. The inbox and Administration provide theirs. A plugin that provides its own items keeps its dashboard widget out of "Needs you". Home's sidebar count is the number of items it lists.
  - History, under Brain, keeps what happened over the last week instead of the last day. Repeated saves of one entry read once, and a run of the same change reads as one line.
  - Overview's 24-hour timeline and its column of widgets are gone.

### Patch Changes

- Updated dependencies [[`fd4b85e`](https://github.com/rizom-ai/brains/commit/fd4b85e54f30fdfdfb84a8485d23c0d95dc480c9)]:
  - @brains/sdk@0.2.0-alpha.795
  - @brains/contracts@0.2.0-alpha.795
  - @brains/utils@0.2.0-alpha.795

## 0.2.0-alpha.794

### Patch Changes

- Updated dependencies [[`6cf28c6`](https://github.com/rizom-ai/brains/commit/6cf28c6fe5e38b4569b4ff0dc9b328cff20c0205)]:
  - @brains/contracts@0.2.0-alpha.794
  - @brains/sdk@0.2.0-alpha.794
  - @brains/utils@0.2.0-alpha.794

## 0.2.0-alpha.793

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.793
  - @brains/contracts@0.2.0-alpha.793
  - @brains/utils@0.2.0-alpha.793

## 0.2.0-alpha.792

### Patch Changes

- Updated dependencies [[`a52afd8`](https://github.com/rizom-ai/brains/commit/a52afd851a87a7333c51dfec485d59136dbf418e)]:
  - @brains/contracts@0.2.0-alpha.792
  - @brains/sdk@0.2.0-alpha.792
  - @brains/utils@0.2.0-alpha.792

## 0.2.0-alpha.791

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.791
  - @brains/contracts@0.2.0-alpha.791
  - @brains/utils@0.2.0-alpha.791

## 0.2.0-alpha.790

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.790
  - @brains/contracts@0.2.0-alpha.790
  - @brains/utils@0.2.0-alpha.790

## 0.2.0-alpha.789

### Patch Changes

- Updated dependencies [[`a5be1aa`](https://github.com/rizom-ai/brains/commit/a5be1aa11f9f800c98551ee091ac3ef6fb397158)]:
  - @brains/contracts@0.2.0-alpha.789
  - @brains/sdk@0.2.0-alpha.789
  - @brains/utils@0.2.0-alpha.789

## 0.2.0-alpha.788

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.788
  - @brains/contracts@0.2.0-alpha.788
  - @brains/utils@0.2.0-alpha.788

## 0.2.0-alpha.787

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.787
  - @brains/contracts@0.2.0-alpha.787
  - @brains/utils@0.2.0-alpha.787

## 0.2.0-alpha.786

### Patch Changes

- [#1066](https://github.com/rizom-ai/brains/pull/1066) [`d7c683c`](https://github.com/rizom-ai/brains/commit/d7c683c94c2b1dce52ff205736602f34ce94e043) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Studio's navigation is one sidebar with five sections: Home, Library, Publish, Chat and Brain.

  - A Studio workspace names its section with `section` (`home`, `library`, `publish`, `chat` or `brain`). It is Brain when none is named, and an unknown section is refused, so plugins place their pages without adding sections:
    - Inbox and Board are in Home.
    - Publishing, Site and Traffic are in Publish.
    - Guest chat is in Chat, listed under it beside Chat itself.
    - LinkedIn import is in Library.
    - Content sync and Administration are in Brain.
  - The section you are in lists its destinations under its heading. Library, Publish and Brain open in place to browse without leaving the page; Home and Chat open their pages. The ordinals and the second column are gone, and Administration is no longer a special case.
  - Library lists the types that hold something, the ones opened most recently first. Empty types are under All types.

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.786
  - @brains/contracts@0.2.0-alpha.786
  - @brains/utils@0.2.0-alpha.786

## 0.2.0-alpha.785

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.785
  - @brains/contracts@0.2.0-alpha.785
  - @brains/utils@0.2.0-alpha.785

## 0.2.0-alpha.784

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.784
  - @brains/contracts@0.2.0-alpha.784
  - @brains/utils@0.2.0-alpha.784

## 0.2.0-alpha.783

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.783
  - @brains/contracts@0.2.0-alpha.783
  - @brains/utils@0.2.0-alpha.783

## 0.2.0-alpha.782

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.782
  - @brains/contracts@0.2.0-alpha.782
  - @brains/utils@0.2.0-alpha.782

## 0.2.0-alpha.781

### Patch Changes

- Updated dependencies [[`b1b08de`](https://github.com/rizom-ai/brains/commit/b1b08de76f5779cbb32b6f0d0e5e5f20a798f7ab)]:
  - @brains/contracts@0.2.0-alpha.781
  - @brains/sdk@0.2.0-alpha.781
  - @brains/utils@0.2.0-alpha.781

## 0.2.0-alpha.780

### Patch Changes

- Updated dependencies [[`f9aae55`](https://github.com/rizom-ai/brains/commit/f9aae553b12c1de03839ef758e1321cf6b86c5cc)]:
  - @brains/contracts@0.2.0-alpha.780
  - @brains/sdk@0.2.0-alpha.780
  - @brains/utils@0.2.0-alpha.780

## 0.2.0-alpha.779

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.779
  - @brains/contracts@0.2.0-alpha.779
  - @brains/utils@0.2.0-alpha.779

## 0.2.0-alpha.778

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.778
  - @brains/contracts@0.2.0-alpha.778
  - @brains/utils@0.2.0-alpha.778

## 0.2.0-alpha.777

### Patch Changes

- Updated dependencies [[`0a8b563`](https://github.com/rizom-ai/brains/commit/0a8b5632c175ac618101aed5ae9fa727a6408743)]:
  - @brains/contracts@0.2.0-alpha.777
  - @brains/sdk@0.2.0-alpha.777
  - @brains/utils@0.2.0-alpha.777

## 0.2.0-alpha.776

### Patch Changes

- Updated dependencies [[`fab1f73`](https://github.com/rizom-ai/brains/commit/fab1f73985b8fc7f63f332f252d233b20c5f4be5)]:
  - @brains/contracts@0.2.0-alpha.776
  - @brains/sdk@0.2.0-alpha.776
  - @brains/utils@0.2.0-alpha.776

## 0.2.0-alpha.775

### Patch Changes

- Updated dependencies [[`8158b6a`](https://github.com/rizom-ai/brains/commit/8158b6a3d2153258161cc3781a5fe31de74e94a2)]:
  - @brains/contracts@0.2.0-alpha.775
  - @brains/sdk@0.2.0-alpha.775
  - @brains/utils@0.2.0-alpha.775

## 0.2.0-alpha.774

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.774
  - @brains/contracts@0.2.0-alpha.774
  - @brains/utils@0.2.0-alpha.774

## 0.2.0-alpha.773

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.773
  - @brains/contracts@0.2.0-alpha.773
  - @brains/utils@0.2.0-alpha.773

## 0.2.0-alpha.772

### Patch Changes

- Updated dependencies [[`08e8ee5`](https://github.com/rizom-ai/brains/commit/08e8ee536d674ee23a1abb5fd0d0a8205a12a3d4), [`74901a1`](https://github.com/rizom-ai/brains/commit/74901a1e43935e5e64ecaab090c0824689bf0631)]:
  - @brains/contracts@0.2.0-alpha.772
  - @brains/sdk@0.2.0-alpha.772
  - @brains/utils@0.2.0-alpha.772

## 0.2.0-alpha.771

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.771
  - @brains/contracts@0.2.0-alpha.771
  - @brains/utils@0.2.0-alpha.771

## 0.2.0-alpha.770

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.770
  - @brains/contracts@0.2.0-alpha.770
  - @brains/utils@0.2.0-alpha.770

## 0.2.0-alpha.769

### Patch Changes

- Updated dependencies [[`f388015`](https://github.com/rizom-ai/brains/commit/f3880158840d002dfd99e8f776302f36b63b2a76)]:
  - @brains/contracts@0.2.0-alpha.769
  - @brains/sdk@0.2.0-alpha.769
  - @brains/utils@0.2.0-alpha.769

## 0.2.0-alpha.768

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.768
  - @brains/contracts@0.2.0-alpha.768
  - @brains/utils@0.2.0-alpha.768

## 0.2.0-alpha.767

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.767
  - @brains/contracts@0.2.0-alpha.767
  - @brains/utils@0.2.0-alpha.767

## 0.2.0-alpha.766

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.766
  - @brains/contracts@0.2.0-alpha.766
  - @brains/utils@0.2.0-alpha.766

## 0.2.0-alpha.765

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.765
  - @brains/contracts@0.2.0-alpha.765
  - @brains/utils@0.2.0-alpha.765

## 0.2.0-alpha.764

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.764
  - @brains/contracts@0.2.0-alpha.764
  - @brains/utils@0.2.0-alpha.764

## 0.2.0-alpha.763

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.763
  - @brains/contracts@0.2.0-alpha.763
  - @brains/utils@0.2.0-alpha.763

## 0.2.0-alpha.762

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.762
  - @brains/contracts@0.2.0-alpha.762
  - @brains/utils@0.2.0-alpha.762

## 0.2.0-alpha.761

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.761
  - @brains/contracts@0.2.0-alpha.761
  - @brains/utils@0.2.0-alpha.761

## 0.2.0-alpha.760

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.760
  - @brains/contracts@0.2.0-alpha.760
  - @brains/utils@0.2.0-alpha.760

## 0.2.0-alpha.759

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.759
  - @brains/contracts@0.2.0-alpha.759
  - @brains/utils@0.2.0-alpha.759

## 0.2.0-alpha.758

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.758
  - @brains/contracts@0.2.0-alpha.758
  - @brains/utils@0.2.0-alpha.758

## 0.2.0-alpha.757

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.757
  - @brains/contracts@0.2.0-alpha.757
  - @brains/utils@0.2.0-alpha.757

## 0.2.0-alpha.756

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.756
  - @brains/contracts@0.2.0-alpha.756
  - @brains/utils@0.2.0-alpha.756

## 0.2.0-alpha.755

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.755
  - @brains/contracts@0.2.0-alpha.755
  - @brains/utils@0.2.0-alpha.755

## 0.2.0-alpha.754

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.754
  - @brains/contracts@0.2.0-alpha.754
  - @brains/utils@0.2.0-alpha.754

## 0.2.0-alpha.753

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.753
  - @brains/contracts@0.2.0-alpha.753
  - @brains/utils@0.2.0-alpha.753

## 0.2.0-alpha.752

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.752
  - @brains/contracts@0.2.0-alpha.752
  - @brains/utils@0.2.0-alpha.752

## 0.2.0-alpha.751

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.751
  - @brains/contracts@0.2.0-alpha.751
  - @brains/utils@0.2.0-alpha.751

## 0.2.0-alpha.750

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.750
  - @brains/contracts@0.2.0-alpha.750
  - @brains/utils@0.2.0-alpha.750

## 0.2.0-alpha.749

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.749
  - @brains/contracts@0.2.0-alpha.749
  - @brains/utils@0.2.0-alpha.749

## 0.2.0-alpha.748

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.748
  - @brains/contracts@0.2.0-alpha.748
  - @brains/utils@0.2.0-alpha.748

## 0.2.0-alpha.747

### Patch Changes

- Updated dependencies [[`2aaa9d1`](https://github.com/rizom-ai/brains/commit/2aaa9d14fb6facf57d4767663729d8e983428f9a)]:
  - @brains/contracts@0.2.0-alpha.747
  - @brains/utils@0.2.0-alpha.747
  - @brains/sdk@0.2.0-alpha.747

## 0.2.0-alpha.746

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.746
  - @brains/contracts@0.2.0-alpha.746
  - @brains/utils@0.2.0-alpha.746

## 0.2.0-alpha.745

### Patch Changes

- Updated dependencies [[`0875c14`](https://github.com/rizom-ai/brains/commit/0875c14c126c95e76cc5c9df7401a44412a4ef9b)]:
  - @brains/contracts@0.2.0-alpha.745
  - @brains/sdk@0.2.0-alpha.745
  - @brains/utils@0.2.0-alpha.745

## 0.2.0-alpha.744

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.744
  - @brains/contracts@0.2.0-alpha.744
  - @brains/utils@0.2.0-alpha.744

## 0.2.0-alpha.743

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.743
  - @brains/contracts@0.2.0-alpha.743
  - @brains/utils@0.2.0-alpha.743

## 0.2.0-alpha.742

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.742
  - @brains/contracts@0.2.0-alpha.742
  - @brains/utils@0.2.0-alpha.742

## 0.2.0-alpha.741

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.741
  - @brains/contracts@0.2.0-alpha.741
  - @brains/utils@0.2.0-alpha.741

## 0.2.0-alpha.740

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.740
  - @brains/contracts@0.2.0-alpha.740
  - @brains/utils@0.2.0-alpha.740

## 0.2.0-alpha.739

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.739
  - @brains/contracts@0.2.0-alpha.739
  - @brains/utils@0.2.0-alpha.739

## 0.2.0-alpha.738

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.738
  - @brains/contracts@0.2.0-alpha.738
  - @brains/utils@0.2.0-alpha.738

## 0.2.0-alpha.737

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.737
  - @brains/contracts@0.2.0-alpha.737
  - @brains/utils@0.2.0-alpha.737

## 0.2.0-alpha.736

### Patch Changes

- Updated dependencies [[`1692317`](https://github.com/rizom-ai/brains/commit/16923178f2424787d96961720f56f0a0ebaa1ab2)]:
  - @brains/contracts@0.2.0-alpha.736
  - @brains/sdk@0.2.0-alpha.736
  - @brains/utils@0.2.0-alpha.736

## 0.2.0-alpha.735

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.735
  - @brains/contracts@0.2.0-alpha.735
  - @brains/utils@0.2.0-alpha.735

## 0.2.0-alpha.734

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.734
  - @brains/contracts@0.2.0-alpha.734
  - @brains/utils@0.2.0-alpha.734

## 0.2.0-alpha.733

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.733
  - @brains/contracts@0.2.0-alpha.733
  - @brains/utils@0.2.0-alpha.733

## 0.2.0-alpha.732

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.732
  - @brains/contracts@0.2.0-alpha.732
  - @brains/utils@0.2.0-alpha.732

## 0.2.0-alpha.731

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.731
  - @brains/contracts@0.2.0-alpha.731
  - @brains/utils@0.2.0-alpha.731

## 0.2.0-alpha.730

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.730
  - @brains/contracts@0.2.0-alpha.730
  - @brains/utils@0.2.0-alpha.730

## 0.2.0-alpha.729

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.729
  - @brains/contracts@0.2.0-alpha.729
  - @brains/utils@0.2.0-alpha.729

## 0.2.0-alpha.728

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.728
  - @brains/contracts@0.2.0-alpha.728
  - @brains/utils@0.2.0-alpha.728

## 0.2.0-alpha.727

### Patch Changes

- Updated dependencies [[`a57b365`](https://github.com/rizom-ai/brains/commit/a57b365b06adc462b6c4323d17e7046119f0a90b)]:
  - @brains/contracts@0.2.0-alpha.727
  - @brains/sdk@0.2.0-alpha.727
  - @brains/utils@0.2.0-alpha.727

## 0.2.0-alpha.726

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.726
  - @brains/contracts@0.2.0-alpha.726
  - @brains/utils@0.2.0-alpha.726

## 0.2.0-alpha.725

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.725
  - @brains/contracts@0.2.0-alpha.725
  - @brains/utils@0.2.0-alpha.725

## 0.2.0-alpha.724

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.724
  - @brains/contracts@0.2.0-alpha.724
  - @brains/utils@0.2.0-alpha.724

## 0.2.0-alpha.723

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.723
  - @brains/contracts@0.2.0-alpha.723
  - @brains/utils@0.2.0-alpha.723

## 0.2.0-alpha.722

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.722
  - @brains/contracts@0.2.0-alpha.722
  - @brains/utils@0.2.0-alpha.722

## 0.2.0-alpha.721

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.721
  - @brains/contracts@0.2.0-alpha.721
  - @brains/utils@0.2.0-alpha.721

## 0.2.0-alpha.720

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.720
  - @brains/contracts@0.2.0-alpha.720
  - @brains/utils@0.2.0-alpha.720

## 0.2.0-alpha.719

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.719
  - @brains/contracts@0.2.0-alpha.719
  - @brains/utils@0.2.0-alpha.719

## 0.2.0-alpha.718

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.718
  - @brains/contracts@0.2.0-alpha.718
  - @brains/utils@0.2.0-alpha.718

## 0.2.0-alpha.717

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.717
  - @brains/contracts@0.2.0-alpha.717
  - @brains/utils@0.2.0-alpha.717

## 0.2.0-alpha.716

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.716
  - @brains/contracts@0.2.0-alpha.716
  - @brains/utils@0.2.0-alpha.716

## 0.2.0-alpha.715

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.715
  - @brains/contracts@0.2.0-alpha.715
  - @brains/utils@0.2.0-alpha.715

## 0.2.0-alpha.714

### Patch Changes

- Updated dependencies [[`0741d0b`](https://github.com/rizom-ai/brains/commit/0741d0bf34ec3f086221ced6f212b57256fc4ca8), [`9bd95ad`](https://github.com/rizom-ai/brains/commit/9bd95ade782101ba4ead0e9686ba866c80c91bd9), [`178a524`](https://github.com/rizom-ai/brains/commit/178a524e797981b5435c8bdec297ee48bd374651), [`3e82a18`](https://github.com/rizom-ai/brains/commit/3e82a18e9850f3257ba1683919e877110d75bdcc)]:
  - @brains/sdk@0.2.0-alpha.714
  - @brains/contracts@0.2.0-alpha.714
  - @brains/utils@0.2.0-alpha.714

## 0.2.0-alpha.713

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.713
  - @brains/contracts@0.2.0-alpha.713
  - @brains/utils@0.2.0-alpha.713

## 0.2.0-alpha.712

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.712
  - @brains/contracts@0.2.0-alpha.712
  - @brains/utils@0.2.0-alpha.712

## 0.2.0-alpha.711

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.711
  - @brains/contracts@0.2.0-alpha.711
  - @brains/utils@0.2.0-alpha.711

## 0.2.0-alpha.710

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.710
  - @brains/contracts@0.2.0-alpha.710
  - @brains/utils@0.2.0-alpha.710

## 0.2.0-alpha.709

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.709
  - @brains/contracts@0.2.0-alpha.709
  - @brains/utils@0.2.0-alpha.709

## 0.2.0-alpha.708

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.708
  - @brains/contracts@0.2.0-alpha.708
  - @brains/utils@0.2.0-alpha.708

## 0.2.0-alpha.707

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.707
  - @brains/contracts@0.2.0-alpha.707
  - @brains/utils@0.2.0-alpha.707

## 0.2.0-alpha.706

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.706
  - @brains/contracts@0.2.0-alpha.706
  - @brains/utils@0.2.0-alpha.706

## 0.2.0-alpha.705

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.705
  - @brains/contracts@0.2.0-alpha.705
  - @brains/utils@0.2.0-alpha.705

## 0.2.0-alpha.704

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.704
  - @brains/contracts@0.2.0-alpha.704
  - @brains/utils@0.2.0-alpha.704

## 0.2.0-alpha.703

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.703
  - @brains/contracts@0.2.0-alpha.703
  - @brains/utils@0.2.0-alpha.703

## 0.2.0-alpha.702

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.702
  - @brains/contracts@0.2.0-alpha.702
  - @brains/utils@0.2.0-alpha.702

## 0.2.0-alpha.701

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.701
  - @brains/contracts@0.2.0-alpha.701
  - @brains/utils@0.2.0-alpha.701

## 0.2.0-alpha.700

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.700
  - @brains/contracts@0.2.0-alpha.700
  - @brains/utils@0.2.0-alpha.700

## 0.2.0-alpha.699

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.699
  - @brains/contracts@0.2.0-alpha.699
  - @brains/utils@0.2.0-alpha.699

## 0.2.0-alpha.698

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.698
  - @brains/contracts@0.2.0-alpha.698
  - @brains/utils@0.2.0-alpha.698

## 0.2.0-alpha.697

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.697
  - @brains/contracts@0.2.0-alpha.697
  - @brains/utils@0.2.0-alpha.697

## 0.2.0-alpha.696

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.696
  - @brains/contracts@0.2.0-alpha.696
  - @brains/utils@0.2.0-alpha.696

## 0.2.0-alpha.695

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.695
  - @brains/contracts@0.2.0-alpha.695
  - @brains/utils@0.2.0-alpha.695

## 0.2.0-alpha.694

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.694
  - @brains/contracts@0.2.0-alpha.694
  - @brains/utils@0.2.0-alpha.694

## 0.2.0-alpha.693

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.693
  - @brains/contracts@0.2.0-alpha.693
  - @brains/utils@0.2.0-alpha.693

## 0.2.0-alpha.692

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.692
  - @brains/contracts@0.2.0-alpha.692
  - @brains/utils@0.2.0-alpha.692

## 0.2.0-alpha.691

### Patch Changes

- Updated dependencies [[`dd6b1c7`](https://github.com/rizom-ai/brains/commit/dd6b1c722f7502a7fcfb2915a35dbf578a136298)]:
  - @brains/contracts@0.2.0-alpha.691
  - @brains/sdk@0.2.0-alpha.691
  - @brains/utils@0.2.0-alpha.691

## 0.2.0-alpha.690

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.690
  - @brains/contracts@0.2.0-alpha.690
  - @brains/utils@0.2.0-alpha.690

## 0.2.0-alpha.689

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.689
  - @brains/contracts@0.2.0-alpha.689
  - @brains/utils@0.2.0-alpha.689

## 0.2.0-alpha.688

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.688
  - @brains/contracts@0.2.0-alpha.688
  - @brains/utils@0.2.0-alpha.688

## 0.2.0-alpha.687

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.687
  - @brains/contracts@0.2.0-alpha.687
  - @brains/utils@0.2.0-alpha.687

## 0.2.0-alpha.686

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.686
  - @brains/contracts@0.2.0-alpha.686
  - @brains/utils@0.2.0-alpha.686
  - @brains/plugins@0.2.0-alpha.686

## 0.2.0-alpha.685

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.685
  - @brains/contracts@0.2.0-alpha.685
  - @brains/utils@0.2.0-alpha.685
  - @brains/plugins@0.2.0-alpha.685

## 0.2.0-alpha.684

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.684
  - @brains/contracts@0.2.0-alpha.684
  - @brains/utils@0.2.0-alpha.684
  - @brains/plugins@0.2.0-alpha.684

## 0.2.0-alpha.683

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.683
  - @brains/contracts@0.2.0-alpha.683
  - @brains/utils@0.2.0-alpha.683
  - @brains/plugins@0.2.0-alpha.683

## 0.2.0-alpha.682

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.682
  - @brains/contracts@0.2.0-alpha.682
  - @brains/utils@0.2.0-alpha.682
  - @brains/plugins@0.2.0-alpha.682

## 0.2.0-alpha.681

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.681
  - @brains/contracts@0.2.0-alpha.681
  - @brains/utils@0.2.0-alpha.681
  - @brains/plugins@0.2.0-alpha.681

## 0.2.0-alpha.680

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.680
  - @brains/sdk@0.2.0-alpha.680
  - @brains/contracts@0.2.0-alpha.680
  - @brains/utils@0.2.0-alpha.680

## 0.2.0-alpha.679

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.679
  - @brains/contracts@0.2.0-alpha.679
  - @brains/utils@0.2.0-alpha.679
  - @brains/plugins@0.2.0-alpha.679

## 0.2.0-alpha.678

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.678
  - @brains/contracts@0.2.0-alpha.678
  - @brains/utils@0.2.0-alpha.678
  - @brains/plugins@0.2.0-alpha.678

## 0.2.0-alpha.677

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.677
  - @brains/contracts@0.2.0-alpha.677
  - @brains/utils@0.2.0-alpha.677
  - @brains/plugins@0.2.0-alpha.677

## 0.2.0-alpha.676

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.676
  - @brains/contracts@0.2.0-alpha.676
  - @brains/utils@0.2.0-alpha.676
  - @brains/plugins@0.2.0-alpha.676

## 0.2.0-alpha.675

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.675
  - @brains/contracts@0.2.0-alpha.675
  - @brains/utils@0.2.0-alpha.675
  - @brains/plugins@0.2.0-alpha.675

## 0.2.0-alpha.674

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.674
  - @brains/contracts@0.2.0-alpha.674
  - @brains/utils@0.2.0-alpha.674
  - @brains/plugins@0.2.0-alpha.674

## 0.2.0-alpha.673

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.673
  - @brains/contracts@0.2.0-alpha.673
  - @brains/utils@0.2.0-alpha.673
  - @brains/plugins@0.2.0-alpha.673

## 0.2.0-alpha.672

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.672
  - @brains/contracts@0.2.0-alpha.672
  - @brains/utils@0.2.0-alpha.672
  - @brains/plugins@0.2.0-alpha.672

## 0.2.0-alpha.671

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.671
  - @brains/contracts@0.2.0-alpha.671
  - @brains/utils@0.2.0-alpha.671
  - @brains/plugins@0.2.0-alpha.671

## 0.2.0-alpha.670

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.670
  - @brains/contracts@0.2.0-alpha.670
  - @brains/utils@0.2.0-alpha.670
  - @brains/plugins@0.2.0-alpha.670

## 0.2.0-alpha.669

### Patch Changes

- Updated dependencies []:
  - @brains/sdk@0.2.0-alpha.669
  - @brains/contracts@0.2.0-alpha.669
  - @brains/utils@0.2.0-alpha.669
  - @brains/plugins@0.2.0-alpha.669

## 0.2.0-alpha.668

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.668
  - @brains/utils@0.2.0-alpha.668
  - @brains/plugins@0.2.0-alpha.668

## 0.2.0-alpha.667

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.667
  - @brains/contracts@0.2.0-alpha.667
  - @brains/utils@0.2.0-alpha.667

## 0.2.0-alpha.666

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.666
  - @brains/utils@0.2.0-alpha.666
  - @brains/plugins@0.2.0-alpha.666

## 0.2.0-alpha.665

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.665
  - @brains/utils@0.2.0-alpha.665
  - @brains/plugins@0.2.0-alpha.665

## 0.2.0-alpha.664

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.664
  - @brains/utils@0.2.0-alpha.664
  - @brains/plugins@0.2.0-alpha.664

## 0.2.0-alpha.663

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.663
  - @brains/utils@0.2.0-alpha.663
  - @brains/plugins@0.2.0-alpha.663

## 0.2.0-alpha.662

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.662
  - @brains/utils@0.2.0-alpha.662
  - @brains/plugins@0.2.0-alpha.662

## 0.2.0-alpha.661

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.661
  - @brains/utils@0.2.0-alpha.661
  - @brains/plugins@0.2.0-alpha.661

## 0.2.0-alpha.660

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.660
  - @brains/utils@0.2.0-alpha.660
  - @brains/plugins@0.2.0-alpha.660

## 0.2.0-alpha.659

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.659
  - @brains/utils@0.2.0-alpha.659
  - @brains/plugins@0.2.0-alpha.659

## 0.2.0-alpha.658

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.658
  - @brains/utils@0.2.0-alpha.658
  - @brains/plugins@0.2.0-alpha.658

## 0.2.0-alpha.657

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.657
  - @brains/utils@0.2.0-alpha.657
  - @brains/plugins@0.2.0-alpha.657

## 0.2.0-alpha.656

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.656
  - @brains/utils@0.2.0-alpha.656
  - @brains/plugins@0.2.0-alpha.656

## 0.2.0-alpha.655

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.655
  - @brains/utils@0.2.0-alpha.655
  - @brains/plugins@0.2.0-alpha.655

## 0.2.0-alpha.654

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.654
  - @brains/utils@0.2.0-alpha.654
  - @brains/plugins@0.2.0-alpha.654

## 0.2.0-alpha.653

### Patch Changes

- Updated dependencies [[`8db0c6d`](https://github.com/rizom-ai/brains/commit/8db0c6dec369bceb061939f3633f3b9846ba483f)]:
  - @brains/plugins@0.2.0-alpha.653
  - @brains/contracts@0.2.0-alpha.653
  - @brains/utils@0.2.0-alpha.653

## 0.2.0-alpha.652

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.652
  - @brains/utils@0.2.0-alpha.652
  - @brains/plugins@0.2.0-alpha.652

## 0.2.0-alpha.651

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.651
  - @brains/utils@0.2.0-alpha.651
  - @brains/plugins@0.2.0-alpha.651

## 0.2.0-alpha.650

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.650
  - @brains/utils@0.2.0-alpha.650
  - @brains/plugins@0.2.0-alpha.650

## 0.2.0-alpha.649

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.649
  - @brains/utils@0.2.0-alpha.649
  - @brains/plugins@0.2.0-alpha.649

## 0.2.0-alpha.648

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.648
  - @brains/utils@0.2.0-alpha.648
  - @brains/plugins@0.2.0-alpha.648

## 0.2.0-alpha.647

### Patch Changes

- [#846](https://github.com/rizom-ai/brains/pull/846) [`52e956e`](https://github.com/rizom-ai/brains/commit/52e956e691d81534c8b95fcbc944ec9bc5c08f57) Thanks [@yeehaa123](https://github.com/yeehaa123)! - An operator surface's failure reaches Studio in its public form, `{ error, code }`, with the HTTP status its code names. A workspace callback's `SdkError` keeps its code and public message, any other error is `handler_failed`, input or query state its schema refuses is `invalid_input` naming the offending paths, an undeclared action is `not_found`, a request below its permission is `permission_denied`, a stale prepared confirmation is `conflict`, and an answer outside what the surface declares is `invalid_response`. The diagnostic and its cause stay in the declaring package's log; Studio no longer shows the operator a message naming the package and surface, and a callback's own public message is no longer dropped. The Administration workspace refuses an action it does not route by code.
- Updated dependencies [[`5be493b`](https://github.com/rizom-ai/brains/commit/5be493b073fdffbfa34d0e7cbb5c56b3755d4710), [`881a78d`](https://github.com/rizom-ai/brains/commit/881a78d94b08a4118f9b48adb5df7af50b275476), [`52e956e`](https://github.com/rizom-ai/brains/commit/52e956e691d81534c8b95fcbc944ec9bc5c08f57), [`a2e7db7`](https://github.com/rizom-ai/brains/commit/a2e7db724ee73b295aab8270caf39559ca462242), [`8a8ff2b`](https://github.com/rizom-ai/brains/commit/8a8ff2b51b74e71441aeebff7057a768152fc0de), [`468104b`](https://github.com/rizom-ai/brains/commit/468104beef91e82a3635e582396ee4d3f0d0d47b)]:
  - @brains/plugins@0.2.0-alpha.647
  - @brains/contracts@0.2.0-alpha.647
  - @brains/utils@0.2.0-alpha.647

## 0.2.0-alpha.646

### Patch Changes

- Updated dependencies [[`d17741e`](https://github.com/rizom-ai/brains/commit/d17741ee9a90fe7a93ee10aed0fcb7e3d326a620), [`e2c6e83`](https://github.com/rizom-ai/brains/commit/e2c6e8328fb9ba84dfed78bd63933ed33efd50b0), [`74f58e6`](https://github.com/rizom-ai/brains/commit/74f58e6a99d1b60d5323a0da623db98a43a8a8ff), [`8429386`](https://github.com/rizom-ai/brains/commit/84293863b22d4be8a5cf1ac2341fd28bd13d8573), [`0e95b92`](https://github.com/rizom-ai/brains/commit/0e95b92f0a40a3b0943d8650c77321431a04b5e9)]:
  - @brains/plugins@0.2.0-alpha.646
  - @brains/contracts@0.2.0-alpha.646
  - @brains/utils@0.2.0-alpha.646

## 0.2.0-alpha.645

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.645
  - @brains/utils@0.2.0-alpha.645
  - @brains/plugins@0.2.0-alpha.645

## 0.2.0-alpha.644

### Patch Changes

- Updated dependencies [[`916c62b`](https://github.com/rizom-ai/brains/commit/916c62b52017fe7c34a1ee46bd7d07f3d3d28763), [`8d9a2e1`](https://github.com/rizom-ai/brains/commit/8d9a2e1dcd4135d25c71763af4d5587e9e825c98), [`fbee77b`](https://github.com/rizom-ai/brains/commit/fbee77b9444be83e8f1282a249430da4c907ced7), [`309fed6`](https://github.com/rizom-ai/brains/commit/309fed693c3ae04ad23a279d06bca8058c1d480b), [`c33189f`](https://github.com/rizom-ai/brains/commit/c33189f0b2527fbf7419a17fca015ff418652639), [`d697803`](https://github.com/rizom-ai/brains/commit/d697803dd88bad270aeca682009b91e3ba678fcd), [`ec7c939`](https://github.com/rizom-ai/brains/commit/ec7c939a4b4389478ac4b0fe0fc7c73347356db1), [`29ac442`](https://github.com/rizom-ai/brains/commit/29ac442e4f090c25f28b1e87228a2a5fb8f467bc), [`7963f25`](https://github.com/rizom-ai/brains/commit/7963f256c4c11009fd333643bffc805a0e9119d8), [`e18c7c2`](https://github.com/rizom-ai/brains/commit/e18c7c25309f4c489f295c00890d6af9a61828e9), [`a7178d0`](https://github.com/rizom-ai/brains/commit/a7178d0d135ba4222d8d5c62736786550e1e0403), [`8e4928d`](https://github.com/rizom-ai/brains/commit/8e4928d751ff6addabfbb4b463e20dcc5543aa06), [`2302529`](https://github.com/rizom-ai/brains/commit/230252986476b8752489a681a87da122ebd6eb51), [`04b829a`](https://github.com/rizom-ai/brains/commit/04b829a4586ac2cf75a0e48d7175e73307346c30), [`4a8d3c7`](https://github.com/rizom-ai/brains/commit/4a8d3c708b793f738f7fb95d29b7d9254ccacee6), [`4f8e07e`](https://github.com/rizom-ai/brains/commit/4f8e07ea9afdd7aea384403373287698ae4371e0), [`b46228c`](https://github.com/rizom-ai/brains/commit/b46228cfa648da9e988fe4e66ad1c21876fcd135)]:
  - @brains/contracts@0.2.0-alpha.644
  - @brains/plugins@0.2.0-alpha.644
  - @brains/utils@0.2.0-alpha.644

## 0.2.0-alpha.643

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.643
  - @brains/utils@0.2.0-alpha.643
  - @brains/plugins@0.2.0-alpha.643

## 0.2.0-alpha.642

### Patch Changes

- Updated dependencies [[`53da557`](https://github.com/rizom-ai/brains/commit/53da557991ad676545a4674600f0aca4c00fa1ba), [`fa7dd0e`](https://github.com/rizom-ai/brains/commit/fa7dd0e07df1d9d4fd74c8e9d9255220a5cfb628), [`2e10c13`](https://github.com/rizom-ai/brains/commit/2e10c1388c32a44d301dbf115dd169a4328b5acf), [`72403d7`](https://github.com/rizom-ai/brains/commit/72403d7d7ff7422f0a59db708955c267225ab7a3), [`386fc50`](https://github.com/rizom-ai/brains/commit/386fc505b04e29932e70cbda82171dacd915d494), [`821fdf7`](https://github.com/rizom-ai/brains/commit/821fdf7451ec6fb80ff3cd70d7164cd672aee288)]:
  - @brains/plugins@0.2.0-alpha.642
  - @brains/contracts@0.2.0-alpha.642
  - @brains/utils@0.2.0-alpha.642

## 0.2.0-alpha.641

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.641
  - @brains/utils@0.2.0-alpha.641
  - @brains/plugins@0.2.0-alpha.641

## 0.2.0-alpha.640

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.640
  - @brains/utils@0.2.0-alpha.640
  - @brains/plugins@0.2.0-alpha.640

## 0.2.0-alpha.639

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.639
  - @brains/utils@0.2.0-alpha.639
  - @brains/plugins@0.2.0-alpha.639

## 0.2.0-alpha.638

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.638
  - @brains/utils@0.2.0-alpha.638
  - @brains/plugins@0.2.0-alpha.638

## 0.2.0-alpha.637

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.637
  - @brains/utils@0.2.0-alpha.637
  - @brains/plugins@0.2.0-alpha.637

## 0.2.0-alpha.636

### Patch Changes

- Updated dependencies [[`11b7280`](https://github.com/rizom-ai/brains/commit/11b72805aacd377e1ea1db3b36109c57c541eca5)]:
  - @brains/contracts@0.2.0-alpha.636
  - @brains/plugins@0.2.0-alpha.636
  - @brains/utils@0.2.0-alpha.636

## 0.2.0-alpha.635

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.635
  - @brains/utils@0.2.0-alpha.635
  - @brains/plugins@0.2.0-alpha.635

## 0.2.0-alpha.634

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.634
  - @brains/utils@0.2.0-alpha.634
  - @brains/plugins@0.2.0-alpha.634

## 0.2.0-alpha.633

### Patch Changes

- Updated dependencies [[`a449334`](https://github.com/rizom-ai/brains/commit/a449334d9d2fd31f95a161444008e3ab5b959891)]:
  - @brains/contracts@0.2.0-alpha.633
  - @brains/utils@0.2.0-alpha.633
  - @brains/plugins@0.2.0-alpha.633

## 0.2.0-alpha.632

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.632
  - @brains/utils@0.2.0-alpha.632
  - @brains/plugins@0.2.0-alpha.632

## 0.2.0-alpha.631

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.631
  - @brains/utils@0.2.0-alpha.631
  - @brains/plugins@0.2.0-alpha.631

## 0.2.0-alpha.630

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.630
  - @brains/utils@0.2.0-alpha.630
  - @brains/plugins@0.2.0-alpha.630

## 0.2.0-alpha.629

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.629
  - @brains/auth-service@0.2.0-alpha.629
  - @brains/plugins@0.2.0-alpha.629

## 0.2.0-alpha.628

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.628
  - @brains/auth-service@0.2.0-alpha.628
  - @brains/plugins@0.2.0-alpha.628

## 0.2.0-alpha.627

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.627
  - @brains/auth-service@0.2.0-alpha.627
  - @brains/utils@0.2.0-alpha.627

## 0.2.0-alpha.626

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.626
  - @brains/auth-service@0.2.0-alpha.626
  - @brains/utils@0.2.0-alpha.626

## 0.2.0-alpha.625

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.625
  - @brains/auth-service@0.2.0-alpha.625
  - @brains/plugins@0.2.0-alpha.625

## 0.2.0-alpha.624

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.624
  - @brains/auth-service@0.2.0-alpha.624
  - @brains/plugins@0.2.0-alpha.624

## 0.2.0-alpha.623

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.623
  - @brains/auth-service@0.2.0-alpha.623
  - @brains/plugins@0.2.0-alpha.623

## 0.2.0-alpha.622

### Patch Changes

- Updated dependencies [[`adb2416`](https://github.com/rizom-ai/brains/commit/adb241616ff6bcc28b92a00d9538c6a2668fb8ad)]:
  - @brains/plugins@0.2.0-alpha.622
  - @brains/auth-service@0.2.0-alpha.622
  - @brains/utils@0.2.0-alpha.622

## 0.2.0-alpha.621

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.621
  - @brains/auth-service@0.2.0-alpha.621
  - @brains/utils@0.2.0-alpha.621

## 0.2.0-alpha.620

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.620
  - @brains/auth-service@0.2.0-alpha.620
  - @brains/plugins@0.2.0-alpha.620

## 0.2.0-alpha.619

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.619
  - @brains/auth-service@0.2.0-alpha.619
  - @brains/plugins@0.2.0-alpha.619

## 0.2.0-alpha.618

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.618
  - @brains/auth-service@0.2.0-alpha.618
  - @brains/plugins@0.2.0-alpha.618

## 0.2.0-alpha.617

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.617
  - @brains/auth-service@0.2.0-alpha.617
  - @brains/plugins@0.2.0-alpha.617

## 0.2.0-alpha.616

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.616
  - @brains/auth-service@0.2.0-alpha.616
  - @brains/utils@0.2.0-alpha.616

## 0.2.0-alpha.615

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.615
  - @brains/auth-service@0.2.0-alpha.615
  - @brains/utils@0.2.0-alpha.615

## 0.2.0-alpha.614

### Patch Changes

- Updated dependencies [[`e32ef03`](https://github.com/rizom-ai/brains/commit/e32ef03b11da06ded05a1a039be2ad64dd715706)]:
  - @brains/plugins@0.2.0-alpha.614
  - @brains/auth-service@0.2.0-alpha.614
  - @brains/utils@0.2.0-alpha.614

## 0.2.0-alpha.613

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.613
  - @brains/auth-service@0.2.0-alpha.613
  - @brains/utils@0.2.0-alpha.613

## 0.2.0-alpha.612

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.612
  - @brains/auth-service@0.2.0-alpha.612
  - @brains/utils@0.2.0-alpha.612

## 0.2.0-alpha.611

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.611
  - @brains/auth-service@0.2.0-alpha.611
  - @brains/plugins@0.2.0-alpha.611

## 0.2.0-alpha.610

### Patch Changes

- Updated dependencies []:
  - @brains/auth-service@0.2.0-alpha.610
  - @brains/utils@0.2.0-alpha.610
  - @brains/plugins@0.2.0-alpha.610

## 0.2.0-alpha.609

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.609
  - @brains/auth-service@0.2.0-alpha.609
  - @brains/plugins@0.2.0-alpha.609

## 0.2.0-alpha.608

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.608
  - @brains/auth-service@0.2.0-alpha.608
  - @brains/plugins@0.2.0-alpha.608

## 0.2.0-alpha.607

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.607
  - @brains/auth-service@0.2.0-alpha.607
  - @brains/plugins@0.2.0-alpha.607

## 0.2.0-alpha.606

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.606
  - @brains/auth-service@0.2.0-alpha.606
  - @brains/plugins@0.2.0-alpha.606

## 0.2.0-alpha.605

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.605
  - @brains/auth-service@0.2.0-alpha.605
  - @brains/plugins@0.2.0-alpha.605

## 0.2.0-alpha.604

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.604
  - @brains/auth-service@0.2.0-alpha.604
  - @brains/plugins@0.2.0-alpha.604

## 0.2.0-alpha.603

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.603
  - @brains/auth-service@0.2.0-alpha.603
  - @brains/plugins@0.2.0-alpha.603

## 0.2.0-alpha.602

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.602
  - @brains/auth-service@0.2.0-alpha.602
  - @brains/plugins@0.2.0-alpha.602

## 0.2.0-alpha.601

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.601
  - @brains/auth-service@0.2.0-alpha.601
  - @brains/plugins@0.2.0-alpha.601

## 0.2.0-alpha.600

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.600
  - @brains/auth-service@0.2.0-alpha.600
  - @brains/plugins@0.2.0-alpha.600

## 0.2.0-alpha.599

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.599
  - @brains/auth-service@0.2.0-alpha.599
  - @brains/plugins@0.2.0-alpha.599

## 0.2.0-alpha.598

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.598
  - @brains/auth-service@0.2.0-alpha.598
  - @brains/plugins@0.2.0-alpha.598

## 0.2.0-alpha.597

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.597
  - @brains/auth-service@0.2.0-alpha.597
  - @brains/plugins@0.2.0-alpha.597

## 0.2.0-alpha.596

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.596
  - @brains/auth-service@0.2.0-alpha.596
  - @brains/plugins@0.2.0-alpha.596

## 0.2.0-alpha.595

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.595
  - @brains/auth-service@0.2.0-alpha.595
  - @brains/plugins@0.2.0-alpha.595

## 0.2.0-alpha.594

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.594
  - @brains/auth-service@0.2.0-alpha.594
  - @brains/plugins@0.2.0-alpha.594

## 0.2.0-alpha.593

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.593
  - @brains/auth-service@0.2.0-alpha.593
  - @brains/plugins@0.2.0-alpha.593

## 0.2.0-alpha.592

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.592
  - @brains/auth-service@0.2.0-alpha.592
  - @brains/plugins@0.2.0-alpha.592

## 0.2.0-alpha.591

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.591
  - @brains/auth-service@0.2.0-alpha.591
  - @brains/plugins@0.2.0-alpha.591

## 0.2.0-alpha.590

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.590
  - @brains/auth-service@0.2.0-alpha.590
  - @brains/plugins@0.2.0-alpha.590

## 0.2.0-alpha.589

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.589
  - @brains/auth-service@0.2.0-alpha.589
  - @brains/plugins@0.2.0-alpha.589

## 0.2.0-alpha.588

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.588
  - @brains/auth-service@0.2.0-alpha.588
  - @brains/plugins@0.2.0-alpha.588

## 0.2.0-alpha.587

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.587
  - @brains/auth-service@0.2.0-alpha.587
  - @brains/plugins@0.2.0-alpha.587

## 0.2.0-alpha.586

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.586
  - @brains/auth-service@0.2.0-alpha.586
  - @brains/plugins@0.2.0-alpha.586

## 0.2.0-alpha.585

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.585
  - @brains/auth-service@0.2.0-alpha.585
  - @brains/plugins@0.2.0-alpha.585

## 0.2.0-alpha.584

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.584
  - @brains/auth-service@0.2.0-alpha.584
  - @brains/plugins@0.2.0-alpha.584

## 0.2.0-alpha.583

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.583
  - @brains/auth-service@0.2.0-alpha.583
  - @brains/plugins@0.2.0-alpha.583

## 0.2.0-alpha.582

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.582
  - @brains/auth-service@0.2.0-alpha.582
  - @brains/plugins@0.2.0-alpha.582

## 0.2.0-alpha.581

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.581
  - @brains/auth-service@0.2.0-alpha.581
  - @brains/plugins@0.2.0-alpha.581

## 0.2.0-alpha.580

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.580
  - @brains/auth-service@0.2.0-alpha.580
  - @brains/plugins@0.2.0-alpha.580

## 0.2.0-alpha.579

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.579
  - @brains/auth-service@0.2.0-alpha.579
  - @brains/plugins@0.2.0-alpha.579

## 0.2.0-alpha.578

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.578
  - @brains/auth-service@0.2.0-alpha.578
  - @brains/plugins@0.2.0-alpha.578

## 0.2.0-alpha.577

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.577
  - @brains/auth-service@0.2.0-alpha.577
  - @brains/plugins@0.2.0-alpha.577

## 0.2.0-alpha.576

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.576
  - @brains/auth-service@0.2.0-alpha.576
  - @brains/plugins@0.2.0-alpha.576

## 0.2.0-alpha.575

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.575
  - @brains/auth-service@0.2.0-alpha.575
  - @brains/plugins@0.2.0-alpha.575

## 0.2.0-alpha.574

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.574
  - @brains/auth-service@0.2.0-alpha.574
  - @brains/plugins@0.2.0-alpha.574

## 0.2.0-alpha.573

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.573
  - @brains/auth-service@0.2.0-alpha.573
  - @brains/plugins@0.2.0-alpha.573

## 0.2.0-alpha.572

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.572
  - @brains/auth-service@0.2.0-alpha.572
  - @brains/plugins@0.2.0-alpha.572

## 0.2.0-alpha.571

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.571
  - @brains/auth-service@0.2.0-alpha.571
  - @brains/plugins@0.2.0-alpha.571

## 0.2.0-alpha.570

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.570
  - @brains/auth-service@0.2.0-alpha.570
  - @brains/plugins@0.2.0-alpha.570

## 0.2.0-alpha.569

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.569
  - @brains/auth-service@0.2.0-alpha.569
  - @brains/plugins@0.2.0-alpha.569

## 0.2.0-alpha.568

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.568
  - @brains/auth-service@0.2.0-alpha.568
  - @brains/plugins@0.2.0-alpha.568

## 0.2.0-alpha.567

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.567
  - @brains/auth-service@0.2.0-alpha.567
  - @brains/plugins@0.2.0-alpha.567

## 0.2.0-alpha.566

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.566
  - @brains/auth-service@0.2.0-alpha.566
  - @brains/plugins@0.2.0-alpha.566

## 0.2.0-alpha.565

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.565
  - @brains/auth-service@0.2.0-alpha.565
  - @brains/plugins@0.2.0-alpha.565

## 0.2.0-alpha.564

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.564
  - @brains/auth-service@0.2.0-alpha.564
  - @brains/plugins@0.2.0-alpha.564

## 0.2.0-alpha.563

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.563
  - @brains/auth-service@0.2.0-alpha.563
  - @brains/plugins@0.2.0-alpha.563

## 0.2.0-alpha.562

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.562
  - @brains/auth-service@0.2.0-alpha.562
  - @brains/plugins@0.2.0-alpha.562

## 0.2.0-alpha.561

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.561
  - @brains/auth-service@0.2.0-alpha.561
  - @brains/plugins@0.2.0-alpha.561

## 0.2.0-alpha.560

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.560
  - @brains/auth-service@0.2.0-alpha.560
  - @brains/plugins@0.2.0-alpha.560

## 0.2.0-alpha.559

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.559
  - @brains/auth-service@0.2.0-alpha.559
  - @brains/plugins@0.2.0-alpha.559

## 0.2.0-alpha.558

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.558
  - @brains/auth-service@0.2.0-alpha.558
  - @brains/plugins@0.2.0-alpha.558

## 0.2.0-alpha.557

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.557
  - @brains/auth-service@0.2.0-alpha.557
  - @brains/plugins@0.2.0-alpha.557

## 0.2.0-alpha.556

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.556
  - @brains/auth-service@0.2.0-alpha.556
  - @brains/plugins@0.2.0-alpha.556

## 0.2.0-alpha.555

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.555
  - @brains/auth-service@0.2.0-alpha.555
  - @brains/plugins@0.2.0-alpha.555

## 0.2.0-alpha.554

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.554
  - @brains/auth-service@0.2.0-alpha.554
  - @brains/plugins@0.2.0-alpha.554

## 0.2.0-alpha.553

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.553
  - @brains/auth-service@0.2.0-alpha.553
  - @brains/plugins@0.2.0-alpha.553

## 0.2.0-alpha.552

### Patch Changes

- Updated dependencies [[`fc9c13a`](https://github.com/rizom-ai/brains/commit/fc9c13abe1c72c6c132c0e3c95ffe745f4930333)]:
  - @brains/utils@0.2.0-alpha.552
  - @brains/auth-service@0.2.0-alpha.552
  - @brains/plugins@0.2.0-alpha.552

## 0.2.0-alpha.551

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.551
  - @brains/auth-service@0.2.0-alpha.551
  - @brains/plugins@0.2.0-alpha.551

## 0.2.0-alpha.550

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.550
  - @brains/auth-service@0.2.0-alpha.550
  - @brains/plugins@0.2.0-alpha.550

## 0.2.0-alpha.549

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.549
  - @brains/auth-service@0.2.0-alpha.549
  - @brains/plugins@0.2.0-alpha.549

## 0.2.0-alpha.548

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.548
  - @brains/auth-service@0.2.0-alpha.548
  - @brains/plugins@0.2.0-alpha.548

## 0.2.0-alpha.547

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.547
  - @brains/auth-service@0.2.0-alpha.547
  - @brains/plugins@0.2.0-alpha.547

## 0.2.0-alpha.546

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.546
  - @brains/auth-service@0.2.0-alpha.546
  - @brains/plugins@0.2.0-alpha.546

## 0.2.0-alpha.545

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.545
  - @brains/auth-service@0.2.0-alpha.545
  - @brains/plugins@0.2.0-alpha.545

## 0.2.0-alpha.544

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.544
  - @brains/auth-service@0.2.0-alpha.544
  - @brains/plugins@0.2.0-alpha.544

## 0.2.0-alpha.543

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.543
  - @brains/auth-service@0.2.0-alpha.543
  - @brains/plugins@0.2.0-alpha.543

## 0.2.0-alpha.542

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.542
  - @brains/auth-service@0.2.0-alpha.542
  - @brains/plugins@0.2.0-alpha.542

## 0.2.0-alpha.541

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.541
  - @brains/auth-service@0.2.0-alpha.541
  - @brains/plugins@0.2.0-alpha.541

## 0.2.0-alpha.540

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.540
  - @brains/auth-service@0.2.0-alpha.540
  - @brains/plugins@0.2.0-alpha.540

## 0.2.0-alpha.539

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.539
  - @brains/auth-service@0.2.0-alpha.539
  - @brains/plugins@0.2.0-alpha.539

## 0.2.0-alpha.538

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.538
  - @brains/auth-service@0.2.0-alpha.538
  - @brains/plugins@0.2.0-alpha.538

## 0.2.0-alpha.537

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.537
  - @brains/auth-service@0.2.0-alpha.537
  - @brains/plugins@0.2.0-alpha.537

## 0.2.0-alpha.536

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.536
  - @brains/auth-service@0.2.0-alpha.536
  - @brains/plugins@0.2.0-alpha.536

## 0.2.0-alpha.535

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.535
  - @brains/auth-service@0.2.0-alpha.535
  - @brains/plugins@0.2.0-alpha.535

## 0.2.0-alpha.534

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.534
  - @brains/auth-service@0.2.0-alpha.534
  - @brains/plugins@0.2.0-alpha.534

## 0.2.0-alpha.533

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.533
  - @brains/auth-service@0.2.0-alpha.533
  - @brains/plugins@0.2.0-alpha.533

## 0.2.0-alpha.532

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.532
  - @brains/auth-service@0.2.0-alpha.532
  - @brains/plugins@0.2.0-alpha.532

## 0.2.0-alpha.531

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.531
  - @brains/auth-service@0.2.0-alpha.531
  - @brains/plugins@0.2.0-alpha.531

## 0.2.0-alpha.530

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.530
  - @brains/auth-service@0.2.0-alpha.530
  - @brains/plugins@0.2.0-alpha.530

## 0.2.0-alpha.529

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.529
  - @brains/auth-service@0.2.0-alpha.529
  - @brains/plugins@0.2.0-alpha.529

## 0.2.0-alpha.528

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.528
  - @brains/auth-service@0.2.0-alpha.528
  - @brains/plugins@0.2.0-alpha.528

## 0.2.0-alpha.527

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.527
  - @brains/auth-service@0.2.0-alpha.527
  - @brains/plugins@0.2.0-alpha.527

## 0.2.0-alpha.526

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.526
  - @brains/auth-service@0.2.0-alpha.526
  - @brains/plugins@0.2.0-alpha.526

## 0.2.0-alpha.525

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.525
  - @brains/auth-service@0.2.0-alpha.525
  - @brains/plugins@0.2.0-alpha.525

## 0.2.0-alpha.524

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.524
  - @brains/auth-service@0.2.0-alpha.524
  - @brains/plugins@0.2.0-alpha.524

## 0.2.0-alpha.523

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.523
  - @brains/auth-service@0.2.0-alpha.523
  - @brains/plugins@0.2.0-alpha.523

## 0.2.0-alpha.522

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.522
  - @brains/auth-service@0.2.0-alpha.522
  - @brains/plugins@0.2.0-alpha.522

## 0.2.0-alpha.521

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.521
  - @brains/auth-service@0.2.0-alpha.521
  - @brains/plugins@0.2.0-alpha.521

## 0.2.0-alpha.520

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.520
  - @brains/auth-service@0.2.0-alpha.520
  - @brains/plugins@0.2.0-alpha.520

## 0.2.0-alpha.519

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.519
  - @brains/auth-service@0.2.0-alpha.519
  - @brains/plugins@0.2.0-alpha.519

## 0.2.0-alpha.518

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.518
  - @brains/auth-service@0.2.0-alpha.518
  - @brains/plugins@0.2.0-alpha.518

## 0.2.0-alpha.517

### Patch Changes

- Updated dependencies []:
  - @brains/auth-service@0.2.0-alpha.517
  - @brains/plugins@0.2.0-alpha.517
  - @brains/utils@0.2.0-alpha.517

## 0.2.0-alpha.516

### Patch Changes

- Updated dependencies [[`6d8e2c8`](https://github.com/rizom-ai/brains/commit/6d8e2c8aebd9a3012c9ba5a2cc8b3e360927788a)]:
  - @brains/plugins@0.2.0-alpha.516
  - @brains/auth-service@0.2.0-alpha.516
  - @brains/utils@0.2.0-alpha.516

## 0.2.0-alpha.515

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.515
  - @brains/auth-service@0.2.0-alpha.515
  - @brains/plugins@0.2.0-alpha.515

## 0.2.0-alpha.514

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.514
  - @brains/auth-service@0.2.0-alpha.514
  - @brains/plugins@0.2.0-alpha.514

## 0.2.0-alpha.513

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.513
  - @brains/auth-service@0.2.0-alpha.513
  - @brains/plugins@0.2.0-alpha.513

## 0.2.0-alpha.512

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.512
  - @brains/auth-service@0.2.0-alpha.512
  - @brains/plugins@0.2.0-alpha.512

## 0.2.0-alpha.511

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.511
  - @brains/auth-service@0.2.0-alpha.511
  - @brains/utils@0.2.0-alpha.511

## 0.2.0-alpha.510

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.510
  - @brains/auth-service@0.2.0-alpha.510
  - @brains/plugins@0.2.0-alpha.510

## 0.2.0-alpha.509

### Patch Changes

- Updated dependencies [[`010d171`](https://github.com/rizom-ai/brains/commit/010d1713adba894a2151af948016a2073f0cc72c)]:
  - @brains/utils@0.2.0-alpha.509
  - @brains/plugins@0.2.0-alpha.509
  - @brains/auth-service@0.2.0-alpha.509

## 0.2.0-alpha.508

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.508
  - @brains/auth-service@0.2.0-alpha.508
  - @brains/plugins@0.2.0-alpha.508

## 0.2.0-alpha.507

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.507
  - @brains/auth-service@0.2.0-alpha.507
  - @brains/plugins@0.2.0-alpha.507

## 0.2.0-alpha.506

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.506
  - @brains/auth-service@0.2.0-alpha.506
  - @brains/plugins@0.2.0-alpha.506

## 0.2.0-alpha.505

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.505
  - @brains/auth-service@0.2.0-alpha.505
  - @brains/utils@0.2.0-alpha.505

## 0.2.0-alpha.504

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.504
  - @brains/auth-service@0.2.0-alpha.504
  - @brains/plugins@0.2.0-alpha.504

## 0.2.0-alpha.503

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.503
  - @brains/auth-service@0.2.0-alpha.503
  - @brains/plugins@0.2.0-alpha.503

## 0.2.0-alpha.502

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.502
  - @brains/auth-service@0.2.0-alpha.502
  - @brains/plugins@0.2.0-alpha.502

## 0.2.0-alpha.501

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.501
  - @brains/auth-service@0.2.0-alpha.501
  - @brains/utils@0.2.0-alpha.501

## 0.2.0-alpha.500

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.500
  - @brains/auth-service@0.2.0-alpha.500
  - @brains/utils@0.2.0-alpha.500

## 0.2.0-alpha.499

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.499
  - @brains/auth-service@0.2.0-alpha.499
  - @brains/plugins@0.2.0-alpha.499

## 0.2.0-alpha.498

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.498
  - @brains/auth-service@0.2.0-alpha.498
  - @brains/plugins@0.2.0-alpha.498

## 0.2.0-alpha.497

### Patch Changes

- Updated dependencies [[`769c063`](https://github.com/rizom-ai/brains/commit/769c063b4f2fa550a6f63548df8bbfe8e98630f5)]:
  - @brains/plugins@0.2.0-alpha.497
  - @brains/auth-service@0.2.0-alpha.497
  - @brains/utils@0.2.0-alpha.497

## 0.2.0-alpha.496

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.496
  - @brains/auth-service@0.2.0-alpha.496
  - @brains/plugins@0.2.0-alpha.496

## 0.2.0-alpha.495

### Patch Changes

- Updated dependencies [[`a3f4b3d`](https://github.com/rizom-ai/brains/commit/a3f4b3de998dd79d4dc58f0c4bc3956960c42892), [`7d956d4`](https://github.com/rizom-ai/brains/commit/7d956d4310615b3b04d005ff11281e897731efde)]:
  - @brains/utils@0.2.0-alpha.495
  - @brains/auth-service@0.2.0-alpha.495
  - @brains/plugins@0.2.0-alpha.495

## 0.2.0-alpha.494

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.494
  - @brains/auth-service@0.2.0-alpha.494
  - @brains/plugins@0.2.0-alpha.494

## 0.2.0-alpha.493

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.493
  - @brains/auth-service@0.2.0-alpha.493
  - @brains/utils@0.2.0-alpha.493

## 0.2.0-alpha.492

### Patch Changes

- Updated dependencies []:
  - @brains/auth-service@0.2.0-alpha.492
  - @brains/plugins@0.2.0-alpha.492
  - @brains/utils@0.2.0-alpha.492

## 0.2.0-alpha.491

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.491
  - @brains/auth-service@0.2.0-alpha.491
  - @brains/plugins@0.2.0-alpha.491

## 0.2.0-alpha.490

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.490
  - @brains/auth-service@0.2.0-alpha.490
  - @brains/plugins@0.2.0-alpha.490

## 0.2.0-alpha.489

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.489
  - @brains/auth-service@0.2.0-alpha.489
  - @brains/plugins@0.2.0-alpha.489

## 0.2.0-alpha.488

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.488
  - @brains/auth-service@0.2.0-alpha.488
  - @brains/plugins@0.2.0-alpha.488

## 0.2.0-alpha.487

### Patch Changes

- Updated dependencies [[`a7d655f`](https://github.com/rizom-ai/brains/commit/a7d655f9e2aed518961bed39ff84c2110f41b8fe)]:
  - @brains/auth-service@0.2.0-alpha.487
  - @brains/utils@0.2.0-alpha.487
  - @brains/plugins@0.2.0-alpha.487

## 0.2.0-alpha.486

### Patch Changes

- Updated dependencies [[`284bc37`](https://github.com/rizom-ai/brains/commit/284bc3738665e4e452fabb6af41d161292cd8a76)]:
  - @brains/auth-service@0.2.0-alpha.486
  - @brains/plugins@0.2.0-alpha.486
  - @brains/utils@0.2.0-alpha.486

## 0.2.0-alpha.485

### Patch Changes

- Updated dependencies [[`ed1b85b`](https://github.com/rizom-ai/brains/commit/ed1b85b34e73683d864bc764eddd7a0b7f26ab74), [`46c7739`](https://github.com/rizom-ai/brains/commit/46c773981cdd998539a0ef65b71339b5978ac136)]:
  - @brains/auth-service@0.2.0-alpha.485
  - @brains/utils@0.2.0-alpha.485
  - @brains/plugins@0.2.0-alpha.485

## 0.2.0-alpha.484

### Patch Changes

- Updated dependencies [[`fdca4f8`](https://github.com/rizom-ai/brains/commit/fdca4f8d5e98f222fed1743ab55a74b6acc52169)]:
  - @brains/auth-service@0.2.0-alpha.484
  - @brains/utils@0.2.0-alpha.484
  - @brains/plugins@0.2.0-alpha.484

## 0.2.0-alpha.483

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.483
  - @brains/auth-service@0.2.0-alpha.483
  - @brains/plugins@0.2.0-alpha.483

## 0.2.0-alpha.482

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.482
  - @brains/auth-service@0.2.0-alpha.482
  - @brains/plugins@0.2.0-alpha.482

## 0.2.0-alpha.481

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.481
  - @brains/auth-service@0.2.0-alpha.481
  - @brains/utils@0.2.0-alpha.481

## 0.2.0-alpha.480

### Patch Changes

- Updated dependencies []:
  - @brains/auth-service@0.2.0-alpha.480
  - @brains/plugins@0.2.0-alpha.480
  - @brains/utils@0.2.0-alpha.480

## 0.2.0-alpha.479

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.479
  - @brains/auth-service@0.2.0-alpha.479
  - @brains/utils@0.2.0-alpha.479

## 0.2.0-alpha.478

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.478
  - @brains/auth-service@0.2.0-alpha.478
  - @brains/plugins@0.2.0-alpha.478

## 0.2.0-alpha.477

### Patch Changes

- Updated dependencies [[`93832d8`](https://github.com/rizom-ai/brains/commit/93832d829d34bf719587b10c3d3d206cfb020b49)]:
  - @brains/auth-service@0.2.0-alpha.477
  - @brains/plugins@0.2.0-alpha.477
  - @brains/utils@0.2.0-alpha.477

## 0.2.0-alpha.476

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.476
  - @brains/auth-service@0.2.0-alpha.476
  - @brains/plugins@0.2.0-alpha.476

## 0.2.0-alpha.475

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.475
  - @brains/auth-service@0.2.0-alpha.475
  - @brains/plugins@0.2.0-alpha.475

## 0.2.0-alpha.474

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.474
  - @brains/auth-service@0.2.0-alpha.474
  - @brains/plugins@0.2.0-alpha.474

## 0.2.0-alpha.473

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.473
  - @brains/auth-service@0.2.0-alpha.473
  - @brains/plugins@0.2.0-alpha.473

## 0.2.0-alpha.472

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.472
  - @brains/auth-service@0.2.0-alpha.472
  - @brains/plugins@0.2.0-alpha.472

## 0.2.0-alpha.471

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.471
  - @brains/auth-service@0.2.0-alpha.471
  - @brains/plugins@0.2.0-alpha.471

## 0.2.0-alpha.470

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.470
  - @brains/auth-service@0.2.0-alpha.470
  - @brains/plugins@0.2.0-alpha.470

## 0.2.0-alpha.469

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.469
  - @brains/auth-service@0.2.0-alpha.469
  - @brains/plugins@0.2.0-alpha.469

## 0.2.0-alpha.468

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.468
  - @brains/auth-service@0.2.0-alpha.468
  - @brains/plugins@0.2.0-alpha.468

## 0.2.0-alpha.467

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.467
  - @brains/auth-service@0.2.0-alpha.467
  - @brains/plugins@0.2.0-alpha.467

## 0.2.0-alpha.466

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.466
  - @brains/auth-service@0.2.0-alpha.466
  - @brains/plugins@0.2.0-alpha.466

## 0.2.0-alpha.465

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.465
  - @brains/auth-service@0.2.0-alpha.465
  - @brains/plugins@0.2.0-alpha.465

## 0.2.0-alpha.464

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.464
  - @brains/auth-service@0.2.0-alpha.464
  - @brains/plugins@0.2.0-alpha.464

## 0.2.0-alpha.463

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.463
  - @brains/auth-service@0.2.0-alpha.463
  - @brains/plugins@0.2.0-alpha.463

## 0.2.0-alpha.462

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.462
  - @brains/auth-service@0.2.0-alpha.462
  - @brains/plugins@0.2.0-alpha.462

## 0.2.0-alpha.461

### Patch Changes

- Updated dependencies [[`b4896a7`](https://github.com/rizom-ai/brains/commit/b4896a7c237d5b60ba702274d249eb695176d36c), [`d41d6c5`](https://github.com/rizom-ai/brains/commit/d41d6c5c9059eaea5097e022479c3bac339b6d8f), [`a294aa5`](https://github.com/rizom-ai/brains/commit/a294aa5756acd7a44d55971e30c62becf15708e0)]:
  - @brains/auth-service@0.2.0-alpha.461
  - @brains/plugins@0.2.0-alpha.461
  - @brains/utils@0.2.0-alpha.461

## 0.2.0-alpha.460

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.460
  - @brains/auth-service@0.2.0-alpha.460
  - @brains/plugins@0.2.0-alpha.460

## 0.2.0-alpha.459

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.459
  - @brains/auth-service@0.2.0-alpha.459
  - @brains/plugins@0.2.0-alpha.459

## 0.2.0-alpha.458

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.458
  - @brains/auth-service@0.2.0-alpha.458
  - @brains/plugins@0.2.0-alpha.458

## 0.2.0-alpha.457

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.457
  - @brains/auth-service@0.2.0-alpha.457
  - @brains/plugins@0.2.0-alpha.457

## 0.2.0-alpha.456

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.456
  - @brains/auth-service@0.2.0-alpha.456
  - @brains/plugins@0.2.0-alpha.456

## 0.2.0-alpha.455

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.455
  - @brains/auth-service@0.2.0-alpha.455
  - @brains/plugins@0.2.0-alpha.455

## 0.2.0-alpha.454

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.454
  - @brains/auth-service@0.2.0-alpha.454
  - @brains/plugins@0.2.0-alpha.454

## 0.2.0-alpha.453

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.453
  - @brains/auth-service@0.2.0-alpha.453
  - @brains/plugins@0.2.0-alpha.453

## 0.2.0-alpha.452

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.452
  - @brains/auth-service@0.2.0-alpha.452
  - @brains/plugins@0.2.0-alpha.452

## 0.2.0-alpha.451

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.451
  - @brains/auth-service@0.2.0-alpha.451
  - @brains/plugins@0.2.0-alpha.451

## 0.2.0-alpha.450

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.450
  - @brains/auth-service@0.2.0-alpha.450
  - @brains/plugins@0.2.0-alpha.450

## 0.2.0-alpha.449

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.449
  - @brains/auth-service@0.2.0-alpha.449
  - @brains/plugins@0.2.0-alpha.449

## 0.2.0-alpha.448

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.448
  - @brains/auth-service@0.2.0-alpha.448
  - @brains/plugins@0.2.0-alpha.448

## 0.2.0-alpha.447

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.447
  - @brains/auth-service@0.2.0-alpha.447
  - @brains/plugins@0.2.0-alpha.447

## 0.2.0-alpha.446

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.446
  - @brains/auth-service@0.2.0-alpha.446
  - @brains/plugins@0.2.0-alpha.446

## 0.2.0-alpha.445

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.445
  - @brains/auth-service@0.2.0-alpha.445
  - @brains/plugins@0.2.0-alpha.445

## 0.2.0-alpha.444

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.444
  - @brains/auth-service@0.2.0-alpha.444
  - @brains/plugins@0.2.0-alpha.444

## 0.2.0-alpha.443

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.443
  - @brains/auth-service@0.2.0-alpha.443
  - @brains/plugins@0.2.0-alpha.443

## 0.2.0-alpha.442

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.442
  - @brains/auth-service@0.2.0-alpha.442
  - @brains/plugins@0.2.0-alpha.442

## 0.2.0-alpha.441

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.441
  - @brains/auth-service@0.2.0-alpha.441
  - @brains/plugins@0.2.0-alpha.441

## 0.2.0-alpha.440

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.440
  - @brains/auth-service@0.2.0-alpha.440
  - @brains/plugins@0.2.0-alpha.440

## 0.2.0-alpha.439

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.439
  - @brains/auth-service@0.2.0-alpha.439
  - @brains/plugins@0.2.0-alpha.439

## 0.2.0-alpha.438

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.438
  - @brains/auth-service@0.2.0-alpha.438
  - @brains/plugins@0.2.0-alpha.438

## 0.2.0-alpha.437

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.437
  - @brains/auth-service@0.2.0-alpha.437
  - @brains/plugins@0.2.0-alpha.437

## 0.2.0-alpha.436

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.436
  - @brains/auth-service@0.2.0-alpha.436
  - @brains/plugins@0.2.0-alpha.436

## 0.2.0-alpha.435

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.435
  - @brains/auth-service@0.2.0-alpha.435
  - @brains/plugins@0.2.0-alpha.435

## 0.2.0-alpha.434

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.434
  - @brains/auth-service@0.2.0-alpha.434
  - @brains/plugins@0.2.0-alpha.434

## 0.2.0-alpha.433

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.433
  - @brains/auth-service@0.2.0-alpha.433
  - @brains/plugins@0.2.0-alpha.433

## 0.2.0-alpha.432

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.432
  - @brains/auth-service@0.2.0-alpha.432
  - @brains/plugins@0.2.0-alpha.432

## 0.2.0-alpha.431

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.431
  - @brains/auth-service@0.2.0-alpha.431
  - @brains/plugins@0.2.0-alpha.431

## 0.2.0-alpha.430

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.430
  - @brains/auth-service@0.2.0-alpha.430
  - @brains/plugins@0.2.0-alpha.430

## 0.2.0-alpha.429

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.429
  - @brains/auth-service@0.2.0-alpha.429
  - @brains/plugins@0.2.0-alpha.429

## 0.2.0-alpha.428

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.428
  - @brains/auth-service@0.2.0-alpha.428
  - @brains/plugins@0.2.0-alpha.428

## 0.2.0-alpha.427

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.427
  - @brains/auth-service@0.2.0-alpha.427
  - @brains/plugins@0.2.0-alpha.427

## 0.2.0-alpha.426

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.426
  - @brains/auth-service@0.2.0-alpha.426
  - @brains/plugins@0.2.0-alpha.426

## 0.2.0-alpha.425

### Patch Changes

- Updated dependencies [[`125d96f`](https://github.com/rizom-ai/brains/commit/125d96f90cf388ab7e5eaef26d341c40bd4b0f1c), [`c55e0ea`](https://github.com/rizom-ai/brains/commit/c55e0ea460cf0c5a605b1adaf61061a910d8f4b2), [`6c9ccfb`](https://github.com/rizom-ai/brains/commit/6c9ccfbf70b0ae49cd038a0ebba41527b56ccf8f), [`89a70c1`](https://github.com/rizom-ai/brains/commit/89a70c1f048aa9d1ba9e895e837a4dfb6764ac5f)]:
  - @brains/plugins@0.2.0-alpha.425
  - @brains/utils@0.2.0-alpha.425
  - @brains/auth-service@0.2.0-alpha.425

## 0.2.0-alpha.424

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.424
  - @brains/auth-service@0.2.0-alpha.424
  - @brains/plugins@0.2.0-alpha.424

## 0.2.0-alpha.423

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.423
  - @brains/auth-service@0.2.0-alpha.423
  - @brains/plugins@0.2.0-alpha.423

## 0.2.0-alpha.422

### Patch Changes

- Updated dependencies [[`39cc6eb`](https://github.com/rizom-ai/brains/commit/39cc6eb4cde86fc1a2adb38c85d45fab6fe98319)]:
  - @brains/plugins@0.2.0-alpha.422
  - @brains/auth-service@0.2.0-alpha.422
  - @brains/utils@0.2.0-alpha.422

## 0.2.0-alpha.421

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.421
  - @brains/auth-service@0.2.0-alpha.421
  - @brains/plugins@0.2.0-alpha.421

## 0.2.0-alpha.420

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.420
  - @brains/auth-service@0.2.0-alpha.420
  - @brains/plugins@0.2.0-alpha.420

## 0.2.0-alpha.419

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.419
  - @brains/auth-service@0.2.0-alpha.419
  - @brains/plugins@0.2.0-alpha.419

## 0.2.0-alpha.418

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.418
  - @brains/auth-service@0.2.0-alpha.418
  - @brains/plugins@0.2.0-alpha.418

## 0.2.0-alpha.417

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.417
  - @brains/auth-service@0.2.0-alpha.417
  - @brains/plugins@0.2.0-alpha.417

## 0.2.0-alpha.416

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.416
  - @brains/auth-service@0.2.0-alpha.416
  - @brains/plugins@0.2.0-alpha.416

## 0.2.0-alpha.415

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.415
  - @brains/auth-service@0.2.0-alpha.415
  - @brains/plugins@0.2.0-alpha.415

## 0.2.0-alpha.414

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.414
  - @brains/auth-service@0.2.0-alpha.414
  - @brains/plugins@0.2.0-alpha.414

## 0.2.0-alpha.413

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.413
  - @brains/auth-service@0.2.0-alpha.413
  - @brains/plugins@0.2.0-alpha.413

## 0.2.0-alpha.412

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.412
  - @brains/auth-service@0.2.0-alpha.412
  - @brains/plugins@0.2.0-alpha.412

## 0.2.0-alpha.411

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.411
  - @brains/auth-service@0.2.0-alpha.411
  - @brains/plugins@0.2.0-alpha.411

## 0.2.0-alpha.410

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.410
  - @brains/auth-service@0.2.0-alpha.410
  - @brains/plugins@0.2.0-alpha.410

## 0.2.0-alpha.409

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.409
  - @brains/auth-service@0.2.0-alpha.409
  - @brains/plugins@0.2.0-alpha.409

## 0.2.0-alpha.408

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.408
  - @brains/auth-service@0.2.0-alpha.408
  - @brains/plugins@0.2.0-alpha.408

## 0.2.0-alpha.407

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.407
  - @brains/auth-service@0.2.0-alpha.407
  - @brains/plugins@0.2.0-alpha.407

## 0.2.0-alpha.406

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.406
  - @brains/auth-service@0.2.0-alpha.406
  - @brains/plugins@0.2.0-alpha.406

## 0.2.0-alpha.405

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.405
  - @brains/auth-service@0.2.0-alpha.405
  - @brains/utils@0.2.0-alpha.405

## 0.2.0-alpha.404

### Patch Changes

- Updated dependencies [[`18f2586`](https://github.com/rizom-ai/brains/commit/18f2586ba20a15400402d34d4289d6035c6f9e3b), [`18f2586`](https://github.com/rizom-ai/brains/commit/18f2586ba20a15400402d34d4289d6035c6f9e3b), [`18f2586`](https://github.com/rizom-ai/brains/commit/18f2586ba20a15400402d34d4289d6035c6f9e3b)]:
  - @brains/utils@0.2.0-alpha.404
  - @brains/plugins@0.2.0-alpha.404
  - @brains/auth-service@0.2.0-alpha.404

## 0.2.0-alpha.403

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.403
  - @brains/auth-service@0.2.0-alpha.403
  - @brains/plugins@0.2.0-alpha.403

## 0.2.0-alpha.402

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.402
  - @brains/auth-service@0.2.0-alpha.402
  - @brains/plugins@0.2.0-alpha.402

## 0.2.0-alpha.401

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.401
  - @brains/auth-service@0.2.0-alpha.401
  - @brains/plugins@0.2.0-alpha.401

## 0.2.0-alpha.400

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.400
  - @brains/auth-service@0.2.0-alpha.400
  - @brains/utils@0.2.0-alpha.400

## 0.2.0-alpha.399

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.399
  - @brains/auth-service@0.2.0-alpha.399
  - @brains/utils@0.2.0-alpha.399

## 0.2.0-alpha.398

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.398
  - @brains/auth-service@0.2.0-alpha.398
  - @brains/plugins@0.2.0-alpha.398

## 0.2.0-alpha.397

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.397
  - @brains/auth-service@0.2.0-alpha.397
  - @brains/utils@0.2.0-alpha.397

## 0.2.0-alpha.396

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.396
  - @brains/auth-service@0.2.0-alpha.396
  - @brains/plugins@0.2.0-alpha.396

## 0.2.0-alpha.395

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.395
  - @brains/auth-service@0.2.0-alpha.395
  - @brains/utils@0.2.0-alpha.395

## 0.2.0-alpha.394

### Patch Changes

- [#274](https://github.com/rizom-ai/brains/pull/274) [`46d8477`](https://github.com/rizom-ai/brains/commit/46d847799d564a8b71302b0cb4faaa70b95632fc) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Separate Account into accessible Profile, Sign-in & sessions, Linked identities, and capability-driven Personal settings sections. Preserve unsaved values while switching sections, clarify that settings belong to the current account on this brain, and link administrators to separate access management.

  Preserve the account client binding when starting Add passkey so the existing authenticated WebAuthn registration ceremony can run.

  Use consistent linked-identity terminology in Administration and label its existing audit tab Access activity. Preserve access checks, account-recovery controls, passkey protection, System navigation, and existing mutation contracts; do not expose proposed app-grant or shared-integration management features.

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.394
  - @brains/auth-service@0.2.0-alpha.394
  - @brains/plugins@0.2.0-alpha.394

## 0.2.0-alpha.393

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.393
  - @brains/auth-service@0.2.0-alpha.393
  - @brains/utils@0.2.0-alpha.393

## 0.2.0-alpha.392

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.392
  - @brains/auth-service@0.2.0-alpha.392
  - @brains/utils@0.2.0-alpha.392

## 0.2.0-alpha.391

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.391
  - @brains/auth-service@0.2.0-alpha.391
  - @brains/plugins@0.2.0-alpha.391

## 0.2.0-alpha.390

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.390
  - @brains/auth-service@0.2.0-alpha.390
  - @brains/plugins@0.2.0-alpha.390

## 0.2.0-alpha.389

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.389
  - @brains/auth-service@0.2.0-alpha.389
  - @brains/plugins@0.2.0-alpha.389

## 0.2.0-alpha.388

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.388
  - @brains/utils@0.2.0-alpha.388
  - @brains/auth-service@0.2.0-alpha.388

## 0.2.0-alpha.387

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.387
  - @brains/auth-service@0.2.0-alpha.387
  - @brains/plugins@0.2.0-alpha.387

## 0.2.0-alpha.386

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.386
  - @brains/auth-service@0.2.0-alpha.386
  - @brains/plugins@0.2.0-alpha.386

## 0.2.0-alpha.385

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.385
  - @brains/auth-service@0.2.0-alpha.385
  - @brains/plugins@0.2.0-alpha.385

## 0.2.0-alpha.384

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.384
  - @brains/auth-service@0.2.0-alpha.384
  - @brains/plugins@0.2.0-alpha.384

## 0.2.0-alpha.383

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.383
  - @brains/auth-service@0.2.0-alpha.383
  - @brains/plugins@0.2.0-alpha.383

## 0.2.0-alpha.382

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.382
  - @brains/auth-service@0.2.0-alpha.382
  - @brains/plugins@0.2.0-alpha.382

## 0.2.0-alpha.381

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.381
  - @brains/auth-service@0.2.0-alpha.381
  - @brains/plugins@0.2.0-alpha.381

## 0.2.0-alpha.380

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.380
  - @brains/auth-service@0.2.0-alpha.380
  - @brains/plugins@0.2.0-alpha.380

## 0.2.0-alpha.379

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.379
  - @brains/auth-service@0.2.0-alpha.379
  - @brains/plugins@0.2.0-alpha.379

## 0.2.0-alpha.378

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.378
  - @brains/auth-service@0.2.0-alpha.378
  - @brains/plugins@0.2.0-alpha.378

## 0.2.0-alpha.377

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.377
  - @brains/auth-service@0.2.0-alpha.377
  - @brains/plugins@0.2.0-alpha.377

## 0.2.0-alpha.376

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.376
  - @brains/auth-service@0.2.0-alpha.376
  - @brains/plugins@0.2.0-alpha.376

## 0.2.0-alpha.375

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.375
  - @brains/auth-service@0.2.0-alpha.375
  - @brains/plugins@0.2.0-alpha.375

## 0.2.0-alpha.374

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.374
  - @brains/auth-service@0.2.0-alpha.374
  - @brains/plugins@0.2.0-alpha.374

## 0.2.0-alpha.373

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.373
  - @brains/auth-service@0.2.0-alpha.373
  - @brains/plugins@0.2.0-alpha.373

## 0.2.0-alpha.372

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.372
  - @brains/auth-service@0.2.0-alpha.372
  - @brains/plugins@0.2.0-alpha.372

## 0.2.0-alpha.371

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.371
  - @brains/auth-service@0.2.0-alpha.371
  - @brains/plugins@0.2.0-alpha.371

## 0.2.0-alpha.370

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.370
  - @brains/auth-service@0.2.0-alpha.370
  - @brains/plugins@0.2.0-alpha.370

## 0.2.0-alpha.369

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.369
  - @brains/auth-service@0.2.0-alpha.369
  - @brains/plugins@0.2.0-alpha.369

## 0.2.0-alpha.368

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.368
  - @brains/auth-service@0.2.0-alpha.368
  - @brains/plugins@0.2.0-alpha.368

## 0.2.0-alpha.367

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.367
  - @brains/auth-service@0.2.0-alpha.367
  - @brains/plugins@0.2.0-alpha.367

## 0.2.0-alpha.366

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.366
  - @brains/auth-service@0.2.0-alpha.366
  - @brains/plugins@0.2.0-alpha.366

## 0.2.0-alpha.365

### Patch Changes

- [#239](https://github.com/rizom-ai/brains/pull/239) [`4dba750`](https://github.com/rizom-ai/brains/commit/4dba750e83322faa22aa608c32504c115ea15907) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Refine Studio workspaces using existing theme fonts and public block contracts. Use provider-owned compositions with shared StyleX cards, columns, record typography, facts, and notices. Add validated record presentation roles and collapsible supporting sections instead of workspace-specific rendering branches. Place Overview activity alongside attention, prioritize publishing failures and sync issues, remove redundant pipeline diagrams, and separate Site preview and production into explicit tabs while retaining permission checks and production confirmation.

  Compose Overview as an attention list and compact activity feed, with technical and system details available on demand. Separate the publishing queue from failures, give Account independent profile and security columns, and place Chat's session list and conversation beneath a consistent workspace heading. Preserve passkey protections, session actions, and browser navigation preferences. On phones, open Chat sessions in a shared dialog with focus restoration rather than a second navigation dock. Match the mockup's authored-message typography, wrapped session titles, bounded workspace measure, and human-readable activity timestamps without introducing typefaces.

  Remove Account's two handwritten stylesheets and its local style injection in favor of compiled StyleX. Group Content sync diagnostics by operation, preserving every recorded message, path, and timestamp; app hosts disclose long warnings on demand. Flatten repository facts without repeated totals or meters, retain commit debounce and exact commit identifiers, and show readable working-tree statuses with their original codes. Explicitly disclose partial changed-file lists and disable Sync now during active runs. Use the production provider for Content sync visual fixtures.

  Begin the shared renderer and Dashboard StyleX migration with reusable fact rows, notices, cards, columns, record copy, and text links. Keep host density independent of schema-declared editorial, attention, activity, and standard roles. Compile the shared runtime entry and static stylesheet before consumption, deliver its CSS through Studio assets and Dashboard's stylesheet, and remove the migrated fact and notice selectors. SSR uses precompiled classes without a DOM or runtime compiler.

  Replace native Chat's handwritten layout sheet with compiled StyleX. Preserve per-session drafts and attachments in mounted Studio memory, guard departures, and retain received text when stopping a stream. Adopt new conversation routes only after acceptance so rejected first messages remain reachable. Keep the composer inside its working room when the Working set disclosure opens. Align Account profile and security records with the shared typography, timestamps, and supporting disclosures.

  Give Site publication a shared featured card, separate current build failures from the published generation, and fold render history and bounded route references beneath it. Pair the current environment's open link with its build control in a shared card footer. Keep preview and production actions distinct, disable duplicate UI requests during active builds, and retain production confirmation and permissions. Disclose Publishing failure diagnostics and retries behind an attention summary; show destinations as descriptions and queue position/schedule as metadata. Use production Site and Publishing providers over seeded source records in visual fixtures, rather than handwritten view payloads.

  Replace Administration's People, Invitations, and Audit tables with shared record lists and query-backed inspection. Keep Account, person management, protection, and review links in the trailing record controls; fold external brains, access reference, and delivery capabilities. Preserve filtered/deep-linked records, pagination, invitation lifecycle controls, protected Anchor actions, and exact audit identifiers. Resolve audit subjects from recorded user references without exposing arbitrary event metadata. Use actual providers over disposable auth data in browser fixtures instead of hand-composed Administration payloads. Give comfortable supporting disclosures separated, touch-sized triggers while retaining compact Dashboard density.

  Refine Overview and Inbox against the separate screen studies. Group attention metadata and source links beneath the copy, keep supporting disclosures contiguous, and avoid repeating current failure diagnostics in the activity feed. Give Inbox a concise totals line with source availability, inline priority/time metadata, and source-owned text actions beside flexible record copy. Move its pagination below the collection, omit redundant single-page controls, and retain navigation out of emptied later pages. Compile shared filters and pagination with StyleX, remove their old renderer/Studio responsive CSS, and use production providers over seeded source inputs for visual fixtures.

  Migrate Dashboard's public header, masthead, and section navigation to shared compiled StyleX components and delete their handwritten CSS. Preserve guest/sign-in destinations, climate control, no-JavaScript anchors, keyboard/hash navigation, and count badges. Style selected tabs from ARIA state and provide 44px phone entry-link targets. Keep long identities bounded and verify production SSR without a DOM or StyleX loader. Move page framing, section panels/headings, and the colophon into shared compiled components, deleting their old CSS. Preserve no-JavaScript section headings and host-owned documentation/operator destinations; give footer links 44px phone targets. Compile StyleX only once, then embed its collected stylesheet into the compiled JavaScript instead of recompiling source in the embedding pass.

  Move Dashboard's public summary, map, system, and widget card frames and headings to shared compiled panels. Preserve standard, tight-phone, and edge-aligned insets, direct status accessories, source copy, and native content/navigation. Compile the responsive public card grid, delete replaced global card/header/grid CSS and map/system padding overrides, and remove the unused class-based `CardHeader` export from the private UI library. Preserve the registered proximity visualization's responsive query using the shared `operator-panel` container. Require the CSS embedding pass to emit the public `dist/index.js` entry so builds cannot silently leave stale executable code behind.

  Compile Dashboard overview paragraphs, status copy, empty states, and linked/unlinked summaries through shared panel-body components. Reuse shared totals with a responsive ledger presentation and remove the entire legacy overview stylesheet. Preserve source ordering, positive-count filtering, URL safety, cross-source deduplication, limits, and native destinations. Give public contact links 44px phone targets and visible keyboard/hover feedback; bound long labels and badges without dropping their text.

  Move System's primary/supporting panel layout, reference facts, and public availability rows to shared compiled columns, facts, and status components. Delete their replaced layout/row/status selectors. Retain native exact timestamps, zero counts, public-only metadata, availability tones, ordering, deduplication, and the five-row bound; health and totals still consider all advertised surfaces. Keep reference presentation independent of density and bound long metadata values.

  Finish System's StyleX migration with shared snapshot summaries, binary readiness indicators, ordered stages, semantic checks, and status pills; reuse shared totals for the edge-aligned band and panel paragraphs for supporting notes. Delete the entire System stylesheet. Keep update metadata visible on phones, retain full operation identifiers/diagnostics and host-owned health interpretation, and verify degraded/waiting states through the production Dashboard renderer. Isolate the pinned Bun 1.4.0 media-tokenizer JIT workaround to the compiler subprocess so larger style collections compile reliably without changing application runtime settings.

  Move Dashboard map frames, atlas summaries, canvases, responsive SVG roots, decorative coordinates, and empty states into shared compiled components. Delete their replaced map selectors. Preserve source totals, independent territory/index/label limits, exact SVG descriptions and geometry, source-owned focus behavior, both Network rendering paths, and separate phone crops. Keep registered provider visualizations authoritative and verify full-width empty maps without fabricating readiness or data.

  Compile map legends and territory indexes through shared components with explicit marker/tone props and native ARIA selection. Keep legend category interpretation and precedence in Dashboard, preserve full source labels, ranking and counts, and remove replaced legend/index CSS plus the mirrored active button class. Give phone territory controls 44px targets and keep dense-list guidance in flow beneath remainder copy. Validate the dense fixture through the public runtime schema while retaining its point/zone/relationship references.

  Move the remaining Dashboard SVG paint, typography, and animations into shared native SVG components and remove the entire map stylesheet. Keep category/status interpretation, sighting precedence, archived dimming, geometry, and full source values in Dashboard. Contours follow explicit group state rather than a styling class; reduced-motion marks stay visible and drawn. Bound and separate crowded territory labels using grapheme-safe visible abbreviation, retaining exact source titles, accessibility names, counts, IDs, and index records without moving nodes or contours.

  Move line-tab strips, triggers, and counts into shared compiled components, composed by both static operator tabs and UI-library widget tabs. Preserve native IDs, panels, source labels/counts, and host keyboard routing; selection paint follows ARIA even on hover. Bound overflow in narrow desktop panels, provide 44px phone targets and unclipped focus rings, respect reduced motion, and delete the 59 replaced Dashboard tab CSS lines. UI-library consumes the compiled shared runtime rather than adding another StyleX build pipeline.

  Compile pill tabs and filter controls through shared native choice components, removing another 108 Dashboard CSS lines. Keep filtering, search text, the twelve-option initial limit, selected overflow options, and empty-state interpretation in UI-library. Style selection from native ARIA rather than active classes and supply attention counts explicitly. Preserve native hiding, bound long labels, provide 44px phone controls and visible focus, and check both tab variants plus search/overflow/row restoration in Chromium.

  Compose widget action links through shared compiled navigation/link components. Preserve exact destinations, external target/rel behavior, full labels, and decorative indicators; provide bounded wrapping, 44px phone targets, visible focus, and reduced-motion-aware hover. Delete the replaced widget action rules and exercise native keyboard focus, external-link attributes, long labels, and actual ancestor hover in Chromium.

  Finish widget list and status-label migration through shared compiled components and delete the remaining 126-line widget stylesheet. Align record titles/descriptions/metadata with the standard 16/12/11 hierarchy, preserve exact source segments and full tags, keep zero description/trailing values in semantic slots, and bound long trailing statuses. Retain native list/filter attributes and hiding; UI-library keeps ordering, serialization, and status-tone interpretation. Add explicit label presentation to the existing shared status pill rather than another status renderer.

  Compile Dashboard body typography and climate-aware decorative layers through a shared native document-body component. Preserve the Paper/Instrument grain, vignette, layering, and pointer behavior. Remove the unused compatibility tab stylesheet, obsolete column entrance animation, and old theme-button overrides. Keep only the document reset; browser-check computed pseudo-element treatment in both climates. Move registered-widget invalid-data, empty, and pending messages to shared compiled paragraph presentation without changing wording or source conditions. Supply the immutable stylesheet to the standalone proximity site section and remove the final `.muted` rule. Give the shared renderer CSS an asset-specific declaration so downstream consumers do not need ambient CSS shims.

  Migrate CSS-renderer segmented tabs to shared compiled controls. Preserve native selection, count text (including zero), callbacks, and active-panel rendering; bound long labels and provide 44px phone targets and inset keyboard focus. Remove the replaced tab selectors. Migrate list filters to the same shared controls, preserving custom all-values, unclassified rows, counts, and empty states. Correct the leftover filter-container selector from tab migration and remove all replaced filter CSS. Explicitly map the contract’s `gap` emphasis to attention presentation; the former stylesheet incorrectly expected an `attention` source value.

  Compile action-form input, select, and checkbox-label presentation through shared StyleX, removing their legacy selectors. Use the configured console UI font rather than the undefined console-sans token. Preserve host control adapters, query-select styling, native validation, typed defaults, conditional labels, secret-field handling, and submission behavior; provide bounded fields, visible keyboard focus, and 44px phone targets without stretching native checkboxes.

  Compile action disclosure presentation through a shared native details/summary component, replacing the legacy disclosure stylesheet rules. Preserve native state and form edits, use immediate-parent open-state selectors to isolate nested disclosures, and provide bounded labels, visible keyboard focus, and 44px phone targets. App hosts retain their dialog adapter; presentation is explicit rather than inferred from class names.

  Compile action-result frames and definition-list facts through shared StyleX. Preserve declared-field projection, zero/false/null values, sensitive markers, polite announcements, and exact copy behavior. Bound long titles and values, expose complete values in native titles, and keep copy controls available at phone widths. Replace the old result selectors and browser-test the real mounted renderer rather than parallel result markup.

  Compile action-form grids and submit alignment through shared StyleX. Preserve two-column primary forms and single-column phone/sidebar forms, with bounded tracks for narrow regions. A named operator-aside container replaces legacy-class coupling while preserving physical portal boundaries and existing column markup; remove the replaced form layout CSS.

  Replace CSS-host action and confirmation button class generation with the existing shared compiled button vocabulary. Preserve native callbacks, disabled states, consequential-action confirmation, and row text actions. Bound long labels and honor reduced motion in shared buttons, including primary hover translation; verify real disabled and confirmation paths in the browser fixture.

  Compile table framing, cell hierarchy, alignment, native current-row paint, and compact-row visibility through shared StyleX. Preserve source-owned rows, values, links, actions, and compact eligibility. Keep unannotated rows in bounded scrolling tables at phone widths and align row controls explicitly. Remove replaced shared and Dashboard table rules; browser-test real mixed, fully annotated, and ordinary tables with exact row-action inputs.

  Remove audited obsolete Dashboard stats, filter-summary, alignment-class, group, and notice-modifier rules. Keep still-active renderer presentation instead of deleting by class-name resemblance. Move the remaining grouped-action alignment into its compiled style definition and remove the legacy action-group selector; guard retired selectors and production markup with regression assertions.

  Compile meter/progress layouts, typography, tone text, and native progress tracks/fills through shared StyleX. Preserve exact values, maximums, units, states, diagnostics, timestamps, zero, and absent-bar behavior; name native bars from authored labels. Retain bounded two-column card meters through a shared structural attribute. Remove replaced shared/Dashboard rules and Dashboard-only meter overrides. Test native data and all tones, plus production browser fixtures across widths and climates.

  Compile flow stations, connecting lines, captions, and details through shared StyleX. Preserve source order, statuses, direction metadata, full text, host caption slots, and card caption suppression. Bound station widths and keep active halos inside the scrolling desktop track; preserve vertical phone tracks. Remove replaced shared/Dashboard flow selectors; verify relational state paint and mutation, final-station line suppression, card scope, and overflow in Chromium.

  Finish shared notice framing: remove Dashboard-only box/paragraph overrides and the legacy notice class, explicitly own the left rule and zero other borders/radius in StyleX, and make compact gutters consistently override the base frame. Export the shared notice primitive. Preserve full text, line breaks, tones, links, and diagnostic disclosures; test both densities, untitled notices, all tones, and production browser composition.

  Compile spatial framing, canvas/overlay layout, SVG boundaries and relationship presentation, and radial center labels through shared StyleX. Preserve source geometry, viewBox/scaling, radii, relationship admission/tone precedence, and full labels. Remove replaced shared/Dashboard framing selectors while retaining point controls and caption/detail rules for their own migration. Verify both coordinate layouts and unchanged selection, related highlighting, focus, and Escape behavior in real browser fixtures.

  Finish the renderer/Dashboard presentation consolidation: compile spatial controls/captions/details, heads and standing status, action feedback, link placement, matrix cells, and empty states. Replace spatial state classes with native/explicit state attributes without changing relationship interpretation. Remove both legacy operator stylesheets and the old renderer stylesheet export; hosts consume the compiled asset only. Preserve source matrix column counts with working responsive stacking. Reuse the app UI confirmation modal with viewport portals and explicit caller-owned outside dismissal, retaining pending protections and custom confirmation classes.

  Complete Studio-owned StyleX presentation: library/records, editor fields and uploads/tags, source/preview/assist controls, Streamdown prose slots, publication controls, save/conflict/pipeline feedback, document/page-head placement, and responsive editor layout. Remove the remaining legacy Studio sheets and React style tags; retain only host document viewport rules and a scoped static CodeMirror vendor boundary. Keep safe-link and code-block controls, editing/selection behavior, permissions, full values, and the single phone header Save action. Compose control overrides explicitly through shared `xstyle` props, preserving native classes and dynamic variables without atomic-class order conflicts. Check desktop/tablet/phone presentation, disabled structured values, tag targets, and real upload/delete/invalid/conflict workflows; keep PNG approval separate.

  Add validated provider-authored `actionsLabel` for grouped list/matrix actions and `disclosureLabel` for disclosure cards. Publishing supplies “Queue options” and “Review failure”; failure headings/metadata remain visible independently of the trigger. Preserve full diagnostics and retry/removal/reorder controls through host disclosure adapters. Remove menu labels when permissions remove all actions, reject invalid/misplaced labels, and retain existing generic presentation when labels are omitted.

  Use explicit lightweight link triggers for subordinate grouped row actions in both app sheets and native disclosures. Preserve available/disabled choices, source labels, action execution, native open state, and dialog behavior; keep phone targets at least 44px high. No workspace-specific styling or inferred provider labels are introduced.

  The joint workspace review also removes inherited responsive padding and scrolling from embedded renderer frames, with desktop/tablet/phone regression coverage, and presents Site publication status as a flat section rather than a feature card without changing its facts or actions.

  Include React UI sources in the lint task's cache inputs so UI-only edits cannot reuse stale lint results.

  Keep the Overview activity section visible with an honest empty state when attention exists but the in-memory activity feed is empty after restart. Retain the combined quiet state when both are empty. Cover this mixed state separately instead of relying only on populated synthetic activity.

  Check empty, streaming, outage, build-failure, and dense source states through disposable production-provider fixtures. Combine Overview's empty attention/activity explanation; show Chat's retained-draft guidance despite its disabled history query, without an empty Working set. Avoid claiming an Inbox all-clear when sources are unavailable. Admit complete diagnostic records using the existing 100,000-character source-text bound rather than the 4,000-character prose bound, preserving long build failures and their final identifiers. Give shared phone dialog close controls 44px targets and matching heading clearance. Remove empty Chat session rails and Publishing queue tabs, and give an empty Inbox actionable guidance without a redundant pager while retaining selected source content across filters. Place Site failures and active builds above the supporting columns, with shared spacing between successive tab blocks in both hosts. Preserve default visual cases and keep scenario captures separate from unapproved PNG baselines.

  Apply the reviewed Overview / Chat / Library / Work / Admin / System navigation. Keep Account profile-only, preserve admitted attention counts and collapse preferences, and remove empty leaves on direct destinations. Route Account through the existing draft guard; same-page profile and primary navigation retain edits and session/tab queries. Keep mobile Browse groups independently collapsible without a duplicate dock. Compile the complete shell header and profile menu styling with StyleX, delete its handwritten sheet, and let workspace headings use the available canvas instead of retaining the old two-rail width cap.

- Updated dependencies [[`4dba750`](https://github.com/rizom-ai/brains/commit/4dba750e83322faa22aa608c32504c115ea15907)]:
  - @brains/plugins@0.2.0-alpha.365
  - @brains/auth-service@0.2.0-alpha.365
  - @brains/utils@0.2.0-alpha.365

## 0.2.0-alpha.364

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.364
  - @brains/auth-service@0.2.0-alpha.364
  - @brains/plugins@0.2.0-alpha.364

## 0.2.0-alpha.363

### Patch Changes

- Updated dependencies [[`6e17546`](https://github.com/rizom-ai/brains/commit/6e17546fd41c2d52ee602c2ac2cb2dc08fc9a5a9)]:
  - @brains/auth-service@0.2.0-alpha.363
  - @brains/utils@0.2.0-alpha.363
  - @brains/plugins@0.2.0-alpha.363

## 0.2.0-alpha.362

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.362
  - @brains/auth-service@0.2.0-alpha.362
  - @brains/plugins@0.2.0-alpha.362

## 0.2.0-alpha.361

### Patch Changes

- [#235](https://github.com/rizom-ai/brains/pull/235) [`070ff27`](https://github.com/rizom-ai/brains/commit/070ff27217d9565073a2aaea60be1f9530dfbcad) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Allow Admin operators to resend expired invitations from invitation history instead of forcing a duplicate destination through the create form.

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.361
  - @brains/auth-service@0.2.0-alpha.361
  - @brains/plugins@0.2.0-alpha.361

## 0.2.0-alpha.360

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.360
  - @brains/auth-service@0.2.0-alpha.360
  - @brains/plugins@0.2.0-alpha.360

## 0.2.0-alpha.359

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.359
  - @brains/auth-service@0.2.0-alpha.359
  - @brains/plugins@0.2.0-alpha.359

## 0.2.0-alpha.358

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.358
  - @brains/auth-service@0.2.0-alpha.358
  - @brains/plugins@0.2.0-alpha.358

## 0.2.0-alpha.357

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.357
  - @brains/auth-service@0.2.0-alpha.357
  - @brains/plugins@0.2.0-alpha.357

## 0.2.0-alpha.356

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.356
  - @brains/auth-service@0.2.0-alpha.356
  - @brains/plugins@0.2.0-alpha.356

## 0.2.0-alpha.355

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.355
  - @brains/auth-service@0.2.0-alpha.355
  - @brains/plugins@0.2.0-alpha.355

## 0.2.0-alpha.354

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.354
  - @brains/auth-service@0.2.0-alpha.354
  - @brains/plugins@0.2.0-alpha.354

## 0.2.0-alpha.353

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.353
  - @brains/auth-service@0.2.0-alpha.353
  - @brains/plugins@0.2.0-alpha.353

## 0.2.0-alpha.352

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.352
  - @brains/auth-service@0.2.0-alpha.352
  - @brains/plugins@0.2.0-alpha.352

## 0.2.0-alpha.351

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.351
  - @brains/auth-service@0.2.0-alpha.351
  - @brains/plugins@0.2.0-alpha.351

## 0.2.0-alpha.350

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.350
  - @brains/auth-service@0.2.0-alpha.350
  - @brains/plugins@0.2.0-alpha.350

## 0.2.0-alpha.349

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.349
  - @brains/auth-service@0.2.0-alpha.349
  - @brains/plugins@0.2.0-alpha.349

## 0.2.0-alpha.348

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.348
  - @brains/auth-service@0.2.0-alpha.348
  - @brains/plugins@0.2.0-alpha.348

## 0.2.0-alpha.347

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.347
  - @brains/auth-service@0.2.0-alpha.347
  - @brains/plugins@0.2.0-alpha.347

## 0.2.0-alpha.346

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.346
  - @brains/auth-service@0.2.0-alpha.346
  - @brains/plugins@0.2.0-alpha.346

## 0.2.0-alpha.345

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.345
  - @brains/auth-service@0.2.0-alpha.345
  - @brains/plugins@0.2.0-alpha.345

## 0.2.0-alpha.344

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.344
  - @brains/auth-service@0.2.0-alpha.344
  - @brains/plugins@0.2.0-alpha.344

## 0.2.0-alpha.343

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.343
  - @brains/auth-service@0.2.0-alpha.343
  - @brains/plugins@0.2.0-alpha.343

## 0.2.0-alpha.342

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.342
  - @brains/auth-service@0.2.0-alpha.342
  - @brains/plugins@0.2.0-alpha.342

## 0.2.0-alpha.341

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.341
  - @brains/auth-service@0.2.0-alpha.341
  - @brains/plugins@0.2.0-alpha.341

## 0.2.0-alpha.340

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.340
  - @brains/auth-service@0.2.0-alpha.340
  - @brains/plugins@0.2.0-alpha.340

## 0.2.0-alpha.339

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.339
  - @brains/auth-service@0.2.0-alpha.339
  - @brains/plugins@0.2.0-alpha.339

## 0.2.0-alpha.338

### Patch Changes

- [#195](https://github.com/rizom-ai/brains/pull/195) [`ac076f0`](https://github.com/rizom-ai/brains/commit/ac076f03f911380851703f37a901c7540c29675f) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Read the People tab in the console's main-plus-aside grammar and name the proximity map's center for its actual subject. People hoists its totals into the workspace head, leads with the member roster, and follows with the peer roster beside the Brain Anchor and peer actions instead of stacking full-width blocks. Provenance reads as "This brain" or the peer's domain rather than a raw `did:web` identifier. The proximity map labels its center from the map data through one shared helper, so the anonymous public card no longer tells visitors the brain is "you".

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.338
  - @brains/auth-service@0.2.0-alpha.338
  - @brains/plugins@0.2.0-alpha.338

## 0.2.0-alpha.337

### Patch Changes

- Updated dependencies []:
  - @brains/auth-service@0.2.0-alpha.337
  - @brains/plugins@0.2.0-alpha.337
  - @brains/utils@0.2.0-alpha.337

## 0.2.0-alpha.336

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.336
  - @brains/auth-service@0.2.0-alpha.336
  - @brains/plugins@0.2.0-alpha.336

## 0.2.0-alpha.335

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.335
  - @brains/auth-service@0.2.0-alpha.335
  - @brains/plugins@0.2.0-alpha.335

## 0.2.0-alpha.334

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.334
  - @brains/auth-service@0.2.0-alpha.334
  - @brains/plugins@0.2.0-alpha.334

## 0.2.0-alpha.333

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.333
  - @brains/auth-service@0.2.0-alpha.333
  - @brains/plugins@0.2.0-alpha.333

## 0.2.0-alpha.332

### Patch Changes

- Updated dependencies []:
  - @brains/console-theme@0.2.0-alpha.332
  - @brains/utils@0.2.0-alpha.332
  - @brains/auth-service@0.2.0-alpha.332
  - @brains/plugins@0.2.0-alpha.332

## 0.2.0-alpha.331

### Patch Changes

- Updated dependencies [[`62db779`](https://github.com/rizom-ai/brains/commit/62db77946a964aaba655d5fc68b40a13e1e9139d)]:
  - @brains/plugins@0.2.0-alpha.331
  - @brains/auth-service@0.2.0-alpha.331
  - @brains/console-theme@0.2.0-alpha.331
  - @brains/utils@0.2.0-alpha.331

## 0.2.0-alpha.330

### Patch Changes

- Updated dependencies []:
  - @brains/auth-service@0.2.0-alpha.330
  - @brains/plugins@0.2.0-alpha.330
  - @brains/console-theme@0.2.0-alpha.330
  - @brains/utils@0.2.0-alpha.330

## 0.2.0-alpha.329

### Patch Changes

- Updated dependencies []:
  - @brains/console-theme@0.2.0-alpha.329
  - @brains/utils@0.2.0-alpha.329
  - @brains/auth-service@0.2.0-alpha.329
  - @brains/plugins@0.2.0-alpha.329

## 0.2.0-alpha.328

### Patch Changes

- Updated dependencies []:
  - @brains/console-theme@0.2.0-alpha.328
  - @brains/utils@0.2.0-alpha.328
  - @brains/auth-service@0.2.0-alpha.328
  - @brains/plugins@0.2.0-alpha.328

## 0.2.0-alpha.327

### Patch Changes

- Updated dependencies [[`27fb6be`](https://github.com/rizom-ai/brains/commit/27fb6beee8c2fb4b4c60a95114b8560ac5620cad)]:
  - @brains/plugins@0.2.0-alpha.327
  - @brains/auth-service@0.2.0-alpha.327
  - @brains/console-theme@0.2.0-alpha.327
  - @brains/utils@0.2.0-alpha.327

## 0.2.0-alpha.326

### Patch Changes

- Updated dependencies [[`d229280`](https://github.com/rizom-ai/brains/commit/d229280a2016bb721559c1ecc2efe74533e1f9d2)]:
  - @brains/auth-service@0.2.0-alpha.326
  - @brains/console-theme@0.2.0-alpha.326
  - @brains/utils@0.2.0-alpha.326
  - @brains/plugins@0.2.0-alpha.326

## 0.2.0-alpha.325

### Patch Changes

- Updated dependencies []:
  - @brains/console-theme@0.2.0-alpha.325
  - @brains/utils@0.2.0-alpha.325
  - @brains/auth-service@0.2.0-alpha.325
  - @brains/plugins@0.2.0-alpha.325

## 0.2.0-alpha.324

### Patch Changes

- Updated dependencies []:
  - @brains/console-theme@0.2.0-alpha.324
  - @brains/utils@0.2.0-alpha.324
  - @brains/auth-service@0.2.0-alpha.324
  - @brains/plugins@0.2.0-alpha.324

## 0.2.0-alpha.323

### Patch Changes

- Updated dependencies []:
  - @brains/console-theme@0.2.0-alpha.323
  - @brains/utils@0.2.0-alpha.323
  - @brains/auth-service@0.2.0-alpha.323
  - @brains/plugins@0.2.0-alpha.323

## 0.2.0-alpha.322

### Patch Changes

- Updated dependencies []:
  - @brains/console-theme@0.2.0-alpha.322
  - @brains/utils@0.2.0-alpha.322
  - @brains/auth-service@0.2.0-alpha.322
  - @brains/plugins@0.2.0-alpha.322

## 0.2.0-alpha.321

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.321
  - @brains/auth-service@0.2.0-alpha.321
  - @brains/console-theme@0.2.0-alpha.321
  - @brains/utils@0.2.0-alpha.321

## 0.2.0-alpha.320

### Patch Changes

- Updated dependencies [[`657bec2`](https://github.com/rizom-ai/brains/commit/657bec2e521e5feb72b30d817a88939e3eb80372)]:
  - @brains/auth-service@0.2.0-alpha.320
  - @brains/console-theme@0.2.0-alpha.320
  - @brains/utils@0.2.0-alpha.320
  - @brains/plugins@0.2.0-alpha.320

## 0.2.0-alpha.319

### Patch Changes

- Updated dependencies [[`df1af02`](https://github.com/rizom-ai/brains/commit/df1af02e2e0f0e1c3c7fe0580bde1aa65edbccc7)]:
  - @brains/plugins@0.2.0-alpha.319
  - @brains/auth-service@0.2.0-alpha.319
  - @brains/console-theme@0.2.0-alpha.319
  - @brains/utils@0.2.0-alpha.319

## 0.2.0-alpha.318

### Patch Changes

- Updated dependencies []:
  - @brains/console-theme@0.2.0-alpha.318
  - @brains/utils@0.2.0-alpha.318
  - @brains/auth-service@0.2.0-alpha.318
  - @brains/plugins@0.2.0-alpha.318

## 0.2.0-alpha.317

### Patch Changes

- Updated dependencies []:
  - @brains/console-theme@0.2.0-alpha.317
  - @brains/utils@0.2.0-alpha.317
  - @brains/auth-service@0.2.0-alpha.317
  - @brains/plugins@0.2.0-alpha.317

## 0.2.0-alpha.316

### Patch Changes

- Updated dependencies []:
  - @brains/console-theme@0.2.0-alpha.316
  - @brains/utils@0.2.0-alpha.316
  - @brains/auth-service@0.2.0-alpha.316
  - @brains/plugins@0.2.0-alpha.316

## 0.2.0-alpha.315

### Patch Changes

- Updated dependencies [[`efa711c`](https://github.com/rizom-ai/brains/commit/efa711cfa7a63fc9fac9da586f9e7f749fe53b76)]:
  - @brains/plugins@0.2.0-alpha.315
  - @brains/auth-service@0.2.0-alpha.315
  - @brains/console-theme@0.2.0-alpha.315
  - @brains/utils@0.2.0-alpha.315

## 0.2.0-alpha.314

### Patch Changes

- [`f37d7ed`](https://github.com/rizom-ai/brains/commit/f37d7ed2f39245b2263967fcb03f1885cefcad40) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Render the console strip from one implementation.

  The strip existed twice — an HTML string in `@brains/console-theme` for the
  server-rendered shells and a parallel Preact component in the dashboard — with
  a comment asking to "keep the two in step". They had already drifted: the
  string version hardcoded an "Authenticated / AU" session chip while the
  dashboard showed the principal's name, role, and initials, and a visitor state.

  `renderConsoleStripHtml` now owns the full behavior (principal chip, visitor
  chip, HTML-escaped interpolation) and the dashboard injects the shared inner
  markup instead of restating it. The CMS editor and the admin and account
  consoles pass the principal they already hold, so their chips now show the
  signed-in user instead of the generic copy; web-chat keeps the role-neutral
  chip until its interface threads the principal through.

- [`9bd1925`](https://github.com/rizom-ai/brains/commit/9bd192562923351e62909c7a0662eeeb46453303) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Move the console-surface topology out of the theme package.

  `@brains/console-theme` — described as a token sheet — hardcoded the console
  plugin ids, their permission tiers, and a structural copy of
  `RegisteredWebRoute`, so adding a console surface meant editing a CSS package.
  `deriveConsoleSurfaces` and its table now live in `@brains/plugins`, next to
  the web-route registry the doors derive from and typed against the real
  `RegisteredWebRoute`; the presentational `ConsoleSurface` shape moves to
  `@brains/contracts`, shared by the derivation and the strip renderer.
  console-theme keeps exactly what its description claims: CSS, fonts, boot
  scripts, and strip rendering. Per-plugin surface declaration at route
  registration remains the end state, governed by the HTTP route registry plan.

- Updated dependencies [[`35fe9fc`](https://github.com/rizom-ai/brains/commit/35fe9fc25b6ff3182d6f39f8725787d2f73777ea), [`f37d7ed`](https://github.com/rizom-ai/brains/commit/f37d7ed2f39245b2263967fcb03f1885cefcad40), [`9bd1925`](https://github.com/rizom-ai/brains/commit/9bd192562923351e62909c7a0662eeeb46453303), [`ae06107`](https://github.com/rizom-ai/brains/commit/ae06107694a825378e23183c26261c91166edfdf), [`d339319`](https://github.com/rizom-ai/brains/commit/d339319dabea7f856b69c829e46d3937254880d3), [`9636536`](https://github.com/rizom-ai/brains/commit/9636536389923425cbf6ee21c3063e35eed9b5e6), [`ae06107`](https://github.com/rizom-ai/brains/commit/ae06107694a825378e23183c26261c91166edfdf), [`fd2855e`](https://github.com/rizom-ai/brains/commit/fd2855ea09d880ebf4268ce6f9a53d4cb9289c07)]:
  - @brains/auth-service@0.2.0-alpha.314
  - @brains/console-theme@0.2.0-alpha.314
  - @brains/plugins@0.2.0-alpha.314
  - @brains/utils@0.2.0-alpha.314

## 0.2.0-alpha.313

### Patch Changes

- Updated dependencies []:
  - @brains/console-theme@0.2.0-alpha.313
  - @brains/utils@0.2.0-alpha.313
  - @brains/auth-service@0.2.0-alpha.313
  - @brains/plugins@0.2.0-alpha.313

## 0.2.0-alpha.312

### Patch Changes

- Updated dependencies []:
  - @brains/console-theme@0.2.0-alpha.312
  - @brains/utils@0.2.0-alpha.312
  - @brains/auth-service@0.2.0-alpha.312
  - @brains/plugins@0.2.0-alpha.312

## 0.2.0-alpha.311

### Patch Changes

- Updated dependencies [[`0b4d2bc`](https://github.com/rizom-ai/brains/commit/0b4d2bca39b83d60183c0040f63f4bb9c2f9d029)]:
  - @brains/utils@0.2.0-alpha.311
  - @brains/auth-service@0.2.0-alpha.311
  - @brains/plugins@0.2.0-alpha.311
  - @brains/console-theme@0.2.0-alpha.311

## 0.2.0-alpha.310

### Patch Changes

- Updated dependencies []:
  - @brains/console-theme@0.2.0-alpha.310
  - @brains/utils@0.2.0-alpha.310
  - @brains/auth-service@0.2.0-alpha.310
  - @brains/plugins@0.2.0-alpha.310

## 0.2.0-alpha.309

### Patch Changes

- Updated dependencies []:
  - @brains/console-theme@0.2.0-alpha.309
  - @brains/utils@0.2.0-alpha.309
  - @brains/auth-service@0.2.0-alpha.309
  - @brains/plugins@0.2.0-alpha.309

## 0.2.0-alpha.308

### Patch Changes

- Updated dependencies []:
  - @brains/console-theme@0.2.0-alpha.308
  - @brains/utils@0.2.0-alpha.308
  - @brains/auth-service@0.2.0-alpha.308
  - @brains/plugins@0.2.0-alpha.308

## 0.2.0-alpha.307

### Patch Changes

- Updated dependencies [[`947bd44`](https://github.com/rizom-ai/brains/commit/947bd44edf379b9dfa70732dfd0b98c2655dae38)]:
  - @brains/plugins@0.2.0-alpha.307
  - @brains/auth-service@0.2.0-alpha.307
  - @brains/console-theme@0.2.0-alpha.307
  - @brains/utils@0.2.0-alpha.307

## 0.2.0-alpha.306

### Patch Changes

- Updated dependencies []:
  - @brains/console-theme@0.2.0-alpha.306
  - @brains/utils@0.2.0-alpha.306
  - @brains/auth-service@0.2.0-alpha.306
  - @brains/plugins@0.2.0-alpha.306

## 0.2.0-alpha.305

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.305
  - @brains/auth-service@0.2.0-alpha.305
  - @brains/console-theme@0.2.0-alpha.305
  - @brains/utils@0.2.0-alpha.305

## 0.2.0-alpha.304

### Patch Changes

- Updated dependencies []:
  - @brains/console-theme@0.2.0-alpha.304
  - @brains/utils@0.2.0-alpha.304
  - @brains/auth-service@0.2.0-alpha.304
  - @brains/plugins@0.2.0-alpha.304

## 0.2.0-alpha.303

### Patch Changes

- Updated dependencies [[`5ff2420`](https://github.com/rizom-ai/brains/commit/5ff2420e2173df8b9add5bfc05a91033ddd1d976)]:
  - @brains/plugins@0.2.0-alpha.303
  - @brains/auth-service@0.2.0-alpha.303
  - @brains/console-theme@0.2.0-alpha.303
  - @brains/utils@0.2.0-alpha.303

## 0.2.0-alpha.302

### Patch Changes

- Updated dependencies []:
  - @brains/console-theme@0.2.0-alpha.302
  - @brains/utils@0.2.0-alpha.302
  - @brains/auth-service@0.2.0-alpha.302
  - @brains/plugins@0.2.0-alpha.302

## 0.2.0-alpha.301

### Patch Changes

- Updated dependencies [[`b2fd00c`](https://github.com/rizom-ai/brains/commit/b2fd00c1550e0b9a386484e07a53546106f793ce)]:
  - @brains/plugins@0.2.0-alpha.301
  - @brains/auth-service@0.2.0-alpha.301
  - @brains/console-theme@0.2.0-alpha.301
  - @brains/utils@0.2.0-alpha.301

## 0.2.0-alpha.300

### Patch Changes

- Updated dependencies []:
  - @brains/console-theme@0.2.0-alpha.300
  - @brains/utils@0.2.0-alpha.300
  - @brains/auth-service@0.2.0-alpha.300
  - @brains/plugins@0.2.0-alpha.300

## 0.2.0-alpha.299

### Patch Changes

- Updated dependencies []:
  - @brains/console-theme@0.2.0-alpha.299
  - @brains/utils@0.2.0-alpha.299
  - @brains/auth-service@0.2.0-alpha.299
  - @brains/plugins@0.2.0-alpha.299

## 0.2.0-alpha.298

### Patch Changes

- Updated dependencies [[`9666d4a`](https://github.com/rizom-ai/brains/commit/9666d4af711d4a65ea2f071e757178f2639c6325)]:
  - @brains/plugins@0.2.0-alpha.298
  - @brains/auth-service@0.2.0-alpha.298
  - @brains/console-theme@0.2.0-alpha.298
  - @brains/utils@0.2.0-alpha.298

## 0.2.0-alpha.297

### Patch Changes

- Updated dependencies [[`f6d93c7`](https://github.com/rizom-ai/brains/commit/f6d93c7aa49acccd691b049b090a7fdbbe7b6a1a)]:
  - @brains/plugins@0.2.0-alpha.297
  - @brains/auth-service@0.2.0-alpha.297
  - @brains/console-theme@0.2.0-alpha.297
  - @brains/utils@0.2.0-alpha.297

## 0.2.0-alpha.296

### Patch Changes

- Updated dependencies []:
  - @brains/console-theme@0.2.0-alpha.296
  - @brains/utils@0.2.0-alpha.296
  - @brains/auth-service@0.2.0-alpha.296
  - @brains/plugins@0.2.0-alpha.296

## 0.2.0-alpha.295

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.295
  - @brains/auth-service@0.2.0-alpha.295
  - @brains/console-theme@0.2.0-alpha.295
  - @brains/utils@0.2.0-alpha.295

## 0.2.0-alpha.294

### Patch Changes

- Updated dependencies [[`995d491`](https://github.com/rizom-ai/brains/commit/995d4910a2d6b10e3524664dd557ce2100d48173)]:
  - @brains/plugins@0.2.0-alpha.294
  - @brains/auth-service@0.2.0-alpha.294
  - @brains/console-theme@0.2.0-alpha.294
  - @brains/utils@0.2.0-alpha.294

## 0.2.0-alpha.293

### Patch Changes

- Updated dependencies [[`f25b201`](https://github.com/rizom-ai/brains/commit/f25b2017de7be3a7eb117166ca3458237055137b)]:
  - @brains/plugins@0.2.0-alpha.293
  - @brains/auth-service@0.2.0-alpha.293
  - @brains/console-theme@0.2.0-alpha.293
  - @brains/utils@0.2.0-alpha.293

## 0.2.0-alpha.292

### Patch Changes

- Updated dependencies [[`7fc21a2`](https://github.com/rizom-ai/brains/commit/7fc21a277c3e81779c65d9a95809c0d53682406f)]:
  - @brains/plugins@0.2.0-alpha.292
  - @brains/auth-service@0.2.0-alpha.292
  - @brains/console-theme@0.2.0-alpha.292
  - @brains/utils@0.2.0-alpha.292

## 0.2.0-alpha.291

### Patch Changes

- Updated dependencies [[`3ed9cfe`](https://github.com/rizom-ai/brains/commit/3ed9cfe0636ee55dac9bf74506d743a6a84eb6f8)]:
  - @brains/plugins@0.2.0-alpha.291
  - @brains/auth-service@0.2.0-alpha.291
  - @brains/console-theme@0.2.0-alpha.291
  - @brains/utils@0.2.0-alpha.291

## 0.2.0-alpha.290

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.290
  - @brains/auth-service@0.2.0-alpha.290
  - @brains/console-theme@0.2.0-alpha.290
  - @brains/utils@0.2.0-alpha.290

## 0.2.0-alpha.289

### Patch Changes

- Updated dependencies []:
  - @brains/console-theme@0.2.0-alpha.289
  - @brains/utils@0.2.0-alpha.289
  - @brains/auth-service@0.2.0-alpha.289
  - @brains/plugins@0.2.0-alpha.289

## 0.2.0-alpha.288

### Patch Changes

- Updated dependencies [[`b06bc78`](https://github.com/rizom-ai/brains/commit/b06bc78514aa163b3a86c5c6d62d4500aa7c7e3b)]:
  - @brains/plugins@0.2.0-alpha.288
  - @brains/auth-service@0.2.0-alpha.288
  - @brains/console-theme@0.2.0-alpha.288
  - @brains/utils@0.2.0-alpha.288

## 0.2.0-alpha.287

### Patch Changes

- Updated dependencies []:
  - @brains/console-theme@0.2.0-alpha.287
  - @brains/utils@0.2.0-alpha.287
  - @brains/auth-service@0.2.0-alpha.287
  - @brains/plugins@0.2.0-alpha.287

## 0.2.0-alpha.286

### Patch Changes

- Updated dependencies [[`b7cda6c`](https://github.com/rizom-ai/brains/commit/b7cda6cd64c1a7400b16bf4faacb36d0244c58f9)]:
  - @brains/plugins@0.2.0-alpha.286
  - @brains/auth-service@0.2.0-alpha.286
  - @brains/console-theme@0.2.0-alpha.286
  - @brains/utils@0.2.0-alpha.286

## 0.2.0-alpha.285

### Patch Changes

- Updated dependencies [[`c41168e`](https://github.com/rizom-ai/brains/commit/c41168ea6058686541e3bd3abde1699d86687eb0)]:
  - @brains/plugins@0.2.0-alpha.285
  - @brains/auth-service@0.2.0-alpha.285
  - @brains/console-theme@0.2.0-alpha.285
  - @brains/utils@0.2.0-alpha.285

## 0.2.0-alpha.284

### Patch Changes

- Updated dependencies []:
  - @brains/console-theme@0.2.0-alpha.284
  - @brains/utils@0.2.0-alpha.284
  - @brains/auth-service@0.2.0-alpha.284
  - @brains/plugins@0.2.0-alpha.284

## 0.2.0-alpha.283

### Patch Changes

- Updated dependencies []:
  - @brains/console-theme@0.2.0-alpha.283
  - @brains/utils@0.2.0-alpha.283
  - @brains/auth-service@0.2.0-alpha.283
  - @brains/plugins@0.2.0-alpha.283

## 0.2.0-alpha.282

### Patch Changes

- Updated dependencies []:
  - @brains/console-theme@0.2.0-alpha.282
  - @brains/utils@0.2.0-alpha.282
  - @brains/auth-service@0.2.0-alpha.282
  - @brains/plugins@0.2.0-alpha.282

## 0.2.0-alpha.281

### Patch Changes

- Updated dependencies [[`c6b44ae`](https://github.com/rizom-ai/brains/commit/c6b44ae420bc0c4c92c2081bfbc320c00987db79)]:
  - @brains/plugins@0.2.0-alpha.281
  - @brains/auth-service@0.2.0-alpha.281
  - @brains/console-theme@0.2.0-alpha.281
  - @brains/utils@0.2.0-alpha.281

## 0.2.0-alpha.280

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.280
  - @brains/auth-service@0.2.0-alpha.280
  - @brains/console-theme@0.2.0-alpha.280
  - @brains/utils@0.2.0-alpha.280

## 0.2.0-alpha.279

### Minor Changes

- [#111](https://github.com/rizom-ai/brains/pull/111) [`bd1eb47`](https://github.com/rizom-ai/brains/commit/bd1eb4768ee154570f5ba144f59a145c7f00aa51) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Connect recognizable Inbox senders to verified People identities. Normalize privacy-safe inbound email identity resolution, derive bounded sender labels without retaining mailbox addresses, carry a structured optional contact through the Inbox contract, and link resolved contacts to the exact person through the registered Admin surface while keeping Dashboard and digest projections redacted. Consume shared Dashboard widget primitives from the UI library rather than importing across plugin boundaries.

### Patch Changes

- Updated dependencies [[`bd1eb47`](https://github.com/rizom-ai/brains/commit/bd1eb4768ee154570f5ba144f59a145c7f00aa51), [`d0211d9`](https://github.com/rizom-ai/brains/commit/d0211d97253360ead7cfdeb957650e7ff8369afc)]:
  - @brains/plugins@0.2.0-alpha.279
  - @brains/auth-service@0.2.0-alpha.279
  - @brains/console-theme@0.2.0-alpha.279
  - @brains/utils@0.2.0-alpha.279

## 0.2.0-alpha.278

### Patch Changes

- Updated dependencies [[`f2d2775`](https://github.com/rizom-ai/brains/commit/f2d2775d61177d5af16e3a839aed6d18de10a511)]:
  - @brains/plugins@0.2.0-alpha.278
  - @brains/auth-service@0.2.0-alpha.278
  - @brains/console-theme@0.2.0-alpha.278
  - @brains/utils@0.2.0-alpha.278

## 0.2.0-alpha.277

### Patch Changes

- Updated dependencies []:
  - @brains/console-theme@0.2.0-alpha.277
  - @brains/utils@0.2.0-alpha.277
  - @brains/auth-service@0.2.0-alpha.277
  - @brains/plugins@0.2.0-alpha.277

## 0.2.0-alpha.276

### Patch Changes

- Updated dependencies []:
  - @brains/console-theme@0.2.0-alpha.276
  - @brains/utils@0.2.0-alpha.276
  - @brains/auth-service@0.2.0-alpha.276
  - @brains/plugins@0.2.0-alpha.276

## 0.2.0-alpha.275

### Patch Changes

- Updated dependencies []:
  - @brains/console-theme@0.2.0-alpha.275
  - @brains/utils@0.2.0-alpha.275
  - @brains/auth-service@0.2.0-alpha.275
  - @brains/plugins@0.2.0-alpha.275

## 0.2.0-alpha.274

### Patch Changes

- Updated dependencies []:
  - @brains/console-theme@0.2.0-alpha.274
  - @brains/utils@0.2.0-alpha.274
  - @brains/auth-service@0.2.0-alpha.274
  - @brains/plugins@0.2.0-alpha.274

## 0.2.0-alpha.273

### Patch Changes

- Updated dependencies []:
  - @brains/console-theme@0.2.0-alpha.273
  - @brains/utils@0.2.0-alpha.273
  - @brains/auth-service@0.2.0-alpha.273
  - @brains/plugins@0.2.0-alpha.273

## 0.2.0-alpha.272

### Patch Changes

- Updated dependencies []:
  - @brains/console-theme@0.2.0-alpha.272
  - @brains/utils@0.2.0-alpha.272
  - @brains/auth-service@0.2.0-alpha.272
  - @brains/plugins@0.2.0-alpha.272

## 0.2.0-alpha.271

### Patch Changes

- Updated dependencies []:
  - @brains/console-theme@0.2.0-alpha.271
  - @brains/utils@0.2.0-alpha.271
  - @brains/auth-service@0.2.0-alpha.271
  - @brains/plugins@0.2.0-alpha.271

## 0.2.0-alpha.270

### Patch Changes

- Updated dependencies []:
  - @brains/console-theme@0.2.0-alpha.270
  - @brains/utils@0.2.0-alpha.270
  - @brains/auth-service@0.2.0-alpha.270
  - @brains/plugins@0.2.0-alpha.270

## 0.2.0-alpha.269

### Patch Changes

- Updated dependencies []:
  - @brains/console-theme@0.2.0-alpha.269
  - @brains/utils@0.2.0-alpha.269
  - @brains/auth-service@0.2.0-alpha.269
  - @brains/plugins@0.2.0-alpha.269

## 0.2.0-alpha.268

### Patch Changes

- Updated dependencies []:
  - @brains/console-theme@0.2.0-alpha.268
  - @brains/utils@0.2.0-alpha.268
  - @brains/auth-service@0.2.0-alpha.268
  - @brains/plugins@0.2.0-alpha.268

## 0.2.0-alpha.267

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.267
  - @brains/auth-service@0.2.0-alpha.267
  - @brains/console-theme@0.2.0-alpha.267
  - @brains/utils@0.2.0-alpha.267

## 0.2.0-alpha.266

### Patch Changes

- Updated dependencies [[`e70ab12`](https://github.com/rizom-ai/brains/commit/e70ab12745c6cf757f685389f4cd6de8991de95f)]:
  - @brains/utils@0.2.0-alpha.266
  - @brains/auth-service@0.2.0-alpha.266
  - @brains/plugins@0.2.0-alpha.266
  - @brains/console-theme@0.2.0-alpha.266

## 0.2.0-alpha.265

### Patch Changes

- Updated dependencies []:
  - @brains/console-theme@0.2.0-alpha.265
  - @brains/utils@0.2.0-alpha.265
  - @brains/auth-service@0.2.0-alpha.265
  - @brains/plugins@0.2.0-alpha.265

## 0.2.0-alpha.264

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.264
  - @brains/auth-service@0.2.0-alpha.264
  - @brains/console-theme@0.2.0-alpha.264
  - @brains/utils@0.2.0-alpha.264

## 0.2.0-alpha.263

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.263
  - @brains/auth-service@0.2.0-alpha.263
  - @brains/console-theme@0.2.0-alpha.263
  - @brains/utils@0.2.0-alpha.263

## 0.2.0-alpha.262

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.262
  - @brains/auth-service@0.2.0-alpha.262
  - @brains/console-theme@0.2.0-alpha.262
  - @brains/utils@0.2.0-alpha.262

## 0.2.0-alpha.261

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.261
  - @brains/auth-service@0.2.0-alpha.261
  - @brains/console-theme@0.2.0-alpha.261
  - @brains/utils@0.2.0-alpha.261

## 0.2.0-alpha.260

### Patch Changes

- Updated dependencies []:
  - @brains/console-theme@0.2.0-alpha.260
  - @brains/utils@0.2.0-alpha.260
  - @brains/auth-service@0.2.0-alpha.260
  - @brains/plugins@0.2.0-alpha.260

## 0.2.0-alpha.259

### Patch Changes

- Updated dependencies []:
  - @brains/console-theme@0.2.0-alpha.259
  - @brains/utils@0.2.0-alpha.259
  - @brains/auth-service@0.2.0-alpha.259
  - @brains/plugins@0.2.0-alpha.259

## 0.2.0-alpha.258

### Patch Changes

- Updated dependencies []:
  - @brains/console-theme@0.2.0-alpha.258
  - @brains/utils@0.2.0-alpha.258
  - @brains/auth-service@0.2.0-alpha.258
  - @brains/plugins@0.2.0-alpha.258

## 0.2.0-alpha.257

### Patch Changes

- Updated dependencies []:
  - @brains/console-theme@0.2.0-alpha.257
  - @brains/utils@0.2.0-alpha.257
  - @brains/auth-service@0.2.0-alpha.257
  - @brains/plugins@0.2.0-alpha.257

## 0.2.0-alpha.256

### Patch Changes

- Updated dependencies [[`b155d93`](https://github.com/rizom-ai/brains/commit/b155d938c240bcc9500c2395f11763ab49a017c9), [`1e45eca`](https://github.com/rizom-ai/brains/commit/1e45ecaaed5351964cbf8a0754a301507b15c298), [`b155d93`](https://github.com/rizom-ai/brains/commit/b155d938c240bcc9500c2395f11763ab49a017c9), [`b155d93`](https://github.com/rizom-ai/brains/commit/b155d938c240bcc9500c2395f11763ab49a017c9)]:
  - @brains/plugins@0.2.0-alpha.256
  - @brains/utils@0.2.0-alpha.256
  - @brains/auth-service@0.2.0-alpha.256
  - @brains/console-theme@0.2.0-alpha.256

## 0.2.0-alpha.255

### Patch Changes

- Updated dependencies []:
  - @brains/console-theme@0.2.0-alpha.255
  - @brains/utils@0.2.0-alpha.255
  - @brains/auth-service@0.2.0-alpha.255
  - @brains/plugins@0.2.0-alpha.255

## 0.2.0-alpha.254

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.254
  - @brains/auth-service@0.2.0-alpha.254
  - @brains/console-theme@0.2.0-alpha.254
  - @brains/utils@0.2.0-alpha.254

## 0.2.0-alpha.253

### Patch Changes

- Updated dependencies []:
  - @brains/console-theme@0.2.0-alpha.253
  - @brains/utils@0.2.0-alpha.253
  - @brains/auth-service@0.2.0-alpha.253
  - @brains/plugins@0.2.0-alpha.253

## 0.2.0-alpha.252

### Patch Changes

- Updated dependencies []:
  - @brains/console-theme@0.2.0-alpha.252
  - @brains/utils@0.2.0-alpha.252
  - @brains/auth-service@0.2.0-alpha.252
  - @brains/plugins@0.2.0-alpha.252

## 0.2.0-alpha.251

### Patch Changes

- Updated dependencies [[`ca41276`](https://github.com/rizom-ai/brains/commit/ca412762e73ca8391d8a77a6c08b20c63b30848e)]:
  - @brains/plugins@0.2.0-alpha.251
  - @brains/auth-service@0.2.0-alpha.251
  - @brains/console-theme@0.2.0-alpha.251
  - @brains/utils@0.2.0-alpha.251

## 0.2.0-alpha.250

### Patch Changes

- Updated dependencies []:
  - @brains/console-theme@0.2.0-alpha.250
  - @brains/utils@0.2.0-alpha.250
  - @brains/auth-service@0.2.0-alpha.250
  - @brains/plugins@0.2.0-alpha.250

## 0.2.0-alpha.249

### Patch Changes

- Updated dependencies [[`84dca8c`](https://github.com/rizom-ai/brains/commit/84dca8c9ddf83fcf01784f54da479e2229eba09c)]:
  - @brains/plugins@0.2.0-alpha.249
  - @brains/auth-service@0.2.0-alpha.249
  - @brains/console-theme@0.2.0-alpha.249
  - @brains/utils@0.2.0-alpha.249

## 0.2.0-alpha.248

### Patch Changes

- Updated dependencies []:
  - @brains/console-theme@0.2.0-alpha.248
  - @brains/utils@0.2.0-alpha.248
  - @brains/auth-service@0.2.0-alpha.248
  - @brains/plugins@0.2.0-alpha.248

## 0.2.0-alpha.247

### Patch Changes

- Updated dependencies []:
  - @brains/console-theme@0.2.0-alpha.247
  - @brains/utils@0.2.0-alpha.247
  - @brains/auth-service@0.2.0-alpha.247
  - @brains/plugins@0.2.0-alpha.247

## 0.2.0-alpha.246

### Patch Changes

- Updated dependencies [[`2b6197f`](https://github.com/rizom-ai/brains/commit/2b6197f1f596b5ce0a41892fd4a4282648f73ddb)]:
  - @brains/console-theme@0.2.0-alpha.246
  - @brains/utils@0.2.0-alpha.246
  - @brains/auth-service@0.2.0-alpha.246
  - @brains/plugins@0.2.0-alpha.246

## 0.2.0-alpha.245

### Patch Changes

- Updated dependencies [[`e2fa886`](https://github.com/rizom-ai/brains/commit/e2fa886134594d834582c5b55704e893fcb0988a)]:
  - @brains/auth-service@0.2.0-alpha.245
  - @brains/plugins@0.2.0-alpha.245
  - @brains/console-theme@0.2.0-alpha.245
  - @brains/utils@0.2.0-alpha.245

## 0.2.0-alpha.244

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.244
  - @brains/auth-service@0.2.0-alpha.244
  - @brains/console-theme@0.2.0-alpha.244
  - @brains/utils@0.2.0-alpha.244

## 0.2.0-alpha.243

### Patch Changes

- Updated dependencies []:
  - @brains/console-theme@0.2.0-alpha.243
  - @brains/utils@0.2.0-alpha.243
  - @brains/auth-service@0.2.0-alpha.243
  - @brains/plugins@0.2.0-alpha.243

## 0.2.0-alpha.242

### Patch Changes

- Updated dependencies []:
  - @brains/console-theme@0.2.0-alpha.242
  - @brains/utils@0.2.0-alpha.242
  - @brains/auth-service@0.2.0-alpha.242
  - @brains/plugins@0.2.0-alpha.242

## 0.2.0-alpha.241

### Patch Changes

- Updated dependencies [[`7f5c45f`](https://github.com/rizom-ai/brains/commit/7f5c45f4cac4556fdd2abcb939b48f1a76adbe62), [`7f5c45f`](https://github.com/rizom-ai/brains/commit/7f5c45f4cac4556fdd2abcb939b48f1a76adbe62)]:
  - @brains/plugins@0.2.0-alpha.241
  - @brains/auth-service@0.2.0-alpha.241
  - @brains/console-theme@0.2.0-alpha.241
  - @brains/utils@0.2.0-alpha.241

## 0.2.0-alpha.240

### Patch Changes

- Updated dependencies []:
  - @brains/console-theme@0.2.0-alpha.240
  - @brains/utils@0.2.0-alpha.240
  - @brains/auth-service@0.2.0-alpha.240
  - @brains/plugins@0.2.0-alpha.240

## 0.2.0-alpha.239

### Patch Changes

- Updated dependencies [[`086d6c0`](https://github.com/rizom-ai/brains/commit/086d6c03bba79846858b942ceffb6c9057ba62eb)]:
  - @brains/auth-service@0.2.0-alpha.239
  - @brains/console-theme@0.2.0-alpha.239
  - @brains/utils@0.2.0-alpha.239
  - @brains/plugins@0.2.0-alpha.239

## 0.2.0-alpha.238

### Patch Changes

- Updated dependencies []:
  - @brains/console-theme@0.2.0-alpha.238
  - @brains/utils@0.2.0-alpha.238
  - @brains/auth-service@0.2.0-alpha.238
  - @brains/plugins@0.2.0-alpha.238

## 0.2.0-alpha.237

### Patch Changes

- Updated dependencies []:
  - @brains/console-theme@0.2.0-alpha.237
  - @brains/utils@0.2.0-alpha.237
  - @brains/auth-service@0.2.0-alpha.237
  - @brains/plugins@0.2.0-alpha.237

## 0.2.0-alpha.236

### Patch Changes

- [`a6ca836`](https://github.com/rizom-ai/brains/commit/a6ca836f4cd5abef038584de13944765d7b4843a) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add the app-scoped channel descriptor and delivery-provider registry, registry-driven auth identities and Admin channel presentation, supervised invitation recovery, and explicit audited manual invitation delivery.

- [`8bd7c18`](https://github.com/rizom-ai/brains/commit/8bd7c18678822bafdb796f20c44db3220a7c1d0f) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add durable idempotent invitation lifecycles, provider-backed email delivery, safe resend/cancellation/expiry handling, and Admin invitation status history.

- Updated dependencies [[`a6ca836`](https://github.com/rizom-ai/brains/commit/a6ca836f4cd5abef038584de13944765d7b4843a), [`4d9a36b`](https://github.com/rizom-ai/brains/commit/4d9a36b618782071c8fe3c685907fbd4767c34da), [`8bd7c18`](https://github.com/rizom-ai/brains/commit/8bd7c18678822bafdb796f20c44db3220a7c1d0f), [`9655faf`](https://github.com/rizom-ai/brains/commit/9655faf210917e322ce2bdce0a95adaabd816a8d)]:
  - @brains/plugins@0.2.0-alpha.236
  - @brains/auth-service@0.2.0-alpha.236
  - @brains/console-theme@0.2.0-alpha.236
  - @brains/utils@0.2.0-alpha.236

## 0.2.0-alpha.235

### Patch Changes

- Updated dependencies []:
  - @brains/auth-service@0.2.0-alpha.235
  - @brains/plugins@0.2.0-alpha.235
  - @brains/console-theme@0.2.0-alpha.235
  - @brains/utils@0.2.0-alpha.235

## 0.2.0-alpha.234

### Patch Changes

- Updated dependencies [[`afa5cf4`](https://github.com/rizom-ai/brains/commit/afa5cf4cbdf75400b180d4bb89ed46dd4e6097cc)]:
  - @brains/auth-service@0.2.0-alpha.234
  - @brains/plugins@0.2.0-alpha.234
  - @brains/console-theme@0.2.0-alpha.234
  - @brains/utils@0.2.0-alpha.234

## 0.2.0-alpha.233

### Patch Changes

- Updated dependencies []:
  - @brains/console-theme@0.2.0-alpha.233
  - @brains/utils@0.2.0-alpha.233
  - @brains/auth-service@0.2.0-alpha.233
  - @brains/plugins@0.2.0-alpha.233

## 0.2.0-alpha.232

### Patch Changes

- Updated dependencies []:
  - @brains/console-theme@0.2.0-alpha.232
  - @brains/utils@0.2.0-alpha.232
  - @brains/auth-service@0.2.0-alpha.232
  - @brains/plugins@0.2.0-alpha.232

## 0.2.0-alpha.231

### Patch Changes

- Updated dependencies []:
  - @brains/console-theme@0.2.0-alpha.231
  - @brains/utils@0.2.0-alpha.231
  - @brains/auth-service@0.2.0-alpha.231
  - @brains/plugins@0.2.0-alpha.231

## 0.2.0-alpha.230

### Patch Changes

- Updated dependencies []:
  - @brains/console-theme@0.2.0-alpha.230
  - @brains/utils@0.2.0-alpha.230
  - @brains/auth-service@0.2.0-alpha.230
  - @brains/plugins@0.2.0-alpha.230

## 0.2.0-alpha.229

### Patch Changes

- Updated dependencies []:
  - @brains/console-theme@0.2.0-alpha.229
  - @brains/utils@0.2.0-alpha.229
  - @brains/auth-service@0.2.0-alpha.229
  - @brains/plugins@0.2.0-alpha.229

## 0.2.0-alpha.228

### Patch Changes

- [`db6650f`](https://github.com/rizom-ai/brains/commit/db6650f02557ff02d04111a240d0dd2903c0b87b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Fix admin and account mutations behind the TLS-terminating proxy. The same-origin guard now compares the browser Origin against the forwarded origin (x-forwarded-proto/host) instead of the internal http hop, which rejected every deployed POST with 403. Mutation error toasts also stack above the modal layer, so failures inside dialogs are visible instead of silently hidden.

- Updated dependencies [[`db6650f`](https://github.com/rizom-ai/brains/commit/db6650f02557ff02d04111a240d0dd2903c0b87b)]:
  - @brains/auth-service@0.2.0-alpha.228
  - @brains/console-theme@0.2.0-alpha.228
  - @brains/utils@0.2.0-alpha.228
  - @brains/plugins@0.2.0-alpha.228

## 0.2.0-alpha.227

### Minor Changes

- [`f7b3500`](https://github.com/rizom-ai/brains/commit/f7b350042c5bbcd6c5a43016d25e95e35ea3bfed) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Separate Admin authorization from Anchor ownership. Permission roles now use only `admin`, `trusted`, and `public`; a generated auth migration converts historical role rows and persists one person-or-collective brain Anchor. Principals expose `isAnchor` independently, personal Anchors must remain active Admins, collective brains can be run by any active Admin, and last-active-Admin protection stays atomic. Propagate both facets through authenticated and configured A2A, evaluation, chat, Discord, MCP, CLI, web-chat, action, tool, confirmation, and model-instruction contexts.

  Finish the standalone Admin console target model with an Anchor ownership card, Admin/Anchor member facets, profile and optional peer-brain sections, responsive roster/detail layouts, typed Anchor mutations, and a console-local TanStack Query cache with targeted mutation invalidation.

- [`7d18545`](https://github.com/rizom-ai/brains/commit/7d18545696fc5dd3908107cbeecc9bfdc2f17655) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Declare Anchor profile flavor in brain configuration, project person/team/organization into auth runtime ownership, remove runtime Anchor mutations, and resolve Admin-console names and CMS links from profile entities.

- [`5c1bed1`](https://github.com/rizom-ai/brains/commit/5c1bed1134f92701f4ead9b25a6f432cd208ac29) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Introduce stable person subjects for auth users and normalized canonical identity claims with independent assertion and verification evidence. Align auth persistence with generated Drizzle Kit migrations and a release-gated, row-preserving bridge for pre-Drizzle databases. Add access-neutral links between local people and independent external peer brains, including atomic peer-first invitations and existing-account linking, without inherited roles, identity claims, or attribution. Because the former representation model never shipped outside the feature branch, replace it through a clean generated schema correction rather than a historical data-copy transform or permanent dual-read path.

  Replace the unreleased My agents and representation-consent flow with the permanent Overview, Members/People, Invitations, and Audit Admin sections. Show passkeys under Sign-in, verified human-facing email and Discord under Connected channels, and optional external peers as a separate account facet. Keep hosted members without peers profileless, retain CMS ownership of the Anchor profile, omit internal IDs and generic Advanced identity tooling, expose actor-attributed audit events through an Admin-only endpoint and plain-language viewer, and bridge approved directory peers into the Admin invitation flow. Keep the monitoring dashboard free of management UI and expose Admin through route-derived console navigation and the Admin-gated command palette.

  Harden the internet-facing OAuth flow by rejecting suspended-user sessions at both authorization endpoints, returning MCP bearer claims plus the active principal from one JWT verification, requiring client-bound revocation, applying per-caller and runtime-wide bounds to open dynamic registration, and pruning stale unconsented clients at startup and on supervised maintenance. Deprecate ambiguous identity-resolution projection in favor of explicit resolved, denied, or unbound access results; bulk-load the Admin roster without per-user query fan-out; avoid duplicate browser-session resolution in web chat; preserve hash-only setup-delivery dedupe per recipient; centralize legacy imports, private mutation guards, safe error projection, mutation feedback, and persisted SHA-256 encodings; and retain exact private identity reconciliation without exposing canonical provider subjects.

### Patch Changes

- [`219e273`](https://github.com/rizom-ai/brains/commit/219e27392f7322ba3349c8d234e42f537d02aa6e) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Move the authenticated `/account` UI out of auth-service into a dedicated account console plugin. Keep session-derived account APIs in auth-service while giving self-service the shared console shell, climate, route-derived navigation, responsive React UI, and bundled runtime asset.

- [`f9d7705`](https://github.com/rizom-ai/brains/commit/f9d7705a23f89a99332414093903899af0293e96) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Keep the personal Anchor's display name in sync with the CMS Anchor profile. The startup projection writes a resolved profile name onto the Anchor's person and user rows (fallback names never overwrite local names), the account snapshot exposes the owning profile entity, self-service rejects display-name edits for the profile-managed Anchor, and /account shows the name read-only with an Edit-in-CMS link.

- [`b34aaa8`](https://github.com/rizom-ai/brains/commit/b34aaa8abb3dc65baf39c7c887185584e38dec74) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Bind targeted passkey setup links to an Admin-confirmed email or Discord claim. Successful claim now verifies the delivered channel, activates the invited user, consumes the setup token, and records redacted audit provenance while rejecting mismatched, suspended, undelivered, expired, or replayed claims. A targeted setup link also refuses to start while another active account is signed in, preventing invitation setup from replacing an existing Anchor or Admin browser session.

- [`ac0a860`](https://github.com/rizom-ai/brains/commit/ac0a86019965195895ac801f5d89599722062b7a) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Fold the account console into the admin package as a second plugin and browser bundle. Admin and account are two surfaces over the same people domain, so they now share one package, the detail-layout primitives, and one stylesheet, while keeping separate plugin registrations, admission levels, routes, and JS bundles — a non-admin browser still never downloads the admin SPA.

- [`fa8e4eb`](https://github.com/rizom-ai/brains/commit/fa8e4eb3a237aaec54eeeb815f68e792d3a1715b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Persist exact interface grants and Anchor bindings in private auth runtime storage, seed declarations only on first initialization, make connected accounts authoritative, keep the no-login channel allowlist out of the person-centered Admin console, and provide explicit access-only CLI recovery.

- [`d48cf69`](https://github.com/rizom-ai/brains/commit/d48cf69098a6ef7715e79784775b16e33d8f89bb) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Filter the console surface strip by the caller's permission level so a Trusted user no longer sees an Admin-only door. `deriveConsoleSurfaces` now takes the caller's level and omits surfaces above it (failing closed to public-only when unavailable), and every console surface (Dashboard, Chat, CMS, Admin) passes its resolved level. Authenticated non-Admins who reach `/admin` directly are redirected to their own `/account` surface instead of a bare, unstyled denial.

- [`68677b3`](https://github.com/rizom-ai/brains/commit/68677b379a7071b2ff65ab5772448e5939e218a9) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Disable impossible personal-Anchor and last-Admin role or suspension actions, restrict suspended accounts to reactivation or audited permanent deletion, and distinguish current brain hosting from optional external peer brains. Version the Admin browser bundle per runtime start so a deployment cannot reuse stale mutation controls.

- [`f9d7705`](https://github.com/rizom-ai/brains/commit/f9d7705a23f89a99332414093903899af0293e96) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Show retained verified contact details to the account owner and authorized Admins while keeping cross-person access behind the Admin API.

- [`4a21f27`](https://github.com/rizom-ai/brains/commit/4a21f276662a5d6891c87ff095974975fdaa0a56) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Allow active Trusted users to use browser chat at their exact permission level across messages, confirmations, actions, attachments, uploads, jobs, and session operations. Reject authenticated non-Admins at the `/admin` server boundary before rendering the administration application.

- Updated dependencies [[`219e273`](https://github.com/rizom-ai/brains/commit/219e27392f7322ba3349c8d234e42f537d02aa6e), [`81d84ef`](https://github.com/rizom-ai/brains/commit/81d84ef5675db3099f2db5ed13e6a4e81d3b7d4f), [`500a6dc`](https://github.com/rizom-ai/brains/commit/500a6dc284a590e1e9bb6af9fa0995332eeb8c58), [`f7b3500`](https://github.com/rizom-ai/brains/commit/f7b350042c5bbcd6c5a43016d25e95e35ea3bfed), [`f9d7705`](https://github.com/rizom-ai/brains/commit/f9d7705a23f89a99332414093903899af0293e96), [`c0ab44b`](https://github.com/rizom-ai/brains/commit/c0ab44b35c481d053fafdf6c802141f365487aa5), [`500a6dc`](https://github.com/rizom-ai/brains/commit/500a6dc284a590e1e9bb6af9fa0995332eeb8c58), [`8176ef0`](https://github.com/rizom-ai/brains/commit/8176ef0c77d77bf753b1d0a8b0464105f713a232), [`b34aaa8`](https://github.com/rizom-ai/brains/commit/b34aaa8abb3dc65baf39c7c887185584e38dec74), [`7d18545`](https://github.com/rizom-ai/brains/commit/7d18545696fc5dd3908107cbeecc9bfdc2f17655), [`0265d69`](https://github.com/rizom-ai/brains/commit/0265d69c4c69d3331a029ddfe951002c2861d221), [`fa8e4eb`](https://github.com/rizom-ai/brains/commit/fa8e4eb3a237aaec54eeeb815f68e792d3a1715b), [`d48cf69`](https://github.com/rizom-ai/brains/commit/d48cf69098a6ef7715e79784775b16e33d8f89bb), [`5c1bed1`](https://github.com/rizom-ai/brains/commit/5c1bed1134f92701f4ead9b25a6f432cd208ac29), [`20ac901`](https://github.com/rizom-ai/brains/commit/20ac901e319ef62b38bb291de8d026b9d8ae51d7), [`f9d7705`](https://github.com/rizom-ai/brains/commit/f9d7705a23f89a99332414093903899af0293e96), [`85d2336`](https://github.com/rizom-ai/brains/commit/85d23364f686a176fff606c0ff90907c2f9b3cb3)]:
  - @brains/auth-service@0.2.0-alpha.227
  - @brains/console-theme@0.2.0-alpha.227
  - @brains/plugins@0.2.0-alpha.227
  - @brains/utils@0.2.0-alpha.227
