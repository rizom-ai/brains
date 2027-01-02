# @brains/auth-service

## 0.2.0-alpha.1360

### Patch Changes

- [#2243](https://github.com/rizom-ai/brains/pull/2243) [`84dc45a`](https://github.com/rizom-ai/brains/commit/84dc45a6e9d3d7c903649a8745cd14e3b35bcf2a) Thanks [@yeehaa123](https://github.com/yeehaa123)! - One id with a stray percent sign, such as `did:web:100%.example`, no longer closes **People** and **Invitations**. An admin could link a brain under such an id, and from then on both pages failed to open, with the button to unlink it. The page now shows the id as it is written, and a new one that cannot be read is refused. The same slip is repaired elsewhere. An entry with an image at such an address opens in Studio again instead of showing "Something went wrong". A book with such a file name can be read. One such link no longer stops the conversion of a brain's links. A reference to an author whose id cannot be read takes the brain from the address of the page. A brain card with such an id is turned down instead of tried again.
- Updated dependencies [[`84dc45a`](https://github.com/rizom-ai/brains/commit/84dc45a6e9d3d7c903649a8745cd14e3b35bcf2a), [`3eb134a`](https://github.com/rizom-ai/brains/commit/3eb134adc8c57e93762b677d4a4727ec9e88e836)]:
  - @brains/contracts@0.2.0-alpha.1360
  - @brains/utils@0.2.0-alpha.1360
  - @brains/plugins@0.2.0-alpha.1360
  - @brains/notifications@0.2.0-alpha.1360
  - @brains/db@0.2.0-alpha.1360
  - @brains/console-theme@0.2.0-alpha.1360
  - @brains/brand-rizom@0.2.0-alpha.1360

## 0.2.0-alpha.1359

### Patch Changes

- Updated dependencies [[`d0357e4`](https://github.com/rizom-ai/brains/commit/d0357e44b0a4ae6d525e547ca0719bd0ef230a1f)]:
  - @brains/utils@0.2.0-alpha.1359
  - @brains/contracts@0.2.0-alpha.1359
  - @brains/db@0.2.0-alpha.1359
  - @brains/plugins@0.2.0-alpha.1359
  - @brains/notifications@0.2.0-alpha.1359
  - @brains/console-theme@0.2.0-alpha.1359
  - @brains/brand-rizom@0.2.0-alpha.1359

## 0.2.0-alpha.1358

### Patch Changes

- [#2250](https://github.com/rizom-ai/brains/pull/2250) [`0acb429`](https://github.com/rizom-ai/brains/commit/0acb4297b794e24b16e71708eb193a5c526c5060) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A few networks can no longer use up "Sign in with your brain" for everyone else. All networks together can still start 1,000 sign-ins in ten minutes and one network 30, but only 200 of the 1,000 now go to networks that started one already. The other 800 are kept for first starts, so it takes 800 networks instead of 34 to close it. Visitors behind a proxy the brain was not told about share the 200.
- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1358
  - @brains/brand-rizom@0.2.0-alpha.1358
  - @brains/console-theme@0.2.0-alpha.1358
  - @brains/contracts@0.2.0-alpha.1358
  - @brains/db@0.2.0-alpha.1358
  - @brains/utils@0.2.0-alpha.1358
  - @brains/plugins@0.2.0-alpha.1358

## 0.2.0-alpha.1357

### Patch Changes

- [#2249](https://github.com/rizom-ai/brains/pull/2249) [`c7f2f48`](https://github.com/rizom-ai/brains/commit/c7f2f489fbab21f7e23c6c9f16387dfe882c998e) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Asking to sign in with a passkey no longer stores anything. Every request used to leave a challenge in the brain's database for ten minutes, without a limit, so anybody could fill it. A challenge now carries its own end and the brain's mark, and is written down only once somebody signed in with it. There is still no limit on asking, so nobody can use it up and keep the owner out. A sign-in that was open in a browser while the brain was upgraded has to be started again.
- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1357
  - @brains/brand-rizom@0.2.0-alpha.1357
  - @brains/console-theme@0.2.0-alpha.1357
  - @brains/contracts@0.2.0-alpha.1357
  - @brains/db@0.2.0-alpha.1357
  - @brains/utils@0.2.0-alpha.1357
  - @brains/plugins@0.2.0-alpha.1357

## 0.2.0-alpha.1356

### Patch Changes

- [#2246](https://github.com/rizom-ai/brains/pull/2246) [`0524853`](https://github.com/rizom-ai/brains/commit/052485367a40a4aa8b6bed8a8e5e8e2562b0117f) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A passkey answer that is wrong in any way now counts as a failed sign-in. An answer given to another website, or one the brain could not read, used to end in "Internal Server Error" without a trace in the access log. It now gets the same answer as a wrong passkey, is counted within the same limits, and the brain's log says what was wrong with it.
- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1356
  - @brains/brand-rizom@0.2.0-alpha.1356
  - @brains/console-theme@0.2.0-alpha.1356
  - @brains/contracts@0.2.0-alpha.1356
  - @brains/db@0.2.0-alpha.1356
  - @brains/utils@0.2.0-alpha.1356
  - @brains/plugins@0.2.0-alpha.1356

## 0.2.0-alpha.1355

### Patch Changes

- [#2231](https://github.com/rizom-ai/brains/pull/2231) [`99b8af3`](https://github.com/rizom-ai/brains/commit/99b8af31848f2daeb89e97e32f8b50bde2769eb3) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A copied refresh token no longer keeps a stranger connected. When a refresh token or an authorization code is used a second time, two parties hold it. The brain refused the second use but left the connection open to whoever came first. Now the whole connection ends, with every token issued under it, and the app has to be connected again. An app whose answer was lost on the way may ask again within a minute and gets the same new token, so a broken line or a restart of the brain does not disconnect it. The same now holds for an app that refreshes several times at once: each request gets an answer, where all but one used to be refused.
- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1355
  - @brains/brand-rizom@0.2.0-alpha.1355
  - @brains/console-theme@0.2.0-alpha.1355
  - @brains/contracts@0.2.0-alpha.1355
  - @brains/db@0.2.0-alpha.1355
  - @brains/utils@0.2.0-alpha.1355
  - @brains/plugins@0.2.0-alpha.1355

## 0.2.0-alpha.1354

### Patch Changes

- [#2237](https://github.com/rizom-ai/brains/pull/2237) [`72338be`](https://github.com/rizom-ai/brains/commit/72338bef691707579761359cfc6734948624205f) Thanks [@yeehaa123](https://github.com/yeehaa123)! - **Confirm delivered** stays on an invitation after the brain restarts. When you invite someone by hand and pass the link on yourself, they can register only once you confirm it. A restart or a deploy in between took the button away, and the person was told that the link was not confirmed. The brain now reads the waiting delivery from its database, so the button is there until you use it, cancel the invitation or make a new link.
- Updated dependencies [[`72338be`](https://github.com/rizom-ai/brains/commit/72338bef691707579761359cfc6734948624205f)]:
  - @brains/contracts@0.2.0-alpha.1354
  - @brains/notifications@0.2.0-alpha.1354
  - @brains/plugins@0.2.0-alpha.1354
  - @brains/brand-rizom@0.2.0-alpha.1354
  - @brains/console-theme@0.2.0-alpha.1354
  - @brains/db@0.2.0-alpha.1354
  - @brains/utils@0.2.0-alpha.1354

## 0.2.0-alpha.1353

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1353
  - @brains/brand-rizom@0.2.0-alpha.1353
  - @brains/console-theme@0.2.0-alpha.1353
  - @brains/contracts@0.2.0-alpha.1353
  - @brains/db@0.2.0-alpha.1353
  - @brains/utils@0.2.0-alpha.1353
  - @brains/plugins@0.2.0-alpha.1353

## 0.2.0-alpha.1352

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.1352
  - @brains/notifications@0.2.0-alpha.1352
  - @brains/brand-rizom@0.2.0-alpha.1352
  - @brains/console-theme@0.2.0-alpha.1352
  - @brains/contracts@0.2.0-alpha.1352
  - @brains/db@0.2.0-alpha.1352
  - @brains/utils@0.2.0-alpha.1352

## 0.2.0-alpha.1351

### Patch Changes

- Updated dependencies [[`2f11df6`](https://github.com/rizom-ai/brains/commit/2f11df663d3e2375f3be36b238586861265da8a4)]:
  - @brains/plugins@0.2.0-alpha.1351
  - @brains/notifications@0.2.0-alpha.1351
  - @brains/brand-rizom@0.2.0-alpha.1351
  - @brains/console-theme@0.2.0-alpha.1351
  - @brains/contracts@0.2.0-alpha.1351
  - @brains/db@0.2.0-alpha.1351
  - @brains/utils@0.2.0-alpha.1351

## 0.2.0-alpha.1350

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1350
  - @brains/brand-rizom@0.2.0-alpha.1350
  - @brains/console-theme@0.2.0-alpha.1350
  - @brains/contracts@0.2.0-alpha.1350
  - @brains/db@0.2.0-alpha.1350
  - @brains/utils@0.2.0-alpha.1350
  - @brains/plugins@0.2.0-alpha.1350

## 0.2.0-alpha.1349

### Patch Changes

- Updated dependencies [[`05a29c9`](https://github.com/rizom-ai/brains/commit/05a29c96b0d9f07ed9a3c9312fd1db70e0b7c5ce)]:
  - @brains/plugins@0.2.0-alpha.1349
  - @brains/notifications@0.2.0-alpha.1349
  - @brains/brand-rizom@0.2.0-alpha.1349
  - @brains/console-theme@0.2.0-alpha.1349
  - @brains/contracts@0.2.0-alpha.1349
  - @brains/db@0.2.0-alpha.1349
  - @brains/utils@0.2.0-alpha.1349

## 0.2.0-alpha.1348

### Patch Changes

- Updated dependencies [[`c963bc7`](https://github.com/rizom-ai/brains/commit/c963bc78982b23a3fbef578cb5e3093167944dae)]:
  - @brains/plugins@0.2.0-alpha.1348
  - @brains/notifications@0.2.0-alpha.1348
  - @brains/brand-rizom@0.2.0-alpha.1348
  - @brains/console-theme@0.2.0-alpha.1348
  - @brains/contracts@0.2.0-alpha.1348
  - @brains/db@0.2.0-alpha.1348
  - @brains/utils@0.2.0-alpha.1348

## 0.2.0-alpha.1347

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1347
  - @brains/brand-rizom@0.2.0-alpha.1347
  - @brains/console-theme@0.2.0-alpha.1347
  - @brains/contracts@0.2.0-alpha.1347
  - @brains/db@0.2.0-alpha.1347
  - @brains/utils@0.2.0-alpha.1347
  - @brains/plugins@0.2.0-alpha.1347

## 0.2.0-alpha.1346

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1346
  - @brains/brand-rizom@0.2.0-alpha.1346
  - @brains/console-theme@0.2.0-alpha.1346
  - @brains/contracts@0.2.0-alpha.1346
  - @brains/db@0.2.0-alpha.1346
  - @brains/utils@0.2.0-alpha.1346
  - @brains/plugins@0.2.0-alpha.1346

## 0.2.0-alpha.1345

### Patch Changes

- Updated dependencies [[`0f62681`](https://github.com/rizom-ai/brains/commit/0f62681098b09a8f371b3fe6dffe70eb7c735926)]:
  - @brains/utils@0.2.0-alpha.1345
  - @brains/contracts@0.2.0-alpha.1345
  - @brains/db@0.2.0-alpha.1345
  - @brains/plugins@0.2.0-alpha.1345
  - @brains/notifications@0.2.0-alpha.1345
  - @brains/console-theme@0.2.0-alpha.1345
  - @brains/brand-rizom@0.2.0-alpha.1345

## 0.2.0-alpha.1344

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1344
  - @brains/brand-rizom@0.2.0-alpha.1344
  - @brains/console-theme@0.2.0-alpha.1344
  - @brains/contracts@0.2.0-alpha.1344
  - @brains/db@0.2.0-alpha.1344
  - @brains/utils@0.2.0-alpha.1344
  - @brains/plugins@0.2.0-alpha.1344

## 0.2.0-alpha.1343

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.1343
  - @brains/notifications@0.2.0-alpha.1343
  - @brains/brand-rizom@0.2.0-alpha.1343
  - @brains/console-theme@0.2.0-alpha.1343
  - @brains/contracts@0.2.0-alpha.1343
  - @brains/db@0.2.0-alpha.1343
  - @brains/utils@0.2.0-alpha.1343

## 0.2.0-alpha.1342

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1342
  - @brains/brand-rizom@0.2.0-alpha.1342
  - @brains/console-theme@0.2.0-alpha.1342
  - @brains/contracts@0.2.0-alpha.1342
  - @brains/db@0.2.0-alpha.1342
  - @brains/utils@0.2.0-alpha.1342
  - @brains/plugins@0.2.0-alpha.1342

## 0.2.0-alpha.1341

### Patch Changes

- Updated dependencies [[`482219e`](https://github.com/rizom-ai/brains/commit/482219e1f3bad73fa7ec5ff47ae2b114fcc1b358)]:
  - @brains/plugins@0.2.0-alpha.1341
  - @brains/notifications@0.2.0-alpha.1341
  - @brains/brand-rizom@0.2.0-alpha.1341
  - @brains/console-theme@0.2.0-alpha.1341
  - @brains/contracts@0.2.0-alpha.1341
  - @brains/db@0.2.0-alpha.1341
  - @brains/utils@0.2.0-alpha.1341

## 0.2.0-alpha.1340

### Patch Changes

- Updated dependencies [[`c259d59`](https://github.com/rizom-ai/brains/commit/c259d5931ae8bb263a49a8e2b05f44b4f9a593e9)]:
  - @brains/plugins@0.2.0-alpha.1340
  - @brains/notifications@0.2.0-alpha.1340
  - @brains/brand-rizom@0.2.0-alpha.1340
  - @brains/console-theme@0.2.0-alpha.1340
  - @brains/contracts@0.2.0-alpha.1340
  - @brains/db@0.2.0-alpha.1340
  - @brains/utils@0.2.0-alpha.1340

## 0.2.0-alpha.1339

### Patch Changes

- [#2215](https://github.com/rizom-ai/brains/pull/2215) [`b4c2149`](https://github.com/rizom-ai/brains/commit/b4c21496aa79251449bf9f0b50d8a3ed1ba87b72) Thanks [@yeehaa123](https://github.com/yeehaa123)! - On a brain with its own Matrix homeserver, a person who was deleted no longer comes back as the next person of the same name. Their username is never given out again. Before, the brain took the deleted person's Matrix account for the new person's: messages from the old account counted as the new person's, with their rights, and invitations meant for the new person went to the old account.

  Deleting a person now also signs their Matrix account out of every app, when `BRAIN_ENCRYPTION_KEY` is set. Element used to stay signed in.

  Where this had gone wrong already, the brain puts it right at its next start: it asks which account the person has, and records that one.

- Updated dependencies [[`b4c2149`](https://github.com/rizom-ai/brains/commit/b4c21496aa79251449bf9f0b50d8a3ed1ba87b72), [`01fa09d`](https://github.com/rizom-ai/brains/commit/01fa09da44267035417b58dcc399f27e5dc24bb5)]:
  - @brains/plugins@0.2.0-alpha.1339
  - @brains/notifications@0.2.0-alpha.1339
  - @brains/brand-rizom@0.2.0-alpha.1339
  - @brains/console-theme@0.2.0-alpha.1339
  - @brains/contracts@0.2.0-alpha.1339
  - @brains/db@0.2.0-alpha.1339
  - @brains/utils@0.2.0-alpha.1339

## 0.2.0-alpha.1338

### Patch Changes

- Updated dependencies [[`3c906d3`](https://github.com/rizom-ai/brains/commit/3c906d3552eb6341d9e3a396ee40c56e3d4f5923)]:
  - @brains/utils@0.2.0-alpha.1338
  - @brains/contracts@0.2.0-alpha.1338
  - @brains/db@0.2.0-alpha.1338
  - @brains/plugins@0.2.0-alpha.1338
  - @brains/notifications@0.2.0-alpha.1338
  - @brains/console-theme@0.2.0-alpha.1338
  - @brains/brand-rizom@0.2.0-alpha.1338

## 0.2.0-alpha.1337

### Patch Changes

- Updated dependencies [[`d6a5ff8`](https://github.com/rizom-ai/brains/commit/d6a5ff8dd772eb3ec5dd0567cc4491e17d99966c)]:
  - @brains/plugins@0.2.0-alpha.1337
  - @brains/utils@0.2.0-alpha.1337
  - @brains/contracts@0.2.0-alpha.1337
  - @brains/notifications@0.2.0-alpha.1337
  - @brains/db@0.2.0-alpha.1337
  - @brains/console-theme@0.2.0-alpha.1337
  - @brains/brand-rizom@0.2.0-alpha.1337

## 0.2.0-alpha.1336

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1336
  - @brains/brand-rizom@0.2.0-alpha.1336
  - @brains/console-theme@0.2.0-alpha.1336
  - @brains/contracts@0.2.0-alpha.1336
  - @brains/db@0.2.0-alpha.1336
  - @brains/utils@0.2.0-alpha.1336
  - @brains/plugins@0.2.0-alpha.1336

## 0.2.0-alpha.1335

### Patch Changes

- Updated dependencies [[`2d489d1`](https://github.com/rizom-ai/brains/commit/2d489d140dcf5a7e165014896bfbaff9df57c73d)]:
  - @brains/plugins@0.2.0-alpha.1335
  - @brains/notifications@0.2.0-alpha.1335
  - @brains/brand-rizom@0.2.0-alpha.1335
  - @brains/console-theme@0.2.0-alpha.1335
  - @brains/contracts@0.2.0-alpha.1335
  - @brains/db@0.2.0-alpha.1335
  - @brains/utils@0.2.0-alpha.1335

## 0.2.0-alpha.1334

### Patch Changes

- [#2202](https://github.com/rizom-ai/brains/pull/2202) [`dccbd86`](https://github.com/rizom-ai/brains/commit/dccbd86e15c220185667b51febc84030a3ab6ddf) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Failed sign-ins can no longer fill **Access activity** or the brain's database. Anyone could send wrong passkeys, or made-up returns from another brain, without end, and each one got an entry of its own. Now the first 20 failures of a day are listed (5 from one network), and the rest share one entry that says how many there were at least. After 30 failures in ten minutes from one network, or 1,000 from all of them, nothing more is written down and a wrong passkey is answered with "too many requests". A passkey that belongs to the brain always signs in, also from a network that used up its limit, and setup links keep working.

- [#2198](https://github.com/rizom-ai/brains/pull/2198) [`6919c88`](https://github.com/rizom-ai/brains/commit/6919c885131914f44b615586d0f0b46f3dfb2cda) Thanks [@yeehaa123](https://github.com/yeehaa123)! - One visitor can no longer stop everyone else from connecting an app such as Claude, signing in with another brain or using Paperstage when a brain is behind a proxy that `http.proxy` does not name. Every visitor has the proxy's address there, and these three still counted them all as one network. They now keep only the limits for everyone together, as forms and visitor questions already did: 300 new apps a minute, 1,000 started sign-ins in ten minutes, and in Paperstage 30 drawings and 30 outlines an hour within the brain's budget for visitors. Where the proxy names its visitors, as the generated deployment does, the limits for one network stay, and a home connection's IPv6 addresses now count as one network when it connects apps.
- Updated dependencies [[`2fe6fd8`](https://github.com/rizom-ai/brains/commit/2fe6fd8a0ffade0382524023be055b1325f1e768), [`6919c88`](https://github.com/rizom-ai/brains/commit/6919c885131914f44b615586d0f0b46f3dfb2cda), [`304ea7b`](https://github.com/rizom-ai/brains/commit/304ea7bedb31b8b6152d47628dcd43412e73fe1d)]:
  - @brains/contracts@0.2.0-alpha.1334
  - @brains/utils@0.2.0-alpha.1334
  - @brains/plugins@0.2.0-alpha.1334
  - @brains/notifications@0.2.0-alpha.1334
  - @brains/db@0.2.0-alpha.1334
  - @brains/console-theme@0.2.0-alpha.1334
  - @brains/brand-rizom@0.2.0-alpha.1334

## 0.2.0-alpha.1333

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.1333
  - @brains/notifications@0.2.0-alpha.1333
  - @brains/brand-rizom@0.2.0-alpha.1333
  - @brains/console-theme@0.2.0-alpha.1333
  - @brains/contracts@0.2.0-alpha.1333
  - @brains/db@0.2.0-alpha.1333
  - @brains/utils@0.2.0-alpha.1333

## 0.2.0-alpha.1332

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1332
  - @brains/brand-rizom@0.2.0-alpha.1332
  - @brains/console-theme@0.2.0-alpha.1332
  - @brains/contracts@0.2.0-alpha.1332
  - @brains/db@0.2.0-alpha.1332
  - @brains/utils@0.2.0-alpha.1332
  - @brains/plugins@0.2.0-alpha.1332

## 0.2.0-alpha.1331

### Patch Changes

- Updated dependencies [[`3d0feee`](https://github.com/rizom-ai/brains/commit/3d0feee3ccbf26c2e31f19a5a67a9159676bf253)]:
  - @brains/utils@0.2.0-alpha.1331
  - @brains/plugins@0.2.0-alpha.1331
  - @brains/contracts@0.2.0-alpha.1331
  - @brains/db@0.2.0-alpha.1331
  - @brains/notifications@0.2.0-alpha.1331
  - @brains/console-theme@0.2.0-alpha.1331
  - @brains/brand-rizom@0.2.0-alpha.1331

## 0.2.0-alpha.1330

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1330
  - @brains/brand-rizom@0.2.0-alpha.1330
  - @brains/console-theme@0.2.0-alpha.1330
  - @brains/contracts@0.2.0-alpha.1330
  - @brains/db@0.2.0-alpha.1330
  - @brains/utils@0.2.0-alpha.1330
  - @brains/plugins@0.2.0-alpha.1330

## 0.2.0-alpha.1329

### Patch Changes

- Updated dependencies [[`4d1b89d`](https://github.com/rizom-ai/brains/commit/4d1b89dcc0a89a1088b561afbb20a8554ddb71ba)]:
  - @brains/contracts@0.2.0-alpha.1329
  - @brains/plugins@0.2.0-alpha.1329
  - @brains/utils@0.2.0-alpha.1329
  - @brains/notifications@0.2.0-alpha.1329
  - @brains/db@0.2.0-alpha.1329
  - @brains/console-theme@0.2.0-alpha.1329
  - @brains/brand-rizom@0.2.0-alpha.1329

## 0.2.0-alpha.1328

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1328
  - @brains/brand-rizom@0.2.0-alpha.1328
  - @brains/console-theme@0.2.0-alpha.1328
  - @brains/contracts@0.2.0-alpha.1328
  - @brains/db@0.2.0-alpha.1328
  - @brains/utils@0.2.0-alpha.1328
  - @brains/plugins@0.2.0-alpha.1328

## 0.2.0-alpha.1327

### Patch Changes

- Updated dependencies [[`90e364f`](https://github.com/rizom-ai/brains/commit/90e364f323e6aecf3e1e1720e57646ad4d92dcb5)]:
  - @brains/utils@0.2.0-alpha.1327
  - @brains/contracts@0.2.0-alpha.1327
  - @brains/db@0.2.0-alpha.1327
  - @brains/plugins@0.2.0-alpha.1327
  - @brains/notifications@0.2.0-alpha.1327
  - @brains/console-theme@0.2.0-alpha.1327
  - @brains/brand-rizom@0.2.0-alpha.1327

## 0.2.0-alpha.1326

### Patch Changes

- Updated dependencies [[`49c0851`](https://github.com/rizom-ai/brains/commit/49c0851032ecbc048f08aa3975628b7d7dedf709)]:
  - @brains/contracts@0.2.0-alpha.1326
  - @brains/utils@0.2.0-alpha.1326
  - @brains/plugins@0.2.0-alpha.1326
  - @brains/notifications@0.2.0-alpha.1326
  - @brains/db@0.2.0-alpha.1326
  - @brains/console-theme@0.2.0-alpha.1326
  - @brains/brand-rizom@0.2.0-alpha.1326

## 0.2.0-alpha.1325

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1325
  - @brains/brand-rizom@0.2.0-alpha.1325
  - @brains/console-theme@0.2.0-alpha.1325
  - @brains/contracts@0.2.0-alpha.1325
  - @brains/db@0.2.0-alpha.1325
  - @brains/utils@0.2.0-alpha.1325
  - @brains/plugins@0.2.0-alpha.1325

## 0.2.0-alpha.1324

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.1324
  - @brains/notifications@0.2.0-alpha.1324
  - @brains/brand-rizom@0.2.0-alpha.1324
  - @brains/console-theme@0.2.0-alpha.1324
  - @brains/contracts@0.2.0-alpha.1324
  - @brains/db@0.2.0-alpha.1324
  - @brains/utils@0.2.0-alpha.1324

## 0.2.0-alpha.1323

### Patch Changes

- Updated dependencies [[`01a0985`](https://github.com/rizom-ai/brains/commit/01a0985dcca0b01918c8580e0570ee6055d5594a)]:
  - @brains/utils@0.2.0-alpha.1323
  - @brains/contracts@0.2.0-alpha.1323
  - @brains/db@0.2.0-alpha.1323
  - @brains/plugins@0.2.0-alpha.1323
  - @brains/notifications@0.2.0-alpha.1323
  - @brains/console-theme@0.2.0-alpha.1323
  - @brains/brand-rizom@0.2.0-alpha.1323

## 0.2.0-alpha.1322

### Patch Changes

- [#2179](https://github.com/rizom-ai/brains/pull/2179) [`4cacfeb`](https://github.com/rizom-ai/brains/commit/4cacfeb94af485d090f28feb1dd3defc75a1796c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - One long title or name, or one list with more rows than a page has room for, no longer closes a whole Studio page or empties a dashboard widget. The page shows the text shortened, or the first rows with a notice saying how many there are.

  People and Memory list their entries a page at a time. Entries with a long id keep their links. A person's display name can be up to 160 characters, and a longer one is refused where it is set.

- Updated dependencies [[`4cacfeb`](https://github.com/rizom-ai/brains/commit/4cacfeb94af485d090f28feb1dd3defc75a1796c)]:
  - @brains/plugins@0.2.0-alpha.1322
  - @brains/contracts@0.2.0-alpha.1322
  - @brains/notifications@0.2.0-alpha.1322
  - @brains/brand-rizom@0.2.0-alpha.1322
  - @brains/console-theme@0.2.0-alpha.1322
  - @brains/db@0.2.0-alpha.1322
  - @brains/utils@0.2.0-alpha.1322

## 0.2.0-alpha.1321

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1321
  - @brains/brand-rizom@0.2.0-alpha.1321
  - @brains/console-theme@0.2.0-alpha.1321
  - @brains/contracts@0.2.0-alpha.1321
  - @brains/db@0.2.0-alpha.1321
  - @brains/utils@0.2.0-alpha.1321
  - @brains/plugins@0.2.0-alpha.1321

## 0.2.0-alpha.1320

### Patch Changes

- Updated dependencies [[`82cabaf`](https://github.com/rizom-ai/brains/commit/82cabafa11d9e9f0a01c3d996ec31611e67d7cb3), [`2d3486f`](https://github.com/rizom-ai/brains/commit/2d3486f8caa154ed2f91c272d6cd9b0eef7be285), [`9985f8d`](https://github.com/rizom-ai/brains/commit/9985f8d4f5610d96407bcda981a32b306a8aead4), [`82cabaf`](https://github.com/rizom-ai/brains/commit/82cabafa11d9e9f0a01c3d996ec31611e67d7cb3)]:
  - @brains/contracts@0.2.0-alpha.1320
  - @brains/plugins@0.2.0-alpha.1320
  - @brains/notifications@0.2.0-alpha.1320
  - @brains/brand-rizom@0.2.0-alpha.1320
  - @brains/console-theme@0.2.0-alpha.1320
  - @brains/db@0.2.0-alpha.1320
  - @brains/utils@0.2.0-alpha.1320

## 0.2.0-alpha.1319

### Patch Changes

- [#2171](https://github.com/rizom-ai/brains/pull/2171) [`8ee9556`](https://github.com/rizom-ai/brains/commit/8ee9556d1214dbe03f315889409267e3ce098603) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The sign-in page and the pages around it (setting up a passkey, approving an app or another brain, an inactive setup link, the admins-only preview notice) now look like Studio: the same colors and typefaces, light or dark as you chose in Studio or as your system is set, and readable on a phone. The page shows the address you are signing in to. While your passkey is being asked for, the button waits and says so, and a cancelled or timed-out attempt is explained in plain words instead of a browser error. These pages no longer load fonts from Google; they request nothing from any other site.
- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1319
  - @brains/brand-rizom@0.2.0-alpha.1319
  - @brains/console-theme@0.2.0-alpha.1319
  - @brains/contracts@0.2.0-alpha.1319
  - @brains/db@0.2.0-alpha.1319
  - @brains/utils@0.2.0-alpha.1319
  - @brains/plugins@0.2.0-alpha.1319

## 0.2.0-alpha.1318

### Patch Changes

- Updated dependencies [[`e9bb7bc`](https://github.com/rizom-ai/brains/commit/e9bb7bc3214cb0cd5c1e7a18a3c9ed44ad9eb69b)]:
  - @brains/plugins@0.2.0-alpha.1318
  - @brains/notifications@0.2.0-alpha.1318
  - @brains/contracts@0.2.0-alpha.1318
  - @brains/db@0.2.0-alpha.1318
  - @brains/utils@0.2.0-alpha.1318

## 0.2.0-alpha.1317

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1317
  - @brains/contracts@0.2.0-alpha.1317
  - @brains/db@0.2.0-alpha.1317
  - @brains/utils@0.2.0-alpha.1317
  - @brains/plugins@0.2.0-alpha.1317

## 0.2.0-alpha.1316

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.1316
  - @brains/notifications@0.2.0-alpha.1316
  - @brains/contracts@0.2.0-alpha.1316
  - @brains/db@0.2.0-alpha.1316
  - @brains/utils@0.2.0-alpha.1316

## 0.2.0-alpha.1315

### Patch Changes

- Updated dependencies [[`b1e3b74`](https://github.com/rizom-ai/brains/commit/b1e3b74a77c1a1de39275dc2bc25e15484f551f6), [`3d41b1b`](https://github.com/rizom-ai/brains/commit/3d41b1bc4e2dfcde946fb50e47779cbd41af63f4)]:
  - @brains/utils@0.2.0-alpha.1315
  - @brains/plugins@0.2.0-alpha.1315
  - @brains/contracts@0.2.0-alpha.1315
  - @brains/db@0.2.0-alpha.1315
  - @brains/notifications@0.2.0-alpha.1315

## 0.2.0-alpha.1314

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1314
  - @brains/contracts@0.2.0-alpha.1314
  - @brains/db@0.2.0-alpha.1314
  - @brains/utils@0.2.0-alpha.1314
  - @brains/plugins@0.2.0-alpha.1314

## 0.2.0-alpha.1313

### Patch Changes

- Updated dependencies [[`6d7061f`](https://github.com/rizom-ai/brains/commit/6d7061f8be7c784564d94672f662d7e24dd60f9b)]:
  - @brains/contracts@0.2.0-alpha.1313
  - @brains/utils@0.2.0-alpha.1313
  - @brains/notifications@0.2.0-alpha.1313
  - @brains/plugins@0.2.0-alpha.1313
  - @brains/db@0.2.0-alpha.1313

## 0.2.0-alpha.1312

### Patch Changes

- Updated dependencies [[`c08b41a`](https://github.com/rizom-ai/brains/commit/c08b41acf67da2205854d4dfbd6791415ec2714c)]:
  - @brains/plugins@0.2.0-alpha.1312
  - @brains/notifications@0.2.0-alpha.1312
  - @brains/contracts@0.2.0-alpha.1312
  - @brains/db@0.2.0-alpha.1312
  - @brains/utils@0.2.0-alpha.1312

## 0.2.0-alpha.1311

### Patch Changes

- Updated dependencies [[`83d1988`](https://github.com/rizom-ai/brains/commit/83d198857027cb15f0bf7c8dd5bb4e492b35c471)]:
  - @brains/contracts@0.2.0-alpha.1311
  - @brains/notifications@0.2.0-alpha.1311
  - @brains/plugins@0.2.0-alpha.1311
  - @brains/db@0.2.0-alpha.1311
  - @brains/utils@0.2.0-alpha.1311

## 0.2.0-alpha.1310

### Patch Changes

- Updated dependencies [[`4883bd5`](https://github.com/rizom-ai/brains/commit/4883bd52b121bbce395a25c53772196e601fe549)]:
  - @brains/contracts@0.2.0-alpha.1310
  - @brains/notifications@0.2.0-alpha.1310
  - @brains/plugins@0.2.0-alpha.1310
  - @brains/db@0.2.0-alpha.1310
  - @brains/utils@0.2.0-alpha.1310

## 0.2.0-alpha.1309

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1309
  - @brains/contracts@0.2.0-alpha.1309
  - @brains/db@0.2.0-alpha.1309
  - @brains/utils@0.2.0-alpha.1309
  - @brains/plugins@0.2.0-alpha.1309

## 0.2.0-alpha.1308

### Patch Changes

- Updated dependencies [[`f589503`](https://github.com/rizom-ai/brains/commit/f58950393173b1b89e565fbda95d849191b7e72a)]:
  - @brains/plugins@0.2.0-alpha.1308
  - @brains/notifications@0.2.0-alpha.1308
  - @brains/contracts@0.2.0-alpha.1308
  - @brains/db@0.2.0-alpha.1308
  - @brains/utils@0.2.0-alpha.1308

## 0.2.0-alpha.1307

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.1307
  - @brains/notifications@0.2.0-alpha.1307
  - @brains/contracts@0.2.0-alpha.1307
  - @brains/db@0.2.0-alpha.1307
  - @brains/utils@0.2.0-alpha.1307

## 0.2.0-alpha.1306

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1306
  - @brains/contracts@0.2.0-alpha.1306
  - @brains/db@0.2.0-alpha.1306
  - @brains/utils@0.2.0-alpha.1306
  - @brains/plugins@0.2.0-alpha.1306

## 0.2.0-alpha.1305

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1305
  - @brains/contracts@0.2.0-alpha.1305
  - @brains/db@0.2.0-alpha.1305
  - @brains/utils@0.2.0-alpha.1305
  - @brains/plugins@0.2.0-alpha.1305

## 0.2.0-alpha.1304

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1304
  - @brains/contracts@0.2.0-alpha.1304
  - @brains/db@0.2.0-alpha.1304
  - @brains/utils@0.2.0-alpha.1304
  - @brains/plugins@0.2.0-alpha.1304

## 0.2.0-alpha.1303

### Patch Changes

- Updated dependencies [[`cecc9e2`](https://github.com/rizom-ai/brains/commit/cecc9e25c3a6afd5a20e4f383d0a29bdbf18066a), [`c712559`](https://github.com/rizom-ai/brains/commit/c7125598aac4b58bbd33fe6da9a620a7ecb16fb1)]:
  - @brains/plugins@0.2.0-alpha.1303
  - @brains/contracts@0.2.0-alpha.1303
  - @brains/utils@0.2.0-alpha.1303
  - @brains/notifications@0.2.0-alpha.1303
  - @brains/db@0.2.0-alpha.1303

## 0.2.0-alpha.1302

### Patch Changes

- Updated dependencies [[`71cb95b`](https://github.com/rizom-ai/brains/commit/71cb95b9e2ac5a6eccc5fcea46a6cba5fcaed13b)]:
  - @brains/contracts@0.2.0-alpha.1302
  - @brains/plugins@0.2.0-alpha.1302
  - @brains/notifications@0.2.0-alpha.1302
  - @brains/db@0.2.0-alpha.1302
  - @brains/utils@0.2.0-alpha.1302

## 0.2.0-alpha.1301

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.1301
  - @brains/notifications@0.2.0-alpha.1301
  - @brains/contracts@0.2.0-alpha.1301
  - @brains/db@0.2.0-alpha.1301
  - @brains/utils@0.2.0-alpha.1301

## 0.2.0-alpha.1300

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1300
  - @brains/contracts@0.2.0-alpha.1300
  - @brains/db@0.2.0-alpha.1300
  - @brains/utils@0.2.0-alpha.1300
  - @brains/plugins@0.2.0-alpha.1300

## 0.2.0-alpha.1299

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1299
  - @brains/contracts@0.2.0-alpha.1299
  - @brains/db@0.2.0-alpha.1299
  - @brains/utils@0.2.0-alpha.1299
  - @brains/plugins@0.2.0-alpha.1299

## 0.2.0-alpha.1298

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.1298
  - @brains/notifications@0.2.0-alpha.1298
  - @brains/contracts@0.2.0-alpha.1298
  - @brains/db@0.2.0-alpha.1298
  - @brains/utils@0.2.0-alpha.1298

## 0.2.0-alpha.1297

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1297
  - @brains/contracts@0.2.0-alpha.1297
  - @brains/db@0.2.0-alpha.1297
  - @brains/utils@0.2.0-alpha.1297
  - @brains/plugins@0.2.0-alpha.1297

## 0.2.0-alpha.1296

### Patch Changes

- Updated dependencies [[`ac1949a`](https://github.com/rizom-ai/brains/commit/ac1949aa065dd8dd138d0485baf54bc1985b3dea)]:
  - @brains/contracts@0.2.0-alpha.1296
  - @brains/notifications@0.2.0-alpha.1296
  - @brains/plugins@0.2.0-alpha.1296
  - @brains/db@0.2.0-alpha.1296
  - @brains/utils@0.2.0-alpha.1296

## 0.2.0-alpha.1295

### Patch Changes

- Updated dependencies [[`27d83c9`](https://github.com/rizom-ai/brains/commit/27d83c9f14e81f38e5864837519c90fe49e968d7)]:
  - @brains/plugins@0.2.0-alpha.1295
  - @brains/notifications@0.2.0-alpha.1295
  - @brains/contracts@0.2.0-alpha.1295
  - @brains/db@0.2.0-alpha.1295
  - @brains/utils@0.2.0-alpha.1295

## 0.2.0-alpha.1294

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1294
  - @brains/contracts@0.2.0-alpha.1294
  - @brains/db@0.2.0-alpha.1294
  - @brains/utils@0.2.0-alpha.1294
  - @brains/plugins@0.2.0-alpha.1294

## 0.2.0-alpha.1293

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1293
  - @brains/contracts@0.2.0-alpha.1293
  - @brains/db@0.2.0-alpha.1293
  - @brains/utils@0.2.0-alpha.1293
  - @brains/plugins@0.2.0-alpha.1293

## 0.2.0-alpha.1292

### Patch Changes

- [#2119](https://github.com/rizom-ai/brains/pull/2119) [`1de49c2`](https://github.com/rizom-ai/brains/commit/1de49c221bbcbf3472504c9ac41b0c4e52e04164) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A brain that is killed halfway through a step picks it up without undoing or repeating it.

  - **Channel notices:** a notice that may have reached the channel is looked for there before it is posted again. When the brain cannot tell, for example because it may not read the channel's history, it does not post it twice: the notice waits in the Inbox, where you can post it.
  - **The first setup link:** a link that was mailed just before the brain was killed keeps working, next to the one the next start mails. Using one ends the other.
  - **Moving to a backup volume:** once the brain has started on the new volume, a move that was killed is finished by the next run. Before, the next run went back to the old directories, without what the brain had written since.
  - **Images and documents in Studio:** details that were saved but could not be read back are shown as saved.

- Updated dependencies [[`1de49c2`](https://github.com/rizom-ai/brains/commit/1de49c221bbcbf3472504c9ac41b0c4e52e04164)]:
  - @brains/contracts@0.2.0-alpha.1292
  - @brains/notifications@0.2.0-alpha.1292
  - @brains/plugins@0.2.0-alpha.1292
  - @brains/db@0.2.0-alpha.1292
  - @brains/utils@0.2.0-alpha.1292

## 0.2.0-alpha.1291

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1291
  - @brains/contracts@0.2.0-alpha.1291
  - @brains/db@0.2.0-alpha.1291
  - @brains/utils@0.2.0-alpha.1291
  - @brains/plugins@0.2.0-alpha.1291

## 0.2.0-alpha.1290

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1290
  - @brains/contracts@0.2.0-alpha.1290
  - @brains/db@0.2.0-alpha.1290
  - @brains/utils@0.2.0-alpha.1290
  - @brains/plugins@0.2.0-alpha.1290

## 0.2.0-alpha.1289

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1289
  - @brains/contracts@0.2.0-alpha.1289
  - @brains/db@0.2.0-alpha.1289
  - @brains/utils@0.2.0-alpha.1289
  - @brains/plugins@0.2.0-alpha.1289

## 0.2.0-alpha.1288

### Patch Changes

- Updated dependencies [[`dbef380`](https://github.com/rizom-ai/brains/commit/dbef38043d2f1704edb6b51dca06b62e3911debf)]:
  - @brains/plugins@0.2.0-alpha.1288
  - @brains/notifications@0.2.0-alpha.1288
  - @brains/contracts@0.2.0-alpha.1288
  - @brains/db@0.2.0-alpha.1288
  - @brains/utils@0.2.0-alpha.1288

## 0.2.0-alpha.1287

### Patch Changes

- Updated dependencies [[`50aa052`](https://github.com/rizom-ai/brains/commit/50aa0521376485f6407057d279c0eb9193195f6c)]:
  - @brains/plugins@0.2.0-alpha.1287
  - @brains/notifications@0.2.0-alpha.1287
  - @brains/contracts@0.2.0-alpha.1287
  - @brains/db@0.2.0-alpha.1287
  - @brains/utils@0.2.0-alpha.1287

## 0.2.0-alpha.1286

### Patch Changes

- [#2111](https://github.com/rizom-ai/brains/pull/2111) [`f29a741`](https://github.com/rizom-ai/brains/commit/f29a7418faeeb6432aee7c9c6981dfc8a4781799) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Signing in, inviting and revoking hold when two things happen at once or one of them fails.

  - An invitation you resend or cancel while the brain marks it as expired keeps the new link, or stays cancelled.
  - Cancelling an invitation no longer suspends someone who already came in through another setup link.
  - Resending an invitation closes the delivery it replaces in the history.
  - When you invited someone through an external peer and their link ran out, inviting the same peer again gives them a new link.
  - Revoking a passkey ends its sessions and connections in the same step. If that fails nothing is revoked, and you can try again.
  - Suspending someone, or giving them another role, ends their sessions in the same step. If that fails nothing changes, and you can try again.
  - A passkey is stored only when the setup it belongs to completes, so a setup that fails can be tried again on the same device.
  - An app that ends its connection with an older refresh token now ends the connection, also when the token was renewed since.
  - After a failed sign-in service call, interrupted invitations are sent again without a restart.

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.1286
  - @brains/notifications@0.2.0-alpha.1286
  - @brains/contracts@0.2.0-alpha.1286
  - @brains/db@0.2.0-alpha.1286
  - @brains/utils@0.2.0-alpha.1286

## 0.2.0-alpha.1285

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1285
  - @brains/contracts@0.2.0-alpha.1285
  - @brains/db@0.2.0-alpha.1285
  - @brains/utils@0.2.0-alpha.1285
  - @brains/plugins@0.2.0-alpha.1285

## 0.2.0-alpha.1284

### Patch Changes

- Updated dependencies [[`c501c01`](https://github.com/rizom-ai/brains/commit/c501c01f3e7bed44797a0ea54e23b144a3a2fafb)]:
  - @brains/utils@0.2.0-alpha.1284
  - @brains/contracts@0.2.0-alpha.1284
  - @brains/db@0.2.0-alpha.1284
  - @brains/plugins@0.2.0-alpha.1284
  - @brains/notifications@0.2.0-alpha.1284

## 0.2.0-alpha.1283

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.1283
  - @brains/notifications@0.2.0-alpha.1283
  - @brains/contracts@0.2.0-alpha.1283
  - @brains/db@0.2.0-alpha.1283
  - @brains/utils@0.2.0-alpha.1283

## 0.2.0-alpha.1282

### Patch Changes

- Updated dependencies [[`d3f2822`](https://github.com/rizom-ai/brains/commit/d3f2822882a16960deb769309fd81e555c1fe812)]:
  - @brains/contracts@0.2.0-alpha.1282
  - @brains/notifications@0.2.0-alpha.1282
  - @brains/plugins@0.2.0-alpha.1282
  - @brains/db@0.2.0-alpha.1282
  - @brains/utils@0.2.0-alpha.1282

## 0.2.0-alpha.1281

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1281
  - @brains/contracts@0.2.0-alpha.1281
  - @brains/db@0.2.0-alpha.1281
  - @brains/utils@0.2.0-alpha.1281
  - @brains/plugins@0.2.0-alpha.1281

## 0.2.0-alpha.1280

### Patch Changes

- Updated dependencies [[`dae4710`](https://github.com/rizom-ai/brains/commit/dae47107f43bea8127ea9c5a7cdfe7059edc0d8c)]:
  - @brains/contracts@0.2.0-alpha.1280
  - @brains/notifications@0.2.0-alpha.1280
  - @brains/plugins@0.2.0-alpha.1280
  - @brains/db@0.2.0-alpha.1280
  - @brains/utils@0.2.0-alpha.1280

## 0.2.0-alpha.1279

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.1279
  - @brains/notifications@0.2.0-alpha.1279
  - @brains/contracts@0.2.0-alpha.1279
  - @brains/db@0.2.0-alpha.1279
  - @brains/utils@0.2.0-alpha.1279

## 0.2.0-alpha.1278

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1278
  - @brains/contracts@0.2.0-alpha.1278
  - @brains/db@0.2.0-alpha.1278
  - @brains/utils@0.2.0-alpha.1278
  - @brains/plugins@0.2.0-alpha.1278

## 0.2.0-alpha.1277

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1277
  - @brains/contracts@0.2.0-alpha.1277
  - @brains/db@0.2.0-alpha.1277
  - @brains/utils@0.2.0-alpha.1277
  - @brains/plugins@0.2.0-alpha.1277

## 0.2.0-alpha.1276

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1276
  - @brains/contracts@0.2.0-alpha.1276
  - @brains/db@0.2.0-alpha.1276
  - @brains/utils@0.2.0-alpha.1276
  - @brains/plugins@0.2.0-alpha.1276

## 0.2.0-alpha.1275

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.1275
  - @brains/notifications@0.2.0-alpha.1275
  - @brains/contracts@0.2.0-alpha.1275
  - @brains/db@0.2.0-alpha.1275
  - @brains/utils@0.2.0-alpha.1275

## 0.2.0-alpha.1274

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1274
  - @brains/contracts@0.2.0-alpha.1274
  - @brains/db@0.2.0-alpha.1274
  - @brains/utils@0.2.0-alpha.1274
  - @brains/plugins@0.2.0-alpha.1274

## 0.2.0-alpha.1273

### Patch Changes

- Updated dependencies [[`01914a6`](https://github.com/rizom-ai/brains/commit/01914a6b14396b94c8421a632471cc5c2414d741)]:
  - @brains/contracts@0.2.0-alpha.1273
  - @brains/notifications@0.2.0-alpha.1273
  - @brains/plugins@0.2.0-alpha.1273
  - @brains/db@0.2.0-alpha.1273
  - @brains/utils@0.2.0-alpha.1273

## 0.2.0-alpha.1272

### Patch Changes

- Updated dependencies [[`3238f9e`](https://github.com/rizom-ai/brains/commit/3238f9ea8195218d8c68476f7a409e9edd0ae918)]:
  - @brains/db@0.2.0-alpha.1272
  - @brains/plugins@0.2.0-alpha.1272
  - @brains/notifications@0.2.0-alpha.1272
  - @brains/contracts@0.2.0-alpha.1272
  - @brains/utils@0.2.0-alpha.1272

## 0.2.0-alpha.1271

### Patch Changes

- Updated dependencies [[`5fab596`](https://github.com/rizom-ai/brains/commit/5fab596504979290360ac4f17f8cc21118beea8a), [`38fb9c8`](https://github.com/rizom-ai/brains/commit/38fb9c871d0f5462c6da10dfaee828c4bce47cb3)]:
  - @brains/contracts@0.2.0-alpha.1271
  - @brains/utils@0.2.0-alpha.1271
  - @brains/notifications@0.2.0-alpha.1271
  - @brains/plugins@0.2.0-alpha.1271
  - @brains/db@0.2.0-alpha.1271

## 0.2.0-alpha.1270

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.1270
  - @brains/notifications@0.2.0-alpha.1270
  - @brains/contracts@0.2.0-alpha.1270
  - @brains/db@0.2.0-alpha.1270
  - @brains/utils@0.2.0-alpha.1270

## 0.2.0-alpha.1269

### Patch Changes

- Updated dependencies [[`3774451`](https://github.com/rizom-ai/brains/commit/3774451027fc8cabd3566fc2e4bb388d7865a04a), [`2ead0d0`](https://github.com/rizom-ai/brains/commit/2ead0d024242effe14bad40ce68f3263f81f5b20)]:
  - @brains/plugins@0.2.0-alpha.1269
  - @brains/contracts@0.2.0-alpha.1269
  - @brains/notifications@0.2.0-alpha.1269
  - @brains/db@0.2.0-alpha.1269
  - @brains/utils@0.2.0-alpha.1269

## 0.2.0-alpha.1268

### Patch Changes

- Updated dependencies [[`1930b86`](https://github.com/rizom-ai/brains/commit/1930b868b0775ad18ef17321408e0c6e026b34d0)]:
  - @brains/contracts@0.2.0-alpha.1268
  - @brains/notifications@0.2.0-alpha.1268
  - @brains/plugins@0.2.0-alpha.1268
  - @brains/db@0.2.0-alpha.1268
  - @brains/utils@0.2.0-alpha.1268

## 0.2.0-alpha.1267

### Patch Changes

- Updated dependencies [[`8c5c688`](https://github.com/rizom-ai/brains/commit/8c5c688a2675fb5bdc134175da030e0e088126f9)]:
  - @brains/plugins@0.2.0-alpha.1267
  - @brains/notifications@0.2.0-alpha.1267
  - @brains/contracts@0.2.0-alpha.1267
  - @brains/db@0.2.0-alpha.1267
  - @brains/utils@0.2.0-alpha.1267

## 0.2.0-alpha.1266

### Patch Changes

- Updated dependencies [[`48feaed`](https://github.com/rizom-ai/brains/commit/48feaed2260a46a3cda68e48af26f0d0cb110226)]:
  - @brains/contracts@0.2.0-alpha.1266
  - @brains/utils@0.2.0-alpha.1266
  - @brains/notifications@0.2.0-alpha.1266
  - @brains/plugins@0.2.0-alpha.1266
  - @brains/db@0.2.0-alpha.1266

## 0.2.0-alpha.1265

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1265
  - @brains/contracts@0.2.0-alpha.1265
  - @brains/db@0.2.0-alpha.1265
  - @brains/utils@0.2.0-alpha.1265
  - @brains/plugins@0.2.0-alpha.1265

## 0.2.0-alpha.1264

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1264
  - @brains/contracts@0.2.0-alpha.1264
  - @brains/db@0.2.0-alpha.1264
  - @brains/utils@0.2.0-alpha.1264
  - @brains/plugins@0.2.0-alpha.1264

## 0.2.0-alpha.1263

### Patch Changes

- Updated dependencies [[`a9d90a1`](https://github.com/rizom-ai/brains/commit/a9d90a165e2febf39c750ad97b3cfa6ed11b0fb6)]:
  - @brains/plugins@0.2.0-alpha.1263
  - @brains/notifications@0.2.0-alpha.1263
  - @brains/contracts@0.2.0-alpha.1263
  - @brains/db@0.2.0-alpha.1263
  - @brains/utils@0.2.0-alpha.1263

## 0.2.0-alpha.1262

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1262
  - @brains/contracts@0.2.0-alpha.1262
  - @brains/db@0.2.0-alpha.1262
  - @brains/utils@0.2.0-alpha.1262
  - @brains/plugins@0.2.0-alpha.1262

## 0.2.0-alpha.1261

### Patch Changes

- Updated dependencies [[`6337b44`](https://github.com/rizom-ai/brains/commit/6337b441292c78843f4bbf587b24e483fbd5178c)]:
  - @brains/utils@0.2.0-alpha.1261
  - @brains/contracts@0.2.0-alpha.1261
  - @brains/db@0.2.0-alpha.1261
  - @brains/plugins@0.2.0-alpha.1261
  - @brains/notifications@0.2.0-alpha.1261

## 0.2.0-alpha.1260

### Patch Changes

- Updated dependencies [[`d14bce9`](https://github.com/rizom-ai/brains/commit/d14bce93719f3e032adcbcb28f54f85411e233ae), [`78f02d9`](https://github.com/rizom-ai/brains/commit/78f02d910c3954a86c50db53ce26827e46d58dcb), [`cfeac43`](https://github.com/rizom-ai/brains/commit/cfeac436d4cf4c4d0f76afa8deccc2a80ddd81c8)]:
  - @brains/plugins@0.2.0-alpha.1260
  - @brains/contracts@0.2.0-alpha.1260
  - @brains/notifications@0.2.0-alpha.1260
  - @brains/db@0.2.0-alpha.1260
  - @brains/utils@0.2.0-alpha.1260

## 0.2.0-alpha.1259

### Patch Changes

- Updated dependencies [[`d672f95`](https://github.com/rizom-ai/brains/commit/d672f9591f5e48231b3bd74950600e0b6268a5b2)]:
  - @brains/plugins@0.2.0-alpha.1259
  - @brains/notifications@0.2.0-alpha.1259
  - @brains/contracts@0.2.0-alpha.1259
  - @brains/db@0.2.0-alpha.1259
  - @brains/utils@0.2.0-alpha.1259

## 0.2.0-alpha.1258

### Patch Changes

- Updated dependencies [[`82ccb25`](https://github.com/rizom-ai/brains/commit/82ccb255cbac10e6e554c8e58832b8de7c9be931)]:
  - @brains/plugins@0.2.0-alpha.1258
  - @brains/notifications@0.2.0-alpha.1258
  - @brains/contracts@0.2.0-alpha.1258
  - @brains/db@0.2.0-alpha.1258
  - @brains/utils@0.2.0-alpha.1258

## 0.2.0-alpha.1257

### Patch Changes

- Updated dependencies [[`243a4e0`](https://github.com/rizom-ai/brains/commit/243a4e0a2648ded52e107c97d03df4512b2b5a13)]:
  - @brains/contracts@0.2.0-alpha.1257
  - @brains/notifications@0.2.0-alpha.1257
  - @brains/plugins@0.2.0-alpha.1257
  - @brains/db@0.2.0-alpha.1257
  - @brains/utils@0.2.0-alpha.1257

## 0.2.0-alpha.1256

### Patch Changes

- Updated dependencies [[`890bbc4`](https://github.com/rizom-ai/brains/commit/890bbc4674e11f782c2632c051ac1e432201db68)]:
  - @brains/plugins@0.2.0-alpha.1256
  - @brains/notifications@0.2.0-alpha.1256
  - @brains/contracts@0.2.0-alpha.1256
  - @brains/db@0.2.0-alpha.1256
  - @brains/utils@0.2.0-alpha.1256

## 0.2.0-alpha.1255

### Patch Changes

- Updated dependencies [[`5b8dabe`](https://github.com/rizom-ai/brains/commit/5b8dabe3a5e315aca44851cdef7e030f232466d1)]:
  - @brains/plugins@0.2.0-alpha.1255
  - @brains/notifications@0.2.0-alpha.1255
  - @brains/contracts@0.2.0-alpha.1255
  - @brains/db@0.2.0-alpha.1255
  - @brains/utils@0.2.0-alpha.1255

## 0.2.0-alpha.1254

### Patch Changes

- Updated dependencies [[`73cd91a`](https://github.com/rizom-ai/brains/commit/73cd91a4e108e1e8e2c5cff5a6dee1029e7a0713)]:
  - @brains/plugins@0.2.0-alpha.1254
  - @brains/notifications@0.2.0-alpha.1254
  - @brains/contracts@0.2.0-alpha.1254
  - @brains/db@0.2.0-alpha.1254
  - @brains/utils@0.2.0-alpha.1254

## 0.2.0-alpha.1253

### Patch Changes

- Updated dependencies [[`d841daf`](https://github.com/rizom-ai/brains/commit/d841dafd75d5d2fbb69c5abb770778531a271277)]:
  - @brains/plugins@0.2.0-alpha.1253
  - @brains/contracts@0.2.0-alpha.1253
  - @brains/notifications@0.2.0-alpha.1253
  - @brains/db@0.2.0-alpha.1253
  - @brains/utils@0.2.0-alpha.1253

## 0.2.0-alpha.1252

### Patch Changes

- Updated dependencies [[`bbf7281`](https://github.com/rizom-ai/brains/commit/bbf7281984406392616e5fc58bf056e32e05ef43)]:
  - @brains/plugins@0.2.0-alpha.1252
  - @brains/notifications@0.2.0-alpha.1252
  - @brains/contracts@0.2.0-alpha.1252
  - @brains/db@0.2.0-alpha.1252
  - @brains/utils@0.2.0-alpha.1252

## 0.2.0-alpha.1251

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1251
  - @brains/contracts@0.2.0-alpha.1251
  - @brains/db@0.2.0-alpha.1251
  - @brains/utils@0.2.0-alpha.1251
  - @brains/plugins@0.2.0-alpha.1251

## 0.2.0-alpha.1250

### Patch Changes

- Updated dependencies [[`2b6b5e0`](https://github.com/rizom-ai/brains/commit/2b6b5e022d4f2d47862c78a1b19f5dee095f3540)]:
  - @brains/plugins@0.2.0-alpha.1250
  - @brains/contracts@0.2.0-alpha.1250
  - @brains/notifications@0.2.0-alpha.1250
  - @brains/db@0.2.0-alpha.1250
  - @brains/utils@0.2.0-alpha.1250

## 0.2.0-alpha.1249

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.1249
  - @brains/contracts@0.2.0-alpha.1249
  - @brains/notifications@0.2.0-alpha.1249
  - @brains/db@0.2.0-alpha.1249
  - @brains/utils@0.2.0-alpha.1249

## 0.2.0-alpha.1248

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.1248
  - @brains/notifications@0.2.0-alpha.1248
  - @brains/contracts@0.2.0-alpha.1248
  - @brains/db@0.2.0-alpha.1248
  - @brains/utils@0.2.0-alpha.1248

## 0.2.0-alpha.1247

### Patch Changes

- Updated dependencies [[`07fa07c`](https://github.com/rizom-ai/brains/commit/07fa07c8fe2fc192b3ec9cfd7829cd73d66f71be)]:
  - @brains/notifications@0.2.0-alpha.1247
  - @brains/contracts@0.2.0-alpha.1247
  - @brains/db@0.2.0-alpha.1247
  - @brains/utils@0.2.0-alpha.1247
  - @brains/plugins@0.2.0-alpha.1247

## 0.2.0-alpha.1246

### Patch Changes

- Updated dependencies [[`1a97837`](https://github.com/rizom-ai/brains/commit/1a97837a0b77c861bd998974f5cbdd6bc3d157c3)]:
  - @brains/plugins@0.2.0-alpha.1246
  - @brains/contracts@0.2.0-alpha.1246
  - @brains/notifications@0.2.0-alpha.1246
  - @brains/db@0.2.0-alpha.1246
  - @brains/utils@0.2.0-alpha.1246

## 0.2.0-alpha.1245

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1245
  - @brains/contracts@0.2.0-alpha.1245
  - @brains/db@0.2.0-alpha.1245
  - @brains/utils@0.2.0-alpha.1245
  - @brains/plugins@0.2.0-alpha.1245

## 0.2.0-alpha.1244

### Patch Changes

- Updated dependencies [[`a305067`](https://github.com/rizom-ai/brains/commit/a3050675012185e7a9f93b1a8400903337c80a33)]:
  - @brains/plugins@0.2.0-alpha.1244
  - @brains/utils@0.2.0-alpha.1244
  - @brains/notifications@0.2.0-alpha.1244
  - @brains/contracts@0.2.0-alpha.1244
  - @brains/db@0.2.0-alpha.1244

## 0.2.0-alpha.1243

### Patch Changes

- Updated dependencies [[`d58bc91`](https://github.com/rizom-ai/brains/commit/d58bc917c35e4209d5b169c1db952b72bb503fc3)]:
  - @brains/plugins@0.2.0-alpha.1243
  - @brains/notifications@0.2.0-alpha.1243
  - @brains/contracts@0.2.0-alpha.1243
  - @brains/db@0.2.0-alpha.1243
  - @brains/utils@0.2.0-alpha.1243

## 0.2.0-alpha.1242

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1242
  - @brains/contracts@0.2.0-alpha.1242
  - @brains/db@0.2.0-alpha.1242
  - @brains/utils@0.2.0-alpha.1242
  - @brains/plugins@0.2.0-alpha.1242

## 0.2.0-alpha.1241

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1241
  - @brains/contracts@0.2.0-alpha.1241
  - @brains/db@0.2.0-alpha.1241
  - @brains/utils@0.2.0-alpha.1241
  - @brains/plugins@0.2.0-alpha.1241

## 0.2.0-alpha.1240

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1240
  - @brains/contracts@0.2.0-alpha.1240
  - @brains/db@0.2.0-alpha.1240
  - @brains/utils@0.2.0-alpha.1240
  - @brains/plugins@0.2.0-alpha.1240

## 0.2.0-alpha.1239

### Patch Changes

- Updated dependencies [[`cbd4d5a`](https://github.com/rizom-ai/brains/commit/cbd4d5a0952fe53e34b12e1fac46843106495f4f)]:
  - @brains/utils@0.2.0-alpha.1239
  - @brains/plugins@0.2.0-alpha.1239
  - @brains/contracts@0.2.0-alpha.1239
  - @brains/db@0.2.0-alpha.1239
  - @brains/notifications@0.2.0-alpha.1239

## 0.2.0-alpha.1238

### Patch Changes

- Updated dependencies [[`3d25131`](https://github.com/rizom-ai/brains/commit/3d25131b83074cf4707c304b8d4b7e68870234a3)]:
  - @brains/utils@0.2.0-alpha.1238
  - @brains/contracts@0.2.0-alpha.1238
  - @brains/db@0.2.0-alpha.1238
  - @brains/plugins@0.2.0-alpha.1238
  - @brains/notifications@0.2.0-alpha.1238

## 0.2.0-alpha.1237

### Patch Changes

- Updated dependencies [[`a150aa4`](https://github.com/rizom-ai/brains/commit/a150aa4a29a3b76193ad691e29ea8d5b99a8e348)]:
  - @brains/contracts@0.2.0-alpha.1237
  - @brains/plugins@0.2.0-alpha.1237
  - @brains/notifications@0.2.0-alpha.1237
  - @brains/db@0.2.0-alpha.1237
  - @brains/utils@0.2.0-alpha.1237

## 0.2.0-alpha.1236

### Patch Changes

- [#2007](https://github.com/rizom-ai/brains/pull/2007) [`2829515`](https://github.com/rizom-ai/brains/commit/28295157a88cf9bc45b573cc91cfe77361b8f36e) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `brain auth new-setup-link` prints a new first setup link and ends the one before it, also when that one was sent by mail. Before, a mistyped `MAIL_TO` locked the owner of a new brain out for up to 24 hours: the emailed link was protected and nothing in the log said it existed. The command runs only on the machine the brain runs on. While nobody can sign in, the log now says at each start that the link went by mail and names this command, never the link itself. That link keeps working through restarts and redeploys for as long as it is valid: until it is used or expires, the brain sends and logs no other.
- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1236
  - @brains/contracts@0.2.0-alpha.1236
  - @brains/db@0.2.0-alpha.1236
  - @brains/utils@0.2.0-alpha.1236
  - @brains/plugins@0.2.0-alpha.1236

## 0.2.0-alpha.1235

### Patch Changes

- Updated dependencies [[`2897cec`](https://github.com/rizom-ai/brains/commit/2897cec266fa6c849ebbbf5cd258bac26e6cd799)]:
  - @brains/contracts@0.2.0-alpha.1235
  - @brains/plugins@0.2.0-alpha.1235
  - @brains/notifications@0.2.0-alpha.1235
  - @brains/db@0.2.0-alpha.1235
  - @brains/utils@0.2.0-alpha.1235

## 0.2.0-alpha.1234

### Patch Changes

- [#1998](https://github.com/rizom-ai/brains/pull/1998) [`b48df82`](https://github.com/rizom-ai/brains/commit/b48df82edbcb525645473d64eca279cda35b1c7a) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Ending a connection now ends the access token its client already holds. Before, a Claude or other MCP client kept working for up to 15 minutes after "revoke all sessions", after the person removed a linked brain, and after its own connection was revoked, because only the token's signature and the person's status were checked. Each request now also checks that the connection the token was issued under still stands. Access tokens issued before this update are refused once, and clients renew them on their own.

  It also ends what was approved and not finished. Before, a client whose approval was still waiting, up to 10 minutes, could complete its connection after the person had revoked all their sessions or an admin had suspended them. Revoking all sessions and suspension now end waiting approvals and unfinished sign-ins with another brain, and the exchange itself refuses a person who is not active or whose approving session was signed out or revoked.

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1234
  - @brains/contracts@0.2.0-alpha.1234
  - @brains/db@0.2.0-alpha.1234
  - @brains/utils@0.2.0-alpha.1234
  - @brains/plugins@0.2.0-alpha.1234

## 0.2.0-alpha.1233

### Patch Changes

- [#2008](https://github.com/rizom-ai/brains/pull/2008) [`40563a2`](https://github.com/rizom-ai/brains/commit/40563a2e6506d41453be17309711319ef3fc8c58) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A Matrix account an admin attaches under People is invited to the team's rooms by its Matrix ID, whatever display label it has. Before, a label such as "Ada at work" was used as the ID, so the person was never invited and the brain logged the failure every minute. An invitation that fails now waits a minute before the next try, then twice as long each time, up to a day. When it is down to once a day, one warning in the log names the person and the account. An account that cannot be invited no longer keeps the person's other accounts out.
- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1233
  - @brains/contracts@0.2.0-alpha.1233
  - @brains/db@0.2.0-alpha.1233
  - @brains/utils@0.2.0-alpha.1233
  - @brains/plugins@0.2.0-alpha.1233

## 0.2.0-alpha.1232

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1232
  - @brains/contracts@0.2.0-alpha.1232
  - @brains/db@0.2.0-alpha.1232
  - @brains/utils@0.2.0-alpha.1232
  - @brains/plugins@0.2.0-alpha.1232

## 0.2.0-alpha.1231

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1231
  - @brains/contracts@0.2.0-alpha.1231
  - @brains/db@0.2.0-alpha.1231
  - @brains/utils@0.2.0-alpha.1231
  - @brains/plugins@0.2.0-alpha.1231

## 0.2.0-alpha.1230

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1230
  - @brains/contracts@0.2.0-alpha.1230
  - @brains/db@0.2.0-alpha.1230
  - @brains/utils@0.2.0-alpha.1230
  - @brains/plugins@0.2.0-alpha.1230

## 0.2.0-alpha.1229

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1229
  - @brains/contracts@0.2.0-alpha.1229
  - @brains/db@0.2.0-alpha.1229
  - @brains/utils@0.2.0-alpha.1229
  - @brains/plugins@0.2.0-alpha.1229

## 0.2.0-alpha.1228

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1228
  - @brains/contracts@0.2.0-alpha.1228
  - @brains/db@0.2.0-alpha.1228
  - @brains/utils@0.2.0-alpha.1228
  - @brains/plugins@0.2.0-alpha.1228

## 0.2.0-alpha.1227

### Patch Changes

- Updated dependencies [[`3554ee1`](https://github.com/rizom-ai/brains/commit/3554ee11a4d77ce51548dec37c2b3ecf9018ebce)]:
  - @brains/plugins@0.2.0-alpha.1227
  - @brains/notifications@0.2.0-alpha.1227
  - @brains/contracts@0.2.0-alpha.1227
  - @brains/db@0.2.0-alpha.1227
  - @brains/utils@0.2.0-alpha.1227

## 0.2.0-alpha.1226

### Patch Changes

- Updated dependencies [[`d673e7f`](https://github.com/rizom-ai/brains/commit/d673e7fe641893df0f50567fd75d3a0dbf92f40a)]:
  - @brains/plugins@0.2.0-alpha.1226
  - @brains/notifications@0.2.0-alpha.1226
  - @brains/contracts@0.2.0-alpha.1226
  - @brains/db@0.2.0-alpha.1226
  - @brains/utils@0.2.0-alpha.1226

## 0.2.0-alpha.1225

### Patch Changes

- Updated dependencies [[`e934570`](https://github.com/rizom-ai/brains/commit/e93457061fed259f8256bf2a77e065b171c1d3f0), [`a9d457e`](https://github.com/rizom-ai/brains/commit/a9d457e472a1bf1eb62de518983cf9815ac7beaa), [`3ee6d24`](https://github.com/rizom-ai/brains/commit/3ee6d24d506ea81520f6337481157659bde7c903)]:
  - @brains/contracts@0.2.0-alpha.1225
  - @brains/plugins@0.2.0-alpha.1225
  - @brains/notifications@0.2.0-alpha.1225
  - @brains/db@0.2.0-alpha.1225
  - @brains/utils@0.2.0-alpha.1225

## 0.2.0-alpha.1224

### Patch Changes

- [#2001](https://github.com/rizom-ai/brains/pull/2001) [`25152f8`](https://github.com/rizom-ai/brains/commit/25152f8c86a394f926e4238e68bba87e20302d9e) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Signing in through another brain is bounded. The start needs no account, and every one made this brain ask the other for its configuration and kept ten minutes of state. A network can now start 30 sign-ins in ten minutes and all networks together 1,000, after which the answer is 429 with a message to try again or use a passkey; people signed in or invited here are counted apart from strangers on the login page. The other brain's configuration is read at most once a minute.

  A burst of signed requests to `/a2a` that name the same key now costs one request for that brain's keys in ten seconds, where each could cost two. A key a brain publishes while its old set is still remembered is found within ten seconds.

- Updated dependencies [[`d3144a1`](https://github.com/rizom-ai/brains/commit/d3144a1573eb34ab00e63e44180083f9a8002e33)]:
  - @brains/contracts@0.2.0-alpha.1224
  - @brains/plugins@0.2.0-alpha.1224
  - @brains/notifications@0.2.0-alpha.1224
  - @brains/db@0.2.0-alpha.1224
  - @brains/utils@0.2.0-alpha.1224

## 0.2.0-alpha.1223

### Patch Changes

- [#1954](https://github.com/rizom-ai/brains/pull/1954) [`1d0078a`](https://github.com/rizom-ai/brains/commit/1d0078ab8aacb0c366f51333d8e85559c9eaa18f) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Signing in through another brain now matches the exact brain a person linked. Before, a brain on a hostname's default port could sign in as someone who had linked a brain on another port of the same hostname. Existing links keep working; nobody needs to link again.
- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1223
  - @brains/contracts@0.2.0-alpha.1223
  - @brains/db@0.2.0-alpha.1223
  - @brains/utils@0.2.0-alpha.1223
  - @brains/plugins@0.2.0-alpha.1223

## 0.2.0-alpha.1222

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1222
  - @brains/contracts@0.2.0-alpha.1222
  - @brains/db@0.2.0-alpha.1222
  - @brains/utils@0.2.0-alpha.1222
  - @brains/plugins@0.2.0-alpha.1222

## 0.2.0-alpha.1221

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1221
  - @brains/contracts@0.2.0-alpha.1221
  - @brains/db@0.2.0-alpha.1221
  - @brains/utils@0.2.0-alpha.1221
  - @brains/plugins@0.2.0-alpha.1221

## 0.2.0-alpha.1220

### Patch Changes

- Updated dependencies [[`6597fdd`](https://github.com/rizom-ai/brains/commit/6597fdd9c58684dd53fe208aaa666aea85f81656), [`de78a6e`](https://github.com/rizom-ai/brains/commit/de78a6e2a79621aef3c6955e745d0c5fe2f130b3)]:
  - @brains/contracts@0.2.0-alpha.1220
  - @brains/utils@0.2.0-alpha.1220
  - @brains/notifications@0.2.0-alpha.1220
  - @brains/plugins@0.2.0-alpha.1220
  - @brains/db@0.2.0-alpha.1220

## 0.2.0-alpha.1219

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1219
  - @brains/contracts@0.2.0-alpha.1219
  - @brains/db@0.2.0-alpha.1219
  - @brains/utils@0.2.0-alpha.1219
  - @brains/plugins@0.2.0-alpha.1219

## 0.2.0-alpha.1218

### Patch Changes

- [#1987](https://github.com/rizom-ai/brains/pull/1987) [`9373eb9`](https://github.com/rizom-ai/brains/commit/9373eb975b00a69391cc91720cccd8d26a4b194c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A brain refuses a request whose body is over 1 MB with 413, where it used to hold up to 128 MB of anyone's. A body that names no length is cut off at the limit. Routes that need more say how much: a chat conversation 32 MB, a message from another agent 8 MB, MCP calls and Slack events 4 MB, an open entry synced with a chat 2 MB, A2A requests 2 MB, chat uploads 50 MB, Studio saves 32 MB, uploads 25 MB and room files 24 MB. Studio says so when a file for a chat is too large. The drive and the Matrix homeserver still apply limits of their own.

  What another brain answers is read up to a limit too, during sign-in and when asking it for entries or skills, and Paperstage's record of who asked in the last hour holds at most 2,000 networks.

- Updated dependencies [[`9373eb9`](https://github.com/rizom-ai/brains/commit/9373eb975b00a69391cc91720cccd8d26a4b194c)]:
  - @brains/plugins@0.2.0-alpha.1218
  - @brains/utils@0.2.0-alpha.1218
  - @brains/notifications@0.2.0-alpha.1218
  - @brains/contracts@0.2.0-alpha.1218
  - @brains/db@0.2.0-alpha.1218

## 0.2.0-alpha.1217

### Patch Changes

- Updated dependencies [[`11fc963`](https://github.com/rizom-ai/brains/commit/11fc96353b60baad22721fa74f4f55fd82ccfab2)]:
  - @brains/contracts@0.2.0-alpha.1217
  - @brains/plugins@0.2.0-alpha.1217
  - @brains/notifications@0.2.0-alpha.1217
  - @brains/db@0.2.0-alpha.1217
  - @brains/utils@0.2.0-alpha.1217

## 0.2.0-alpha.1216

### Patch Changes

- Updated dependencies [[`46b3c97`](https://github.com/rizom-ai/brains/commit/46b3c979433de0f9a076d8b27b10f186638debf3)]:
  - @brains/contracts@0.2.0-alpha.1216
  - @brains/plugins@0.2.0-alpha.1216
  - @brains/notifications@0.2.0-alpha.1216
  - @brains/db@0.2.0-alpha.1216
  - @brains/utils@0.2.0-alpha.1216

## 0.2.0-alpha.1215

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1215
  - @brains/contracts@0.2.0-alpha.1215
  - @brains/db@0.2.0-alpha.1215
  - @brains/utils@0.2.0-alpha.1215
  - @brains/plugins@0.2.0-alpha.1215

## 0.2.0-alpha.1214

### Patch Changes

- [#1955](https://github.com/rizom-ai/brains/pull/1955) [`e7d9912`](https://github.com/rizom-ai/brains/commit/e7d99122d686d77941eacac4f48f8d430c400f89) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A new brain without mail logs its first passkey setup link at whatever address it runs, so the owner of a deployed brain can sign in. The line says until when the link works; a restart logs a new one. With mail configured the link is emailed and never logged. One-shot commands such as `brain tool` no longer replace the link the running brain logged.
- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1214
  - @brains/contracts@0.2.0-alpha.1214
  - @brains/db@0.2.0-alpha.1214
  - @brains/utils@0.2.0-alpha.1214
  - @brains/plugins@0.2.0-alpha.1214

## 0.2.0-alpha.1213

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.1213
  - @brains/notifications@0.2.0-alpha.1213
  - @brains/contracts@0.2.0-alpha.1213
  - @brains/db@0.2.0-alpha.1213
  - @brains/utils@0.2.0-alpha.1213

## 0.2.0-alpha.1212

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1212
  - @brains/contracts@0.2.0-alpha.1212
  - @brains/db@0.2.0-alpha.1212
  - @brains/utils@0.2.0-alpha.1212
  - @brains/plugins@0.2.0-alpha.1212

## 0.2.0-alpha.1211

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1211
  - @brains/contracts@0.2.0-alpha.1211
  - @brains/db@0.2.0-alpha.1211
  - @brains/utils@0.2.0-alpha.1211
  - @brains/plugins@0.2.0-alpha.1211

## 0.2.0-alpha.1210

### Patch Changes

- [#1981](https://github.com/rizom-ai/brains/pull/1981) [`4a20216`](https://github.com/rizom-ai/brains/commit/4a20216cdeba7b4821d30ee7b2ba37cdb8bb7e44) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Studio's Site page shows the site preview on a brain running on your own machine, instead of "Preview login unavailable". A browser that does not keep that login inside Studio says to choose **Open preview**.
- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1210
  - @brains/contracts@0.2.0-alpha.1210
  - @brains/db@0.2.0-alpha.1210
  - @brains/utils@0.2.0-alpha.1210
  - @brains/plugins@0.2.0-alpha.1210

## 0.2.0-alpha.1209

### Patch Changes

- Updated dependencies [[`b981ead`](https://github.com/rizom-ai/brains/commit/b981ead656ce702293aeee686945a95a5c23b507), [`d449229`](https://github.com/rizom-ai/brains/commit/d44922915f6fd935979de1084d472337866f52e1), [`e7004bb`](https://github.com/rizom-ai/brains/commit/e7004bb103ace89107aed2d3c8b2bde005a3441e)]:
  - @brains/utils@0.2.0-alpha.1209
  - @brains/contracts@0.2.0-alpha.1209
  - @brains/db@0.2.0-alpha.1209
  - @brains/plugins@0.2.0-alpha.1209
  - @brains/notifications@0.2.0-alpha.1209

## 0.2.0-alpha.1208

### Patch Changes

- Updated dependencies [[`3017966`](https://github.com/rizom-ai/brains/commit/301796612877418df759158f8ddac70731c80eee)]:
  - @brains/utils@0.2.0-alpha.1208
  - @brains/contracts@0.2.0-alpha.1208
  - @brains/db@0.2.0-alpha.1208
  - @brains/plugins@0.2.0-alpha.1208
  - @brains/notifications@0.2.0-alpha.1208

## 0.2.0-alpha.1207

### Patch Changes

- Updated dependencies [[`101ea72`](https://github.com/rizom-ai/brains/commit/101ea726cb8388ba42d1759e7083b30649027500)]:
  - @brains/plugins@0.2.0-alpha.1207
  - @brains/notifications@0.2.0-alpha.1207
  - @brains/contracts@0.2.0-alpha.1207
  - @brains/db@0.2.0-alpha.1207
  - @brains/utils@0.2.0-alpha.1207

## 0.2.0-alpha.1206

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1206
  - @brains/contracts@0.2.0-alpha.1206
  - @brains/db@0.2.0-alpha.1206
  - @brains/utils@0.2.0-alpha.1206
  - @brains/plugins@0.2.0-alpha.1206

## 0.2.0-alpha.1205

### Patch Changes

- [#1977](https://github.com/rizom-ai/brains/pull/1977) [`0e391cb`](https://github.com/rizom-ai/brains/commit/0e391cb129ffcc1ac467eb378979346da15fbd63) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A record kept for a group stays with it. Its file names the group in `groups`, beside `visibility`, so an edit outside Studio, a rename or a rebuild from the content repository no longer ends the group's access. An Admin places many records at once by writing `groups` in their files. A member cannot change it. Images keep their group through edits in the brain, but not through a rebuild from files, which cannot name one.
- Updated dependencies [[`0e391cb`](https://github.com/rizom-ai/brains/commit/0e391cb129ffcc1ac467eb378979346da15fbd63)]:
  - @brains/contracts@0.2.0-alpha.1205
  - @brains/plugins@0.2.0-alpha.1205
  - @brains/notifications@0.2.0-alpha.1205
  - @brains/db@0.2.0-alpha.1205
  - @brains/utils@0.2.0-alpha.1205

## 0.2.0-alpha.1204

### Patch Changes

- Updated dependencies [[`4763cdd`](https://github.com/rizom-ai/brains/commit/4763cddbaa69c5ae18eb07bd7d806c020c7d5e64)]:
  - @brains/plugins@0.2.0-alpha.1204
  - @brains/notifications@0.2.0-alpha.1204
  - @brains/contracts@0.2.0-alpha.1204
  - @brains/db@0.2.0-alpha.1204
  - @brains/utils@0.2.0-alpha.1204

## 0.2.0-alpha.1203

### Patch Changes

- [#1946](https://github.com/rizom-ai/brains/pull/1946) [`a551fe1`](https://github.com/rizom-ai/brains/commit/a551fe176254fffee0c5edccddbed9f3304b06fc) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Approving a sign-in twice, too late or after the brain started again no longer ends on "Invalid authorization approval token". The brain asks for the approval once more, or goes straight on where it was already given.
- Updated dependencies [[`d1443a2`](https://github.com/rizom-ai/brains/commit/d1443a2d28f6423ce2816b303f116219a1e4fc5d)]:
  - @brains/plugins@0.2.0-alpha.1203
  - @brains/notifications@0.2.0-alpha.1203
  - @brains/contracts@0.2.0-alpha.1203
  - @brains/db@0.2.0-alpha.1203
  - @brains/utils@0.2.0-alpha.1203

## 0.2.0-alpha.1202

### Patch Changes

- Updated dependencies [[`f322445`](https://github.com/rizom-ai/brains/commit/f3224458ade1eda6a6e19d945e5b4c933910e2f4), [`2e9beb4`](https://github.com/rizom-ai/brains/commit/2e9beb4fb7dbbf7f019cafe9ae2f44ed944e4d87)]:
  - @brains/contracts@0.2.0-alpha.1202
  - @brains/utils@0.2.0-alpha.1202
  - @brains/plugins@0.2.0-alpha.1202
  - @brains/notifications@0.2.0-alpha.1202
  - @brains/db@0.2.0-alpha.1202

## 0.2.0-alpha.1201

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1201
  - @brains/contracts@0.2.0-alpha.1201
  - @brains/db@0.2.0-alpha.1201
  - @brains/utils@0.2.0-alpha.1201
  - @brains/plugins@0.2.0-alpha.1201

## 0.2.0-alpha.1200

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1200
  - @brains/contracts@0.2.0-alpha.1200
  - @brains/db@0.2.0-alpha.1200
  - @brains/utils@0.2.0-alpha.1200
  - @brains/plugins@0.2.0-alpha.1200

## 0.2.0-alpha.1199

### Patch Changes

- Updated dependencies [[`adb4260`](https://github.com/rizom-ai/brains/commit/adb4260db07b4565f5fdeb73b6cf034a3b6ef35d)]:
  - @brains/contracts@0.2.0-alpha.1199
  - @brains/notifications@0.2.0-alpha.1199
  - @brains/plugins@0.2.0-alpha.1199
  - @brains/db@0.2.0-alpha.1199
  - @brains/utils@0.2.0-alpha.1199

## 0.2.0-alpha.1198

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.1198
  - @brains/notifications@0.2.0-alpha.1198
  - @brains/contracts@0.2.0-alpha.1198
  - @brains/db@0.2.0-alpha.1198
  - @brains/utils@0.2.0-alpha.1198

## 0.2.0-alpha.1197

### Patch Changes

- Updated dependencies [[`b85dd62`](https://github.com/rizom-ai/brains/commit/b85dd620b03c5b724ff3f9ad51acc4b90d6d0647)]:
  - @brains/contracts@0.2.0-alpha.1197
  - @brains/plugins@0.2.0-alpha.1197
  - @brains/notifications@0.2.0-alpha.1197
  - @brains/db@0.2.0-alpha.1197
  - @brains/utils@0.2.0-alpha.1197

## 0.2.0-alpha.1196

### Patch Changes

- [#1925](https://github.com/rizom-ai/brains/pull/1925) [`31c10a4`](https://github.com/rizom-ai/brains/commit/31c10a4a0a6bd3ffde8e98b8ed2515bbc92e79bc) Thanks [@yeehaa123](https://github.com/yeehaa123)! - When the web server and worker start together for the first time, both use the signing key saved for each purpose. A failed write can be retried without restarting the process.
- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1196
  - @brains/contracts@0.2.0-alpha.1196
  - @brains/db@0.2.0-alpha.1196
  - @brains/utils@0.2.0-alpha.1196
  - @brains/plugins@0.2.0-alpha.1196

## 0.2.0-alpha.1195

### Patch Changes

- Updated dependencies [[`23b1085`](https://github.com/rizom-ai/brains/commit/23b1085581c0705f0cd04c60262a76ccef5486e7), [`8e4bafd`](https://github.com/rizom-ai/brains/commit/8e4bafd3bd679250feef454e2ae155435b3343ab), [`cd1a4b6`](https://github.com/rizom-ai/brains/commit/cd1a4b6ddc9a0e4869cd8075f6f7118fdbfa4dd5)]:
  - @brains/contracts@0.2.0-alpha.1195
  - @brains/notifications@0.2.0-alpha.1195
  - @brains/plugins@0.2.0-alpha.1195
  - @brains/db@0.2.0-alpha.1195
  - @brains/utils@0.2.0-alpha.1195

## 0.2.0-alpha.1194

### Patch Changes

- Updated dependencies [[`3c64e6b`](https://github.com/rizom-ai/brains/commit/3c64e6b67126529558824658dbbfaedea4be1bb2), [`8778dfa`](https://github.com/rizom-ai/brains/commit/8778dfa3ba839467a823f823fe647b0a3a791829), [`2cbd04e`](https://github.com/rizom-ai/brains/commit/2cbd04e1daf5cd3c14a2c5c724492b421d739e3e), [`eef6bca`](https://github.com/rizom-ai/brains/commit/eef6bcae218846d2edd27305e24d80d8d52aa3df)]:
  - @brains/contracts@0.2.0-alpha.1194
  - @brains/utils@0.2.0-alpha.1194
  - @brains/plugins@0.2.0-alpha.1194
  - @brains/notifications@0.2.0-alpha.1194
  - @brains/db@0.2.0-alpha.1194

## 0.2.0-alpha.1193

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1193
  - @brains/contracts@0.2.0-alpha.1193
  - @brains/db@0.2.0-alpha.1193
  - @brains/utils@0.2.0-alpha.1193
  - @brains/plugins@0.2.0-alpha.1193

## 0.2.0-alpha.1192

### Patch Changes

- Updated dependencies [[`717ccba`](https://github.com/rizom-ai/brains/commit/717ccba68732f9632bcec500f5dd04809d1b1004), [`b16eb8f`](https://github.com/rizom-ai/brains/commit/b16eb8f8b92b7e2633b388ac9ef306245e03b984), [`d7d725c`](https://github.com/rizom-ai/brains/commit/d7d725c5c1079f31bdd590dfa8b24b875a733c34)]:
  - @brains/plugins@0.2.0-alpha.1192
  - @brains/contracts@0.2.0-alpha.1192
  - @brains/notifications@0.2.0-alpha.1192
  - @brains/db@0.2.0-alpha.1192
  - @brains/utils@0.2.0-alpha.1192

## 0.2.0-alpha.1191

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1191
  - @brains/contracts@0.2.0-alpha.1191
  - @brains/db@0.2.0-alpha.1191
  - @brains/utils@0.2.0-alpha.1191
  - @brains/plugins@0.2.0-alpha.1191

## 0.2.0-alpha.1190

### Patch Changes

- Updated dependencies [[`b61d2b9`](https://github.com/rizom-ai/brains/commit/b61d2b9e52fee08251882a73d85497a521f2f43b)]:
  - @brains/contracts@0.2.0-alpha.1190
  - @brains/notifications@0.2.0-alpha.1190
  - @brains/plugins@0.2.0-alpha.1190
  - @brains/db@0.2.0-alpha.1190
  - @brains/utils@0.2.0-alpha.1190

## 0.2.0-alpha.1189

### Patch Changes

- [#1901](https://github.com/rizom-ai/brains/pull/1901) [`f147fb7`](https://github.com/rizom-ai/brains/commit/f147fb7aff83c174464ac72646fb3d85456e5cdc) Thanks [@yeehaa123](https://github.com/yeehaa123)! - When someone accepts an invitation through their own brain, the page for a failed sign-in no longer shows the invitation link to a browser that did not start it. Before, whoever runs the other brain could have used that link to register a passkey on the invited account. A brain now also names itself when it answers a sign-in, and an answer from another brain than the one asked is refused.
- Updated dependencies [[`8b5e2f3`](https://github.com/rizom-ai/brains/commit/8b5e2f321154042370fcea27f5b18231ff8cfc45)]:
  - @brains/contracts@0.2.0-alpha.1189
  - @brains/plugins@0.2.0-alpha.1189
  - @brains/notifications@0.2.0-alpha.1189
  - @brains/db@0.2.0-alpha.1189
  - @brains/utils@0.2.0-alpha.1189

## 0.2.0-alpha.1188

### Patch Changes

- [#1895](https://github.com/rizom-ai/brains/pull/1895) [`b8d644c`](https://github.com/rizom-ai/brains/commit/b8d644cc4703f8299852644e74b2a3fd5b338e3b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Someone invited to a brain can come in through a brain they already have. The page the invitation opens offers **Use your brain** beside creating a passkey: they approve on their own brain, are in with the role they were invited with, and sign in through that brain from then on. It works for a replacement setup link too.

- [#1895](https://github.com/rizom-ai/brains/pull/1895) [`7552b5f`](https://github.com/rizom-ai/brains/commit/7552b5fadf8d6b330a7ac6e41d10534d2b8a14f6) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Two teams can share a room, each from its own brain. Someone opens a room and invites a team whose brain theirs trusts. An admin of that team sees the invitation in their own Studio and chooses who takes part. Both brains are in the room and say there only what both teams may see. Studio shows people under their own team. An admin can leave with the whole team, who can still read what was said until then.
- Updated dependencies [[`7552b5f`](https://github.com/rizom-ai/brains/commit/7552b5fadf8d6b330a7ac6e41d10534d2b8a14f6)]:
  - @brains/contracts@0.2.0-alpha.1188
  - @brains/plugins@0.2.0-alpha.1188
  - @brains/notifications@0.2.0-alpha.1188
  - @brains/db@0.2.0-alpha.1188
  - @brains/utils@0.2.0-alpha.1188

## 0.2.0-alpha.1187

### Patch Changes

- Updated dependencies [[`d8aaab0`](https://github.com/rizom-ai/brains/commit/d8aaab0e7d9adda94218c1287c190425116644e0)]:
  - @brains/contracts@0.2.0-alpha.1187
  - @brains/notifications@0.2.0-alpha.1187
  - @brains/plugins@0.2.0-alpha.1187
  - @brains/db@0.2.0-alpha.1187
  - @brains/utils@0.2.0-alpha.1187

## 0.2.0-alpha.1186

### Patch Changes

- Updated dependencies [[`2ccf956`](https://github.com/rizom-ai/brains/commit/2ccf9569923ef1893f7f75337e15019e7909803b)]:
  - @brains/utils@0.2.0-alpha.1186
  - @brains/plugins@0.2.0-alpha.1186
  - @brains/contracts@0.2.0-alpha.1186
  - @brains/db@0.2.0-alpha.1186
  - @brains/notifications@0.2.0-alpha.1186

## 0.2.0-alpha.1185

### Patch Changes

- Updated dependencies [[`df54a6a`](https://github.com/rizom-ai/brains/commit/df54a6a24ecc1e99761e81fb29446f63ff21aa02)]:
  - @brains/plugins@0.2.0-alpha.1185
  - @brains/notifications@0.2.0-alpha.1185
  - @brains/contracts@0.2.0-alpha.1185
  - @brains/db@0.2.0-alpha.1185
  - @brains/utils@0.2.0-alpha.1185

## 0.2.0-alpha.1184

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.1184
  - @brains/plugins@0.2.0-alpha.1184
  - @brains/notifications@0.2.0-alpha.1184
  - @brains/db@0.2.0-alpha.1184
  - @brains/utils@0.2.0-alpha.1184

## 0.2.0-alpha.1183

### Patch Changes

- Updated dependencies [[`f8f4cdf`](https://github.com/rizom-ai/brains/commit/f8f4cdf37a598425b599bf3609b7eea68ff91448)]:
  - @brains/plugins@0.2.0-alpha.1183
  - @brains/notifications@0.2.0-alpha.1183
  - @brains/contracts@0.2.0-alpha.1183
  - @brains/db@0.2.0-alpha.1183
  - @brains/utils@0.2.0-alpha.1183

## 0.2.0-alpha.1182

### Patch Changes

- Updated dependencies [[`84bd71b`](https://github.com/rizom-ai/brains/commit/84bd71b0de75a05e6a2b8094f3c06e540cc77782)]:
  - @brains/contracts@0.2.0-alpha.1182
  - @brains/plugins@0.2.0-alpha.1182
  - @brains/notifications@0.2.0-alpha.1182
  - @brains/db@0.2.0-alpha.1182
  - @brains/utils@0.2.0-alpha.1182

## 0.2.0-alpha.1181

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1181
  - @brains/contracts@0.2.0-alpha.1181
  - @brains/db@0.2.0-alpha.1181
  - @brains/utils@0.2.0-alpha.1181
  - @brains/plugins@0.2.0-alpha.1181

## 0.2.0-alpha.1180

### Patch Changes

- Updated dependencies [[`346533a`](https://github.com/rizom-ai/brains/commit/346533a069fb93d873a40f62587bf9450fe99f54)]:
  - @brains/plugins@0.2.0-alpha.1180
  - @brains/notifications@0.2.0-alpha.1180
  - @brains/contracts@0.2.0-alpha.1180
  - @brains/db@0.2.0-alpha.1180
  - @brains/utils@0.2.0-alpha.1180

## 0.2.0-alpha.1179

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1179
  - @brains/contracts@0.2.0-alpha.1179
  - @brains/db@0.2.0-alpha.1179
  - @brains/utils@0.2.0-alpha.1179
  - @brains/plugins@0.2.0-alpha.1179

## 0.2.0-alpha.1178

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1178
  - @brains/contracts@0.2.0-alpha.1178
  - @brains/db@0.2.0-alpha.1178
  - @brains/utils@0.2.0-alpha.1178
  - @brains/plugins@0.2.0-alpha.1178

## 0.2.0-alpha.1177

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1177
  - @brains/contracts@0.2.0-alpha.1177
  - @brains/db@0.2.0-alpha.1177
  - @brains/utils@0.2.0-alpha.1177
  - @brains/plugins@0.2.0-alpha.1177

## 0.2.0-alpha.1176

### Patch Changes

- Updated dependencies [[`79e3545`](https://github.com/rizom-ai/brains/commit/79e35456c0ba8121942c209e10422f7845d89cac)]:
  - @brains/contracts@0.2.0-alpha.1176
  - @brains/notifications@0.2.0-alpha.1176
  - @brains/plugins@0.2.0-alpha.1176
  - @brains/db@0.2.0-alpha.1176
  - @brains/utils@0.2.0-alpha.1176

## 0.2.0-alpha.1175

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1175
  - @brains/contracts@0.2.0-alpha.1175
  - @brains/db@0.2.0-alpha.1175
  - @brains/utils@0.2.0-alpha.1175
  - @brains/plugins@0.2.0-alpha.1175

## 0.2.0-alpha.1174

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1174
  - @brains/contracts@0.2.0-alpha.1174
  - @brains/db@0.2.0-alpha.1174
  - @brains/utils@0.2.0-alpha.1174
  - @brains/plugins@0.2.0-alpha.1174

## 0.2.0-alpha.1173

### Patch Changes

- Updated dependencies [[`09430c3`](https://github.com/rizom-ai/brains/commit/09430c3e0a644babb7812055643bb8e08f7b873a), [`54ac68a`](https://github.com/rizom-ai/brains/commit/54ac68a06f48ce8c4e63133f9ef09e7af2fd8bb5)]:
  - @brains/utils@0.2.0-alpha.1173
  - @brains/contracts@0.2.0-alpha.1173
  - @brains/plugins@0.2.0-alpha.1173
  - @brains/db@0.2.0-alpha.1173
  - @brains/notifications@0.2.0-alpha.1173

## 0.2.0-alpha.1172

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1172
  - @brains/contracts@0.2.0-alpha.1172
  - @brains/db@0.2.0-alpha.1172
  - @brains/utils@0.2.0-alpha.1172
  - @brains/plugins@0.2.0-alpha.1172

## 0.2.0-alpha.1171

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.1171
  - @brains/notifications@0.2.0-alpha.1171
  - @brains/contracts@0.2.0-alpha.1171
  - @brains/db@0.2.0-alpha.1171
  - @brains/utils@0.2.0-alpha.1171

## 0.2.0-alpha.1170

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1170
  - @brains/contracts@0.2.0-alpha.1170
  - @brains/db@0.2.0-alpha.1170
  - @brains/utils@0.2.0-alpha.1170
  - @brains/plugins@0.2.0-alpha.1170

## 0.2.0-alpha.1169

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1169
  - @brains/contracts@0.2.0-alpha.1169
  - @brains/db@0.2.0-alpha.1169
  - @brains/utils@0.2.0-alpha.1169
  - @brains/plugins@0.2.0-alpha.1169

## 0.2.0-alpha.1168

### Patch Changes

- Updated dependencies [[`6efcee2`](https://github.com/rizom-ai/brains/commit/6efcee2bff413db77f45147a5fc3dc30dbfe61d6), [`52cbc87`](https://github.com/rizom-ai/brains/commit/52cbc87e80e8da297fceebad43ba5625f3730fda)]:
  - @brains/contracts@0.2.0-alpha.1168
  - @brains/utils@0.2.0-alpha.1168
  - @brains/notifications@0.2.0-alpha.1168
  - @brains/plugins@0.2.0-alpha.1168
  - @brains/db@0.2.0-alpha.1168

## 0.2.0-alpha.1167

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.1167
  - @brains/notifications@0.2.0-alpha.1167
  - @brains/contracts@0.2.0-alpha.1167
  - @brains/db@0.2.0-alpha.1167
  - @brains/utils@0.2.0-alpha.1167

## 0.2.0-alpha.1166

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.1166
  - @brains/notifications@0.2.0-alpha.1166
  - @brains/contracts@0.2.0-alpha.1166
  - @brains/db@0.2.0-alpha.1166
  - @brains/utils@0.2.0-alpha.1166

## 0.2.0-alpha.1165

### Patch Changes

- Updated dependencies [[`7a5a795`](https://github.com/rizom-ai/brains/commit/7a5a7953dbb8f0212fdbc6a2189a72071afa4212)]:
  - @brains/plugins@0.2.0-alpha.1165
  - @brains/contracts@0.2.0-alpha.1165
  - @brains/notifications@0.2.0-alpha.1165
  - @brains/db@0.2.0-alpha.1165
  - @brains/utils@0.2.0-alpha.1165

## 0.2.0-alpha.1164

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1164
  - @brains/contracts@0.2.0-alpha.1164
  - @brains/db@0.2.0-alpha.1164
  - @brains/utils@0.2.0-alpha.1164
  - @brains/plugins@0.2.0-alpha.1164

## 0.2.0-alpha.1163

### Patch Changes

- Updated dependencies [[`73707b2`](https://github.com/rizom-ai/brains/commit/73707b2391673b8e778e191cea4f32d602857d03)]:
  - @brains/contracts@0.2.0-alpha.1163
  - @brains/notifications@0.2.0-alpha.1163
  - @brains/plugins@0.2.0-alpha.1163
  - @brains/db@0.2.0-alpha.1163
  - @brains/utils@0.2.0-alpha.1163

## 0.2.0-alpha.1162

### Patch Changes

- Updated dependencies [[`0ab7739`](https://github.com/rizom-ai/brains/commit/0ab77395c6168312a1d9008cea940bd318ee0e76)]:
  - @brains/contracts@0.2.0-alpha.1162
  - @brains/plugins@0.2.0-alpha.1162
  - @brains/notifications@0.2.0-alpha.1162
  - @brains/db@0.2.0-alpha.1162
  - @brains/utils@0.2.0-alpha.1162

## 0.2.0-alpha.1161

### Patch Changes

- Updated dependencies [[`a166ff7`](https://github.com/rizom-ai/brains/commit/a166ff7ce2944883ae588ea9bfb6688737b37501)]:
  - @brains/plugins@0.2.0-alpha.1161
  - @brains/contracts@0.2.0-alpha.1161
  - @brains/notifications@0.2.0-alpha.1161
  - @brains/db@0.2.0-alpha.1161
  - @brains/utils@0.2.0-alpha.1161

## 0.2.0-alpha.1160

### Patch Changes

- [#1814](https://github.com/rizom-ai/brains/pull/1814) [`e29e759`](https://github.com/rizom-ai/brains/commit/e29e7596905e368abd145a07da2863355c7ec213) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Admins can share a record with a group of people at once. Create a group such as Board under **Administration → Groups** and add its members, then choose the group in a record's **Share** dialog, which lists who is in it. Membership is live: someone added to the group later reads everything already shared with it, and someone removed from it stops reading those records. Current members are sent the same private notice as individual readers.
- Updated dependencies [[`e29e759`](https://github.com/rizom-ai/brains/commit/e29e7596905e368abd145a07da2863355c7ec213)]:
  - @brains/contracts@0.2.0-alpha.1160
  - @brains/plugins@0.2.0-alpha.1160
  - @brains/notifications@0.2.0-alpha.1160
  - @brains/db@0.2.0-alpha.1160
  - @brains/utils@0.2.0-alpha.1160

## 0.2.0-alpha.1159

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1159
  - @brains/contracts@0.2.0-alpha.1159
  - @brains/db@0.2.0-alpha.1159
  - @brains/utils@0.2.0-alpha.1159
  - @brains/plugins@0.2.0-alpha.1159

## 0.2.0-alpha.1158

### Patch Changes

- Updated dependencies [[`cd0f4b8`](https://github.com/rizom-ai/brains/commit/cd0f4b89a6353f67e75a15d5ae52a9f4bc7e96a5)]:
  - @brains/contracts@0.2.0-alpha.1158
  - @brains/notifications@0.2.0-alpha.1158
  - @brains/plugins@0.2.0-alpha.1158
  - @brains/db@0.2.0-alpha.1158
  - @brains/utils@0.2.0-alpha.1158

## 0.2.0-alpha.1157

### Patch Changes

- Updated dependencies [[`4646e0d`](https://github.com/rizom-ai/brains/commit/4646e0d034feb054d1bb72472a33c5d6391599e8)]:
  - @brains/utils@0.2.0-alpha.1157
  - @brains/plugins@0.2.0-alpha.1157
  - @brains/contracts@0.2.0-alpha.1157
  - @brains/db@0.2.0-alpha.1157
  - @brains/notifications@0.2.0-alpha.1157

## 0.2.0-alpha.1156

### Patch Changes

- [#1826](https://github.com/rizom-ai/brains/pull/1826) [`2bb665c`](https://github.com/rizom-ai/brains/commit/2bb665c6654f5cf1caf01794a937237b8776f665) Thanks [@yeehaa123](https://github.com/yeehaa123)! - **Everyone signs in once more after this upgrade.** That is everyone who uses Studio, the dashboard or chat, and every Paperstage visitor who signed in by email. Passkeys, accounts, connected AI apps, app passwords and notifications stay as they are.

  The brain's sign-in cookies now carry the `__Host-` prefix, so a browser takes them only from the brain's own address: another site under the same parent domain can no longer plant a session in someone's browser. Cookies under the old names no longer sign anyone in, and the brain clears them when a browser still sends one. A brain on plain `http://localhost` keeps the unprefixed names.

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1156
  - @brains/contracts@0.2.0-alpha.1156
  - @brains/db@0.2.0-alpha.1156
  - @brains/utils@0.2.0-alpha.1156
  - @brains/plugins@0.2.0-alpha.1156

## 0.2.0-alpha.1155

### Patch Changes

- Updated dependencies [[`df9e349`](https://github.com/rizom-ai/brains/commit/df9e349f3cb9951c72f1e43c932d72c1ed696bb3), [`6e0fe03`](https://github.com/rizom-ai/brains/commit/6e0fe030802edf1f045296e187b50584aa3bfb9b)]:
  - @brains/contracts@0.2.0-alpha.1155
  - @brains/notifications@0.2.0-alpha.1155
  - @brains/plugins@0.2.0-alpha.1155
  - @brains/db@0.2.0-alpha.1155
  - @brains/utils@0.2.0-alpha.1155

## 0.2.0-alpha.1154

### Patch Changes

- [#1823](https://github.com/rizom-ai/brains/pull/1823) [`48f574a`](https://github.com/rizom-ai/brains/commit/48f574acc80d018643d21594943331578a47d79c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A person can remove a brain they sign in through, under Account → Security, and an admin can on the People page. Removing it ends the person's sessions, Claude connections and app passwords. A person keeps at least one passkey or linked brain, so the last passkey can now go while a linked brain remains.

  Linking a brain, or signing in through one already linked, also links the person's Matrix account on that brain and invites it to the rooms they share with the bot. Only an account on that brain's own homeserver is accepted. It goes when the brain is removed, unless the person also linked it by hand. The one-time link stays for Matrix accounts that are not on a linked brain.

  `brain auth reset-passkeys` now removes linked brains too.

- Updated dependencies [[`48f574a`](https://github.com/rizom-ai/brains/commit/48f574acc80d018643d21594943331578a47d79c)]:
  - @brains/contracts@0.2.0-alpha.1154
  - @brains/notifications@0.2.0-alpha.1154
  - @brains/plugins@0.2.0-alpha.1154
  - @brains/db@0.2.0-alpha.1154
  - @brains/utils@0.2.0-alpha.1154

## 0.2.0-alpha.1153

### Patch Changes

- Updated dependencies [[`d668be6`](https://github.com/rizom-ai/brains/commit/d668be68fc590862c52c0966ca1c7cf93e6a9f3a), [`6e15aac`](https://github.com/rizom-ai/brains/commit/6e15aace95c190464b0c43e8c500871d18c94acc)]:
  - @brains/contracts@0.2.0-alpha.1153
  - @brains/notifications@0.2.0-alpha.1153
  - @brains/plugins@0.2.0-alpha.1153
  - @brains/db@0.2.0-alpha.1153
  - @brains/utils@0.2.0-alpha.1153

## 0.2.0-alpha.1152

### Patch Changes

- Updated dependencies [[`baa9006`](https://github.com/rizom-ai/brains/commit/baa90060913e39ca0e3c22d5fd45ca5cf7ecc504)]:
  - @brains/contracts@0.2.0-alpha.1152
  - @brains/plugins@0.2.0-alpha.1152
  - @brains/notifications@0.2.0-alpha.1152
  - @brains/db@0.2.0-alpha.1152
  - @brains/utils@0.2.0-alpha.1152

## 0.2.0-alpha.1151

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1151
  - @brains/contracts@0.2.0-alpha.1151
  - @brains/db@0.2.0-alpha.1151
  - @brains/utils@0.2.0-alpha.1151
  - @brains/plugins@0.2.0-alpha.1151

## 0.2.0-alpha.1150

### Patch Changes

- Updated dependencies [[`96b2c38`](https://github.com/rizom-ai/brains/commit/96b2c38a9a207faa5116098a7cbd93fcc608dfcb)]:
  - @brains/plugins@0.2.0-alpha.1150
  - @brains/notifications@0.2.0-alpha.1150
  - @brains/contracts@0.2.0-alpha.1150
  - @brains/db@0.2.0-alpha.1150
  - @brains/utils@0.2.0-alpha.1150

## 0.2.0-alpha.1149

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1149
  - @brains/contracts@0.2.0-alpha.1149
  - @brains/db@0.2.0-alpha.1149
  - @brains/utils@0.2.0-alpha.1149
  - @brains/plugins@0.2.0-alpha.1149

## 0.2.0-alpha.1148

### Patch Changes

- [#1816](https://github.com/rizom-ai/brains/pull/1816) [`979c660`](https://github.com/rizom-ai/brains/commit/979c66062670b581cc20c549046a3f5a6351f0ec) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Every fetch to an address someone else named now connects to the address that was checked. This covers Agent Cards, peer directories, standing JWKS, atproto discovery and did:web, PLC and PDS refresh, Bluesky web fetches, references, stock-photo images, HTTP-signature key fetches, chat attachments, brain sign-in, and OAuth client metadata documents. Each hop, redirects included, looks its host up once and refuses it unless every address is public. It then connects to the first of those addresses, keeping the name in the Host header and as the TLS server name, so the certificate is still verified against the name. Before, the check and the connection looked the name up separately, so a host whose DNS answer changed between the two could reach a private address.

  Brain sign-in and client metadata documents now use the shared address check. They also refuse the special-purpose ranges it refuses, such as 6to4, Teredo and documentation addresses. A sign-in to a brain whose name cannot be looked up now ends as unreachable instead of failing with an unexplained error.

  A guarded fetch now takes only a URL string or URL. Before, it sent only the URL and `init` of a `Request` it was given, silently dropping the request's method, headers, body and signal. Passing a `Request` is now a type error, and an untyped caller that passes one gets a `TypeError` before anything is sent.

- Updated dependencies [[`979c660`](https://github.com/rizom-ai/brains/commit/979c66062670b581cc20c549046a3f5a6351f0ec)]:
  - @brains/utils@0.2.0-alpha.1148
  - @brains/contracts@0.2.0-alpha.1148
  - @brains/db@0.2.0-alpha.1148
  - @brains/plugins@0.2.0-alpha.1148
  - @brains/notifications@0.2.0-alpha.1148

## 0.2.0-alpha.1147

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1147
  - @brains/contracts@0.2.0-alpha.1147
  - @brains/db@0.2.0-alpha.1147
  - @brains/utils@0.2.0-alpha.1147
  - @brains/plugins@0.2.0-alpha.1147

## 0.2.0-alpha.1146

### Patch Changes

- Updated dependencies [[`064180b`](https://github.com/rizom-ai/brains/commit/064180b2b55ce1e43399b332ae72113368d71f14), [`1bf335e`](https://github.com/rizom-ai/brains/commit/1bf335ed94d2b253519abe30e638ad5eb28bc3e0), [`0f772c4`](https://github.com/rizom-ai/brains/commit/0f772c491ac70de66b59cd56c252f24182226b94)]:
  - @brains/utils@0.2.0-alpha.1146
  - @brains/plugins@0.2.0-alpha.1146
  - @brains/contracts@0.2.0-alpha.1146
  - @brains/db@0.2.0-alpha.1146
  - @brains/notifications@0.2.0-alpha.1146

## 0.2.0-alpha.1145

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1145
  - @brains/contracts@0.2.0-alpha.1145
  - @brains/db@0.2.0-alpha.1145
  - @brains/utils@0.2.0-alpha.1145
  - @brains/plugins@0.2.0-alpha.1145

## 0.2.0-alpha.1144

### Patch Changes

- Updated dependencies [[`e08f5a2`](https://github.com/rizom-ai/brains/commit/e08f5a23ca1aa388abe0d5caa09ccb215ba2d848)]:
  - @brains/plugins@0.2.0-alpha.1144
  - @brains/notifications@0.2.0-alpha.1144
  - @brains/contracts@0.2.0-alpha.1144
  - @brains/db@0.2.0-alpha.1144
  - @brains/utils@0.2.0-alpha.1144

## 0.2.0-alpha.1143

### Patch Changes

- Updated dependencies [[`2cde43a`](https://github.com/rizom-ai/brains/commit/2cde43af9e53561d2d02474bc5ce5ff372b39c60)]:
  - @brains/plugins@0.2.0-alpha.1143
  - @brains/notifications@0.2.0-alpha.1143
  - @brains/contracts@0.2.0-alpha.1143
  - @brains/db@0.2.0-alpha.1143
  - @brains/utils@0.2.0-alpha.1143

## 0.2.0-alpha.1142

### Patch Changes

- Updated dependencies [[`1ae8c96`](https://github.com/rizom-ai/brains/commit/1ae8c962fcdfe7eecd76daf680d12cd0471e4f7b)]:
  - @brains/contracts@0.2.0-alpha.1142
  - @brains/plugins@0.2.0-alpha.1142
  - @brains/notifications@0.2.0-alpha.1142
  - @brains/db@0.2.0-alpha.1142
  - @brains/utils@0.2.0-alpha.1142

## 0.2.0-alpha.1141

### Patch Changes

- Updated dependencies [[`c036206`](https://github.com/rizom-ai/brains/commit/c03620658bbe190cc79be72d94ac5dfda12305be)]:
  - @brains/contracts@0.2.0-alpha.1141
  - @brains/plugins@0.2.0-alpha.1141
  - @brains/notifications@0.2.0-alpha.1141
  - @brains/db@0.2.0-alpha.1141
  - @brains/utils@0.2.0-alpha.1141

## 0.2.0-alpha.1140

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.1140
  - @brains/notifications@0.2.0-alpha.1140
  - @brains/contracts@0.2.0-alpha.1140
  - @brains/db@0.2.0-alpha.1140
  - @brains/utils@0.2.0-alpha.1140

## 0.2.0-alpha.1139

### Patch Changes

- Updated dependencies [[`74531c2`](https://github.com/rizom-ai/brains/commit/74531c2e8065435f03fc8485cc1593c53a71ee8e), [`6bdcc2d`](https://github.com/rizom-ai/brains/commit/6bdcc2dc6ac248182b6610d8e1aae7e7fef21427), [`e34ddcd`](https://github.com/rizom-ai/brains/commit/e34ddcd5c0aab89fee3e407c98928c67ef64ec54)]:
  - @brains/contracts@0.2.0-alpha.1139
  - @brains/utils@0.2.0-alpha.1139
  - @brains/plugins@0.2.0-alpha.1139
  - @brains/notifications@0.2.0-alpha.1139
  - @brains/db@0.2.0-alpha.1139

## 0.2.0-alpha.1138

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1138
  - @brains/contracts@0.2.0-alpha.1138
  - @brains/db@0.2.0-alpha.1138
  - @brains/utils@0.2.0-alpha.1138
  - @brains/plugins@0.2.0-alpha.1138

## 0.2.0-alpha.1137

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1137
  - @brains/contracts@0.2.0-alpha.1137
  - @brains/db@0.2.0-alpha.1137
  - @brains/utils@0.2.0-alpha.1137
  - @brains/plugins@0.2.0-alpha.1137

## 0.2.0-alpha.1136

### Patch Changes

- [#1761](https://github.com/rizom-ai/brains/pull/1761) [`1c1efd4`](https://github.com/rizom-ai/brains/commit/1c1efd4f76e2bfc6f198cee0447dddd9df067ea6) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The login-protected site preview, which includes drafts, now opens only for admins. Anyone else who signs in sees a page saying the preview is for admins, with the choice to sign out and sign in as an admin. The role is checked on every preview request, so an account that is no longer an admin loses preview access straight away. Admins sign in as before. Studio's Site page offers **Open preview** only to those who can open it: admins when the preview requires login, and everyone who opens Site when it is public. Trusted members can still build the preview.
- Updated dependencies [[`1c1efd4`](https://github.com/rizom-ai/brains/commit/1c1efd4f76e2bfc6f198cee0447dddd9df067ea6)]:
  - @brains/contracts@0.2.0-alpha.1136
  - @brains/plugins@0.2.0-alpha.1136
  - @brains/notifications@0.2.0-alpha.1136
  - @brains/db@0.2.0-alpha.1136
  - @brains/utils@0.2.0-alpha.1136

## 0.2.0-alpha.1135

### Patch Changes

- [#1778](https://github.com/rizom-ai/brains/pull/1778) [`354aefd`](https://github.com/rizom-ai/brains/commit/354aefdd72cb9d89e828a57803dbcb3344bbb357) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A person can sign in to a brain through another brain they have an account on, with no passkey there. On the Account page they link their brain by its domain: that brain asks "Sign in to <host> as <name>?", and the link records their account there. Afterwards, the login page's "Sign in with your brain" signs them in, and Studio and Claude continue from that sign-in. The brain they sign in through remembers each approval and lists it on their Account page, where they can remove it. A sign-in starts only toward a brain someone here has linked, every request goes to a public address only, and the ID token's issuer, audience, nonce, signature and expiry are verified.
- Updated dependencies [[`354aefd`](https://github.com/rizom-ai/brains/commit/354aefdd72cb9d89e828a57803dbcb3344bbb357)]:
  - @brains/contracts@0.2.0-alpha.1135
  - @brains/notifications@0.2.0-alpha.1135
  - @brains/plugins@0.2.0-alpha.1135
  - @brains/db@0.2.0-alpha.1135
  - @brains/utils@0.2.0-alpha.1135

## 0.2.0-alpha.1134

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1134
  - @brains/contracts@0.2.0-alpha.1134
  - @brains/db@0.2.0-alpha.1134
  - @brains/utils@0.2.0-alpha.1134
  - @brains/plugins@0.2.0-alpha.1134

## 0.2.0-alpha.1133

### Patch Changes

- Updated dependencies [[`4f2b27d`](https://github.com/rizom-ai/brains/commit/4f2b27de12ee90c7ace0ac7580d3c8d19d0f06c1), [`0a740b1`](https://github.com/rizom-ai/brains/commit/0a740b14fb70cdc63250a2a1ab050757c90c4c61)]:
  - @brains/plugins@0.2.0-alpha.1133
  - @brains/notifications@0.2.0-alpha.1133
  - @brains/contracts@0.2.0-alpha.1133
  - @brains/db@0.2.0-alpha.1133
  - @brains/utils@0.2.0-alpha.1133

## 0.2.0-alpha.1132

### Patch Changes

- Updated dependencies [[`1c08192`](https://github.com/rizom-ai/brains/commit/1c08192d9e5f5352ed79292cda8455b145042a3a)]:
  - @brains/plugins@0.2.0-alpha.1132
  - @brains/notifications@0.2.0-alpha.1132
  - @brains/contracts@0.2.0-alpha.1132
  - @brains/db@0.2.0-alpha.1132
  - @brains/utils@0.2.0-alpha.1132

## 0.2.0-alpha.1131

### Patch Changes

- Updated dependencies [[`8577cc7`](https://github.com/rizom-ai/brains/commit/8577cc7dccc17516011e4a1dfd5b5c2db7216f54), [`fc15364`](https://github.com/rizom-ai/brains/commit/fc15364400d7064c7dee6750833197b5d54dbfbe), [`4390df3`](https://github.com/rizom-ai/brains/commit/4390df39df87dd07ee33bfa26535d443b5ea4d49)]:
  - @brains/plugins@0.2.0-alpha.1131
  - @brains/utils@0.2.0-alpha.1131
  - @brains/contracts@0.2.0-alpha.1131
  - @brains/notifications@0.2.0-alpha.1131
  - @brains/db@0.2.0-alpha.1131

## 0.2.0-alpha.1130

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1130
  - @brains/contracts@0.2.0-alpha.1130
  - @brains/db@0.2.0-alpha.1130
  - @brains/utils@0.2.0-alpha.1130
  - @brains/plugins@0.2.0-alpha.1130

## 0.2.0-alpha.1129

### Patch Changes

- Updated dependencies [[`8fa17ec`](https://github.com/rizom-ai/brains/commit/8fa17ec9e1ac7a1069534746719f9eccc976285d)]:
  - @brains/contracts@0.2.0-alpha.1129
  - @brains/plugins@0.2.0-alpha.1129
  - @brains/notifications@0.2.0-alpha.1129
  - @brains/db@0.2.0-alpha.1129
  - @brains/utils@0.2.0-alpha.1129

## 0.2.0-alpha.1128

### Patch Changes

- [#1754](https://github.com/rizom-ai/brains/pull/1754) [`bf964cd`](https://github.com/rizom-ai/brains/commit/bf964cd8116a1485ac04c77e2199d435df78f1f8) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The OAuth approval page can no longer be shown inside another site's frame, so no page can trick a signed-in user into approving a client with a hidden click. Every sign-in, setup and approval page now refuses framing and restricts which scripts and styles can run.
- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1128
  - @brains/contracts@0.2.0-alpha.1128
  - @brains/db@0.2.0-alpha.1128
  - @brains/utils@0.2.0-alpha.1128
  - @brains/plugins@0.2.0-alpha.1128

## 0.2.0-alpha.1127

### Patch Changes

- Updated dependencies [[`62e82c3`](https://github.com/rizom-ai/brains/commit/62e82c3e9f373e29f7fa914806a7c6b47712d8c7)]:
  - @brains/plugins@0.2.0-alpha.1127
  - @brains/notifications@0.2.0-alpha.1127
  - @brains/contracts@0.2.0-alpha.1127
  - @brains/db@0.2.0-alpha.1127
  - @brains/utils@0.2.0-alpha.1127

## 0.2.0-alpha.1126

### Patch Changes

- Updated dependencies [[`1efdb89`](https://github.com/rizom-ai/brains/commit/1efdb894973da76825f1fc0af3404fef9701b201)]:
  - @brains/contracts@0.2.0-alpha.1126
  - @brains/notifications@0.2.0-alpha.1126
  - @brains/plugins@0.2.0-alpha.1126
  - @brains/db@0.2.0-alpha.1126
  - @brains/utils@0.2.0-alpha.1126

## 0.2.0-alpha.1125

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1125
  - @brains/contracts@0.2.0-alpha.1125
  - @brains/db@0.2.0-alpha.1125
  - @brains/utils@0.2.0-alpha.1125
  - @brains/plugins@0.2.0-alpha.1125

## 0.2.0-alpha.1124

### Patch Changes

- Updated dependencies [[`bd301a3`](https://github.com/rizom-ai/brains/commit/bd301a3972aceadedcbd3199222e8019c200555b)]:
  - @brains/contracts@0.2.0-alpha.1124
  - @brains/notifications@0.2.0-alpha.1124
  - @brains/plugins@0.2.0-alpha.1124
  - @brains/db@0.2.0-alpha.1124
  - @brains/utils@0.2.0-alpha.1124

## 0.2.0-alpha.1123

### Patch Changes

- Updated dependencies [[`040b21f`](https://github.com/rizom-ai/brains/commit/040b21f4a609c1513a5e55ceb37b23b522d54549)]:
  - @brains/contracts@0.2.0-alpha.1123
  - @brains/notifications@0.2.0-alpha.1123
  - @brains/plugins@0.2.0-alpha.1123
  - @brains/db@0.2.0-alpha.1123
  - @brains/utils@0.2.0-alpha.1123

## 0.2.0-alpha.1122

### Patch Changes

- [#1738](https://github.com/rizom-ai/brains/pull/1738) [`a504826`](https://github.com/rizom-ai/brains/commit/a504826da681bfc38d39d5b0f6f03960c1e7600f) Thanks [@yeehaa123](https://github.com/yeehaa123)! - When several brains share localhost, the sign-in prompt now asks only for passkeys registered with the current brain. Hosted sign-in stays unchanged.
- Updated dependencies [[`143a1f9`](https://github.com/rizom-ai/brains/commit/143a1f9712905c54aa6e147626777ff6cbc6033b)]:
  - @brains/contracts@0.2.0-alpha.1122
  - @brains/notifications@0.2.0-alpha.1122
  - @brains/plugins@0.2.0-alpha.1122
  - @brains/db@0.2.0-alpha.1122
  - @brains/utils@0.2.0-alpha.1122

## 0.2.0-alpha.1121

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1121
  - @brains/contracts@0.2.0-alpha.1121
  - @brains/db@0.2.0-alpha.1121
  - @brains/utils@0.2.0-alpha.1121
  - @brains/plugins@0.2.0-alpha.1121

## 0.2.0-alpha.1120

### Patch Changes

- [#1591](https://github.com/rizom-ai/brains/pull/1591) [`e64652c`](https://github.com/rizom-ai/brains/commit/e64652c543620aabba56c6672b5f1f6bfa37e5f4) Thanks [@yeehaa123](https://github.com/yeehaa123)! - HTTP MCP now requires authentication unless you explicitly bind the brain to loopback for direct local access. Passkey login and setup pages restrict which scripts can run, expired challenges are cleaned up, and signing out requires a same-origin POST instead of following a link.
- Updated dependencies [[`e64652c`](https://github.com/rizom-ai/brains/commit/e64652c543620aabba56c6672b5f1f6bfa37e5f4)]:
  - @brains/plugins@0.2.0-alpha.1120
  - @brains/notifications@0.2.0-alpha.1120
  - @brains/contracts@0.2.0-alpha.1120
  - @brains/db@0.2.0-alpha.1120
  - @brains/utils@0.2.0-alpha.1120

## 0.2.0-alpha.1119

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1119
  - @brains/contracts@0.2.0-alpha.1119
  - @brains/db@0.2.0-alpha.1119
  - @brains/utils@0.2.0-alpha.1119
  - @brains/plugins@0.2.0-alpha.1119

## 0.2.0-alpha.1118

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1118
  - @brains/contracts@0.2.0-alpha.1118
  - @brains/db@0.2.0-alpha.1118
  - @brains/utils@0.2.0-alpha.1118
  - @brains/plugins@0.2.0-alpha.1118

## 0.2.0-alpha.1117

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1117
  - @brains/contracts@0.2.0-alpha.1117
  - @brains/db@0.2.0-alpha.1117
  - @brains/utils@0.2.0-alpha.1117
  - @brains/plugins@0.2.0-alpha.1117

## 0.2.0-alpha.1116

### Patch Changes

- Updated dependencies [[`74c4996`](https://github.com/rizom-ai/brains/commit/74c49968932f9957858d3a8c3e9c32e7704ae0ec)]:
  - @brains/contracts@0.2.0-alpha.1116
  - @brains/notifications@0.2.0-alpha.1116
  - @brains/plugins@0.2.0-alpha.1116
  - @brains/db@0.2.0-alpha.1116
  - @brains/utils@0.2.0-alpha.1116

## 0.2.0-alpha.1115

### Patch Changes

- Updated dependencies [[`2fca348`](https://github.com/rizom-ai/brains/commit/2fca348baaf9a2742fa04482656a346f756cf4fa)]:
  - @brains/plugins@0.2.0-alpha.1115
  - @brains/notifications@0.2.0-alpha.1115
  - @brains/contracts@0.2.0-alpha.1115
  - @brains/db@0.2.0-alpha.1115
  - @brains/utils@0.2.0-alpha.1115

## 0.2.0-alpha.1114

### Patch Changes

- [#1573](https://github.com/rizom-ai/brains/pull/1573) [`9e2c451`](https://github.com/rizom-ai/brains/commit/9e2c4517c7808e3859eeb6ab7a8234bdf4277f97) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Site previews now require login by default. Sign in with your usual passkey to return to the page you opened. Signing out also closes preview access. To share the entire preview, including drafts, set `http.previewRequiresLogin: false` in `brain.yaml` and restart the brain.
- Updated dependencies [[`9e2c451`](https://github.com/rizom-ai/brains/commit/9e2c4517c7808e3859eeb6ab7a8234bdf4277f97)]:
  - @brains/plugins@0.2.0-alpha.1114
  - @brains/notifications@0.2.0-alpha.1114
  - @brains/contracts@0.2.0-alpha.1114
  - @brains/db@0.2.0-alpha.1114
  - @brains/utils@0.2.0-alpha.1114

## 0.2.0-alpha.1113

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1113
  - @brains/contracts@0.2.0-alpha.1113
  - @brains/db@0.2.0-alpha.1113
  - @brains/utils@0.2.0-alpha.1113
  - @brains/plugins@0.2.0-alpha.1113

## 0.2.0-alpha.1112

### Patch Changes

- Updated dependencies [[`919f784`](https://github.com/rizom-ai/brains/commit/919f784bf24a40f1a3ac1413cd9107a8c7273219)]:
  - @brains/plugins@0.2.0-alpha.1112
  - @brains/notifications@0.2.0-alpha.1112
  - @brains/contracts@0.2.0-alpha.1112
  - @brains/db@0.2.0-alpha.1112
  - @brains/utils@0.2.0-alpha.1112

## 0.2.0-alpha.1111

### Patch Changes

- Updated dependencies [[`c5ce6a8`](https://github.com/rizom-ai/brains/commit/c5ce6a845245433ae7298adecf2a6edf5172beec)]:
  - @brains/plugins@0.2.0-alpha.1111
  - @brains/notifications@0.2.0-alpha.1111
  - @brains/contracts@0.2.0-alpha.1111
  - @brains/db@0.2.0-alpha.1111
  - @brains/utils@0.2.0-alpha.1111

## 0.2.0-alpha.1110

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.1110
  - @brains/notifications@0.2.0-alpha.1110
  - @brains/contracts@0.2.0-alpha.1110
  - @brains/db@0.2.0-alpha.1110
  - @brains/utils@0.2.0-alpha.1110

## 0.2.0-alpha.1109

### Patch Changes

- Updated dependencies [[`6982937`](https://github.com/rizom-ai/brains/commit/69829371a0474cd402d24dcfa1eba6a6797a25e4)]:
  - @brains/plugins@0.2.0-alpha.1109
  - @brains/utils@0.2.0-alpha.1109
  - @brains/notifications@0.2.0-alpha.1109
  - @brains/contracts@0.2.0-alpha.1109
  - @brains/db@0.2.0-alpha.1109

## 0.2.0-alpha.1108

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1108
  - @brains/contracts@0.2.0-alpha.1108
  - @brains/db@0.2.0-alpha.1108
  - @brains/utils@0.2.0-alpha.1108
  - @brains/plugins@0.2.0-alpha.1108

## 0.2.0-alpha.1107

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1107
  - @brains/contracts@0.2.0-alpha.1107
  - @brains/db@0.2.0-alpha.1107
  - @brains/utils@0.2.0-alpha.1107
  - @brains/plugins@0.2.0-alpha.1107

## 0.2.0-alpha.1106

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1106
  - @brains/contracts@0.2.0-alpha.1106
  - @brains/db@0.2.0-alpha.1106
  - @brains/utils@0.2.0-alpha.1106
  - @brains/plugins@0.2.0-alpha.1106

## 0.2.0-alpha.1105

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1105
  - @brains/contracts@0.2.0-alpha.1105
  - @brains/db@0.2.0-alpha.1105
  - @brains/utils@0.2.0-alpha.1105
  - @brains/plugins@0.2.0-alpha.1105

## 0.2.0-alpha.1104

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1104
  - @brains/contracts@0.2.0-alpha.1104
  - @brains/db@0.2.0-alpha.1104
  - @brains/utils@0.2.0-alpha.1104
  - @brains/plugins@0.2.0-alpha.1104

## 0.2.0-alpha.1103

### Patch Changes

- Updated dependencies [[`2ebdae5`](https://github.com/rizom-ai/brains/commit/2ebdae567dee2d60291ef300987225b18503512e)]:
  - @brains/plugins@0.2.0-alpha.1103
  - @brains/notifications@0.2.0-alpha.1103
  - @brains/contracts@0.2.0-alpha.1103
  - @brains/db@0.2.0-alpha.1103
  - @brains/utils@0.2.0-alpha.1103

## 0.2.0-alpha.1102

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1102
  - @brains/contracts@0.2.0-alpha.1102
  - @brains/db@0.2.0-alpha.1102
  - @brains/utils@0.2.0-alpha.1102
  - @brains/plugins@0.2.0-alpha.1102

## 0.2.0-alpha.1101

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1101
  - @brains/contracts@0.2.0-alpha.1101
  - @brains/db@0.2.0-alpha.1101
  - @brains/utils@0.2.0-alpha.1101
  - @brains/plugins@0.2.0-alpha.1101

## 0.2.0-alpha.1100

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1100
  - @brains/contracts@0.2.0-alpha.1100
  - @brains/db@0.2.0-alpha.1100
  - @brains/utils@0.2.0-alpha.1100
  - @brains/plugins@0.2.0-alpha.1100

## 0.2.0-alpha.1099

### Patch Changes

- Updated dependencies [[`a7562b8`](https://github.com/rizom-ai/brains/commit/a7562b8f2376be13122bbbea845185cac91b3602)]:
  - @brains/plugins@0.2.0-alpha.1099
  - @brains/notifications@0.2.0-alpha.1099
  - @brains/contracts@0.2.0-alpha.1099
  - @brains/db@0.2.0-alpha.1099
  - @brains/utils@0.2.0-alpha.1099

## 0.2.0-alpha.1098

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1098
  - @brains/contracts@0.2.0-alpha.1098
  - @brains/db@0.2.0-alpha.1098
  - @brains/utils@0.2.0-alpha.1098
  - @brains/plugins@0.2.0-alpha.1098

## 0.2.0-alpha.1097

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1097
  - @brains/contracts@0.2.0-alpha.1097
  - @brains/db@0.2.0-alpha.1097
  - @brains/utils@0.2.0-alpha.1097
  - @brains/plugins@0.2.0-alpha.1097

## 0.2.0-alpha.1096

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1096
  - @brains/contracts@0.2.0-alpha.1096
  - @brains/db@0.2.0-alpha.1096
  - @brains/utils@0.2.0-alpha.1096
  - @brains/plugins@0.2.0-alpha.1096

## 0.2.0-alpha.1095

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1095
  - @brains/contracts@0.2.0-alpha.1095
  - @brains/db@0.2.0-alpha.1095
  - @brains/utils@0.2.0-alpha.1095
  - @brains/plugins@0.2.0-alpha.1095

## 0.2.0-alpha.1094

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1094
  - @brains/contracts@0.2.0-alpha.1094
  - @brains/db@0.2.0-alpha.1094
  - @brains/utils@0.2.0-alpha.1094
  - @brains/plugins@0.2.0-alpha.1094

## 0.2.0-alpha.1093

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.1093
  - @brains/notifications@0.2.0-alpha.1093
  - @brains/contracts@0.2.0-alpha.1093
  - @brains/db@0.2.0-alpha.1093
  - @brains/utils@0.2.0-alpha.1093

## 0.2.0-alpha.1092

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1092
  - @brains/contracts@0.2.0-alpha.1092
  - @brains/db@0.2.0-alpha.1092
  - @brains/utils@0.2.0-alpha.1092
  - @brains/plugins@0.2.0-alpha.1092

## 0.2.0-alpha.1091

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1091
  - @brains/contracts@0.2.0-alpha.1091
  - @brains/db@0.2.0-alpha.1091
  - @brains/utils@0.2.0-alpha.1091
  - @brains/plugins@0.2.0-alpha.1091

## 0.2.0-alpha.1090

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1090
  - @brains/contracts@0.2.0-alpha.1090
  - @brains/db@0.2.0-alpha.1090
  - @brains/utils@0.2.0-alpha.1090
  - @brains/plugins@0.2.0-alpha.1090

## 0.2.0-alpha.1089

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1089
  - @brains/contracts@0.2.0-alpha.1089
  - @brains/db@0.2.0-alpha.1089
  - @brains/utils@0.2.0-alpha.1089
  - @brains/plugins@0.2.0-alpha.1089

## 0.2.0-alpha.1088

### Patch Changes

- [#1612](https://github.com/rizom-ai/brains/pull/1612) [`ae3ad16`](https://github.com/rizom-ai/brains/commit/ae3ad161556d61bd3167735d69b67736df6e1a47) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Fix passkey setup for invitations delivered through Matrix and other registered channels. Registration checks that the channel is still registered and the delivery address matches the invited identity. Resend older invitations to mixed-case non-email addresses so their delivery receipts preserve the original case.
- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1088
  - @brains/contracts@0.2.0-alpha.1088
  - @brains/db@0.2.0-alpha.1088
  - @brains/utils@0.2.0-alpha.1088
  - @brains/plugins@0.2.0-alpha.1088

## 0.2.0-alpha.1087

### Patch Changes

- [#1611](https://github.com/rizom-ai/brains/pull/1611) [`e0a6a45`](https://github.com/rizom-ai/brains/commit/e0a6a45cdc499460e994d69f6a722ceb2b542814) Thanks [@yeehaa123](https://github.com/yeehaa123)! - After a local restore, approving startup no longer restarts queued publications or unfinished invitation emails. Saved publication receipts are recorded without resending. Check the provider before retrying a failed publication or resending an invitation individually.
- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1087
  - @brains/contracts@0.2.0-alpha.1087
  - @brains/db@0.2.0-alpha.1087
  - @brains/utils@0.2.0-alpha.1087
  - @brains/plugins@0.2.0-alpha.1087

## 0.2.0-alpha.1086

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1086
  - @brains/contracts@0.2.0-alpha.1086
  - @brains/db@0.2.0-alpha.1086
  - @brains/utils@0.2.0-alpha.1086
  - @brains/plugins@0.2.0-alpha.1086

## 0.2.0-alpha.1085

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1085
  - @brains/contracts@0.2.0-alpha.1085
  - @brains/db@0.2.0-alpha.1085
  - @brains/utils@0.2.0-alpha.1085
  - @brains/plugins@0.2.0-alpha.1085

## 0.2.0-alpha.1084

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1084
  - @brains/contracts@0.2.0-alpha.1084
  - @brains/db@0.2.0-alpha.1084
  - @brains/utils@0.2.0-alpha.1084
  - @brains/plugins@0.2.0-alpha.1084

## 0.2.0-alpha.1083

### Patch Changes

- [#1604](https://github.com/rizom-ai/brains/pull/1604) [`f6f4f56`](https://github.com/rizom-ai/brains/commit/f6f4f56769204125190504dbff97c5a004db7435) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `brain restore` invalidates old sessions, setup links, Drive app passwords and OAuth tokens before publishing the restored directory. Sign in again after reviewing access, reconnect OAuth clients and create new Drive passwords. Passkeys, accounts and the A2A peer identity are preserved. The original brain and its encrypted backup are not changed.
- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1083
  - @brains/contracts@0.2.0-alpha.1083
  - @brains/db@0.2.0-alpha.1083
  - @brains/utils@0.2.0-alpha.1083
  - @brains/plugins@0.2.0-alpha.1083

## 0.2.0-alpha.1082

### Patch Changes

- [#1605](https://github.com/rizom-ai/brains/pull/1605) [`1f17b89`](https://github.com/rizom-ai/brains/commit/1f17b8915c79a253386e1b5e748605dcf6c07117) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Admins can share a note, reference page, PDF or EPUB with an individual reader without changing the reader’s role or the item’s visibility. Readers can open and search those items in **Account → Shared with me**. Readers who already have Chat access can ask about selected items in a separate private conversation when encryption is configured. Revoking access also hides replies and summaries that depended on it.
- Updated dependencies [[`1f17b89`](https://github.com/rizom-ai/brains/commit/1f17b8915c79a253386e1b5e748605dcf6c07117)]:
  - @brains/contracts@0.2.0-alpha.1082
  - @brains/plugins@0.2.0-alpha.1082
  - @brains/notifications@0.2.0-alpha.1082
  - @brains/db@0.2.0-alpha.1082
  - @brains/utils@0.2.0-alpha.1082

## 0.2.0-alpha.1081

### Patch Changes

- [#1602](https://github.com/rizom-ai/brains/pull/1602) [`5c03105`](https://github.com/rizom-ai/brains/commit/5c0310522449834525e5f81b8610f9d232a26757) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Explain that a manually sent invitation only works after the administrator confirms delivery. Show the next step on the invitation receipt and when reviewing a pending invitation. Check delivery before asking the browser to save a passkey and again at registration.
- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.1081
  - @brains/notifications@0.2.0-alpha.1081
  - @brains/contracts@0.2.0-alpha.1081
  - @brains/db@0.2.0-alpha.1081
  - @brains/utils@0.2.0-alpha.1081

## 0.2.0-alpha.1080

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1080
  - @brains/contracts@0.2.0-alpha.1080
  - @brains/db@0.2.0-alpha.1080
  - @brains/utils@0.2.0-alpha.1080
  - @brains/plugins@0.2.0-alpha.1080

## 0.2.0-alpha.1079

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1079
  - @brains/contracts@0.2.0-alpha.1079
  - @brains/db@0.2.0-alpha.1079
  - @brains/utils@0.2.0-alpha.1079
  - @brains/plugins@0.2.0-alpha.1079

## 0.2.0-alpha.1078

### Patch Changes

- Updated dependencies [[`c53253a`](https://github.com/rizom-ai/brains/commit/c53253a7383761cbee96e4ce7a800897d22090c2)]:
  - @brains/notifications@0.2.0-alpha.1078
  - @brains/contracts@0.2.0-alpha.1078
  - @brains/db@0.2.0-alpha.1078
  - @brains/utils@0.2.0-alpha.1078
  - @brains/plugins@0.2.0-alpha.1078

## 0.2.0-alpha.1077

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1077
  - @brains/contracts@0.2.0-alpha.1077
  - @brains/db@0.2.0-alpha.1077
  - @brains/utils@0.2.0-alpha.1077
  - @brains/plugins@0.2.0-alpha.1077

## 0.2.0-alpha.1076

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1076
  - @brains/contracts@0.2.0-alpha.1076
  - @brains/db@0.2.0-alpha.1076
  - @brains/utils@0.2.0-alpha.1076
  - @brains/plugins@0.2.0-alpha.1076

## 0.2.0-alpha.1075

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1075
  - @brains/contracts@0.2.0-alpha.1075
  - @brains/db@0.2.0-alpha.1075
  - @brains/utils@0.2.0-alpha.1075
  - @brains/plugins@0.2.0-alpha.1075

## 0.2.0-alpha.1074

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1074
  - @brains/contracts@0.2.0-alpha.1074
  - @brains/db@0.2.0-alpha.1074
  - @brains/utils@0.2.0-alpha.1074
  - @brains/plugins@0.2.0-alpha.1074

## 0.2.0-alpha.1073

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1073
  - @brains/contracts@0.2.0-alpha.1073
  - @brains/db@0.2.0-alpha.1073
  - @brains/utils@0.2.0-alpha.1073
  - @brains/plugins@0.2.0-alpha.1073

## 0.2.0-alpha.1072

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1072
  - @brains/contracts@0.2.0-alpha.1072
  - @brains/db@0.2.0-alpha.1072
  - @brains/utils@0.2.0-alpha.1072
  - @brains/plugins@0.2.0-alpha.1072

## 0.2.0-alpha.1071

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1071
  - @brains/contracts@0.2.0-alpha.1071
  - @brains/db@0.2.0-alpha.1071
  - @brains/utils@0.2.0-alpha.1071
  - @brains/plugins@0.2.0-alpha.1071

## 0.2.0-alpha.1070

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1070
  - @brains/contracts@0.2.0-alpha.1070
  - @brains/db@0.2.0-alpha.1070
  - @brains/utils@0.2.0-alpha.1070
  - @brains/plugins@0.2.0-alpha.1070

## 0.2.0-alpha.1069

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1069
  - @brains/contracts@0.2.0-alpha.1069
  - @brains/db@0.2.0-alpha.1069
  - @brains/utils@0.2.0-alpha.1069
  - @brains/plugins@0.2.0-alpha.1069

## 0.2.0-alpha.1068

### Patch Changes

- Updated dependencies [[`ce22989`](https://github.com/rizom-ai/brains/commit/ce22989793927184f25e0b755df7cb52dfb73d7a)]:
  - @brains/contracts@0.2.0-alpha.1068
  - @brains/plugins@0.2.0-alpha.1068
  - @brains/notifications@0.2.0-alpha.1068
  - @brains/db@0.2.0-alpha.1068
  - @brains/utils@0.2.0-alpha.1068

## 0.2.0-alpha.1067

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.1067
  - @brains/notifications@0.2.0-alpha.1067
  - @brains/contracts@0.2.0-alpha.1067
  - @brains/db@0.2.0-alpha.1067
  - @brains/utils@0.2.0-alpha.1067

## 0.2.0-alpha.1066

### Patch Changes

- Updated dependencies [[`f21ca58`](https://github.com/rizom-ai/brains/commit/f21ca589fe5219ef5e0850f33c6175e955716353)]:
  - @brains/utils@0.2.0-alpha.1066
  - @brains/plugins@0.2.0-alpha.1066
  - @brains/contracts@0.2.0-alpha.1066
  - @brains/db@0.2.0-alpha.1066
  - @brains/notifications@0.2.0-alpha.1066

## 0.2.0-alpha.1065

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1065
  - @brains/contracts@0.2.0-alpha.1065
  - @brains/db@0.2.0-alpha.1065
  - @brains/utils@0.2.0-alpha.1065
  - @brains/plugins@0.2.0-alpha.1065

## 0.2.0-alpha.1064

### Patch Changes

- [#1545](https://github.com/rizom-ai/brains/pull/1545) [`510f89f`](https://github.com/rizom-ai/brains/commit/510f89f7c9552d7a6eaba7ea08d30d777d717a25) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The sign-in and passkey setup pages now encode the values they embed, and the path a brain returns you to after signing in or out is always a path on that brain; anything else falls back to the home page. Auth pages are also served with `X-Content-Type-Options: nosniff`.
- Updated dependencies [[`fe26752`](https://github.com/rizom-ai/brains/commit/fe267520aa91cd58c9c52c692aed36bd878e714b)]:
  - @brains/utils@0.2.0-alpha.1064
  - @brains/contracts@0.2.0-alpha.1064
  - @brains/db@0.2.0-alpha.1064
  - @brains/plugins@0.2.0-alpha.1064
  - @brains/notifications@0.2.0-alpha.1064

## 0.2.0-alpha.1063

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1063
  - @brains/contracts@0.2.0-alpha.1063
  - @brains/db@0.2.0-alpha.1063
  - @brains/utils@0.2.0-alpha.1063
  - @brains/plugins@0.2.0-alpha.1063

## 0.2.0-alpha.1062

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1062
  - @brains/contracts@0.2.0-alpha.1062
  - @brains/db@0.2.0-alpha.1062
  - @brains/utils@0.2.0-alpha.1062
  - @brains/plugins@0.2.0-alpha.1062

## 0.2.0-alpha.1061

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1061
  - @brains/contracts@0.2.0-alpha.1061
  - @brains/db@0.2.0-alpha.1061
  - @brains/utils@0.2.0-alpha.1061
  - @brains/plugins@0.2.0-alpha.1061

## 0.2.0-alpha.1060

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1060
  - @brains/contracts@0.2.0-alpha.1060
  - @brains/db@0.2.0-alpha.1060
  - @brains/utils@0.2.0-alpha.1060
  - @brains/plugins@0.2.0-alpha.1060

## 0.2.0-alpha.1059

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1059
  - @brains/contracts@0.2.0-alpha.1059
  - @brains/db@0.2.0-alpha.1059
  - @brains/utils@0.2.0-alpha.1059
  - @brains/plugins@0.2.0-alpha.1059

## 0.2.0-alpha.1058

### Patch Changes

- [#1542](https://github.com/rizom-ai/brains/pull/1542) [`1bbfe78`](https://github.com/rizom-ai/brains/commit/1bbfe7852ee4d3d3b847453387a2695fdaf594bf) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Turn on notifications in Studio Account for new Inbox items (Admins) and your own Chat approval requests. Notifications hide the details and open Studio for review. Notifications are opt-in per browser, survive session expiry, and stop on sign-out or revocation. They require a supported browser and deployment encryption key.
- Updated dependencies [[`1bbfe78`](https://github.com/rizom-ai/brains/commit/1bbfe7852ee4d3d3b847453387a2695fdaf594bf)]:
  - @brains/plugins@0.2.0-alpha.1058
  - @brains/contracts@0.2.0-alpha.1058
  - @brains/notifications@0.2.0-alpha.1058
  - @brains/db@0.2.0-alpha.1058
  - @brains/utils@0.2.0-alpha.1058

## 0.2.0-alpha.1057

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1057
  - @brains/contracts@0.2.0-alpha.1057
  - @brains/db@0.2.0-alpha.1057
  - @brains/utils@0.2.0-alpha.1057
  - @brains/plugins@0.2.0-alpha.1057

## 0.2.0-alpha.1056

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1056
  - @brains/contracts@0.2.0-alpha.1056
  - @brains/db@0.2.0-alpha.1056
  - @brains/utils@0.2.0-alpha.1056
  - @brains/plugins@0.2.0-alpha.1056

## 0.2.0-alpha.1055

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.1055
  - @brains/notifications@0.2.0-alpha.1055
  - @brains/contracts@0.2.0-alpha.1055
  - @brains/db@0.2.0-alpha.1055
  - @brains/utils@0.2.0-alpha.1055

## 0.2.0-alpha.1054

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1054
  - @brains/contracts@0.2.0-alpha.1054
  - @brains/db@0.2.0-alpha.1054
  - @brains/utils@0.2.0-alpha.1054
  - @brains/plugins@0.2.0-alpha.1054

## 0.2.0-alpha.1053

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.1053
  - @brains/notifications@0.2.0-alpha.1053
  - @brains/contracts@0.2.0-alpha.1053
  - @brains/db@0.2.0-alpha.1053
  - @brains/utils@0.2.0-alpha.1053

## 0.2.0-alpha.1052

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1052
  - @brains/contracts@0.2.0-alpha.1052
  - @brains/db@0.2.0-alpha.1052
  - @brains/utils@0.2.0-alpha.1052
  - @brains/plugins@0.2.0-alpha.1052

## 0.2.0-alpha.1051

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1051
  - @brains/contracts@0.2.0-alpha.1051
  - @brains/db@0.2.0-alpha.1051
  - @brains/utils@0.2.0-alpha.1051
  - @brains/plugins@0.2.0-alpha.1051

## 0.2.0-alpha.1050

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1050
  - @brains/contracts@0.2.0-alpha.1050
  - @brains/db@0.2.0-alpha.1050
  - @brains/utils@0.2.0-alpha.1050
  - @brains/plugins@0.2.0-alpha.1050

## 0.2.0-alpha.1049

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1049
  - @brains/contracts@0.2.0-alpha.1049
  - @brains/db@0.2.0-alpha.1049
  - @brains/utils@0.2.0-alpha.1049
  - @brains/plugins@0.2.0-alpha.1049

## 0.2.0-alpha.1048

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1048
  - @brains/contracts@0.2.0-alpha.1048
  - @brains/db@0.2.0-alpha.1048
  - @brains/utils@0.2.0-alpha.1048
  - @brains/plugins@0.2.0-alpha.1048

## 0.2.0-alpha.1047

### Patch Changes

- Updated dependencies [[`5989bc9`](https://github.com/rizom-ai/brains/commit/5989bc94c422c0990e06a233460700ee3e191c99)]:
  - @brains/utils@0.2.0-alpha.1047
  - @brains/contracts@0.2.0-alpha.1047
  - @brains/db@0.2.0-alpha.1047
  - @brains/plugins@0.2.0-alpha.1047
  - @brains/notifications@0.2.0-alpha.1047

## 0.2.0-alpha.1046

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1046
  - @brains/contracts@0.2.0-alpha.1046
  - @brains/db@0.2.0-alpha.1046
  - @brains/utils@0.2.0-alpha.1046
  - @brains/plugins@0.2.0-alpha.1046

## 0.2.0-alpha.1045

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1045
  - @brains/contracts@0.2.0-alpha.1045
  - @brains/db@0.2.0-alpha.1045
  - @brains/utils@0.2.0-alpha.1045
  - @brains/plugins@0.2.0-alpha.1045

## 0.2.0-alpha.1044

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1044
  - @brains/contracts@0.2.0-alpha.1044
  - @brains/db@0.2.0-alpha.1044
  - @brains/utils@0.2.0-alpha.1044
  - @brains/plugins@0.2.0-alpha.1044

## 0.2.0-alpha.1043

### Patch Changes

- Updated dependencies [[`a48b5fb`](https://github.com/rizom-ai/brains/commit/a48b5fb00680c1c259ef1bb4f8233b6fde8f4604)]:
  - @brains/contracts@0.2.0-alpha.1043
  - @brains/notifications@0.2.0-alpha.1043
  - @brains/plugins@0.2.0-alpha.1043
  - @brains/db@0.2.0-alpha.1043
  - @brains/utils@0.2.0-alpha.1043

## 0.2.0-alpha.1042

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1042
  - @brains/contracts@0.2.0-alpha.1042
  - @brains/db@0.2.0-alpha.1042
  - @brains/utils@0.2.0-alpha.1042
  - @brains/plugins@0.2.0-alpha.1042

## 0.2.0-alpha.1041

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1041
  - @brains/contracts@0.2.0-alpha.1041
  - @brains/db@0.2.0-alpha.1041
  - @brains/utils@0.2.0-alpha.1041
  - @brains/plugins@0.2.0-alpha.1041

## 0.2.0-alpha.1040

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1040
  - @brains/contracts@0.2.0-alpha.1040
  - @brains/db@0.2.0-alpha.1040
  - @brains/utils@0.2.0-alpha.1040
  - @brains/plugins@0.2.0-alpha.1040

## 0.2.0-alpha.1039

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1039
  - @brains/contracts@0.2.0-alpha.1039
  - @brains/db@0.2.0-alpha.1039
  - @brains/utils@0.2.0-alpha.1039
  - @brains/plugins@0.2.0-alpha.1039

## 0.2.0-alpha.1038

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1038
  - @brains/contracts@0.2.0-alpha.1038
  - @brains/db@0.2.0-alpha.1038
  - @brains/utils@0.2.0-alpha.1038
  - @brains/plugins@0.2.0-alpha.1038

## 0.2.0-alpha.1037

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1037
  - @brains/contracts@0.2.0-alpha.1037
  - @brains/db@0.2.0-alpha.1037
  - @brains/utils@0.2.0-alpha.1037
  - @brains/plugins@0.2.0-alpha.1037

## 0.2.0-alpha.1036

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1036
  - @brains/contracts@0.2.0-alpha.1036
  - @brains/db@0.2.0-alpha.1036
  - @brains/utils@0.2.0-alpha.1036
  - @brains/plugins@0.2.0-alpha.1036

## 0.2.0-alpha.1035

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1035
  - @brains/contracts@0.2.0-alpha.1035
  - @brains/db@0.2.0-alpha.1035
  - @brains/utils@0.2.0-alpha.1035
  - @brains/plugins@0.2.0-alpha.1035

## 0.2.0-alpha.1034

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1034
  - @brains/contracts@0.2.0-alpha.1034
  - @brains/db@0.2.0-alpha.1034
  - @brains/utils@0.2.0-alpha.1034
  - @brains/plugins@0.2.0-alpha.1034

## 0.2.0-alpha.1033

### Patch Changes

- Updated dependencies [[`5507ad0`](https://github.com/rizom-ai/brains/commit/5507ad0ffbcfd06c26f6e6e428c3be6fc00882e3)]:
  - @brains/plugins@0.2.0-alpha.1033
  - @brains/notifications@0.2.0-alpha.1033
  - @brains/contracts@0.2.0-alpha.1033
  - @brains/db@0.2.0-alpha.1033
  - @brains/utils@0.2.0-alpha.1033

## 0.2.0-alpha.1032

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1032
  - @brains/contracts@0.2.0-alpha.1032
  - @brains/db@0.2.0-alpha.1032
  - @brains/utils@0.2.0-alpha.1032
  - @brains/plugins@0.2.0-alpha.1032

## 0.2.0-alpha.1031

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.1031
  - @brains/notifications@0.2.0-alpha.1031
  - @brains/contracts@0.2.0-alpha.1031
  - @brains/db@0.2.0-alpha.1031
  - @brains/utils@0.2.0-alpha.1031

## 0.2.0-alpha.1030

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1030
  - @brains/contracts@0.2.0-alpha.1030
  - @brains/db@0.2.0-alpha.1030
  - @brains/utils@0.2.0-alpha.1030
  - @brains/plugins@0.2.0-alpha.1030

## 0.2.0-alpha.1029

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1029
  - @brains/contracts@0.2.0-alpha.1029
  - @brains/db@0.2.0-alpha.1029
  - @brains/utils@0.2.0-alpha.1029
  - @brains/plugins@0.2.0-alpha.1029

## 0.2.0-alpha.1028

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1028
  - @brains/contracts@0.2.0-alpha.1028
  - @brains/db@0.2.0-alpha.1028
  - @brains/utils@0.2.0-alpha.1028
  - @brains/plugins@0.2.0-alpha.1028

## 0.2.0-alpha.1027

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1027
  - @brains/contracts@0.2.0-alpha.1027
  - @brains/db@0.2.0-alpha.1027
  - @brains/utils@0.2.0-alpha.1027
  - @brains/plugins@0.2.0-alpha.1027

## 0.2.0-alpha.1026

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1026
  - @brains/contracts@0.2.0-alpha.1026
  - @brains/db@0.2.0-alpha.1026
  - @brains/utils@0.2.0-alpha.1026
  - @brains/plugins@0.2.0-alpha.1026

## 0.2.0-alpha.1025

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1025
  - @brains/contracts@0.2.0-alpha.1025
  - @brains/db@0.2.0-alpha.1025
  - @brains/utils@0.2.0-alpha.1025
  - @brains/plugins@0.2.0-alpha.1025

## 0.2.0-alpha.1024

### Patch Changes

- Updated dependencies [[`9b9302f`](https://github.com/rizom-ai/brains/commit/9b9302f552afc2f80387ec3e162d425e4d287b54)]:
  - @brains/contracts@0.2.0-alpha.1024
  - @brains/notifications@0.2.0-alpha.1024
  - @brains/plugins@0.2.0-alpha.1024
  - @brains/db@0.2.0-alpha.1024
  - @brains/utils@0.2.0-alpha.1024

## 0.2.0-alpha.1023

### Patch Changes

- Updated dependencies [[`46eec78`](https://github.com/rizom-ai/brains/commit/46eec78f15d95e670f33b5970236c292dc768b50)]:
  - @brains/contracts@0.2.0-alpha.1023
  - @brains/notifications@0.2.0-alpha.1023
  - @brains/plugins@0.2.0-alpha.1023
  - @brains/db@0.2.0-alpha.1023
  - @brains/utils@0.2.0-alpha.1023

## 0.2.0-alpha.1022

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1022
  - @brains/contracts@0.2.0-alpha.1022
  - @brains/db@0.2.0-alpha.1022
  - @brains/utils@0.2.0-alpha.1022
  - @brains/plugins@0.2.0-alpha.1022

## 0.2.0-alpha.1021

### Patch Changes

- Updated dependencies [[`3987c2c`](https://github.com/rizom-ai/brains/commit/3987c2c7143f1f9190dd14085ef73e2675d47918)]:
  - @brains/contracts@0.2.0-alpha.1021
  - @brains/plugins@0.2.0-alpha.1021
  - @brains/notifications@0.2.0-alpha.1021
  - @brains/db@0.2.0-alpha.1021
  - @brains/utils@0.2.0-alpha.1021

## 0.2.0-alpha.1020

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1020
  - @brains/contracts@0.2.0-alpha.1020
  - @brains/db@0.2.0-alpha.1020
  - @brains/utils@0.2.0-alpha.1020
  - @brains/plugins@0.2.0-alpha.1020

## 0.2.0-alpha.1019

### Patch Changes

- Updated dependencies [[`69f451a`](https://github.com/rizom-ai/brains/commit/69f451abdf85faa4e62784b3d98be576de990dee)]:
  - @brains/plugins@0.2.0-alpha.1019
  - @brains/contracts@0.2.0-alpha.1019
  - @brains/notifications@0.2.0-alpha.1019
  - @brains/db@0.2.0-alpha.1019
  - @brains/utils@0.2.0-alpha.1019

## 0.2.0-alpha.1018

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1018
  - @brains/contracts@0.2.0-alpha.1018
  - @brains/db@0.2.0-alpha.1018
  - @brains/utils@0.2.0-alpha.1018
  - @brains/plugins@0.2.0-alpha.1018

## 0.2.0-alpha.1017

### Patch Changes

- Updated dependencies [[`e30222b`](https://github.com/rizom-ai/brains/commit/e30222bd3016aec284cdc161a3117bacede3914c)]:
  - @brains/contracts@0.2.0-alpha.1017
  - @brains/plugins@0.2.0-alpha.1017
  - @brains/notifications@0.2.0-alpha.1017
  - @brains/db@0.2.0-alpha.1017
  - @brains/utils@0.2.0-alpha.1017

## 0.2.0-alpha.1016

### Patch Changes

- Updated dependencies [[`6bb1f13`](https://github.com/rizom-ai/brains/commit/6bb1f135db047e369057e4d1e77bf71e4bc1a866)]:
  - @brains/plugins@0.2.0-alpha.1016
  - @brains/notifications@0.2.0-alpha.1016
  - @brains/contracts@0.2.0-alpha.1016
  - @brains/db@0.2.0-alpha.1016
  - @brains/utils@0.2.0-alpha.1016

## 0.2.0-alpha.1015

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1015
  - @brains/contracts@0.2.0-alpha.1015
  - @brains/db@0.2.0-alpha.1015
  - @brains/utils@0.2.0-alpha.1015
  - @brains/plugins@0.2.0-alpha.1015

## 0.2.0-alpha.1014

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1014
  - @brains/contracts@0.2.0-alpha.1014
  - @brains/db@0.2.0-alpha.1014
  - @brains/utils@0.2.0-alpha.1014
  - @brains/plugins@0.2.0-alpha.1014

## 0.2.0-alpha.1013

### Patch Changes

- Updated dependencies [[`a1107a0`](https://github.com/rizom-ai/brains/commit/a1107a0b7fbb1ff9f70f9c654732113c8a589f16)]:
  - @brains/plugins@0.2.0-alpha.1013
  - @brains/contracts@0.2.0-alpha.1013
  - @brains/notifications@0.2.0-alpha.1013
  - @brains/db@0.2.0-alpha.1013
  - @brains/utils@0.2.0-alpha.1013

## 0.2.0-alpha.1012

### Patch Changes

- Updated dependencies [[`c375c00`](https://github.com/rizom-ai/brains/commit/c375c006135f3d1e87b65e7f3334de9b4721d415)]:
  - @brains/contracts@0.2.0-alpha.1012
  - @brains/plugins@0.2.0-alpha.1012
  - @brains/notifications@0.2.0-alpha.1012
  - @brains/db@0.2.0-alpha.1012
  - @brains/utils@0.2.0-alpha.1012

## 0.2.0-alpha.1011

### Patch Changes

- Updated dependencies [[`e98aa6c`](https://github.com/rizom-ai/brains/commit/e98aa6c6724196355561fb802abb6d4419844c7a)]:
  - @brains/utils@0.2.0-alpha.1011
  - @brains/contracts@0.2.0-alpha.1011
  - @brains/db@0.2.0-alpha.1011
  - @brains/plugins@0.2.0-alpha.1011
  - @brains/notifications@0.2.0-alpha.1011

## 0.2.0-alpha.1010

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.1010
  - @brains/notifications@0.2.0-alpha.1010
  - @brains/contracts@0.2.0-alpha.1010
  - @brains/db@0.2.0-alpha.1010
  - @brains/utils@0.2.0-alpha.1010

## 0.2.0-alpha.1009

### Patch Changes

- Updated dependencies [[`04ff979`](https://github.com/rizom-ai/brains/commit/04ff979c91c7d27c02f775d86623f58515f59264), [`f0350f4`](https://github.com/rizom-ai/brains/commit/f0350f4cd30eccdacbb04fb72e34359884c1206d)]:
  - @brains/contracts@0.2.0-alpha.1009
  - @brains/plugins@0.2.0-alpha.1009
  - @brains/utils@0.2.0-alpha.1009
  - @brains/notifications@0.2.0-alpha.1009
  - @brains/db@0.2.0-alpha.1009

## 0.2.0-alpha.1008

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1008
  - @brains/contracts@0.2.0-alpha.1008
  - @brains/db@0.2.0-alpha.1008
  - @brains/utils@0.2.0-alpha.1008
  - @brains/plugins@0.2.0-alpha.1008

## 0.2.0-alpha.1007

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1007
  - @brains/contracts@0.2.0-alpha.1007
  - @brains/db@0.2.0-alpha.1007
  - @brains/utils@0.2.0-alpha.1007
  - @brains/plugins@0.2.0-alpha.1007

## 0.2.0-alpha.1006

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1006
  - @brains/contracts@0.2.0-alpha.1006
  - @brains/db@0.2.0-alpha.1006
  - @brains/utils@0.2.0-alpha.1006
  - @brains/plugins@0.2.0-alpha.1006

## 0.2.0-alpha.1005

### Patch Changes

- Updated dependencies [[`841b5b3`](https://github.com/rizom-ai/brains/commit/841b5b384dc7c0d8e66898d3ed51060bc9235292), [`4a30f40`](https://github.com/rizom-ai/brains/commit/4a30f40e7a3ace0af2d7b2a7bc0a1a9e6d948ca4)]:
  - @brains/contracts@0.2.0-alpha.1005
  - @brains/plugins@0.2.0-alpha.1005
  - @brains/notifications@0.2.0-alpha.1005
  - @brains/db@0.2.0-alpha.1005
  - @brains/utils@0.2.0-alpha.1005

## 0.2.0-alpha.1004

### Patch Changes

- Updated dependencies [[`c10e3b5`](https://github.com/rizom-ai/brains/commit/c10e3b57b4c195c067ad8988cf9534a93d9f6d83)]:
  - @brains/contracts@0.2.0-alpha.1004
  - @brains/notifications@0.2.0-alpha.1004
  - @brains/plugins@0.2.0-alpha.1004
  - @brains/db@0.2.0-alpha.1004
  - @brains/utils@0.2.0-alpha.1004

## 0.2.0-alpha.1003

### Patch Changes

- [#1435](https://github.com/rizom-ai/brains/pull/1435) [`5efb898`](https://github.com/rizom-ai/brains/commit/5efb898864de78b70f194505b2c14475d4e3dbb2) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Tell visitors apart behind the brain's own proxy. Routes now get `visitorAddress` beside the socket peer: behind a private proxy it is the address Cloudflare saw, else the address the proxy forwarded. Form limits count per visitor instead of treating everyone behind the proxy as one network, and OAuth client registration no longer trusts address headers from anyone who sends them.
- Updated dependencies [[`5efb898`](https://github.com/rizom-ai/brains/commit/5efb898864de78b70f194505b2c14475d4e3dbb2)]:
  - @brains/utils@0.2.0-alpha.1003
  - @brains/plugins@0.2.0-alpha.1003
  - @brains/contracts@0.2.0-alpha.1003
  - @brains/db@0.2.0-alpha.1003
  - @brains/notifications@0.2.0-alpha.1003

## 0.2.0-alpha.1002

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1002
  - @brains/contracts@0.2.0-alpha.1002
  - @brains/db@0.2.0-alpha.1002
  - @brains/utils@0.2.0-alpha.1002
  - @brains/plugins@0.2.0-alpha.1002

## 0.2.0-alpha.1001

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.1001
  - @brains/contracts@0.2.0-alpha.1001
  - @brains/db@0.2.0-alpha.1001
  - @brains/utils@0.2.0-alpha.1001
  - @brains/plugins@0.2.0-alpha.1001

## 0.2.0-alpha.1000

### Patch Changes

- Updated dependencies [[`4f0f3b7`](https://github.com/rizom-ai/brains/commit/4f0f3b7060e61a703552b9d5a10052251e24b7e8)]:
  - @brains/plugins@0.2.0-alpha.1000
  - @brains/notifications@0.2.0-alpha.1000
  - @brains/contracts@0.2.0-alpha.1000
  - @brains/db@0.2.0-alpha.1000
  - @brains/utils@0.2.0-alpha.1000

## 0.2.0-alpha.999

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.999
  - @brains/contracts@0.2.0-alpha.999
  - @brains/db@0.2.0-alpha.999
  - @brains/utils@0.2.0-alpha.999
  - @brains/plugins@0.2.0-alpha.999

## 0.2.0-alpha.998

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.998
  - @brains/contracts@0.2.0-alpha.998
  - @brains/db@0.2.0-alpha.998
  - @brains/utils@0.2.0-alpha.998
  - @brains/plugins@0.2.0-alpha.998

## 0.2.0-alpha.997

### Patch Changes

- Updated dependencies [[`20c0126`](https://github.com/rizom-ai/brains/commit/20c012601fb2161db2d272ffff544c889f207ea0)]:
  - @brains/plugins@0.2.0-alpha.997
  - @brains/notifications@0.2.0-alpha.997
  - @brains/contracts@0.2.0-alpha.997
  - @brains/db@0.2.0-alpha.997
  - @brains/utils@0.2.0-alpha.997

## 0.2.0-alpha.996

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.996
  - @brains/contracts@0.2.0-alpha.996
  - @brains/db@0.2.0-alpha.996
  - @brains/utils@0.2.0-alpha.996
  - @brains/plugins@0.2.0-alpha.996

## 0.2.0-alpha.995

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.995
  - @brains/contracts@0.2.0-alpha.995
  - @brains/db@0.2.0-alpha.995
  - @brains/utils@0.2.0-alpha.995
  - @brains/plugins@0.2.0-alpha.995

## 0.2.0-alpha.994

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.994
  - @brains/contracts@0.2.0-alpha.994
  - @brains/db@0.2.0-alpha.994
  - @brains/utils@0.2.0-alpha.994
  - @brains/plugins@0.2.0-alpha.994

## 0.2.0-alpha.993

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.993
  - @brains/notifications@0.2.0-alpha.993
  - @brains/contracts@0.2.0-alpha.993
  - @brains/db@0.2.0-alpha.993
  - @brains/utils@0.2.0-alpha.993

## 0.2.0-alpha.992

### Patch Changes

- Updated dependencies [[`ffd7c90`](https://github.com/rizom-ai/brains/commit/ffd7c90945c1ab9ed22b1d0f4149b3950746f517)]:
  - @brains/plugins@0.2.0-alpha.992
  - @brains/notifications@0.2.0-alpha.992
  - @brains/contracts@0.2.0-alpha.992
  - @brains/db@0.2.0-alpha.992
  - @brains/utils@0.2.0-alpha.992

## 0.2.0-alpha.991

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.991
  - @brains/contracts@0.2.0-alpha.991
  - @brains/db@0.2.0-alpha.991
  - @brains/utils@0.2.0-alpha.991
  - @brains/plugins@0.2.0-alpha.991

## 0.2.0-alpha.990

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.990
  - @brains/contracts@0.2.0-alpha.990
  - @brains/db@0.2.0-alpha.990
  - @brains/utils@0.2.0-alpha.990
  - @brains/plugins@0.2.0-alpha.990

## 0.2.0-alpha.989

### Patch Changes

- Updated dependencies [[`042f4db`](https://github.com/rizom-ai/brains/commit/042f4db6864da928b83e6937aca9390789d1edbe)]:
  - @brains/plugins@0.2.0-alpha.989
  - @brains/notifications@0.2.0-alpha.989
  - @brains/contracts@0.2.0-alpha.989
  - @brains/db@0.2.0-alpha.989
  - @brains/utils@0.2.0-alpha.989

## 0.2.0-alpha.988

### Patch Changes

- Updated dependencies [[`89375d2`](https://github.com/rizom-ai/brains/commit/89375d258ea637a3fffea3a60672d6abc8823c2d)]:
  - @brains/plugins@0.2.0-alpha.988
  - @brains/notifications@0.2.0-alpha.988
  - @brains/contracts@0.2.0-alpha.988
  - @brains/db@0.2.0-alpha.988
  - @brains/utils@0.2.0-alpha.988

## 0.2.0-alpha.987

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.987
  - @brains/notifications@0.2.0-alpha.987
  - @brains/contracts@0.2.0-alpha.987
  - @brains/db@0.2.0-alpha.987
  - @brains/utils@0.2.0-alpha.987

## 0.2.0-alpha.986

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.986
  - @brains/contracts@0.2.0-alpha.986
  - @brains/db@0.2.0-alpha.986
  - @brains/utils@0.2.0-alpha.986
  - @brains/plugins@0.2.0-alpha.986

## 0.2.0-alpha.985

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.985
  - @brains/notifications@0.2.0-alpha.985
  - @brains/contracts@0.2.0-alpha.985
  - @brains/db@0.2.0-alpha.985
  - @brains/utils@0.2.0-alpha.985

## 0.2.0-alpha.984

### Patch Changes

- Updated dependencies [[`1ff557c`](https://github.com/rizom-ai/brains/commit/1ff557cc5b244ee0a1ab6bfe926b3ca7827952a5)]:
  - @brains/plugins@0.2.0-alpha.984
  - @brains/notifications@0.2.0-alpha.984
  - @brains/contracts@0.2.0-alpha.984
  - @brains/db@0.2.0-alpha.984
  - @brains/utils@0.2.0-alpha.984

## 0.2.0-alpha.983

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.983
  - @brains/contracts@0.2.0-alpha.983
  - @brains/db@0.2.0-alpha.983
  - @brains/utils@0.2.0-alpha.983
  - @brains/plugins@0.2.0-alpha.983

## 0.2.0-alpha.982

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.982
  - @brains/contracts@0.2.0-alpha.982
  - @brains/db@0.2.0-alpha.982
  - @brains/utils@0.2.0-alpha.982
  - @brains/plugins@0.2.0-alpha.982

## 0.2.0-alpha.981

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.981
  - @brains/contracts@0.2.0-alpha.981
  - @brains/db@0.2.0-alpha.981
  - @brains/utils@0.2.0-alpha.981
  - @brains/plugins@0.2.0-alpha.981

## 0.2.0-alpha.980

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.980
  - @brains/contracts@0.2.0-alpha.980
  - @brains/db@0.2.0-alpha.980
  - @brains/utils@0.2.0-alpha.980
  - @brains/plugins@0.2.0-alpha.980

## 0.2.0-alpha.979

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.979
  - @brains/contracts@0.2.0-alpha.979
  - @brains/db@0.2.0-alpha.979
  - @brains/utils@0.2.0-alpha.979
  - @brains/plugins@0.2.0-alpha.979

## 0.2.0-alpha.978

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.978
  - @brains/contracts@0.2.0-alpha.978
  - @brains/db@0.2.0-alpha.978
  - @brains/utils@0.2.0-alpha.978
  - @brains/plugins@0.2.0-alpha.978

## 0.2.0-alpha.977

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.977
  - @brains/contracts@0.2.0-alpha.977
  - @brains/db@0.2.0-alpha.977
  - @brains/utils@0.2.0-alpha.977
  - @brains/plugins@0.2.0-alpha.977

## 0.2.0-alpha.976

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.976
  - @brains/contracts@0.2.0-alpha.976
  - @brains/db@0.2.0-alpha.976
  - @brains/utils@0.2.0-alpha.976
  - @brains/plugins@0.2.0-alpha.976

## 0.2.0-alpha.975

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.975
  - @brains/contracts@0.2.0-alpha.975
  - @brains/db@0.2.0-alpha.975
  - @brains/utils@0.2.0-alpha.975
  - @brains/plugins@0.2.0-alpha.975

## 0.2.0-alpha.974

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.974
  - @brains/contracts@0.2.0-alpha.974
  - @brains/db@0.2.0-alpha.974
  - @brains/utils@0.2.0-alpha.974
  - @brains/plugins@0.2.0-alpha.974

## 0.2.0-alpha.973

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.973
  - @brains/contracts@0.2.0-alpha.973
  - @brains/db@0.2.0-alpha.973
  - @brains/utils@0.2.0-alpha.973
  - @brains/plugins@0.2.0-alpha.973

## 0.2.0-alpha.972

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.972
  - @brains/contracts@0.2.0-alpha.972
  - @brains/db@0.2.0-alpha.972
  - @brains/utils@0.2.0-alpha.972
  - @brains/plugins@0.2.0-alpha.972

## 0.2.0-alpha.971

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.971
  - @brains/contracts@0.2.0-alpha.971
  - @brains/db@0.2.0-alpha.971
  - @brains/utils@0.2.0-alpha.971
  - @brains/plugins@0.2.0-alpha.971

## 0.2.0-alpha.970

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.970
  - @brains/contracts@0.2.0-alpha.970
  - @brains/db@0.2.0-alpha.970
  - @brains/utils@0.2.0-alpha.970
  - @brains/plugins@0.2.0-alpha.970

## 0.2.0-alpha.969

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.969
  - @brains/contracts@0.2.0-alpha.969
  - @brains/db@0.2.0-alpha.969
  - @brains/utils@0.2.0-alpha.969
  - @brains/plugins@0.2.0-alpha.969

## 0.2.0-alpha.968

### Patch Changes

- Updated dependencies [[`b4ab387`](https://github.com/rizom-ai/brains/commit/b4ab3878d5847ed051638c1a74632505a46d7bd1)]:
  - @brains/plugins@0.2.0-alpha.968
  - @brains/notifications@0.2.0-alpha.968
  - @brains/contracts@0.2.0-alpha.968
  - @brains/db@0.2.0-alpha.968
  - @brains/utils@0.2.0-alpha.968

## 0.2.0-alpha.967

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.967
  - @brains/contracts@0.2.0-alpha.967
  - @brains/db@0.2.0-alpha.967
  - @brains/utils@0.2.0-alpha.967
  - @brains/plugins@0.2.0-alpha.967

## 0.2.0-alpha.966

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.966
  - @brains/contracts@0.2.0-alpha.966
  - @brains/db@0.2.0-alpha.966
  - @brains/utils@0.2.0-alpha.966
  - @brains/plugins@0.2.0-alpha.966

## 0.2.0-alpha.965

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.965
  - @brains/contracts@0.2.0-alpha.965
  - @brains/db@0.2.0-alpha.965
  - @brains/utils@0.2.0-alpha.965
  - @brains/plugins@0.2.0-alpha.965

## 0.2.0-alpha.964

### Patch Changes

- Updated dependencies [[`5d6b22d`](https://github.com/rizom-ai/brains/commit/5d6b22db490292a703dbf9cb70bc241010d1674b)]:
  - @brains/contracts@0.2.0-alpha.964
  - @brains/plugins@0.2.0-alpha.964
  - @brains/notifications@0.2.0-alpha.964
  - @brains/db@0.2.0-alpha.964
  - @brains/utils@0.2.0-alpha.964

## 0.2.0-alpha.963

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.963
  - @brains/contracts@0.2.0-alpha.963
  - @brains/db@0.2.0-alpha.963
  - @brains/utils@0.2.0-alpha.963
  - @brains/plugins@0.2.0-alpha.963

## 0.2.0-alpha.962

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.962
  - @brains/contracts@0.2.0-alpha.962
  - @brains/db@0.2.0-alpha.962
  - @brains/utils@0.2.0-alpha.962
  - @brains/plugins@0.2.0-alpha.962

## 0.2.0-alpha.961

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.961
  - @brains/contracts@0.2.0-alpha.961
  - @brains/db@0.2.0-alpha.961
  - @brains/utils@0.2.0-alpha.961
  - @brains/plugins@0.2.0-alpha.961

## 0.2.0-alpha.960

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.960
  - @brains/contracts@0.2.0-alpha.960
  - @brains/db@0.2.0-alpha.960
  - @brains/utils@0.2.0-alpha.960
  - @brains/plugins@0.2.0-alpha.960

## 0.2.0-alpha.959

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.959
  - @brains/contracts@0.2.0-alpha.959
  - @brains/db@0.2.0-alpha.959
  - @brains/utils@0.2.0-alpha.959
  - @brains/plugins@0.2.0-alpha.959

## 0.2.0-alpha.958

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.958
  - @brains/contracts@0.2.0-alpha.958
  - @brains/db@0.2.0-alpha.958
  - @brains/utils@0.2.0-alpha.958
  - @brains/plugins@0.2.0-alpha.958

## 0.2.0-alpha.957

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.957
  - @brains/contracts@0.2.0-alpha.957
  - @brains/db@0.2.0-alpha.957
  - @brains/utils@0.2.0-alpha.957
  - @brains/plugins@0.2.0-alpha.957

## 0.2.0-alpha.956

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.956
  - @brains/contracts@0.2.0-alpha.956
  - @brains/db@0.2.0-alpha.956
  - @brains/utils@0.2.0-alpha.956
  - @brains/plugins@0.2.0-alpha.956

## 0.2.0-alpha.955

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.955
  - @brains/contracts@0.2.0-alpha.955
  - @brains/db@0.2.0-alpha.955
  - @brains/utils@0.2.0-alpha.955
  - @brains/plugins@0.2.0-alpha.955

## 0.2.0-alpha.954

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.954
  - @brains/contracts@0.2.0-alpha.954
  - @brains/db@0.2.0-alpha.954
  - @brains/utils@0.2.0-alpha.954
  - @brains/plugins@0.2.0-alpha.954

## 0.2.0-alpha.953

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.953
  - @brains/contracts@0.2.0-alpha.953
  - @brains/db@0.2.0-alpha.953
  - @brains/utils@0.2.0-alpha.953
  - @brains/plugins@0.2.0-alpha.953

## 0.2.0-alpha.952

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.952
  - @brains/contracts@0.2.0-alpha.952
  - @brains/db@0.2.0-alpha.952
  - @brains/utils@0.2.0-alpha.952
  - @brains/plugins@0.2.0-alpha.952

## 0.2.0-alpha.951

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.951
  - @brains/contracts@0.2.0-alpha.951
  - @brains/db@0.2.0-alpha.951
  - @brains/utils@0.2.0-alpha.951
  - @brains/plugins@0.2.0-alpha.951

## 0.2.0-alpha.950

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.950
  - @brains/contracts@0.2.0-alpha.950
  - @brains/db@0.2.0-alpha.950
  - @brains/utils@0.2.0-alpha.950
  - @brains/plugins@0.2.0-alpha.950

## 0.2.0-alpha.949

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.949
  - @brains/contracts@0.2.0-alpha.949
  - @brains/db@0.2.0-alpha.949
  - @brains/utils@0.2.0-alpha.949
  - @brains/plugins@0.2.0-alpha.949

## 0.2.0-alpha.948

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.948
  - @brains/contracts@0.2.0-alpha.948
  - @brains/db@0.2.0-alpha.948
  - @brains/utils@0.2.0-alpha.948
  - @brains/plugins@0.2.0-alpha.948

## 0.2.0-alpha.947

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.947
  - @brains/contracts@0.2.0-alpha.947
  - @brains/db@0.2.0-alpha.947
  - @brains/utils@0.2.0-alpha.947
  - @brains/plugins@0.2.0-alpha.947

## 0.2.0-alpha.946

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.946
  - @brains/contracts@0.2.0-alpha.946
  - @brains/db@0.2.0-alpha.946
  - @brains/utils@0.2.0-alpha.946
  - @brains/plugins@0.2.0-alpha.946

## 0.2.0-alpha.945

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.945
  - @brains/contracts@0.2.0-alpha.945
  - @brains/db@0.2.0-alpha.945
  - @brains/utils@0.2.0-alpha.945
  - @brains/plugins@0.2.0-alpha.945

## 0.2.0-alpha.944

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.944
  - @brains/contracts@0.2.0-alpha.944
  - @brains/db@0.2.0-alpha.944
  - @brains/utils@0.2.0-alpha.944
  - @brains/plugins@0.2.0-alpha.944

## 0.2.0-alpha.943

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.943
  - @brains/contracts@0.2.0-alpha.943
  - @brains/db@0.2.0-alpha.943
  - @brains/utils@0.2.0-alpha.943
  - @brains/plugins@0.2.0-alpha.943

## 0.2.0-alpha.942

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.942
  - @brains/contracts@0.2.0-alpha.942
  - @brains/db@0.2.0-alpha.942
  - @brains/utils@0.2.0-alpha.942
  - @brains/plugins@0.2.0-alpha.942

## 0.2.0-alpha.941

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.941
  - @brains/contracts@0.2.0-alpha.941
  - @brains/db@0.2.0-alpha.941
  - @brains/utils@0.2.0-alpha.941
  - @brains/plugins@0.2.0-alpha.941

## 0.2.0-alpha.940

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.940
  - @brains/contracts@0.2.0-alpha.940
  - @brains/db@0.2.0-alpha.940
  - @brains/utils@0.2.0-alpha.940
  - @brains/plugins@0.2.0-alpha.940

## 0.2.0-alpha.939

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.939
  - @brains/contracts@0.2.0-alpha.939
  - @brains/db@0.2.0-alpha.939
  - @brains/utils@0.2.0-alpha.939
  - @brains/plugins@0.2.0-alpha.939

## 0.2.0-alpha.938

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.938
  - @brains/contracts@0.2.0-alpha.938
  - @brains/db@0.2.0-alpha.938
  - @brains/utils@0.2.0-alpha.938
  - @brains/plugins@0.2.0-alpha.938

## 0.2.0-alpha.937

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.937
  - @brains/contracts@0.2.0-alpha.937
  - @brains/db@0.2.0-alpha.937
  - @brains/utils@0.2.0-alpha.937
  - @brains/plugins@0.2.0-alpha.937

## 0.2.0-alpha.936

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.936
  - @brains/contracts@0.2.0-alpha.936
  - @brains/db@0.2.0-alpha.936
  - @brains/utils@0.2.0-alpha.936
  - @brains/plugins@0.2.0-alpha.936

## 0.2.0-alpha.935

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.935
  - @brains/contracts@0.2.0-alpha.935
  - @brains/db@0.2.0-alpha.935
  - @brains/utils@0.2.0-alpha.935
  - @brains/plugins@0.2.0-alpha.935

## 0.2.0-alpha.934

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.934
  - @brains/contracts@0.2.0-alpha.934
  - @brains/db@0.2.0-alpha.934
  - @brains/utils@0.2.0-alpha.934
  - @brains/plugins@0.2.0-alpha.934

## 0.2.0-alpha.933

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.933
  - @brains/contracts@0.2.0-alpha.933
  - @brains/db@0.2.0-alpha.933
  - @brains/utils@0.2.0-alpha.933
  - @brains/plugins@0.2.0-alpha.933

## 0.2.0-alpha.932

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.932
  - @brains/contracts@0.2.0-alpha.932
  - @brains/db@0.2.0-alpha.932
  - @brains/utils@0.2.0-alpha.932
  - @brains/plugins@0.2.0-alpha.932

## 0.2.0-alpha.931

### Patch Changes

- Updated dependencies [[`3cf043c`](https://github.com/rizom-ai/brains/commit/3cf043c60185e58aeb478b449903af4ad6a804f0)]:
  - @brains/contracts@0.2.0-alpha.931
  - @brains/notifications@0.2.0-alpha.931
  - @brains/plugins@0.2.0-alpha.931
  - @brains/db@0.2.0-alpha.931
  - @brains/utils@0.2.0-alpha.931

## 0.2.0-alpha.930

### Patch Changes

- Updated dependencies [[`fe692e7`](https://github.com/rizom-ai/brains/commit/fe692e7ad571a1ebf608480c7cb02cd95c0c7944)]:
  - @brains/utils@0.2.0-alpha.930
  - @brains/contracts@0.2.0-alpha.930
  - @brains/db@0.2.0-alpha.930
  - @brains/plugins@0.2.0-alpha.930
  - @brains/notifications@0.2.0-alpha.930

## 0.2.0-alpha.929

### Patch Changes

- Updated dependencies [[`5577ad7`](https://github.com/rizom-ai/brains/commit/5577ad76cc46eec0a5209dbbcb7f7201a5c299c8)]:
  - @brains/contracts@0.2.0-alpha.929
  - @brains/notifications@0.2.0-alpha.929
  - @brains/plugins@0.2.0-alpha.929
  - @brains/db@0.2.0-alpha.929
  - @brains/utils@0.2.0-alpha.929

## 0.2.0-alpha.928

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.928
  - @brains/contracts@0.2.0-alpha.928
  - @brains/db@0.2.0-alpha.928
  - @brains/utils@0.2.0-alpha.928
  - @brains/plugins@0.2.0-alpha.928

## 0.2.0-alpha.927

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.927
  - @brains/contracts@0.2.0-alpha.927
  - @brains/db@0.2.0-alpha.927
  - @brains/utils@0.2.0-alpha.927
  - @brains/plugins@0.2.0-alpha.927

## 0.2.0-alpha.926

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.926
  - @brains/contracts@0.2.0-alpha.926
  - @brains/db@0.2.0-alpha.926
  - @brains/utils@0.2.0-alpha.926
  - @brains/plugins@0.2.0-alpha.926

## 0.2.0-alpha.925

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.925
  - @brains/contracts@0.2.0-alpha.925
  - @brains/db@0.2.0-alpha.925
  - @brains/utils@0.2.0-alpha.925
  - @brains/plugins@0.2.0-alpha.925

## 0.2.0-alpha.924

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.924
  - @brains/contracts@0.2.0-alpha.924
  - @brains/db@0.2.0-alpha.924
  - @brains/utils@0.2.0-alpha.924
  - @brains/plugins@0.2.0-alpha.924

## 0.2.0-alpha.923

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.923
  - @brains/contracts@0.2.0-alpha.923
  - @brains/db@0.2.0-alpha.923
  - @brains/utils@0.2.0-alpha.923
  - @brains/plugins@0.2.0-alpha.923

## 0.2.0-alpha.922

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.922
  - @brains/contracts@0.2.0-alpha.922
  - @brains/db@0.2.0-alpha.922
  - @brains/utils@0.2.0-alpha.922
  - @brains/plugins@0.2.0-alpha.922

## 0.2.0-alpha.921

### Patch Changes

- Updated dependencies [[`8e790b1`](https://github.com/rizom-ai/brains/commit/8e790b13f6921d899f6e989fc705932e6959329d), [`b37a06c`](https://github.com/rizom-ai/brains/commit/b37a06c5f4564d78e836d79186fa8201f0a50aac)]:
  - @brains/utils@0.2.0-alpha.921
  - @brains/contracts@0.2.0-alpha.921
  - @brains/plugins@0.2.0-alpha.921
  - @brains/db@0.2.0-alpha.921
  - @brains/notifications@0.2.0-alpha.921

## 0.2.0-alpha.920

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.920
  - @brains/contracts@0.2.0-alpha.920
  - @brains/db@0.2.0-alpha.920
  - @brains/utils@0.2.0-alpha.920
  - @brains/plugins@0.2.0-alpha.920

## 0.2.0-alpha.919

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.919
  - @brains/contracts@0.2.0-alpha.919
  - @brains/db@0.2.0-alpha.919
  - @brains/utils@0.2.0-alpha.919
  - @brains/plugins@0.2.0-alpha.919

## 0.2.0-alpha.918

### Patch Changes

- Updated dependencies [[`19122c2`](https://github.com/rizom-ai/brains/commit/19122c27d0473ac7363131f02daeb9b8e4291cdc)]:
  - @brains/contracts@0.2.0-alpha.918
  - @brains/notifications@0.2.0-alpha.918
  - @brains/plugins@0.2.0-alpha.918
  - @brains/db@0.2.0-alpha.918
  - @brains/utils@0.2.0-alpha.918

## 0.2.0-alpha.917

### Patch Changes

- Updated dependencies [[`f9c463e`](https://github.com/rizom-ai/brains/commit/f9c463ea0e8609c0912f941c0fe5ba7306f64cc2)]:
  - @brains/contracts@0.2.0-alpha.917
  - @brains/notifications@0.2.0-alpha.917
  - @brains/plugins@0.2.0-alpha.917
  - @brains/db@0.2.0-alpha.917
  - @brains/utils@0.2.0-alpha.917

## 0.2.0-alpha.916

### Patch Changes

- Updated dependencies [[`db7735f`](https://github.com/rizom-ai/brains/commit/db7735f58704c5b911775c6e31f5799203036fdf)]:
  - @brains/contracts@0.2.0-alpha.916
  - @brains/notifications@0.2.0-alpha.916
  - @brains/plugins@0.2.0-alpha.916
  - @brains/db@0.2.0-alpha.916
  - @brains/utils@0.2.0-alpha.916

## 0.2.0-alpha.915

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.915
  - @brains/contracts@0.2.0-alpha.915
  - @brains/db@0.2.0-alpha.915
  - @brains/utils@0.2.0-alpha.915
  - @brains/plugins@0.2.0-alpha.915

## 0.2.0-alpha.914

### Patch Changes

- Updated dependencies [[`1afee20`](https://github.com/rizom-ai/brains/commit/1afee20a470570468962b7dc922215e0d53ee551)]:
  - @brains/contracts@0.2.0-alpha.914
  - @brains/plugins@0.2.0-alpha.914
  - @brains/notifications@0.2.0-alpha.914
  - @brains/db@0.2.0-alpha.914
  - @brains/utils@0.2.0-alpha.914

## 0.2.0-alpha.913

### Patch Changes

- Updated dependencies [[`222bd53`](https://github.com/rizom-ai/brains/commit/222bd532d3b5cf4eb706b40d2382dab4af06da9f)]:
  - @brains/plugins@0.2.0-alpha.913
  - @brains/notifications@0.2.0-alpha.913
  - @brains/contracts@0.2.0-alpha.913
  - @brains/db@0.2.0-alpha.913
  - @brains/utils@0.2.0-alpha.913

## 0.2.0-alpha.912

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.912
  - @brains/contracts@0.2.0-alpha.912
  - @brains/db@0.2.0-alpha.912
  - @brains/utils@0.2.0-alpha.912
  - @brains/plugins@0.2.0-alpha.912

## 0.2.0-alpha.911

### Patch Changes

- Updated dependencies [[`7606608`](https://github.com/rizom-ai/brains/commit/76066082b68edb22bd50ec9c4d0441424247b8e2)]:
  - @brains/contracts@0.2.0-alpha.911
  - @brains/notifications@0.2.0-alpha.911
  - @brains/plugins@0.2.0-alpha.911
  - @brains/db@0.2.0-alpha.911
  - @brains/utils@0.2.0-alpha.911

## 0.2.0-alpha.910

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.910
  - @brains/contracts@0.2.0-alpha.910
  - @brains/db@0.2.0-alpha.910
  - @brains/utils@0.2.0-alpha.910
  - @brains/plugins@0.2.0-alpha.910

## 0.2.0-alpha.909

### Patch Changes

- Updated dependencies [[`ad7eec6`](https://github.com/rizom-ai/brains/commit/ad7eec601ed0f88066c6fa6cc128b4ebf87b0753)]:
  - @brains/contracts@0.2.0-alpha.909
  - @brains/plugins@0.2.0-alpha.909
  - @brains/notifications@0.2.0-alpha.909
  - @brains/db@0.2.0-alpha.909
  - @brains/utils@0.2.0-alpha.909

## 0.2.0-alpha.908

### Patch Changes

- Updated dependencies [[`c267c1e`](https://github.com/rizom-ai/brains/commit/c267c1e8df267d8c8f2dc3e1df0913a8ebe2ad5d)]:
  - @brains/utils@0.2.0-alpha.908
  - @brains/contracts@0.2.0-alpha.908
  - @brains/plugins@0.2.0-alpha.908
  - @brains/db@0.2.0-alpha.908
  - @brains/notifications@0.2.0-alpha.908

## 0.2.0-alpha.907

### Patch Changes

- Updated dependencies [[`ab81d6b`](https://github.com/rizom-ai/brains/commit/ab81d6bd3a4d7c85db86b630dbab5515925879cb)]:
  - @brains/plugins@0.2.0-alpha.907
  - @brains/notifications@0.2.0-alpha.907
  - @brains/contracts@0.2.0-alpha.907
  - @brains/db@0.2.0-alpha.907
  - @brains/utils@0.2.0-alpha.907

## 0.2.0-alpha.906

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.906
  - @brains/contracts@0.2.0-alpha.906
  - @brains/db@0.2.0-alpha.906
  - @brains/utils@0.2.0-alpha.906
  - @brains/plugins@0.2.0-alpha.906

## 0.2.0-alpha.905

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.905
  - @brains/contracts@0.2.0-alpha.905
  - @brains/db@0.2.0-alpha.905
  - @brains/utils@0.2.0-alpha.905
  - @brains/plugins@0.2.0-alpha.905

## 0.2.0-alpha.904

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.904
  - @brains/contracts@0.2.0-alpha.904
  - @brains/db@0.2.0-alpha.904
  - @brains/utils@0.2.0-alpha.904
  - @brains/plugins@0.2.0-alpha.904

## 0.2.0-alpha.903

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.903
  - @brains/contracts@0.2.0-alpha.903
  - @brains/db@0.2.0-alpha.903
  - @brains/utils@0.2.0-alpha.903
  - @brains/plugins@0.2.0-alpha.903

## 0.2.0-alpha.902

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.902
  - @brains/contracts@0.2.0-alpha.902
  - @brains/db@0.2.0-alpha.902
  - @brains/utils@0.2.0-alpha.902
  - @brains/plugins@0.2.0-alpha.902

## 0.2.0-alpha.901

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.901
  - @brains/contracts@0.2.0-alpha.901
  - @brains/db@0.2.0-alpha.901
  - @brains/utils@0.2.0-alpha.901
  - @brains/plugins@0.2.0-alpha.901

## 0.2.0-alpha.900

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.900
  - @brains/contracts@0.2.0-alpha.900
  - @brains/db@0.2.0-alpha.900
  - @brains/utils@0.2.0-alpha.900
  - @brains/plugins@0.2.0-alpha.900

## 0.2.0-alpha.899

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.899
  - @brains/contracts@0.2.0-alpha.899
  - @brains/db@0.2.0-alpha.899
  - @brains/utils@0.2.0-alpha.899
  - @brains/plugins@0.2.0-alpha.899

## 0.2.0-alpha.898

### Patch Changes

- Updated dependencies [[`cf08c46`](https://github.com/rizom-ai/brains/commit/cf08c46051d6499bb3331d0b2ae4716079f8e0d4)]:
  - @brains/contracts@0.2.0-alpha.898
  - @brains/notifications@0.2.0-alpha.898
  - @brains/plugins@0.2.0-alpha.898
  - @brains/db@0.2.0-alpha.898
  - @brains/utils@0.2.0-alpha.898

## 0.2.0-alpha.897

### Patch Changes

- [#1281](https://github.com/rizom-ai/brains/pull/1281) [`9eea980`](https://github.com/rizom-ai/brains/commit/9eea9806e435e286f42e4680210c97a4e86cc5a3) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The shell now encrypts the secrets a brain stores. It reads the deployment's key from `BRAIN_ENCRYPTION_KEY`, which replaces `ACCOUNT_SETTINGS_ENCRYPTION_KEY`; the old name is no longer read. For each purpose the shell derives a separate key, and it gives plugins a sealer for their purpose, never the key itself. Per-account plugin settings and the Matrix keys a brain holds now use these sealers. Matrix keys stored before this still open. A stored value that isn't sealed is refused. Account settings switch to the shared sealed format: none were stored in the fleet.
- Updated dependencies [[`9eea980`](https://github.com/rizom-ai/brains/commit/9eea9806e435e286f42e4680210c97a4e86cc5a3)]:
  - @brains/plugins@0.2.0-alpha.897
  - @brains/notifications@0.2.0-alpha.897
  - @brains/contracts@0.2.0-alpha.897
  - @brains/db@0.2.0-alpha.897
  - @brains/utils@0.2.0-alpha.897

## 0.2.0-alpha.896

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.896
  - @brains/contracts@0.2.0-alpha.896
  - @brains/db@0.2.0-alpha.896
  - @brains/utils@0.2.0-alpha.896
  - @brains/plugins@0.2.0-alpha.896

## 0.2.0-alpha.895

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.895
  - @brains/contracts@0.2.0-alpha.895
  - @brains/db@0.2.0-alpha.895
  - @brains/utils@0.2.0-alpha.895
  - @brains/plugins@0.2.0-alpha.895

## 0.2.0-alpha.894

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.894
  - @brains/contracts@0.2.0-alpha.894
  - @brains/db@0.2.0-alpha.894
  - @brains/utils@0.2.0-alpha.894
  - @brains/plugins@0.2.0-alpha.894

## 0.2.0-alpha.893

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.893
  - @brains/contracts@0.2.0-alpha.893
  - @brains/db@0.2.0-alpha.893
  - @brains/utils@0.2.0-alpha.893
  - @brains/plugins@0.2.0-alpha.893

## 0.2.0-alpha.892

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.892
  - @brains/contracts@0.2.0-alpha.892
  - @brains/db@0.2.0-alpha.892
  - @brains/utils@0.2.0-alpha.892
  - @brains/plugins@0.2.0-alpha.892

## 0.2.0-alpha.891

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.891
  - @brains/contracts@0.2.0-alpha.891
  - @brains/db@0.2.0-alpha.891
  - @brains/utils@0.2.0-alpha.891
  - @brains/plugins@0.2.0-alpha.891

## 0.2.0-alpha.890

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.890
  - @brains/contracts@0.2.0-alpha.890
  - @brains/db@0.2.0-alpha.890
  - @brains/utils@0.2.0-alpha.890
  - @brains/plugins@0.2.0-alpha.890

## 0.2.0-alpha.889

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.889
  - @brains/contracts@0.2.0-alpha.889
  - @brains/db@0.2.0-alpha.889
  - @brains/utils@0.2.0-alpha.889
  - @brains/plugins@0.2.0-alpha.889

## 0.2.0-alpha.888

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.888
  - @brains/contracts@0.2.0-alpha.888
  - @brains/db@0.2.0-alpha.888
  - @brains/utils@0.2.0-alpha.888
  - @brains/plugins@0.2.0-alpha.888

## 0.2.0-alpha.887

### Patch Changes

- Updated dependencies [[`59d822e`](https://github.com/rizom-ai/brains/commit/59d822e80f82fdedf64ffbd6a38c91632d2e4011)]:
  - @brains/plugins@0.2.0-alpha.887
  - @brains/notifications@0.2.0-alpha.887
  - @brains/contracts@0.2.0-alpha.887
  - @brains/db@0.2.0-alpha.887
  - @brains/utils@0.2.0-alpha.887

## 0.2.0-alpha.886

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.886
  - @brains/contracts@0.2.0-alpha.886
  - @brains/db@0.2.0-alpha.886
  - @brains/utils@0.2.0-alpha.886
  - @brains/plugins@0.2.0-alpha.886

## 0.2.0-alpha.885

### Patch Changes

- [#1256](https://github.com/rizom-ai/brains/pull/1256) [`fa887ff`](https://github.com/rizom-ai/brains/commit/fa887ff3af9052cd4d6f7d5ff1803b1be93ad9e1) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A person can rename their own passkeys, such as "MacBook" or "Phone", to tell them apart. On Studio's account page each passkey has a quiet Rename link beside its name: it turns the name into a field, Enter saves and Escape puts it back. A name is 1 to 60 characters. Nobody can rename another person's passkey. Administration shows the same name in People. A passkey that was never renamed keeps "Synced passkey" or "Device passkey".
- Updated dependencies [[`fa887ff`](https://github.com/rizom-ai/brains/commit/fa887ff3af9052cd4d6f7d5ff1803b1be93ad9e1)]:
  - @brains/contracts@0.2.0-alpha.885
  - @brains/notifications@0.2.0-alpha.885
  - @brains/plugins@0.2.0-alpha.885
  - @brains/db@0.2.0-alpha.885
  - @brains/utils@0.2.0-alpha.885

## 0.2.0-alpha.884

### Patch Changes

- [#1255](https://github.com/rizom-ai/brains/pull/1255) [`a147aaf`](https://github.com/rizom-ai/brains/commit/a147aafb11ad32ec8bfa53fd8e1845bac803aefd) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Signed-in sessions are named by the browser and system they signed in from, such as "Firefox on macOS" or "Chrome on Android". The brain keeps only that short name, never the full browser identification string. Studio's account page shows the name on each session, and the current session shows it next to its sign-in date. Sessions from before this change, or from a browser the brain doesn't recognize, keep today's wording.
- Updated dependencies [[`a147aaf`](https://github.com/rizom-ai/brains/commit/a147aafb11ad32ec8bfa53fd8e1845bac803aefd)]:
  - @brains/contracts@0.2.0-alpha.884
  - @brains/notifications@0.2.0-alpha.884
  - @brains/plugins@0.2.0-alpha.884
  - @brains/db@0.2.0-alpha.884
  - @brains/utils@0.2.0-alpha.884

## 0.2.0-alpha.883

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.883
  - @brains/contracts@0.2.0-alpha.883
  - @brains/db@0.2.0-alpha.883
  - @brains/utils@0.2.0-alpha.883
  - @brains/plugins@0.2.0-alpha.883

## 0.2.0-alpha.882

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.882
  - @brains/contracts@0.2.0-alpha.882
  - @brains/db@0.2.0-alpha.882
  - @brains/utils@0.2.0-alpha.882
  - @brains/plugins@0.2.0-alpha.882

## 0.2.0-alpha.881

### Patch Changes

- Updated dependencies [[`f567749`](https://github.com/rizom-ai/brains/commit/f567749b865fc1c1d6b91274b039e24cac15e704)]:
  - @brains/contracts@0.2.0-alpha.881
  - @brains/notifications@0.2.0-alpha.881
  - @brains/plugins@0.2.0-alpha.881
  - @brains/db@0.2.0-alpha.881
  - @brains/utils@0.2.0-alpha.881

## 0.2.0-alpha.880

### Patch Changes

- Updated dependencies [[`39e18a1`](https://github.com/rizom-ai/brains/commit/39e18a11d87bb343645f7112684561335d64e5af)]:
  - @brains/contracts@0.2.0-alpha.880
  - @brains/notifications@0.2.0-alpha.880
  - @brains/plugins@0.2.0-alpha.880
  - @brains/db@0.2.0-alpha.880
  - @brains/utils@0.2.0-alpha.880

## 0.2.0-alpha.879

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.879
  - @brains/contracts@0.2.0-alpha.879
  - @brains/db@0.2.0-alpha.879
  - @brains/utils@0.2.0-alpha.879
  - @brains/plugins@0.2.0-alpha.879

## 0.2.0-alpha.878

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.878
  - @brains/contracts@0.2.0-alpha.878
  - @brains/db@0.2.0-alpha.878
  - @brains/utils@0.2.0-alpha.878
  - @brains/plugins@0.2.0-alpha.878

## 0.2.0-alpha.877

### Patch Changes

- [#1242](https://github.com/rizom-ai/brains/pull/1242) [`79f87e8`](https://github.com/rizom-ai/brains/commit/79f87e8cadb05f65ca1f565784ace8ce0c0d48ac) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A person can link a Matrix account from another server to their account on a brain, and unlink it. On the Matrix page in Studio they enter the account, and the brain's bot sends it a one-time link. Opening that link while signed in to the brain records the account as theirs, so messages from it count as theirs there. A link is valid for 30 minutes, once, and only for the person who asked for it. Unlinking leaves the person signed in. That uses a new `detachOwnIdentity` on the auth backend; `listUserIdentities` is now on the plugin contract too.
- Updated dependencies [[`79f87e8`](https://github.com/rizom-ai/brains/commit/79f87e8cadb05f65ca1f565784ace8ce0c0d48ac)]:
  - @brains/plugins@0.2.0-alpha.877
  - @brains/notifications@0.2.0-alpha.877
  - @brains/contracts@0.2.0-alpha.877
  - @brains/db@0.2.0-alpha.877
  - @brains/utils@0.2.0-alpha.877

## 0.2.0-alpha.876

### Patch Changes

- [#1240](https://github.com/rizom-ai/brains/pull/1240) [`c7f3521`](https://github.com/rizom-ai/brains/commit/c7f35218c1b541ca195fccf3aff7d3ad3baeaa64) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A brain with its own Matrix homeserver now sets up each person's Matrix encryption before their Matrix app does. It signs in to the person's account as a device named "your brain", sets up cross-signing, secret storage and key backup, and keeps the recovery key. A person's first Matrix sign-in then asks them to confirm their identity instead of to create and keep a recovery key. On each start the brain replaces its previous device, so a person's device list holds one "your brain". An account whose keys another app already set up is left alone.
- Updated dependencies [[`c7f3521`](https://github.com/rizom-ai/brains/commit/c7f35218c1b541ca195fccf3aff7d3ad3baeaa64)]:
  - @brains/plugins@0.2.0-alpha.876
  - @brains/notifications@0.2.0-alpha.876
  - @brains/contracts@0.2.0-alpha.876
  - @brains/db@0.2.0-alpha.876
  - @brains/utils@0.2.0-alpha.876

## 0.2.0-alpha.875

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.875
  - @brains/contracts@0.2.0-alpha.875
  - @brains/db@0.2.0-alpha.875
  - @brains/utils@0.2.0-alpha.875
  - @brains/plugins@0.2.0-alpha.875

## 0.2.0-alpha.874

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.874
  - @brains/contracts@0.2.0-alpha.874
  - @brains/db@0.2.0-alpha.874
  - @brains/utils@0.2.0-alpha.874
  - @brains/plugins@0.2.0-alpha.874

## 0.2.0-alpha.873

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.873
  - @brains/contracts@0.2.0-alpha.873
  - @brains/db@0.2.0-alpha.873
  - @brains/utils@0.2.0-alpha.873
  - @brains/plugins@0.2.0-alpha.873

## 0.2.0-alpha.872

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.872
  - @brains/contracts@0.2.0-alpha.872
  - @brains/db@0.2.0-alpha.872
  - @brains/utils@0.2.0-alpha.872
  - @brains/plugins@0.2.0-alpha.872

## 0.2.0-alpha.871

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.871
  - @brains/contracts@0.2.0-alpha.871
  - @brains/db@0.2.0-alpha.871
  - @brains/utils@0.2.0-alpha.871
  - @brains/plugins@0.2.0-alpha.871

## 0.2.0-alpha.870

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.870
  - @brains/contracts@0.2.0-alpha.870
  - @brains/db@0.2.0-alpha.870
  - @brains/utils@0.2.0-alpha.870
  - @brains/plugins@0.2.0-alpha.870

## 0.2.0-alpha.869

### Patch Changes

- Updated dependencies [[`22db4dc`](https://github.com/rizom-ai/brains/commit/22db4dc0b507720924d040aa9184144678c57d76)]:
  - @brains/plugins@0.2.0-alpha.869
  - @brains/notifications@0.2.0-alpha.869
  - @brains/contracts@0.2.0-alpha.869
  - @brains/db@0.2.0-alpha.869
  - @brains/utils@0.2.0-alpha.869

## 0.2.0-alpha.868

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.868
  - @brains/contracts@0.2.0-alpha.868
  - @brains/db@0.2.0-alpha.868
  - @brains/utils@0.2.0-alpha.868
  - @brains/plugins@0.2.0-alpha.868

## 0.2.0-alpha.867

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.867
  - @brains/contracts@0.2.0-alpha.867
  - @brains/db@0.2.0-alpha.867
  - @brains/utils@0.2.0-alpha.867
  - @brains/plugins@0.2.0-alpha.867

## 0.2.0-alpha.866

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.866
  - @brains/contracts@0.2.0-alpha.866
  - @brains/db@0.2.0-alpha.866
  - @brains/utils@0.2.0-alpha.866
  - @brains/plugins@0.2.0-alpha.866

## 0.2.0-alpha.865

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.865
  - @brains/contracts@0.2.0-alpha.865
  - @brains/db@0.2.0-alpha.865
  - @brains/utils@0.2.0-alpha.865
  - @brains/plugins@0.2.0-alpha.865

## 0.2.0-alpha.864

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.864
  - @brains/contracts@0.2.0-alpha.864
  - @brains/db@0.2.0-alpha.864
  - @brains/utils@0.2.0-alpha.864
  - @brains/plugins@0.2.0-alpha.864

## 0.2.0-alpha.863

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.863
  - @brains/contracts@0.2.0-alpha.863
  - @brains/db@0.2.0-alpha.863
  - @brains/utils@0.2.0-alpha.863
  - @brains/plugins@0.2.0-alpha.863

## 0.2.0-alpha.862

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.862
  - @brains/contracts@0.2.0-alpha.862
  - @brains/db@0.2.0-alpha.862
  - @brains/utils@0.2.0-alpha.862
  - @brains/plugins@0.2.0-alpha.862

## 0.2.0-alpha.861

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.861
  - @brains/contracts@0.2.0-alpha.861
  - @brains/db@0.2.0-alpha.861
  - @brains/utils@0.2.0-alpha.861
  - @brains/plugins@0.2.0-alpha.861

## 0.2.0-alpha.860

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.860
  - @brains/notifications@0.2.0-alpha.860
  - @brains/contracts@0.2.0-alpha.860
  - @brains/db@0.2.0-alpha.860
  - @brains/utils@0.2.0-alpha.860

## 0.2.0-alpha.859

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.859
  - @brains/contracts@0.2.0-alpha.859
  - @brains/db@0.2.0-alpha.859
  - @brains/utils@0.2.0-alpha.859
  - @brains/plugins@0.2.0-alpha.859

## 0.2.0-alpha.858

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.858
  - @brains/contracts@0.2.0-alpha.858
  - @brains/db@0.2.0-alpha.858
  - @brains/utils@0.2.0-alpha.858
  - @brains/plugins@0.2.0-alpha.858

## 0.2.0-alpha.857

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.857
  - @brains/contracts@0.2.0-alpha.857
  - @brains/db@0.2.0-alpha.857
  - @brains/utils@0.2.0-alpha.857
  - @brains/plugins@0.2.0-alpha.857

## 0.2.0-alpha.856

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.856
  - @brains/contracts@0.2.0-alpha.856
  - @brains/db@0.2.0-alpha.856
  - @brains/utils@0.2.0-alpha.856
  - @brains/plugins@0.2.0-alpha.856

## 0.2.0-alpha.855

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.855
  - @brains/contracts@0.2.0-alpha.855
  - @brains/db@0.2.0-alpha.855
  - @brains/utils@0.2.0-alpha.855
  - @brains/plugins@0.2.0-alpha.855

## 0.2.0-alpha.854

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.854
  - @brains/contracts@0.2.0-alpha.854
  - @brains/db@0.2.0-alpha.854
  - @brains/utils@0.2.0-alpha.854
  - @brains/plugins@0.2.0-alpha.854

## 0.2.0-alpha.853

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.853
  - @brains/contracts@0.2.0-alpha.853
  - @brains/db@0.2.0-alpha.853
  - @brains/utils@0.2.0-alpha.853
  - @brains/plugins@0.2.0-alpha.853

## 0.2.0-alpha.852

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.852
  - @brains/contracts@0.2.0-alpha.852
  - @brains/db@0.2.0-alpha.852
  - @brains/utils@0.2.0-alpha.852
  - @brains/plugins@0.2.0-alpha.852

## 0.2.0-alpha.851

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.851
  - @brains/contracts@0.2.0-alpha.851
  - @brains/db@0.2.0-alpha.851
  - @brains/utils@0.2.0-alpha.851
  - @brains/plugins@0.2.0-alpha.851

## 0.2.0-alpha.850

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.850
  - @brains/contracts@0.2.0-alpha.850
  - @brains/db@0.2.0-alpha.850
  - @brains/utils@0.2.0-alpha.850
  - @brains/plugins@0.2.0-alpha.850

## 0.2.0-alpha.849

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.849
  - @brains/contracts@0.2.0-alpha.849
  - @brains/db@0.2.0-alpha.849
  - @brains/utils@0.2.0-alpha.849
  - @brains/plugins@0.2.0-alpha.849

## 0.2.0-alpha.848

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.848
  - @brains/contracts@0.2.0-alpha.848
  - @brains/db@0.2.0-alpha.848
  - @brains/utils@0.2.0-alpha.848
  - @brains/plugins@0.2.0-alpha.848

## 0.2.0-alpha.847

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.847
  - @brains/contracts@0.2.0-alpha.847
  - @brains/db@0.2.0-alpha.847
  - @brains/utils@0.2.0-alpha.847
  - @brains/plugins@0.2.0-alpha.847

## 0.2.0-alpha.846

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.846
  - @brains/contracts@0.2.0-alpha.846
  - @brains/db@0.2.0-alpha.846
  - @brains/utils@0.2.0-alpha.846
  - @brains/plugins@0.2.0-alpha.846

## 0.2.0-alpha.845

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.845
  - @brains/contracts@0.2.0-alpha.845
  - @brains/db@0.2.0-alpha.845
  - @brains/utils@0.2.0-alpha.845
  - @brains/plugins@0.2.0-alpha.845

## 0.2.0-alpha.844

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.844
  - @brains/contracts@0.2.0-alpha.844
  - @brains/db@0.2.0-alpha.844
  - @brains/utils@0.2.0-alpha.844
  - @brains/plugins@0.2.0-alpha.844

## 0.2.0-alpha.843

### Patch Changes

- Updated dependencies [[`19896e0`](https://github.com/rizom-ai/brains/commit/19896e02417d44a40fb954ad2a67ffa23493e95b)]:
  - @brains/contracts@0.2.0-alpha.843
  - @brains/notifications@0.2.0-alpha.843
  - @brains/plugins@0.2.0-alpha.843
  - @brains/db@0.2.0-alpha.843
  - @brains/utils@0.2.0-alpha.843

## 0.2.0-alpha.842

### Patch Changes

- Updated dependencies [[`9537af7`](https://github.com/rizom-ai/brains/commit/9537af7ec22a3dc90cb4d302982788bc9c625192)]:
  - @brains/utils@0.2.0-alpha.842
  - @brains/contracts@0.2.0-alpha.842
  - @brains/db@0.2.0-alpha.842
  - @brains/plugins@0.2.0-alpha.842
  - @brains/notifications@0.2.0-alpha.842

## 0.2.0-alpha.841

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.841
  - @brains/contracts@0.2.0-alpha.841
  - @brains/db@0.2.0-alpha.841
  - @brains/utils@0.2.0-alpha.841
  - @brains/plugins@0.2.0-alpha.841

## 0.2.0-alpha.840

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.840
  - @brains/contracts@0.2.0-alpha.840
  - @brains/db@0.2.0-alpha.840
  - @brains/utils@0.2.0-alpha.840
  - @brains/plugins@0.2.0-alpha.840

## 0.2.0-alpha.839

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.839
  - @brains/contracts@0.2.0-alpha.839
  - @brains/db@0.2.0-alpha.839
  - @brains/utils@0.2.0-alpha.839
  - @brains/plugins@0.2.0-alpha.839

## 0.2.0-alpha.838

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.838
  - @brains/contracts@0.2.0-alpha.838
  - @brains/db@0.2.0-alpha.838
  - @brains/utils@0.2.0-alpha.838
  - @brains/plugins@0.2.0-alpha.838

## 0.2.0-alpha.837

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.837
  - @brains/contracts@0.2.0-alpha.837
  - @brains/db@0.2.0-alpha.837
  - @brains/utils@0.2.0-alpha.837
  - @brains/plugins@0.2.0-alpha.837

## 0.2.0-alpha.836

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.836
  - @brains/contracts@0.2.0-alpha.836
  - @brains/db@0.2.0-alpha.836
  - @brains/utils@0.2.0-alpha.836
  - @brains/plugins@0.2.0-alpha.836

## 0.2.0-alpha.835

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.835
  - @brains/contracts@0.2.0-alpha.835
  - @brains/db@0.2.0-alpha.835
  - @brains/utils@0.2.0-alpha.835
  - @brains/plugins@0.2.0-alpha.835

## 0.2.0-alpha.834

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.834
  - @brains/contracts@0.2.0-alpha.834
  - @brains/db@0.2.0-alpha.834
  - @brains/utils@0.2.0-alpha.834
  - @brains/plugins@0.2.0-alpha.834

## 0.2.0-alpha.833

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.833
  - @brains/notifications@0.2.0-alpha.833
  - @brains/contracts@0.2.0-alpha.833
  - @brains/db@0.2.0-alpha.833
  - @brains/utils@0.2.0-alpha.833

## 0.2.0-alpha.832

### Patch Changes

- Updated dependencies [[`6d12a5d`](https://github.com/rizom-ai/brains/commit/6d12a5d3938c48f47957e2f85ab8c4209e20c973)]:
  - @brains/contracts@0.2.0-alpha.832
  - @brains/plugins@0.2.0-alpha.832
  - @brains/notifications@0.2.0-alpha.832
  - @brains/db@0.2.0-alpha.832
  - @brains/utils@0.2.0-alpha.832

## 0.2.0-alpha.831

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.831
  - @brains/contracts@0.2.0-alpha.831
  - @brains/db@0.2.0-alpha.831
  - @brains/utils@0.2.0-alpha.831
  - @brains/plugins@0.2.0-alpha.831

## 0.2.0-alpha.830

### Patch Changes

- [#1139](https://github.com/rizom-ai/brains/pull/1139) [`03a1087`](https://github.com/rizom-ai/brains/commit/03a10871fec2f29242082102da5ca204d5a62ebf) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The web and worker processes can open the auth database at the same moment, on a new brain or after an upgrade with a new auth migration. The one that lost used to fail with "table already exists", and its process came up without auth. It now sees the migrations the other process applied and starts.
- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.830
  - @brains/contracts@0.2.0-alpha.830
  - @brains/db@0.2.0-alpha.830
  - @brains/utils@0.2.0-alpha.830
  - @brains/plugins@0.2.0-alpha.830

## 0.2.0-alpha.829

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.829
  - @brains/contracts@0.2.0-alpha.829
  - @brains/db@0.2.0-alpha.829
  - @brains/utils@0.2.0-alpha.829
  - @brains/plugins@0.2.0-alpha.829

## 0.2.0-alpha.828

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.828
  - @brains/contracts@0.2.0-alpha.828
  - @brains/db@0.2.0-alpha.828
  - @brains/utils@0.2.0-alpha.828
  - @brains/plugins@0.2.0-alpha.828

## 0.2.0-alpha.827

### Patch Changes

- Updated dependencies [[`2b36e22`](https://github.com/rizom-ai/brains/commit/2b36e229352a1627e4141d3f5d37eff40e2fcfa3)]:
  - @brains/plugins@0.2.0-alpha.827
  - @brains/notifications@0.2.0-alpha.827
  - @brains/contracts@0.2.0-alpha.827
  - @brains/db@0.2.0-alpha.827
  - @brains/utils@0.2.0-alpha.827

## 0.2.0-alpha.826

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.826
  - @brains/notifications@0.2.0-alpha.826
  - @brains/contracts@0.2.0-alpha.826
  - @brains/db@0.2.0-alpha.826
  - @brains/utils@0.2.0-alpha.826

## 0.2.0-alpha.825

### Patch Changes

- Updated dependencies [[`ff3596f`](https://github.com/rizom-ai/brains/commit/ff3596f31013f1b0a2da9670f640255f967b0f5d)]:
  - @brains/plugins@0.2.0-alpha.825
  - @brains/notifications@0.2.0-alpha.825
  - @brains/contracts@0.2.0-alpha.825
  - @brains/db@0.2.0-alpha.825
  - @brains/utils@0.2.0-alpha.825

## 0.2.0-alpha.824

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.824
  - @brains/contracts@0.2.0-alpha.824
  - @brains/db@0.2.0-alpha.824
  - @brains/utils@0.2.0-alpha.824
  - @brains/plugins@0.2.0-alpha.824

## 0.2.0-alpha.823

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.823
  - @brains/contracts@0.2.0-alpha.823
  - @brains/db@0.2.0-alpha.823
  - @brains/utils@0.2.0-alpha.823
  - @brains/plugins@0.2.0-alpha.823

## 0.2.0-alpha.822

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.822
  - @brains/contracts@0.2.0-alpha.822
  - @brains/db@0.2.0-alpha.822
  - @brains/utils@0.2.0-alpha.822
  - @brains/plugins@0.2.0-alpha.822

## 0.2.0-alpha.821

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.821
  - @brains/contracts@0.2.0-alpha.821
  - @brains/db@0.2.0-alpha.821
  - @brains/utils@0.2.0-alpha.821
  - @brains/plugins@0.2.0-alpha.821

## 0.2.0-alpha.820

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.820
  - @brains/contracts@0.2.0-alpha.820
  - @brains/db@0.2.0-alpha.820
  - @brains/utils@0.2.0-alpha.820
  - @brains/plugins@0.2.0-alpha.820

## 0.2.0-alpha.819

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.819
  - @brains/contracts@0.2.0-alpha.819
  - @brains/db@0.2.0-alpha.819
  - @brains/utils@0.2.0-alpha.819
  - @brains/plugins@0.2.0-alpha.819

## 0.2.0-alpha.818

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.818
  - @brains/contracts@0.2.0-alpha.818
  - @brains/db@0.2.0-alpha.818
  - @brains/utils@0.2.0-alpha.818
  - @brains/plugins@0.2.0-alpha.818

## 0.2.0-alpha.817

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.817
  - @brains/contracts@0.2.0-alpha.817
  - @brains/db@0.2.0-alpha.817
  - @brains/utils@0.2.0-alpha.817
  - @brains/plugins@0.2.0-alpha.817

## 0.2.0-alpha.816

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.816
  - @brains/contracts@0.2.0-alpha.816
  - @brains/db@0.2.0-alpha.816
  - @brains/utils@0.2.0-alpha.816
  - @brains/plugins@0.2.0-alpha.816

## 0.2.0-alpha.815

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.815
  - @brains/contracts@0.2.0-alpha.815
  - @brains/db@0.2.0-alpha.815
  - @brains/utils@0.2.0-alpha.815
  - @brains/plugins@0.2.0-alpha.815

## 0.2.0-alpha.814

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.814
  - @brains/contracts@0.2.0-alpha.814
  - @brains/db@0.2.0-alpha.814
  - @brains/utils@0.2.0-alpha.814
  - @brains/plugins@0.2.0-alpha.814

## 0.2.0-alpha.813

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.813
  - @brains/contracts@0.2.0-alpha.813
  - @brains/db@0.2.0-alpha.813
  - @brains/utils@0.2.0-alpha.813
  - @brains/plugins@0.2.0-alpha.813

## 0.2.0-alpha.812

### Patch Changes

- Updated dependencies [[`bcc97a0`](https://github.com/rizom-ai/brains/commit/bcc97a0dec23b6c283bbec9ffe365490c4ef2662), [`d23cae4`](https://github.com/rizom-ai/brains/commit/d23cae458380fee94c98efd06f25c297f5b86635), [`dfac03d`](https://github.com/rizom-ai/brains/commit/dfac03d683045ff29739080e53cfb802c8a39dff)]:
  - @brains/contracts@0.2.0-alpha.812
  - @brains/plugins@0.2.0-alpha.812
  - @brains/notifications@0.2.0-alpha.812
  - @brains/db@0.2.0-alpha.812
  - @brains/utils@0.2.0-alpha.812

## 0.2.0-alpha.811

### Patch Changes

- Updated dependencies [[`1a339c7`](https://github.com/rizom-ai/brains/commit/1a339c72e4ecf6554503ccb51479d73bfd9e592b)]:
  - @brains/plugins@0.2.0-alpha.811
  - @brains/notifications@0.2.0-alpha.811
  - @brains/contracts@0.2.0-alpha.811
  - @brains/db@0.2.0-alpha.811
  - @brains/utils@0.2.0-alpha.811

## 0.2.0-alpha.810

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.810
  - @brains/contracts@0.2.0-alpha.810
  - @brains/db@0.2.0-alpha.810
  - @brains/utils@0.2.0-alpha.810
  - @brains/plugins@0.2.0-alpha.810

## 0.2.0-alpha.809

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.809
  - @brains/contracts@0.2.0-alpha.809
  - @brains/db@0.2.0-alpha.809
  - @brains/utils@0.2.0-alpha.809
  - @brains/plugins@0.2.0-alpha.809

## 0.2.0-alpha.808

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.808
  - @brains/contracts@0.2.0-alpha.808
  - @brains/db@0.2.0-alpha.808
  - @brains/utils@0.2.0-alpha.808
  - @brains/plugins@0.2.0-alpha.808

## 0.2.0-alpha.807

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.807
  - @brains/contracts@0.2.0-alpha.807
  - @brains/db@0.2.0-alpha.807
  - @brains/utils@0.2.0-alpha.807
  - @brains/plugins@0.2.0-alpha.807

## 0.2.0-alpha.806

### Patch Changes

- Updated dependencies [[`53ff509`](https://github.com/rizom-ai/brains/commit/53ff5094be9e95fbfa5ff39d1e0b153dac72b736)]:
  - @brains/plugins@0.2.0-alpha.806
  - @brains/notifications@0.2.0-alpha.806
  - @brains/contracts@0.2.0-alpha.806
  - @brains/db@0.2.0-alpha.806
  - @brains/utils@0.2.0-alpha.806

## 0.2.0-alpha.805

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.805
  - @brains/contracts@0.2.0-alpha.805
  - @brains/db@0.2.0-alpha.805
  - @brains/utils@0.2.0-alpha.805
  - @brains/plugins@0.2.0-alpha.805

## 0.2.0-alpha.804

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.804
  - @brains/contracts@0.2.0-alpha.804
  - @brains/db@0.2.0-alpha.804
  - @brains/utils@0.2.0-alpha.804
  - @brains/plugins@0.2.0-alpha.804

## 0.2.0-alpha.803

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.803
  - @brains/contracts@0.2.0-alpha.803
  - @brains/db@0.2.0-alpha.803
  - @brains/utils@0.2.0-alpha.803
  - @brains/plugins@0.2.0-alpha.803

## 0.2.0-alpha.802

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.802
  - @brains/contracts@0.2.0-alpha.802
  - @brains/db@0.2.0-alpha.802
  - @brains/utils@0.2.0-alpha.802
  - @brains/plugins@0.2.0-alpha.802

## 0.2.0-alpha.801

### Patch Changes

- Updated dependencies [[`5e2c373`](https://github.com/rizom-ai/brains/commit/5e2c3736ff82b900ecfb6f689fe067b94cb4766c)]:
  - @brains/contracts@0.2.0-alpha.801
  - @brains/notifications@0.2.0-alpha.801
  - @brains/plugins@0.2.0-alpha.801
  - @brains/db@0.2.0-alpha.801
  - @brains/utils@0.2.0-alpha.801

## 0.2.0-alpha.800

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.800
  - @brains/contracts@0.2.0-alpha.800
  - @brains/db@0.2.0-alpha.800
  - @brains/utils@0.2.0-alpha.800
  - @brains/plugins@0.2.0-alpha.800

## 0.2.0-alpha.799

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.799
  - @brains/contracts@0.2.0-alpha.799
  - @brains/db@0.2.0-alpha.799
  - @brains/utils@0.2.0-alpha.799
  - @brains/plugins@0.2.0-alpha.799

## 0.2.0-alpha.798

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.798
  - @brains/contracts@0.2.0-alpha.798
  - @brains/db@0.2.0-alpha.798
  - @brains/utils@0.2.0-alpha.798
  - @brains/plugins@0.2.0-alpha.798

## 0.2.0-alpha.797

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.797
  - @brains/contracts@0.2.0-alpha.797
  - @brains/db@0.2.0-alpha.797
  - @brains/utils@0.2.0-alpha.797
  - @brains/plugins@0.2.0-alpha.797

## 0.2.0-alpha.796

### Patch Changes

- Updated dependencies [[`bc2a12d`](https://github.com/rizom-ai/brains/commit/bc2a12dd42e5b90b532d2212f1b5ca92e23ca5d8)]:
  - @brains/plugins@0.2.0-alpha.796
  - @brains/notifications@0.2.0-alpha.796
  - @brains/contracts@0.2.0-alpha.796
  - @brains/db@0.2.0-alpha.796
  - @brains/utils@0.2.0-alpha.796

## 0.2.0-alpha.795

### Patch Changes

- Updated dependencies [[`fd4b85e`](https://github.com/rizom-ai/brains/commit/fd4b85e54f30fdfdfb84a8485d23c0d95dc480c9)]:
  - @brains/plugins@0.2.0-alpha.795
  - @brains/notifications@0.2.0-alpha.795
  - @brains/contracts@0.2.0-alpha.795
  - @brains/db@0.2.0-alpha.795
  - @brains/utils@0.2.0-alpha.795

## 0.2.0-alpha.794

### Patch Changes

- Updated dependencies [[`6cf28c6`](https://github.com/rizom-ai/brains/commit/6cf28c6fe5e38b4569b4ff0dc9b328cff20c0205)]:
  - @brains/contracts@0.2.0-alpha.794
  - @brains/notifications@0.2.0-alpha.794
  - @brains/plugins@0.2.0-alpha.794
  - @brains/db@0.2.0-alpha.794
  - @brains/utils@0.2.0-alpha.794

## 0.2.0-alpha.793

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.793
  - @brains/contracts@0.2.0-alpha.793
  - @brains/db@0.2.0-alpha.793
  - @brains/utils@0.2.0-alpha.793
  - @brains/plugins@0.2.0-alpha.793

## 0.2.0-alpha.792

### Patch Changes

- Updated dependencies [[`a52afd8`](https://github.com/rizom-ai/brains/commit/a52afd851a87a7333c51dfec485d59136dbf418e)]:
  - @brains/contracts@0.2.0-alpha.792
  - @brains/notifications@0.2.0-alpha.792
  - @brains/plugins@0.2.0-alpha.792
  - @brains/db@0.2.0-alpha.792
  - @brains/utils@0.2.0-alpha.792

## 0.2.0-alpha.791

### Patch Changes

- [#1072](https://github.com/rizom-ai/brains/pull/1072) [`6307fc5`](https://github.com/rizom-ai/brains/commit/6307fc553464f6ac37d4fff71c83e68a8b926dc4) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Signing in to Matrix with your brain now completes. Approving the sign-in kept the request's OIDC nonce out of the approval form, so the brain rejected its own approval with "Invalid authorization approval token". The approval form now carries the nonce, and the ID token the homeserver receives includes it.
- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.791
  - @brains/contracts@0.2.0-alpha.791
  - @brains/db@0.2.0-alpha.791
  - @brains/utils@0.2.0-alpha.791
  - @brains/plugins@0.2.0-alpha.791

## 0.2.0-alpha.790

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.790
  - @brains/contracts@0.2.0-alpha.790
  - @brains/db@0.2.0-alpha.790
  - @brains/utils@0.2.0-alpha.790
  - @brains/plugins@0.2.0-alpha.790

## 0.2.0-alpha.789

### Patch Changes

- Updated dependencies [[`a5be1aa`](https://github.com/rizom-ai/brains/commit/a5be1aa11f9f800c98551ee091ac3ef6fb397158)]:
  - @brains/plugins@0.2.0-alpha.789
  - @brains/contracts@0.2.0-alpha.789
  - @brains/notifications@0.2.0-alpha.789
  - @brains/db@0.2.0-alpha.789
  - @brains/utils@0.2.0-alpha.789

## 0.2.0-alpha.788

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.788
  - @brains/contracts@0.2.0-alpha.788
  - @brains/db@0.2.0-alpha.788
  - @brains/utils@0.2.0-alpha.788
  - @brains/plugins@0.2.0-alpha.788

## 0.2.0-alpha.787

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.787
  - @brains/contracts@0.2.0-alpha.787
  - @brains/db@0.2.0-alpha.787
  - @brains/utils@0.2.0-alpha.787
  - @brains/plugins@0.2.0-alpha.787

## 0.2.0-alpha.786

### Patch Changes

- Updated dependencies [[`d7c683c`](https://github.com/rizom-ai/brains/commit/d7c683c94c2b1dce52ff205736602f34ce94e043)]:
  - @brains/plugins@0.2.0-alpha.786
  - @brains/notifications@0.2.0-alpha.786
  - @brains/contracts@0.2.0-alpha.786
  - @brains/db@0.2.0-alpha.786
  - @brains/utils@0.2.0-alpha.786

## 0.2.0-alpha.785

### Patch Changes

- Updated dependencies [[`cb60a08`](https://github.com/rizom-ai/brains/commit/cb60a08f9fce15bc93c936eec65a5b34fd5f979a)]:
  - @brains/plugins@0.2.0-alpha.785
  - @brains/notifications@0.2.0-alpha.785
  - @brains/contracts@0.2.0-alpha.785
  - @brains/db@0.2.0-alpha.785
  - @brains/utils@0.2.0-alpha.785

## 0.2.0-alpha.784

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.784
  - @brains/contracts@0.2.0-alpha.784
  - @brains/db@0.2.0-alpha.784
  - @brains/utils@0.2.0-alpha.784
  - @brains/plugins@0.2.0-alpha.784

## 0.2.0-alpha.783

### Patch Changes

- Updated dependencies [[`375b33c`](https://github.com/rizom-ai/brains/commit/375b33c14e11cbef1e3caef02fced51f2fd6039b)]:
  - @brains/plugins@0.2.0-alpha.783
  - @brains/notifications@0.2.0-alpha.783
  - @brains/contracts@0.2.0-alpha.783
  - @brains/db@0.2.0-alpha.783
  - @brains/utils@0.2.0-alpha.783

## 0.2.0-alpha.782

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.782
  - @brains/contracts@0.2.0-alpha.782
  - @brains/db@0.2.0-alpha.782
  - @brains/utils@0.2.0-alpha.782
  - @brains/plugins@0.2.0-alpha.782

## 0.2.0-alpha.781

### Patch Changes

- Updated dependencies [[`6a9fe95`](https://github.com/rizom-ai/brains/commit/6a9fe9533aa608c32c586f3eb10d27fc532f58b9), [`b1b08de`](https://github.com/rizom-ai/brains/commit/b1b08de76f5779cbb32b6f0d0e5e5f20a798f7ab)]:
  - @brains/plugins@0.2.0-alpha.781
  - @brains/contracts@0.2.0-alpha.781
  - @brains/notifications@0.2.0-alpha.781
  - @brains/db@0.2.0-alpha.781
  - @brains/utils@0.2.0-alpha.781

## 0.2.0-alpha.780

### Patch Changes

- Updated dependencies [[`f9aae55`](https://github.com/rizom-ai/brains/commit/f9aae553b12c1de03839ef758e1321cf6b86c5cc)]:
  - @brains/contracts@0.2.0-alpha.780
  - @brains/notifications@0.2.0-alpha.780
  - @brains/plugins@0.2.0-alpha.780
  - @brains/db@0.2.0-alpha.780
  - @brains/utils@0.2.0-alpha.780

## 0.2.0-alpha.779

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.779
  - @brains/contracts@0.2.0-alpha.779
  - @brains/db@0.2.0-alpha.779
  - @brains/utils@0.2.0-alpha.779
  - @brains/plugins@0.2.0-alpha.779

## 0.2.0-alpha.778

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.778
  - @brains/contracts@0.2.0-alpha.778
  - @brains/db@0.2.0-alpha.778
  - @brains/utils@0.2.0-alpha.778
  - @brains/plugins@0.2.0-alpha.778

## 0.2.0-alpha.777

### Patch Changes

- Updated dependencies [[`0a8b563`](https://github.com/rizom-ai/brains/commit/0a8b5632c175ac618101aed5ae9fa727a6408743)]:
  - @brains/contracts@0.2.0-alpha.777
  - @brains/notifications@0.2.0-alpha.777
  - @brains/plugins@0.2.0-alpha.777
  - @brains/db@0.2.0-alpha.777
  - @brains/utils@0.2.0-alpha.777

## 0.2.0-alpha.776

### Patch Changes

- [#1053](https://github.com/rizom-ai/brains/pull/1053) [`fab1f73`](https://github.com/rizom-ai/brains/commit/fab1f73985b8fc7f63f332f252d233b20c5f4be5) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A brain can talk on Matrix. The chat interface gains a `matrix` platform on Beeper's Chat SDK adapter, configured by `MATRIX_BASE_URL`, `MATRIX_USER_ID` and `MATRIX_PASSWORD`; it answers direct messages, posts approvals as text, and delivers invitations and notifications to a Matrix user by DM. The new `matrix` bundle adds the `matrix-server` plugin, which fronts a Tuwunel homeserver at the brain's own domain: it forwards `/_matrix`, serves the Matrix well-known documents, registers the brain's bot, and lets people sign in to the homeserver with their brain account, which records their Matrix id as theirs. Each peer brain trusted at `trusted` gets a room open only to the two servers, and the bot joins a room only when a trusted peer's bot invites it. A provisioned OAuth client can declare the identity its sign-ins prove, a notification recipient can be a Matrix user, and `a2a:peer-trust-changed` is broadcast when a peer's trust changes.
- Updated dependencies [[`fab1f73`](https://github.com/rizom-ai/brains/commit/fab1f73985b8fc7f63f332f252d233b20c5f4be5)]:
  - @brains/notifications@0.2.0-alpha.776
  - @brains/contracts@0.2.0-alpha.776
  - @brains/plugins@0.2.0-alpha.776
  - @brains/db@0.2.0-alpha.776
  - @brains/utils@0.2.0-alpha.776

## 0.2.0-alpha.775

### Patch Changes

- [#1051](https://github.com/rizom-ai/brains/pull/1051) [`8158b6a`](https://github.com/rizom-ai/brains/commit/8158b6a3d2153258161cc3781a5fe31de74e94a2) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A brain is an OpenID Connect provider. A sign-in that asks for `openid` gets a signed ID token, carrying the authorization request's `nonce` and, with `profile`, the person's name and `preferred_username`. `/userinfo` returns the same claims for an `openid` access token, and `/.well-known/openid-configuration` describes the provider. A person's `preferred_username` is derived from their display name on first use and never changes afterward. A plugin can register a confidential OAuth client under an id and secret it chooses with `provisionOAuthClient`, and such a client is never pruned.
- Updated dependencies [[`8158b6a`](https://github.com/rizom-ai/brains/commit/8158b6a3d2153258161cc3781a5fe31de74e94a2)]:
  - @brains/contracts@0.2.0-alpha.775
  - @brains/plugins@0.2.0-alpha.775
  - @brains/notifications@0.2.0-alpha.775
  - @brains/db@0.2.0-alpha.775
  - @brains/utils@0.2.0-alpha.775

## 0.2.0-alpha.774

### Patch Changes

- Updated dependencies [[`5f4f490`](https://github.com/rizom-ai/brains/commit/5f4f4906df85ca3a208b3b20f820cb23dbe6679d)]:
  - @brains/plugins@0.2.0-alpha.774
  - @brains/notifications@0.2.0-alpha.774
  - @brains/contracts@0.2.0-alpha.774
  - @brains/db@0.2.0-alpha.774
  - @brains/utils@0.2.0-alpha.774

## 0.2.0-alpha.773

### Patch Changes

- Updated dependencies [[`eacc803`](https://github.com/rizom-ai/brains/commit/eacc803d541ffa9f20c74278176c20abc85b6778)]:
  - @brains/plugins@0.2.0-alpha.773
  - @brains/notifications@0.2.0-alpha.773
  - @brains/contracts@0.2.0-alpha.773
  - @brains/db@0.2.0-alpha.773
  - @brains/utils@0.2.0-alpha.773

## 0.2.0-alpha.772

### Patch Changes

- Updated dependencies [[`cb6fc29`](https://github.com/rizom-ai/brains/commit/cb6fc29dd5bed47a6d619d5e0eaeb477110d7fb3), [`08e8ee5`](https://github.com/rizom-ai/brains/commit/08e8ee536d674ee23a1abb5fd0d0a8205a12a3d4), [`74901a1`](https://github.com/rizom-ai/brains/commit/74901a1e43935e5e64ecaab090c0824689bf0631)]:
  - @brains/plugins@0.2.0-alpha.772
  - @brains/contracts@0.2.0-alpha.772
  - @brains/notifications@0.2.0-alpha.772
  - @brains/db@0.2.0-alpha.772
  - @brains/utils@0.2.0-alpha.772

## 0.2.0-alpha.771

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.771
  - @brains/notifications@0.2.0-alpha.771
  - @brains/contracts@0.2.0-alpha.771
  - @brains/db@0.2.0-alpha.771
  - @brains/utils@0.2.0-alpha.771

## 0.2.0-alpha.770

### Patch Changes

- Updated dependencies [[`2c7ccfd`](https://github.com/rizom-ai/brains/commit/2c7ccfddef74cab5c2b9ab408c336ea5688f1e7e)]:
  - @brains/plugins@0.2.0-alpha.770
  - @brains/notifications@0.2.0-alpha.770
  - @brains/contracts@0.2.0-alpha.770
  - @brains/db@0.2.0-alpha.770
  - @brains/utils@0.2.0-alpha.770

## 0.2.0-alpha.769

### Patch Changes

- Updated dependencies [[`f388015`](https://github.com/rizom-ai/brains/commit/f3880158840d002dfd99e8f776302f36b63b2a76), [`dbdacf0`](https://github.com/rizom-ai/brains/commit/dbdacf0ad7012517a1b8b767393f43e0d734a399)]:
  - @brains/contracts@0.2.0-alpha.769
  - @brains/plugins@0.2.0-alpha.769
  - @brains/notifications@0.2.0-alpha.769
  - @brains/db@0.2.0-alpha.769
  - @brains/utils@0.2.0-alpha.769

## 0.2.0-alpha.768

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.768
  - @brains/contracts@0.2.0-alpha.768
  - @brains/db@0.2.0-alpha.768
  - @brains/utils@0.2.0-alpha.768
  - @brains/plugins@0.2.0-alpha.768

## 0.2.0-alpha.767

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.767
  - @brains/contracts@0.2.0-alpha.767
  - @brains/db@0.2.0-alpha.767
  - @brains/utils@0.2.0-alpha.767
  - @brains/plugins@0.2.0-alpha.767

## 0.2.0-alpha.766

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.766
  - @brains/contracts@0.2.0-alpha.766
  - @brains/db@0.2.0-alpha.766
  - @brains/utils@0.2.0-alpha.766
  - @brains/plugins@0.2.0-alpha.766

## 0.2.0-alpha.765

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.765
  - @brains/contracts@0.2.0-alpha.765
  - @brains/db@0.2.0-alpha.765
  - @brains/utils@0.2.0-alpha.765
  - @brains/plugins@0.2.0-alpha.765

## 0.2.0-alpha.764

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.764
  - @brains/contracts@0.2.0-alpha.764
  - @brains/db@0.2.0-alpha.764
  - @brains/utils@0.2.0-alpha.764
  - @brains/plugins@0.2.0-alpha.764

## 0.2.0-alpha.763

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.763
  - @brains/contracts@0.2.0-alpha.763
  - @brains/db@0.2.0-alpha.763
  - @brains/utils@0.2.0-alpha.763
  - @brains/plugins@0.2.0-alpha.763

## 0.2.0-alpha.762

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.762
  - @brains/contracts@0.2.0-alpha.762
  - @brains/db@0.2.0-alpha.762
  - @brains/utils@0.2.0-alpha.762
  - @brains/plugins@0.2.0-alpha.762

## 0.2.0-alpha.761

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.761
  - @brains/contracts@0.2.0-alpha.761
  - @brains/db@0.2.0-alpha.761
  - @brains/utils@0.2.0-alpha.761
  - @brains/plugins@0.2.0-alpha.761

## 0.2.0-alpha.760

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.760
  - @brains/contracts@0.2.0-alpha.760
  - @brains/db@0.2.0-alpha.760
  - @brains/utils@0.2.0-alpha.760
  - @brains/plugins@0.2.0-alpha.760

## 0.2.0-alpha.759

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.759
  - @brains/contracts@0.2.0-alpha.759
  - @brains/db@0.2.0-alpha.759
  - @brains/utils@0.2.0-alpha.759
  - @brains/plugins@0.2.0-alpha.759

## 0.2.0-alpha.758

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.758
  - @brains/contracts@0.2.0-alpha.758
  - @brains/db@0.2.0-alpha.758
  - @brains/utils@0.2.0-alpha.758
  - @brains/plugins@0.2.0-alpha.758

## 0.2.0-alpha.757

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.757
  - @brains/contracts@0.2.0-alpha.757
  - @brains/db@0.2.0-alpha.757
  - @brains/utils@0.2.0-alpha.757
  - @brains/plugins@0.2.0-alpha.757

## 0.2.0-alpha.756

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.756
  - @brains/contracts@0.2.0-alpha.756
  - @brains/db@0.2.0-alpha.756
  - @brains/utils@0.2.0-alpha.756
  - @brains/plugins@0.2.0-alpha.756

## 0.2.0-alpha.755

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.755
  - @brains/contracts@0.2.0-alpha.755
  - @brains/db@0.2.0-alpha.755
  - @brains/utils@0.2.0-alpha.755
  - @brains/plugins@0.2.0-alpha.755

## 0.2.0-alpha.754

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.754
  - @brains/contracts@0.2.0-alpha.754
  - @brains/db@0.2.0-alpha.754
  - @brains/utils@0.2.0-alpha.754
  - @brains/plugins@0.2.0-alpha.754

## 0.2.0-alpha.753

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.753
  - @brains/contracts@0.2.0-alpha.753
  - @brains/db@0.2.0-alpha.753
  - @brains/utils@0.2.0-alpha.753
  - @brains/plugins@0.2.0-alpha.753

## 0.2.0-alpha.752

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.752
  - @brains/notifications@0.2.0-alpha.752
  - @brains/contracts@0.2.0-alpha.752
  - @brains/db@0.2.0-alpha.752
  - @brains/utils@0.2.0-alpha.752

## 0.2.0-alpha.751

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.751
  - @brains/contracts@0.2.0-alpha.751
  - @brains/db@0.2.0-alpha.751
  - @brains/utils@0.2.0-alpha.751
  - @brains/plugins@0.2.0-alpha.751

## 0.2.0-alpha.750

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.750
  - @brains/notifications@0.2.0-alpha.750
  - @brains/contracts@0.2.0-alpha.750
  - @brains/db@0.2.0-alpha.750
  - @brains/utils@0.2.0-alpha.750

## 0.2.0-alpha.749

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.749
  - @brains/contracts@0.2.0-alpha.749
  - @brains/db@0.2.0-alpha.749
  - @brains/utils@0.2.0-alpha.749
  - @brains/plugins@0.2.0-alpha.749

## 0.2.0-alpha.748

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.748
  - @brains/contracts@0.2.0-alpha.748
  - @brains/db@0.2.0-alpha.748
  - @brains/utils@0.2.0-alpha.748
  - @brains/plugins@0.2.0-alpha.748

## 0.2.0-alpha.747

### Patch Changes

- Updated dependencies [[`2aaa9d1`](https://github.com/rizom-ai/brains/commit/2aaa9d14fb6facf57d4767663729d8e983428f9a)]:
  - @brains/contracts@0.2.0-alpha.747
  - @brains/utils@0.2.0-alpha.747
  - @brains/notifications@0.2.0-alpha.747
  - @brains/plugins@0.2.0-alpha.747
  - @brains/db@0.2.0-alpha.747

## 0.2.0-alpha.746

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.746
  - @brains/contracts@0.2.0-alpha.746
  - @brains/db@0.2.0-alpha.746
  - @brains/utils@0.2.0-alpha.746
  - @brains/plugins@0.2.0-alpha.746

## 0.2.0-alpha.745

### Patch Changes

- Updated dependencies [[`0875c14`](https://github.com/rizom-ai/brains/commit/0875c14c126c95e76cc5c9df7401a44412a4ef9b), [`8393f8e`](https://github.com/rizom-ai/brains/commit/8393f8e871f863905249e550cfae2f58c2fc4e64)]:
  - @brains/plugins@0.2.0-alpha.745
  - @brains/contracts@0.2.0-alpha.745
  - @brains/notifications@0.2.0-alpha.745
  - @brains/db@0.2.0-alpha.745
  - @brains/utils@0.2.0-alpha.745

## 0.2.0-alpha.744

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.744
  - @brains/contracts@0.2.0-alpha.744
  - @brains/db@0.2.0-alpha.744
  - @brains/utils@0.2.0-alpha.744
  - @brains/plugins@0.2.0-alpha.744

## 0.2.0-alpha.743

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.743
  - @brains/contracts@0.2.0-alpha.743
  - @brains/db@0.2.0-alpha.743
  - @brains/utils@0.2.0-alpha.743
  - @brains/plugins@0.2.0-alpha.743

## 0.2.0-alpha.742

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.742
  - @brains/notifications@0.2.0-alpha.742
  - @brains/contracts@0.2.0-alpha.742
  - @brains/db@0.2.0-alpha.742
  - @brains/utils@0.2.0-alpha.742

## 0.2.0-alpha.741

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.741
  - @brains/contracts@0.2.0-alpha.741
  - @brains/db@0.2.0-alpha.741
  - @brains/utils@0.2.0-alpha.741
  - @brains/plugins@0.2.0-alpha.741

## 0.2.0-alpha.740

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.740
  - @brains/contracts@0.2.0-alpha.740
  - @brains/db@0.2.0-alpha.740
  - @brains/utils@0.2.0-alpha.740
  - @brains/plugins@0.2.0-alpha.740

## 0.2.0-alpha.739

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.739
  - @brains/contracts@0.2.0-alpha.739
  - @brains/db@0.2.0-alpha.739
  - @brains/utils@0.2.0-alpha.739
  - @brains/plugins@0.2.0-alpha.739

## 0.2.0-alpha.738

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.738
  - @brains/contracts@0.2.0-alpha.738
  - @brains/db@0.2.0-alpha.738
  - @brains/utils@0.2.0-alpha.738
  - @brains/plugins@0.2.0-alpha.738

## 0.2.0-alpha.737

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.737
  - @brains/contracts@0.2.0-alpha.737
  - @brains/db@0.2.0-alpha.737
  - @brains/utils@0.2.0-alpha.737
  - @brains/plugins@0.2.0-alpha.737

## 0.2.0-alpha.736

### Patch Changes

- [#990](https://github.com/rizom-ai/brains/pull/990) [`1692317`](https://github.com/rizom-ai/brains/commit/16923178f2424787d96961720f56f0a0ebaa1ab2) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A brain can be mounted as a network drive. The new opt-in `webdav` plugin (`add: [webdav]`) serves the brain's entities over WebDAV on `/dav`, as the folders and files `brain-data/` holds, at the visibility of the person signed in: anything they may not see is not listed and answers 404. A mount signs in with an app password, created in Studio under Account → Drive: a generated username and password shown once, read-only unless saving is allowed when it is created, valid for the drive only, expiring after a year, revocable, and refused over plain HTTP except on localhost. Saving, creating and deleting a markdown file through the drive go through the type's validation, the entity action and visibility policies and a stale-write check, as a Studio edit does; an image file in `image/` is stored as an asset with its image entity, as a file imported from `brain-data/` is; editors' temporary files and new empty folders are held per person in memory and never become entities. The drive offers WebDAV class 2 locks, which macOS Finder and Windows need to mount it writable. Renaming files and saving documents are not offered. The tab shows the drive address and the steps for GNOME Files and rclone. Web routes may now declare `HEAD` and the WebDAV methods, and entity file placement moved from directory-sync into the shared `@brains/entity-placement` package with no change to any path.
- Updated dependencies [[`1692317`](https://github.com/rizom-ai/brains/commit/16923178f2424787d96961720f56f0a0ebaa1ab2)]:
  - @brains/plugins@0.2.0-alpha.736
  - @brains/contracts@0.2.0-alpha.736
  - @brains/notifications@0.2.0-alpha.736
  - @brains/db@0.2.0-alpha.736
  - @brains/utils@0.2.0-alpha.736

## 0.2.0-alpha.735

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.735
  - @brains/contracts@0.2.0-alpha.735
  - @brains/db@0.2.0-alpha.735
  - @brains/utils@0.2.0-alpha.735
  - @brains/plugins@0.2.0-alpha.735

## 0.2.0-alpha.734

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.734
  - @brains/contracts@0.2.0-alpha.734
  - @brains/db@0.2.0-alpha.734
  - @brains/utils@0.2.0-alpha.734
  - @brains/plugins@0.2.0-alpha.734

## 0.2.0-alpha.733

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.733
  - @brains/contracts@0.2.0-alpha.733
  - @brains/db@0.2.0-alpha.733
  - @brains/utils@0.2.0-alpha.733
  - @brains/plugins@0.2.0-alpha.733

## 0.2.0-alpha.732

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.732
  - @brains/contracts@0.2.0-alpha.732
  - @brains/db@0.2.0-alpha.732
  - @brains/utils@0.2.0-alpha.732
  - @brains/plugins@0.2.0-alpha.732

## 0.2.0-alpha.731

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.731
  - @brains/contracts@0.2.0-alpha.731
  - @brains/db@0.2.0-alpha.731
  - @brains/utils@0.2.0-alpha.731
  - @brains/plugins@0.2.0-alpha.731

## 0.2.0-alpha.730

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.730
  - @brains/contracts@0.2.0-alpha.730
  - @brains/db@0.2.0-alpha.730
  - @brains/utils@0.2.0-alpha.730
  - @brains/plugins@0.2.0-alpha.730

## 0.2.0-alpha.729

### Patch Changes

- Updated dependencies [[`a4b9043`](https://github.com/rizom-ai/brains/commit/a4b9043d23201ce8519f19115771951832f00735)]:
  - @brains/plugins@0.2.0-alpha.729
  - @brains/notifications@0.2.0-alpha.729
  - @brains/contracts@0.2.0-alpha.729
  - @brains/db@0.2.0-alpha.729
  - @brains/utils@0.2.0-alpha.729

## 0.2.0-alpha.728

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.728
  - @brains/notifications@0.2.0-alpha.728
  - @brains/contracts@0.2.0-alpha.728
  - @brains/db@0.2.0-alpha.728
  - @brains/utils@0.2.0-alpha.728

## 0.2.0-alpha.727

### Patch Changes

- [#966](https://github.com/rizom-ai/brains/pull/966) [`65485d2`](https://github.com/rizom-ai/brains/commit/65485d2de8aaedaa77781bf3b6367cc093f86a7c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A job started by a signed-in person runs again in a brain with a separate worker. Since the typed bus contracts landed, the auth service answered `auth:principal:resolve` in the web process only, so the worker could not resolve the requester's account and refused every such job with "The requester is not permitted": a generation approved in chat or Studio failed after its confirmation. The auth service answers it in every process.
- Updated dependencies [[`a57b365`](https://github.com/rizom-ai/brains/commit/a57b365b06adc462b6c4323d17e7046119f0a90b)]:
  - @brains/plugins@0.2.0-alpha.727
  - @brains/contracts@0.2.0-alpha.727
  - @brains/notifications@0.2.0-alpha.727
  - @brains/db@0.2.0-alpha.727
  - @brains/utils@0.2.0-alpha.727

## 0.2.0-alpha.726

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.726
  - @brains/contracts@0.2.0-alpha.726
  - @brains/db@0.2.0-alpha.726
  - @brains/utils@0.2.0-alpha.726
  - @brains/plugins@0.2.0-alpha.726

## 0.2.0-alpha.725

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.725
  - @brains/contracts@0.2.0-alpha.725
  - @brains/db@0.2.0-alpha.725
  - @brains/utils@0.2.0-alpha.725
  - @brains/plugins@0.2.0-alpha.725

## 0.2.0-alpha.724

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.724
  - @brains/contracts@0.2.0-alpha.724
  - @brains/db@0.2.0-alpha.724
  - @brains/utils@0.2.0-alpha.724
  - @brains/plugins@0.2.0-alpha.724

## 0.2.0-alpha.723

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.723
  - @brains/contracts@0.2.0-alpha.723
  - @brains/db@0.2.0-alpha.723
  - @brains/utils@0.2.0-alpha.723
  - @brains/plugins@0.2.0-alpha.723

## 0.2.0-alpha.722

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.722
  - @brains/contracts@0.2.0-alpha.722
  - @brains/db@0.2.0-alpha.722
  - @brains/utils@0.2.0-alpha.722
  - @brains/plugins@0.2.0-alpha.722

## 0.2.0-alpha.721

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.721
  - @brains/contracts@0.2.0-alpha.721
  - @brains/db@0.2.0-alpha.721
  - @brains/utils@0.2.0-alpha.721
  - @brains/plugins@0.2.0-alpha.721

## 0.2.0-alpha.720

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.720
  - @brains/contracts@0.2.0-alpha.720
  - @brains/db@0.2.0-alpha.720
  - @brains/utils@0.2.0-alpha.720
  - @brains/plugins@0.2.0-alpha.720

## 0.2.0-alpha.719

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.719
  - @brains/contracts@0.2.0-alpha.719
  - @brains/db@0.2.0-alpha.719
  - @brains/utils@0.2.0-alpha.719
  - @brains/plugins@0.2.0-alpha.719

## 0.2.0-alpha.718

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.718
  - @brains/contracts@0.2.0-alpha.718
  - @brains/db@0.2.0-alpha.718
  - @brains/utils@0.2.0-alpha.718
  - @brains/plugins@0.2.0-alpha.718

## 0.2.0-alpha.717

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.717
  - @brains/contracts@0.2.0-alpha.717
  - @brains/db@0.2.0-alpha.717
  - @brains/utils@0.2.0-alpha.717
  - @brains/plugins@0.2.0-alpha.717

## 0.2.0-alpha.716

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.716
  - @brains/contracts@0.2.0-alpha.716
  - @brains/db@0.2.0-alpha.716
  - @brains/utils@0.2.0-alpha.716
  - @brains/plugins@0.2.0-alpha.716

## 0.2.0-alpha.715

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.715
  - @brains/contracts@0.2.0-alpha.715
  - @brains/db@0.2.0-alpha.715
  - @brains/utils@0.2.0-alpha.715
  - @brains/plugins@0.2.0-alpha.715

## 0.2.0-alpha.714

### Patch Changes

- Updated dependencies [[`0741d0b`](https://github.com/rizom-ai/brains/commit/0741d0bf34ec3f086221ced6f212b57256fc4ca8), [`9bd95ad`](https://github.com/rizom-ai/brains/commit/9bd95ade782101ba4ead0e9686ba866c80c91bd9), [`178a524`](https://github.com/rizom-ai/brains/commit/178a524e797981b5435c8bdec297ee48bd374651), [`3e82a18`](https://github.com/rizom-ai/brains/commit/3e82a18e9850f3257ba1683919e877110d75bdcc)]:
  - @brains/plugins@0.2.0-alpha.714
  - @brains/notifications@0.2.0-alpha.714
  - @brains/contracts@0.2.0-alpha.714
  - @brains/db@0.2.0-alpha.714
  - @brains/utils@0.2.0-alpha.714

## 0.2.0-alpha.713

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.713
  - @brains/contracts@0.2.0-alpha.713
  - @brains/db@0.2.0-alpha.713
  - @brains/utils@0.2.0-alpha.713
  - @brains/plugins@0.2.0-alpha.713

## 0.2.0-alpha.712

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.712
  - @brains/contracts@0.2.0-alpha.712
  - @brains/db@0.2.0-alpha.712
  - @brains/utils@0.2.0-alpha.712
  - @brains/plugins@0.2.0-alpha.712

## 0.2.0-alpha.711

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.711
  - @brains/contracts@0.2.0-alpha.711
  - @brains/db@0.2.0-alpha.711
  - @brains/utils@0.2.0-alpha.711
  - @brains/plugins@0.2.0-alpha.711

## 0.2.0-alpha.710

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.710
  - @brains/contracts@0.2.0-alpha.710
  - @brains/db@0.2.0-alpha.710
  - @brains/utils@0.2.0-alpha.710
  - @brains/plugins@0.2.0-alpha.710

## 0.2.0-alpha.709

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.709
  - @brains/contracts@0.2.0-alpha.709
  - @brains/db@0.2.0-alpha.709
  - @brains/utils@0.2.0-alpha.709
  - @brains/plugins@0.2.0-alpha.709

## 0.2.0-alpha.708

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.708
  - @brains/contracts@0.2.0-alpha.708
  - @brains/db@0.2.0-alpha.708
  - @brains/utils@0.2.0-alpha.708
  - @brains/plugins@0.2.0-alpha.708

## 0.2.0-alpha.707

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.707
  - @brains/contracts@0.2.0-alpha.707
  - @brains/db@0.2.0-alpha.707
  - @brains/utils@0.2.0-alpha.707
  - @brains/plugins@0.2.0-alpha.707

## 0.2.0-alpha.706

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.706
  - @brains/contracts@0.2.0-alpha.706
  - @brains/db@0.2.0-alpha.706
  - @brains/utils@0.2.0-alpha.706
  - @brains/plugins@0.2.0-alpha.706

## 0.2.0-alpha.705

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.705
  - @brains/contracts@0.2.0-alpha.705
  - @brains/db@0.2.0-alpha.705
  - @brains/utils@0.2.0-alpha.705
  - @brains/plugins@0.2.0-alpha.705

## 0.2.0-alpha.704

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.704
  - @brains/contracts@0.2.0-alpha.704
  - @brains/db@0.2.0-alpha.704
  - @brains/utils@0.2.0-alpha.704
  - @brains/plugins@0.2.0-alpha.704

## 0.2.0-alpha.703

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.703
  - @brains/contracts@0.2.0-alpha.703
  - @brains/db@0.2.0-alpha.703
  - @brains/utils@0.2.0-alpha.703
  - @brains/plugins@0.2.0-alpha.703

## 0.2.0-alpha.702

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.702
  - @brains/contracts@0.2.0-alpha.702
  - @brains/db@0.2.0-alpha.702
  - @brains/utils@0.2.0-alpha.702
  - @brains/plugins@0.2.0-alpha.702

## 0.2.0-alpha.701

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.701
  - @brains/contracts@0.2.0-alpha.701
  - @brains/db@0.2.0-alpha.701
  - @brains/utils@0.2.0-alpha.701
  - @brains/plugins@0.2.0-alpha.701

## 0.2.0-alpha.700

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.700
  - @brains/contracts@0.2.0-alpha.700
  - @brains/db@0.2.0-alpha.700
  - @brains/utils@0.2.0-alpha.700
  - @brains/plugins@0.2.0-alpha.700

## 0.2.0-alpha.699

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.699
  - @brains/contracts@0.2.0-alpha.699
  - @brains/db@0.2.0-alpha.699
  - @brains/utils@0.2.0-alpha.699
  - @brains/plugins@0.2.0-alpha.699

## 0.2.0-alpha.698

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.698
  - @brains/contracts@0.2.0-alpha.698
  - @brains/db@0.2.0-alpha.698
  - @brains/utils@0.2.0-alpha.698
  - @brains/plugins@0.2.0-alpha.698

## 0.2.0-alpha.697

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.697
  - @brains/contracts@0.2.0-alpha.697
  - @brains/db@0.2.0-alpha.697
  - @brains/utils@0.2.0-alpha.697
  - @brains/plugins@0.2.0-alpha.697

## 0.2.0-alpha.696

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.696
  - @brains/contracts@0.2.0-alpha.696
  - @brains/db@0.2.0-alpha.696
  - @brains/utils@0.2.0-alpha.696
  - @brains/plugins@0.2.0-alpha.696

## 0.2.0-alpha.695

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.695
  - @brains/contracts@0.2.0-alpha.695
  - @brains/db@0.2.0-alpha.695
  - @brains/utils@0.2.0-alpha.695
  - @brains/plugins@0.2.0-alpha.695

## 0.2.0-alpha.694

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.694
  - @brains/contracts@0.2.0-alpha.694
  - @brains/db@0.2.0-alpha.694
  - @brains/utils@0.2.0-alpha.694
  - @brains/plugins@0.2.0-alpha.694

## 0.2.0-alpha.693

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.693
  - @brains/contracts@0.2.0-alpha.693
  - @brains/db@0.2.0-alpha.693
  - @brains/utils@0.2.0-alpha.693
  - @brains/plugins@0.2.0-alpha.693

## 0.2.0-alpha.692

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.692
  - @brains/contracts@0.2.0-alpha.692
  - @brains/db@0.2.0-alpha.692
  - @brains/utils@0.2.0-alpha.692
  - @brains/plugins@0.2.0-alpha.692

## 0.2.0-alpha.691

### Patch Changes

- Updated dependencies [[`dd6b1c7`](https://github.com/rizom-ai/brains/commit/dd6b1c722f7502a7fcfb2915a35dbf578a136298)]:
  - @brains/contracts@0.2.0-alpha.691
  - @brains/plugins@0.2.0-alpha.691
  - @brains/notifications@0.2.0-alpha.691
  - @brains/db@0.2.0-alpha.691
  - @brains/utils@0.2.0-alpha.691

## 0.2.0-alpha.690

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.690
  - @brains/contracts@0.2.0-alpha.690
  - @brains/db@0.2.0-alpha.690
  - @brains/utils@0.2.0-alpha.690
  - @brains/plugins@0.2.0-alpha.690

## 0.2.0-alpha.689

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.689
  - @brains/contracts@0.2.0-alpha.689
  - @brains/db@0.2.0-alpha.689
  - @brains/utils@0.2.0-alpha.689
  - @brains/plugins@0.2.0-alpha.689

## 0.2.0-alpha.688

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.688
  - @brains/contracts@0.2.0-alpha.688
  - @brains/db@0.2.0-alpha.688
  - @brains/utils@0.2.0-alpha.688
  - @brains/plugins@0.2.0-alpha.688

## 0.2.0-alpha.687

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.687
  - @brains/contracts@0.2.0-alpha.687
  - @brains/db@0.2.0-alpha.687
  - @brains/utils@0.2.0-alpha.687
  - @brains/plugins@0.2.0-alpha.687

## 0.2.0-alpha.686

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.686
  - @brains/contracts@0.2.0-alpha.686
  - @brains/db@0.2.0-alpha.686
  - @brains/utils@0.2.0-alpha.686
  - @brains/plugins@0.2.0-alpha.686

## 0.2.0-alpha.685

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.685
  - @brains/contracts@0.2.0-alpha.685
  - @brains/db@0.2.0-alpha.685
  - @brains/utils@0.2.0-alpha.685
  - @brains/plugins@0.2.0-alpha.685

## 0.2.0-alpha.684

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.684
  - @brains/contracts@0.2.0-alpha.684
  - @brains/db@0.2.0-alpha.684
  - @brains/utils@0.2.0-alpha.684
  - @brains/plugins@0.2.0-alpha.684

## 0.2.0-alpha.683

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.683
  - @brains/contracts@0.2.0-alpha.683
  - @brains/db@0.2.0-alpha.683
  - @brains/utils@0.2.0-alpha.683
  - @brains/plugins@0.2.0-alpha.683

## 0.2.0-alpha.682

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.682
  - @brains/contracts@0.2.0-alpha.682
  - @brains/db@0.2.0-alpha.682
  - @brains/utils@0.2.0-alpha.682
  - @brains/plugins@0.2.0-alpha.682

## 0.2.0-alpha.681

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.681
  - @brains/contracts@0.2.0-alpha.681
  - @brains/db@0.2.0-alpha.681
  - @brains/utils@0.2.0-alpha.681
  - @brains/plugins@0.2.0-alpha.681

## 0.2.0-alpha.680

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.680
  - @brains/notifications@0.2.0-alpha.680
  - @brains/contracts@0.2.0-alpha.680
  - @brains/db@0.2.0-alpha.680
  - @brains/utils@0.2.0-alpha.680

## 0.2.0-alpha.679

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.679
  - @brains/contracts@0.2.0-alpha.679
  - @brains/db@0.2.0-alpha.679
  - @brains/utils@0.2.0-alpha.679
  - @brains/plugins@0.2.0-alpha.679

## 0.2.0-alpha.678

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.678
  - @brains/contracts@0.2.0-alpha.678
  - @brains/db@0.2.0-alpha.678
  - @brains/utils@0.2.0-alpha.678
  - @brains/plugins@0.2.0-alpha.678

## 0.2.0-alpha.677

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.677
  - @brains/contracts@0.2.0-alpha.677
  - @brains/db@0.2.0-alpha.677
  - @brains/utils@0.2.0-alpha.677
  - @brains/plugins@0.2.0-alpha.677

## 0.2.0-alpha.676

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.676
  - @brains/contracts@0.2.0-alpha.676
  - @brains/db@0.2.0-alpha.676
  - @brains/utils@0.2.0-alpha.676
  - @brains/plugins@0.2.0-alpha.676

## 0.2.0-alpha.675

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.675
  - @brains/contracts@0.2.0-alpha.675
  - @brains/db@0.2.0-alpha.675
  - @brains/utils@0.2.0-alpha.675
  - @brains/plugins@0.2.0-alpha.675

## 0.2.0-alpha.674

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.674
  - @brains/contracts@0.2.0-alpha.674
  - @brains/db@0.2.0-alpha.674
  - @brains/utils@0.2.0-alpha.674
  - @brains/plugins@0.2.0-alpha.674

## 0.2.0-alpha.673

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.673
  - @brains/contracts@0.2.0-alpha.673
  - @brains/db@0.2.0-alpha.673
  - @brains/utils@0.2.0-alpha.673
  - @brains/plugins@0.2.0-alpha.673

## 0.2.0-alpha.672

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.672
  - @brains/contracts@0.2.0-alpha.672
  - @brains/db@0.2.0-alpha.672
  - @brains/utils@0.2.0-alpha.672
  - @brains/plugins@0.2.0-alpha.672

## 0.2.0-alpha.671

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.671
  - @brains/contracts@0.2.0-alpha.671
  - @brains/db@0.2.0-alpha.671
  - @brains/utils@0.2.0-alpha.671
  - @brains/plugins@0.2.0-alpha.671

## 0.2.0-alpha.670

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.670
  - @brains/contracts@0.2.0-alpha.670
  - @brains/db@0.2.0-alpha.670
  - @brains/utils@0.2.0-alpha.670
  - @brains/plugins@0.2.0-alpha.670

## 0.2.0-alpha.669

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.669
  - @brains/contracts@0.2.0-alpha.669
  - @brains/db@0.2.0-alpha.669
  - @brains/utils@0.2.0-alpha.669
  - @brains/plugins@0.2.0-alpha.669

## 0.2.0-alpha.668

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.668
  - @brains/contracts@0.2.0-alpha.668
  - @brains/db@0.2.0-alpha.668
  - @brains/utils@0.2.0-alpha.668
  - @brains/plugins@0.2.0-alpha.668

## 0.2.0-alpha.667

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.667
  - @brains/notifications@0.2.0-alpha.667
  - @brains/contracts@0.2.0-alpha.667
  - @brains/db@0.2.0-alpha.667
  - @brains/utils@0.2.0-alpha.667

## 0.2.0-alpha.666

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.666
  - @brains/contracts@0.2.0-alpha.666
  - @brains/db@0.2.0-alpha.666
  - @brains/utils@0.2.0-alpha.666
  - @brains/plugins@0.2.0-alpha.666

## 0.2.0-alpha.665

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.665
  - @brains/contracts@0.2.0-alpha.665
  - @brains/db@0.2.0-alpha.665
  - @brains/utils@0.2.0-alpha.665
  - @brains/plugins@0.2.0-alpha.665

## 0.2.0-alpha.664

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.664
  - @brains/contracts@0.2.0-alpha.664
  - @brains/db@0.2.0-alpha.664
  - @brains/utils@0.2.0-alpha.664
  - @brains/plugins@0.2.0-alpha.664

## 0.2.0-alpha.663

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.663
  - @brains/contracts@0.2.0-alpha.663
  - @brains/db@0.2.0-alpha.663
  - @brains/utils@0.2.0-alpha.663
  - @brains/plugins@0.2.0-alpha.663

## 0.2.0-alpha.662

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.662
  - @brains/contracts@0.2.0-alpha.662
  - @brains/db@0.2.0-alpha.662
  - @brains/utils@0.2.0-alpha.662
  - @brains/plugins@0.2.0-alpha.662

## 0.2.0-alpha.661

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.661
  - @brains/contracts@0.2.0-alpha.661
  - @brains/db@0.2.0-alpha.661
  - @brains/utils@0.2.0-alpha.661
  - @brains/plugins@0.2.0-alpha.661

## 0.2.0-alpha.660

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.660
  - @brains/contracts@0.2.0-alpha.660
  - @brains/db@0.2.0-alpha.660
  - @brains/utils@0.2.0-alpha.660
  - @brains/plugins@0.2.0-alpha.660

## 0.2.0-alpha.659

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.659
  - @brains/contracts@0.2.0-alpha.659
  - @brains/db@0.2.0-alpha.659
  - @brains/utils@0.2.0-alpha.659
  - @brains/plugins@0.2.0-alpha.659

## 0.2.0-alpha.658

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.658
  - @brains/contracts@0.2.0-alpha.658
  - @brains/db@0.2.0-alpha.658
  - @brains/utils@0.2.0-alpha.658
  - @brains/plugins@0.2.0-alpha.658

## 0.2.0-alpha.657

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.657
  - @brains/contracts@0.2.0-alpha.657
  - @brains/db@0.2.0-alpha.657
  - @brains/utils@0.2.0-alpha.657
  - @brains/plugins@0.2.0-alpha.657

## 0.2.0-alpha.656

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.656
  - @brains/contracts@0.2.0-alpha.656
  - @brains/db@0.2.0-alpha.656
  - @brains/utils@0.2.0-alpha.656
  - @brains/plugins@0.2.0-alpha.656

## 0.2.0-alpha.655

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.655
  - @brains/contracts@0.2.0-alpha.655
  - @brains/db@0.2.0-alpha.655
  - @brains/utils@0.2.0-alpha.655
  - @brains/plugins@0.2.0-alpha.655

## 0.2.0-alpha.654

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.654
  - @brains/contracts@0.2.0-alpha.654
  - @brains/db@0.2.0-alpha.654
  - @brains/utils@0.2.0-alpha.654
  - @brains/plugins@0.2.0-alpha.654

## 0.2.0-alpha.653

### Patch Changes

- [#852](https://github.com/rizom-ai/brains/pull/852) [`2260166`](https://github.com/rizom-ai/brains/commit/226016664a9c4d82759ce864b23a6371eb827856) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A bundled module finds its migrations in the bundle's `dist/migrations` whether it is an entry or a shared chunk below `dist`, where a chunk used to look for them in `dist/chunks/migrations`. The auth service resolves its migrations the same way as every other store.
- Updated dependencies [[`2260166`](https://github.com/rizom-ai/brains/commit/226016664a9c4d82759ce864b23a6371eb827856), [`8db0c6d`](https://github.com/rizom-ai/brains/commit/8db0c6dec369bceb061939f3633f3b9846ba483f)]:
  - @brains/db@0.2.0-alpha.653
  - @brains/plugins@0.2.0-alpha.653
  - @brains/notifications@0.2.0-alpha.653
  - @brains/contracts@0.2.0-alpha.653
  - @brains/utils@0.2.0-alpha.653

## 0.2.0-alpha.652

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.652
  - @brains/contracts@0.2.0-alpha.652
  - @brains/db@0.2.0-alpha.652
  - @brains/utils@0.2.0-alpha.652
  - @brains/plugins@0.2.0-alpha.652

## 0.2.0-alpha.651

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.651
  - @brains/contracts@0.2.0-alpha.651
  - @brains/db@0.2.0-alpha.651
  - @brains/utils@0.2.0-alpha.651
  - @brains/plugins@0.2.0-alpha.651

## 0.2.0-alpha.650

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.650
  - @brains/contracts@0.2.0-alpha.650
  - @brains/db@0.2.0-alpha.650
  - @brains/utils@0.2.0-alpha.650
  - @brains/plugins@0.2.0-alpha.650

## 0.2.0-alpha.649

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.649
  - @brains/contracts@0.2.0-alpha.649
  - @brains/db@0.2.0-alpha.649
  - @brains/utils@0.2.0-alpha.649
  - @brains/plugins@0.2.0-alpha.649

## 0.2.0-alpha.648

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.648
  - @brains/contracts@0.2.0-alpha.648
  - @brains/db@0.2.0-alpha.648
  - @brains/utils@0.2.0-alpha.648
  - @brains/plugins@0.2.0-alpha.648

## 0.2.0-alpha.647

### Patch Changes

- Updated dependencies [[`5be493b`](https://github.com/rizom-ai/brains/commit/5be493b073fdffbfa34d0e7cbb5c56b3755d4710), [`881a78d`](https://github.com/rizom-ai/brains/commit/881a78d94b08a4118f9b48adb5df7af50b275476), [`52e956e`](https://github.com/rizom-ai/brains/commit/52e956e691d81534c8b95fcbc944ec9bc5c08f57), [`a2e7db7`](https://github.com/rizom-ai/brains/commit/a2e7db724ee73b295aab8270caf39559ca462242), [`8a8ff2b`](https://github.com/rizom-ai/brains/commit/8a8ff2b51b74e71441aeebff7057a768152fc0de), [`468104b`](https://github.com/rizom-ai/brains/commit/468104beef91e82a3635e582396ee4d3f0d0d47b)]:
  - @brains/plugins@0.2.0-alpha.647
  - @brains/notifications@0.2.0-alpha.647
  - @brains/contracts@0.2.0-alpha.647
  - @brains/db@0.2.0-alpha.647
  - @brains/utils@0.2.0-alpha.647

## 0.2.0-alpha.646

### Patch Changes

- Updated dependencies [[`d17741e`](https://github.com/rizom-ai/brains/commit/d17741ee9a90fe7a93ee10aed0fcb7e3d326a620), [`e2c6e83`](https://github.com/rizom-ai/brains/commit/e2c6e8328fb9ba84dfed78bd63933ed33efd50b0), [`74f58e6`](https://github.com/rizom-ai/brains/commit/74f58e6a99d1b60d5323a0da623db98a43a8a8ff), [`8429386`](https://github.com/rizom-ai/brains/commit/84293863b22d4be8a5cf1ac2341fd28bd13d8573), [`0e95b92`](https://github.com/rizom-ai/brains/commit/0e95b92f0a40a3b0943d8650c77321431a04b5e9)]:
  - @brains/plugins@0.2.0-alpha.646
  - @brains/notifications@0.2.0-alpha.646
  - @brains/contracts@0.2.0-alpha.646
  - @brains/db@0.2.0-alpha.646
  - @brains/utils@0.2.0-alpha.646

## 0.2.0-alpha.645

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.645
  - @brains/contracts@0.2.0-alpha.645
  - @brains/db@0.2.0-alpha.645
  - @brains/utils@0.2.0-alpha.645
  - @brains/plugins@0.2.0-alpha.645

## 0.2.0-alpha.644

### Patch Changes

- Updated dependencies [[`916c62b`](https://github.com/rizom-ai/brains/commit/916c62b52017fe7c34a1ee46bd7d07f3d3d28763), [`8d9a2e1`](https://github.com/rizom-ai/brains/commit/8d9a2e1dcd4135d25c71763af4d5587e9e825c98), [`fbee77b`](https://github.com/rizom-ai/brains/commit/fbee77b9444be83e8f1282a249430da4c907ced7), [`309fed6`](https://github.com/rizom-ai/brains/commit/309fed693c3ae04ad23a279d06bca8058c1d480b), [`c33189f`](https://github.com/rizom-ai/brains/commit/c33189f0b2527fbf7419a17fca015ff418652639), [`d697803`](https://github.com/rizom-ai/brains/commit/d697803dd88bad270aeca682009b91e3ba678fcd), [`ec7c939`](https://github.com/rizom-ai/brains/commit/ec7c939a4b4389478ac4b0fe0fc7c73347356db1), [`29ac442`](https://github.com/rizom-ai/brains/commit/29ac442e4f090c25f28b1e87228a2a5fb8f467bc), [`7963f25`](https://github.com/rizom-ai/brains/commit/7963f256c4c11009fd333643bffc805a0e9119d8), [`e18c7c2`](https://github.com/rizom-ai/brains/commit/e18c7c25309f4c489f295c00890d6af9a61828e9), [`a7178d0`](https://github.com/rizom-ai/brains/commit/a7178d0d135ba4222d8d5c62736786550e1e0403), [`8e4928d`](https://github.com/rizom-ai/brains/commit/8e4928d751ff6addabfbb4b463e20dcc5543aa06), [`2302529`](https://github.com/rizom-ai/brains/commit/230252986476b8752489a681a87da122ebd6eb51), [`04b829a`](https://github.com/rizom-ai/brains/commit/04b829a4586ac2cf75a0e48d7175e73307346c30), [`4a8d3c7`](https://github.com/rizom-ai/brains/commit/4a8d3c708b793f738f7fb95d29b7d9254ccacee6), [`4f8e07e`](https://github.com/rizom-ai/brains/commit/4f8e07ea9afdd7aea384403373287698ae4371e0), [`b46228c`](https://github.com/rizom-ai/brains/commit/b46228cfa648da9e988fe4e66ad1c21876fcd135)]:
  - @brains/contracts@0.2.0-alpha.644
  - @brains/plugins@0.2.0-alpha.644
  - @brains/notifications@0.2.0-alpha.644
  - @brains/utils@0.2.0-alpha.644
  - @brains/db@0.2.0-alpha.644

## 0.2.0-alpha.643

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.643
  - @brains/contracts@0.2.0-alpha.643
  - @brains/db@0.2.0-alpha.643
  - @brains/utils@0.2.0-alpha.643
  - @brains/plugins@0.2.0-alpha.643

## 0.2.0-alpha.642

### Patch Changes

- Updated dependencies [[`53da557`](https://github.com/rizom-ai/brains/commit/53da557991ad676545a4674600f0aca4c00fa1ba), [`fa7dd0e`](https://github.com/rizom-ai/brains/commit/fa7dd0e07df1d9d4fd74c8e9d9255220a5cfb628), [`2e10c13`](https://github.com/rizom-ai/brains/commit/2e10c1388c32a44d301dbf115dd169a4328b5acf), [`72403d7`](https://github.com/rizom-ai/brains/commit/72403d7d7ff7422f0a59db708955c267225ab7a3), [`386fc50`](https://github.com/rizom-ai/brains/commit/386fc505b04e29932e70cbda82171dacd915d494), [`821fdf7`](https://github.com/rizom-ai/brains/commit/821fdf7451ec6fb80ff3cd70d7164cd672aee288)]:
  - @brains/plugins@0.2.0-alpha.642
  - @brains/notifications@0.2.0-alpha.642
  - @brains/contracts@0.2.0-alpha.642
  - @brains/db@0.2.0-alpha.642
  - @brains/utils@0.2.0-alpha.642

## 0.2.0-alpha.641

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.641
  - @brains/contracts@0.2.0-alpha.641
  - @brains/db@0.2.0-alpha.641
  - @brains/utils@0.2.0-alpha.641
  - @brains/plugins@0.2.0-alpha.641

## 0.2.0-alpha.640

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.640
  - @brains/contracts@0.2.0-alpha.640
  - @brains/db@0.2.0-alpha.640
  - @brains/utils@0.2.0-alpha.640
  - @brains/plugins@0.2.0-alpha.640

## 0.2.0-alpha.639

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.639
  - @brains/contracts@0.2.0-alpha.639
  - @brains/db@0.2.0-alpha.639
  - @brains/utils@0.2.0-alpha.639
  - @brains/plugins@0.2.0-alpha.639

## 0.2.0-alpha.638

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.638
  - @brains/contracts@0.2.0-alpha.638
  - @brains/db@0.2.0-alpha.638
  - @brains/utils@0.2.0-alpha.638
  - @brains/plugins@0.2.0-alpha.638

## 0.2.0-alpha.637

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.637
  - @brains/contracts@0.2.0-alpha.637
  - @brains/db@0.2.0-alpha.637
  - @brains/utils@0.2.0-alpha.637
  - @brains/plugins@0.2.0-alpha.637

## 0.2.0-alpha.636

### Patch Changes

- Updated dependencies [[`11b7280`](https://github.com/rizom-ai/brains/commit/11b72805aacd377e1ea1db3b36109c57c541eca5)]:
  - @brains/contracts@0.2.0-alpha.636
  - @brains/notifications@0.2.0-alpha.636
  - @brains/plugins@0.2.0-alpha.636
  - @brains/db@0.2.0-alpha.636
  - @brains/utils@0.2.0-alpha.636

## 0.2.0-alpha.635

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.635
  - @brains/contracts@0.2.0-alpha.635
  - @brains/db@0.2.0-alpha.635
  - @brains/utils@0.2.0-alpha.635
  - @brains/plugins@0.2.0-alpha.635

## 0.2.0-alpha.634

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.634
  - @brains/contracts@0.2.0-alpha.634
  - @brains/db@0.2.0-alpha.634
  - @brains/utils@0.2.0-alpha.634
  - @brains/plugins@0.2.0-alpha.634

## 0.2.0-alpha.633

### Patch Changes

- Updated dependencies [[`a449334`](https://github.com/rizom-ai/brains/commit/a449334d9d2fd31f95a161444008e3ab5b959891)]:
  - @brains/contracts@0.2.0-alpha.633
  - @brains/utils@0.2.0-alpha.633
  - @brains/notifications@0.2.0-alpha.633
  - @brains/plugins@0.2.0-alpha.633
  - @brains/db@0.2.0-alpha.633

## 0.2.0-alpha.632

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.632
  - @brains/contracts@0.2.0-alpha.632
  - @brains/db@0.2.0-alpha.632
  - @brains/utils@0.2.0-alpha.632
  - @brains/plugins@0.2.0-alpha.632

## 0.2.0-alpha.631

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.631
  - @brains/contracts@0.2.0-alpha.631
  - @brains/db@0.2.0-alpha.631
  - @brains/utils@0.2.0-alpha.631
  - @brains/plugins@0.2.0-alpha.631

## 0.2.0-alpha.630

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.630
  - @brains/contracts@0.2.0-alpha.630
  - @brains/db@0.2.0-alpha.630
  - @brains/utils@0.2.0-alpha.630
  - @brains/plugins@0.2.0-alpha.630

## 0.2.0-alpha.629

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.629
  - @brains/contracts@0.2.0-alpha.629
  - @brains/db@0.2.0-alpha.629
  - @brains/utils@0.2.0-alpha.629
  - @brains/plugins@0.2.0-alpha.629

## 0.2.0-alpha.628

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.628
  - @brains/contracts@0.2.0-alpha.628
  - @brains/db@0.2.0-alpha.628
  - @brains/utils@0.2.0-alpha.628
  - @brains/plugins@0.2.0-alpha.628

## 0.2.0-alpha.627

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.627
  - @brains/notifications@0.2.0-alpha.627
  - @brains/contracts@0.2.0-alpha.627
  - @brains/db@0.2.0-alpha.627
  - @brains/utils@0.2.0-alpha.627

## 0.2.0-alpha.626

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.626
  - @brains/notifications@0.2.0-alpha.626
  - @brains/contracts@0.2.0-alpha.626
  - @brains/db@0.2.0-alpha.626
  - @brains/utils@0.2.0-alpha.626

## 0.2.0-alpha.625

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.625
  - @brains/contracts@0.2.0-alpha.625
  - @brains/db@0.2.0-alpha.625
  - @brains/utils@0.2.0-alpha.625
  - @brains/plugins@0.2.0-alpha.625

## 0.2.0-alpha.624

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.624
  - @brains/contracts@0.2.0-alpha.624
  - @brains/db@0.2.0-alpha.624
  - @brains/utils@0.2.0-alpha.624
  - @brains/plugins@0.2.0-alpha.624

## 0.2.0-alpha.623

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.623
  - @brains/contracts@0.2.0-alpha.623
  - @brains/db@0.2.0-alpha.623
  - @brains/utils@0.2.0-alpha.623
  - @brains/plugins@0.2.0-alpha.623

## 0.2.0-alpha.622

### Patch Changes

- Updated dependencies [[`adb2416`](https://github.com/rizom-ai/brains/commit/adb241616ff6bcc28b92a00d9538c6a2668fb8ad)]:
  - @brains/plugins@0.2.0-alpha.622
  - @brains/notifications@0.2.0-alpha.622
  - @brains/contracts@0.2.0-alpha.622
  - @brains/db@0.2.0-alpha.622
  - @brains/utils@0.2.0-alpha.622

## 0.2.0-alpha.621

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.621
  - @brains/notifications@0.2.0-alpha.621
  - @brains/contracts@0.2.0-alpha.621
  - @brains/db@0.2.0-alpha.621
  - @brains/utils@0.2.0-alpha.621

## 0.2.0-alpha.620

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.620
  - @brains/contracts@0.2.0-alpha.620
  - @brains/db@0.2.0-alpha.620
  - @brains/utils@0.2.0-alpha.620
  - @brains/plugins@0.2.0-alpha.620

## 0.2.0-alpha.619

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.619
  - @brains/contracts@0.2.0-alpha.619
  - @brains/db@0.2.0-alpha.619
  - @brains/utils@0.2.0-alpha.619
  - @brains/plugins@0.2.0-alpha.619

## 0.2.0-alpha.618

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.618
  - @brains/contracts@0.2.0-alpha.618
  - @brains/db@0.2.0-alpha.618
  - @brains/utils@0.2.0-alpha.618
  - @brains/plugins@0.2.0-alpha.618

## 0.2.0-alpha.617

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.617
  - @brains/contracts@0.2.0-alpha.617
  - @brains/db@0.2.0-alpha.617
  - @brains/utils@0.2.0-alpha.617
  - @brains/plugins@0.2.0-alpha.617

## 0.2.0-alpha.616

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.616
  - @brains/notifications@0.2.0-alpha.616
  - @brains/contracts@0.2.0-alpha.616
  - @brains/db@0.2.0-alpha.616
  - @brains/utils@0.2.0-alpha.616

## 0.2.0-alpha.615

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.615
  - @brains/notifications@0.2.0-alpha.615
  - @brains/contracts@0.2.0-alpha.615
  - @brains/db@0.2.0-alpha.615
  - @brains/utils@0.2.0-alpha.615

## 0.2.0-alpha.614

### Patch Changes

- Updated dependencies [[`e32ef03`](https://github.com/rizom-ai/brains/commit/e32ef03b11da06ded05a1a039be2ad64dd715706)]:
  - @brains/plugins@0.2.0-alpha.614
  - @brains/notifications@0.2.0-alpha.614
  - @brains/contracts@0.2.0-alpha.614
  - @brains/db@0.2.0-alpha.614
  - @brains/utils@0.2.0-alpha.614

## 0.2.0-alpha.613

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.613
  - @brains/notifications@0.2.0-alpha.613
  - @brains/contracts@0.2.0-alpha.613
  - @brains/db@0.2.0-alpha.613
  - @brains/utils@0.2.0-alpha.613

## 0.2.0-alpha.612

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.612
  - @brains/notifications@0.2.0-alpha.612
  - @brains/contracts@0.2.0-alpha.612
  - @brains/db@0.2.0-alpha.612
  - @brains/utils@0.2.0-alpha.612

## 0.2.0-alpha.611

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.611
  - @brains/contracts@0.2.0-alpha.611
  - @brains/db@0.2.0-alpha.611
  - @brains/utils@0.2.0-alpha.611
  - @brains/plugins@0.2.0-alpha.611

## 0.2.0-alpha.610

### Patch Changes

- Updated dependencies [[`7e43d69`](https://github.com/rizom-ai/brains/commit/7e43d692258d643c81af09d5467509f3a609cee1)]:
  - @brains/notifications@0.2.0-alpha.610
  - @brains/contracts@0.2.0-alpha.610
  - @brains/db@0.2.0-alpha.610
  - @brains/utils@0.2.0-alpha.610
  - @brains/plugins@0.2.0-alpha.610

## 0.2.0-alpha.609

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.609
  - @brains/contracts@0.2.0-alpha.609
  - @brains/db@0.2.0-alpha.609
  - @brains/utils@0.2.0-alpha.609
  - @brains/plugins@0.2.0-alpha.609

## 0.2.0-alpha.608

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.608
  - @brains/contracts@0.2.0-alpha.608
  - @brains/db@0.2.0-alpha.608
  - @brains/utils@0.2.0-alpha.608
  - @brains/plugins@0.2.0-alpha.608

## 0.2.0-alpha.607

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.607
  - @brains/contracts@0.2.0-alpha.607
  - @brains/db@0.2.0-alpha.607
  - @brains/utils@0.2.0-alpha.607
  - @brains/plugins@0.2.0-alpha.607

## 0.2.0-alpha.606

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.606
  - @brains/contracts@0.2.0-alpha.606
  - @brains/db@0.2.0-alpha.606
  - @brains/utils@0.2.0-alpha.606
  - @brains/plugins@0.2.0-alpha.606

## 0.2.0-alpha.605

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.605
  - @brains/contracts@0.2.0-alpha.605
  - @brains/db@0.2.0-alpha.605
  - @brains/utils@0.2.0-alpha.605
  - @brains/plugins@0.2.0-alpha.605

## 0.2.0-alpha.604

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.604
  - @brains/contracts@0.2.0-alpha.604
  - @brains/db@0.2.0-alpha.604
  - @brains/utils@0.2.0-alpha.604
  - @brains/plugins@0.2.0-alpha.604

## 0.2.0-alpha.603

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.603
  - @brains/contracts@0.2.0-alpha.603
  - @brains/db@0.2.0-alpha.603
  - @brains/utils@0.2.0-alpha.603
  - @brains/plugins@0.2.0-alpha.603

## 0.2.0-alpha.602

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.602
  - @brains/contracts@0.2.0-alpha.602
  - @brains/db@0.2.0-alpha.602
  - @brains/utils@0.2.0-alpha.602
  - @brains/plugins@0.2.0-alpha.602

## 0.2.0-alpha.601

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.601
  - @brains/contracts@0.2.0-alpha.601
  - @brains/db@0.2.0-alpha.601
  - @brains/utils@0.2.0-alpha.601
  - @brains/plugins@0.2.0-alpha.601

## 0.2.0-alpha.600

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.600
  - @brains/contracts@0.2.0-alpha.600
  - @brains/db@0.2.0-alpha.600
  - @brains/utils@0.2.0-alpha.600
  - @brains/plugins@0.2.0-alpha.600

## 0.2.0-alpha.599

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.599
  - @brains/contracts@0.2.0-alpha.599
  - @brains/db@0.2.0-alpha.599
  - @brains/utils@0.2.0-alpha.599
  - @brains/plugins@0.2.0-alpha.599

## 0.2.0-alpha.598

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.598
  - @brains/contracts@0.2.0-alpha.598
  - @brains/db@0.2.0-alpha.598
  - @brains/utils@0.2.0-alpha.598
  - @brains/plugins@0.2.0-alpha.598

## 0.2.0-alpha.597

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.597
  - @brains/contracts@0.2.0-alpha.597
  - @brains/db@0.2.0-alpha.597
  - @brains/utils@0.2.0-alpha.597
  - @brains/plugins@0.2.0-alpha.597

## 0.2.0-alpha.596

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.596
  - @brains/contracts@0.2.0-alpha.596
  - @brains/db@0.2.0-alpha.596
  - @brains/utils@0.2.0-alpha.596
  - @brains/plugins@0.2.0-alpha.596

## 0.2.0-alpha.595

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.595
  - @brains/contracts@0.2.0-alpha.595
  - @brains/db@0.2.0-alpha.595
  - @brains/utils@0.2.0-alpha.595
  - @brains/plugins@0.2.0-alpha.595

## 0.2.0-alpha.594

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.594
  - @brains/contracts@0.2.0-alpha.594
  - @brains/db@0.2.0-alpha.594
  - @brains/utils@0.2.0-alpha.594
  - @brains/plugins@0.2.0-alpha.594

## 0.2.0-alpha.593

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.593
  - @brains/contracts@0.2.0-alpha.593
  - @brains/db@0.2.0-alpha.593
  - @brains/utils@0.2.0-alpha.593
  - @brains/plugins@0.2.0-alpha.593

## 0.2.0-alpha.592

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.592
  - @brains/contracts@0.2.0-alpha.592
  - @brains/db@0.2.0-alpha.592
  - @brains/utils@0.2.0-alpha.592
  - @brains/plugins@0.2.0-alpha.592

## 0.2.0-alpha.591

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.591
  - @brains/contracts@0.2.0-alpha.591
  - @brains/db@0.2.0-alpha.591
  - @brains/utils@0.2.0-alpha.591
  - @brains/plugins@0.2.0-alpha.591

## 0.2.0-alpha.590

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.590
  - @brains/contracts@0.2.0-alpha.590
  - @brains/db@0.2.0-alpha.590
  - @brains/utils@0.2.0-alpha.590
  - @brains/plugins@0.2.0-alpha.590

## 0.2.0-alpha.589

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.589
  - @brains/contracts@0.2.0-alpha.589
  - @brains/db@0.2.0-alpha.589
  - @brains/utils@0.2.0-alpha.589
  - @brains/plugins@0.2.0-alpha.589

## 0.2.0-alpha.588

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.588
  - @brains/contracts@0.2.0-alpha.588
  - @brains/db@0.2.0-alpha.588
  - @brains/utils@0.2.0-alpha.588
  - @brains/plugins@0.2.0-alpha.588

## 0.2.0-alpha.587

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.587
  - @brains/contracts@0.2.0-alpha.587
  - @brains/db@0.2.0-alpha.587
  - @brains/utils@0.2.0-alpha.587
  - @brains/plugins@0.2.0-alpha.587

## 0.2.0-alpha.586

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.586
  - @brains/contracts@0.2.0-alpha.586
  - @brains/db@0.2.0-alpha.586
  - @brains/utils@0.2.0-alpha.586
  - @brains/plugins@0.2.0-alpha.586

## 0.2.0-alpha.585

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.585
  - @brains/contracts@0.2.0-alpha.585
  - @brains/db@0.2.0-alpha.585
  - @brains/utils@0.2.0-alpha.585
  - @brains/plugins@0.2.0-alpha.585

## 0.2.0-alpha.584

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.584
  - @brains/contracts@0.2.0-alpha.584
  - @brains/db@0.2.0-alpha.584
  - @brains/utils@0.2.0-alpha.584
  - @brains/plugins@0.2.0-alpha.584

## 0.2.0-alpha.583

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.583
  - @brains/contracts@0.2.0-alpha.583
  - @brains/db@0.2.0-alpha.583
  - @brains/utils@0.2.0-alpha.583
  - @brains/plugins@0.2.0-alpha.583

## 0.2.0-alpha.582

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.582
  - @brains/contracts@0.2.0-alpha.582
  - @brains/db@0.2.0-alpha.582
  - @brains/utils@0.2.0-alpha.582
  - @brains/plugins@0.2.0-alpha.582

## 0.2.0-alpha.581

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.581
  - @brains/contracts@0.2.0-alpha.581
  - @brains/db@0.2.0-alpha.581
  - @brains/utils@0.2.0-alpha.581
  - @brains/plugins@0.2.0-alpha.581

## 0.2.0-alpha.580

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.580
  - @brains/contracts@0.2.0-alpha.580
  - @brains/db@0.2.0-alpha.580
  - @brains/utils@0.2.0-alpha.580
  - @brains/plugins@0.2.0-alpha.580

## 0.2.0-alpha.579

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.579
  - @brains/contracts@0.2.0-alpha.579
  - @brains/db@0.2.0-alpha.579
  - @brains/utils@0.2.0-alpha.579
  - @brains/plugins@0.2.0-alpha.579

## 0.2.0-alpha.578

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.578
  - @brains/contracts@0.2.0-alpha.578
  - @brains/db@0.2.0-alpha.578
  - @brains/utils@0.2.0-alpha.578
  - @brains/plugins@0.2.0-alpha.578

## 0.2.0-alpha.577

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.577
  - @brains/contracts@0.2.0-alpha.577
  - @brains/db@0.2.0-alpha.577
  - @brains/utils@0.2.0-alpha.577
  - @brains/plugins@0.2.0-alpha.577

## 0.2.0-alpha.576

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.576
  - @brains/contracts@0.2.0-alpha.576
  - @brains/db@0.2.0-alpha.576
  - @brains/utils@0.2.0-alpha.576
  - @brains/plugins@0.2.0-alpha.576

## 0.2.0-alpha.575

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.575
  - @brains/contracts@0.2.0-alpha.575
  - @brains/db@0.2.0-alpha.575
  - @brains/utils@0.2.0-alpha.575
  - @brains/plugins@0.2.0-alpha.575

## 0.2.0-alpha.574

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.574
  - @brains/contracts@0.2.0-alpha.574
  - @brains/db@0.2.0-alpha.574
  - @brains/utils@0.2.0-alpha.574
  - @brains/plugins@0.2.0-alpha.574

## 0.2.0-alpha.573

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.573
  - @brains/contracts@0.2.0-alpha.573
  - @brains/db@0.2.0-alpha.573
  - @brains/utils@0.2.0-alpha.573
  - @brains/plugins@0.2.0-alpha.573

## 0.2.0-alpha.572

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.572
  - @brains/contracts@0.2.0-alpha.572
  - @brains/db@0.2.0-alpha.572
  - @brains/utils@0.2.0-alpha.572
  - @brains/plugins@0.2.0-alpha.572

## 0.2.0-alpha.571

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.571
  - @brains/contracts@0.2.0-alpha.571
  - @brains/db@0.2.0-alpha.571
  - @brains/utils@0.2.0-alpha.571
  - @brains/plugins@0.2.0-alpha.571

## 0.2.0-alpha.570

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.570
  - @brains/contracts@0.2.0-alpha.570
  - @brains/db@0.2.0-alpha.570
  - @brains/utils@0.2.0-alpha.570
  - @brains/plugins@0.2.0-alpha.570

## 0.2.0-alpha.569

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.569
  - @brains/contracts@0.2.0-alpha.569
  - @brains/db@0.2.0-alpha.569
  - @brains/utils@0.2.0-alpha.569
  - @brains/plugins@0.2.0-alpha.569

## 0.2.0-alpha.568

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.568
  - @brains/contracts@0.2.0-alpha.568
  - @brains/db@0.2.0-alpha.568
  - @brains/utils@0.2.0-alpha.568
  - @brains/plugins@0.2.0-alpha.568

## 0.2.0-alpha.567

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.567
  - @brains/contracts@0.2.0-alpha.567
  - @brains/db@0.2.0-alpha.567
  - @brains/utils@0.2.0-alpha.567
  - @brains/plugins@0.2.0-alpha.567

## 0.2.0-alpha.566

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.566
  - @brains/contracts@0.2.0-alpha.566
  - @brains/db@0.2.0-alpha.566
  - @brains/utils@0.2.0-alpha.566
  - @brains/plugins@0.2.0-alpha.566

## 0.2.0-alpha.565

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.565
  - @brains/contracts@0.2.0-alpha.565
  - @brains/db@0.2.0-alpha.565
  - @brains/utils@0.2.0-alpha.565
  - @brains/plugins@0.2.0-alpha.565

## 0.2.0-alpha.564

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.564
  - @brains/contracts@0.2.0-alpha.564
  - @brains/db@0.2.0-alpha.564
  - @brains/utils@0.2.0-alpha.564
  - @brains/plugins@0.2.0-alpha.564

## 0.2.0-alpha.563

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.563
  - @brains/contracts@0.2.0-alpha.563
  - @brains/db@0.2.0-alpha.563
  - @brains/utils@0.2.0-alpha.563
  - @brains/plugins@0.2.0-alpha.563

## 0.2.0-alpha.562

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.562
  - @brains/contracts@0.2.0-alpha.562
  - @brains/db@0.2.0-alpha.562
  - @brains/utils@0.2.0-alpha.562
  - @brains/plugins@0.2.0-alpha.562

## 0.2.0-alpha.561

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.561
  - @brains/contracts@0.2.0-alpha.561
  - @brains/db@0.2.0-alpha.561
  - @brains/utils@0.2.0-alpha.561
  - @brains/plugins@0.2.0-alpha.561

## 0.2.0-alpha.560

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.560
  - @brains/contracts@0.2.0-alpha.560
  - @brains/db@0.2.0-alpha.560
  - @brains/utils@0.2.0-alpha.560
  - @brains/plugins@0.2.0-alpha.560

## 0.2.0-alpha.559

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.559
  - @brains/contracts@0.2.0-alpha.559
  - @brains/db@0.2.0-alpha.559
  - @brains/utils@0.2.0-alpha.559
  - @brains/plugins@0.2.0-alpha.559

## 0.2.0-alpha.558

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.558
  - @brains/contracts@0.2.0-alpha.558
  - @brains/db@0.2.0-alpha.558
  - @brains/utils@0.2.0-alpha.558
  - @brains/plugins@0.2.0-alpha.558

## 0.2.0-alpha.557

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.557
  - @brains/contracts@0.2.0-alpha.557
  - @brains/db@0.2.0-alpha.557
  - @brains/utils@0.2.0-alpha.557
  - @brains/plugins@0.2.0-alpha.557

## 0.2.0-alpha.556

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.556
  - @brains/contracts@0.2.0-alpha.556
  - @brains/db@0.2.0-alpha.556
  - @brains/utils@0.2.0-alpha.556
  - @brains/plugins@0.2.0-alpha.556

## 0.2.0-alpha.555

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.555
  - @brains/contracts@0.2.0-alpha.555
  - @brains/db@0.2.0-alpha.555
  - @brains/utils@0.2.0-alpha.555
  - @brains/plugins@0.2.0-alpha.555

## 0.2.0-alpha.554

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.554
  - @brains/contracts@0.2.0-alpha.554
  - @brains/db@0.2.0-alpha.554
  - @brains/utils@0.2.0-alpha.554
  - @brains/plugins@0.2.0-alpha.554

## 0.2.0-alpha.553

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.553
  - @brains/contracts@0.2.0-alpha.553
  - @brains/db@0.2.0-alpha.553
  - @brains/utils@0.2.0-alpha.553
  - @brains/plugins@0.2.0-alpha.553

## 0.2.0-alpha.552

### Patch Changes

- Updated dependencies [[`fc9c13a`](https://github.com/rizom-ai/brains/commit/fc9c13abe1c72c6c132c0e3c95ffe745f4930333)]:
  - @brains/utils@0.2.0-alpha.552
  - @brains/notifications@0.2.0-alpha.552
  - @brains/contracts@0.2.0-alpha.552
  - @brains/db@0.2.0-alpha.552
  - @brains/plugins@0.2.0-alpha.552

## 0.2.0-alpha.551

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.551
  - @brains/contracts@0.2.0-alpha.551
  - @brains/db@0.2.0-alpha.551
  - @brains/utils@0.2.0-alpha.551
  - @brains/plugins@0.2.0-alpha.551

## 0.2.0-alpha.550

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.550
  - @brains/contracts@0.2.0-alpha.550
  - @brains/db@0.2.0-alpha.550
  - @brains/utils@0.2.0-alpha.550
  - @brains/plugins@0.2.0-alpha.550

## 0.2.0-alpha.549

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.549
  - @brains/contracts@0.2.0-alpha.549
  - @brains/db@0.2.0-alpha.549
  - @brains/utils@0.2.0-alpha.549
  - @brains/plugins@0.2.0-alpha.549

## 0.2.0-alpha.548

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.548
  - @brains/contracts@0.2.0-alpha.548
  - @brains/db@0.2.0-alpha.548
  - @brains/utils@0.2.0-alpha.548
  - @brains/plugins@0.2.0-alpha.548

## 0.2.0-alpha.547

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.547
  - @brains/contracts@0.2.0-alpha.547
  - @brains/db@0.2.0-alpha.547
  - @brains/utils@0.2.0-alpha.547
  - @brains/plugins@0.2.0-alpha.547

## 0.2.0-alpha.546

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.546
  - @brains/contracts@0.2.0-alpha.546
  - @brains/db@0.2.0-alpha.546
  - @brains/utils@0.2.0-alpha.546
  - @brains/plugins@0.2.0-alpha.546

## 0.2.0-alpha.545

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.545
  - @brains/contracts@0.2.0-alpha.545
  - @brains/db@0.2.0-alpha.545
  - @brains/utils@0.2.0-alpha.545
  - @brains/plugins@0.2.0-alpha.545

## 0.2.0-alpha.544

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.544
  - @brains/contracts@0.2.0-alpha.544
  - @brains/db@0.2.0-alpha.544
  - @brains/utils@0.2.0-alpha.544
  - @brains/plugins@0.2.0-alpha.544

## 0.2.0-alpha.543

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.543
  - @brains/contracts@0.2.0-alpha.543
  - @brains/db@0.2.0-alpha.543
  - @brains/utils@0.2.0-alpha.543
  - @brains/plugins@0.2.0-alpha.543

## 0.2.0-alpha.542

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.542
  - @brains/contracts@0.2.0-alpha.542
  - @brains/db@0.2.0-alpha.542
  - @brains/utils@0.2.0-alpha.542
  - @brains/plugins@0.2.0-alpha.542

## 0.2.0-alpha.541

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.541
  - @brains/contracts@0.2.0-alpha.541
  - @brains/db@0.2.0-alpha.541
  - @brains/utils@0.2.0-alpha.541
  - @brains/plugins@0.2.0-alpha.541

## 0.2.0-alpha.540

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.540
  - @brains/contracts@0.2.0-alpha.540
  - @brains/db@0.2.0-alpha.540
  - @brains/utils@0.2.0-alpha.540
  - @brains/plugins@0.2.0-alpha.540

## 0.2.0-alpha.539

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.539
  - @brains/contracts@0.2.0-alpha.539
  - @brains/db@0.2.0-alpha.539
  - @brains/utils@0.2.0-alpha.539
  - @brains/plugins@0.2.0-alpha.539

## 0.2.0-alpha.538

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.538
  - @brains/contracts@0.2.0-alpha.538
  - @brains/db@0.2.0-alpha.538
  - @brains/utils@0.2.0-alpha.538
  - @brains/plugins@0.2.0-alpha.538

## 0.2.0-alpha.537

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.537
  - @brains/contracts@0.2.0-alpha.537
  - @brains/db@0.2.0-alpha.537
  - @brains/utils@0.2.0-alpha.537
  - @brains/plugins@0.2.0-alpha.537

## 0.2.0-alpha.536

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.536
  - @brains/contracts@0.2.0-alpha.536
  - @brains/db@0.2.0-alpha.536
  - @brains/utils@0.2.0-alpha.536
  - @brains/plugins@0.2.0-alpha.536

## 0.2.0-alpha.535

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.535
  - @brains/contracts@0.2.0-alpha.535
  - @brains/db@0.2.0-alpha.535
  - @brains/utils@0.2.0-alpha.535
  - @brains/plugins@0.2.0-alpha.535

## 0.2.0-alpha.534

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.534
  - @brains/contracts@0.2.0-alpha.534
  - @brains/db@0.2.0-alpha.534
  - @brains/utils@0.2.0-alpha.534
  - @brains/plugins@0.2.0-alpha.534

## 0.2.0-alpha.533

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.533
  - @brains/contracts@0.2.0-alpha.533
  - @brains/db@0.2.0-alpha.533
  - @brains/utils@0.2.0-alpha.533
  - @brains/plugins@0.2.0-alpha.533

## 0.2.0-alpha.532

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.532
  - @brains/contracts@0.2.0-alpha.532
  - @brains/db@0.2.0-alpha.532
  - @brains/utils@0.2.0-alpha.532
  - @brains/plugins@0.2.0-alpha.532

## 0.2.0-alpha.531

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.531
  - @brains/contracts@0.2.0-alpha.531
  - @brains/db@0.2.0-alpha.531
  - @brains/utils@0.2.0-alpha.531
  - @brains/plugins@0.2.0-alpha.531

## 0.2.0-alpha.530

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.530
  - @brains/contracts@0.2.0-alpha.530
  - @brains/db@0.2.0-alpha.530
  - @brains/utils@0.2.0-alpha.530
  - @brains/plugins@0.2.0-alpha.530

## 0.2.0-alpha.529

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.529
  - @brains/contracts@0.2.0-alpha.529
  - @brains/db@0.2.0-alpha.529
  - @brains/utils@0.2.0-alpha.529
  - @brains/plugins@0.2.0-alpha.529

## 0.2.0-alpha.528

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.528
  - @brains/contracts@0.2.0-alpha.528
  - @brains/db@0.2.0-alpha.528
  - @brains/utils@0.2.0-alpha.528
  - @brains/plugins@0.2.0-alpha.528

## 0.2.0-alpha.527

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.527
  - @brains/contracts@0.2.0-alpha.527
  - @brains/db@0.2.0-alpha.527
  - @brains/utils@0.2.0-alpha.527
  - @brains/plugins@0.2.0-alpha.527

## 0.2.0-alpha.526

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.526
  - @brains/contracts@0.2.0-alpha.526
  - @brains/db@0.2.0-alpha.526
  - @brains/utils@0.2.0-alpha.526
  - @brains/plugins@0.2.0-alpha.526

## 0.2.0-alpha.525

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.525
  - @brains/contracts@0.2.0-alpha.525
  - @brains/db@0.2.0-alpha.525
  - @brains/utils@0.2.0-alpha.525
  - @brains/plugins@0.2.0-alpha.525

## 0.2.0-alpha.524

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.524
  - @brains/contracts@0.2.0-alpha.524
  - @brains/db@0.2.0-alpha.524
  - @brains/utils@0.2.0-alpha.524
  - @brains/plugins@0.2.0-alpha.524

## 0.2.0-alpha.523

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.523
  - @brains/contracts@0.2.0-alpha.523
  - @brains/db@0.2.0-alpha.523
  - @brains/utils@0.2.0-alpha.523
  - @brains/plugins@0.2.0-alpha.523

## 0.2.0-alpha.522

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.522
  - @brains/contracts@0.2.0-alpha.522
  - @brains/db@0.2.0-alpha.522
  - @brains/utils@0.2.0-alpha.522
  - @brains/plugins@0.2.0-alpha.522

## 0.2.0-alpha.521

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.521
  - @brains/contracts@0.2.0-alpha.521
  - @brains/db@0.2.0-alpha.521
  - @brains/utils@0.2.0-alpha.521
  - @brains/plugins@0.2.0-alpha.521

## 0.2.0-alpha.520

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.520
  - @brains/contracts@0.2.0-alpha.520
  - @brains/db@0.2.0-alpha.520
  - @brains/utils@0.2.0-alpha.520
  - @brains/plugins@0.2.0-alpha.520

## 0.2.0-alpha.519

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.519
  - @brains/contracts@0.2.0-alpha.519
  - @brains/db@0.2.0-alpha.519
  - @brains/utils@0.2.0-alpha.519
  - @brains/plugins@0.2.0-alpha.519

## 0.2.0-alpha.518

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.518
  - @brains/contracts@0.2.0-alpha.518
  - @brains/db@0.2.0-alpha.518
  - @brains/utils@0.2.0-alpha.518
  - @brains/plugins@0.2.0-alpha.518

## 0.2.0-alpha.517

### Patch Changes

- Updated dependencies [[`3e65a69`](https://github.com/rizom-ai/brains/commit/3e65a693af743469a11a12e493f8ee5e3f8092fb)]:
  - @brains/contracts@0.2.0-alpha.517
  - @brains/notifications@0.2.0-alpha.517
  - @brains/plugins@0.2.0-alpha.517
  - @brains/db@0.2.0-alpha.517
  - @brains/utils@0.2.0-alpha.517

## 0.2.0-alpha.516

### Patch Changes

- Updated dependencies [[`6d8e2c8`](https://github.com/rizom-ai/brains/commit/6d8e2c8aebd9a3012c9ba5a2cc8b3e360927788a)]:
  - @brains/plugins@0.2.0-alpha.516
  - @brains/notifications@0.2.0-alpha.516
  - @brains/contracts@0.2.0-alpha.516
  - @brains/db@0.2.0-alpha.516
  - @brains/utils@0.2.0-alpha.516

## 0.2.0-alpha.515

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.515
  - @brains/contracts@0.2.0-alpha.515
  - @brains/db@0.2.0-alpha.515
  - @brains/utils@0.2.0-alpha.515
  - @brains/plugins@0.2.0-alpha.515

## 0.2.0-alpha.514

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.514
  - @brains/contracts@0.2.0-alpha.514
  - @brains/db@0.2.0-alpha.514
  - @brains/utils@0.2.0-alpha.514
  - @brains/plugins@0.2.0-alpha.514

## 0.2.0-alpha.513

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.513
  - @brains/contracts@0.2.0-alpha.513
  - @brains/db@0.2.0-alpha.513
  - @brains/utils@0.2.0-alpha.513
  - @brains/plugins@0.2.0-alpha.513

## 0.2.0-alpha.512

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.512
  - @brains/contracts@0.2.0-alpha.512
  - @brains/db@0.2.0-alpha.512
  - @brains/utils@0.2.0-alpha.512
  - @brains/plugins@0.2.0-alpha.512

## 0.2.0-alpha.511

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.511
  - @brains/notifications@0.2.0-alpha.511
  - @brains/contracts@0.2.0-alpha.511
  - @brains/db@0.2.0-alpha.511
  - @brains/utils@0.2.0-alpha.511

## 0.2.0-alpha.510

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.510
  - @brains/contracts@0.2.0-alpha.510
  - @brains/db@0.2.0-alpha.510
  - @brains/utils@0.2.0-alpha.510
  - @brains/plugins@0.2.0-alpha.510

## 0.2.0-alpha.509

### Patch Changes

- Updated dependencies [[`010d171`](https://github.com/rizom-ai/brains/commit/010d1713adba894a2151af948016a2073f0cc72c)]:
  - @brains/utils@0.2.0-alpha.509
  - @brains/plugins@0.2.0-alpha.509
  - @brains/notifications@0.2.0-alpha.509
  - @brains/contracts@0.2.0-alpha.509
  - @brains/db@0.2.0-alpha.509

## 0.2.0-alpha.508

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.508
  - @brains/contracts@0.2.0-alpha.508
  - @brains/db@0.2.0-alpha.508
  - @brains/utils@0.2.0-alpha.508
  - @brains/plugins@0.2.0-alpha.508

## 0.2.0-alpha.507

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.507
  - @brains/contracts@0.2.0-alpha.507
  - @brains/db@0.2.0-alpha.507
  - @brains/utils@0.2.0-alpha.507
  - @brains/plugins@0.2.0-alpha.507

## 0.2.0-alpha.506

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.506
  - @brains/contracts@0.2.0-alpha.506
  - @brains/db@0.2.0-alpha.506
  - @brains/utils@0.2.0-alpha.506
  - @brains/plugins@0.2.0-alpha.506

## 0.2.0-alpha.505

### Patch Changes

- Updated dependencies [[`44addbc`](https://github.com/rizom-ai/brains/commit/44addbc8095c8be96762f7eabeadd291c00a253b)]:
  - @brains/contracts@0.2.0-alpha.505
  - @brains/plugins@0.2.0-alpha.505
  - @brains/notifications@0.2.0-alpha.505
  - @brains/db@0.2.0-alpha.505
  - @brains/utils@0.2.0-alpha.505

## 0.2.0-alpha.504

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.504
  - @brains/contracts@0.2.0-alpha.504
  - @brains/db@0.2.0-alpha.504
  - @brains/utils@0.2.0-alpha.504
  - @brains/plugins@0.2.0-alpha.504

## 0.2.0-alpha.503

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.503
  - @brains/contracts@0.2.0-alpha.503
  - @brains/db@0.2.0-alpha.503
  - @brains/utils@0.2.0-alpha.503
  - @brains/plugins@0.2.0-alpha.503

## 0.2.0-alpha.502

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.502
  - @brains/contracts@0.2.0-alpha.502
  - @brains/db@0.2.0-alpha.502
  - @brains/utils@0.2.0-alpha.502
  - @brains/plugins@0.2.0-alpha.502

## 0.2.0-alpha.501

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.501
  - @brains/notifications@0.2.0-alpha.501
  - @brains/contracts@0.2.0-alpha.501
  - @brains/db@0.2.0-alpha.501
  - @brains/utils@0.2.0-alpha.501

## 0.2.0-alpha.500

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.500
  - @brains/notifications@0.2.0-alpha.500
  - @brains/contracts@0.2.0-alpha.500
  - @brains/db@0.2.0-alpha.500
  - @brains/utils@0.2.0-alpha.500

## 0.2.0-alpha.499

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.499
  - @brains/contracts@0.2.0-alpha.499
  - @brains/db@0.2.0-alpha.499
  - @brains/utils@0.2.0-alpha.499
  - @brains/plugins@0.2.0-alpha.499

## 0.2.0-alpha.498

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.498
  - @brains/contracts@0.2.0-alpha.498
  - @brains/db@0.2.0-alpha.498
  - @brains/utils@0.2.0-alpha.498
  - @brains/plugins@0.2.0-alpha.498

## 0.2.0-alpha.497

### Patch Changes

- Updated dependencies [[`769c063`](https://github.com/rizom-ai/brains/commit/769c063b4f2fa550a6f63548df8bbfe8e98630f5)]:
  - @brains/plugins@0.2.0-alpha.497
  - @brains/notifications@0.2.0-alpha.497
  - @brains/contracts@0.2.0-alpha.497
  - @brains/db@0.2.0-alpha.497
  - @brains/utils@0.2.0-alpha.497

## 0.2.0-alpha.496

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.496
  - @brains/contracts@0.2.0-alpha.496
  - @brains/db@0.2.0-alpha.496
  - @brains/utils@0.2.0-alpha.496
  - @brains/plugins@0.2.0-alpha.496

## 0.2.0-alpha.495

### Patch Changes

- Updated dependencies [[`a3f4b3d`](https://github.com/rizom-ai/brains/commit/a3f4b3de998dd79d4dc58f0c4bc3956960c42892), [`7d956d4`](https://github.com/rizom-ai/brains/commit/7d956d4310615b3b04d005ff11281e897731efde)]:
  - @brains/utils@0.2.0-alpha.495
  - @brains/notifications@0.2.0-alpha.495
  - @brains/contracts@0.2.0-alpha.495
  - @brains/db@0.2.0-alpha.495
  - @brains/plugins@0.2.0-alpha.495

## 0.2.0-alpha.494

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.494
  - @brains/contracts@0.2.0-alpha.494
  - @brains/db@0.2.0-alpha.494
  - @brains/utils@0.2.0-alpha.494
  - @brains/plugins@0.2.0-alpha.494

## 0.2.0-alpha.493

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.493
  - @brains/notifications@0.2.0-alpha.493
  - @brains/contracts@0.2.0-alpha.493
  - @brains/db@0.2.0-alpha.493
  - @brains/utils@0.2.0-alpha.493

## 0.2.0-alpha.492

### Patch Changes

- Updated dependencies [[`f3d28c7`](https://github.com/rizom-ai/brains/commit/f3d28c7e7a42182edef83b05780b16c4713e7b3a)]:
  - @brains/contracts@0.2.0-alpha.492
  - @brains/notifications@0.2.0-alpha.492
  - @brains/plugins@0.2.0-alpha.492
  - @brains/db@0.2.0-alpha.492
  - @brains/utils@0.2.0-alpha.492

## 0.2.0-alpha.491

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.491
  - @brains/contracts@0.2.0-alpha.491
  - @brains/db@0.2.0-alpha.491
  - @brains/utils@0.2.0-alpha.491
  - @brains/plugins@0.2.0-alpha.491

## 0.2.0-alpha.490

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.490
  - @brains/contracts@0.2.0-alpha.490
  - @brains/db@0.2.0-alpha.490
  - @brains/utils@0.2.0-alpha.490
  - @brains/plugins@0.2.0-alpha.490

## 0.2.0-alpha.489

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.489
  - @brains/contracts@0.2.0-alpha.489
  - @brains/db@0.2.0-alpha.489
  - @brains/utils@0.2.0-alpha.489
  - @brains/plugins@0.2.0-alpha.489

## 0.2.0-alpha.488

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.488
  - @brains/contracts@0.2.0-alpha.488
  - @brains/db@0.2.0-alpha.488
  - @brains/utils@0.2.0-alpha.488
  - @brains/plugins@0.2.0-alpha.488

## 0.2.0-alpha.487

### Patch Changes

- [#510](https://github.com/rizom-ai/brains/pull/510) [`a7d655f`](https://github.com/rizom-ai/brains/commit/a7d655f9e2aed518961bed39ff84c2110f41b8fe) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The first-passkey setup link works in a multi-process runtime. The worker no longer issues a setup token at startup, which replaced the token whose link the web process had just logged, and the Admin setup-link tool no longer hands out a token another process has replaced: it issues a fresh one instead.

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.487
  - @brains/contracts@0.2.0-alpha.487
  - @brains/db@0.2.0-alpha.487
  - @brains/utils@0.2.0-alpha.487
  - @brains/plugins@0.2.0-alpha.487

## 0.2.0-alpha.486

### Patch Changes

- [#516](https://github.com/rizom-ai/brains/pull/516) [`284bc37`](https://github.com/rizom-ai/brains/commit/284bc3738665e4e452fabb6af41d161292cd8a76) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Onboarding emails are shorter and personal. The anchor setup email greets a person anchor by name, and invitations say what the brain is for. Instead of listing MCP connection steps, both point to Studio → Account → AI tools. Chat, Studio and AI tools links come from the interactions the brain registers, and a sentence is left out when its page is not served. The chat, Studio and Account AI tools ids and link builder are shared contracts.

- Updated dependencies [[`284bc37`](https://github.com/rizom-ai/brains/commit/284bc3738665e4e452fabb6af41d161292cd8a76), [`f513b77`](https://github.com/rizom-ai/brains/commit/f513b779dfcbba13ff48bec3f0ba373855f030e3)]:
  - @brains/contracts@0.2.0-alpha.486
  - @brains/notifications@0.2.0-alpha.486
  - @brains/plugins@0.2.0-alpha.486
  - @brains/db@0.2.0-alpha.486
  - @brains/utils@0.2.0-alpha.486

## 0.2.0-alpha.485

### Minor Changes

- [#508](https://github.com/rizom-ai/brains/pull/508) [`ed1b85b`](https://github.com/rizom-ai/brains/commit/ed1b85b34e73683d864bc764eddd7a0b7f26ab74) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Breaking: `auth-service.setupEmail` now takes only the recipient address. The `{ to, subject, body }` form and its `{{setupUrl}}`, `{{expiresAt}}` and `{{origin}}` placeholders are removed; a brain.yaml that still uses them fails config validation. Regenerate pilot brain.yaml files with `brains-ops reconcile` before pinning this release.

  The anchor setup email and the invitation now share one onboarding body after their own opening: a first save-and-ask in chat, Studio, and how to connect AI tools over MCP (the brain's `/mcp` address, the Claude Code command, Claude Desktop custom connectors, OAuth sign-in with the passkey). Both have text and HTML parts. brains-ops no longer writes Rover-specific setup email copy.

### Patch Changes

- [#507](https://github.com/rizom-ai/brains/pull/507) [`46c7739`](https://github.com/rizom-ai/brains/commit/46c773981cdd998539a0ef65b71339b5978ac136) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Render invitation emails with a text and an HTML part that name the inviter, the brain (from the anchor profile, falling back to the host) and the invited role, print the expiry as a readable UTC date, and explain passkeys and the next steps. Invitations are now sent with secret sensitivity.

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.485
  - @brains/contracts@0.2.0-alpha.485
  - @brains/db@0.2.0-alpha.485
  - @brains/utils@0.2.0-alpha.485
  - @brains/plugins@0.2.0-alpha.485

## 0.2.0-alpha.484

### Patch Changes

- [`fdca4f8`](https://github.com/rizom-ai/brains/commit/fdca4f8d5e98f222fed1743ab55a74b6acc52169) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Drain complete auth HTTP handlers and facade operations before runtime shutdown. Keep independent requests concurrent, allow admitted handlers to finish nested auth calls, and defer later callers until cleanup settles. Track nested operations independently, give admitted background callbacks the same owner while skipping new scheduled ticks during shutdown, reject self-close instead of deadlocking, and prevent detached continuations from reusing completed request scopes.

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.484
  - @brains/contracts@0.2.0-alpha.484
  - @brains/db@0.2.0-alpha.484
  - @brains/utils@0.2.0-alpha.484
  - @brains/plugins@0.2.0-alpha.484

## 0.2.0-alpha.483

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.483
  - @brains/contracts@0.2.0-alpha.483
  - @brains/db@0.2.0-alpha.483
  - @brains/utils@0.2.0-alpha.483
  - @brains/plugins@0.2.0-alpha.483

## 0.2.0-alpha.482

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.482
  - @brains/contracts@0.2.0-alpha.482
  - @brains/db@0.2.0-alpha.482
  - @brains/utils@0.2.0-alpha.482
  - @brains/plugins@0.2.0-alpha.482

## 0.2.0-alpha.481

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.481
  - @brains/notifications@0.2.0-alpha.481
  - @brains/contracts@0.2.0-alpha.481
  - @brains/db@0.2.0-alpha.481
  - @brains/utils@0.2.0-alpha.481

## 0.2.0-alpha.480

### Patch Changes

- Updated dependencies [[`6b1190b`](https://github.com/rizom-ai/brains/commit/6b1190b3b7f5f7274d54e4255a50a45d85fbeb78)]:
  - @brains/db@0.2.0-alpha.480
  - @brains/plugins@0.2.0-alpha.480
  - @brains/notifications@0.2.0-alpha.480
  - @brains/contracts@0.2.0-alpha.480
  - @brains/utils@0.2.0-alpha.480

## 0.2.0-alpha.479

### Patch Changes

- Updated dependencies [[`48e2464`](https://github.com/rizom-ai/brains/commit/48e2464c5531d6b9b9ee9e3b69b44f1c5df5805c)]:
  - @brains/db@0.2.0-alpha.479
  - @brains/plugins@0.2.0-alpha.479
  - @brains/notifications@0.2.0-alpha.479
  - @brains/contracts@0.2.0-alpha.479
  - @brains/utils@0.2.0-alpha.479

## 0.2.0-alpha.478

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.478
  - @brains/contracts@0.2.0-alpha.478
  - @brains/db@0.2.0-alpha.478
  - @brains/utils@0.2.0-alpha.478
  - @brains/plugins@0.2.0-alpha.478

## 0.2.0-alpha.477

### Patch Changes

- [#471](https://github.com/rizom-ai/brains/pull/471) [`93832d8`](https://github.com/rizom-ai/brains/commit/93832d829d34bf719587b10c3d3d206cfb020b49) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Disable native SQLite busy waiting on application-thread connections, including local auth replicas. Retry refused BEGIN acquisition asynchronously for non-replica local clients within a two-second budget, covering auth, conversation and entity transactions without replaying callbacks or commits. Reset only refused local BEGIN connections so libSQL's retained failed statements cannot poison a later commit. Embedded replicas retain SDK-owned transaction acquisition and reconnect behavior. Route formerly unguarded export acknowledgements and projection-rule scheduling writes through BEGIN-only transaction retries, avoiding libSQL's retained stale snapshots after refused implicit writes. Preserve foreign keys, FULL synchronization, automatic checkpoints and replica configuration.

- Updated dependencies [[`93832d8`](https://github.com/rizom-ai/brains/commit/93832d829d34bf719587b10c3d3d206cfb020b49)]:
  - @brains/db@0.2.0-alpha.477
  - @brains/plugins@0.2.0-alpha.477
  - @brains/notifications@0.2.0-alpha.477
  - @brains/contracts@0.2.0-alpha.477
  - @brains/utils@0.2.0-alpha.477

## 0.2.0-alpha.476

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.476
  - @brains/contracts@0.2.0-alpha.476
  - @brains/db@0.2.0-alpha.476
  - @brains/utils@0.2.0-alpha.476
  - @brains/plugins@0.2.0-alpha.476

## 0.2.0-alpha.475

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.475
  - @brains/contracts@0.2.0-alpha.475
  - @brains/db@0.2.0-alpha.475
  - @brains/utils@0.2.0-alpha.475
  - @brains/plugins@0.2.0-alpha.475

## 0.2.0-alpha.474

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.474
  - @brains/contracts@0.2.0-alpha.474
  - @brains/db@0.2.0-alpha.474
  - @brains/utils@0.2.0-alpha.474
  - @brains/plugins@0.2.0-alpha.474

## 0.2.0-alpha.473

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.473
  - @brains/contracts@0.2.0-alpha.473
  - @brains/db@0.2.0-alpha.473
  - @brains/utils@0.2.0-alpha.473
  - @brains/plugins@0.2.0-alpha.473

## 0.2.0-alpha.472

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.472
  - @brains/contracts@0.2.0-alpha.472
  - @brains/db@0.2.0-alpha.472
  - @brains/utils@0.2.0-alpha.472
  - @brains/plugins@0.2.0-alpha.472

## 0.2.0-alpha.471

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.471
  - @brains/contracts@0.2.0-alpha.471
  - @brains/db@0.2.0-alpha.471
  - @brains/utils@0.2.0-alpha.471
  - @brains/plugins@0.2.0-alpha.471

## 0.2.0-alpha.470

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.470
  - @brains/contracts@0.2.0-alpha.470
  - @brains/db@0.2.0-alpha.470
  - @brains/utils@0.2.0-alpha.470
  - @brains/plugins@0.2.0-alpha.470

## 0.2.0-alpha.469

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.469
  - @brains/contracts@0.2.0-alpha.469
  - @brains/db@0.2.0-alpha.469
  - @brains/utils@0.2.0-alpha.469
  - @brains/plugins@0.2.0-alpha.469

## 0.2.0-alpha.468

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.468
  - @brains/contracts@0.2.0-alpha.468
  - @brains/db@0.2.0-alpha.468
  - @brains/utils@0.2.0-alpha.468
  - @brains/plugins@0.2.0-alpha.468

## 0.2.0-alpha.467

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.467
  - @brains/contracts@0.2.0-alpha.467
  - @brains/db@0.2.0-alpha.467
  - @brains/utils@0.2.0-alpha.467
  - @brains/plugins@0.2.0-alpha.467

## 0.2.0-alpha.466

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.466
  - @brains/contracts@0.2.0-alpha.466
  - @brains/db@0.2.0-alpha.466
  - @brains/utils@0.2.0-alpha.466
  - @brains/plugins@0.2.0-alpha.466

## 0.2.0-alpha.465

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.465
  - @brains/contracts@0.2.0-alpha.465
  - @brains/db@0.2.0-alpha.465
  - @brains/utils@0.2.0-alpha.465
  - @brains/plugins@0.2.0-alpha.465

## 0.2.0-alpha.464

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.464
  - @brains/contracts@0.2.0-alpha.464
  - @brains/db@0.2.0-alpha.464
  - @brains/utils@0.2.0-alpha.464
  - @brains/plugins@0.2.0-alpha.464

## 0.2.0-alpha.463

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.463
  - @brains/contracts@0.2.0-alpha.463
  - @brains/db@0.2.0-alpha.463
  - @brains/utils@0.2.0-alpha.463
  - @brains/plugins@0.2.0-alpha.463

## 0.2.0-alpha.462

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.462
  - @brains/contracts@0.2.0-alpha.462
  - @brains/db@0.2.0-alpha.462
  - @brains/utils@0.2.0-alpha.462
  - @brains/plugins@0.2.0-alpha.462

## 0.2.0-alpha.461

### Patch Changes

- [`b4896a7`](https://github.com/rizom-ai/brains/commit/b4896a7c237d5b60ba702274d249eb695176d36c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Serialize auth initialization, lazy startup, invitation recovery startup, and shutdown in admission order. Settle both signing-key loads before rollback, release partially acquired resources on failure, continue cleanup after supervisor errors, and recreate database-bound account settings after restart.

- [`d41d6c5`](https://github.com/rizom-ai/brains/commit/d41d6c5c9059eaea5097e022479c3bac339b6d8f) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Publish first-Anchor setup tokens only after persistence succeeds. Serialize token lookup, rotation, consumption, and clearing so concurrent requests cannot expose unpersisted tokens or let pending creation undo setup-state clearing.

- Updated dependencies [[`a294aa5`](https://github.com/rizom-ai/brains/commit/a294aa5756acd7a44d55971e30c62becf15708e0)]:
  - @brains/plugins@0.2.0-alpha.461
  - @brains/utils@0.2.0-alpha.461
  - @brains/notifications@0.2.0-alpha.461
  - @brains/contracts@0.2.0-alpha.461
  - @brains/db@0.2.0-alpha.461

## 0.2.0-alpha.460

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.460
  - @brains/contracts@0.2.0-alpha.460
  - @brains/db@0.2.0-alpha.460
  - @brains/utils@0.2.0-alpha.460
  - @brains/plugins@0.2.0-alpha.460

## 0.2.0-alpha.459

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.459
  - @brains/contracts@0.2.0-alpha.459
  - @brains/db@0.2.0-alpha.459
  - @brains/utils@0.2.0-alpha.459
  - @brains/plugins@0.2.0-alpha.459

## 0.2.0-alpha.458

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.458
  - @brains/contracts@0.2.0-alpha.458
  - @brains/db@0.2.0-alpha.458
  - @brains/utils@0.2.0-alpha.458
  - @brains/plugins@0.2.0-alpha.458

## 0.2.0-alpha.457

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.457
  - @brains/contracts@0.2.0-alpha.457
  - @brains/db@0.2.0-alpha.457
  - @brains/utils@0.2.0-alpha.457
  - @brains/plugins@0.2.0-alpha.457

## 0.2.0-alpha.456

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.456
  - @brains/contracts@0.2.0-alpha.456
  - @brains/db@0.2.0-alpha.456
  - @brains/utils@0.2.0-alpha.456
  - @brains/plugins@0.2.0-alpha.456

## 0.2.0-alpha.455

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.455
  - @brains/contracts@0.2.0-alpha.455
  - @brains/db@0.2.0-alpha.455
  - @brains/utils@0.2.0-alpha.455
  - @brains/plugins@0.2.0-alpha.455

## 0.2.0-alpha.454

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.454
  - @brains/contracts@0.2.0-alpha.454
  - @brains/db@0.2.0-alpha.454
  - @brains/utils@0.2.0-alpha.454
  - @brains/plugins@0.2.0-alpha.454

## 0.2.0-alpha.453

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.453
  - @brains/contracts@0.2.0-alpha.453
  - @brains/db@0.2.0-alpha.453
  - @brains/utils@0.2.0-alpha.453
  - @brains/plugins@0.2.0-alpha.453

## 0.2.0-alpha.452

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.452
  - @brains/contracts@0.2.0-alpha.452
  - @brains/db@0.2.0-alpha.452
  - @brains/utils@0.2.0-alpha.452
  - @brains/plugins@0.2.0-alpha.452

## 0.2.0-alpha.451

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.451
  - @brains/contracts@0.2.0-alpha.451
  - @brains/db@0.2.0-alpha.451
  - @brains/utils@0.2.0-alpha.451
  - @brains/plugins@0.2.0-alpha.451

## 0.2.0-alpha.450

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.450
  - @brains/contracts@0.2.0-alpha.450
  - @brains/db@0.2.0-alpha.450
  - @brains/utils@0.2.0-alpha.450
  - @brains/plugins@0.2.0-alpha.450

## 0.2.0-alpha.449

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.449
  - @brains/contracts@0.2.0-alpha.449
  - @brains/db@0.2.0-alpha.449
  - @brains/utils@0.2.0-alpha.449
  - @brains/plugins@0.2.0-alpha.449

## 0.2.0-alpha.448

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.448
  - @brains/contracts@0.2.0-alpha.448
  - @brains/db@0.2.0-alpha.448
  - @brains/utils@0.2.0-alpha.448
  - @brains/plugins@0.2.0-alpha.448

## 0.2.0-alpha.447

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.447
  - @brains/contracts@0.2.0-alpha.447
  - @brains/db@0.2.0-alpha.447
  - @brains/utils@0.2.0-alpha.447
  - @brains/plugins@0.2.0-alpha.447

## 0.2.0-alpha.446

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.446
  - @brains/contracts@0.2.0-alpha.446
  - @brains/db@0.2.0-alpha.446
  - @brains/utils@0.2.0-alpha.446
  - @brains/plugins@0.2.0-alpha.446

## 0.2.0-alpha.445

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.445
  - @brains/contracts@0.2.0-alpha.445
  - @brains/db@0.2.0-alpha.445
  - @brains/utils@0.2.0-alpha.445
  - @brains/plugins@0.2.0-alpha.445

## 0.2.0-alpha.444

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.444
  - @brains/contracts@0.2.0-alpha.444
  - @brains/db@0.2.0-alpha.444
  - @brains/utils@0.2.0-alpha.444
  - @brains/plugins@0.2.0-alpha.444

## 0.2.0-alpha.443

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.443
  - @brains/contracts@0.2.0-alpha.443
  - @brains/db@0.2.0-alpha.443
  - @brains/utils@0.2.0-alpha.443
  - @brains/plugins@0.2.0-alpha.443

## 0.2.0-alpha.442

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.442
  - @brains/contracts@0.2.0-alpha.442
  - @brains/db@0.2.0-alpha.442
  - @brains/utils@0.2.0-alpha.442
  - @brains/plugins@0.2.0-alpha.442

## 0.2.0-alpha.441

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.441
  - @brains/contracts@0.2.0-alpha.441
  - @brains/db@0.2.0-alpha.441
  - @brains/utils@0.2.0-alpha.441
  - @brains/plugins@0.2.0-alpha.441

## 0.2.0-alpha.440

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.440
  - @brains/contracts@0.2.0-alpha.440
  - @brains/db@0.2.0-alpha.440
  - @brains/utils@0.2.0-alpha.440
  - @brains/plugins@0.2.0-alpha.440

## 0.2.0-alpha.439

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.439
  - @brains/contracts@0.2.0-alpha.439
  - @brains/db@0.2.0-alpha.439
  - @brains/utils@0.2.0-alpha.439
  - @brains/plugins@0.2.0-alpha.439

## 0.2.0-alpha.438

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.438
  - @brains/contracts@0.2.0-alpha.438
  - @brains/db@0.2.0-alpha.438
  - @brains/utils@0.2.0-alpha.438
  - @brains/plugins@0.2.0-alpha.438

## 0.2.0-alpha.437

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.437
  - @brains/contracts@0.2.0-alpha.437
  - @brains/db@0.2.0-alpha.437
  - @brains/utils@0.2.0-alpha.437
  - @brains/plugins@0.2.0-alpha.437

## 0.2.0-alpha.436

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.436
  - @brains/contracts@0.2.0-alpha.436
  - @brains/db@0.2.0-alpha.436
  - @brains/utils@0.2.0-alpha.436
  - @brains/plugins@0.2.0-alpha.436

## 0.2.0-alpha.435

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.435
  - @brains/contracts@0.2.0-alpha.435
  - @brains/db@0.2.0-alpha.435
  - @brains/utils@0.2.0-alpha.435
  - @brains/plugins@0.2.0-alpha.435

## 0.2.0-alpha.434

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.434
  - @brains/contracts@0.2.0-alpha.434
  - @brains/db@0.2.0-alpha.434
  - @brains/utils@0.2.0-alpha.434
  - @brains/plugins@0.2.0-alpha.434

## 0.2.0-alpha.433

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.433
  - @brains/contracts@0.2.0-alpha.433
  - @brains/db@0.2.0-alpha.433
  - @brains/utils@0.2.0-alpha.433
  - @brains/plugins@0.2.0-alpha.433

## 0.2.0-alpha.432

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.432
  - @brains/contracts@0.2.0-alpha.432
  - @brains/db@0.2.0-alpha.432
  - @brains/utils@0.2.0-alpha.432
  - @brains/plugins@0.2.0-alpha.432

## 0.2.0-alpha.431

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.431
  - @brains/contracts@0.2.0-alpha.431
  - @brains/db@0.2.0-alpha.431
  - @brains/utils@0.2.0-alpha.431
  - @brains/plugins@0.2.0-alpha.431

## 0.2.0-alpha.430

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.430
  - @brains/contracts@0.2.0-alpha.430
  - @brains/db@0.2.0-alpha.430
  - @brains/utils@0.2.0-alpha.430
  - @brains/plugins@0.2.0-alpha.430

## 0.2.0-alpha.429

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.429
  - @brains/contracts@0.2.0-alpha.429
  - @brains/db@0.2.0-alpha.429
  - @brains/utils@0.2.0-alpha.429
  - @brains/plugins@0.2.0-alpha.429

## 0.2.0-alpha.428

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.428
  - @brains/contracts@0.2.0-alpha.428
  - @brains/db@0.2.0-alpha.428
  - @brains/utils@0.2.0-alpha.428
  - @brains/plugins@0.2.0-alpha.428

## 0.2.0-alpha.427

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.427
  - @brains/contracts@0.2.0-alpha.427
  - @brains/db@0.2.0-alpha.427
  - @brains/utils@0.2.0-alpha.427
  - @brains/plugins@0.2.0-alpha.427

## 0.2.0-alpha.426

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.426
  - @brains/contracts@0.2.0-alpha.426
  - @brains/db@0.2.0-alpha.426
  - @brains/utils@0.2.0-alpha.426
  - @brains/plugins@0.2.0-alpha.426

## 0.2.0-alpha.425

### Patch Changes

- Updated dependencies [[`125d96f`](https://github.com/rizom-ai/brains/commit/125d96f90cf388ab7e5eaef26d341c40bd4b0f1c), [`c55e0ea`](https://github.com/rizom-ai/brains/commit/c55e0ea460cf0c5a605b1adaf61061a910d8f4b2), [`6c9ccfb`](https://github.com/rizom-ai/brains/commit/6c9ccfbf70b0ae49cd038a0ebba41527b56ccf8f), [`89a70c1`](https://github.com/rizom-ai/brains/commit/89a70c1f048aa9d1ba9e895e837a4dfb6764ac5f)]:
  - @brains/plugins@0.2.0-alpha.425
  - @brains/utils@0.2.0-alpha.425
  - @brains/notifications@0.2.0-alpha.425
  - @brains/contracts@0.2.0-alpha.425
  - @brains/db@0.2.0-alpha.425

## 0.2.0-alpha.424

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.424
  - @brains/contracts@0.2.0-alpha.424
  - @brains/db@0.2.0-alpha.424
  - @brains/utils@0.2.0-alpha.424
  - @brains/plugins@0.2.0-alpha.424

## 0.2.0-alpha.423

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.423
  - @brains/contracts@0.2.0-alpha.423
  - @brains/db@0.2.0-alpha.423
  - @brains/utils@0.2.0-alpha.423
  - @brains/plugins@0.2.0-alpha.423

## 0.2.0-alpha.422

### Patch Changes

- Updated dependencies [[`39cc6eb`](https://github.com/rizom-ai/brains/commit/39cc6eb4cde86fc1a2adb38c85d45fab6fe98319)]:
  - @brains/plugins@0.2.0-alpha.422
  - @brains/notifications@0.2.0-alpha.422
  - @brains/contracts@0.2.0-alpha.422
  - @brains/db@0.2.0-alpha.422
  - @brains/utils@0.2.0-alpha.422

## 0.2.0-alpha.421

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.421
  - @brains/contracts@0.2.0-alpha.421
  - @brains/db@0.2.0-alpha.421
  - @brains/utils@0.2.0-alpha.421
  - @brains/plugins@0.2.0-alpha.421

## 0.2.0-alpha.420

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.420
  - @brains/contracts@0.2.0-alpha.420
  - @brains/db@0.2.0-alpha.420
  - @brains/utils@0.2.0-alpha.420
  - @brains/plugins@0.2.0-alpha.420

## 0.2.0-alpha.419

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.419
  - @brains/contracts@0.2.0-alpha.419
  - @brains/db@0.2.0-alpha.419
  - @brains/utils@0.2.0-alpha.419
  - @brains/plugins@0.2.0-alpha.419

## 0.2.0-alpha.418

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.418
  - @brains/contracts@0.2.0-alpha.418
  - @brains/db@0.2.0-alpha.418
  - @brains/utils@0.2.0-alpha.418
  - @brains/plugins@0.2.0-alpha.418

## 0.2.0-alpha.417

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.417
  - @brains/contracts@0.2.0-alpha.417
  - @brains/db@0.2.0-alpha.417
  - @brains/utils@0.2.0-alpha.417
  - @brains/plugins@0.2.0-alpha.417

## 0.2.0-alpha.416

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.416
  - @brains/contracts@0.2.0-alpha.416
  - @brains/db@0.2.0-alpha.416
  - @brains/utils@0.2.0-alpha.416
  - @brains/plugins@0.2.0-alpha.416

## 0.2.0-alpha.415

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.415
  - @brains/contracts@0.2.0-alpha.415
  - @brains/db@0.2.0-alpha.415
  - @brains/utils@0.2.0-alpha.415
  - @brains/plugins@0.2.0-alpha.415

## 0.2.0-alpha.414

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.414
  - @brains/contracts@0.2.0-alpha.414
  - @brains/db@0.2.0-alpha.414
  - @brains/utils@0.2.0-alpha.414
  - @brains/plugins@0.2.0-alpha.414

## 0.2.0-alpha.413

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.413
  - @brains/contracts@0.2.0-alpha.413
  - @brains/db@0.2.0-alpha.413
  - @brains/utils@0.2.0-alpha.413
  - @brains/plugins@0.2.0-alpha.413

## 0.2.0-alpha.412

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.412
  - @brains/contracts@0.2.0-alpha.412
  - @brains/db@0.2.0-alpha.412
  - @brains/utils@0.2.0-alpha.412
  - @brains/plugins@0.2.0-alpha.412

## 0.2.0-alpha.411

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.411
  - @brains/contracts@0.2.0-alpha.411
  - @brains/db@0.2.0-alpha.411
  - @brains/utils@0.2.0-alpha.411
  - @brains/plugins@0.2.0-alpha.411

## 0.2.0-alpha.410

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.410
  - @brains/contracts@0.2.0-alpha.410
  - @brains/db@0.2.0-alpha.410
  - @brains/utils@0.2.0-alpha.410
  - @brains/plugins@0.2.0-alpha.410

## 0.2.0-alpha.409

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.409
  - @brains/contracts@0.2.0-alpha.409
  - @brains/db@0.2.0-alpha.409
  - @brains/utils@0.2.0-alpha.409
  - @brains/plugins@0.2.0-alpha.409

## 0.2.0-alpha.408

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.408
  - @brains/contracts@0.2.0-alpha.408
  - @brains/db@0.2.0-alpha.408
  - @brains/utils@0.2.0-alpha.408
  - @brains/plugins@0.2.0-alpha.408

## 0.2.0-alpha.407

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.407
  - @brains/contracts@0.2.0-alpha.407
  - @brains/db@0.2.0-alpha.407
  - @brains/utils@0.2.0-alpha.407
  - @brains/plugins@0.2.0-alpha.407

## 0.2.0-alpha.406

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.406
  - @brains/contracts@0.2.0-alpha.406
  - @brains/db@0.2.0-alpha.406
  - @brains/utils@0.2.0-alpha.406
  - @brains/plugins@0.2.0-alpha.406

## 0.2.0-alpha.405

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.405
  - @brains/notifications@0.2.0-alpha.405
  - @brains/contracts@0.2.0-alpha.405
  - @brains/db@0.2.0-alpha.405
  - @brains/utils@0.2.0-alpha.405

## 0.2.0-alpha.404

### Patch Changes

- Updated dependencies [[`18f2586`](https://github.com/rizom-ai/brains/commit/18f2586ba20a15400402d34d4289d6035c6f9e3b), [`18f2586`](https://github.com/rizom-ai/brains/commit/18f2586ba20a15400402d34d4289d6035c6f9e3b), [`18f2586`](https://github.com/rizom-ai/brains/commit/18f2586ba20a15400402d34d4289d6035c6f9e3b)]:
  - @brains/utils@0.2.0-alpha.404
  - @brains/contracts@0.2.0-alpha.404
  - @brains/plugins@0.2.0-alpha.404
  - @brains/notifications@0.2.0-alpha.404
  - @brains/db@0.2.0-alpha.404

## 0.2.0-alpha.403

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.403
  - @brains/contracts@0.2.0-alpha.403
  - @brains/db@0.2.0-alpha.403
  - @brains/utils@0.2.0-alpha.403
  - @brains/plugins@0.2.0-alpha.403

## 0.2.0-alpha.402

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.402
  - @brains/contracts@0.2.0-alpha.402
  - @brains/db@0.2.0-alpha.402
  - @brains/utils@0.2.0-alpha.402
  - @brains/plugins@0.2.0-alpha.402

## 0.2.0-alpha.401

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.401
  - @brains/contracts@0.2.0-alpha.401
  - @brains/db@0.2.0-alpha.401
  - @brains/utils@0.2.0-alpha.401
  - @brains/plugins@0.2.0-alpha.401

## 0.2.0-alpha.400

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.400
  - @brains/notifications@0.2.0-alpha.400
  - @brains/contracts@0.2.0-alpha.400
  - @brains/db@0.2.0-alpha.400
  - @brains/utils@0.2.0-alpha.400

## 0.2.0-alpha.399

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.399
  - @brains/notifications@0.2.0-alpha.399
  - @brains/contracts@0.2.0-alpha.399
  - @brains/db@0.2.0-alpha.399
  - @brains/utils@0.2.0-alpha.399

## 0.2.0-alpha.398

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.398
  - @brains/contracts@0.2.0-alpha.398
  - @brains/db@0.2.0-alpha.398
  - @brains/utils@0.2.0-alpha.398
  - @brains/plugins@0.2.0-alpha.398

## 0.2.0-alpha.397

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.397
  - @brains/notifications@0.2.0-alpha.397
  - @brains/contracts@0.2.0-alpha.397
  - @brains/db@0.2.0-alpha.397
  - @brains/utils@0.2.0-alpha.397

## 0.2.0-alpha.396

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.396
  - @brains/contracts@0.2.0-alpha.396
  - @brains/db@0.2.0-alpha.396
  - @brains/utils@0.2.0-alpha.396
  - @brains/plugins@0.2.0-alpha.396

## 0.2.0-alpha.395

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.395
  - @brains/notifications@0.2.0-alpha.395
  - @brains/contracts@0.2.0-alpha.395
  - @brains/db@0.2.0-alpha.395
  - @brains/utils@0.2.0-alpha.395

## 0.2.0-alpha.394

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.394
  - @brains/contracts@0.2.0-alpha.394
  - @brains/db@0.2.0-alpha.394
  - @brains/utils@0.2.0-alpha.394
  - @brains/plugins@0.2.0-alpha.394

## 0.2.0-alpha.393

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.393
  - @brains/notifications@0.2.0-alpha.393
  - @brains/contracts@0.2.0-alpha.393
  - @brains/db@0.2.0-alpha.393
  - @brains/utils@0.2.0-alpha.393

## 0.2.0-alpha.392

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.392
  - @brains/notifications@0.2.0-alpha.392
  - @brains/contracts@0.2.0-alpha.392
  - @brains/db@0.2.0-alpha.392
  - @brains/utils@0.2.0-alpha.392

## 0.2.0-alpha.391

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.391
  - @brains/contracts@0.2.0-alpha.391
  - @brains/db@0.2.0-alpha.391
  - @brains/utils@0.2.0-alpha.391
  - @brains/plugins@0.2.0-alpha.391

## 0.2.0-alpha.390

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.390
  - @brains/contracts@0.2.0-alpha.390
  - @brains/db@0.2.0-alpha.390
  - @brains/utils@0.2.0-alpha.390
  - @brains/plugins@0.2.0-alpha.390

## 0.2.0-alpha.389

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.389
  - @brains/contracts@0.2.0-alpha.389
  - @brains/db@0.2.0-alpha.389
  - @brains/utils@0.2.0-alpha.389
  - @brains/plugins@0.2.0-alpha.389

## 0.2.0-alpha.388

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.388
  - @brains/contracts@0.2.0-alpha.388
  - @brains/notifications@0.2.0-alpha.388
  - @brains/db@0.2.0-alpha.388
  - @brains/utils@0.2.0-alpha.388

## 0.2.0-alpha.387

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.387
  - @brains/contracts@0.2.0-alpha.387
  - @brains/db@0.2.0-alpha.387
  - @brains/utils@0.2.0-alpha.387
  - @brains/plugins@0.2.0-alpha.387

## 0.2.0-alpha.386

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.386
  - @brains/contracts@0.2.0-alpha.386
  - @brains/db@0.2.0-alpha.386
  - @brains/utils@0.2.0-alpha.386
  - @brains/plugins@0.2.0-alpha.386

## 0.2.0-alpha.385

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.385
  - @brains/contracts@0.2.0-alpha.385
  - @brains/db@0.2.0-alpha.385
  - @brains/utils@0.2.0-alpha.385
  - @brains/plugins@0.2.0-alpha.385

## 0.2.0-alpha.384

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.384
  - @brains/contracts@0.2.0-alpha.384
  - @brains/db@0.2.0-alpha.384
  - @brains/utils@0.2.0-alpha.384
  - @brains/plugins@0.2.0-alpha.384

## 0.2.0-alpha.383

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.383
  - @brains/contracts@0.2.0-alpha.383
  - @brains/db@0.2.0-alpha.383
  - @brains/utils@0.2.0-alpha.383
  - @brains/plugins@0.2.0-alpha.383

## 0.2.0-alpha.382

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.382
  - @brains/contracts@0.2.0-alpha.382
  - @brains/db@0.2.0-alpha.382
  - @brains/utils@0.2.0-alpha.382
  - @brains/plugins@0.2.0-alpha.382

## 0.2.0-alpha.381

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.381
  - @brains/contracts@0.2.0-alpha.381
  - @brains/db@0.2.0-alpha.381
  - @brains/utils@0.2.0-alpha.381
  - @brains/plugins@0.2.0-alpha.381

## 0.2.0-alpha.380

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.380
  - @brains/contracts@0.2.0-alpha.380
  - @brains/db@0.2.0-alpha.380
  - @brains/utils@0.2.0-alpha.380
  - @brains/plugins@0.2.0-alpha.380

## 0.2.0-alpha.379

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.379
  - @brains/contracts@0.2.0-alpha.379
  - @brains/db@0.2.0-alpha.379
  - @brains/utils@0.2.0-alpha.379
  - @brains/plugins@0.2.0-alpha.379

## 0.2.0-alpha.378

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.378
  - @brains/contracts@0.2.0-alpha.378
  - @brains/db@0.2.0-alpha.378
  - @brains/utils@0.2.0-alpha.378
  - @brains/plugins@0.2.0-alpha.378

## 0.2.0-alpha.377

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.377
  - @brains/contracts@0.2.0-alpha.377
  - @brains/db@0.2.0-alpha.377
  - @brains/utils@0.2.0-alpha.377
  - @brains/plugins@0.2.0-alpha.377

## 0.2.0-alpha.376

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.376
  - @brains/contracts@0.2.0-alpha.376
  - @brains/db@0.2.0-alpha.376
  - @brains/utils@0.2.0-alpha.376
  - @brains/plugins@0.2.0-alpha.376

## 0.2.0-alpha.375

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.375
  - @brains/contracts@0.2.0-alpha.375
  - @brains/db@0.2.0-alpha.375
  - @brains/utils@0.2.0-alpha.375
  - @brains/plugins@0.2.0-alpha.375

## 0.2.0-alpha.374

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.374
  - @brains/contracts@0.2.0-alpha.374
  - @brains/db@0.2.0-alpha.374
  - @brains/utils@0.2.0-alpha.374
  - @brains/plugins@0.2.0-alpha.374

## 0.2.0-alpha.373

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.373
  - @brains/contracts@0.2.0-alpha.373
  - @brains/db@0.2.0-alpha.373
  - @brains/utils@0.2.0-alpha.373
  - @brains/plugins@0.2.0-alpha.373

## 0.2.0-alpha.372

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.372
  - @brains/contracts@0.2.0-alpha.372
  - @brains/db@0.2.0-alpha.372
  - @brains/utils@0.2.0-alpha.372
  - @brains/plugins@0.2.0-alpha.372

## 0.2.0-alpha.371

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.371
  - @brains/contracts@0.2.0-alpha.371
  - @brains/db@0.2.0-alpha.371
  - @brains/utils@0.2.0-alpha.371
  - @brains/plugins@0.2.0-alpha.371

## 0.2.0-alpha.370

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.370
  - @brains/contracts@0.2.0-alpha.370
  - @brains/db@0.2.0-alpha.370
  - @brains/utils@0.2.0-alpha.370
  - @brains/plugins@0.2.0-alpha.370

## 0.2.0-alpha.369

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.369
  - @brains/contracts@0.2.0-alpha.369
  - @brains/db@0.2.0-alpha.369
  - @brains/utils@0.2.0-alpha.369
  - @brains/plugins@0.2.0-alpha.369

## 0.2.0-alpha.368

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.368
  - @brains/contracts@0.2.0-alpha.368
  - @brains/db@0.2.0-alpha.368
  - @brains/utils@0.2.0-alpha.368
  - @brains/plugins@0.2.0-alpha.368

## 0.2.0-alpha.367

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.367
  - @brains/contracts@0.2.0-alpha.367
  - @brains/db@0.2.0-alpha.367
  - @brains/utils@0.2.0-alpha.367
  - @brains/plugins@0.2.0-alpha.367

## 0.2.0-alpha.366

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.366
  - @brains/contracts@0.2.0-alpha.366
  - @brains/db@0.2.0-alpha.366
  - @brains/utils@0.2.0-alpha.366
  - @brains/plugins@0.2.0-alpha.366

## 0.2.0-alpha.365

### Patch Changes

- Updated dependencies [[`4dba750`](https://github.com/rizom-ai/brains/commit/4dba750e83322faa22aa608c32504c115ea15907)]:
  - @brains/plugins@0.2.0-alpha.365
  - @brains/notifications@0.2.0-alpha.365
  - @brains/contracts@0.2.0-alpha.365
  - @brains/db@0.2.0-alpha.365
  - @brains/utils@0.2.0-alpha.365

## 0.2.0-alpha.364

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.364
  - @brains/contracts@0.2.0-alpha.364
  - @brains/db@0.2.0-alpha.364
  - @brains/utils@0.2.0-alpha.364
  - @brains/plugins@0.2.0-alpha.364

## 0.2.0-alpha.363

### Patch Changes

- [#237](https://github.com/rizom-ai/brains/pull/237) [`6e17546`](https://github.com/rizom-ai/brains/commit/6e17546fd41c2d52ee602c2ac2cb2dc08fc9a5a9) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Explain that brain sign-in uses passkeys rather than passwords, and replace the bare completed-setup error with clear sign-in and administrator-assisted recovery guidance.

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.363
  - @brains/contracts@0.2.0-alpha.363
  - @brains/db@0.2.0-alpha.363
  - @brains/utils@0.2.0-alpha.363
  - @brains/plugins@0.2.0-alpha.363

## 0.2.0-alpha.362

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.362
  - @brains/contracts@0.2.0-alpha.362
  - @brains/db@0.2.0-alpha.362
  - @brains/utils@0.2.0-alpha.362
  - @brains/plugins@0.2.0-alpha.362

## 0.2.0-alpha.361

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.361
  - @brains/contracts@0.2.0-alpha.361
  - @brains/db@0.2.0-alpha.361
  - @brains/utils@0.2.0-alpha.361
  - @brains/plugins@0.2.0-alpha.361

## 0.2.0-alpha.360

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.360
  - @brains/contracts@0.2.0-alpha.360
  - @brains/db@0.2.0-alpha.360
  - @brains/utils@0.2.0-alpha.360
  - @brains/plugins@0.2.0-alpha.360

## 0.2.0-alpha.359

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.359
  - @brains/contracts@0.2.0-alpha.359
  - @brains/db@0.2.0-alpha.359
  - @brains/utils@0.2.0-alpha.359
  - @brains/plugins@0.2.0-alpha.359

## 0.2.0-alpha.358

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.358
  - @brains/contracts@0.2.0-alpha.358
  - @brains/db@0.2.0-alpha.358
  - @brains/utils@0.2.0-alpha.358
  - @brains/plugins@0.2.0-alpha.358

## 0.2.0-alpha.357

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.357
  - @brains/contracts@0.2.0-alpha.357
  - @brains/db@0.2.0-alpha.357
  - @brains/utils@0.2.0-alpha.357
  - @brains/plugins@0.2.0-alpha.357

## 0.2.0-alpha.356

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.356
  - @brains/contracts@0.2.0-alpha.356
  - @brains/db@0.2.0-alpha.356
  - @brains/utils@0.2.0-alpha.356
  - @brains/plugins@0.2.0-alpha.356

## 0.2.0-alpha.355

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.355
  - @brains/contracts@0.2.0-alpha.355
  - @brains/db@0.2.0-alpha.355
  - @brains/utils@0.2.0-alpha.355
  - @brains/plugins@0.2.0-alpha.355

## 0.2.0-alpha.354

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.354
  - @brains/contracts@0.2.0-alpha.354
  - @brains/db@0.2.0-alpha.354
  - @brains/utils@0.2.0-alpha.354
  - @brains/plugins@0.2.0-alpha.354

## 0.2.0-alpha.353

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.353
  - @brains/contracts@0.2.0-alpha.353
  - @brains/db@0.2.0-alpha.353
  - @brains/utils@0.2.0-alpha.353
  - @brains/plugins@0.2.0-alpha.353

## 0.2.0-alpha.352

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.352
  - @brains/contracts@0.2.0-alpha.352
  - @brains/db@0.2.0-alpha.352
  - @brains/utils@0.2.0-alpha.352
  - @brains/plugins@0.2.0-alpha.352

## 0.2.0-alpha.351

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.351
  - @brains/contracts@0.2.0-alpha.351
  - @brains/db@0.2.0-alpha.351
  - @brains/utils@0.2.0-alpha.351
  - @brains/plugins@0.2.0-alpha.351

## 0.2.0-alpha.350

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.350
  - @brains/contracts@0.2.0-alpha.350
  - @brains/db@0.2.0-alpha.350
  - @brains/utils@0.2.0-alpha.350
  - @brains/plugins@0.2.0-alpha.350

## 0.2.0-alpha.349

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.349
  - @brains/contracts@0.2.0-alpha.349
  - @brains/db@0.2.0-alpha.349
  - @brains/utils@0.2.0-alpha.349
  - @brains/plugins@0.2.0-alpha.349

## 0.2.0-alpha.348

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.348
  - @brains/contracts@0.2.0-alpha.348
  - @brains/db@0.2.0-alpha.348
  - @brains/utils@0.2.0-alpha.348
  - @brains/plugins@0.2.0-alpha.348

## 0.2.0-alpha.347

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.347
  - @brains/contracts@0.2.0-alpha.347
  - @brains/db@0.2.0-alpha.347
  - @brains/utils@0.2.0-alpha.347
  - @brains/plugins@0.2.0-alpha.347

## 0.2.0-alpha.346

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.346
  - @brains/contracts@0.2.0-alpha.346
  - @brains/db@0.2.0-alpha.346
  - @brains/utils@0.2.0-alpha.346
  - @brains/plugins@0.2.0-alpha.346

## 0.2.0-alpha.345

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.345
  - @brains/contracts@0.2.0-alpha.345
  - @brains/db@0.2.0-alpha.345
  - @brains/utils@0.2.0-alpha.345
  - @brains/plugins@0.2.0-alpha.345

## 0.2.0-alpha.344

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.344
  - @brains/contracts@0.2.0-alpha.344
  - @brains/db@0.2.0-alpha.344
  - @brains/utils@0.2.0-alpha.344
  - @brains/plugins@0.2.0-alpha.344

## 0.2.0-alpha.343

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.343
  - @brains/contracts@0.2.0-alpha.343
  - @brains/db@0.2.0-alpha.343
  - @brains/utils@0.2.0-alpha.343
  - @brains/plugins@0.2.0-alpha.343

## 0.2.0-alpha.342

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.342
  - @brains/contracts@0.2.0-alpha.342
  - @brains/db@0.2.0-alpha.342
  - @brains/utils@0.2.0-alpha.342
  - @brains/plugins@0.2.0-alpha.342

## 0.2.0-alpha.341

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.341
  - @brains/contracts@0.2.0-alpha.341
  - @brains/db@0.2.0-alpha.341
  - @brains/utils@0.2.0-alpha.341
  - @brains/plugins@0.2.0-alpha.341

## 0.2.0-alpha.340

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.340
  - @brains/contracts@0.2.0-alpha.340
  - @brains/db@0.2.0-alpha.340
  - @brains/utils@0.2.0-alpha.340
  - @brains/plugins@0.2.0-alpha.340

## 0.2.0-alpha.339

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.339
  - @brains/contracts@0.2.0-alpha.339
  - @brains/db@0.2.0-alpha.339
  - @brains/utils@0.2.0-alpha.339
  - @brains/plugins@0.2.0-alpha.339

## 0.2.0-alpha.338

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.338
  - @brains/contracts@0.2.0-alpha.338
  - @brains/db@0.2.0-alpha.338
  - @brains/utils@0.2.0-alpha.338
  - @brains/plugins@0.2.0-alpha.338

## 0.2.0-alpha.337

### Patch Changes

- Updated dependencies [[`a7396a4`](https://github.com/rizom-ai/brains/commit/a7396a4a8896361c8fe4228528e3ff846e5bec56)]:
  - @brains/db@0.2.0-alpha.337
  - @brains/plugins@0.2.0-alpha.337
  - @brains/notifications@0.2.0-alpha.337
  - @brains/contracts@0.2.0-alpha.337
  - @brains/utils@0.2.0-alpha.337

## 0.2.0-alpha.336

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.336
  - @brains/contracts@0.2.0-alpha.336
  - @brains/db@0.2.0-alpha.336
  - @brains/utils@0.2.0-alpha.336
  - @brains/plugins@0.2.0-alpha.336

## 0.2.0-alpha.335

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.335
  - @brains/contracts@0.2.0-alpha.335
  - @brains/db@0.2.0-alpha.335
  - @brains/utils@0.2.0-alpha.335
  - @brains/plugins@0.2.0-alpha.335

## 0.2.0-alpha.334

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.334
  - @brains/contracts@0.2.0-alpha.334
  - @brains/db@0.2.0-alpha.334
  - @brains/utils@0.2.0-alpha.334
  - @brains/plugins@0.2.0-alpha.334

## 0.2.0-alpha.333

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.333
  - @brains/contracts@0.2.0-alpha.333
  - @brains/db@0.2.0-alpha.333
  - @brains/utils@0.2.0-alpha.333
  - @brains/plugins@0.2.0-alpha.333

## 0.2.0-alpha.332

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.332
  - @brains/contracts@0.2.0-alpha.332
  - @brains/db@0.2.0-alpha.332
  - @brains/utils@0.2.0-alpha.332
  - @brains/plugins@0.2.0-alpha.332

## 0.2.0-alpha.331

### Patch Changes

- Updated dependencies [[`62db779`](https://github.com/rizom-ai/brains/commit/62db77946a964aaba655d5fc68b40a13e1e9139d)]:
  - @brains/plugins@0.2.0-alpha.331
  - @brains/notifications@0.2.0-alpha.331
  - @brains/contracts@0.2.0-alpha.331
  - @brains/db@0.2.0-alpha.331
  - @brains/utils@0.2.0-alpha.331

## 0.2.0-alpha.330

### Patch Changes

- Updated dependencies [[`64f112e`](https://github.com/rizom-ai/brains/commit/64f112e170ca39f36764eadfba69421d6fc50bdb)]:
  - @brains/db@0.2.0-alpha.330
  - @brains/plugins@0.2.0-alpha.330
  - @brains/notifications@0.2.0-alpha.330
  - @brains/contracts@0.2.0-alpha.330
  - @brains/utils@0.2.0-alpha.330

## 0.2.0-alpha.329

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.329
  - @brains/contracts@0.2.0-alpha.329
  - @brains/db@0.2.0-alpha.329
  - @brains/utils@0.2.0-alpha.329
  - @brains/plugins@0.2.0-alpha.329

## 0.2.0-alpha.328

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.328
  - @brains/contracts@0.2.0-alpha.328
  - @brains/db@0.2.0-alpha.328
  - @brains/utils@0.2.0-alpha.328
  - @brains/plugins@0.2.0-alpha.328

## 0.2.0-alpha.327

### Patch Changes

- Updated dependencies [[`27fb6be`](https://github.com/rizom-ai/brains/commit/27fb6beee8c2fb4b4c60a95114b8560ac5620cad)]:
  - @brains/plugins@0.2.0-alpha.327
  - @brains/notifications@0.2.0-alpha.327
  - @brains/contracts@0.2.0-alpha.327
  - @brains/db@0.2.0-alpha.327
  - @brains/utils@0.2.0-alpha.327

## 0.2.0-alpha.326

### Patch Changes

- [`d229280`](https://github.com/rizom-ai/brains/commit/d229280a2016bb721559c1ecc2efe74533e1f9d2) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Accept Claude Code and Claude Desktop as OAuth clients. Loopback redirect URIs declared without a port in a client ID metadata document now match any port, per RFC 8252 section 7.3, and grant types the server does not support are dropped from a metadata document instead of rejecting the whole document.

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.326
  - @brains/contracts@0.2.0-alpha.326
  - @brains/db@0.2.0-alpha.326
  - @brains/utils@0.2.0-alpha.326
  - @brains/plugins@0.2.0-alpha.326

## 0.2.0-alpha.325

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.325
  - @brains/contracts@0.2.0-alpha.325
  - @brains/db@0.2.0-alpha.325
  - @brains/utils@0.2.0-alpha.325
  - @brains/plugins@0.2.0-alpha.325

## 0.2.0-alpha.324

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.324
  - @brains/contracts@0.2.0-alpha.324
  - @brains/db@0.2.0-alpha.324
  - @brains/utils@0.2.0-alpha.324
  - @brains/plugins@0.2.0-alpha.324

## 0.2.0-alpha.323

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.323
  - @brains/contracts@0.2.0-alpha.323
  - @brains/db@0.2.0-alpha.323
  - @brains/utils@0.2.0-alpha.323
  - @brains/plugins@0.2.0-alpha.323

## 0.2.0-alpha.322

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.322
  - @brains/contracts@0.2.0-alpha.322
  - @brains/db@0.2.0-alpha.322
  - @brains/utils@0.2.0-alpha.322
  - @brains/plugins@0.2.0-alpha.322

## 0.2.0-alpha.321

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.321
  - @brains/notifications@0.2.0-alpha.321
  - @brains/contracts@0.2.0-alpha.321
  - @brains/db@0.2.0-alpha.321
  - @brains/utils@0.2.0-alpha.321

## 0.2.0-alpha.320

### Patch Changes

- [`657bec2`](https://github.com/rizom-ai/brains/commit/657bec2e521e5feb72b30d817a88939e3eb80372) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Advertise and support OAuth Client ID Metadata Documents for MCP clients, with exact redirect validation, cache-aware and SSRF-hardened document fetching, issuer-bound Dynamic Client Registration credentials, and `application_type` redirect constraints. Keep the deprecated Dynamic Client Registration endpoint available as a compatibility fallback.

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.320
  - @brains/contracts@0.2.0-alpha.320
  - @brains/db@0.2.0-alpha.320
  - @brains/utils@0.2.0-alpha.320
  - @brains/plugins@0.2.0-alpha.320

## 0.2.0-alpha.319

### Patch Changes

- Updated dependencies [[`df1af02`](https://github.com/rizom-ai/brains/commit/df1af02e2e0f0e1c3c7fe0580bde1aa65edbccc7)]:
  - @brains/plugins@0.2.0-alpha.319
  - @brains/notifications@0.2.0-alpha.319
  - @brains/contracts@0.2.0-alpha.319
  - @brains/db@0.2.0-alpha.319
  - @brains/utils@0.2.0-alpha.319

## 0.2.0-alpha.318

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.318
  - @brains/contracts@0.2.0-alpha.318
  - @brains/db@0.2.0-alpha.318
  - @brains/utils@0.2.0-alpha.318
  - @brains/plugins@0.2.0-alpha.318

## 0.2.0-alpha.317

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.317
  - @brains/contracts@0.2.0-alpha.317
  - @brains/db@0.2.0-alpha.317
  - @brains/utils@0.2.0-alpha.317
  - @brains/plugins@0.2.0-alpha.317

## 0.2.0-alpha.316

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.316
  - @brains/contracts@0.2.0-alpha.316
  - @brains/db@0.2.0-alpha.316
  - @brains/utils@0.2.0-alpha.316
  - @brains/plugins@0.2.0-alpha.316

## 0.2.0-alpha.315

### Patch Changes

- Updated dependencies [[`efa711c`](https://github.com/rizom-ai/brains/commit/efa711cfa7a63fc9fac9da586f9e7f749fe53b76)]:
  - @brains/plugins@0.2.0-alpha.315
  - @brains/notifications@0.2.0-alpha.315
  - @brains/contracts@0.2.0-alpha.315
  - @brains/db@0.2.0-alpha.315
  - @brains/utils@0.2.0-alpha.315

## 0.2.0-alpha.314

### Patch Changes

- [`35fe9fc`](https://github.com/rizom-ai/brains/commit/35fe9fc25b6ff3182d6f39f8725787d2f73777ea) Thanks [@yeehaa123](https://github.com/yeehaa123)! - One revoke query in the session store, and a camelCase session record.

  Five revoke methods each wrote out the same
  `update().set({revokedAt}).where(and(...)).returning()` body, differing only in
  the predicate; they now share one helper, making the difference between the
  confusingly-named "active" and plain variants visible as a single
  `gt(expiresAt, …)` predicate. `AuthSessionRecord` also drops its legacy
  snake_case row shape (`token_hash`, `created_at`, `expires_at`) and the
  `token_hash` twin of `id` — consumers already read `id` and `subject`, and the
  mapped fields are camelCase like every other record in the package.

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

- [`fd2855e`](https://github.com/rizom-ai/brains/commit/fd2855ea09d880ebf4268ce6f9a53d4cb9289c07) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Declare the drizzle column-annotation aliases once, in `@brains/db`.

  `isolatedDeclarations` makes exported tables carry explicit column types, and
  five packages had each hand-written the same sixteen-key `SQLiteColumn` config
  literal per column kind — ~420 lines of identical type machinery across seven
  schema files, drifting on which axes they exposed. The literals now live once in
  `@brains/db` (`SqliteTextColumn`, `SqliteIntegerColumn`, `SqliteJsonColumn`,
  `SqliteBooleanColumn`, `SqliteTable`) with every axis the schemas vary on as a
  parameter; schema files keep one-line local aliases that bind their table name.

- Updated dependencies [[`9bd1925`](https://github.com/rizom-ai/brains/commit/9bd192562923351e62909c7a0662eeeb46453303), [`ae06107`](https://github.com/rizom-ai/brains/commit/ae06107694a825378e23183c26261c91166edfdf), [`d339319`](https://github.com/rizom-ai/brains/commit/d339319dabea7f856b69c829e46d3937254880d3), [`ae06107`](https://github.com/rizom-ai/brains/commit/ae06107694a825378e23183c26261c91166edfdf), [`ae06107`](https://github.com/rizom-ai/brains/commit/ae06107694a825378e23183c26261c91166edfdf), [`17507e8`](https://github.com/rizom-ai/brains/commit/17507e806efc5fde1c30496700de74b53575d350), [`fd2855e`](https://github.com/rizom-ai/brains/commit/fd2855ea09d880ebf4268ce6f9a53d4cb9289c07), [`497fbc0`](https://github.com/rizom-ai/brains/commit/497fbc0f6d672e23afd5263a519c4e73a740c2c5)]:
  - @brains/contracts@0.2.0-alpha.314
  - @brains/plugins@0.2.0-alpha.314
  - @brains/notifications@0.2.0-alpha.314
  - @brains/db@0.2.0-alpha.314
  - @brains/utils@0.2.0-alpha.314

## 0.2.0-alpha.313

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.313
  - @brains/contracts@0.2.0-alpha.313
  - @brains/notification-contracts@0.2.0-alpha.313
  - @brains/utils@0.2.0-alpha.313
  - @brains/plugins@0.2.0-alpha.313

## 0.2.0-alpha.312

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.312
  - @brains/contracts@0.2.0-alpha.312
  - @brains/notification-contracts@0.2.0-alpha.312
  - @brains/utils@0.2.0-alpha.312
  - @brains/plugins@0.2.0-alpha.312

## 0.2.0-alpha.311

### Patch Changes

- Updated dependencies [[`0b4d2bc`](https://github.com/rizom-ai/brains/commit/0b4d2bca39b83d60183c0040f63f4bb9c2f9d029)]:
  - @brains/utils@0.2.0-alpha.311
  - @brains/notifications@0.2.0-alpha.311
  - @brains/contracts@0.2.0-alpha.311
  - @brains/notification-contracts@0.2.0-alpha.311
  - @brains/plugins@0.2.0-alpha.311

## 0.2.0-alpha.310

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.310
  - @brains/contracts@0.2.0-alpha.310
  - @brains/notification-contracts@0.2.0-alpha.310
  - @brains/utils@0.2.0-alpha.310
  - @brains/plugins@0.2.0-alpha.310

## 0.2.0-alpha.309

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.309
  - @brains/contracts@0.2.0-alpha.309
  - @brains/notification-contracts@0.2.0-alpha.309
  - @brains/utils@0.2.0-alpha.309
  - @brains/plugins@0.2.0-alpha.309

## 0.2.0-alpha.308

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.308
  - @brains/contracts@0.2.0-alpha.308
  - @brains/notification-contracts@0.2.0-alpha.308
  - @brains/utils@0.2.0-alpha.308
  - @brains/plugins@0.2.0-alpha.308

## 0.2.0-alpha.307

### Patch Changes

- Updated dependencies [[`947bd44`](https://github.com/rizom-ai/brains/commit/947bd44edf379b9dfa70732dfd0b98c2655dae38)]:
  - @brains/plugins@0.2.0-alpha.307
  - @brains/notifications@0.2.0-alpha.307
  - @brains/contracts@0.2.0-alpha.307
  - @brains/notification-contracts@0.2.0-alpha.307
  - @brains/utils@0.2.0-alpha.307

## 0.2.0-alpha.306

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.306
  - @brains/contracts@0.2.0-alpha.306
  - @brains/notification-contracts@0.2.0-alpha.306
  - @brains/utils@0.2.0-alpha.306
  - @brains/plugins@0.2.0-alpha.306

## 0.2.0-alpha.305

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.305
  - @brains/notifications@0.2.0-alpha.305
  - @brains/contracts@0.2.0-alpha.305
  - @brains/notification-contracts@0.2.0-alpha.305
  - @brains/utils@0.2.0-alpha.305

## 0.2.0-alpha.304

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.304
  - @brains/contracts@0.2.0-alpha.304
  - @brains/notification-contracts@0.2.0-alpha.304
  - @brains/utils@0.2.0-alpha.304
  - @brains/plugins@0.2.0-alpha.304

## 0.2.0-alpha.303

### Patch Changes

- Updated dependencies [[`5ff2420`](https://github.com/rizom-ai/brains/commit/5ff2420e2173df8b9add5bfc05a91033ddd1d976)]:
  - @brains/plugins@0.2.0-alpha.303
  - @brains/notifications@0.2.0-alpha.303
  - @brains/contracts@0.2.0-alpha.303
  - @brains/notification-contracts@0.2.0-alpha.303
  - @brains/utils@0.2.0-alpha.303

## 0.2.0-alpha.302

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.302
  - @brains/contracts@0.2.0-alpha.302
  - @brains/notification-contracts@0.2.0-alpha.302
  - @brains/utils@0.2.0-alpha.302
  - @brains/plugins@0.2.0-alpha.302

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
  - @brains/notifications@0.2.0-alpha.301
  - @brains/contracts@0.2.0-alpha.301
  - @brains/notification-contracts@0.2.0-alpha.301
  - @brains/utils@0.2.0-alpha.301

## 0.2.0-alpha.300

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.300
  - @brains/contracts@0.2.0-alpha.300
  - @brains/notification-contracts@0.2.0-alpha.300
  - @brains/utils@0.2.0-alpha.300
  - @brains/plugins@0.2.0-alpha.300

## 0.2.0-alpha.299

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.299
  - @brains/contracts@0.2.0-alpha.299
  - @brains/notification-contracts@0.2.0-alpha.299
  - @brains/utils@0.2.0-alpha.299
  - @brains/plugins@0.2.0-alpha.299

## 0.2.0-alpha.298

### Patch Changes

- Updated dependencies [[`9666d4a`](https://github.com/rizom-ai/brains/commit/9666d4af711d4a65ea2f071e757178f2639c6325)]:
  - @brains/plugins@0.2.0-alpha.298
  - @brains/notifications@0.2.0-alpha.298
  - @brains/contracts@0.2.0-alpha.298
  - @brains/notification-contracts@0.2.0-alpha.298
  - @brains/utils@0.2.0-alpha.298

## 0.2.0-alpha.297

### Patch Changes

- Updated dependencies [[`f6d93c7`](https://github.com/rizom-ai/brains/commit/f6d93c7aa49acccd691b049b090a7fdbbe7b6a1a)]:
  - @brains/contracts@0.2.0-alpha.297
  - @brains/plugins@0.2.0-alpha.297
  - @brains/notifications@0.2.0-alpha.297
  - @brains/notification-contracts@0.2.0-alpha.297
  - @brains/utils@0.2.0-alpha.297

## 0.2.0-alpha.296

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.296
  - @brains/contracts@0.2.0-alpha.296
  - @brains/notification-contracts@0.2.0-alpha.296
  - @brains/utils@0.2.0-alpha.296
  - @brains/plugins@0.2.0-alpha.296

## 0.2.0-alpha.295

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.295
  - @brains/notifications@0.2.0-alpha.295
  - @brains/contracts@0.2.0-alpha.295
  - @brains/notification-contracts@0.2.0-alpha.295
  - @brains/utils@0.2.0-alpha.295

## 0.2.0-alpha.294

### Patch Changes

- Updated dependencies [[`995d491`](https://github.com/rizom-ai/brains/commit/995d4910a2d6b10e3524664dd557ce2100d48173)]:
  - @brains/plugins@0.2.0-alpha.294
  - @brains/notifications@0.2.0-alpha.294
  - @brains/contracts@0.2.0-alpha.294
  - @brains/notification-contracts@0.2.0-alpha.294
  - @brains/utils@0.2.0-alpha.294

## 0.2.0-alpha.293

### Patch Changes

- Updated dependencies [[`f25b201`](https://github.com/rizom-ai/brains/commit/f25b2017de7be3a7eb117166ca3458237055137b)]:
  - @brains/plugins@0.2.0-alpha.293
  - @brains/notifications@0.2.0-alpha.293
  - @brains/contracts@0.2.0-alpha.293
  - @brains/notification-contracts@0.2.0-alpha.293
  - @brains/utils@0.2.0-alpha.293

## 0.2.0-alpha.292

### Patch Changes

- Updated dependencies [[`7fc21a2`](https://github.com/rizom-ai/brains/commit/7fc21a277c3e81779c65d9a95809c0d53682406f)]:
  - @brains/plugins@0.2.0-alpha.292
  - @brains/notifications@0.2.0-alpha.292
  - @brains/contracts@0.2.0-alpha.292
  - @brains/notification-contracts@0.2.0-alpha.292
  - @brains/utils@0.2.0-alpha.292

## 0.2.0-alpha.291

### Patch Changes

- Updated dependencies [[`3ed9cfe`](https://github.com/rizom-ai/brains/commit/3ed9cfe0636ee55dac9bf74506d743a6a84eb6f8)]:
  - @brains/plugins@0.2.0-alpha.291
  - @brains/notifications@0.2.0-alpha.291
  - @brains/contracts@0.2.0-alpha.291
  - @brains/notification-contracts@0.2.0-alpha.291
  - @brains/utils@0.2.0-alpha.291

## 0.2.0-alpha.290

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.290
  - @brains/notifications@0.2.0-alpha.290
  - @brains/contracts@0.2.0-alpha.290
  - @brains/notification-contracts@0.2.0-alpha.290
  - @brains/utils@0.2.0-alpha.290

## 0.2.0-alpha.289

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.289
  - @brains/contracts@0.2.0-alpha.289
  - @brains/notification-contracts@0.2.0-alpha.289
  - @brains/utils@0.2.0-alpha.289
  - @brains/plugins@0.2.0-alpha.289

## 0.2.0-alpha.288

### Patch Changes

- Updated dependencies [[`b06bc78`](https://github.com/rizom-ai/brains/commit/b06bc78514aa163b3a86c5c6d62d4500aa7c7e3b)]:
  - @brains/plugins@0.2.0-alpha.288
  - @brains/notifications@0.2.0-alpha.288
  - @brains/contracts@0.2.0-alpha.288
  - @brains/notification-contracts@0.2.0-alpha.288
  - @brains/utils@0.2.0-alpha.288

## 0.2.0-alpha.287

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.287
  - @brains/contracts@0.2.0-alpha.287
  - @brains/notification-contracts@0.2.0-alpha.287
  - @brains/utils@0.2.0-alpha.287
  - @brains/plugins@0.2.0-alpha.287

## 0.2.0-alpha.286

### Patch Changes

- Updated dependencies [[`b7cda6c`](https://github.com/rizom-ai/brains/commit/b7cda6cd64c1a7400b16bf4faacb36d0244c58f9)]:
  - @brains/plugins@0.2.0-alpha.286
  - @brains/notifications@0.2.0-alpha.286
  - @brains/contracts@0.2.0-alpha.286
  - @brains/notification-contracts@0.2.0-alpha.286
  - @brains/utils@0.2.0-alpha.286

## 0.2.0-alpha.285

### Patch Changes

- Updated dependencies [[`c41168e`](https://github.com/rizom-ai/brains/commit/c41168ea6058686541e3bd3abde1699d86687eb0)]:
  - @brains/plugins@0.2.0-alpha.285
  - @brains/notifications@0.2.0-alpha.285
  - @brains/contracts@0.2.0-alpha.285
  - @brains/notification-contracts@0.2.0-alpha.285
  - @brains/utils@0.2.0-alpha.285

## 0.2.0-alpha.284

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.284
  - @brains/contracts@0.2.0-alpha.284
  - @brains/notification-contracts@0.2.0-alpha.284
  - @brains/utils@0.2.0-alpha.284
  - @brains/plugins@0.2.0-alpha.284

## 0.2.0-alpha.283

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.283
  - @brains/contracts@0.2.0-alpha.283
  - @brains/notification-contracts@0.2.0-alpha.283
  - @brains/utils@0.2.0-alpha.283
  - @brains/plugins@0.2.0-alpha.283

## 0.2.0-alpha.282

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.282
  - @brains/contracts@0.2.0-alpha.282
  - @brains/notification-contracts@0.2.0-alpha.282
  - @brains/utils@0.2.0-alpha.282
  - @brains/plugins@0.2.0-alpha.282

## 0.2.0-alpha.281

### Patch Changes

- Updated dependencies [[`c6b44ae`](https://github.com/rizom-ai/brains/commit/c6b44ae420bc0c4c92c2081bfbc320c00987db79)]:
  - @brains/plugins@0.2.0-alpha.281
  - @brains/notifications@0.2.0-alpha.281
  - @brains/contracts@0.2.0-alpha.281
  - @brains/notification-contracts@0.2.0-alpha.281
  - @brains/utils@0.2.0-alpha.281

## 0.2.0-alpha.280

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.280
  - @brains/notifications@0.2.0-alpha.280
  - @brains/contracts@0.2.0-alpha.280
  - @brains/notification-contracts@0.2.0-alpha.280
  - @brains/utils@0.2.0-alpha.280

## 0.2.0-alpha.279

### Patch Changes

- Updated dependencies [[`bd1eb47`](https://github.com/rizom-ai/brains/commit/bd1eb4768ee154570f5ba144f59a145c7f00aa51), [`bd1eb47`](https://github.com/rizom-ai/brains/commit/bd1eb4768ee154570f5ba144f59a145c7f00aa51), [`d0211d9`](https://github.com/rizom-ai/brains/commit/d0211d97253360ead7cfdeb957650e7ff8369afc)]:
  - @brains/notifications@0.2.0-alpha.279
  - @brains/contracts@0.2.0-alpha.279
  - @brains/plugins@0.2.0-alpha.279
  - @brains/notification-contracts@0.2.0-alpha.279
  - @brains/utils@0.2.0-alpha.279

## 0.2.0-alpha.278

### Patch Changes

- Updated dependencies [[`f2d2775`](https://github.com/rizom-ai/brains/commit/f2d2775d61177d5af16e3a839aed6d18de10a511)]:
  - @brains/plugins@0.2.0-alpha.278
  - @brains/notifications@0.2.0-alpha.278
  - @brains/contracts@0.2.0-alpha.278
  - @brains/notification-contracts@0.2.0-alpha.278
  - @brains/utils@0.2.0-alpha.278

## 0.2.0-alpha.277

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.277
  - @brains/contracts@0.2.0-alpha.277
  - @brains/notification-contracts@0.2.0-alpha.277
  - @brains/utils@0.2.0-alpha.277
  - @brains/plugins@0.2.0-alpha.277

## 0.2.0-alpha.276

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.276
  - @brains/contracts@0.2.0-alpha.276
  - @brains/notification-contracts@0.2.0-alpha.276
  - @brains/utils@0.2.0-alpha.276
  - @brains/plugins@0.2.0-alpha.276

## 0.2.0-alpha.275

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.275
  - @brains/contracts@0.2.0-alpha.275
  - @brains/notification-contracts@0.2.0-alpha.275
  - @brains/utils@0.2.0-alpha.275
  - @brains/plugins@0.2.0-alpha.275

## 0.2.0-alpha.274

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.274
  - @brains/contracts@0.2.0-alpha.274
  - @brains/notification-contracts@0.2.0-alpha.274
  - @brains/utils@0.2.0-alpha.274
  - @brains/plugins@0.2.0-alpha.274

## 0.2.0-alpha.273

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.273
  - @brains/contracts@0.2.0-alpha.273
  - @brains/notification-contracts@0.2.0-alpha.273
  - @brains/utils@0.2.0-alpha.273
  - @brains/plugins@0.2.0-alpha.273

## 0.2.0-alpha.272

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.272
  - @brains/contracts@0.2.0-alpha.272
  - @brains/notification-contracts@0.2.0-alpha.272
  - @brains/utils@0.2.0-alpha.272
  - @brains/plugins@0.2.0-alpha.272

## 0.2.0-alpha.271

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.271
  - @brains/contracts@0.2.0-alpha.271
  - @brains/notification-contracts@0.2.0-alpha.271
  - @brains/utils@0.2.0-alpha.271
  - @brains/plugins@0.2.0-alpha.271

## 0.2.0-alpha.270

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.270
  - @brains/contracts@0.2.0-alpha.270
  - @brains/notification-contracts@0.2.0-alpha.270
  - @brains/utils@0.2.0-alpha.270
  - @brains/plugins@0.2.0-alpha.270

## 0.2.0-alpha.269

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.269
  - @brains/contracts@0.2.0-alpha.269
  - @brains/notification-contracts@0.2.0-alpha.269
  - @brains/utils@0.2.0-alpha.269
  - @brains/plugins@0.2.0-alpha.269

## 0.2.0-alpha.268

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.268
  - @brains/contracts@0.2.0-alpha.268
  - @brains/notification-contracts@0.2.0-alpha.268
  - @brains/utils@0.2.0-alpha.268
  - @brains/plugins@0.2.0-alpha.268

## 0.2.0-alpha.267

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.267
  - @brains/notifications@0.2.0-alpha.267
  - @brains/contracts@0.2.0-alpha.267
  - @brains/notification-contracts@0.2.0-alpha.267
  - @brains/utils@0.2.0-alpha.267

## 0.2.0-alpha.266

### Patch Changes

- Updated dependencies [[`e70ab12`](https://github.com/rizom-ai/brains/commit/e70ab12745c6cf757f685389f4cd6de8991de95f)]:
  - @brains/utils@0.2.0-alpha.266
  - @brains/notifications@0.2.0-alpha.266
  - @brains/contracts@0.2.0-alpha.266
  - @brains/notification-contracts@0.2.0-alpha.266
  - @brains/plugins@0.2.0-alpha.266

## 0.2.0-alpha.265

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.265
  - @brains/contracts@0.2.0-alpha.265
  - @brains/notification-contracts@0.2.0-alpha.265
  - @brains/utils@0.2.0-alpha.265
  - @brains/plugins@0.2.0-alpha.265

## 0.2.0-alpha.264

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.264
  - @brains/notifications@0.2.0-alpha.264
  - @brains/contracts@0.2.0-alpha.264
  - @brains/notification-contracts@0.2.0-alpha.264
  - @brains/utils@0.2.0-alpha.264

## 0.2.0-alpha.263

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.263
  - @brains/notifications@0.2.0-alpha.263
  - @brains/contracts@0.2.0-alpha.263
  - @brains/notification-contracts@0.2.0-alpha.263
  - @brains/utils@0.2.0-alpha.263

## 0.2.0-alpha.262

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.262
  - @brains/notifications@0.2.0-alpha.262
  - @brains/contracts@0.2.0-alpha.262
  - @brains/notification-contracts@0.2.0-alpha.262
  - @brains/utils@0.2.0-alpha.262

## 0.2.0-alpha.261

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.261
  - @brains/notifications@0.2.0-alpha.261
  - @brains/contracts@0.2.0-alpha.261
  - @brains/notification-contracts@0.2.0-alpha.261
  - @brains/utils@0.2.0-alpha.261

## 0.2.0-alpha.260

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.260
  - @brains/contracts@0.2.0-alpha.260
  - @brains/notification-contracts@0.2.0-alpha.260
  - @brains/utils@0.2.0-alpha.260
  - @brains/plugins@0.2.0-alpha.260

## 0.2.0-alpha.259

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.259
  - @brains/contracts@0.2.0-alpha.259
  - @brains/notification-contracts@0.2.0-alpha.259
  - @brains/utils@0.2.0-alpha.259
  - @brains/plugins@0.2.0-alpha.259

## 0.2.0-alpha.258

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.258
  - @brains/contracts@0.2.0-alpha.258
  - @brains/notification-contracts@0.2.0-alpha.258
  - @brains/utils@0.2.0-alpha.258
  - @brains/plugins@0.2.0-alpha.258

## 0.2.0-alpha.257

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.257
  - @brains/contracts@0.2.0-alpha.257
  - @brains/notification-contracts@0.2.0-alpha.257
  - @brains/utils@0.2.0-alpha.257
  - @brains/plugins@0.2.0-alpha.257

## 0.2.0-alpha.256

### Patch Changes

- Updated dependencies [[`b155d93`](https://github.com/rizom-ai/brains/commit/b155d938c240bcc9500c2395f11763ab49a017c9), [`1e45eca`](https://github.com/rizom-ai/brains/commit/1e45ecaaed5351964cbf8a0754a301507b15c298), [`b155d93`](https://github.com/rizom-ai/brains/commit/b155d938c240bcc9500c2395f11763ab49a017c9), [`b155d93`](https://github.com/rizom-ai/brains/commit/b155d938c240bcc9500c2395f11763ab49a017c9)]:
  - @brains/plugins@0.2.0-alpha.256
  - @brains/utils@0.2.0-alpha.256
  - @brains/notifications@0.2.0-alpha.256
  - @brains/contracts@0.2.0-alpha.256
  - @brains/notification-contracts@0.2.0-alpha.256

## 0.2.0-alpha.255

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.255
  - @brains/contracts@0.2.0-alpha.255
  - @brains/notification-contracts@0.2.0-alpha.255
  - @brains/utils@0.2.0-alpha.255
  - @brains/plugins@0.2.0-alpha.255

## 0.2.0-alpha.254

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.254
  - @brains/notifications@0.2.0-alpha.254
  - @brains/contracts@0.2.0-alpha.254
  - @brains/notification-contracts@0.2.0-alpha.254
  - @brains/utils@0.2.0-alpha.254

## 0.2.0-alpha.253

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.253
  - @brains/contracts@0.2.0-alpha.253
  - @brains/notification-contracts@0.2.0-alpha.253
  - @brains/utils@0.2.0-alpha.253
  - @brains/plugins@0.2.0-alpha.253

## 0.2.0-alpha.252

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.252
  - @brains/contracts@0.2.0-alpha.252
  - @brains/notification-contracts@0.2.0-alpha.252
  - @brains/utils@0.2.0-alpha.252
  - @brains/plugins@0.2.0-alpha.252

## 0.2.0-alpha.251

### Patch Changes

- Updated dependencies [[`ca41276`](https://github.com/rizom-ai/brains/commit/ca412762e73ca8391d8a77a6c08b20c63b30848e)]:
  - @brains/plugins@0.2.0-alpha.251
  - @brains/notifications@0.2.0-alpha.251
  - @brains/contracts@0.2.0-alpha.251
  - @brains/notification-contracts@0.2.0-alpha.251
  - @brains/utils@0.2.0-alpha.251

## 0.2.0-alpha.250

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.250
  - @brains/contracts@0.2.0-alpha.250
  - @brains/notification-contracts@0.2.0-alpha.250
  - @brains/utils@0.2.0-alpha.250
  - @brains/plugins@0.2.0-alpha.250

## 0.2.0-alpha.249

### Patch Changes

- Updated dependencies [[`84dca8c`](https://github.com/rizom-ai/brains/commit/84dca8c9ddf83fcf01784f54da479e2229eba09c)]:
  - @brains/contracts@0.2.0-alpha.249
  - @brains/plugins@0.2.0-alpha.249
  - @brains/notifications@0.2.0-alpha.249
  - @brains/notification-contracts@0.2.0-alpha.249
  - @brains/utils@0.2.0-alpha.249

## 0.2.0-alpha.248

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.248
  - @brains/contracts@0.2.0-alpha.248
  - @brains/notification-contracts@0.2.0-alpha.248
  - @brains/utils@0.2.0-alpha.248
  - @brains/plugins@0.2.0-alpha.248

## 0.2.0-alpha.247

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.247
  - @brains/contracts@0.2.0-alpha.247
  - @brains/notification-contracts@0.2.0-alpha.247
  - @brains/utils@0.2.0-alpha.247
  - @brains/plugins@0.2.0-alpha.247

## 0.2.0-alpha.246

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.246
  - @brains/contracts@0.2.0-alpha.246
  - @brains/notification-contracts@0.2.0-alpha.246
  - @brains/utils@0.2.0-alpha.246
  - @brains/plugins@0.2.0-alpha.246

## 0.2.0-alpha.245

### Patch Changes

- [#76](https://github.com/rizom-ai/brains/pull/76) [`e2fa886`](https://github.com/rizom-ai/brains/commit/e2fa886134594d834582c5b55704e893fcb0988a) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add optional IMAP intake to the Email interface. Configured interfaces now connect to a read-only mailbox, parse MIME messages, publish the exported `EMAIL_INBOUND` contract, and persist an acknowledgement-gated, UIDVALIDITY-scoped cursor for at-least-once delivery. Poison messages no longer block later mail. Intake stays live through per-connection IDLE fallback and capped reconnect backoff, including failed initial connections, and enriches known senders through the auth principal registry. Outbound-only setups remain unchanged, and mailbox content, addresses, and credentials stay out of logs.

- Updated dependencies [[`e2fa886`](https://github.com/rizom-ai/brains/commit/e2fa886134594d834582c5b55704e893fcb0988a)]:
  - @brains/contracts@0.2.0-alpha.245
  - @brains/plugins@0.2.0-alpha.245
  - @brains/notifications@0.2.0-alpha.245
  - @brains/notification-contracts@0.2.0-alpha.245
  - @brains/utils@0.2.0-alpha.245

## 0.2.0-alpha.244

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.244
  - @brains/notifications@0.2.0-alpha.244
  - @brains/contracts@0.2.0-alpha.244
  - @brains/notification-contracts@0.2.0-alpha.244
  - @brains/utils@0.2.0-alpha.244

## 0.2.0-alpha.243

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.243
  - @brains/contracts@0.2.0-alpha.243
  - @brains/notification-contracts@0.2.0-alpha.243
  - @brains/utils@0.2.0-alpha.243
  - @brains/plugins@0.2.0-alpha.243

## 0.2.0-alpha.242

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.242
  - @brains/contracts@0.2.0-alpha.242
  - @brains/notification-contracts@0.2.0-alpha.242
  - @brains/utils@0.2.0-alpha.242
  - @brains/plugins@0.2.0-alpha.242

## 0.2.0-alpha.241

### Patch Changes

- Updated dependencies [[`7f5c45f`](https://github.com/rizom-ai/brains/commit/7f5c45f4cac4556fdd2abcb939b48f1a76adbe62), [`7f5c45f`](https://github.com/rizom-ai/brains/commit/7f5c45f4cac4556fdd2abcb939b48f1a76adbe62)]:
  - @brains/contracts@0.2.0-alpha.241
  - @brains/plugins@0.2.0-alpha.241
  - @brains/notifications@0.2.0-alpha.241
  - @brains/notification-contracts@0.2.0-alpha.241
  - @brains/utils@0.2.0-alpha.241

## 0.2.0-alpha.240

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.240
  - @brains/contracts@0.2.0-alpha.240
  - @brains/notification-contracts@0.2.0-alpha.240
  - @brains/utils@0.2.0-alpha.240
  - @brains/plugins@0.2.0-alpha.240

## 0.2.0-alpha.239

### Patch Changes

- [`086d6c0`](https://github.com/rizom-ai/brains/commit/086d6c03bba79846858b942ceffb6c9057ba62eb) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Remove obsolete auth compatibility paths now that released database auth begins with generated Drizzle migrations and file-store sessions are intentionally not imported. Reject the retired browser cookie and `single-operator` subject, remove deprecated identity projections, and fail closed for unreleased pre-Drizzle development databases.

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.239
  - @brains/contracts@0.2.0-alpha.239
  - @brains/notification-contracts@0.2.0-alpha.239
  - @brains/utils@0.2.0-alpha.239
  - @brains/plugins@0.2.0-alpha.239

## 0.2.0-alpha.238

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.238
  - @brains/contracts@0.2.0-alpha.238
  - @brains/notification-contracts@0.2.0-alpha.238
  - @brains/utils@0.2.0-alpha.238
  - @brains/plugins@0.2.0-alpha.238

## 0.2.0-alpha.237

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.237
  - @brains/contracts@0.2.0-alpha.237
  - @brains/notification-contracts@0.2.0-alpha.237
  - @brains/utils@0.2.0-alpha.237
  - @brains/plugins@0.2.0-alpha.237

## 0.2.0-alpha.236

### Patch Changes

- [`a6ca836`](https://github.com/rizom-ai/brains/commit/a6ca836f4cd5abef038584de13944765d7b4843a) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add the app-scoped channel descriptor and delivery-provider registry, registry-driven auth identities and Admin channel presentation, supervised invitation recovery, and explicit audited manual invitation delivery.

- [`4d9a36b`](https://github.com/rizom-ai/brains/commit/4d9a36b618782071c8fe3c685907fbd4767c34da) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Make `brain auth reset-passkeys --yes` atomically clear passkeys, WebAuthn challenges, sessions, authorization codes, refresh tokens, and global setup links from `auth.db` while preserving users, OAuth clients, signing keys, and untouched legacy backup files.

- [`8bd7c18`](https://github.com/rizom-ai/brains/commit/8bd7c18678822bafdb796f20c44db3220a7c1d0f) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add durable idempotent invitation lifecycles, provider-backed email delivery, safe resend/cancellation/expiry handling, and Admin invitation status history.

- Updated dependencies [[`a6ca836`](https://github.com/rizom-ai/brains/commit/a6ca836f4cd5abef038584de13944765d7b4843a), [`8bd7c18`](https://github.com/rizom-ai/brains/commit/8bd7c18678822bafdb796f20c44db3220a7c1d0f), [`9655faf`](https://github.com/rizom-ai/brains/commit/9655faf210917e322ce2bdce0a95adaabd816a8d)]:
  - @brains/plugins@0.2.0-alpha.236
  - @brains/notifications@0.2.0-alpha.236
  - @brains/notification-contracts@0.2.0-alpha.236
  - @brains/contracts@0.2.0-alpha.236
  - @brains/utils@0.2.0-alpha.236

## 0.2.0-alpha.235

### Patch Changes

- Updated dependencies [[`31e732a`](https://github.com/rizom-ai/brains/commit/31e732a79a394a4e385ce7b25015c3daa8bf0afd)]:
  - @brains/contracts@0.2.0-alpha.235
  - @brains/plugins@0.2.0-alpha.235
  - @brains/notifications@0.2.0-alpha.235
  - @brains/notification-contracts@0.2.0-alpha.235
  - @brains/utils@0.2.0-alpha.235

## 0.2.0-alpha.234

### Patch Changes

- [#72](https://github.com/rizom-ai/brains/pull/72) [`afa5cf4`](https://github.com/rizom-ai/brains/commit/afa5cf4cbdf75400b180d4bb89ed46dd4e6097cc) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Allow active Trusted principals to use the first-party CMS with principal-scoped reads, server-derived capabilities, policy-enforced writes, uploads, assists, and workspaces, authenticated actor attribution, and visibility-safe publication views while preserving Admin-only operational boundaries.

- Updated dependencies [[`afa5cf4`](https://github.com/rizom-ai/brains/commit/afa5cf4cbdf75400b180d4bb89ed46dd4e6097cc)]:
  - @brains/plugins@0.2.0-alpha.234
  - @brains/notifications@0.2.0-alpha.234
  - @brains/contracts@0.2.0-alpha.234
  - @brains/notification-contracts@0.2.0-alpha.234
  - @brains/utils@0.2.0-alpha.234

## 0.2.0-alpha.233

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.233
  - @brains/contracts@0.2.0-alpha.233
  - @brains/notification-contracts@0.2.0-alpha.233
  - @brains/utils@0.2.0-alpha.233
  - @brains/plugins@0.2.0-alpha.233

## 0.2.0-alpha.232

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.232
  - @brains/contracts@0.2.0-alpha.232
  - @brains/notification-contracts@0.2.0-alpha.232
  - @brains/utils@0.2.0-alpha.232
  - @brains/plugins@0.2.0-alpha.232

## 0.2.0-alpha.231

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.231
  - @brains/contracts@0.2.0-alpha.231
  - @brains/notification-contracts@0.2.0-alpha.231
  - @brains/utils@0.2.0-alpha.231
  - @brains/plugins@0.2.0-alpha.231

## 0.2.0-alpha.230

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.230
  - @brains/contracts@0.2.0-alpha.230
  - @brains/notification-contracts@0.2.0-alpha.230
  - @brains/utils@0.2.0-alpha.230
  - @brains/plugins@0.2.0-alpha.230

## 0.2.0-alpha.229

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.229
  - @brains/contracts@0.2.0-alpha.229
  - @brains/notification-contracts@0.2.0-alpha.229
  - @brains/utils@0.2.0-alpha.229
  - @brains/plugins@0.2.0-alpha.229

## 0.2.0-alpha.228

### Patch Changes

- [`db6650f`](https://github.com/rizom-ai/brains/commit/db6650f02557ff02d04111a240d0dd2903c0b87b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Fix admin and account mutations behind the TLS-terminating proxy. The same-origin guard now compares the browser Origin against the forwarded origin (x-forwarded-proto/host) instead of the internal http hop, which rejected every deployed POST with 403. Mutation error toasts also stack above the modal layer, so failures inside dialogs are visible instead of silently hidden.

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.228
  - @brains/contracts@0.2.0-alpha.228
  - @brains/notification-contracts@0.2.0-alpha.228
  - @brains/utils@0.2.0-alpha.228
  - @brains/plugins@0.2.0-alpha.228

## 0.2.0-alpha.227

### Minor Changes

- [`f7b3500`](https://github.com/rizom-ai/brains/commit/f7b350042c5bbcd6c5a43016d25e95e35ea3bfed) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Separate Admin authorization from Anchor ownership. Permission roles now use only `admin`, `trusted`, and `public`; a generated auth migration converts historical role rows and persists one person-or-collective brain Anchor. Principals expose `isAnchor` independently, personal Anchors must remain active Admins, collective brains can be run by any active Admin, and last-active-Admin protection stays atomic. Propagate both facets through authenticated and configured A2A, evaluation, chat, Discord, MCP, CLI, web-chat, action, tool, confirmation, and model-instruction contexts.

  Finish the standalone Admin console target model with an Anchor ownership card, Admin/Anchor member facets, profile and optional peer-brain sections, responsive roster/detail layouts, typed Anchor mutations, and a console-local TanStack Query cache with targeted mutation invalidation.

- [`c0ab44b`](https://github.com/rizom-ai/brains/commit/c0ab44b35c481d053fafdf6c802141f365487aa5) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add the auth runtime database foundation, private auth schema, user/identity store, shell dataDir-backed default storage, database-owned signing keys, first-passkey Admin creation, and session/bearer/identity principal resolution APIs. Support an optional authenticated embedded replica backed by a private remote libSQL primary for provider-managed retention and point-in-time recovery. Legacy JSON/JWK stores are left untouched as optional manual backups and are not imported; existing file-store installations re-onboard once.

- [`7d18545`](https://github.com/rizom-ai/brains/commit/7d18545696fc5dd3908107cbeecc9bfdc2f17655) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Declare Anchor profile flavor in brain configuration, project person/team/organization into auth runtime ownership, remove runtime Anchor mutations, and resolve Admin-console names and CMS links from profile entities.

- [`fa8e4eb`](https://github.com/rizom-ai/brains/commit/fa8e4eb3a237aaec54eeeb815f68e792d3a1715b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Persist exact interface grants and Anchor bindings in private auth runtime storage, seed declarations only on first initialization, make connected accounts authoritative, keep the no-login channel allowlist out of the person-centered Admin console, and provide explicit access-only CLI recovery.

- [`5c1bed1`](https://github.com/rizom-ai/brains/commit/5c1bed1134f92701f4ead9b25a6f432cd208ac29) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Introduce stable person subjects for auth users and normalized canonical identity claims with independent assertion and verification evidence. Align auth persistence with generated Drizzle Kit migrations and a release-gated, row-preserving bridge for pre-Drizzle databases. Add access-neutral links between local people and independent external peer brains, including atomic peer-first invitations and existing-account linking, without inherited roles, identity claims, or attribution. Because the former representation model never shipped outside the feature branch, replace it through a clean generated schema correction rather than a historical data-copy transform or permanent dual-read path.

  Replace the unreleased My agents and representation-consent flow with the permanent Overview, Members/People, Invitations, and Audit Admin sections. Show passkeys under Sign-in, verified human-facing email and Discord under Connected channels, and optional external peers as a separate account facet. Keep hosted members without peers profileless, retain CMS ownership of the Anchor profile, omit internal IDs and generic Advanced identity tooling, expose actor-attributed audit events through an Admin-only endpoint and plain-language viewer, and bridge approved directory peers into the Admin invitation flow. Keep the monitoring dashboard free of management UI and expose Admin through route-derived console navigation and the Admin-gated command palette.

  Harden the internet-facing OAuth flow by rejecting suspended-user sessions at both authorization endpoints, returning MCP bearer claims plus the active principal from one JWT verification, requiring client-bound revocation, applying per-caller and runtime-wide bounds to open dynamic registration, and pruning stale unconsented clients at startup and on supervised maintenance. Deprecate ambiguous identity-resolution projection in favor of explicit resolved, denied, or unbound access results; bulk-load the Admin roster without per-user query fan-out; avoid duplicate browser-session resolution in web chat; preserve hash-only setup-delivery dedupe per recipient; centralize legacy imports, private mutation guards, safe error projection, mutation feedback, and persisted SHA-256 encodings; and retain exact private identity reconciliation without exposing canonical provider subjects.

### Patch Changes

- [`219e273`](https://github.com/rizom-ai/brains/commit/219e27392f7322ba3349c8d234e42f537d02aa6e) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Move the authenticated `/account` UI out of auth-service into a dedicated account console plugin. Keep session-derived account APIs in auth-service while giving self-service the shared console shell, climate, route-derived navigation, responsive React UI, and bundled runtime asset.

- [`81d84ef`](https://github.com/rizom-ai/brains/commit/81d84ef5675db3099f2db5ed13e6a4e81d3b7d4f) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add a session-derived `/account` self-service surface for local display names, redacted connected channels, discoverable passkey enrollment and non-last revocation, and own-session revocation. Keep authority mutations Admin-only and audit self-service security changes without storing browser content.

- [`500a6dc`](https://github.com/rizom-ai/brains/commit/500a6dc284a590e1e9bb6af9fa0995332eeb8c58) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Replace ambiguous flattened actor identifiers with a discriminated `ActorRef` model for authenticated users, opaque external identities, agents, and services. Require `ActorRef` through tool execution, MCP routing, AI call options, create interceptors, tool events, and job provenance; remove flattened `userId` and `canonicalId` tool-context fields rather than deprecating them. Jobs retain every requester as `requestedByActor` and project `requestedByUserId` only through the centralized authenticated-user policy. New messages and durable memory use the new model, while legacy persisted actor metadata is normalized at read boundaries.

- [`f9d7705`](https://github.com/rizom-ai/brains/commit/f9d7705a23f89a99332414093903899af0293e96) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Keep the personal Anchor's display name in sync with the CMS Anchor profile. The startup projection writes a resolved profile name onto the Anchor's person and user rows (fallback names never overwrite local names), the account snapshot exposes the owning profile entity, self-service rejects display-name edits for the profile-managed Anchor, and /account shows the name read-only with an Edit-in-CMS link.

- [`500a6dc`](https://github.com/rizom-ai/brains/commit/500a6dc284a590e1e9bb6af9fa0995332eeb8c58) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add the Admin-only People section in the standalone Admin console and migrate browser authentication from legacy operator terminology to role-aware auth sessions. Existing session rows and legacy browser cookies remain compatible through an explicit, release-gated migration window. Legacy dashboard `needsOperator` registration inputs remain accepted and normalize to `needsAttention`.

- [`8176ef0`](https://github.com/rizom-ai/brains/commit/8176ef0c77d77bf753b1d0a8b0464105f713a232) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Keep the default auth database under `./data/auth` instead of the synchronized `brain-data` content tree, preventing directory sync from deleting live passkey and session storage.

- [`b34aaa8`](https://github.com/rizom-ai/brains/commit/b34aaa8abb3dc65baf39c7c887185584e38dec74) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Bind targeted passkey setup links to an Admin-confirmed email or Discord claim. Successful claim now verifies the delivered channel, activates the invited user, consumes the setup token, and records redacted audit provenance while rejecting mismatched, suspended, undelivered, expired, or replayed claims. A targeted setup link also refuses to start while another active account is signed in, preventing invitation setup from replacing an existing Anchor or Admin browser session.

- [`0265d69`](https://github.com/rizom-ai/brains/commit/0265d69c4c69d3331a029ddfe951002c2861d221) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Consolidate the duplicated CMS profile-display-name resolver into one fail-closed helper with consistent trimming, and make the passkey verification results discriminated unions so the verified subject is always present — removing an unreachable session-subject fallback. Internal hardening with no change to runtime behavior.

- [`f9d7705`](https://github.com/rizom-ai/brains/commit/f9d7705a23f89a99332414093903899af0293e96) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Show retained verified contact details to the account owner and authorized Admins while keeping cross-person access behind the Admin API.

- [`85d2336`](https://github.com/rizom-ai/brains/commit/85d23364f686a176fff606c0ff90907c2f9b3cb3) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Supervise OAuth client maintenance so shutdown drains an admitted prune before closing the auth runtime database.

- Updated dependencies [[`500a6dc`](https://github.com/rizom-ai/brains/commit/500a6dc284a590e1e9bb6af9fa0995332eeb8c58), [`f7b3500`](https://github.com/rizom-ai/brains/commit/f7b350042c5bbcd6c5a43016d25e95e35ea3bfed), [`fa8e4eb`](https://github.com/rizom-ai/brains/commit/fa8e4eb3a237aaec54eeeb815f68e792d3a1715b), [`5c1bed1`](https://github.com/rizom-ai/brains/commit/5c1bed1134f92701f4ead9b25a6f432cd208ac29), [`20ac901`](https://github.com/rizom-ai/brains/commit/20ac901e319ef62b38bb291de8d026b9d8ae51d7)]:
  - @brains/contracts@0.2.0-alpha.227
  - @brains/plugins@0.2.0-alpha.227
  - @brains/utils@0.2.0-alpha.227
  - @brains/notifications@0.2.0-alpha.227
  - @brains/notification-contracts@0.2.0-alpha.227

## 0.2.0-alpha.226

### Patch Changes

- Updated dependencies []:
  - @brains/notification-contracts@0.2.0-alpha.226
  - @brains/utils@0.2.0-alpha.226
  - @brains/plugins@0.2.0-alpha.226

## 0.2.0-alpha.225

### Patch Changes

- Updated dependencies [[`b0001fb`](https://github.com/rizom-ai/brains/commit/b0001fb102c030855586d92c4abef67004ae7987)]:
  - @brains/plugins@0.2.0-alpha.225
  - @brains/notification-contracts@0.2.0-alpha.225
  - @brains/utils@0.2.0-alpha.225

## 0.2.0-alpha.224

### Patch Changes

- Updated dependencies [[`b7c5df6`](https://github.com/rizom-ai/brains/commit/b7c5df61ebe0aa44f6b786695f16daa7ee151e61)]:
  - @brains/utils@0.2.0-alpha.224
  - @brains/notification-contracts@0.2.0-alpha.224
  - @brains/plugins@0.2.0-alpha.224

## 0.2.0-alpha.223

### Patch Changes

- Updated dependencies []:
  - @brains/notification-contracts@0.2.0-alpha.223
  - @brains/utils@0.2.0-alpha.223
  - @brains/plugins@0.2.0-alpha.223

## 0.2.0-alpha.222

### Patch Changes

- Updated dependencies [[`4943d79`](https://github.com/rizom-ai/brains/commit/4943d79ecf4abefd4cf79a38a526e203ea32064a)]:
  - @brains/plugins@0.2.0-alpha.222
  - @brains/notification-contracts@0.2.0-alpha.222
  - @brains/utils@0.2.0-alpha.222

## 0.2.0-alpha.221

### Patch Changes

- Updated dependencies []:
  - @brains/notification-contracts@0.2.0-alpha.221
  - @brains/utils@0.2.0-alpha.221
  - @brains/plugins@0.2.0-alpha.221

## 0.2.0-alpha.220

### Patch Changes

- Updated dependencies []:
  - @brains/notification-contracts@0.2.0-alpha.220
  - @brains/utils@0.2.0-alpha.220
  - @brains/plugins@0.2.0-alpha.220

## 0.2.0-alpha.219

### Patch Changes

- Updated dependencies []:
  - @brains/notification-contracts@0.2.0-alpha.219
  - @brains/utils@0.2.0-alpha.219
  - @brains/plugins@0.2.0-alpha.219

## 0.2.0-alpha.218

### Patch Changes

- Updated dependencies []:
  - @brains/notification-contracts@0.2.0-alpha.218
  - @brains/utils@0.2.0-alpha.218
  - @brains/plugins@0.2.0-alpha.218

## 0.2.0-alpha.217

### Patch Changes

- Updated dependencies [[`b737ed9`](https://github.com/rizom-ai/brains/commit/b737ed9b37f0cd38b0e5387e2fb3795ca5eeec04)]:
  - @brains/plugins@0.2.0-alpha.217
  - @brains/notification-contracts@0.2.0-alpha.217
  - @brains/utils@0.2.0-alpha.217

## 0.2.0-alpha.216

### Patch Changes

- Updated dependencies []:
  - @brains/notification-contracts@0.2.0-alpha.216
  - @brains/utils@0.2.0-alpha.216
  - @brains/plugins@0.2.0-alpha.216

## 0.2.0-alpha.215

### Patch Changes

- Updated dependencies []:
  - @brains/notification-contracts@0.2.0-alpha.215
  - @brains/utils@0.2.0-alpha.215
  - @brains/plugins@0.2.0-alpha.215

## 0.2.0-alpha.214

### Patch Changes

- Updated dependencies []:
  - @brains/notification-contracts@0.2.0-alpha.214
  - @brains/utils@0.2.0-alpha.214
  - @brains/plugins@0.2.0-alpha.214

## 0.2.0-alpha.213

### Patch Changes

- Updated dependencies []:
  - @brains/notification-contracts@0.2.0-alpha.213
  - @brains/utils@0.2.0-alpha.213
  - @brains/plugins@0.2.0-alpha.213

## 0.2.0-alpha.212

### Patch Changes

- Updated dependencies []:
  - @brains/notification-contracts@0.2.0-alpha.212
  - @brains/utils@0.2.0-alpha.212
  - @brains/plugins@0.2.0-alpha.212

## 0.2.0-alpha.211

### Patch Changes

- Updated dependencies []:
  - @brains/notification-contracts@0.2.0-alpha.211
  - @brains/utils@0.2.0-alpha.211
  - @brains/plugins@0.2.0-alpha.211

## 0.2.0-alpha.210

### Patch Changes

- Updated dependencies []:
  - @brains/notification-contracts@0.2.0-alpha.210
  - @brains/utils@0.2.0-alpha.210
  - @brains/plugins@0.2.0-alpha.210

## 0.2.0-alpha.209

### Patch Changes

- Updated dependencies []:
  - @brains/notification-contracts@0.2.0-alpha.209
  - @brains/utils@0.2.0-alpha.209
  - @brains/plugins@0.2.0-alpha.209

## 0.2.0-alpha.208

### Patch Changes

- Updated dependencies []:
  - @brains/notification-contracts@0.2.0-alpha.208
  - @brains/utils@0.2.0-alpha.208
  - @brains/plugins@0.2.0-alpha.208

## 0.2.0-alpha.207

### Patch Changes

- Updated dependencies []:
  - @brains/notification-contracts@0.2.0-alpha.207
  - @brains/utils@0.2.0-alpha.207
  - @brains/plugins@0.2.0-alpha.207

## 0.2.0-alpha.206

### Patch Changes

- Updated dependencies []:
  - @brains/notification-contracts@0.2.0-alpha.206
  - @brains/utils@0.2.0-alpha.206
  - @brains/plugins@0.2.0-alpha.206

## 0.2.0-alpha.205

### Patch Changes

- Updated dependencies []:
  - @brains/notification-contracts@0.2.0-alpha.205
  - @brains/utils@0.2.0-alpha.205
  - @brains/plugins@0.2.0-alpha.205

## 0.2.0-alpha.204

### Patch Changes

- Updated dependencies [[`998a786`](https://github.com/rizom-ai/brains/commit/998a78694a06c7796fefcca09e258cc90eb62ce9)]:
  - @brains/plugins@0.2.0-alpha.204
  - @brains/notification-contracts@0.2.0-alpha.204
  - @brains/utils@0.2.0-alpha.204

## 0.2.0-alpha.203

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.203
  - @brains/notification-contracts@0.2.0-alpha.203
  - @brains/utils@0.2.0-alpha.203

## 0.2.0-alpha.202

### Patch Changes

- Updated dependencies []:
  - @brains/notification-contracts@0.2.0-alpha.202
  - @brains/utils@0.2.0-alpha.202
  - @brains/plugins@0.2.0-alpha.202

## 0.2.0-alpha.201

### Patch Changes

- Updated dependencies []:
  - @brains/notification-contracts@0.2.0-alpha.201
  - @brains/utils@0.2.0-alpha.201
  - @brains/plugins@0.2.0-alpha.201

## 0.2.0-alpha.200

### Patch Changes

- Updated dependencies []:
  - @brains/notification-contracts@0.2.0-alpha.200
  - @brains/utils@0.2.0-alpha.200
  - @brains/plugins@0.2.0-alpha.200

## 0.2.0-alpha.199

### Patch Changes

- Updated dependencies []:
  - @brains/notification-contracts@0.2.0-alpha.199
  - @brains/utils@0.2.0-alpha.199
  - @brains/plugins@0.2.0-alpha.199

## 0.2.0-alpha.198

### Patch Changes

- Updated dependencies []:
  - @brains/notification-contracts@0.2.0-alpha.198
  - @brains/utils@0.2.0-alpha.198
  - @brains/plugins@0.2.0-alpha.198

## 0.2.0-alpha.197

### Patch Changes

- Updated dependencies []:
  - @brains/notification-contracts@0.2.0-alpha.197
  - @brains/utils@0.2.0-alpha.197
  - @brains/plugins@0.2.0-alpha.197

## 0.2.0-alpha.196

### Patch Changes

- Updated dependencies []:
  - @brains/notification-contracts@0.2.0-alpha.196
  - @brains/utils@0.2.0-alpha.196
  - @brains/plugins@0.2.0-alpha.196

## 0.2.0-alpha.195

### Patch Changes

- Updated dependencies [[`1ece871`](https://github.com/rizom-ai/brains/commit/1ece871c78c950ff91033cb62e34fe89987cfd2c)]:
  - @brains/plugins@0.2.0-alpha.195
  - @brains/notification-contracts@0.2.0-alpha.195
  - @brains/utils@0.2.0-alpha.195

## 0.2.0-alpha.194

### Patch Changes

- Updated dependencies []:
  - @brains/notification-contracts@0.2.0-alpha.194
  - @brains/utils@0.2.0-alpha.194
  - @brains/plugins@0.2.0-alpha.194

## 0.2.0-alpha.193

### Patch Changes

- Updated dependencies []:
  - @brains/notification-contracts@0.2.0-alpha.193
  - @brains/utils@0.2.0-alpha.193
  - @brains/plugins@0.2.0-alpha.193

## 0.2.0-alpha.192

### Patch Changes

- Updated dependencies []:
  - @brains/notification-contracts@0.2.0-alpha.192
  - @brains/utils@0.2.0-alpha.192
  - @brains/plugins@0.2.0-alpha.192

## 0.2.0-alpha.191

### Patch Changes

- Updated dependencies []:
  - @brains/notification-contracts@0.2.0-alpha.191
  - @brains/utils@0.2.0-alpha.191
  - @brains/plugins@0.2.0-alpha.191

## 0.2.0-alpha.190

### Patch Changes

- Updated dependencies []:
  - @brains/notification-contracts@0.2.0-alpha.190
  - @brains/utils@0.2.0-alpha.190
  - @brains/plugins@0.2.0-alpha.190

## 0.2.0-alpha.189

### Patch Changes

- Updated dependencies [[`5294aec`](https://github.com/rizom-ai/brains/commit/5294aec7eab3b98ddfa68fc3aadc4b966355740e)]:
  - @brains/plugins@0.2.0-alpha.189
  - @brains/notification-contracts@0.2.0-alpha.189
  - @brains/utils@0.2.0-alpha.189

## 0.2.0-alpha.188

### Patch Changes

- Updated dependencies []:
  - @brains/notification-contracts@0.2.0-alpha.188
  - @brains/utils@0.2.0-alpha.188
  - @brains/plugins@0.2.0-alpha.188

## 0.2.0-alpha.187

### Patch Changes

- Updated dependencies []:
  - @brains/notification-contracts@0.2.0-alpha.187
  - @brains/utils@0.2.0-alpha.187
  - @brains/plugins@0.2.0-alpha.187

## 0.2.0-alpha.186

### Patch Changes

- Updated dependencies [[`45c57a1`](https://github.com/rizom-ai/brains/commit/45c57a1330e11fb79ea376a82924c9f02e4a84d4), [`143788b`](https://github.com/rizom-ai/brains/commit/143788beb9544649f3d1bac16bcea605c36cd94a)]:
  - @brains/plugins@0.2.0-alpha.186
  - @brains/notification-contracts@0.2.0-alpha.186
  - @brains/utils@0.2.0-alpha.186

## 0.2.0-alpha.185

### Patch Changes

- Updated dependencies []:
  - @brains/notification-contracts@0.2.0-alpha.185
  - @brains/utils@0.2.0-alpha.185
  - @brains/plugins@0.2.0-alpha.185

## 0.2.0-alpha.184

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.184
  - @brains/notification-contracts@0.2.0-alpha.184
  - @brains/utils@0.2.0-alpha.184

## 0.2.0-alpha.183

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.183
  - @brains/notification-contracts@0.2.0-alpha.183
  - @brains/utils@0.2.0-alpha.183

## 0.2.0-alpha.182

### Patch Changes

- Updated dependencies []:
  - @brains/notification-contracts@0.2.0-alpha.182
  - @brains/utils@0.2.0-alpha.182
  - @brains/plugins@0.2.0-alpha.182

## 0.2.0-alpha.181

### Patch Changes

- Updated dependencies []:
  - @brains/notification-contracts@0.2.0-alpha.181
  - @brains/utils@0.2.0-alpha.181
  - @brains/plugins@0.2.0-alpha.181

## 0.2.0-alpha.180

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.180
  - @brains/notification-contracts@0.2.0-alpha.180
  - @brains/utils@0.2.0-alpha.180

## 0.2.0-alpha.179

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.179
  - @brains/notifications@0.2.0-alpha.179
  - @brains/utils@0.2.0-alpha.179

## 0.2.0-alpha.178

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.178
  - @brains/utils@0.2.0-alpha.178
  - @brains/plugins@0.2.0-alpha.178

## 0.2.0-alpha.177

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.177
  - @brains/utils@0.2.0-alpha.177
  - @brains/plugins@0.2.0-alpha.177

## 0.2.0-alpha.176

### Patch Changes

- Updated dependencies [[`de494c9`](https://github.com/rizom-ai/brains/commit/de494c964bef7a85e4f6c88f17577d56fc1bc6fb)]:
  - @brains/plugins@0.2.0-alpha.176
  - @brains/notifications@0.2.0-alpha.176
  - @brains/utils@0.2.0-alpha.176

## 0.2.0-alpha.175

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.175
  - @brains/notifications@0.2.0-alpha.175
  - @brains/utils@0.2.0-alpha.175

## 0.2.0-alpha.174

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.174
  - @brains/notifications@0.2.0-alpha.174
  - @brains/utils@0.2.0-alpha.174

## 0.2.0-alpha.173

### Patch Changes

- Updated dependencies [[`8427031`](https://github.com/rizom-ai/brains/commit/84270311c343964449d96c4cd60e4066daac4aef)]:
  - @brains/plugins@0.2.0-alpha.173
  - @brains/notifications@0.2.0-alpha.173
  - @brains/utils@0.2.0-alpha.173

## 0.2.0-alpha.172

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.172
  - @brains/utils@0.2.0-alpha.172
  - @brains/plugins@0.2.0-alpha.172

## 0.2.0-alpha.171

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.171
  - @brains/utils@0.2.0-alpha.171
  - @brains/plugins@0.2.0-alpha.171

## 0.2.0-alpha.170

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.170
  - @brains/utils@0.2.0-alpha.170
  - @brains/plugins@0.2.0-alpha.170

## 0.2.0-alpha.169

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.169
  - @brains/utils@0.2.0-alpha.169
  - @brains/plugins@0.2.0-alpha.169

## 0.2.0-alpha.168

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.168
  - @brains/utils@0.2.0-alpha.168
  - @brains/plugins@0.2.0-alpha.168

## 0.2.0-alpha.167

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.167
  - @brains/notifications@0.2.0-alpha.167
  - @brains/utils@0.2.0-alpha.167

## 0.2.0-alpha.166

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.166
  - @brains/utils@0.2.0-alpha.166
  - @brains/plugins@0.2.0-alpha.166

## 0.2.0-alpha.165

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.165
  - @brains/notifications@0.2.0-alpha.165
  - @brains/utils@0.2.0-alpha.165

## 0.2.0-alpha.164

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.164
  - @brains/utils@0.2.0-alpha.164
  - @brains/plugins@0.2.0-alpha.164

## 0.2.0-alpha.163

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.163
  - @brains/utils@0.2.0-alpha.163
  - @brains/plugins@0.2.0-alpha.163

## 0.2.0-alpha.162

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.162
  - @brains/utils@0.2.0-alpha.162
  - @brains/plugins@0.2.0-alpha.162

## 0.2.0-alpha.161

### Patch Changes

- Updated dependencies [[`61c6862`](https://github.com/rizom-ai/brains/commit/61c68624c0ae21f9d00d307db02ce5a1439d2765)]:
  - @brains/plugins@0.2.0-alpha.161
  - @brains/notifications@0.2.0-alpha.161
  - @brains/utils@0.2.0-alpha.161

## 0.2.0-alpha.160

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.160
  - @brains/notifications@0.2.0-alpha.160
  - @brains/utils@0.2.0-alpha.160

## 0.2.0-alpha.159

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.159
  - @brains/utils@0.2.0-alpha.159
  - @brains/plugins@0.2.0-alpha.159

## 0.2.0-alpha.158

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.158
  - @brains/utils@0.2.0-alpha.158
  - @brains/plugins@0.2.0-alpha.158

## 0.2.0-alpha.157

### Patch Changes

- [`b13774a`](https://github.com/rizom-ai/brains/commit/b13774afda0ba85356ab07ee29cdd09b19071054) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Operator-review fixes across the console: the climate toggle moves into the shared strip on all three surfaces (replacing the dashboard masthead button and chat's local toggle), the session chip gains a neutral visitor variant and quiet phone treatment, sign-in controls adopt the console button language, and the CMS library groups brain machinery under a System rail section, hides publication chips for types without a publication lifecycle, and repairs the phone type pills and row meta alignment.

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.157
  - @brains/utils@0.2.0-alpha.157
  - @brains/plugins@0.2.0-alpha.157

## 0.2.0-alpha.156

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.156
  - @brains/utils@0.2.0-alpha.156
  - @brains/plugins@0.2.0-alpha.156

## 0.2.0-alpha.155

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.155
  - @brains/notifications@0.2.0-alpha.155
  - @brains/utils@0.2.0-alpha.155

## 0.2.0-alpha.154

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.154
  - @brains/utils@0.2.0-alpha.154
  - @brains/plugins@0.2.0-alpha.154

## 0.2.0-alpha.153

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.153
  - @brains/utils@0.2.0-alpha.153
  - @brains/plugins@0.2.0-alpha.153

## 0.2.0-alpha.152

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.152
  - @brains/utils@0.2.0-alpha.152
  - @brains/plugins@0.2.0-alpha.152

## 0.2.0-alpha.151

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.151
  - @brains/utils@0.2.0-alpha.151
  - @brains/plugins@0.2.0-alpha.151

## 0.2.0-alpha.150

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.150
  - @brains/notifications@0.2.0-alpha.150
  - @brains/utils@0.2.0-alpha.150

## 0.2.0-alpha.149

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.149
  - @brains/utils@0.2.0-alpha.149
  - @brains/plugins@0.2.0-alpha.149

## 0.2.0-alpha.148

### Patch Changes

- Updated dependencies [[`d82b56c`](https://github.com/rizom-ai/brains/commit/d82b56cd9729a7a1d06a1232fea0674d9853da87)]:
  - @brains/plugins@0.2.0-alpha.148
  - @brains/notifications@0.2.0-alpha.148
  - @brains/utils@0.2.0-alpha.148

## 0.2.0-alpha.147

### Patch Changes

- Updated dependencies [[`6d95483`](https://github.com/rizom-ai/brains/commit/6d95483c589c3e77b23c42bf9516c03be8253e1f)]:
  - @brains/plugins@0.2.0-alpha.147
  - @brains/notifications@0.2.0-alpha.147
  - @brains/utils@0.2.0-alpha.147

## 0.2.0-alpha.146

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.146
  - @brains/utils@0.2.0-alpha.146
  - @brains/plugins@0.2.0-alpha.146

## 0.2.0-alpha.145

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.145
  - @brains/utils@0.2.0-alpha.145
  - @brains/plugins@0.2.0-alpha.145

## 0.2.0-alpha.144

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.144
  - @brains/utils@0.2.0-alpha.144
  - @brains/plugins@0.2.0-alpha.144

## 0.2.0-alpha.143

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.143
  - @brains/utils@0.2.0-alpha.143
  - @brains/plugins@0.2.0-alpha.143

## 0.2.0-alpha.142

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.142
  - @brains/notifications@0.2.0-alpha.142
  - @brains/utils@0.2.0-alpha.142

## 0.2.0-alpha.141

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.141
  - @brains/notifications@0.2.0-alpha.141
  - @brains/utils@0.2.0-alpha.141

## 0.2.0-alpha.140

### Patch Changes

- [`070541b`](https://github.com/rizom-ai/brains/commit/070541b535e3977c8fe2d590ae7ad114cee09417) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Codebase review fixes: validate A2A agent card endpoints before posting (SSRF guard); fail entity/embedding DB migration loudly at boot; report entity-not-found on update instead of phantom success; replace fake batch roots with explicit silent jobs; make broadcast dispatch concurrent; atomic JSON stores in auth-service with corrupt-file quarantine; honest buttondown duplicate detection and auto-send failure reporting; honest stock-photo cover status; MCP session idle eviction, dead handler removal, constant-time token compare; Discord typing indicator leak fix; note upload/generation id collision fixes; preserve zod error detail in structured content formatter; fold cms-config into cms plugin; remove dead packages (product-site-content, rizom-ui) and dead exports.

- Updated dependencies [[`070541b`](https://github.com/rizom-ai/brains/commit/070541b535e3977c8fe2d590ae7ad114cee09417), [`a30edc7`](https://github.com/rizom-ai/brains/commit/a30edc7ac66807c66cba2bc94e78206f133710d6), [`cea906c`](https://github.com/rizom-ai/brains/commit/cea906c689d40dee5f06ab949d5289c2660bfd37)]:
  - @brains/plugins@0.2.0-alpha.140
  - @brains/utils@0.2.0-alpha.140
  - @brains/notifications@0.2.0-alpha.140

## 0.2.0-alpha.139

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.139
  - @brains/utils@0.2.0-alpha.139
  - @brains/plugins@0.2.0-alpha.139

## 0.2.0-alpha.138

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.138
  - @brains/utils@0.2.0-alpha.138
  - @brains/plugins@0.2.0-alpha.138

## 0.2.0-alpha.137

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.137
  - @brains/utils@0.2.0-alpha.137
  - @brains/plugins@0.2.0-alpha.137

## 0.2.0-alpha.136

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.136
  - @brains/utils@0.2.0-alpha.136
  - @brains/plugins@0.2.0-alpha.136

## 0.2.0-alpha.135

### Patch Changes

- Updated dependencies [[`37db2bc`](https://github.com/rizom-ai/brains/commit/37db2bc759e606f42efacedd70056e9c2f440a4e)]:
  - @brains/plugins@0.2.0-alpha.135
  - @brains/notifications@0.2.0-alpha.135
  - @brains/utils@0.2.0-alpha.135

## 0.2.0-alpha.134

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.134
  - @brains/utils@0.2.0-alpha.134
  - @brains/plugins@0.2.0-alpha.134

## 0.2.0-alpha.133

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.133
  - @brains/utils@0.2.0-alpha.133
  - @brains/plugins@0.2.0-alpha.133

## 0.2.0-alpha.132

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.132
  - @brains/notifications@0.2.0-alpha.132
  - @brains/utils@0.2.0-alpha.132

## 0.2.0-alpha.131

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.131
  - @brains/notifications@0.2.0-alpha.131
  - @brains/utils@0.2.0-alpha.131

## 0.2.0-alpha.130

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.130
  - @brains/utils@0.2.0-alpha.130
  - @brains/plugins@0.2.0-alpha.130

## 0.2.0-alpha.129

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.129
  - @brains/utils@0.2.0-alpha.129
  - @brains/plugins@0.2.0-alpha.129

## 0.2.0-alpha.128

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.128
  - @brains/utils@0.2.0-alpha.128
  - @brains/plugins@0.2.0-alpha.128

## 0.2.0-alpha.127

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.127
  - @brains/utils@0.2.0-alpha.127
  - @brains/plugins@0.2.0-alpha.127

## 0.2.0-alpha.126

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.126
  - @brains/utils@0.2.0-alpha.126
  - @brains/plugins@0.2.0-alpha.126

## 0.2.0-alpha.125

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.125
  - @brains/notifications@0.2.0-alpha.125
  - @brains/utils@0.2.0-alpha.125

## 0.2.0-alpha.124

### Patch Changes

- Updated dependencies [[`57b025e`](https://github.com/rizom-ai/brains/commit/57b025e2bf9015c3f3e46b91fbdbef766efc3d10)]:
  - @brains/plugins@0.2.0-alpha.124
  - @brains/notifications@0.2.0-alpha.124
  - @brains/utils@0.2.0-alpha.124

## 0.2.0-alpha.123

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.123
  - @brains/notifications@0.2.0-alpha.123
  - @brains/utils@0.2.0-alpha.123

## 0.2.0-alpha.122

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.122
  - @brains/utils@0.2.0-alpha.122
  - @brains/plugins@0.2.0-alpha.122

## 0.2.0-alpha.121

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.121
  - @brains/utils@0.2.0-alpha.121
  - @brains/plugins@0.2.0-alpha.121

## 0.2.0-alpha.120

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.120
  - @brains/utils@0.2.0-alpha.120
  - @brains/plugins@0.2.0-alpha.120

## 0.2.0-alpha.119

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.119
  - @brains/notifications@0.2.0-alpha.119
  - @brains/utils@0.2.0-alpha.119

## 0.2.0-alpha.118

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.118
  - @brains/notifications@0.2.0-alpha.118
  - @brains/utils@0.2.0-alpha.118

## 0.2.0-alpha.117

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.117
  - @brains/utils@0.2.0-alpha.117
  - @brains/plugins@0.2.0-alpha.117

## 0.2.0-alpha.116

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.116
  - @brains/notifications@0.2.0-alpha.116
  - @brains/utils@0.2.0-alpha.116

## 0.2.0-alpha.115

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.115
  - @brains/utils@0.2.0-alpha.115
  - @brains/plugins@0.2.0-alpha.115

## 0.2.0-alpha.114

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.114
  - @brains/utils@0.2.0-alpha.114
  - @brains/plugins@0.2.0-alpha.114

## 0.2.0-alpha.113

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.113
  - @brains/utils@0.2.0-alpha.113
  - @brains/plugins@0.2.0-alpha.113

## 0.2.0-alpha.112

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.112
  - @brains/utils@0.2.0-alpha.112
  - @brains/plugins@0.2.0-alpha.112

## 0.2.0-alpha.111

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.111
  - @brains/utils@0.2.0-alpha.111
  - @brains/plugins@0.2.0-alpha.111

## 0.2.0-alpha.110

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.110
  - @brains/utils@0.2.0-alpha.110
  - @brains/plugins@0.2.0-alpha.110

## 0.2.0-alpha.109

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.109
  - @brains/utils@0.2.0-alpha.109
  - @brains/plugins@0.2.0-alpha.109

## 0.2.0-alpha.108

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.108
  - @brains/utils@0.2.0-alpha.108
  - @brains/plugins@0.2.0-alpha.108

## 0.2.0-alpha.107

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.107
  - @brains/utils@0.2.0-alpha.107
  - @brains/plugins@0.2.0-alpha.107

## 0.2.0-alpha.106

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.106
  - @brains/utils@0.2.0-alpha.106
  - @brains/plugins@0.2.0-alpha.106

## 0.2.0-alpha.105

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.105
  - @brains/utils@0.2.0-alpha.105
  - @brains/plugins@0.2.0-alpha.105

## 0.2.0-alpha.104

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.104
  - @brains/utils@0.2.0-alpha.104
  - @brains/plugins@0.2.0-alpha.104

## 0.2.0-alpha.103

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.103
  - @brains/utils@0.2.0-alpha.103
  - @brains/plugins@0.2.0-alpha.103

## 0.2.0-alpha.102

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.102
  - @brains/utils@0.2.0-alpha.102
  - @brains/plugins@0.2.0-alpha.102

## 0.2.0-alpha.101

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.101
  - @brains/utils@0.2.0-alpha.101
  - @brains/plugins@0.2.0-alpha.101

## 0.2.0-alpha.100

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.100
  - @brains/utils@0.2.0-alpha.100
  - @brains/plugins@0.2.0-alpha.100

## 0.2.0-alpha.99

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.99
  - @brains/utils@0.2.0-alpha.99
  - @brains/plugins@0.2.0-alpha.99

## 0.2.0-alpha.98

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.98
  - @brains/utils@0.2.0-alpha.98
  - @brains/plugins@0.2.0-alpha.98

## 0.2.0-alpha.97

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.97
  - @brains/utils@0.2.0-alpha.97
  - @brains/plugins@0.2.0-alpha.97

## 0.2.0-alpha.96

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.96
  - @brains/utils@0.2.0-alpha.96
  - @brains/plugins@0.2.0-alpha.96

## 0.2.0-alpha.95

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.95
  - @brains/utils@0.2.0-alpha.95
  - @brains/plugins@0.2.0-alpha.95

## 0.2.0-alpha.94

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.94
  - @brains/utils@0.2.0-alpha.94
  - @brains/plugins@0.2.0-alpha.94

## 0.2.0-alpha.93

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.93
  - @brains/utils@0.2.0-alpha.93
  - @brains/plugins@0.2.0-alpha.93

## 0.2.0-alpha.92

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.92
  - @brains/utils@0.2.0-alpha.92
  - @brains/plugins@0.2.0-alpha.92

## 0.2.0-alpha.91

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.91
  - @brains/utils@0.2.0-alpha.91
  - @brains/plugins@0.2.0-alpha.91

## 0.2.0-alpha.90

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.90
  - @brains/utils@0.2.0-alpha.90
  - @brains/plugins@0.2.0-alpha.90

## 0.2.0-alpha.89

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.89
  - @brains/utils@0.2.0-alpha.89
  - @brains/plugins@0.2.0-alpha.89

## 0.2.0-alpha.88

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.88
  - @brains/utils@0.2.0-alpha.88
  - @brains/plugins@0.2.0-alpha.88

## 0.2.0-alpha.87

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.87
  - @brains/utils@0.2.0-alpha.87
  - @brains/plugins@0.2.0-alpha.87

## 0.2.0-alpha.86

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.86
  - @brains/utils@0.2.0-alpha.86
  - @brains/plugins@0.2.0-alpha.86

## 0.2.0-alpha.85

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.85
  - @brains/utils@0.2.0-alpha.85
  - @brains/plugins@0.2.0-alpha.85

## 0.2.0-alpha.84

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.84
  - @brains/utils@0.2.0-alpha.84
  - @brains/plugins@0.2.0-alpha.84

## 0.2.0-alpha.83

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.83
  - @brains/utils@0.2.0-alpha.83
  - @brains/plugins@0.2.0-alpha.83

## 0.2.0-alpha.82

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.82
  - @brains/utils@0.2.0-alpha.82
  - @brains/plugins@0.2.0-alpha.82

## 0.2.0-alpha.81

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.81
  - @brains/utils@0.2.0-alpha.81
  - @brains/plugins@0.2.0-alpha.81

## 0.2.0-alpha.80

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.80
  - @brains/utils@0.2.0-alpha.80
  - @brains/plugins@0.2.0-alpha.80

## 0.2.0-alpha.79

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.79
  - @brains/utils@0.2.0-alpha.79
  - @brains/plugins@0.2.0-alpha.79

## 0.2.0-alpha.78

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.78
  - @brains/utils@0.2.0-alpha.78
  - @brains/plugins@0.2.0-alpha.78

## 0.2.0-alpha.77

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.77
  - @brains/utils@0.2.0-alpha.77
  - @brains/plugins@0.2.0-alpha.77

## 0.2.0-alpha.76

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.76
  - @brains/utils@0.2.0-alpha.76
  - @brains/plugins@0.2.0-alpha.76

## 0.2.0-alpha.75

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.75
  - @brains/utils@0.2.0-alpha.75
  - @brains/plugins@0.2.0-alpha.75

## 0.2.0-alpha.74

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.74
  - @brains/utils@0.2.0-alpha.74
  - @brains/plugins@0.2.0-alpha.74

## 0.2.0-alpha.73

### Patch Changes

- Updated dependencies []:
  - @brains/notifications@0.2.0-alpha.73
  - @brains/utils@0.2.0-alpha.73
  - @brains/plugins@0.2.0-alpha.73

## 0.2.0-alpha.72

### Minor Changes

- [`e7e4205`](https://github.com/rizom-ai/brains/commit/e7e4205282726e6c092841bc4a4c9a6b9d35efdf) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Auth-service can now request passkey setup emails via the notifications router, with persistent dedupe keyed to the active setup token (SHA-256 hashed at rest, 0o600). Rover bundles the setup email delivery plugins by default, and brains-ops renders `setup.delivery: email` configuration for pilot users — including the required `SETUP_EMAIL_API_KEY` and `SETUP_EMAIL_FROM` GitHub Secrets.

### Patch Changes

- Updated dependencies [[`e7e4205`](https://github.com/rizom-ai/brains/commit/e7e4205282726e6c092841bc4a4c9a6b9d35efdf)]:
  - @brains/notifications@0.2.0-alpha.72
  - @brains/utils@0.2.0-alpha.72
  - @brains/plugins@0.2.0-alpha.72

## 0.2.0-alpha.71

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.71
  - @brains/plugins@0.2.0-alpha.71

## 0.2.0-alpha.70

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.70
  - @brains/plugins@0.2.0-alpha.70

## 0.2.0-alpha.69

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.69
  - @brains/plugins@0.2.0-alpha.69

## 0.2.0-alpha.68

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.68
  - @brains/plugins@0.2.0-alpha.68

## 0.2.0-alpha.67

### Patch Changes

- [`ace43f9`](https://github.com/rizom-ai/brains/commit/ace43f9c2c34db1159d6b91ba76411691e596c9f) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Default local development auth issuer URLs to the running localhost origin while preserving explicit and production issuer behavior.

- Updated dependencies [[`ace43f9`](https://github.com/rizom-ai/brains/commit/ace43f9c2c34db1159d6b91ba76411691e596c9f)]:
  - @brains/plugins@0.2.0-alpha.67
  - @brains/utils@0.2.0-alpha.67

## 0.2.0-alpha.66

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.66
  - @brains/plugins@0.2.0-alpha.66

## 0.2.0-alpha.65

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.65
  - @brains/plugins@0.2.0-alpha.65

## 0.2.0-alpha.64

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.64
  - @brains/plugins@0.2.0-alpha.64

## 0.2.0-alpha.63

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.63
  - @brains/plugins@0.2.0-alpha.63

## 0.2.0-alpha.62

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.62
  - @brains/plugins@0.2.0-alpha.62

## 0.2.0-alpha.61

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.61
  - @brains/plugins@0.2.0-alpha.61

## 0.2.0-alpha.60

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.60
  - @brains/plugins@0.2.0-alpha.60

## 0.2.0-alpha.59

### Patch Changes

- [`6eef964`](https://github.com/rizom-ai/brains/commit/6eef964c712f71f30301bbbaedb9b8a019f8ead5) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Improve MCP Inspector OAuth compatibility by allowing browser CORS preflights on OAuth machine endpoints, accepting MCP protocol headers in CORS responses, tolerating loopback redirect URI variations, preserving registered client scopes when authorize requests omit scope, and handling raw WebCrypto ECDSA signatures.

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.59
  - @brains/plugins@0.2.0-alpha.59

## 0.2.0-alpha.58

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.58
  - @brains/plugins@0.2.0-alpha.58

## 0.2.0-alpha.57

### Minor Changes

- [`3a7978b`](https://github.com/rizom-ai/brains/commit/3a7978b1e53e21ddc22046ed3f421df772de4e76) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add an anchor-visible auth-service tool for retrieving the active first-passkey setup URL and cover it with Rover/Relay eval cases.

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.57
  - @brains/plugins@0.2.0-alpha.57

## 0.2.0-alpha.56

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.56
  - @brains/plugins@0.2.0-alpha.56

## 0.2.0-alpha.55

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.55
  - @brains/plugins@0.2.0-alpha.55
