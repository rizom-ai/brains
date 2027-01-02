# @brains/contracts

## 0.2.0-alpha.1360

### Patch Changes

- [#2243](https://github.com/rizom-ai/brains/pull/2243) [`84dc45a`](https://github.com/rizom-ai/brains/commit/84dc45a6e9d3d7c903649a8745cd14e3b35bcf2a) Thanks [@yeehaa123](https://github.com/yeehaa123)! - One id with a stray percent sign, such as `did:web:100%.example`, no longer closes **People** and **Invitations**. An admin could link a brain under such an id, and from then on both pages failed to open, with the button to unlink it. The page now shows the id as it is written, and a new one that cannot be read is refused. The same slip is repaired elsewhere. An entry with an image at such an address opens in Studio again instead of showing "Something went wrong". A book with such a file name can be read. One such link no longer stops the conversion of a brain's links. A reference to an author whose id cannot be read takes the brain from the address of the page. A brain card with such an id is turned down instead of tried again.
- Updated dependencies [[`84dc45a`](https://github.com/rizom-ai/brains/commit/84dc45a6e9d3d7c903649a8745cd14e3b35bcf2a)]:
  - @brains/utils@0.2.0-alpha.1360
  - @brains/assets@0.2.0-alpha.1360

## 0.2.0-alpha.1359

### Patch Changes

- Updated dependencies [[`d0357e4`](https://github.com/rizom-ai/brains/commit/d0357e44b0a4ae6d525e547ca0719bd0ef230a1f)]:
  - @brains/utils@0.2.0-alpha.1359
  - @brains/assets@0.2.0-alpha.1359

## 0.2.0-alpha.1358

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1358
  - @brains/utils@0.2.0-alpha.1358

## 0.2.0-alpha.1357

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1357
  - @brains/utils@0.2.0-alpha.1357

## 0.2.0-alpha.1356

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1356
  - @brains/utils@0.2.0-alpha.1356

## 0.2.0-alpha.1355

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1355
  - @brains/utils@0.2.0-alpha.1355

## 0.2.0-alpha.1354

### Patch Changes

- [#2237](https://github.com/rizom-ai/brains/pull/2237) [`72338be`](https://github.com/rizom-ai/brains/commit/72338bef691707579761359cfc6734948624205f) Thanks [@yeehaa123](https://github.com/yeehaa123)! - **Confirm delivered** stays on an invitation after the brain restarts. When you invite someone by hand and pass the link on yourself, they can register only once you confirm it. A restart or a deploy in between took the button away, and the person was told that the link was not confirmed. The brain now reads the waiting delivery from its database, so the button is there until you use it, cancel the invitation or make a new link.
- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1354
  - @brains/utils@0.2.0-alpha.1354

## 0.2.0-alpha.1353

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1353
  - @brains/utils@0.2.0-alpha.1353

## 0.2.0-alpha.1352

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1352
  - @brains/utils@0.2.0-alpha.1352

## 0.2.0-alpha.1351

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1351
  - @brains/utils@0.2.0-alpha.1351

## 0.2.0-alpha.1350

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1350
  - @brains/utils@0.2.0-alpha.1350

## 0.2.0-alpha.1349

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1349
  - @brains/utils@0.2.0-alpha.1349

## 0.2.0-alpha.1348

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1348
  - @brains/utils@0.2.0-alpha.1348

## 0.2.0-alpha.1347

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1347
  - @brains/utils@0.2.0-alpha.1347

## 0.2.0-alpha.1346

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1346
  - @brains/utils@0.2.0-alpha.1346

## 0.2.0-alpha.1345

### Patch Changes

- Updated dependencies [[`0f62681`](https://github.com/rizom-ai/brains/commit/0f62681098b09a8f371b3fe6dffe70eb7c735926)]:
  - @brains/utils@0.2.0-alpha.1345
  - @brains/assets@0.2.0-alpha.1345

## 0.2.0-alpha.1344

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1344
  - @brains/utils@0.2.0-alpha.1344

## 0.2.0-alpha.1343

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1343
  - @brains/utils@0.2.0-alpha.1343

## 0.2.0-alpha.1342

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1342
  - @brains/utils@0.2.0-alpha.1342

## 0.2.0-alpha.1341

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1341
  - @brains/utils@0.2.0-alpha.1341

## 0.2.0-alpha.1340

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1340
  - @brains/utils@0.2.0-alpha.1340

## 0.2.0-alpha.1339

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1339
  - @brains/utils@0.2.0-alpha.1339

## 0.2.0-alpha.1338

### Patch Changes

- Updated dependencies [[`3c906d3`](https://github.com/rizom-ai/brains/commit/3c906d3552eb6341d9e3a396ee40c56e3d4f5923)]:
  - @brains/utils@0.2.0-alpha.1338
  - @brains/assets@0.2.0-alpha.1338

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
  - @brains/assets@0.2.0-alpha.1337

## 0.2.0-alpha.1336

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1336
  - @brains/utils@0.2.0-alpha.1336

## 0.2.0-alpha.1335

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1335
  - @brains/utils@0.2.0-alpha.1335

## 0.2.0-alpha.1334

### Patch Changes

- [#2203](https://github.com/rizom-ai/brains/pull/2203) [`2fe6fd8`](https://github.com/rizom-ai/brains/commit/2fe6fd8a0ffade0382524023be055b1325f1e768) Thanks [@yeehaa123](https://github.com/yeehaa123)! - With `autoSendOnPublish`, each blog post is mailed once, when it is first published. Before, a post that went back to draft for a correction and was published again was mailed to every subscriber again, and a post published with **Publish now** was not mailed at all.

  The automatic mail is a newsletter entry now, written from the post and sent from the publishing queue. It is on the Publishing board like an issue you write yourself. When the provider refuses it, it is **Failed** with **Retry**. When the provider never answers, it says **May have gone out** and is not sent again until you choose **Send again…**. Before, such a send left only a line in the log.

  A post that was published before this release, or a draft that already has a `publishedAt` date, is not mailed when it is published again. To mail one, write a newsletter from it and publish that.

  Package authors: `publish:completed` is also broadcast after **Publish now**, and has `republished: true` when the entry already had its publication date.

- Updated dependencies [[`6919c88`](https://github.com/rizom-ai/brains/commit/6919c885131914f44b615586d0f0b46f3dfb2cda)]:
  - @brains/utils@0.2.0-alpha.1334
  - @brains/assets@0.2.0-alpha.1334

## 0.2.0-alpha.1333

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1333
  - @brains/utils@0.2.0-alpha.1333

## 0.2.0-alpha.1332

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1332
  - @brains/utils@0.2.0-alpha.1332

## 0.2.0-alpha.1331

### Patch Changes

- Updated dependencies [[`3d0feee`](https://github.com/rizom-ai/brains/commit/3d0feee3ccbf26c2e31f19a5a67a9159676bf253)]:
  - @brains/utils@0.2.0-alpha.1331
  - @brains/assets@0.2.0-alpha.1331

## 0.2.0-alpha.1330

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1330
  - @brains/utils@0.2.0-alpha.1330

## 0.2.0-alpha.1329

### Patch Changes

- [#2192](https://github.com/rizom-ai/brains/pull/2192) [`4d1b89d`](https://github.com/rizom-ai/brains/commit/4d1b89dcc0a89a1088b561afbb20a8554ddb71ba) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A newsletter or social post that may already have gone out is no longer shown as failed with a plain **Retry**. When the provider never answers, or the brain stops before it does, the entry says **May have gone out**. Queueing, retrying and publishing it are refused, also after a restart or an edit of its status. **Send again…** in Studio, or `send-again` in Chat and the CLI, sends it after a confirmation that says it may go out twice. Before that the brain asks Buttondown or Bluesky whether it went out, and sends nothing if it did. Resend and LinkedIn cannot be asked, so check there first.

  Buttondown's answers are read as its API documents them. A newsletter it accepted with a status such as `in_flight`, or without a publish date, was marked failed before, and a retry mailed every subscriber again.

  Mail to an SMTP relay that refuses the connection was treated as possibly delivered and held back for 24 hours. It counts as not sent now, and the next try sends it.

  Package authors: a provider throws `PublishNotSentError` when a publish certainly did not go out; any other error means nobody knows. Add `unconfirmed` to the `status` values of a type that publishes elsewhere, and `findPublished` to a provider that can look up what it sent.

- Updated dependencies [[`4d1b89d`](https://github.com/rizom-ai/brains/commit/4d1b89dcc0a89a1088b561afbb20a8554ddb71ba)]:
  - @brains/utils@0.2.0-alpha.1329
  - @brains/assets@0.2.0-alpha.1329

## 0.2.0-alpha.1328

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1328
  - @brains/utils@0.2.0-alpha.1328

## 0.2.0-alpha.1327

### Patch Changes

- [#2181](https://github.com/rizom-ai/brains/pull/2181) [`90e364f`](https://github.com/rizom-ai/brains/commit/90e364f323e6aecf3e1e1720e57646ad4d92dcb5) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A long title no longer stops a brain's files and Git. A name made from a title is cut to what a file name holds in any script; names of up to 200 bytes stay as they are.

  An entry whose file cannot be written no longer holds back the others, and the Sync page names it. A brain that was stuck on a long name catches up when it starts with this version. An existing entry with a name too long for a file stays in the brain and is listed on the Sync page: copy its text into a new entry, then delete it.

- Updated dependencies [[`90e364f`](https://github.com/rizom-ai/brains/commit/90e364f323e6aecf3e1e1720e57646ad4d92dcb5)]:
  - @brains/utils@0.2.0-alpha.1327
  - @brains/assets@0.2.0-alpha.1327

## 0.2.0-alpha.1326

### Patch Changes

- [#2183](https://github.com/rizom-ai/brains/pull/2183) [`49c0851`](https://github.com/rizom-ai/brains/commit/49c0851032ecbc048f08aa3975628b7d7dedf709) Thanks [@yeehaa123](https://github.com/yeehaa123)! - One visitor can no longer use up the public budget or close a form for everyone. A computer that dropped its cookie before every question was a new visitor each time, and a question it walked away from was charged the full $0.05 cap, so a $10 month was gone in about six minutes and Ask closed for everyone. Everyone behind one internet connection now counts together: at most 20 questions an hour and 60 a day, two at a time, 20 open browser sessions, and 2% of the monthly budget in an hour or 3% in a day. A visitor past that is told that too much came from their network and when to come back, and everyone else is still answered. A question is charged what it cost: one whose visitor leaves is finished and charged as usual, and one that fails is charged for the AI calls it finished. The cap is left for a cost nobody can know. The contact form, quizzes and every other form on the site take at most a quarter of their hourly limit from one network, 25 submissions and 250 page views, where one visitor could use all of it; `intake.admission` in `brain.yaml` still overrides that. A brain behind a proxy that `http.proxy` does not name sees every visitor at the proxy's address. It keeps only the limits for the whole site then, newsletter sign-up included, and says so once in its log and as the warning `shell:visitor-address` in `/health/operate`. The generated deployment, with Cloudflare in front, needs no setting.
- Updated dependencies [[`49c0851`](https://github.com/rizom-ai/brains/commit/49c0851032ecbc048f08aa3975628b7d7dedf709)]:
  - @brains/utils@0.2.0-alpha.1326
  - @brains/assets@0.2.0-alpha.1326

## 0.2.0-alpha.1325

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1325
  - @brains/utils@0.2.0-alpha.1325

## 0.2.0-alpha.1324

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1324
  - @brains/utils@0.2.0-alpha.1324

## 0.2.0-alpha.1323

### Patch Changes

- Updated dependencies [[`01a0985`](https://github.com/rizom-ai/brains/commit/01a0985dcca0b01918c8580e0570ee6055d5594a)]:
  - @brains/utils@0.2.0-alpha.1323
  - @brains/assets@0.2.0-alpha.1323

## 0.2.0-alpha.1322

### Patch Changes

- [#2179](https://github.com/rizom-ai/brains/pull/2179) [`4cacfeb`](https://github.com/rizom-ai/brains/commit/4cacfeb94af485d090f28feb1dd3defc75a1796c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - One long title or name, or one list with more rows than a page has room for, no longer closes a whole Studio page or empties a dashboard widget. The page shows the text shortened, or the first rows with a notice saying how many there are.

  People and Memory list their entries a page at a time. Entries with a long id keep their links. A person's display name can be up to 160 characters, and a longer one is refused where it is set.

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1322
  - @brains/utils@0.2.0-alpha.1322

## 0.2.0-alpha.1321

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1321
  - @brains/utils@0.2.0-alpha.1321

## 0.2.0-alpha.1320

### Patch Changes

- [#2174](https://github.com/rizom-ai/brains/pull/2174) [`82cabaf`](https://github.com/rizom-ai/brains/commit/82cabafa11d9e9f0a01c3d996ec31611e67d7cb3) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Studio shows the full visible count for a collection and lets readers page through its members, newest updates first. Loading and retry messages distinguish a pending or failed lookup from an empty collection.

- [#2174](https://github.com/rizom-ai/brains/pull/2174) [`9985f8d`](https://github.com/rizom-ai/brains/commit/9985f8d4f5610d96407bcda981a32b306a8aead4) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Studio opens Home with less JavaScript. Library, workspace views and the editor load when opened. The browser and the entity service share grouping validation without pulling server dependencies into Studio. A failed panel download offers a reload with a warning about unsaved edits.
- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1320
  - @brains/utils@0.2.0-alpha.1320

## 0.2.0-alpha.1319

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1319
  - @brains/utils@0.2.0-alpha.1319

## 0.2.0-alpha.1318

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1318
  - @brains/utils@0.2.0-alpha.1318

## 0.2.0-alpha.1317

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1317
  - @brains/utils@0.2.0-alpha.1317

## 0.2.0-alpha.1316

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1316
  - @brains/utils@0.2.0-alpha.1316

## 0.2.0-alpha.1315

### Patch Changes

- Updated dependencies [[`b1e3b74`](https://github.com/rizom-ai/brains/commit/b1e3b74a77c1a1de39275dc2bc25e15484f551f6), [`3d41b1b`](https://github.com/rizom-ai/brains/commit/3d41b1bc4e2dfcde946fb50e47779cbd41af63f4)]:
  - @brains/utils@0.2.0-alpha.1315
  - @brains/assets@0.2.0-alpha.1315

## 0.2.0-alpha.1314

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1314
  - @brains/utils@0.2.0-alpha.1314

## 0.2.0-alpha.1313

### Patch Changes

- [#2164](https://github.com/rizom-ai/brains/pull/2164) [`6d7061f`](https://github.com/rizom-ai/brains/commit/6d7061f8be7c784564d94672f662d7e24dd60f9b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Studio's Brain page shows what the brain learned lately and the gaps its assessment sees. Settings shows what needs attention: waiting invitations, pages that report a problem and connections that stopped working. Where nothing is due or waiting to go out, the page offers a way to start. On a phone or tablet the menu opens with what waits for you, and one tap goes there.

  An open note has one name instead of two, titles taken from a text no longer show its Markdown marks, Home's number is the sum of its pages', and Connections, Models and Capabilities start at the left like every other page. Sync says on its page how it stands.

- Updated dependencies [[`6d7061f`](https://github.com/rizom-ai/brains/commit/6d7061f8be7c784564d94672f662d7e24dd60f9b)]:
  - @brains/utils@0.2.0-alpha.1313
  - @brains/assets@0.2.0-alpha.1313

## 0.2.0-alpha.1312

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1312
  - @brains/utils@0.2.0-alpha.1312

## 0.2.0-alpha.1311

### Patch Changes

- [#2160](https://github.com/rizom-ai/brains/pull/2160) [`83d1988`](https://github.com/rizom-ai/brains/commit/83d198857027cb15f0bf7c8dd5bb4e492b35c471) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Your team's rooms can now open in Studio when Element or another Matrix app made the keys to your messages first. Until now Studio only said that the rooms open in that app. The notice now links to Account → Matrix, where you enter the recovery key that app gave you, or start over with new keys if you no longer have it. After starting over, your Matrix app asks you to confirm it again. Once you do, the older messages it can read open in Studio too.

  After a restart of the brain, the Everyone room is in the list at once instead of after up to a minute.

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1311
  - @brains/utils@0.2.0-alpha.1311

## 0.2.0-alpha.1310

### Patch Changes

- [#2159](https://github.com/rizom-ai/brains/pull/2159) [`4883bd5`](https://github.com/rizom-ai/brains/commit/4883bd52b121bbce395a25c53772196e601fe549) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Studio's menu has seven sections: Home, Work, Library, Publishing, Chat, Brain and Settings. Every page has one place and one name, the same in the menu, in the path at the top and in search. A section's name opens its own page: Work shows what is due and what moved, Library the newest entries, Publishing what is on its way out and what went out. The arrow beside a name lists the section's pages without leaving where you are.

  Pages about one thing are now tabs of one page, such as Identity. A page's settings are behind ••• beside the path. On a phone, ☰ opens the same menu. Projects can also be seen as a board, and the publishing queue as a board or a calendar. Administration is now called People, Content sync is Sync, Publishing is Queue and History is Activity. Decisions and newsletters are listed by their title everywhere instead of their file name.

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1310
  - @brains/utils@0.2.0-alpha.1310

## 0.2.0-alpha.1309

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1309
  - @brains/utils@0.2.0-alpha.1309

## 0.2.0-alpha.1308

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1308
  - @brains/utils@0.2.0-alpha.1308

## 0.2.0-alpha.1307

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1307
  - @brains/utils@0.2.0-alpha.1307

## 0.2.0-alpha.1306

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1306
  - @brains/utils@0.2.0-alpha.1306

## 0.2.0-alpha.1305

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1305
  - @brains/utils@0.2.0-alpha.1305

## 0.2.0-alpha.1304

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1304
  - @brains/utils@0.2.0-alpha.1304

## 0.2.0-alpha.1303

### Patch Changes

- [#2148](https://github.com/rizom-ai/brains/pull/2148) [`c712559`](https://github.com/rizom-ai/brains/commit/c7125598aac4b58bbd33fe6da9a620a7ecb16fb1) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Paperstage no longer loses a visitor's work. Their own words, whether typed, brought back after a reload or imported, are kept before anything is written over them, and **Put mine back** returns them however many times that happened. A talk's draft stays in the browser until the talk is there. Going back from a made talk gives an editor that works. A drawing, a redraw, an outline or a tidied deck is waited for through a restart of the server, and is called failed only when the server says so. When the answer to a press was lost, pressing again follows the same drawing or outline, and nothing is paid for twice.

  A published talk stays, whichever way it was published: it no longer goes when the 30 days of an unclaimed talk are over, and taken back to a draft it stays too. **Show in the gallery** publishes the version its owner was shown; a talk edited meanwhile comes back to the Inbox as it is now.

  A file that could not be read because its reader did not load can be tried again, an answer about an earlier file is ignored, and "Keep it as it is" holds when the tidied deck arrives later. A talk that an edit takes out of the gallery always has its to-do in the Inbox. A talk made just after My paperstages was opened is kept with its maker's email. The editor goes on waiting for the mailed drawing link through a lost connection, and five wrong codes are five, also when they are sent at once.

  Someone on the paid waitlist who is on the newsletter already is not mailed another link, and joining while the daily maintenance runs sends one mail. The answer to a join no longer waits for the newsletter, so how long it takes tells nobody whether an address is on it. One part of that maintenance that fails no longer stops the others, and each failure is in the log by itself. The page still closes until a maintenance succeeds.

- Updated dependencies [[`c712559`](https://github.com/rizom-ai/brains/commit/c7125598aac4b58bbd33fe6da9a620a7ecb16fb1)]:
  - @brains/utils@0.2.0-alpha.1303
  - @brains/assets@0.2.0-alpha.1303

## 0.2.0-alpha.1302

### Patch Changes

- [#2135](https://github.com/rizom-ai/brains/pull/2135) [`71cb95b`](https://github.com/rizom-ai/brains/commit/71cb95b9e2ac5a6eccc5fcea46a6cba5fcaed13b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Connect a service in Studio in one step. **Connect** and **Save changes** always checked the account themselves, so the separate **Test connection** and the review after it are gone. The GitHub connection shows that a sync is done without a reload, and no longer names the former repository as the current one after a move.
- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1302
  - @brains/utils@0.2.0-alpha.1302

## 0.2.0-alpha.1301

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1301
  - @brains/utils@0.2.0-alpha.1301

## 0.2.0-alpha.1300

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1300
  - @brains/utils@0.2.0-alpha.1300

## 0.2.0-alpha.1299

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1299
  - @brains/utils@0.2.0-alpha.1299

## 0.2.0-alpha.1298

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1298
  - @brains/utils@0.2.0-alpha.1298

## 0.2.0-alpha.1297

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1297
  - @brains/utils@0.2.0-alpha.1297

## 0.2.0-alpha.1296

### Patch Changes

- [#2128](https://github.com/rizom-ai/brains/pull/2128) [`ac1949a`](https://github.com/rizom-ai/brains/commit/ac1949aa065dd8dd138d0485baf54bc1985b3dea) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Move a brain to another private GitHub repository in Studio, also when `brain.yaml` names one. The new repository gets the content and its history first, and only then the brain leaves the former one, which stays as it is. Disconnecting goes back to the repository in `brain.yaml`. A personal brain's owner chooses freely; a team or an organization needs the operator's list in `ownerGit.repositories`. Set `ownerGit: false` to close this for a brain whose repository other systems write to.
- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1296
  - @brains/utils@0.2.0-alpha.1296

## 0.2.0-alpha.1295

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1295
  - @brains/utils@0.2.0-alpha.1295

## 0.2.0-alpha.1294

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1294
  - @brains/utils@0.2.0-alpha.1294

## 0.2.0-alpha.1293

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1293
  - @brains/utils@0.2.0-alpha.1293

## 0.2.0-alpha.1292

### Patch Changes

- [#2119](https://github.com/rizom-ai/brains/pull/2119) [`1de49c2`](https://github.com/rizom-ai/brains/commit/1de49c221bbcbf3472504c9ac41b0c4e52e04164) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A brain that is killed halfway through a step picks it up without undoing or repeating it.

  - **Channel notices:** a notice that may have reached the channel is looked for there before it is posted again. When the brain cannot tell, for example because it may not read the channel's history, it does not post it twice: the notice waits in the Inbox, where you can post it.
  - **The first setup link:** a link that was mailed just before the brain was killed keeps working, next to the one the next start mails. Using one ends the other.
  - **Moving to a backup volume:** once the brain has started on the new volume, a move that was killed is finished by the next run. Before, the next run went back to the old directories, without what the brain had written since.
  - **Images and documents in Studio:** details that were saved but could not be read back are shown as saved.

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1292
  - @brains/utils@0.2.0-alpha.1292

## 0.2.0-alpha.1291

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1291
  - @brains/utils@0.2.0-alpha.1291

## 0.2.0-alpha.1290

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1290
  - @brains/utils@0.2.0-alpha.1290

## 0.2.0-alpha.1289

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1289
  - @brains/utils@0.2.0-alpha.1289

## 0.2.0-alpha.1288

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1288
  - @brains/utils@0.2.0-alpha.1288

## 0.2.0-alpha.1287

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1287
  - @brains/utils@0.2.0-alpha.1287

## 0.2.0-alpha.1286

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1286
  - @brains/utils@0.2.0-alpha.1286

## 0.2.0-alpha.1285

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1285
  - @brains/utils@0.2.0-alpha.1285

## 0.2.0-alpha.1284

### Patch Changes

- Updated dependencies [[`c501c01`](https://github.com/rizom-ai/brains/commit/c501c01f3e7bed44797a0ea54e23b144a3a2fafb)]:
  - @brains/utils@0.2.0-alpha.1284
  - @brains/assets@0.2.0-alpha.1284

## 0.2.0-alpha.1283

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1283
  - @brains/utils@0.2.0-alpha.1283

## 0.2.0-alpha.1282

### Patch Changes

- [#2102](https://github.com/rizom-ai/brains/pull/2102) [`d3f2822`](https://github.com/rizom-ai/brains/commit/d3f2822882a16960deb769309fd81e555c1fe812) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Private project reviews can prepare a message to a colleague you name, sent only when you choose Send, open an application in Canvas, and offer time-limited source checks with replies and evidence changes in For you.
- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1282
  - @brains/utils@0.2.0-alpha.1282

## 0.2.0-alpha.1281

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1281
  - @brains/utils@0.2.0-alpha.1281

## 0.2.0-alpha.1280

### Patch Changes

- [#2103](https://github.com/rizom-ai/brains/pull/2103) [`dae4710`](https://github.com/rizom-ai/brains/commit/dae47107f43bea8127ea9c5a7cdfe7059edc0d8c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Protect task edits in Chat and comment drafts beside an entry. Recognise retries after a lost comment confirmation and follow live comments without a second initial read. Open feedback at its passage, make commenting accessible on phones and improve highlight contrast. Restore Calendar and writing position, remove revoked Library results and surface assigned tasks and accessible unfinished edits on Home.
- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1280
  - @brains/utils@0.2.0-alpha.1280

## 0.2.0-alpha.1279

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1279
  - @brains/utils@0.2.0-alpha.1279

## 0.2.0-alpha.1278

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1278
  - @brains/utils@0.2.0-alpha.1278

## 0.2.0-alpha.1277

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1277
  - @brains/utils@0.2.0-alpha.1277

## 0.2.0-alpha.1276

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1276
  - @brains/utils@0.2.0-alpha.1276

## 0.2.0-alpha.1275

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1275
  - @brains/utils@0.2.0-alpha.1275

## 0.2.0-alpha.1274

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1274
  - @brains/utils@0.2.0-alpha.1274

## 0.2.0-alpha.1273

### Patch Changes

- [#2074](https://github.com/rizom-ai/brains/pull/2074) [`01914a6`](https://github.com/rizom-ai/brains/commit/01914a6b14396b94c8421a632471cc5c2414d741) Thanks [@yeehaa123](https://github.com/yeehaa123)! - In private Chat and Ask, say “the first one” or “those” about the page beside it: the brain goes by the order you have on screen, and when rows moved in the meantime it names the one it takes you to mean and asks first. The page can change while you talk. Type “Go back” on its own to return to an earlier view without changing records.
- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1273
  - @brains/utils@0.2.0-alpha.1273

## 0.2.0-alpha.1272

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1272
  - @brains/utils@0.2.0-alpha.1272

## 0.2.0-alpha.1271

### Patch Changes

- [#2065](https://github.com/rizom-ai/brains/pull/2065) [`5fab596`](https://github.com/rizom-ai/brains/commit/5fab596504979290360ac4f17f8cc21118beea8a) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A brain that already has the Inbox, Opportunity or Task review, or the onboarding guide, now gets the improved version when it is updated and starts again. A guide you edited stays as you wrote it, and who may see a guide does not change. If someone is partway through a guide, its update waits for a later start.
- Updated dependencies [[`38fb9c8`](https://github.com/rizom-ai/brains/commit/38fb9c871d0f5462c6da10dfaee828c4bce47cb3)]:
  - @brains/utils@0.2.0-alpha.1271
  - @brains/assets@0.2.0-alpha.1271

## 0.2.0-alpha.1270

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1270
  - @brains/utils@0.2.0-alpha.1270

## 0.2.0-alpha.1269

### Patch Changes

- [#2071](https://github.com/rizom-ai/brains/pull/2071) [`2ead0d0`](https://github.com/rizom-ai/brains/commit/2ead0d024242effe14bad40ce68f3263f81f5b20) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Ask to open Opportunities in a private Chat and keep talking in the same conversation. Changing the project or view by hand updates the next question. What you are writing on the page stays when the view changes or a refresh fails. On a phone, choose when to open the page, and return to the conversation or to all of them.
- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1269
  - @brains/utils@0.2.0-alpha.1269

## 0.2.0-alpha.1268

### Patch Changes

- [#2067](https://github.com/rizom-ai/brains/pull/2067) [`1930b86`](https://github.com/rizom-ai/brains/commit/1930b868b0775ad18ef17321408e0c6e026b34d0) Thanks [@yeehaa123](https://github.com/yeehaa123)! - In Studio → Brain → Upkeep → Cleanup, admins can compare an older attachment with a newer copy and confirm the change for one social post draft. Both files stay. Published posts and other references are untouched. If the draft or either file changes, review them again.
- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1268
  - @brains/utils@0.2.0-alpha.1268

## 0.2.0-alpha.1267

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1267
  - @brains/utils@0.2.0-alpha.1267

## 0.2.0-alpha.1266

### Patch Changes

- [#2068](https://github.com/rizom-ai/brains/pull/2068) [`48feaed`](https://github.com/rizom-ai/brains/commit/48feaed2260a46a3cda68e48af26f0d0cb110226) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Studio's Board is now called Tasks, and what stands on it are tasks everywhere: in the menu, on projects, in search, in the Inbox and in the notices the brain posts in a channel. Searching for "board", "kanban" or "cards" still finds the page, and every link to it keeps working. The "Library tools" group is gone from the menu: Tasks, Calendar, Opportunities and Comments are under Home, Memory is with the Library's Insights, and a page a plugin adds is listed with your content under its own name. Chat's Task center is now Background work.
- Updated dependencies [[`48feaed`](https://github.com/rizom-ai/brains/commit/48feaed2260a46a3cda68e48af26f0d0cb110226)]:
  - @brains/utils@0.2.0-alpha.1266
  - @brains/assets@0.2.0-alpha.1266

## 0.2.0-alpha.1265

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1265
  - @brains/utils@0.2.0-alpha.1265

## 0.2.0-alpha.1264

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1264
  - @brains/utils@0.2.0-alpha.1264

## 0.2.0-alpha.1263

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1263
  - @brains/utils@0.2.0-alpha.1263

## 0.2.0-alpha.1262

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1262
  - @brains/utils@0.2.0-alpha.1262

## 0.2.0-alpha.1261

### Patch Changes

- Updated dependencies [[`6337b44`](https://github.com/rizom-ai/brains/commit/6337b441292c78843f4bbf587b24e483fbd5178c)]:
  - @brains/utils@0.2.0-alpha.1261
  - @brains/assets@0.2.0-alpha.1261

## 0.2.0-alpha.1260

### Patch Changes

- [#2040](https://github.com/rizom-ai/brains/pull/2040) [`cfeac43`](https://github.com/rizom-ai/brains/commit/cfeac436d4cf4c4d0f76afa8deccc2a80ddd81c8) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Asking to finish a review now gets a recommendation, even when the request also asks what is still blocking. Before a reply is sent, the brain checks that it delivers the review you asked for. If the recommendation is missing, it writes the reply once more from the records it already read, without using any tools. Questions about progress, pauses and requests for a single fact are answered as before.
- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1260
  - @brains/utils@0.2.0-alpha.1260

## 0.2.0-alpha.1259

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1259
  - @brains/utils@0.2.0-alpha.1259

## 0.2.0-alpha.1258

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1258
  - @brains/utils@0.2.0-alpha.1258

## 0.2.0-alpha.1257

### Patch Changes

- [#2055](https://github.com/rizom-ai/brains/pull/2055) [`243a4e0`](https://github.com/rizom-ai/brains/commit/243a4e0a2648ded52e107c97d03df4512b2b5a13) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Ask in Chat about a filtered Library selection. Use its private views, ask to see the same entries on a calendar and reopen them in Library. Studio rechecks access on each turn. Selection references are account-bound, encrypted and short-lived; they cannot be shared as a team conversation.
- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1257
  - @brains/utils@0.2.0-alpha.1257

## 0.2.0-alpha.1256

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1256
  - @brains/utils@0.2.0-alpha.1256

## 0.2.0-alpha.1255

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1255
  - @brains/utils@0.2.0-alpha.1255

## 0.2.0-alpha.1254

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1254
  - @brains/utils@0.2.0-alpha.1254

## 0.2.0-alpha.1253

### Patch Changes

- [#2050](https://github.com/rizom-ai/brains/pull/2050) [`d841daf`](https://github.com/rizom-ai/brains/commit/d841dafd75d5d2fbb69c5abb770778531a271277) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Ask the brain about a whole page. On the Board, Opportunities and Calendar, **Ask** with nothing open is about everything the page shows, at the filters you chose: "What is stuck here?" It can change several items at once, and one approval names each item and what happens to it. Moving cards and giving them an owner or a date is now one change. Lists in the brain's answers no longer lose their marks at the edge of the panel, an approval you gave is no longer offered again there, and a page opened from a link with a plain colon in its address follows your clicks.

  A plugin's page can take part with `ask: workspaceAskOf(read, (query) => input)` on its Studio workspace.

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1253
  - @brains/utils@0.2.0-alpha.1253

## 0.2.0-alpha.1252

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1252
  - @brains/utils@0.2.0-alpha.1252

## 0.2.0-alpha.1251

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1251
  - @brains/utils@0.2.0-alpha.1251

## 0.2.0-alpha.1250

### Patch Changes

- [#2048](https://github.com/rizom-ai/brains/pull/2048) [`2b6b5e0`](https://github.com/rizom-ai/brains/commit/2b6b5e022d4f2d47862c78a1b19f5dee095f3540) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Tell Ask what to change in an open note, post or any other entry, and the brain changes the text itself, with **Undo**. It works on what you have not saved yet, and leaves the text alone when you changed it meanwhile. Ideas still wait for **Apply**, now replace only the passage they are about, and can be undone too. An event has one page as well: it opens beside the calendar, is edited or cancelled there, and follows when someone else or the brain changes it; the brain changes its title, notes, place, link and repeating directly instead of asking for approval. The Calendar page no longer fails in a month with events on more than 30 days. For plugin authors, a workspace that `opens` an entity type now refreshes when an entry of that type changes, and a month block takes the `chosen` day. In `calendar_list`, each time an event happens is told apart by `occurrence` instead of `id`; `event` is the id a change names.
- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1250
  - @brains/utils@0.2.0-alpha.1250

## 0.2.0-alpha.1249

### Patch Changes

- A Board card and an opportunity each have one page in Studio, shared by you, others and the brain. A link or search result opens it there, beside the list it belongs to, and the page follows when someone else or the brain changes it. Edit its title and text where they stand; if someone changed the text meanwhile, Studio says so and keeps your words. Ask is one button for whatever is open, and the brain moves or rewrites a card or an opportunity itself when you ask. Selecting an opportunity in the agenda opens it instead of the editor, **Start triage** uses the same page, and **Close** brings the overview back. Plugin authors can make a workspace the page of an entity type with `opens`, edit text with an `in-place` form, and open an item beside a page of sections.
- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1249
  - @brains/utils@0.2.0-alpha.1249

## 0.2.0-alpha.1248

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1248
  - @brains/utils@0.2.0-alpha.1248

## 0.2.0-alpha.1247

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1247
  - @brains/utils@0.2.0-alpha.1247

## 0.2.0-alpha.1246

### Patch Changes

- [#2044](https://github.com/rizom-ai/brains/pull/2044) [`1a97837`](https://github.com/rizom-ai/brains/commit/1a97837a0b77c861bd998974f5cbdd6bc3d157c3) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Admins can compare older generated files in Studio → Brain → Operations → Cleanup, confirm removal of selected unused copies and see why other files are kept. Cleanup rechecks each file before removal and leaves draft and published links alone.

  Remove verified empty generation attempts without waiting 30 days, or retry eligible recent Studio refinements after a fresh confirmation. Saved history and submitted work no longer appear in Cleanup.

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1246
  - @brains/utils@0.2.0-alpha.1246

## 0.2.0-alpha.1245

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1245
  - @brains/utils@0.2.0-alpha.1245

## 0.2.0-alpha.1244

### Patch Changes

- Updated dependencies [[`a305067`](https://github.com/rizom-ai/brains/commit/a3050675012185e7a9f93b1a8400903337c80a33)]:
  - @brains/utils@0.2.0-alpha.1244
  - @brains/assets@0.2.0-alpha.1244

## 0.2.0-alpha.1243

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1243
  - @brains/utils@0.2.0-alpha.1243

## 0.2.0-alpha.1242

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1242
  - @brains/utils@0.2.0-alpha.1242

## 0.2.0-alpha.1241

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1241
  - @brains/utils@0.2.0-alpha.1241

## 0.2.0-alpha.1240

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1240
  - @brains/utils@0.2.0-alpha.1240

## 0.2.0-alpha.1239

### Patch Changes

- Updated dependencies [[`cbd4d5a`](https://github.com/rizom-ai/brains/commit/cbd4d5a0952fe53e34b12e1fac46843106495f4f)]:
  - @brains/utils@0.2.0-alpha.1239
  - @brains/assets@0.2.0-alpha.1239

## 0.2.0-alpha.1238

### Patch Changes

- Updated dependencies [[`3d25131`](https://github.com/rizom-ai/brains/commit/3d25131b83074cf4707c304b8d4b7e68870234a3)]:
  - @brains/utils@0.2.0-alpha.1238
  - @brains/assets@0.2.0-alpha.1238

## 0.2.0-alpha.1237

### Patch Changes

- [#2021](https://github.com/rizom-ai/brains/pull/2021) [`a150aa4`](https://github.com/rizom-ai/brains/commit/a150aa4a29a3b76193ad691e29ea8d5b99a8e348) Thanks [@yeehaa123](https://github.com/yeehaa123)! - An entry the brain writes from what another brain shared now stays in this brain. This protection follows what the brain reads and writes; it is not a guarantee about text. It covers an entry created, changed or generated after reading a shared copy, a peer's text or a peer's answer, one written from such an entry, a comment or a lost edit that quotes one, and an answer put into an entry from Studio's Ask panel. A write that only sets a link, a flag or a status marks nothing, so a post keeps its place on the site when its cover is made or it is published. Your own people read it as before; other brains, public pages, feeds, published posts and topics do not get it, whatever its visibility. The entry names the brains it came from in its `fromBrains` header, Studio shows them, and an admin can choose Allow sharing for that entry, which the audit log records. Before a public entry would leave the site for this, the approval says so and names the brains; a direct tool call is refused until it passes `keepHere`. Nothing else takes a public entry off the site: a job, a file saved from a drive or any other write that would is refused, writes nothing and says why. Studio and the Inbox ask an Admin before a lost edit that would is applied, and a FAQ kept here is not merged into a public one that asks the same. A site build warns about a section text it leaves out. The brain's own profile, character and site details cannot be written from another brain's content. A tool result that used such content names the brains, and an outside assistant passes them on as `writtenFrom`, which takes contacts of this brain only and needs an Admin on an entry that is public already. Not covered: text a person types or pastes, an answer the brain repeats after the last read has left the conversation's 50 messages, titles, and what a question to another brain says. Entries written before this update are not marked.
- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1237
  - @brains/utils@0.2.0-alpha.1237

## 0.2.0-alpha.1236

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1236
  - @brains/utils@0.2.0-alpha.1236

## 0.2.0-alpha.1235

### Patch Changes

- [#1999](https://github.com/rizom-ai/brains/pull/1999) [`2897cec`](https://github.com/rizom-ai/brains/commit/2897cec266fa6c849ebbbf5cd258bac26e6cd799) Thanks [@yeehaa123](https://github.com/yeehaa123)! - When the brain fails to answer, the person who asked now reads one plain sentence that it could not answer and that the message can be sent again. Before, Discord, Slack, Matrix and MCP showed the error itself, which could name the model provider's account, and nothing was logged. The full error is now logged once with its conversation. Trusted peer brains no longer receive the text of an unexpected error either. An approved action that breaks off says that it is unknown whether it was done, instead of showing the error, and logs it. Evaluation reports still name the real error.
- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1235
  - @brains/utils@0.2.0-alpha.1235

## 0.2.0-alpha.1234

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1234
  - @brains/utils@0.2.0-alpha.1234

## 0.2.0-alpha.1233

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1233
  - @brains/utils@0.2.0-alpha.1233

## 0.2.0-alpha.1232

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1232
  - @brains/utils@0.2.0-alpha.1232

## 0.2.0-alpha.1231

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1231
  - @brains/utils@0.2.0-alpha.1231

## 0.2.0-alpha.1230

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1230
  - @brains/utils@0.2.0-alpha.1230

## 0.2.0-alpha.1229

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1229
  - @brains/utils@0.2.0-alpha.1229

## 0.2.0-alpha.1228

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1228
  - @brains/utils@0.2.0-alpha.1228

## 0.2.0-alpha.1227

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1227
  - @brains/utils@0.2.0-alpha.1227

## 0.2.0-alpha.1226

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1226
  - @brains/utils@0.2.0-alpha.1226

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

- [#2020](https://github.com/rizom-ai/brains/pull/2020) [`3ee6d24`](https://github.com/rizom-ai/brains/commit/3ee6d24d506ea81520f6337481157659bde7c903) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Private room work is no longer lost. An assignment's result stays when the room talks on, scheduled analyses are kept for a day and remind you when they are ready, and watches and schedules wait while your rooms start after a restart. A topic watch reads everything said since its last check, or says that it could not. Meeting minutes survive a failed update and keep to their meeting, and an update you are editing stays when the assignment finishes.
- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1225
  - @brains/utils@0.2.0-alpha.1225

## 0.2.0-alpha.1224

### Patch Changes

- [#2014](https://github.com/rizom-ai/brains/pull/2014) [`d3144a1`](https://github.com/rizom-ai/brains/commit/d3144a1573eb34ab00e63e44180083f9a8002e33) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Admins can review earlier renders, failed placeholders and superseded records in Studio → Brain → Operations → Cleanup. The list is read-only.

  The brain removes unused generation placeholders 30 days after failure, only when it can verify they were never edited. Older unverified failures, uploads and finished work whose publication failed stay in place.

  Refine keeps the original notes as history. Existing links still work, and Studio links to the refined note when it can. Search and agent listings omit superseded entries and frozen applications unless you ask for history.

  Local notes and refined notes linked as applications are read-only while their opportunity is submitted, won or lost. Make a copy for revisions. References to other brains are unaffected.

  After a successful render, the brain removes unused older versions of the same attachment. Files referenced in saved entries or chat, shared directly, or kept under a fixed name stay in place. Rendering does not change a published post's attachments.

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1224
  - @brains/utils@0.2.0-alpha.1224

## 0.2.0-alpha.1223

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1223
  - @brains/utils@0.2.0-alpha.1223

## 0.2.0-alpha.1222

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1222
  - @brains/utils@0.2.0-alpha.1222

## 0.2.0-alpha.1221

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1221
  - @brains/utils@0.2.0-alpha.1221

## 0.2.0-alpha.1220

### Patch Changes

- [#1957](https://github.com/rizom-ai/brains/pull/1957) [`6597fdd`](https://github.com/rizom-ai/brains/commit/6597fdd9c58684dd53fe208aaa666aea85f81656) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The brain reads and writes comments for you. With an entry open in Studio, or in the room about it, the brain is given the entry's open comments, so you can ask what is still open. Ask it to comment on a passage, reply in a thread, or resolve or reopen one, and it does so in your words under your name. It reads only what you may read, and removes nothing.
- Updated dependencies [[`de78a6e`](https://github.com/rizom-ai/brains/commit/de78a6e2a79621aef3c6955e745d0c5fe2f130b3)]:
  - @brains/utils@0.2.0-alpha.1220
  - @brains/assets@0.2.0-alpha.1220

## 0.2.0-alpha.1219

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1219
  - @brains/utils@0.2.0-alpha.1219

## 0.2.0-alpha.1218

### Patch Changes

- Updated dependencies [[`9373eb9`](https://github.com/rizom-ai/brains/commit/9373eb975b00a69391cc91720cccd8d26a4b194c)]:
  - @brains/utils@0.2.0-alpha.1218
  - @brains/assets@0.2.0-alpha.1218

## 0.2.0-alpha.1217

### Patch Changes

- [#1997](https://github.com/rizom-ai/brains/pull/1997) [`11fc963`](https://github.com/rizom-ai/brains/commit/11fc96353b60baad22721fa74f4f55fd82ccfab2) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Sites can enable a second opinion on Ask. An active local account can review the exact message and matching approved specialists, then send once using only public access. Anonymous questions stay local. Reviews and replies are separate from visitor chat, memory and FAQ capture.
- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1217
  - @brains/utils@0.2.0-alpha.1217

## 0.2.0-alpha.1216

### Patch Changes

- [#1989](https://github.com/rizom-ai/brains/pull/1989) [`46b3c97`](https://github.com/rizom-ai/brains/commit/46b3c979433de0f9a076d8b27b10f186638debf3) Thanks [@yeehaa123](https://github.com/yeehaa123)! - This brain's approval to contact a peer now ends when the contact is deleted or archived, by whichever route. A contact saved again under the same domain has to be approved again. Approvals whose contact is already gone or archived are removed at the next start.

  Only an admin can delete a contact, also in a brain whose `entityActions` let others delete by default. Name `agent` there to decide otherwise.

  `network_ask` picks among every contact the asker may see. A contact saved as Shared can now be asked for a trusted or admin asker, and one saved as Restricted for an admin. Nobody else is told of them.

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1216
  - @brains/utils@0.2.0-alpha.1216

## 0.2.0-alpha.1215

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1215
  - @brains/utils@0.2.0-alpha.1215

## 0.2.0-alpha.1214

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1214
  - @brains/utils@0.2.0-alpha.1214

## 0.2.0-alpha.1213

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1213
  - @brains/utils@0.2.0-alpha.1213

## 0.2.0-alpha.1212

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1212
  - @brains/utils@0.2.0-alpha.1212

## 0.2.0-alpha.1211

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1211
  - @brains/utils@0.2.0-alpha.1211

## 0.2.0-alpha.1210

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1210
  - @brains/utils@0.2.0-alpha.1210

## 0.2.0-alpha.1209

### Patch Changes

- [#1982](https://github.com/rizom-ai/brains/pull/1982) [`d449229`](https://github.com/rizom-ai/brains/commit/d44922915f6fd935979de1084d472337866f52e1) Thanks [@yeehaa123](https://github.com/yeehaa123)! - With Resend, a newsletter sign-up is confirmed by email before anything changes on the list. The brain mails a link that works once, for a day; until its button is pressed, the address is neither subscribed nor subscribed again after it unsubscribed. This holds for the site's form and for Paperstage's paid waitlist. The form now needs the brain's outgoing email: without it the form is not shown, and the log says what to set up. Rebuild the site after setting up email. The page after a sign-up no longer promises an email that may not be sent. An address an admin adds is still subscribed at once.

  One network can post ten sign-ups an hour, so it can no longer use up the hour's hundred for everyone. The Buttondown client no longer logs subscribers' addresses.

- Updated dependencies [[`b981ead`](https://github.com/rizom-ai/brains/commit/b981ead656ce702293aeee686945a95a5c23b507), [`e7004bb`](https://github.com/rizom-ai/brains/commit/e7004bb103ace89107aed2d3c8b2bde005a3441e)]:
  - @brains/utils@0.2.0-alpha.1209
  - @brains/assets@0.2.0-alpha.1209

## 0.2.0-alpha.1208

### Patch Changes

- Updated dependencies [[`3017966`](https://github.com/rizom-ai/brains/commit/301796612877418df759158f8ddac70731c80eee)]:
  - @brains/utils@0.2.0-alpha.1208
  - @brains/assets@0.2.0-alpha.1208

## 0.2.0-alpha.1207

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1207
  - @brains/utils@0.2.0-alpha.1207

## 0.2.0-alpha.1206

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1206
  - @brains/utils@0.2.0-alpha.1206

## 0.2.0-alpha.1205

### Patch Changes

- [#1977](https://github.com/rizom-ai/brains/pull/1977) [`0e391cb`](https://github.com/rizom-ai/brains/commit/0e391cb129ffcc1ac467eb378979346da15fbd63) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A record kept for a group stays with it. Its file names the group in `groups`, beside `visibility`, so an edit outside Studio, a rename or a rebuild from the content repository no longer ends the group's access. An Admin places many records at once by writing `groups` in their files. A member cannot change it. Images keep their group through edits in the brain, but not through a rebuild from files, which cannot name one.
- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1205
  - @brains/utils@0.2.0-alpha.1205

## 0.2.0-alpha.1204

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1204
  - @brains/utils@0.2.0-alpha.1204

## 0.2.0-alpha.1203

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1203
  - @brains/utils@0.2.0-alpha.1203

## 0.2.0-alpha.1202

### Patch Changes

- [#1937](https://github.com/rizom-ai/brains/pull/1937) [`f322445`](https://github.com/rizom-ai/brains/commit/f3224458ade1eda6a6e19d945e5b4c933910e2f4) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The brain can suggest comments from conversations. With `captureComments` on for conversation memory (off unless turned on), what people say about a passage of an entry, in the room about that entry or in a channel where they linked to it, is suggested as a comment on it, in their own words and under their own names. Suggestions show beside the entry in Studio, where **Add to comments** makes one a thread and **Dismiss** removes it; until then only the people of that conversation see it. A room about an entry is read for this alone: nothing else is recorded from it. A passage found from words read off the page now takes in the Markdown mark it opens or closes.

- [#1934](https://github.com/rizom-ai/brains/pull/1934) [`2e9beb4`](https://github.com/rizom-ai/brains/commit/2e9beb4fb7dbbf7f019cafe9ae2f44ed944e4d87) Thanks [@yeehaa123](https://github.com/yeehaa123)! - People can comment on a passage of an entry. Select words in Studio and choose Comment: the thread appears beside the entry, with replies, resolving and reopening, and shows for everyone as it is written. A thread stays with its words while the entry is edited and says so when they are gone, so it can be attached to other words. Whoever can read an entry can comment on it, also from the page as it reads; comments are never public. The same threads show in the Obsidian plugin (a Comments panel and marked passages) and in Neovim (`:Brain comments`, `:'<,'>Brain comment`).
- Updated dependencies [[`f322445`](https://github.com/rizom-ai/brains/commit/f3224458ade1eda6a6e19d945e5b4c933910e2f4), [`2e9beb4`](https://github.com/rizom-ai/brains/commit/2e9beb4fb7dbbf7f019cafe9ae2f44ed944e4d87)]:
  - @brains/utils@0.2.0-alpha.1202
  - @brains/assets@0.2.0-alpha.1202

## 0.2.0-alpha.1201

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1201
  - @brains/utils@0.2.0-alpha.1201

## 0.2.0-alpha.1200

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1200
  - @brains/utils@0.2.0-alpha.1200

## 0.2.0-alpha.1199

### Patch Changes

- [#1935](https://github.com/rizom-ai/brains/pull/1935) [`adb4260`](https://github.com/rizom-ai/brains/commit/adb4260db07b4565f5fdeb73b6cf034a3b6ef35d) Thanks [@yeehaa123](https://github.com/yeehaa123)! - In Studio Chat, find recent mentions, choose room alerts, react, pin messages, search and follow threads. In rooms with the brain, catch up on demand, watch a topic by choice and delegate a private background analysis.
- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1199
  - @brains/utils@0.2.0-alpha.1199

## 0.2.0-alpha.1198

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1198
  - @brains/utils@0.2.0-alpha.1198

## 0.2.0-alpha.1197

### Patch Changes

- [#1928](https://github.com/rizom-ai/brains/pull/1928) [`b85dd62`](https://github.com/rizom-ai/brains/commit/b85dd620b03c5b724ff3f9ad51acc4b90d6d0647) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Review the exact outgoing message and recipients before an assistant asks another brain. Only the original requester can send it, once. Guest questions stay local. Seminars that generate later messages require a direct operator call. Direct MCP and CLI tools keep their existing permissions.
- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1197
  - @brains/utils@0.2.0-alpha.1197

## 0.2.0-alpha.1196

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1196
  - @brains/utils@0.2.0-alpha.1196

## 0.2.0-alpha.1195

### Patch Changes

- [#1920](https://github.com/rizom-ai/brains/pull/1920) [`23b1085`](https://github.com/rizom-ai/brains/commit/23b1085581c0705f0cd04c60262a76ccef5486e7) Thanks [@yeehaa123](https://github.com/yeehaa123)! - An admin can link someone who writes in a room from Discord or Slack to a person on the team right there, instead of copying their ID to the People page. Opening a room says what is still missing.

- [#1920](https://github.com/rizom-ai/brains/pull/1920) [`8e4bafd`](https://github.com/rizom-ai/brains/commit/8e4bafd3bd679250feef454e2ae155435b3343ab) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Rooms explain themselves better. Mentions stand out, Studio shows which brain you are waiting for, and a room says so while another team has not answered its invitation. Connecting a channel names the permission the bot is missing and says to tick the box first, and someone not linked yet is shown with the ID to link. Other teams go by the name their brain gives instead of its address. A notice about a recorded decision or insight no longer says so twice.

- [#1920](https://github.com/rizom-ai/brains/pull/1920) [`cd1a4b6`](https://github.com/rizom-ai/brains/commit/cd1a4b6ddc9a0e4869cd8075f6f7118fdbfa4dd5) Thanks [@yeehaa123](https://github.com/yeehaa123)! - An invitation to another team can be withdrawn while they have not answered it: open **Who is here** in the room and choose **Withdraw invitation**.
- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1195
  - @brains/utils@0.2.0-alpha.1195

## 0.2.0-alpha.1194

### Patch Changes

- [#1915](https://github.com/rizom-ai/brains/pull/1915) [`3c64e6b`](https://github.com/rizom-ai/brains/commit/3c64e6b67126529558824658dbbfaedea4be1bb2) Thanks [@yeehaa123](https://github.com/yeehaa123)! - When you ask what a Board edit means for other work, the approval reply now explains the impact using visible cards. The explanation cannot take further actions.

- [#1917](https://github.com/rizom-ai/brains/pull/1917) [`2cbd04e`](https://github.com/rizom-ai/brains/commit/2cbd04e1daf5cd3c14a2c5c724492b421d739e3e) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A PDF posted to LinkedIn shows its title above the pages, not its file name. A PDF the brain made from a pamphlet, deck or other entry takes that entry's title.

- [#1922](https://github.com/rizom-ai/brains/pull/1922) [`eef6bca`](https://github.com/rizom-ai/brains/commit/eef6bcae218846d2edd27305e24d80d8d52aa3df) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Mention joined people with @everyone or active participants with @here in Studio rooms. Live activity lets you share presence, typing and read receipts independently for the current room visit. Sharing is off by default.
- Updated dependencies [[`8778dfa`](https://github.com/rizom-ai/brains/commit/8778dfa3ba839467a823f823fe647b0a3a791829)]:
  - @brains/utils@0.2.0-alpha.1194
  - @brains/assets@0.2.0-alpha.1194

## 0.2.0-alpha.1193

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1193
  - @brains/utils@0.2.0-alpha.1193

## 0.2.0-alpha.1192

### Patch Changes

- [#1906](https://github.com/rizom-ai/brains/pull/1906) [`d7d725c`](https://github.com/rizom-ai/brains/commit/d7d725c5c1079f31bdd590dfa8b24b875a733c34) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Chat asks before creating a Board card for a wider audience. A vague request to handle blocked work no longer counts as a request to resume it. When several reviews are open in one chat, the answer follows the review that was started or explicitly looked up rather than the first one in storage.
- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1192
  - @brains/utils@0.2.0-alpha.1192

## 0.2.0-alpha.1191

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1191
  - @brains/utils@0.2.0-alpha.1191

## 0.2.0-alpha.1190

### Patch Changes

- [#1902](https://github.com/rizom-ai/brains/pull/1902) [`b61d2b9`](https://github.com/rizom-ai/brains/commit/b61d2b9e52fee08251882a73d85497a521f2f43b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Rooms connected to Discord and Slack hold up better. Removing a person's messages also removes what they changed them to, and one that was still waiting for the brain is not stored afterwards. A message that cannot cross no longer blocks the ones after it. Long messages arrive whole after an interruption, captions come along with files, nobody can change someone else's words in the channel, and reading Slack misses nothing that is said meanwhile. Studio says so when the bot may not read a Discord channel back. In rooms shared with another team, everyone chosen gets in, an invitation is taken back when the trust ends, labels cannot be faked, and an admin can always leave with the whole team.
- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1190
  - @brains/utils@0.2.0-alpha.1190

## 0.2.0-alpha.1189

### Patch Changes

- [#1897](https://github.com/rizom-ai/brains/pull/1897) [`8b5e2f3`](https://github.com/rizom-ai/brains/commit/8b5e2f321154042370fcea27f5b18231ff8cfc45) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Talk beside a project in Studio. When starting a team-readable project's room, explicitly opt in to collecting decisions, insights and tasks under the project. Undo a pickup from the room, see overturned decisions on the project page and filter Memory by project.
- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1189
  - @brains/utils@0.2.0-alpha.1189

## 0.2.0-alpha.1188

### Patch Changes

- [#1895](https://github.com/rizom-ai/brains/pull/1895) [`7552b5f`](https://github.com/rizom-ai/brains/commit/7552b5fadf8d6b330a7ac6e41d10534d2b8a14f6) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Two teams can share a room, each from its own brain. Someone opens a room and invites a team whose brain theirs trusts. An admin of that team sees the invitation in their own Studio and chooses who takes part. Both brains are in the room and say there only what both teams may see. Studio shows people under their own team. An admin can leave with the whole team, who can still read what was said until then.
- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1188
  - @brains/utils@0.2.0-alpha.1188

## 0.2.0-alpha.1187

### Patch Changes

- [#1891](https://github.com/rizom-ai/brains/pull/1891) [`d8aaab0`](https://github.com/rizom-ai/brains/commit/d8aaab0e7d9adda94218c1287c190425116644e0) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A Slack channel can lead into a room, as a Discord channel can. An admin connects it in Studio under **Who is here**: from then on messages, replies, files, edits and deletions go both ways, and everyone appears under their own name. What is said in a Slack thread answers the message the thread is about, and an answer from the room goes into that thread. The brain's answers now go where the question was asked, on Discord too. A channel shared with another organization cannot be connected. The Slack app needs the bot scope `chat:write.customize`.
- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1187
  - @brains/utils@0.2.0-alpha.1187

## 0.2.0-alpha.1186

### Patch Changes

- Updated dependencies [[`2ccf956`](https://github.com/rizom-ai/brains/commit/2ccf9569923ef1893f7f75337e15019e7909803b)]:
  - @brains/utils@0.2.0-alpha.1186
  - @brains/assets@0.2.0-alpha.1186

## 0.2.0-alpha.1185

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1185
  - @brains/utils@0.2.0-alpha.1185

## 0.2.0-alpha.1184

### Patch Changes

- A Discord channel can lead into a room. In Studio, an admin opens **Who is here** in a room and chooses **Connect a channel**: from then on messages, replies, files, edits and deletions go both ways, everyone appears under their own name, and the brain answers once for both. The room says that the channel reads along. Only a channel marked as the team's can be connected, and it stops when that changes. What someone may ask of the brain stays what it is in that channel. An admin can remove what one person wrote on Discord from the room and from the brain's memory, and on disconnecting chooses to keep or delete what came from there. The bot needs Manage Webhooks and Read Message History in the channel.
- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1184
  - @brains/utils@0.2.0-alpha.1184

## 0.2.0-alpha.1183

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1183
  - @brains/utils@0.2.0-alpha.1183

## 0.2.0-alpha.1182

### Patch Changes

- [#1881](https://github.com/rizom-ai/brains/pull/1881) [`84bd71b`](https://github.com/rizom-ai/brains/commit/84bd71b0de75a05e6a2b8094f3c06e540cc77782) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Setting up LinkedIn posting is one flow: **Save and connect LinkedIn** under **Brain → Connections** saves the app and goes straight to LinkedIn's approval, and the LinkedIn page under Publish links to the app's form. Ask the brain, in Chat or over MCP, to set up a connection and it answers with a link to the right form, with details such as a client ID or sender address filled in. Secrets are still only entered in Studio, and the link changes nothing until an Admin saves.
- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1182
  - @brains/utils@0.2.0-alpha.1182

## 0.2.0-alpha.1181

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1181
  - @brains/utils@0.2.0-alpha.1181

## 0.2.0-alpha.1180

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1180
  - @brains/utils@0.2.0-alpha.1180

## 0.2.0-alpha.1179

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1179
  - @brains/utils@0.2.0-alpha.1179

## 0.2.0-alpha.1178

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1178
  - @brains/utils@0.2.0-alpha.1178

## 0.2.0-alpha.1177

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1177
  - @brains/utils@0.2.0-alpha.1177

## 0.2.0-alpha.1176

### Patch Changes

- [#1862](https://github.com/rizom-ai/brains/pull/1862) [`79e3545`](https://github.com/rizom-ai/brains/commit/79e35456c0ba8121942c209e10422f7845d89cac) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Open Projects directly from Chat. Create a shared or restricted work brief for a grouping value, see its cards and resources, and start or privately link conversations. Existing collection conversations retain their original context. Before upgrading a legacy portfolio, migrate its Markdown to `case-study/` and update typed references; `project/` now holds work briefs.
- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1176
  - @brains/utils@0.2.0-alpha.1176

## 0.2.0-alpha.1175

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1175
  - @brains/utils@0.2.0-alpha.1175

## 0.2.0-alpha.1174

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1174
  - @brains/utils@0.2.0-alpha.1174

## 0.2.0-alpha.1173

### Patch Changes

- [#1858](https://github.com/rizom-ai/brains/pull/1858) [`54ac68a`](https://github.com/rizom-ai/brains/commit/54ac68a06f48ce8c4e63133f9ef09e7af2fd8bb5) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Run an Inbox, Board or opportunity review again in the same chat to compare previously opened cards or opportunities with their current state. A new deadline, changed owner or note can be distinguished from completed work, and a saved opportunity decision from a suggestion. The comparison doesn't change any records.

  Chat now checks for a separate request to add a Board note, so explaining a card move need not leave a note in your name.

- Updated dependencies [[`09430c3`](https://github.com/rizom-ai/brains/commit/09430c3e0a644babb7812055643bb8e08f7b873a)]:
  - @brains/utils@0.2.0-alpha.1173
  - @brains/assets@0.2.0-alpha.1173

## 0.2.0-alpha.1172

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1172
  - @brains/utils@0.2.0-alpha.1172

## 0.2.0-alpha.1171

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1171
  - @brains/utils@0.2.0-alpha.1171

## 0.2.0-alpha.1170

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1170
  - @brains/utils@0.2.0-alpha.1170

## 0.2.0-alpha.1169

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1169
  - @brains/utils@0.2.0-alpha.1169

## 0.2.0-alpha.1168

### Patch Changes

- [#1847](https://github.com/rizom-ai/brains/pull/1847) [`6efcee2`](https://github.com/rizom-ai/brains/commit/6efcee2bff413db77f45147a5fc3dc30dbfe61d6) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Every team has a room: _Everyone_, an encrypted Matrix room with the brain and each active Trusted and Admin person. Its members follow the People page. Someone who leaves it by themselves is not brought back. People read and write in it in Studio's Chat, beside those who use Element.

- [#1847](https://github.com/rizom-ai/brains/pull/1847) [`52cbc87`](https://github.com/rizom-ai/brains/commit/52cbc87e80e8da297fceebad43ba5625f3730fda) Thanks [@yeehaa123](https://github.com/yeehaa123)! - In a room in Studio's Chat, people reply to a message and mention someone, the brain included, by typing @ and a name. The list shows how many messages are new; what someone read in Studio counts as read in Element, and the other way around. Files of up to 24 MB are sent and opened there too, encrypted as Element does it: images show in place, anything else is downloaded. A conversation also stays at its newest message when an image in it loads.
- Updated dependencies [[`52cbc87`](https://github.com/rizom-ai/brains/commit/52cbc87e80e8da297fceebad43ba5625f3730fda)]:
  - @brains/utils@0.2.0-alpha.1168
  - @brains/assets@0.2.0-alpha.1168

## 0.2.0-alpha.1167

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1167
  - @brains/utils@0.2.0-alpha.1167

## 0.2.0-alpha.1166

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1166
  - @brains/utils@0.2.0-alpha.1166

## 0.2.0-alpha.1165

### Patch Changes

- [#1849](https://github.com/rizom-ai/brains/pull/1849) [`7a5a795`](https://github.com/rizom-ai/brains/commit/7a5a7953dbb8f0212fdbc6a2189a72071afa4212) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A review can finish with its first answer, without waiting for a follow-up decision. Follow-ups leave completed reviews alone; ask to run one again for a fresh assessment. Afterward, ask to change the owner or due date of an existing Board card and confirm the changes together. The Board rejects stale edits and won't track its own Inbox items as new cards. The opportunity agenda asks for your reason before recording a pass. A skipped or failed single change no longer reads as a completed action in chat.
- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1165
  - @brains/utils@0.2.0-alpha.1165

## 0.2.0-alpha.1164

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1164
  - @brains/utils@0.2.0-alpha.1164

## 0.2.0-alpha.1163

### Patch Changes

- [#1846](https://github.com/rizom-ai/brains/pull/1846) [`73707b2`](https://github.com/rizom-ai/brains/commit/73707b2391673b8e778e191cea4f32d602857d03) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Open a project workspace inside a collection. Start separate conversations with the saved collection as a permission-checked brief, choose member references for a draft, and return to pinned chats, bookmarked decisions, pending approvals and tracked jobs.
- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1163
  - @brains/utils@0.2.0-alpha.1163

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

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1162
  - @brains/utils@0.2.0-alpha.1162

## 0.2.0-alpha.1161

### Patch Changes

- [#1843](https://github.com/rizom-ai/brains/pull/1843) [`a166ff7`](https://github.com/rizom-ai/brains/commit/a166ff7ce2944883ae588ea9bfb6688737b37501) Thanks [@yeehaa123](https://github.com/yeehaa123)! - In a Discord or Slack channel or a Matrix room, the brain now keeps to what everyone there may see, whoever asks. Restricted content no longer appears in any shared place, only in a direct message.

  What teams will notice: in a channel that is not one of the brain's configured spaces, the brain uses public content only, for admins too. It no longer brings back earlier uploads there, and approvals for anything above the channel's level move to a direct message. Memory kept as restricted, the default outside the team bundle, is recalled in direct messages only. Playbook guidance for admins appears in direct messages only. In a Matrix room the level follows from the members: one person the brain does not know, even if only invited, makes the room public.

  What an admin can set: **Studio → Brain → Connections → Team channel IDs** (or `teamChannels` on the Discord or Slack adapter) lists the channels only the team can read, where shared content may be used. Left empty, the configured spaces count as the team's. Keep direct messages on so people can ask there for what a channel may not show.

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1161
  - @brains/utils@0.2.0-alpha.1161

## 0.2.0-alpha.1160

### Patch Changes

- [#1814](https://github.com/rizom-ai/brains/pull/1814) [`e29e759`](https://github.com/rizom-ai/brains/commit/e29e7596905e368abd145a07da2863355c7ec213) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Admins can share a record with a group of people at once. Create a group such as Board under **Administration → Groups** and add its members, then choose the group in a record's **Share** dialog, which lists who is in it. Membership is live: someone added to the group later reads everything already shared with it, and someone removed from it stops reading those records. Current members are sent the same private notice as individual readers.
- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1160
  - @brains/utils@0.2.0-alpha.1160

## 0.2.0-alpha.1159

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1159
  - @brains/utils@0.2.0-alpha.1159

## 0.2.0-alpha.1158

### Patch Changes

- [#1840](https://github.com/rizom-ai/brains/pull/1840) [`cd0f4b8`](https://github.com/rizom-ai/brains/commit/cd0f4b89a6353f67e75a15d5ae52a9f4bc7e96a5) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Keep valid Chat conversations visible when a row is unreadable, report incomplete pages, and retry temporary session, history and draft sync failures without resending messages or actions. Distinguish access problems from connection failures and record signed-in read outcomes without logging conversation data.
- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1158
  - @brains/utils@0.2.0-alpha.1158

## 0.2.0-alpha.1157

### Patch Changes

- Updated dependencies [[`4646e0d`](https://github.com/rizom-ai/brains/commit/4646e0d034feb054d1bb72472a33c5d6391599e8)]:
  - @brains/utils@0.2.0-alpha.1157
  - @brains/assets@0.2.0-alpha.1157

## 0.2.0-alpha.1156

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1156
  - @brains/utils@0.2.0-alpha.1156

## 0.2.0-alpha.1155

### Patch Changes

- [#1828](https://github.com/rizom-ai/brains/pull/1828) [`df9e349`](https://github.com/rizom-ai/brains/commit/df9e349f3cb9951c72f1e43c932d72c1ed696bb3) Thanks [@yeehaa123](https://github.com/yeehaa123)! - People no longer have to look up a brain's Matrix bot by its id. The brain opens each person's direct chat with it, so the chat is there when they first sign in to a Matrix app. The chat is private and encrypted, opened once per person, and doesn't return after someone leaves it. People who already have a chat with the bot keep that one, and a chat the bot invited them to is accepted for them and encrypted. A chat that cannot be opened is tried again while the brain runs.

- [#1833](https://github.com/rizom-ai/brains/pull/1833) [`6e0fe03`](https://github.com/rizom-ai/brains/commit/6e0fe030802edf1f045296e187b50584aa3bfb9b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The brain's Matrix notifications, invitations and link messages are now encrypted in encrypted rooms. They used to arrive there as plain text, and Element marked them with a red warning. A message that cannot be encrypted is not sent: it is tried again while the bot's encryption is starting, and otherwise fails with a code that says why. Chats the brain opens to deliver a message are encrypted too when it holds the bot's keys. On a first deploy, where the homeserver starts after the brain, the bot now gets its encryption without a restart.
- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1155
  - @brains/utils@0.2.0-alpha.1155

## 0.2.0-alpha.1154

### Patch Changes

- [#1823](https://github.com/rizom-ai/brains/pull/1823) [`48f574a`](https://github.com/rizom-ai/brains/commit/48f574acc80d018643d21594943331578a47d79c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A person can remove a brain they sign in through, under Account → Security, and an admin can on the People page. Removing it ends the person's sessions, Claude connections and app passwords. A person keeps at least one passkey or linked brain, so the last passkey can now go while a linked brain remains.

  Linking a brain, or signing in through one already linked, also links the person's Matrix account on that brain and invites it to the rooms they share with the bot. Only an account on that brain's own homeserver is accepted. It goes when the brain is removed, unless the person also linked it by hand. The one-time link stays for Matrix accounts that are not on a linked brain.

  `brain auth reset-passkeys` now removes linked brains too.

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1154
  - @brains/utils@0.2.0-alpha.1154

## 0.2.0-alpha.1153

### Patch Changes

- [#1829](https://github.com/rizom-ai/brains/pull/1829) [`d668be6`](https://github.com/rizom-ai/brains/commit/d668be68fc590862c52c0966ca1c7cf93e6a9f3a) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Link Dashboard topics to public readings, show what approved Brains have in common with attributed excerpts, and carry editable questions into Ask without sending them.

- [#1836](https://github.com/rizom-ai/brains/pull/1836) [`6e15aac`](https://github.com/rizom-ai/brains/commit/6e15aace95c190464b0c43e8c500871d18c94acc) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A brain can post to an organization's LinkedIn page through Studio's **Connect LinkedIn**. Set `plugins.linkedin-publishing.organizationId` and use a LinkedIn app with the Community Management API; the person connecting must be an admin of the page. Fleet users keep the app's client secret as `linkedinPublishingClientSecret` in their encrypted secrets.

  LinkedIn posts with a document or a video keep parentheses, asterisks and other characters LinkedIn reads as markup; hashtags still link.

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1153
  - @brains/utils@0.2.0-alpha.1153

## 0.2.0-alpha.1152

### Patch Changes

- [#1825](https://github.com/rizom-ai/brains/pull/1825) [`baa9006`](https://github.com/rizom-ai/brains/commit/baa90060913e39ca0e3c22d5fd45ca5cf7ecc504) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Keep the public sources a visitor's answer used, including pages read directly, cited search results and replies from other Brains. Offer semantic matches separately as related reading, without crediting them on the network or saving them as FAQ sources.
- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1152
  - @brains/utils@0.2.0-alpha.1152

## 0.2.0-alpha.1151

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1151
  - @brains/utils@0.2.0-alpha.1151

## 0.2.0-alpha.1150

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1150
  - @brains/utils@0.2.0-alpha.1150

## 0.2.0-alpha.1149

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1149
  - @brains/utils@0.2.0-alpha.1149

## 0.2.0-alpha.1148

### Patch Changes

- Updated dependencies [[`979c660`](https://github.com/rizom-ai/brains/commit/979c66062670b581cc20c549046a3f5a6351f0ec)]:
  - @brains/utils@0.2.0-alpha.1148
  - @brains/assets@0.2.0-alpha.1148

## 0.2.0-alpha.1147

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1147
  - @brains/utils@0.2.0-alpha.1147

## 0.2.0-alpha.1146

### Patch Changes

- Updated dependencies [[`064180b`](https://github.com/rizom-ai/brains/commit/064180b2b55ce1e43399b332ae72113368d71f14), [`1bf335e`](https://github.com/rizom-ai/brains/commit/1bf335ed94d2b253519abe30e638ad5eb28bc3e0)]:
  - @brains/utils@0.2.0-alpha.1146
  - @brains/assets@0.2.0-alpha.1146

## 0.2.0-alpha.1145

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1145
  - @brains/utils@0.2.0-alpha.1145

## 0.2.0-alpha.1144

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1144
  - @brains/utils@0.2.0-alpha.1144

## 0.2.0-alpha.1143

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1143
  - @brains/utils@0.2.0-alpha.1143

## 0.2.0-alpha.1142

### Patch Changes

- [#1808](https://github.com/rizom-ai/brains/pull/1808) [`1ae8c96`](https://github.com/rizom-ai/brains/commit/1ae8c962fcdfe7eecd76daf680d12cd0471e4f7b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A text that opens with a `---` block now shows whole wherever the brain publishes it or builds a prompt from it: a block of `key: value` lines between `---` rules, a horizontal rule with another one further down, a `---js` line, or two `---` lines with nothing between them. This covers blog posts, social posts and their AT Protocol records, decks, newsletters, seminar notes and the chair's reading of them, the Ask introduction in the chat and on the home page, the style guide's voice guidance, prompt overrides, playbooks, and the opportunity agenda's notes and suggestions. Before, such an opening was taken for the text's header: the page, record or prompt lost it, or the read failed, which emptied a deck, left a playbook out of the list or stopped a document from being attached to its card. A card whose text opens with a `documents:` block keeps its own attached documents when a new one replaces them.
- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1142
  - @brains/utils@0.2.0-alpha.1142

## 0.2.0-alpha.1141

### Patch Changes

- [#1804](https://github.com/rizom-ai/brains/pull/1804) [`c036206`](https://github.com/rizom-ai/brains/commit/c03620658bbe190cc79be72d94ac5dfda12305be) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A source in an answer is linked only to a web page. Before, a tool's own sources, a peer's sources and retrieved context could carry a `javascript:`, `data:` or relative address as the source's link, and Studio and the member web chat put it in the link as it stood. Now a source citation keeps its `url` only when it is an absolute `http` or `https` URL; any other address is dropped and the source is listed without a link. This applies to new answers and to sources in chat history when they are shown again.
- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1141
  - @brains/utils@0.2.0-alpha.1141

## 0.2.0-alpha.1140

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1140
  - @brains/utils@0.2.0-alpha.1140

## 0.2.0-alpha.1139

### Patch Changes

- [#1765](https://github.com/rizom-ai/brains/pull/1765) [`74531c2`](https://github.com/rizom-ai/brains/commit/74531c2e8065435f03fc8485cc1593c53a71ee8e) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A post, doc, link or other entry whose text opens with a `---` block keeps that block when its text is created or replaced, and when it is published. Before, a line naming a field the type no longer uses was dropped from such a block, text that opened with a horizontal rule and held a second one could not be updated, and a published post went out without the block.
- Updated dependencies [[`6bdcc2d`](https://github.com/rizom-ai/brains/commit/6bdcc2dc6ac248182b6610d8e1aae7e7fef21427)]:
  - @brains/utils@0.2.0-alpha.1139
  - @brains/assets@0.2.0-alpha.1139

## 0.2.0-alpha.1138

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1138
  - @brains/utils@0.2.0-alpha.1138

## 0.2.0-alpha.1137

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1137
  - @brains/utils@0.2.0-alpha.1137

## 0.2.0-alpha.1136

### Patch Changes

- [#1761](https://github.com/rizom-ai/brains/pull/1761) [`1c1efd4`](https://github.com/rizom-ai/brains/commit/1c1efd4f76e2bfc6f198cee0447dddd9df067ea6) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The login-protected site preview, which includes drafts, now opens only for admins. Anyone else who signs in sees a page saying the preview is for admins, with the choice to sign out and sign in as an admin. The role is checked on every preview request, so an account that is no longer an admin loses preview access straight away. Admins sign in as before. Studio's Site page offers **Open preview** only to those who can open it: admins when the preview requires login, and everyone who opens Site when it is public. Trusted members can still build the preview.
- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1136
  - @brains/utils@0.2.0-alpha.1136

## 0.2.0-alpha.1135

### Patch Changes

- [#1778](https://github.com/rizom-ai/brains/pull/1778) [`354aefd`](https://github.com/rizom-ai/brains/commit/354aefdd72cb9d89e828a57803dbcb3344bbb357) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A person can sign in to a brain through another brain they have an account on, with no passkey there. On the Account page they link their brain by its domain: that brain asks "Sign in to <host> as <name>?", and the link records their account there. Afterwards, the login page's "Sign in with your brain" signs them in, and Studio and Claude continue from that sign-in. The brain they sign in through remembers each approval and lists it on their Account page, where they can remove it. A sign-in starts only toward a brain someone here has linked, every request goes to a public address only, and the ID token's issuer, audience, nonce, signature and expiry are verified.
- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1135
  - @brains/utils@0.2.0-alpha.1135

## 0.2.0-alpha.1134

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1134
  - @brains/utils@0.2.0-alpha.1134

## 0.2.0-alpha.1133

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1133
  - @brains/utils@0.2.0-alpha.1133

## 0.2.0-alpha.1132

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1132
  - @brains/utils@0.2.0-alpha.1132

## 0.2.0-alpha.1131

### Patch Changes

- [#1771](https://github.com/rizom-ai/brains/pull/1771) [`fc15364`](https://github.com/rizom-ai/brains/commit/fc15364400d7064c7dee6750833197b5d54dbfbe) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Link guest citations to public directory profiles instead of messaging endpoints. Label profiles separately from Brains that answered, and preserve peer credits when a lookup and reply share an ID.

- [#1782](https://github.com/rizom-ai/brains/pull/1782) [`4390df3`](https://github.com/rizom-ai/brains/commit/4390df39df87dd07ee33bfa26535d443b5ea4d49) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Reopen a private document draft alongside its Studio Chat conversation after a reload or on another device. Review conflicting drafts before choosing one. The library entry changes only when you save it.
- Updated dependencies [[`8577cc7`](https://github.com/rizom-ai/brains/commit/8577cc7dccc17516011e4a1dfd5b5c2db7216f54)]:
  - @brains/utils@0.2.0-alpha.1131
  - @brains/assets@0.2.0-alpha.1131

## 0.2.0-alpha.1130

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1130
  - @brains/utils@0.2.0-alpha.1130

## 0.2.0-alpha.1129

### Patch Changes

- [#1751](https://github.com/rizom-ai/brains/pull/1751) [`8fa17ec`](https://github.com/rizom-ai/brains/commit/8fa17ec9e1ac7a1069534746719f9eccc976285d) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Choose **Save only** to keep a side note separate, or **Save for** the named guide to check the saved record against its requirements. If the record falls short, it stays saved and the guide stays open. Authors can opt in by adding outcome bullets after a write condition. A write condition on its own still advances without an AI check.
- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1129
  - @brains/utils@0.2.0-alpha.1129

## 0.2.0-alpha.1128

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1128
  - @brains/utils@0.2.0-alpha.1128

## 0.2.0-alpha.1127

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1127
  - @brains/utils@0.2.0-alpha.1127

## 0.2.0-alpha.1126

### Patch Changes

- [#1758](https://github.com/rizom-ai/brains/pull/1758) [`1efdb89`](https://github.com/rizom-ai/brains/commit/1efdb894973da76825f1fc0af3404fef9701b201) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The public Dashboard now follows the site’s colors and typography across Canopy, Threads and both maps. Brains without a site theme keep the Rizom design. Studio keeps its own styling and removes the separate accent picker without changing saved introductions, images or featured records.
- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1126
  - @brains/utils@0.2.0-alpha.1126

## 0.2.0-alpha.1125

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1125
  - @brains/utils@0.2.0-alpha.1125

## 0.2.0-alpha.1124

### Patch Changes

- [#1742](https://github.com/rizom-ai/brains/pull/1742) [`bd301a3`](https://github.com/rizom-ai/brains/commit/bd301a3972aceadedcbd3199222e8019c200555b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Review proposed chat actions together or individually, inspect recorded tool outcomes, and preview cited entries and documents. Search and bookmark messages, check the conversation recap, edit entries beside a reply, or reconnect to background jobs. Copy, edit, resend, or branch from a message. Studio now syncs bookmarks, pins, reading position, and draft text across devices for the signed-in account. Uploads stay on the originating device.
- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1124
  - @brains/utils@0.2.0-alpha.1124

## 0.2.0-alpha.1123

### Patch Changes

- [#1740](https://github.com/rizom-ai/brains/pull/1740) [`040b21f`](https://github.com/rizom-ai/brains/commit/040b21f4a609c1513a5e55ceb37b23b522d54549) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The public Dashboard now introduces a Brain through its own words, public topics, skills, connections and published work. Visitors can follow shared words in Threads, explore the Knowledge terrain and Network branches, and open Ask without starting a guest session just to browse. Admins can choose featured records in Studio → Brain → Appearance. Only approved Brains count as connections.
- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1123
  - @brains/utils@0.2.0-alpha.1123

## 0.2.0-alpha.1122

### Patch Changes

- [#1738](https://github.com/rizom-ai/brains/pull/1738) [`143a1f9`](https://github.com/rizom-ai/brains/commit/143a1f9712905c54aa6e147626777ff6cbc6033b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Write playbooks as short Markdown guides, track confirmed saves, and let people skip optional steps or leave a guide. New onboarding guides start with a real idea and make personalization optional. Existing saved guides are not overwritten.

  Studio shows progress above the composer and presents sources as footnotes. Discord, Slack and Matrix report step changes. Confirmation replies offer the next task without asking for the saved content again.

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1122
  - @brains/utils@0.2.0-alpha.1122

## 0.2.0-alpha.1121

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1121
  - @brains/utils@0.2.0-alpha.1121

## 0.2.0-alpha.1120

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1120
  - @brains/utils@0.2.0-alpha.1120

## 0.2.0-alpha.1119

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1119
  - @brains/utils@0.2.0-alpha.1119

## 0.2.0-alpha.1118

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1118
  - @brains/utils@0.2.0-alpha.1118

## 0.2.0-alpha.1117

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1117
  - @brains/utils@0.2.0-alpha.1117

## 0.2.0-alpha.1116

### Patch Changes

- [#1599](https://github.com/rizom-ai/brains/pull/1599) [`74c4996`](https://github.com/rizom-ai/brains/commit/74c49968932f9957858d3a8c3e9c32e7704ae0ec) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Public requests on Discord, Slack and Matrix now share the site's public Ask budget. Each turn reserves $0.05 and counts the full amount when the cost is unknown. Without credit the brain declines instead of calling the agent. Owners and people with a trusted or admin role are unaffected.
- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1116
  - @brains/utils@0.2.0-alpha.1116

## 0.2.0-alpha.1115

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1115
  - @brains/utils@0.2.0-alpha.1115

## 0.2.0-alpha.1114

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1114
  - @brains/utils@0.2.0-alpha.1114

## 0.2.0-alpha.1113

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1113
  - @brains/utils@0.2.0-alpha.1113

## 0.2.0-alpha.1112

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1112
  - @brains/utils@0.2.0-alpha.1112

## 0.2.0-alpha.1111

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1111
  - @brains/utils@0.2.0-alpha.1111

## 0.2.0-alpha.1110

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1110
  - @brains/utils@0.2.0-alpha.1110

## 0.2.0-alpha.1109

### Patch Changes

- Updated dependencies [[`6982937`](https://github.com/rizom-ai/brains/commit/69829371a0474cd402d24dcfa1eba6a6797a25e4)]:
  - @brains/utils@0.2.0-alpha.1109
  - @brains/assets@0.2.0-alpha.1109

## 0.2.0-alpha.1108

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1108
  - @brains/utils@0.2.0-alpha.1108

## 0.2.0-alpha.1107

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1107
  - @brains/utils@0.2.0-alpha.1107

## 0.2.0-alpha.1106

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1106
  - @brains/utils@0.2.0-alpha.1106

## 0.2.0-alpha.1105

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1105
  - @brains/utils@0.2.0-alpha.1105

## 0.2.0-alpha.1104

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1104
  - @brains/utils@0.2.0-alpha.1104

## 0.2.0-alpha.1103

### Patch Changes

- Updated dependencies []:
  - @brains/assets@0.2.0-alpha.1103
  - @brains/utils@0.2.0-alpha.1103

## 0.2.0-alpha.1102

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.1102

## 0.2.0-alpha.1101

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.1101

## 0.2.0-alpha.1100

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.1100

## 0.2.0-alpha.1099

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.1099

## 0.2.0-alpha.1098

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.1098

## 0.2.0-alpha.1097

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.1097

## 0.2.0-alpha.1096

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.1096

## 0.2.0-alpha.1095

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.1095

## 0.2.0-alpha.1094

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.1094

## 0.2.0-alpha.1093

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.1093

## 0.2.0-alpha.1092

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.1092

## 0.2.0-alpha.1091

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.1091

## 0.2.0-alpha.1090

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.1090

## 0.2.0-alpha.1089

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.1089

## 0.2.0-alpha.1088

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.1088

## 0.2.0-alpha.1087

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.1087

## 0.2.0-alpha.1086

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.1086

## 0.2.0-alpha.1085

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.1085

## 0.2.0-alpha.1084

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.1084

## 0.2.0-alpha.1083

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.1083

## 0.2.0-alpha.1082

### Patch Changes

- [#1605](https://github.com/rizom-ai/brains/pull/1605) [`1f17b89`](https://github.com/rizom-ai/brains/commit/1f17b8915c79a253386e1b5e748605dcf6c07117) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Admins can share a note, reference page, PDF or EPUB with an individual reader without changing the reader’s role or the item’s visibility. Readers can open and search those items in **Account → Shared with me**. Readers who already have Chat access can ask about selected items in a separate private conversation when encryption is configured. Revoking access also hides replies and summaries that depended on it.
- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.1082

## 0.2.0-alpha.1081

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.1081

## 0.2.0-alpha.1080

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.1080

## 0.2.0-alpha.1079

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.1079

## 0.2.0-alpha.1078

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.1078

## 0.2.0-alpha.1077

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.1077

## 0.2.0-alpha.1076

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.1076

## 0.2.0-alpha.1075

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.1075

## 0.2.0-alpha.1074

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.1074

## 0.2.0-alpha.1073

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.1073

## 0.2.0-alpha.1072

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.1072

## 0.2.0-alpha.1071

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.1071

## 0.2.0-alpha.1070

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.1070

## 0.2.0-alpha.1069

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.1069

## 0.2.0-alpha.1068

### Patch Changes

- [#1567](https://github.com/rizom-ai/brains/pull/1567) [`ce22989`](https://github.com/rizom-ai/brains/commit/ce22989793927184f25e0b755df7cb52dfb73d7a) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Studio Chat shows the exact message and recipients before asking another Brain. Send approves that message once, Decline sends nothing, and the answer keeps the peer's source links. A changed contact or recipient list requires a fresh review.
- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.1068

## 0.2.0-alpha.1067

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.1067

## 0.2.0-alpha.1066

### Patch Changes

- Updated dependencies [[`f21ca58`](https://github.com/rizom-ai/brains/commit/f21ca589fe5219ef5e0850f33c6175e955716353)]:
  - @brains/utils@0.2.0-alpha.1066

## 0.2.0-alpha.1065

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.1065

## 0.2.0-alpha.1064

### Patch Changes

- Updated dependencies [[`fe26752`](https://github.com/rizom-ai/brains/commit/fe267520aa91cd58c9c52c692aed36bd878e714b)]:
  - @brains/utils@0.2.0-alpha.1064

## 0.2.0-alpha.1063

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.1063

## 0.2.0-alpha.1062

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.1062

## 0.2.0-alpha.1061

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.1061

## 0.2.0-alpha.1060

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.1060

## 0.2.0-alpha.1059

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.1059

## 0.2.0-alpha.1058

### Patch Changes

- [#1542](https://github.com/rizom-ai/brains/pull/1542) [`1bbfe78`](https://github.com/rizom-ai/brains/commit/1bbfe7852ee4d3d3b847453387a2695fdaf594bf) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Turn on notifications in Studio Account for new Inbox items (Admins) and your own Chat approval requests. Notifications hide the details and open Studio for review. Notifications are opt-in per browser, survive session expiry, and stop on sign-out or revocation. They require a supported browser and deployment encryption key.
- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.1058

## 0.2.0-alpha.1057

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.1057

## 0.2.0-alpha.1056

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.1056

## 0.2.0-alpha.1055

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.1055

## 0.2.0-alpha.1054

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.1054

## 0.2.0-alpha.1053

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.1053

## 0.2.0-alpha.1052

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.1052

## 0.2.0-alpha.1051

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.1051

## 0.2.0-alpha.1050

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.1050

## 0.2.0-alpha.1049

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.1049

## 0.2.0-alpha.1048

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.1048

## 0.2.0-alpha.1047

### Patch Changes

- Updated dependencies [[`5989bc9`](https://github.com/rizom-ai/brains/commit/5989bc94c422c0990e06a233460700ee3e191c99)]:
  - @brains/utils@0.2.0-alpha.1047

## 0.2.0-alpha.1046

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.1046

## 0.2.0-alpha.1045

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.1045

## 0.2.0-alpha.1044

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.1044

## 0.2.0-alpha.1043

### Patch Changes

- [#1525](https://github.com/rizom-ai/brains/pull/1525) [`a48b5fb`](https://github.com/rizom-ai/brains/commit/a48b5fb00680c1c259ef1bb4f8233b6fde8f4604) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Give Studio and Dashboard a shared Rizom design independent of website themes. Admins can preview and save a Dashboard introduction, accent, logo and cover in Brain → Appearance using public Library images.
- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.1043

## 0.2.0-alpha.1042

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.1042

## 0.2.0-alpha.1041

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.1041

## 0.2.0-alpha.1040

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.1040

## 0.2.0-alpha.1039

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.1039

## 0.2.0-alpha.1038

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.1038

## 0.2.0-alpha.1037

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.1037

## 0.2.0-alpha.1036

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.1036

## 0.2.0-alpha.1035

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.1035

## 0.2.0-alpha.1034

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.1034

## 0.2.0-alpha.1033

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.1033

## 0.2.0-alpha.1032

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.1032

## 0.2.0-alpha.1031

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.1031

## 0.2.0-alpha.1030

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.1030

## 0.2.0-alpha.1029

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.1029

## 0.2.0-alpha.1028

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.1028

## 0.2.0-alpha.1027

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.1027

## 0.2.0-alpha.1026

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.1026

## 0.2.0-alpha.1025

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.1025

## 0.2.0-alpha.1024

### Patch Changes

- [#1491](https://github.com/rizom-ai/brains/pull/1491) [`9b9302f`](https://github.com/rizom-ai/brains/commit/9b9302f552afc2f80387ec3e162d425e4d287b54) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Manage AI providers only in Studio’s Models workspace and search models across connected providers. New web scaffolds discover supported model families from provider catalogs. Existing exact `ownerModels` lists remain restrictive unless the operator opts into discovery.
- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.1024

## 0.2.0-alpha.1023

### Patch Changes

- [#1489](https://github.com/rizom-ai/brains/pull/1489) [`46eec78`](https://github.com/rizom-ai/brains/commit/46eec78f15d95e670f33b5970236c292dc768b50) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Choose models by task and connect providers without leaving Studio’s Models page. Review data sharing and search rebuilds before saving. Supervised Brains with `ownerModels.allowRestart` can apply saved changes by restarting web and worker together.
- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.1023

## 0.2.0-alpha.1022

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.1022

## 0.2.0-alpha.1021

### Patch Changes

- [#1486](https://github.com/rizom-ai/brains/pull/1486) [`3987c2c`](https://github.com/rizom-ai/brains/commit/3987c2c7143f1f9190dd14085ef73e2675d47918) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Connect AI providers in Studio and select operator-approved models for the next full restart. Model changes are shared by the web process and its workers. Embedding changes require explicit confirmation and show search indexing progress.
- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.1021

## 0.2.0-alpha.1020

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.1020

## 0.2.0-alpha.1019

### Patch Changes

- [#1483](https://github.com/rizom-ai/brains/pull/1483) [`69f451a`](https://github.com/rizom-ai/brains/commit/69f451abdf85faa4e62784b3d98be576de990dee) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Choose Lettermint, Resend or an operator-approved SMTP relay for outgoing email in Studio. Test authentication without sending mail. Existing deployments retain control of their senders and explicitly select any new provider options.
- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.1019

## 0.2.0-alpha.1018

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.1018

## 0.2.0-alpha.1017

### Patch Changes

- [#1478](https://github.com/rizom-ai/brains/pull/1478) [`e30222b`](https://github.com/rizom-ai/brains/commit/e30222bd3016aec284cdc161a3117bacede3914c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add shared accounts from a catalog supplied by installed plugins. Review access before saving, manage named Discord bots independently, and find publishing schedules under Capabilities.
- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.1017

## 0.2.0-alpha.1016

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.1016

## 0.2.0-alpha.1015

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.1015

## 0.2.0-alpha.1014

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.1014

## 0.2.0-alpha.1013

### Patch Changes

- [#1472](https://github.com/rizom-ai/brains/pull/1472) [`a1107a0`](https://github.com/rizom-ai/brains/commit/a1107a0b7fbb1ff9f70f9c654732113c8a589f16) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Let admins enable and pause delegated topic discovery, public FAQ capture and shared space memory in Studio. Both scheduling and job execution respect the saved setting without uninstalling capabilities or changing access to content.
- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.1013

## 0.2.0-alpha.1012

### Patch Changes

- [#1469](https://github.com/rizom-ai/brains/pull/1469) [`c375c00`](https://github.com/rizom-ai/brains/commit/c375c006135f3d1e87b65e7f3334de9b4721d415) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Let admins manage delegated Slack Socket Mode, Matrix bots, outgoing Resend mail, Buttondown or Resend newsletter delivery and publishing schedules in Studio. Pause and resume approved connections, including Discord, without removing their credentials. Existing deployments retain control unless explicitly delegated.
- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.1012

## 0.2.0-alpha.1011

### Patch Changes

- Updated dependencies [[`e98aa6c`](https://github.com/rizom-ai/brains/commit/e98aa6c6724196355561fb802abb6d4419844c7a)]:
  - @brains/utils@0.2.0-alpha.1011

## 0.2.0-alpha.1010

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.1010

## 0.2.0-alpha.1009

### Patch Changes

- [#1463](https://github.com/rizom-ai/brains/pull/1463) [`04ff979`](https://github.com/rizom-ai/brains/commit/04ff979c91c7d27c02f775d86623f58515f59264) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Let admins connect and manage an encrypted shared Discord bot under Studio → Brain → Connections when the operator delegates it. New web-enabled scaffolds opt in. Existing deployment credentials remain authoritative. Changes to the Studio connection do not require a restart or interrupt Slack and Matrix.
- Updated dependencies [[`f0350f4`](https://github.com/rizom-ai/brains/commit/f0350f4cd30eccdacbb04fb72e34359884c1206d)]:
  - @brains/utils@0.2.0-alpha.1009

## 0.2.0-alpha.1008

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.1008

## 0.2.0-alpha.1007

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.1007

## 0.2.0-alpha.1006

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.1006

## 0.2.0-alpha.1005

### Patch Changes

- [#1452](https://github.com/rizom-ai/brains/pull/1452) [`841b5b3`](https://github.com/rizom-ai/brains/commit/841b5b384dc7c0d8e66898d3ed51060bc9235292) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add `system_capacity` (`brain capacity`, admin only): every limit the brain runs under in one list, each with its configured value, current use where known, and where to change it. It covers worker and per-type job slots, the HTTP host, each form's admission policy with this window's use, and the public-spend budget with this month's charge. Plugins report their limits over the new `capacityReportContract`.

- [#1453](https://github.com/rizom-ai/brains/pull/1453) [`4a30f40`](https://github.com/rizom-ai/brains/commit/4a30f40e7a3ace0af2d7b2a7bc0a1a9e6d948ca4) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Studio shows the capacity report under Brain → Capacity, for admins only: every limit with its setting, how much is in use, and where to change it, with a warning when a plugin did not report. Plugins can read the report through `capacity()` on their runtime.
- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.1005

## 0.2.0-alpha.1004

### Patch Changes

- [#1438](https://github.com/rizom-ai/brains/pull/1438) [`c10e3b5`](https://github.com/rizom-ai/brains/commit/c10e3b57b4c195c067ad8988cf9534a93d9f6d83) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Let the brain own its edge caching. With `http.edgeCacheSeconds`, production site pages tell a CDN how long to keep them (`CDN-Cache-Control`) while browsers keep them a minute; a route's own response never carries it, so form and sign-in pages stay uncached without a path list. After each production build the site builder asks for the edge to be emptied, and the new `cloudflare-cache` plugin does that with a zone-scoped purge token.
- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.1004

## 0.2.0-alpha.1003

### Patch Changes

- Updated dependencies [[`5efb898`](https://github.com/rizom-ai/brains/commit/5efb898864de78b70f194505b2c14475d4e3dbb2)]:
  - @brains/utils@0.2.0-alpha.1003

## 0.2.0-alpha.1002

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.1002

## 0.2.0-alpha.1001

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.1001

## 0.2.0-alpha.1000

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.1000

## 0.2.0-alpha.999

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.999

## 0.2.0-alpha.998

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.998

## 0.2.0-alpha.997

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.997

## 0.2.0-alpha.996

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.996

## 0.2.0-alpha.995

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.995

## 0.2.0-alpha.994

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.994

## 0.2.0-alpha.993

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.993

## 0.2.0-alpha.992

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.992

## 0.2.0-alpha.991

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.991

## 0.2.0-alpha.990

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.990

## 0.2.0-alpha.989

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.989

## 0.2.0-alpha.988

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.988

## 0.2.0-alpha.987

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.987

## 0.2.0-alpha.986

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.986

## 0.2.0-alpha.985

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.985

## 0.2.0-alpha.984

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.984

## 0.2.0-alpha.983

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.983

## 0.2.0-alpha.982

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.982

## 0.2.0-alpha.981

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.981

## 0.2.0-alpha.980

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.980

## 0.2.0-alpha.979

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.979

## 0.2.0-alpha.978

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.978

## 0.2.0-alpha.977

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.977

## 0.2.0-alpha.976

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.976

## 0.2.0-alpha.975

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.975

## 0.2.0-alpha.974

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.974

## 0.2.0-alpha.973

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.973

## 0.2.0-alpha.972

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.972

## 0.2.0-alpha.971

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.971

## 0.2.0-alpha.970

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.970

## 0.2.0-alpha.969

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.969

## 0.2.0-alpha.968

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.968

## 0.2.0-alpha.967

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.967

## 0.2.0-alpha.966

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.966

## 0.2.0-alpha.965

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.965

## 0.2.0-alpha.964

### Patch Changes

- [#1324](https://github.com/rizom-ai/brains/pull/1324) [`5d6b22d`](https://github.com/rizom-ai/brains/commit/5d6b22db490292a703dbf9cb70bc241010d1674b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The Anchor can now connect LinkedIn for publishing from Studio, instead of pasting a 60-day token into the brain's secrets. Add `linkedin-publishing` with the brain's own LinkedIn app (Share on LinkedIn and Sign In with OpenID Connect, separate from the profile import's app) and **Connect LinkedIn** under Publish → LinkedIn. The brain reads the token at each publish, so a new connection applies to the next post without a restart. With a `linkedin` section and no `accessToken`, `social-media` publishes with that connection; a post fails with "LinkedIn is not connected" or "LinkedIn connection expired" until the Anchor connects.
- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.964

## 0.2.0-alpha.963

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.963

## 0.2.0-alpha.962

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.962

## 0.2.0-alpha.961

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.961

## 0.2.0-alpha.960

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.960

## 0.2.0-alpha.959

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.959

## 0.2.0-alpha.958

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.958

## 0.2.0-alpha.957

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.957

## 0.2.0-alpha.956

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.956

## 0.2.0-alpha.955

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.955

## 0.2.0-alpha.954

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.954

## 0.2.0-alpha.953

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.953

## 0.2.0-alpha.952

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.952

## 0.2.0-alpha.951

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.951

## 0.2.0-alpha.950

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.950

## 0.2.0-alpha.949

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.949

## 0.2.0-alpha.948

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.948

## 0.2.0-alpha.947

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.947

## 0.2.0-alpha.946

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.946

## 0.2.0-alpha.945

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.945

## 0.2.0-alpha.944

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.944

## 0.2.0-alpha.943

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.943

## 0.2.0-alpha.942

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.942

## 0.2.0-alpha.941

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.941

## 0.2.0-alpha.940

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.940

## 0.2.0-alpha.939

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.939

## 0.2.0-alpha.938

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.938

## 0.2.0-alpha.937

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.937

## 0.2.0-alpha.936

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.936

## 0.2.0-alpha.935

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.935

## 0.2.0-alpha.934

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.934

## 0.2.0-alpha.933

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.933

## 0.2.0-alpha.932

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.932

## 0.2.0-alpha.931

### Patch Changes

- [#1327](https://github.com/rizom-ai/brains/pull/1327) [`3cf043c`](https://github.com/rizom-ai/brains/commit/3cf043c60185e58aeb478b449903af4ad6a804f0) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Following a link to another brain's entry now opens what your brain can show you, not only a page.

  - **A copy your brain holds opens from here.** When your brain keeps a shared copy of the entry a link names, following the link opens that copy without asking the other brain: in Studio, the copy's entry, read-only; in Obsidian and Neovim, its file at `@brain/type/id.md`. A copy whose owner stopped sharing it does not count, and the copy's own visibility decides who sees it.
  - **An entry a trusted brain shares with yours opens as its text.** When a brain that trusts yours shares an entry with it and your brain keeps no copy, following a link to it shows the entry's text, read-only: in Neovim, in a buffer named `brain://@brain/type/id`; in Obsidian, in a window over your note; in Studio, in a new tab. Only people at trusted or above see it, as with shared copies. Nothing of it is kept.
  - **Older editors keep working as before.** The drive's `.brain/resolve` gives copies and shared text only to an editor that asks for them with `readable=1`. An older Obsidian or Neovim plugin, or an older `brain vault`, gets the same answers as before: a page, or that there is none.

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.931

## 0.2.0-alpha.930

### Patch Changes

- [#1322](https://github.com/rizom-ai/brains/pull/1322) [`fe692e7`](https://github.com/rizom-ai/brains/commit/fe692e7ad571a1ebf608480c7cb02cd95c0c7944) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Another brain's entry now has one address everywhere: `@brain/type/id`, as in a link like `[[@yeehaa.io/post/x]]`.

  - **References and shared copies hold that address.** Their `sourceBrain`, `sourceEntityType` and `sourceEntityId` fields are replaced by one `address` field. A reference keeps `sourceUri` as where it came from. Your stored references and shared copies are moved to the new form once, when the brain starts after this update; nothing else about them changes. A reference's brain is the domain its author's `did:web` names, or else the host of its page.
  - **Shared copies on the drive.** A copy of another brain's entry sits on the drive and in a synced vault at its address, `@brain/type/id.md`, as its owner wrote it. A link to the entry then opens the copy in Obsidian and Neovim, read-only. The drive refuses to save, delete or add anything there, and the vault puts back any edit made there. Connected brains' own records (`agent/`) are no longer on the drive.
  - **Shared entries resolve between trusted brains.** A link to an entry another brain shares with yours, not only a public one, now resolves when that brain trusts yours. Brains from before this update answer as they did.
  - **A link that stops resolving is flagged in the Inbox.** When an entry a link points at is gone, or its brain stops answering, the Inbox says so. The link itself is left as you wrote it.

- Updated dependencies [[`fe692e7`](https://github.com/rizom-ai/brains/commit/fe692e7ad571a1ebf608480c7cb02cd95c0c7944)]:
  - @brains/utils@0.2.0-alpha.930

## 0.2.0-alpha.929

### Patch Changes

- [#1315](https://github.com/rizom-ai/brains/pull/1315) [`5577ad7`](https://github.com/rizom-ai/brains/commit/5577ad76cc46eec0a5209dbbcb7f7201a5c299c8) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A brain can now tell when people discuss its work on Hacker News. Add `discussions` and `hacker-news` to a brain: every 15 minutes it looks for Hacker News stories and comments that link to the brain's domain (and any listed under `plugins.hacker-news.domains`), and lists each thread in the Inbox under **Discussions** with its points, comment count and what is new. Opening a thread shows its newest comments; **Done** quiets it until more comments arrive, and **Dismiss** quiets it for good. Comments are read from Hacker News when a thread is opened and never stored.
- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.929

## 0.2.0-alpha.928

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.928

## 0.2.0-alpha.927

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.927

## 0.2.0-alpha.926

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.926

## 0.2.0-alpha.925

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.925

## 0.2.0-alpha.924

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.924

## 0.2.0-alpha.923

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.923

## 0.2.0-alpha.922

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.922

## 0.2.0-alpha.921

### Patch Changes

- [#1309](https://github.com/rizom-ai/brains/pull/1309) [`b37a06c`](https://github.com/rizom-ai/brains/commit/b37a06c5f4564d78e836d79186fa8201f0a50aac) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Searching connected brains costs the brains you ask less: when both brains use the same embedding model, the brain asked compares meaning directly instead of embedding your words again.

  - Your brain embeds your words once per search across brains, and only when at least one brain will be asked. It sends that vector beside the words to every brain it asks.
  - The vector is of exactly the words sent, at most 500 characters: what you typed, or for Related across brains the note's title and opening. It is never the stored meaning of a whole note.
  - A brain on the same model, size and prompt revision compares the vector and makes no embedding call of its own. Any other brain, including one from before this release, searches your words as it did.
  - The brain asked still sets its own limits: 60 searches an hour from one brain, the daily budget, and `busy` past either.
  - If embedding fails or is slow, your brain sends the words alone, and the search goes on.

- Updated dependencies [[`8e790b1`](https://github.com/rizom-ai/brains/commit/8e790b13f6921d899f6e989fc705932e6959329d)]:
  - @brains/utils@0.2.0-alpha.921

## 0.2.0-alpha.920

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.920

## 0.2.0-alpha.919

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.919

## 0.2.0-alpha.918

### Patch Changes

- [#1308](https://github.com/rizom-ai/brains/pull/1308) [`19122c2`](https://github.com/rizom-ai/brains/commit/19122c27d0473ac7363131f02daeb9b8e4291cdc) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Related can show what the brains yours is connected with hold near the note you are in, when you turn it on.

  - It is off by default, and nothing leaves your brain while it is off. Turn it on per editor: **Related across connected brains** in Obsidian's plugin settings, `related = { other_brains = true }` in Neovim's setup.
  - When it is on, the related panel or pane lists their entries under "Other brains", below your own brain's, each marked with its brain. A click in Obsidian, or Enter in Neovim, opens one as a link to it opens.
  - Your brain asks them with the note's title and opening, at most 500 characters in all, never the whole note. It asks only after you have stayed on a note for two seconds, and once until you save the note. A brain that is busy or does not answer is named there, and not asked again for now.
  - The drive's `.brain/related` takes `&brains=all`, or a comma list of domains, as `.brain/search` does, and answers with `others`, `notAnswering` and `busy`; `brain vault --json` passes `brains` on in a `related` line.

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.918

## 0.2.0-alpha.917

### Patch Changes

- [#1305](https://github.com/rizom-ai/brains/pull/1305) [`f9c463e`](https://github.com/rizom-ai/brains/commit/f9c463ea0e8609c0912f941c0fe5ba7306f64cc2) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A source your brain's answer drew from another brain now opens as a link to that brain's entry does.

  - When your brain asks a brain it is connected with, each source that brain cites carries its address, `@yeehaa.io/post/scale`, made from that brain's domain and the entry's type and id.
  - In Neovim's Ask pane such a source shows its address. Enter opens it as `gf` opens a link to it: its page in the browser, or why it cannot open. `i` on it inserts `[[@yeehaa.io/post/scale|Its Title]]` at the cursor in the note beside the pane.
  - In Obsidian's Ask panel a click on such a source opens it the same way, and **Insert link** puts that link at the cursor in your note.
  - In Studio's chat a source with a page still opens that page. One without a page opens through its address, in a new tab.
  - The drive's Ask answer gives such a source as `address` beside its `url`, never as a file of yours; `brain vault --json` passes it on.

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.917

## 0.2.0-alpha.916

### Patch Changes

- [#1299](https://github.com/rizom-ai/brains/pull/1299) [`db7735f`](https://github.com/rizom-ai/brains/commit/db7735f58704c5b911775c6e31f5799203036fdf) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Link to an entry of a brain yours is connected with, from your editor: `[[@yeehaa.io/post/scale|Scale Without a Center]]`.

  - In Neovim, type `[[@` and completion offers the brains yours is connected with. Pick one and type a few words: completion offers that brain's entries, and picking one writes the link with its title. `gf` on such a link opens the entry's page in the browser, or says that its brain does not answer or shows no such entry.
  - In Obsidian, the same after `[[@`. Clicking such a link opens the entry's page in the browser, where Obsidian would otherwise make a new file of it.
  - In Studio's editor, a ⌘-click on such a link opens the entry's page in a new tab.
  - The page comes from what your brain last heard of a link you saved, or from asking that brain now. Only the words you type are sent to it.
  - The drive answers `.brain/brains` with the brains you may link to and `.brain/resolve?address=@brain/type/id` with an entry's title and page; `brain vault --json` passes both on as `brains` and `resolve` lines.

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.916

## 0.2.0-alpha.915

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.915

## 0.2.0-alpha.914

### Patch Changes

- [#1301](https://github.com/rizom-ai/brains/pull/1301) [`1afee20`](https://github.com/rizom-ai/brains/commit/1afee20a470570468962b7dc922215e0d53ee551) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A site's `themeMode` can be `system`: its pages follow each visitor's own light or dark preference (and its changes) until the visitor picks one with the theme switch. The markup still states a theme, dark until the script settles it before paint; a form's own page follows the visitor the same way, and a deck carousel, an image with no visitor to follow, is drawn dark.
- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.914

## 0.2.0-alpha.913

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.913

## 0.2.0-alpha.912

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.912

## 0.2.0-alpha.911

### Patch Changes

- [#1296](https://github.com/rizom-ai/brains/pull/1296) [`7606608`](https://github.com/rizom-ai/brains/commit/76066082b68edb22bd50ec9c4d0441424247b8e2) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The dashboard explains itself:

  - Plain words for the maps: "Topics", "placed by meaning", "Reference" and "Other"; on the network "Connected agents", "This brain", "seen through a peer" and "group".
  - The knowledge map says how many of the public entries it holds, and an empty map or network drops its legend and zeros. An empty network says how to connect one instead of an amber "Waiting".
  - On a tablet the topic index sits under the map, so the map keeps its size. Crowded labels stay near their topic, and two shortened labels never read the same.
  - System says each thing once: one health band, empty maps as a state rather than a fault, no repeated entity counts.
  - "What is this" says what a brain is; "What I hold" adds up the rest past four types; linked rows carry an arrow.

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.911

## 0.2.0-alpha.910

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.910

## 0.2.0-alpha.909

### Patch Changes

- [#1297](https://github.com/rizom-ai/brains/pull/1297) [`ad7eec6`](https://github.com/rizom-ai/brains/commit/ad7eec601ed0f88066c6fa6cc128b4ebf87b0753) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Search the brains yours is connected with, from your editor.

  - In Neovim, `:Brain search! tea ceremonies` searches your brain and every brain it is connected with. Their entries follow yours in the quickfix list, each marked with its brain (`@yeehaa.io  Tea Ceremonies`); Enter on one opens its page in the browser, or says it has none. `:Telescope rizom_brain search across=true` picks from the same.
  - A brain that does not answer within five seconds is named as not answering, and one past its limits as busy; your brain leaves a busy one alone until it takes searches again.
  - Only the words you typed leave your brain, never your notes. No AI model runs on either side.
  - Any brain may search yours: it finds your public, published entries, and your shared ones too when your brain trusts it, each as its title, the passage that matched and its page, never its text.
  - Your brain sets what being searched costs it: at most 60 searches an hour from any one brain (`a2a.searchesPerCallerPerHour`), and each counts against the daily allowance of public questions (`a2a.publicAsks`). Past either, a search is answered as busy.
  - `brain vault --json` takes `brains` on a `search` line (`all`, or a comma list of domains) and answers with what each brain found.

- Updated dependencies []:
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

## 0.2.0-alpha.907

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.907

## 0.2.0-alpha.906

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.906

## 0.2.0-alpha.905

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.905

## 0.2.0-alpha.904

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.904

## 0.2.0-alpha.903

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.903

## 0.2.0-alpha.902

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.902

## 0.2.0-alpha.901

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.901

## 0.2.0-alpha.900

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.900

## 0.2.0-alpha.899

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.899

## 0.2.0-alpha.898

### Patch Changes

- [#1282](https://github.com/rizom-ai/brains/pull/1282) [`cf08c46`](https://github.com/rizom-ai/brains/commit/cf08c46051d6499bb3331d0b2ae4716079f8e0d4) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Map legends now show exactly the marks each map draws. Each legend marker is drawn from the same definition the map draws with, instead of being guessed from the entry's wording:

  - Dashboard knowledge map: "High signal" is the hollow ring the map draws, not an amber dot, and "Background" is the small faint dot, not a ring. Published, Skill and Topic zone keep their marks, now at the map's relative sizes.
  - Dashboard agent proximity map (when no network widget draws it): "Pending review" is the purple circle the map draws, not an amber dot. "Second-order sighting" is the purple diamond. "Archived" is faded as on the map. "Constellation" is new in the legend, and "Other agents" appears when an agent with another status is on the map.
  - Network tab's agent map: the key draws the map's own marks instead of text symbols (lit bulbs for a person, a team and an organization, the faint trace of an archived agent), and now also lists pending review, second-order sightings and constellations.
  - The knowledge map drawn by the knowledge-map plugin: its legend lists the same categories as the dashboard's (Published, Skill, High signal, Background, Topic zone), each drawn with the plugin's own mark. Background marks were missing, published lacked its bright core, and the topic border was drawn dashed where the map draws a faint line.

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.898

## 0.2.0-alpha.897

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.897

## 0.2.0-alpha.896

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.896

## 0.2.0-alpha.895

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.895

## 0.2.0-alpha.894

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.894

## 0.2.0-alpha.893

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.893

## 0.2.0-alpha.892

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.892

## 0.2.0-alpha.891

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.891

## 0.2.0-alpha.890

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.890

## 0.2.0-alpha.889

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.889

## 0.2.0-alpha.888

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.888

## 0.2.0-alpha.887

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.887

## 0.2.0-alpha.886

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.886

## 0.2.0-alpha.885

### Patch Changes

- [#1256](https://github.com/rizom-ai/brains/pull/1256) [`fa887ff`](https://github.com/rizom-ai/brains/commit/fa887ff3af9052cd4d6f7d5ff1803b1be93ad9e1) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A person can rename their own passkeys, such as "MacBook" or "Phone", to tell them apart. On Studio's account page each passkey has a quiet Rename link beside its name: it turns the name into a field, Enter saves and Escape puts it back. A name is 1 to 60 characters. Nobody can rename another person's passkey. Administration shows the same name in People. A passkey that was never renamed keeps "Synced passkey" or "Device passkey".
- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.885

## 0.2.0-alpha.884

### Patch Changes

- [#1255](https://github.com/rizom-ai/brains/pull/1255) [`a147aaf`](https://github.com/rizom-ai/brains/commit/a147aafb11ad32ec8bfa53fd8e1845bac803aefd) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Signed-in sessions are named by the browser and system they signed in from, such as "Firefox on macOS" or "Chrome on Android". The brain keeps only that short name, never the full browser identification string. Studio's account page shows the name on each session, and the current session shows it next to its sign-in date. Sessions from before this change, or from a browser the brain doesn't recognize, keep today's wording.
- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.884

## 0.2.0-alpha.883

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.883

## 0.2.0-alpha.882

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.882

## 0.2.0-alpha.881

### Patch Changes

- [#1252](https://github.com/rizom-ai/brains/pull/1252) [`f567749`](https://github.com/rizom-ai/brains/commit/f567749b865fc1c1d6b91274b039e24cac15e704) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Studio's form editor can try the test. "Try it" opens a panel beside the parts: choose answers, or answer at random, and the brain scores the form as it is being edited, the way the site scores a submission. The panel shows each part's result with every type's points, each comparison's band and value, and the line a visitor would get. Nothing is saved or sent. When the draft breaks a rule the site needs, the panel names it. The forms package that takes the form's submissions does the scoring. Lines and the trial now read a comparison's bands as the site does: from the top, the first band whose least the value reaches.
- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.881

## 0.2.0-alpha.880

### Patch Changes

- [#1249](https://github.com/rizom-ai/brains/pull/1249) [`39e18a1`](https://github.com/rizom-ai/brains/commit/39e18a11d87bb343645f7112684561335d64e5af) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A brain's Matrix bot reads and answers encrypted rooms. The brain sets up the bot's encryption once and keeps its recovery key. On each start the bot chats on a fresh device, which the brain signs with the bot's cross-signing key, so Matrix apps trust it. Devices from earlier starts are removed. Matrix apps reject a device whose keys change, and the bot's crypto lives in memory, so the bot never reuses an old device. The chat starts once the bot's encryption is ready, trying again in the background meanwhile. The brain's homeserver now allows 20 successful password sign-ins per account, then one every 20 seconds, because the brain signs its bot in several times as it starts; the limits on wrong passwords and per address are unchanged.
- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.880

## 0.2.0-alpha.879

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.879

## 0.2.0-alpha.878

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.878

## 0.2.0-alpha.877

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.877

## 0.2.0-alpha.876

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.876

## 0.2.0-alpha.875

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.875

## 0.2.0-alpha.874

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.874

## 0.2.0-alpha.873

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.873

## 0.2.0-alpha.872

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.872

## 0.2.0-alpha.871

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.871

## 0.2.0-alpha.870

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.870

## 0.2.0-alpha.869

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.869

## 0.2.0-alpha.868

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.868

## 0.2.0-alpha.867

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.867

## 0.2.0-alpha.866

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.866

## 0.2.0-alpha.865

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.865

## 0.2.0-alpha.864

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.864

## 0.2.0-alpha.863

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.863

## 0.2.0-alpha.862

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.862

## 0.2.0-alpha.861

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.861

## 0.2.0-alpha.860

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.860

## 0.2.0-alpha.859

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.859

## 0.2.0-alpha.858

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.858

## 0.2.0-alpha.857

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.857

## 0.2.0-alpha.856

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.856

## 0.2.0-alpha.855

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.855

## 0.2.0-alpha.854

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.854

## 0.2.0-alpha.853

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.853

## 0.2.0-alpha.852

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.852

## 0.2.0-alpha.851

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.851

## 0.2.0-alpha.850

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.850

## 0.2.0-alpha.849

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.849

## 0.2.0-alpha.848

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.848

## 0.2.0-alpha.847

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.847

## 0.2.0-alpha.846

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.846

## 0.2.0-alpha.845

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.845

## 0.2.0-alpha.844

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.844

## 0.2.0-alpha.843

### Minor Changes

- [#1163](https://github.com/rizom-ai/brains/pull/1163) [`19896e0`](https://github.com/rizom-ai/brains/commit/19896e02417d44a40fb954ad2a67ffa23493e95b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Feeds carry each body as the site renders it: HTML, with links to entries resolved to their pages, images rendered, and every address absolute, instead of the Markdown source, which feed readers showed as `## ` headings and `[[…]]`. The site build hands extensions a `renderMarkdown` beside `generateEntityUrl`.

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.843

## 0.2.0-alpha.842

### Patch Changes

- Updated dependencies [[`9537af7`](https://github.com/rizom-ai/brains/commit/9537af7ec22a3dc90cb4d302982788bc9c625192)]:
  - @brains/utils@0.2.0-alpha.842

## 0.2.0-alpha.841

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.841

## 0.2.0-alpha.840

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.840

## 0.2.0-alpha.839

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.839

## 0.2.0-alpha.838

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.838

## 0.2.0-alpha.837

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.837

## 0.2.0-alpha.836

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.836

## 0.2.0-alpha.835

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.835

## 0.2.0-alpha.834

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.834

## 0.2.0-alpha.833

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.833

## 0.2.0-alpha.832

### Minor Changes

- [#1141](https://github.com/rizom-ai/brains/pull/1141) [`6d12a5d`](https://github.com/rizom-ai/brains/commit/6d12a5d3938c48f47957e2f85ab8c4209e20c973) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A public book's EPUB is kept as a document. The book makes it when the book or one of its sections changes, over one document per book, and the site build carries the kept file instead of rendering one; a book whose EPUB is not kept yet offers no download until the build after it is. An attachment provider may name what its output depends on (`key`), a document attachment may be an EPUB, and a media provider can read a container's members as stored. A brain composed with `book` needs `document` beside it.

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.832

## 0.2.0-alpha.831

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.831

## 0.2.0-alpha.830

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.830

## 0.2.0-alpha.829

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.829

## 0.2.0-alpha.828

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.828

## 0.2.0-alpha.827

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.827

## 0.2.0-alpha.826

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.826

## 0.2.0-alpha.825

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.825

## 0.2.0-alpha.824

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.824

## 0.2.0-alpha.823

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.823

## 0.2.0-alpha.822

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.822

## 0.2.0-alpha.821

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.821

## 0.2.0-alpha.820

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.820

## 0.2.0-alpha.819

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.819

## 0.2.0-alpha.818

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.818

## 0.2.0-alpha.817

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.817

## 0.2.0-alpha.816

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.816

## 0.2.0-alpha.815

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.815

## 0.2.0-alpha.814

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.814

## 0.2.0-alpha.813

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.813

## 0.2.0-alpha.812

### Minor Changes

- [#1108](https://github.com/rizom-ai/brains/pull/1108) [`bcc97a0`](https://github.com/rizom-ai/brains/commit/bcc97a0dec23b6c283bbec9ffe365490c4ef2662) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A sync client's person can ask the brain from their notes app.

  - `agent:ask` and `agent:ask-confirm` in `@brains/contracts`: one turn with the agent, and a yes or no to a change it waits to make, for a person who reached the brain a way that holds no agent. Web Chat answers both: it runs the turn as that person, in a conversation of theirs that it made (an id the asker names is continued only when it exists and is theirs), with the entry they have open framed as reference material it cannot break out of. Chat stays for admins and trusted people.
  - `POST /dav/.brain/ask` with `{ question, conversation?, path? }` and `POST /dav/.brain/ask/confirm` with `{ conversation, approval, confirmed }`, for sync clients with an app password that may save. The drive says who is asking and reads the open file at their scope. The answer is the text, each source as its file on the drive where the asker may see one, and each waiting change by its summary; a change's arguments and a failed turn's error text stay in the brain. Bodies and ids are bounded.
  - Conversations asked this way are recorded under the interface type `obsidian`.
  - The Rizom Brain plugin for Obsidian has an "Ask your brain" panel that uses both, and saves a captured web address as a link through it.

- [#1105](https://github.com/rizom-ai/brains/pull/1105) [`d23cae4`](https://github.com/rizom-ai/brains/commit/d23cae458380fee94c98efd06f25c297f5b86635) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A sync client's person can publish an entry from their notes app.

  - `publish:request` in `@brains/contracts`: publish one entry now, as a person. The publishing pipeline answers it with what its publish action does once confirmed: the person must be an admin, as for that action, and hold the publish permission; the entry must be public, complete and not yet published; and its provider publishes it. Why not, when not, is passed on.
  - `POST /dav/.brain/publish` with `{ "path": "<file>" }`, for sync clients with an app password that may save: the drive names the entry the file is and sends that request. It is the only thing a POST does on the drive, and WebDAV clients are not told of it. Its body is bounded, and nothing below `.brain/` can be locked.
  - The Rizom Brain plugin for Obsidian has a "Publish this entry" command that uses it.

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.812

## 0.2.0-alpha.811

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.811

## 0.2.0-alpha.810

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.810

## 0.2.0-alpha.809

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.809

## 0.2.0-alpha.808

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.808

## 0.2.0-alpha.807

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.807

## 0.2.0-alpha.806

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.806

## 0.2.0-alpha.805

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.805

## 0.2.0-alpha.804

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.804

## 0.2.0-alpha.803

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.803

## 0.2.0-alpha.802

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.802

## 0.2.0-alpha.801

### Minor Changes

- [#1083](https://github.com/rizom-ai/brains/pull/1083) [`5e2c373`](https://github.com/rizom-ai/brains/commit/5e2c3736ff82b900ecfb6f689fe067b94cb4766c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Ask beside the editor, and the selection bar folds into it.

  - Ask (⌘J, or the Ask button in the editor's head; on a phone, in the bar below the writing) opens Chat beside the open entry, already about it. The conversation is the entry's own: one per person and entry, and full-page Chat shows it too.
  - Selecting a passage makes Ask about the selection. Review, Fact-check, Related and Rewrite are starters, as the rewrite bar's presets were, and the bar above the body is gone.
  - Who to ask is picked in the panel: your brain, or a brain you are connected to, which answers from what it has published.
  - An answer can propose text for one of the entry's fields, the body or the selection. A proposal is a card with Apply or Replace selection; it puts the text in the draft, and nothing is stored until you save.
  - Web Chat takes an open entry as a conversation's context, read through Studio as the asker may read it, and tells the model how to propose a field's text.

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.801

## 0.2.0-alpha.800

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.800

## 0.2.0-alpha.799

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.799

## 0.2.0-alpha.798

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.798

## 0.2.0-alpha.797

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.797

## 0.2.0-alpha.796

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.796

## 0.2.0-alpha.795

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.795

## 0.2.0-alpha.794

### Minor Changes

- [#1075](https://github.com/rizom-ai/brains/pull/1075) [`6cf28c6`](https://github.com/rizom-ai/brains/commit/6cf28c6fe5e38b4569b4ff0dc9b328cff20c0205) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Studio lists what a collection holds.

  - A series or a topic lists its entries when opened, and its row in the list says how many it holds ("12 posts"). A series' members are the entries in its Series group. A topic's are worked out by the topics plugin from extraction's votes, the same sources the topic distribution counts.
  - Which types are collections now comes from their registrations: a type with a member group, or one whose plugin answers the new `collectionTypesContract` and `collectionMembersContract`. The hardcoded name list is gone, so projects are no longer treated as a collection.
  - Library lists its types as one list ordered by recent use, without the Content and Collections headings.

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.794

## 0.2.0-alpha.793

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.793

## 0.2.0-alpha.792

### Patch Changes

- [#1073](https://github.com/rizom-ai/brains/pull/1073) [`a52afd8`](https://github.com/rizom-ai/brains/commit/a52afd851a87a7333c51dfec485d59136dbf418e) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A brain answers another brain's Matrix bot only when that bot mentions it. Matrix marks everyone but a brain's own bot as unknown, so a peer brain's bot, `@_brain` on its own server, counted as a person: once it mentioned a brain in their shared room, that brain answered everything it said after, and two brains could keep answering each other. A brain's bot on any server is now a bot to routing, like a bot on Discord or Slack.
- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.792

## 0.2.0-alpha.791

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.791

## 0.2.0-alpha.790

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.790

## 0.2.0-alpha.789

### Minor Changes

- [#1070](https://github.com/rizom-ai/brains/pull/1070) [`a5be1aa`](https://github.com/rizom-ai/brains/commit/a5be1aa11f9f800c98551ee091ac3ef6fb397158) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A post joins a series through the Series group.

  - A post holds `series`, a list of one series name, in place of `seriesName` and `seriesIndex`. Content with the old fields must be converted: `seriesName: X` becomes `series: [X]`, and `seriesIndex` is removed. The old fields are no longer read.
  - A post's place in its series is worked out, not stored: published posts in order of publication, then drafts in the order they were made. The series page, "Part X of N", the blog lists and the Bluesky record all use this order.
  - A collection type can bring its own group with `memberGroup`. The series type brings Series, offered over the types that declare `series` as a list of names, so Studio lists each series with its member count, and choosing a post's series is the same as choosing any group.
  - A type's `list` view can read other entries, so a listed post knows its place in its series.

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.789

## 0.2.0-alpha.788

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.788

## 0.2.0-alpha.787

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.787

## 0.2.0-alpha.786

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.786

## 0.2.0-alpha.785

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.785

## 0.2.0-alpha.784

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.784

## 0.2.0-alpha.783

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.783

## 0.2.0-alpha.782

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.782

## 0.2.0-alpha.781

### Patch Changes

- [#1060](https://github.com/rizom-ai/brains/pull/1060) [`b1b08de`](https://github.com/rizom-ai/brains/commit/b1b08de76f5779cbb32b6f0d0e5e5f20a798f7ab) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A brain can hold a seminar: with the `seminar` capability added, the owner's `seminar_hold` tool puts one question to every approved peer at once, the chair (the brain itself) reads their openings and decides whose stands, the others are asked to answer him from a work of their own, he answers them, and the chair closes with where they meet. Every peer's turn is kept verbatim, with the sources it returned, and every follow-up as the chair wrote it, as a draft `seminar`. Nobody edits a seminar: the owner reads it, redoes a draft from the chair's turn or from the closing (`seminar_hold` with `seminar` and `from`), and publishes it. A peer that does not answer is recorded with the reason. `plugins.seminar.guidance` tells the chair what it should know of its peers, such as the works a peer's brain does not hold. A site reads seminars through the `seminar:entities` data source. Turns reach peers through a new A2A turn contract, which sends the message as written, carries up to 32,000 characters and has its own budget, `turnTimeoutMs` (90 seconds by default).
- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.781

## 0.2.0-alpha.780

### Patch Changes

- [#1061](https://github.com/rizom-ai/brains/pull/1061) [`f9aae55`](https://github.com/rizom-ai/brains/commit/f9aae553b12c1de03839ef758e1321cf6b86c5cc) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A fleet cohort can name the `matrix` bundle. The canonical bundle ids now live in one list in `@brains/contracts`, which the brain's model is pinned to by a test and the fleet's cohort schema reads, so a new bundle is named in one place. `brains-ops init` scaffolds `deploy/scripts/reload-homeserver.ts`.
- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.780

## 0.2.0-alpha.779

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.779

## 0.2.0-alpha.778

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.778

## 0.2.0-alpha.777

### Patch Changes

- [#1055](https://github.com/rizom-ai/brains/pull/1055) [`0a8b563`](https://github.com/rizom-ai/brains/commit/0a8b5632c175ac618101aed5ae9fa727a6408743) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The brain provisions its own Matrix homeserver: nobody sets a Matrix secret. `matrix-server` writes the homeserver's configuration and secrets into the directory it shares with the homeserver (`MATRIX_DATA_DIR`), keeps them across restarts, and answers the bot's credentials over `matrix:bot-credentials`, which the chat interface asks for when its config names no password. Chat keeps trying to start until the bot can log in, so a homeserver that comes up after the brain is picked up without a restart. A deploy whose brain.yaml includes the `matrix` bundle runs Tuwunel as a Kamal accessory on `/opt/brain-matrix`, restarts it when the brain writes it a new configuration, and takes an online backup of it before each deploy. The homeserver now listens on port 6167; `MATRIX_REGISTRATION_TOKEN` and `MATRIX_OIDC_CLIENT_SECRET` are gone.
- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.777

## 0.2.0-alpha.776

### Patch Changes

- [#1053](https://github.com/rizom-ai/brains/pull/1053) [`fab1f73`](https://github.com/rizom-ai/brains/commit/fab1f73985b8fc7f63f332f252d233b20c5f4be5) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A brain can talk on Matrix. The chat interface gains a `matrix` platform on Beeper's Chat SDK adapter, configured by `MATRIX_BASE_URL`, `MATRIX_USER_ID` and `MATRIX_PASSWORD`; it answers direct messages, posts approvals as text, and delivers invitations and notifications to a Matrix user by DM. The new `matrix` bundle adds the `matrix-server` plugin, which fronts a Tuwunel homeserver at the brain's own domain: it forwards `/_matrix`, serves the Matrix well-known documents, registers the brain's bot, and lets people sign in to the homeserver with their brain account, which records their Matrix id as theirs. Each peer brain trusted at `trusted` gets a room open only to the two servers, and the bot joins a room only when a trusted peer's bot invites it. A provisioned OAuth client can declare the identity its sign-ins prove, a notification recipient can be a Matrix user, and `a2a:peer-trust-changed` is broadcast when a peer's trust changes.
- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.776

## 0.2.0-alpha.775

### Patch Changes

- [#1051](https://github.com/rizom-ai/brains/pull/1051) [`8158b6a`](https://github.com/rizom-ai/brains/commit/8158b6a3d2153258161cc3781a5fe31de74e94a2) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A brain is an OpenID Connect provider. A sign-in that asks for `openid` gets a signed ID token, carrying the authorization request's `nonce` and, with `profile`, the person's name and `preferred_username`. `/userinfo` returns the same claims for an `openid` access token, and `/.well-known/openid-configuration` describes the provider. A person's `preferred_username` is derived from their display name on first use and never changes afterward. A plugin can register a confidential OAuth client under an id and secret it chooses with `provisionOAuthClient`, and such a client is never pruned.
- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.775

## 0.2.0-alpha.774

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.774

## 0.2.0-alpha.773

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.773

## 0.2.0-alpha.772

### Patch Changes

- [#1048](https://github.com/rizom-ai/brains/pull/1048) [`08e8ee5`](https://github.com/rizom-ai/brains/commit/08e8ee536d674ee23a1abb5fd0d0a8205a12a3d4) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Whether a brain may contact a peer is decided by runtime state, not by the peer's entry in the content repo. An agent's `status` shows the approval and no longer grants it: an entry edited to `approved` without one is put back to `discovered`, and the A2A client refuses the peer. Peers approved before this release keep their approval.

  `agent_set_trust_level` becomes `agent_set_standing`, the one tool for a peer's standing in both directions: `contact` approves, restores or archives a peer, and `level` grants or revokes inbound trust as before. Approving or archiving through `system_update` no longer has any effect. Connecting a new peer and the Inbox's connect action record the approval the same way.

  A brain serves the entities its owner marked `shared` to a peer it trusts, over a declared A2A extension (`https://rizom.ai/ext/entity-sharing/v1`): a signed `message/send` names one entity by type and id, and is answered before any model sees it. Every miss is the same `404`. An admin reads one with the new `agent_shared_entities` tool, whose `show` returns the entity's text and stores nothing.

- [#1048](https://github.com/rizom-ai/brains/pull/1048) [`74901a1`](https://github.com/rizom-ai/brains/commit/74901a1e43935e5e64ecaab090c0824689bf0631) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A brain can keep a read-only copy of an entity a peer shares with it. `agent_shared_entities` gains `list`, which names what a peer shares with this brain, `take`, which saves the copy after confirmation, and `drop`, which removes it. A copy is stored as its own `shared-copy` type, apart from the brain's own entities, and only when the document fits the brain's own schema for its type. It is readable by the brain's trusted users and never by the public, cannot be edited, is kept out of the content repo, and is never served onward.

  The owner signs what it serves: the document's hash with its type, id and the time, using its A2A key. The asking brain refuses an answer whose hash or signature does not check out against the peer it asked, and keeps the signature with the copy.

  A daily check keeps copies current. When the owner stops sharing an entity, its copy's text is erased and a stub stays with the title, the source and the signed hash; an unreachable owner changes nothing. Archiving a peer with `agent_set_standing` erases the copies taken from it, and its confirmation says how many.

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.772

## 0.2.0-alpha.771

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.771

## 0.2.0-alpha.770

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.770

## 0.2.0-alpha.769

### Patch Changes

- [#1028](https://github.com/rizom-ai/brains/pull/1028) [`f388015`](https://github.com/rizom-ai/brains/commit/f3880158840d002dfd99e8f776302f36b63b2a76) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A brain mounted as a drive and opened as an Obsidian vault keeps the vault's settings. Obsidian's `.obsidian` folder was a temporary item like any other hidden folder, gone ten minutes after its last use and on every restart, so the vault forgot its open tabs, settings and plugins. It is now stored per person with the brain's runtime state, 32 MiB at most, and is there after a restart and from that person's other devices. Other hidden folders stay temporary.

  Renaming a note's file on the drive renames the note. The brain had no rename: a file name was an id fixed at creation, and the drive refused the request, which left a mount showing a name the brain did not have. A note is now renamed in one step that keeps its text, metadata, visibility, creation date and embedding, announced as `entity:renamed` rather than as a delete and a create. Its file in `brain-data/` moves with it. Other types keep their names.

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.769

## 0.2.0-alpha.768

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.768

## 0.2.0-alpha.767

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.767

## 0.2.0-alpha.766

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.766

## 0.2.0-alpha.765

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.765

## 0.2.0-alpha.764

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.764

## 0.2.0-alpha.763

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.763

## 0.2.0-alpha.762

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.762

## 0.2.0-alpha.761

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.761

## 0.2.0-alpha.760

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.760

## 0.2.0-alpha.759

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.759

## 0.2.0-alpha.758

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.758

## 0.2.0-alpha.757

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.757

## 0.2.0-alpha.756

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.756

## 0.2.0-alpha.755

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.755

## 0.2.0-alpha.754

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.754

## 0.2.0-alpha.753

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.753

## 0.2.0-alpha.752

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.752

## 0.2.0-alpha.751

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.751

## 0.2.0-alpha.750

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.750

## 0.2.0-alpha.749

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.749

## 0.2.0-alpha.748

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.748

## 0.2.0-alpha.747

### Patch Changes

- [#1003](https://github.com/rizom-ai/brains/pull/1003) [`2aaa9d1`](https://github.com/rizom-ai/brains/commit/2aaa9d14fb6facf57d4767663729d8e983428f9a) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A file in `brain-data/` edited while its entry also changed in the brain no longer loses silently, and no longer overwrites the newer entry. Directory sync now records the version a file and its entry last agreed on. An edited file over an unchanged entry imports as before; when both changed, the entry stays, the file's text is kept as a conflict in the Inbox, and the file is rewritten with the brain's version. From the Inbox the losing version can be applied over the current one or dismissed, with a diff between the two. A file that was removed while its entry changed deletes nothing and is written back. The new `conflict` entity type is part of the core bundle; it is never public, stays out of search, and cannot be written from Studio, chat or MCP. Directory sync refuses to start in a brain without it.

  A git pull no longer lets the remote overwrite what the brain changed. Changes to different parts of a file merge; where both changed the same lines the brain's version stays and the remote's is kept as a conflict in the Inbox. A file the remote deleted while the brain changed it is kept. A checkout that shares no history with its remote still takes the remote's version.

  A drive save that names no version (rclone, Finder, Explorer) is now based on the version that mount last read or saved. Over a newer version it is kept as a conflict and answered as saved, so the client does not retry it and the newer version is not overwritten; a delete over a newer version is refused with 409. Saves that name their version with `If-Match` still get 412. The drive refuses to start in a brain without the `conflict` type.

  A Studio save over a version that changed since the editor opened it is kept as a conflict in the Inbox before it is refused, so closing the tab no longer loses it. The save and its version check are now one write, and a save that names no version is refused. A save that changes nothing stays a save.

  Background work no longer overwrites an edit made while it was running. Recording a completed or failed publish, setting a stock photo as cover, numbering mail in a thread, refreshing or archiving a discovered agent and merging directory introducers now write only over the version they read, and make their change again on the current version when it moved on. A topic merge synthesized from a version that changed since is dropped and reviewed again on a later run.

  An image file in `brain-data/` or an image saved through the drive never replaces a newer image the brain holds: the file is put back as the brain's image, and the drive refuses the save.

  From the editor's comparison, the person whose save was refused can settle it there: save their kept version over the latest, or take the latest, which removes the conflict from the Inbox. An editor can resolve only a conflict that holds their own save; an admin can resolve any.

- Updated dependencies [[`2aaa9d1`](https://github.com/rizom-ai/brains/commit/2aaa9d14fb6facf57d4767663729d8e983428f9a)]:
  - @brains/utils@0.2.0-alpha.747

## 0.2.0-alpha.746

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.746

## 0.2.0-alpha.745

### Patch Changes

- [#1001](https://github.com/rizom-ai/brains/pull/1001) [`0875c14`](https://github.com/rizom-ai/brains/commit/0875c14c126c95e76cc5c9df7401a44412a4ef9b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A brain can describe an image for its alt text. The new `image:image-describe` job asks the image-reading model (the configured local `visionModel`, else a cloud model, which reads images itself) for one sentence of at most 125 characters, and stores it with `altSource: "generated"`. Alt text the owner wrote (`altSource: "owner"`) is never replaced; SVG images and brains with no model that reads images keep their fallback. Entity jobs reach the model through `images.canDescribe()` and `images.describe()`.
- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.745

## 0.2.0-alpha.744

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.744

## 0.2.0-alpha.743

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.743

## 0.2.0-alpha.742

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.742

## 0.2.0-alpha.741

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.741

## 0.2.0-alpha.740

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.740

## 0.2.0-alpha.739

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.739

## 0.2.0-alpha.738

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.738

## 0.2.0-alpha.737

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.737

## 0.2.0-alpha.736

### Patch Changes

- [#990](https://github.com/rizom-ai/brains/pull/990) [`1692317`](https://github.com/rizom-ai/brains/commit/16923178f2424787d96961720f56f0a0ebaa1ab2) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A brain can be mounted as a network drive. The new opt-in `webdav` plugin (`add: [webdav]`) serves the brain's entities over WebDAV on `/dav`, as the folders and files `brain-data/` holds, at the visibility of the person signed in: anything they may not see is not listed and answers 404. A mount signs in with an app password, created in Studio under Account → Drive: a generated username and password shown once, read-only unless saving is allowed when it is created, valid for the drive only, expiring after a year, revocable, and refused over plain HTTP except on localhost. Saving, creating and deleting a markdown file through the drive go through the type's validation, the entity action and visibility policies and a stale-write check, as a Studio edit does; an image file in `image/` is stored as an asset with its image entity, as a file imported from `brain-data/` is; editors' temporary files and new empty folders are held per person in memory and never become entities. The drive offers WebDAV class 2 locks, which macOS Finder and Windows need to mount it writable. Renaming files and saving documents are not offered. The tab shows the drive address and the steps for GNOME Files and rclone. Web routes may now declare `HEAD` and the WebDAV methods, and entity file placement moved from directory-sync into the shared `@brains/entity-placement` package with no change to any path.
- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.736

## 0.2.0-alpha.735

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.735

## 0.2.0-alpha.734

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.734

## 0.2.0-alpha.733

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.733

## 0.2.0-alpha.732

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.732

## 0.2.0-alpha.731

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.731

## 0.2.0-alpha.730

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.730

## 0.2.0-alpha.729

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.729

## 0.2.0-alpha.728

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.728

## 0.2.0-alpha.727

### Patch Changes

- [#966](https://github.com/rizom-ai/brains/pull/966) [`a57b365`](https://github.com/rizom-ai/brains/commit/a57b365b06adc462b6c4323d17e7046119f0a90b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Notes come in two levels. A `refined-note` is one worked-out note written from one or more plain notes, which it replaces: `system_generate` with `prompt-from-source`, `entityType: "refined-note"` and the note as source writes a title, a one-sentence summary and a body from the note's text, saves it under `refined-note/`, no more visibly than the note, and then deletes the note. The confirmation names the note and says it will be removed; a caller who may not delete notes gets the delete permission error, and a failed generation keeps the note. A refined note must state its `title` and `summary`. It is in the `core` bundle; on a team brain creating and updating one needs Trusted, deleting one Admin, as for a note.

  `prompt` is optional on `prompt-from-source` for every type: without it the entity is written from the source alone, and its id is taken from the source's id. A type that uses its sources up is named after its first source with a prompt too, since there the prompt directs the writing and names nothing. The operation also takes `additionalSourceIds`, further sources of the same type, so one entity can be written from several: one refined note from three notes, with one confirmation that names all three.

  A type declares the source types its generation uses up with `config.consumesSources`. The runtime deletes those sources after the generated entity is saved, as the requester and under their delete policy, and `system_generate` refuses a source of any other type for it. A source that could not be deleted fails the job, which keeps what it wrote and names the source.

  A type declares that its records must belong somewhere with `config.requiresGroupingMembership`. Where at least one grouping applies to the type, every create and update is refused unless the file states a value in one of them; a brain with no grouping for the type asks nothing more, and a generation's placeholder is exempt. A generation of such a type that states no membership is placed by the runtime: the brain chooses one grouping and one value, from the values a closed grouping allows or the values an open one holds. A refined note declares it. A grouping in the registry now carries `multiple` and `values`, which Studio publishes from its definitions.

  Studio's library refines by hand. In a collection whose entries can be refined, each row's number is the mark it is picked with; while entries are picked the page's action is Refine instead of New, and one confirmation lists the picked entries, takes an optional direction and says they will be removed. Studio then moves to where the refined entry is written and says so until it is, and a refusal is shown in the brain's words with nothing changed. `POST /studio/api/refine` carries it, and the type list states `refinesInto` for a collection the signed-in person may refine. The system answers `generate:from-sources` on the bus with the same confirmation and refusals as `system_generate`; an approval runs only the request it was given for, so a direction stated after the confirmation opened is asked for again before it runs.

  An entity named by the name it was saved under is found when that name survives only as its id: `system_get`, `system_update`, `system_delete` and a generation's source resolve "Dashboard drop-off" to the plain note `dashboard-drop-off`, whose file states no title. An entry titled exactly so still wins.

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.727

## 0.2.0-alpha.726

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.726

## 0.2.0-alpha.725

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.725

## 0.2.0-alpha.724

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.724

## 0.2.0-alpha.723

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.723

## 0.2.0-alpha.722

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.722

## 0.2.0-alpha.721

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.721

## 0.2.0-alpha.720

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.720

## 0.2.0-alpha.719

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.719

## 0.2.0-alpha.718

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.718

## 0.2.0-alpha.717

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.717

## 0.2.0-alpha.716

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.716

## 0.2.0-alpha.715

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.715

## 0.2.0-alpha.714

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.714

## 0.2.0-alpha.713

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.713

## 0.2.0-alpha.712

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.712

## 0.2.0-alpha.711

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.711

## 0.2.0-alpha.710

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.710

## 0.2.0-alpha.709

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.709

## 0.2.0-alpha.708

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.708

## 0.2.0-alpha.707

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.707

## 0.2.0-alpha.706

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.706

## 0.2.0-alpha.705

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.705

## 0.2.0-alpha.704

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.704

## 0.2.0-alpha.703

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.703

## 0.2.0-alpha.702

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.702

## 0.2.0-alpha.701

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.701

## 0.2.0-alpha.700

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.700

## 0.2.0-alpha.699

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.699

## 0.2.0-alpha.698

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.698

## 0.2.0-alpha.697

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.697

## 0.2.0-alpha.696

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.696

## 0.2.0-alpha.695

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.695

## 0.2.0-alpha.694

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.694

## 0.2.0-alpha.693

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.693

## 0.2.0-alpha.692

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.692

## 0.2.0-alpha.691

### Patch Changes

- [#812](https://github.com/rizom-ai/brains/pull/812) [`dd6b1c7`](https://github.com/rizom-ai/brains/commit/dd6b1c722f7502a7fcfb2915a35dbf578a136298) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Switching guest chat on or off builds the site again, so the homepage Ask box appears or goes with the switch. The site rendered the box from a record Web Chat updates on each switch, but builds only followed entity changes, so the box waited for the next content edit or restart. Web Chat now sends the `siteBuildRequestContract` command after updating the record, and the site builder builds every environment it has already built, as it does after a start.
- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.691

## 0.2.0-alpha.690

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.690

## 0.2.0-alpha.689

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.689

## 0.2.0-alpha.688

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.688

## 0.2.0-alpha.687

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.687

## 0.2.0-alpha.686

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.686

## 0.2.0-alpha.685

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.685

## 0.2.0-alpha.684

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.684

## 0.2.0-alpha.683

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.683

## 0.2.0-alpha.682

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.682

## 0.2.0-alpha.681

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.681

## 0.2.0-alpha.680

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.680

## 0.2.0-alpha.679

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.679

## 0.2.0-alpha.678

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.678

## 0.2.0-alpha.677

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.677

## 0.2.0-alpha.676

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.676

## 0.2.0-alpha.675

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.675

## 0.2.0-alpha.674

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.674

## 0.2.0-alpha.673

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.673

## 0.2.0-alpha.672

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.672

## 0.2.0-alpha.671

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.671

## 0.2.0-alpha.670

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.670

## 0.2.0-alpha.669

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.669

## 0.2.0-alpha.668

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.668

## 0.2.0-alpha.667

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.667

## 0.2.0-alpha.666

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.666

## 0.2.0-alpha.665

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.665

## 0.2.0-alpha.664

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.664

## 0.2.0-alpha.663

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.663

## 0.2.0-alpha.662

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.662

## 0.2.0-alpha.661

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.661

## 0.2.0-alpha.660

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.660

## 0.2.0-alpha.659

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.659

## 0.2.0-alpha.658

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.658

## 0.2.0-alpha.657

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.657

## 0.2.0-alpha.656

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.656

## 0.2.0-alpha.655

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.655

## 0.2.0-alpha.654

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.654

## 0.2.0-alpha.653

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.653

## 0.2.0-alpha.652

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.652

## 0.2.0-alpha.651

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.651

## 0.2.0-alpha.650

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.650

## 0.2.0-alpha.649

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.649

## 0.2.0-alpha.648

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.648

## 0.2.0-alpha.647

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.647

## 0.2.0-alpha.646

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.646

## 0.2.0-alpha.645

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.645

## 0.2.0-alpha.644

### Patch Changes

- [#840](https://github.com/rizom-ai/brains/pull/840) [`916c62b`](https://github.com/rizom-ai/brains/commit/916c62b52017fe7c34a1ee46bd7d07f3d3d28763) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A bus contract's failure reaches the asker in its public form. `BusResult`'s `failed` carries `error: SdkErrorData` (`{ code, message }`) and `BusCollection.failures` is `SdkErrorData[]`: an owner that throws an `SdkError` keeps its code and public message, any other error is `handler_failed`, an answer outside the contract is `invalid_response` and an invalid request `invalid_input`. The message a failure was thrown with stays in the owner's log. Askers that pass a failure on raise it again with `sdkErrorFrom`, keeping its code. The A2A ask and call owners report a directory refusal as `permission_denied`, a timeout as `deadline_exceeded` and a peer's refusal in its own words, cut to the public bound with `clipPublicMessage`; Studio's workspace host refuses a reserved id as `invalid_input` and a taken one as `conflict`. Studio's ask-agent route answers a failure with `{ error, code }` and the code's HTTP status, and `network_ask` gives each unanswered peer's public message as its reason.

- [#840](https://github.com/rizom-ai/brains/pull/840) [`d697803`](https://github.com/rizom-ai/brains/commit/d697803dd88bad270aeca682009b91e3ba678fcd) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `notifications:send` answers a refusal as data instead of failing: `{ status: "failed", failure: "recipient-missing" | "transport-missing" | "delivery-failed", transportCode? }`, validated by the shared contract, with a transport's short failure code kept only when it carries no free text. A fault in a transport still fails the request. Contact reads the reason from the answer rather than matching the failure's message text, and `notificationFailureCode` is gone.

- [#840](https://github.com/rizom-ai/brains/pull/840) [`4a8d3c7`](https://github.com/rizom-ai/brains/commit/4a8d3c708b793f738f7fb95d29b7d9254ccacee6) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A literal returned inline from a `defineTool` `execute` keeps its literal type, with or without parameters, so an enum value in the output no longer needs a cast. A tool's `confirmation` may be a function of its parsed input. A service tool's failure reaches its caller in its public form, `{ success: false, code, error }`: an `SdkError`'s code and `publicMessage`, or else the code's standard message, never the message a failure was thrown with, which stays in the brain's debug log. Refused input is `invalid_input`, and its message names each offending path and why, as main's class tools always have, cut between whole issues to the 1024-character public bound; another error from `execute` is `handler_failed`, an answer outside the output schema is `invalid_response`, and a call whose caller has gone is `cancelled`. Content-generation limits keep their message as `invalid_input`.

- [#840](https://github.com/rizom-ai/brains/pull/840) [`4f8e07e`](https://github.com/rizom-ai/brains/commit/4f8e07ea9afdd7aea384403373287698ae4371e0) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `defineServicePlugin` now takes two arguments: a header with the package's `id`, `config`, `accountSettings` and `setup`, and the behavior that reads the state `setup` returns, whose slots may be written in any order; a behavior slot written into the header is refused. `setup` is given `runtimeState({ namespace, schema })`, a store qualified by the owning package so two packages naming the same namespace never share a record. `@rizom/brain/services` exports `SdkError`, `SdkErrorCode`, `SdkErrorData`, `sdkErrorCodeSchema` and `sdkErrorSchema`: a coded failure whose code survives every boundary and whose diagnostic message stays local. Runtime state now stores the schema's input and parses it at every read, so a transforming schema no longer fails on a stored value; a value that does not survive a JSON round trip is refused before it is written, and `compareAndSet` compares the expected value with the stored value as read, answering `false` rather than throwing for one the schema would refuse. Namespaces may be up to 512 characters, and a scoped store is a frozen handle that exposes no storage internals.
- Updated dependencies [[`7963f25`](https://github.com/rizom-ai/brains/commit/7963f256c4c11009fd333643bffc805a0e9119d8), [`4a8d3c7`](https://github.com/rizom-ai/brains/commit/4a8d3c708b793f738f7fb95d29b7d9254ccacee6)]:
  - @brains/utils@0.2.0-alpha.644

## 0.2.0-alpha.643

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.643

## 0.2.0-alpha.642

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.642

## 0.2.0-alpha.641

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.641

## 0.2.0-alpha.640

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.640

## 0.2.0-alpha.639

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.639

## 0.2.0-alpha.638

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.638

## 0.2.0-alpha.637

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.637

## 0.2.0-alpha.636

### Patch Changes

- [#831](https://github.com/rizom-ai/brains/pull/831) [`11b7280`](https://github.com/rizom-ai/brains/commit/11b72805aacd377e1ea1db3b36109c57c541eca5) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The authoring surface moves into a new `@brains/sdk` package, and the `@rizom/brain`, `/plugins`, `/entities`, `/services`, `/interfaces` and `/templates` entries re-export it. The published surface is unchanged. `defineBrain`, `defineBundle`, `use` and the brain-definition contract move from `@brains/app` into the SDK, and `reasoningEffortSchema` now lives once in `@brains/contracts`.
- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.636

## 0.2.0-alpha.635

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.635

## 0.2.0-alpha.634

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.634

## 0.2.0-alpha.633

### Patch Changes

- [#828](https://github.com/rizom-ai/brains/pull/828) [`a449334`](https://github.com/rizom-ai/brains/commit/a449334d9d2fd31f95a161444008e3ab5b959891) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A new opt-in `oauth-broker` plugin lets brains connect LinkedIn without their own LinkedIn app. One central brain holds the shared app and its single callback; each instance brain configures `plugins.linkedin-import.broker` (`url`, `instanceId`, `secret`, `returnUri` ending at `/linkedin/oauth/broker/return`) in place of `oauth`. Connecting starts at the broker, LinkedIn returns to the broker, and the broker sends the owner back with a two-minute, single-use grant that only that instance can redeem for the token. Each instance may start ten connections per ten minutes.
- Updated dependencies [[`a449334`](https://github.com/rizom-ai/brains/commit/a449334d9d2fd31f95a161444008e3ab5b959891)]:
  - @brains/utils@0.2.0-alpha.633

## 0.2.0-alpha.632

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.632

## 0.2.0-alpha.631

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.631

## 0.2.0-alpha.630

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.630

## 0.2.0-alpha.629

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.629

## 0.2.0-alpha.628

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.628

## 0.2.0-alpha.627

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.627

## 0.2.0-alpha.626

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.626

## 0.2.0-alpha.625

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.625

## 0.2.0-alpha.624

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.624

## 0.2.0-alpha.623

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.623

## 0.2.0-alpha.622

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.622

## 0.2.0-alpha.621

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.621

## 0.2.0-alpha.620

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.620

## 0.2.0-alpha.619

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.619

## 0.2.0-alpha.618

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.618

## 0.2.0-alpha.617

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.617

## 0.2.0-alpha.616

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.616

## 0.2.0-alpha.615

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.615

## 0.2.0-alpha.614

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.614

## 0.2.0-alpha.613

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.613

## 0.2.0-alpha.612

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.612

## 0.2.0-alpha.611

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.611

## 0.2.0-alpha.610

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.610

## 0.2.0-alpha.609

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.609

## 0.2.0-alpha.608

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.608

## 0.2.0-alpha.607

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.607

## 0.2.0-alpha.606

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.606

## 0.2.0-alpha.605

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.605

## 0.2.0-alpha.604

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.604

## 0.2.0-alpha.603

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.603

## 0.2.0-alpha.602

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.602

## 0.2.0-alpha.601

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.601

## 0.2.0-alpha.600

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.600

## 0.2.0-alpha.599

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.599

## 0.2.0-alpha.598

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.598

## 0.2.0-alpha.597

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.597

## 0.2.0-alpha.596

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.596

## 0.2.0-alpha.595

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.595

## 0.2.0-alpha.594

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.594

## 0.2.0-alpha.593

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.593

## 0.2.0-alpha.592

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.592

## 0.2.0-alpha.591

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.591

## 0.2.0-alpha.590

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.590

## 0.2.0-alpha.589

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.589

## 0.2.0-alpha.588

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.588

## 0.2.0-alpha.587

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.587

## 0.2.0-alpha.586

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.586

## 0.2.0-alpha.585

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.585

## 0.2.0-alpha.584

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.584

## 0.2.0-alpha.583

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.583

## 0.2.0-alpha.582

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.582

## 0.2.0-alpha.581

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.581

## 0.2.0-alpha.580

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.580

## 0.2.0-alpha.579

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.579

## 0.2.0-alpha.578

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.578

## 0.2.0-alpha.577

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.577

## 0.2.0-alpha.576

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.576

## 0.2.0-alpha.575

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.575

## 0.2.0-alpha.574

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.574

## 0.2.0-alpha.573

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.573

## 0.2.0-alpha.572

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.572

## 0.2.0-alpha.571

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.571

## 0.2.0-alpha.570

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.570

## 0.2.0-alpha.569

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.569

## 0.2.0-alpha.568

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.568

## 0.2.0-alpha.567

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.567

## 0.2.0-alpha.566

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.566

## 0.2.0-alpha.565

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.565

## 0.2.0-alpha.564

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.564

## 0.2.0-alpha.563

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.563

## 0.2.0-alpha.562

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.562

## 0.2.0-alpha.561

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.561

## 0.2.0-alpha.560

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.560

## 0.2.0-alpha.559

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.559

## 0.2.0-alpha.558

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.558

## 0.2.0-alpha.557

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.557

## 0.2.0-alpha.556

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.556

## 0.2.0-alpha.555

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.555

## 0.2.0-alpha.554

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.554

## 0.2.0-alpha.553

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.553

## 0.2.0-alpha.552

### Patch Changes

- Updated dependencies [[`fc9c13a`](https://github.com/rizom-ai/brains/commit/fc9c13abe1c72c6c132c0e3c95ffe745f4930333)]:
  - @brains/utils@0.2.0-alpha.552

## 0.2.0-alpha.551

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.551

## 0.2.0-alpha.550

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.550

## 0.2.0-alpha.549

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.549

## 0.2.0-alpha.548

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.548

## 0.2.0-alpha.547

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.547

## 0.2.0-alpha.546

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.546

## 0.2.0-alpha.545

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.545

## 0.2.0-alpha.544

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.544

## 0.2.0-alpha.543

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.543

## 0.2.0-alpha.542

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.542

## 0.2.0-alpha.541

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.541

## 0.2.0-alpha.540

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.540

## 0.2.0-alpha.539

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.539

## 0.2.0-alpha.538

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.538

## 0.2.0-alpha.537

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.537

## 0.2.0-alpha.536

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.536

## 0.2.0-alpha.535

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.535

## 0.2.0-alpha.534

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.534

## 0.2.0-alpha.533

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.533

## 0.2.0-alpha.532

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.532

## 0.2.0-alpha.531

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.531

## 0.2.0-alpha.530

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.530

## 0.2.0-alpha.529

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.529

## 0.2.0-alpha.528

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.528

## 0.2.0-alpha.527

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.527

## 0.2.0-alpha.526

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.526

## 0.2.0-alpha.525

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.525

## 0.2.0-alpha.524

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.524

## 0.2.0-alpha.523

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.523

## 0.2.0-alpha.522

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.522

## 0.2.0-alpha.521

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.521

## 0.2.0-alpha.520

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.520

## 0.2.0-alpha.519

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.519

## 0.2.0-alpha.518

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.518

## 0.2.0-alpha.517

### Patch Changes

- [#558](https://github.com/rizom-ai/brains/pull/558) [`3e65a69`](https://github.com/rizom-ai/brains/commit/3e65a693af743469a11a12e493f8ee5e3f8092fb) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A playbook step can declare `Proven by: reply`: its Done when goal can then be proven by the assistant's saved reply in the run, not only by entity events. Use it for steps whose outcome is an answer in chat, such as transforming a note into an outline; other steps never accept a reply as proof, so a reply that only claims a saved change cannot complete them.

  Completed, non-guest assistant replies carry host-written `assistantTurn` metadata: when the turn started and which entities its reads returned. A reply counts only for the step the run was already in when its turn began, and the goal check sees the reply text and those reads. Runs record when they entered their current step (`stateEnteredAt`). Playbook status shows only the reply's message id. The run evidence kind union now includes `assistant_reply`; strict consumers must accept it.

  The bundled first knowledge loop marks "Retrieve and transform" as proven by reply.

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.517

## 0.2.0-alpha.516

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.516

## 0.2.0-alpha.515

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.515

## 0.2.0-alpha.514

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.514

## 0.2.0-alpha.513

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.513

## 0.2.0-alpha.512

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.512

## 0.2.0-alpha.511

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.511

## 0.2.0-alpha.510

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.510

## 0.2.0-alpha.509

### Patch Changes

- Updated dependencies [[`010d171`](https://github.com/rizom-ai/brains/commit/010d1713adba894a2151af948016a2073f0cc72c)]:
  - @brains/utils@0.2.0-alpha.509

## 0.2.0-alpha.508

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.508

## 0.2.0-alpha.507

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.507

## 0.2.0-alpha.506

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.506

## 0.2.0-alpha.505

### Patch Changes

- [#577](https://github.com/rizom-ai/brains/pull/577) [`44addbc`](https://github.com/rizom-ai/brains/commit/44addbc8095c8be96762f7eabeadd291c00a253b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The network can be asked. `network_ask`, a public side-effect-free tool in agent-discovery, picks the approved peers whose skills fit a question (at most three, or the two nearest when none fit), asks them in parallel over a new A2A ask channel for a brief cited answer, with a 30 s budget each (`networkAskTimeoutMs`), and returns every answer with its sources attributed to the brain that gave it, plus who did not answer. Guest turns may use it and are told so; a tool's own `sources` now reach the answer's sources card, so the room lights the answering brain.

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.505

## 0.2.0-alpha.504

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.504

## 0.2.0-alpha.503

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.503

## 0.2.0-alpha.502

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.502

## 0.2.0-alpha.501

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.501

## 0.2.0-alpha.500

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.500

## 0.2.0-alpha.499

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.499

## 0.2.0-alpha.498

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.498

## 0.2.0-alpha.497

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.497

## 0.2.0-alpha.496

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.496

## 0.2.0-alpha.495

### Patch Changes

- Updated dependencies [[`a3f4b3d`](https://github.com/rizom-ai/brains/commit/a3f4b3de998dd79d4dc58f0c4bc3956960c42892), [`7d956d4`](https://github.com/rizom-ai/brains/commit/7d956d4310615b3b04d005ff11281e897731efde)]:
  - @brains/utils@0.2.0-alpha.495

## 0.2.0-alpha.494

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.494

## 0.2.0-alpha.493

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.493

## 0.2.0-alpha.492

### Patch Changes

- [#546](https://github.com/rizom-ai/brains/pull/546) [`f3d28c7`](https://github.com/rizom-ai/brains/commit/f3d28c7e7a42182edef83b05780b16c4713e7b3a) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Every brain's pages carry the lantern as their icon. The default icon lives in the contracts; the console page links it; the webserver answers `/favicon.svg` with it when the served output has no icon of its own, and no longer stamps a year's immutable caching on a 404 for an image or icon path, which had let an edge hide the file long after it existed.

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.492

## 0.2.0-alpha.491

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.491

## 0.2.0-alpha.490

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.490

## 0.2.0-alpha.489

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.489

## 0.2.0-alpha.488

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.488

## 0.2.0-alpha.487

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.487

## 0.2.0-alpha.486

### Patch Changes

- [#516](https://github.com/rizom-ai/brains/pull/516) [`284bc37`](https://github.com/rizom-ai/brains/commit/284bc3738665e4e452fabb6af41d161292cd8a76) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Onboarding emails are shorter and personal. The anchor setup email greets a person anchor by name, and invitations say what the brain is for. Instead of listing MCP connection steps, both point to Studio → Account → AI tools. Chat, Studio and AI tools links come from the interactions the brain registers, and a sentence is left out when its page is not served. The chat, Studio and Account AI tools ids and link builder are shared contracts.

- [#514](https://github.com/rizom-ai/brains/pull/514) [`f513b77`](https://github.com/rizom-ai/brains/commit/f513b779dfcbba13ff48bec3f0ba373855f030e3) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Studio's Account workspace gains an AI tools tab when the brain serves MCP over HTTP and the person's role can use it. It shows the brain's MCP address and how to connect Claude and ChatGPT, with Claude Code, Cursor, VS Code and any other OAuth MCP client in a collapsed developer section. Commands and configuration snippets name the server after the brain's host and copy exactly as shown. `?section=ai-tools` opens the tab directly.

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.486

## 0.2.0-alpha.485

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.485

## 0.2.0-alpha.484

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.484

## 0.2.0-alpha.483

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.483

## 0.2.0-alpha.482

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.482

## 0.2.0-alpha.481

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.481

## 0.2.0-alpha.480

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.480

## 0.2.0-alpha.479

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.479

## 0.2.0-alpha.478

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.478

## 0.2.0-alpha.477

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.477

## 0.2.0-alpha.476

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.476

## 0.2.0-alpha.475

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.475

## 0.2.0-alpha.474

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.474

## 0.2.0-alpha.473

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.473

## 0.2.0-alpha.472

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.472

## 0.2.0-alpha.471

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.471

## 0.2.0-alpha.470

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.470

## 0.2.0-alpha.469

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.469

## 0.2.0-alpha.468

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.468

## 0.2.0-alpha.467

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.467

## 0.2.0-alpha.466

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.466

## 0.2.0-alpha.465

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.465

## 0.2.0-alpha.464

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.464

## 0.2.0-alpha.463

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.463

## 0.2.0-alpha.462

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.462

## 0.2.0-alpha.461

### Patch Changes

- Updated dependencies [[`a294aa5`](https://github.com/rizom-ai/brains/commit/a294aa5756acd7a44d55971e30c62becf15708e0)]:
  - @brains/utils@0.2.0-alpha.461

## 0.2.0-alpha.460

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.460

## 0.2.0-alpha.459

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.459

## 0.2.0-alpha.458

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.458

## 0.2.0-alpha.457

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.457

## 0.2.0-alpha.456

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.456

## 0.2.0-alpha.455

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.455

## 0.2.0-alpha.454

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.454

## 0.2.0-alpha.453

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.453

## 0.2.0-alpha.452

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.452

## 0.2.0-alpha.451

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.451

## 0.2.0-alpha.450

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.450

## 0.2.0-alpha.449

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.449

## 0.2.0-alpha.448

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.448

## 0.2.0-alpha.447

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.447

## 0.2.0-alpha.446

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.446

## 0.2.0-alpha.445

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.445

## 0.2.0-alpha.444

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.444

## 0.2.0-alpha.443

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.443

## 0.2.0-alpha.442

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.442

## 0.2.0-alpha.441

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.441

## 0.2.0-alpha.440

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.440

## 0.2.0-alpha.439

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.439

## 0.2.0-alpha.438

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.438

## 0.2.0-alpha.437

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.437

## 0.2.0-alpha.436

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.436

## 0.2.0-alpha.435

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.435

## 0.2.0-alpha.434

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.434

## 0.2.0-alpha.433

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.433

## 0.2.0-alpha.432

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.432

## 0.2.0-alpha.431

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.431

## 0.2.0-alpha.430

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.430

## 0.2.0-alpha.429

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.429

## 0.2.0-alpha.428

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.428

## 0.2.0-alpha.427

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.427

## 0.2.0-alpha.426

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.426

## 0.2.0-alpha.425

### Patch Changes

- Updated dependencies [[`125d96f`](https://github.com/rizom-ai/brains/commit/125d96f90cf388ab7e5eaef26d341c40bd4b0f1c)]:
  - @brains/utils@0.2.0-alpha.425

## 0.2.0-alpha.424

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.424

## 0.2.0-alpha.423

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.423

## 0.2.0-alpha.422

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.422

## 0.2.0-alpha.421

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.421

## 0.2.0-alpha.420

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.420

## 0.2.0-alpha.419

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.419

## 0.2.0-alpha.418

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.418

## 0.2.0-alpha.417

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.417

## 0.2.0-alpha.416

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.416

## 0.2.0-alpha.415

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.415

## 0.2.0-alpha.414

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.414

## 0.2.0-alpha.413

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.413

## 0.2.0-alpha.412

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.412

## 0.2.0-alpha.411

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.411

## 0.2.0-alpha.410

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.410

## 0.2.0-alpha.409

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.409

## 0.2.0-alpha.408

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.408

## 0.2.0-alpha.407

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.407

## 0.2.0-alpha.406

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.406

## 0.2.0-alpha.405

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.405

## 0.2.0-alpha.404

### Patch Changes

- Give every unbounded loop an explicit shape. Schema unwrapping, workspace version resolution, redirect following, job-drain polling, SQLite write retries and atomic enqueue retries now recurse once per step, so each step's exit condition sits in its own signature. Stream reading and checkpoint draining keep a loop, but one with a real condition in its head rather than an open `for (;;)` and an interior break.

  Behaviour is unchanged: the same retry budgets, backoff, redirect limits and cursor advancement apply. The atomic enqueue retry now closes its failed transaction before opening the next one rather than after, which was already the intent.

- [#302](https://github.com/rizom-ai/brains/pull/302) [`18f2586`](https://github.com/rizom-ai/brains/commit/18f2586ba20a15400402d34d4289d6035c6f9e3b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Build the browser-safe Chat export separately from server library chunks. Server subpaths still share their runtime, while browser consumers no longer inherit Node-only imports through shared chunks. Keep frontmatter-only contract parsing independent of Markdown AST initialization, so the export also loads in headless runtimes without a DOM. Verify the exact packed export with the existing browser-build and headless canary.

- Updated dependencies [[`18f2586`](https://github.com/rizom-ai/brains/commit/18f2586ba20a15400402d34d4289d6035c6f9e3b)]:
  - @brains/utils@0.2.0-alpha.404

## 0.2.0-alpha.403

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.403

## 0.2.0-alpha.402

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.402

## 0.2.0-alpha.401

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.401

## 0.2.0-alpha.400

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.400

## 0.2.0-alpha.399

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.399

## 0.2.0-alpha.398

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.398

## 0.2.0-alpha.397

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.397

## 0.2.0-alpha.396

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.396

## 0.2.0-alpha.395

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.395

## 0.2.0-alpha.394

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.394

## 0.2.0-alpha.393

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.393

## 0.2.0-alpha.392

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.392

## 0.2.0-alpha.391

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.391

## 0.2.0-alpha.390

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.390

## 0.2.0-alpha.389

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.389

## 0.2.0-alpha.388

### Patch Changes

- Make valid entity export paths injective: retain type-prefixed ID segments and limit exported notes to one segment at the sync root. Refuse historical invalid placements before file writes, deletion, or cleanup, and retain placement diagnostics independently of successful exports. Studio previews the placement verdict, refuses explicitly invalid destinations, and keeps note creation flat. Collection rows without an authored title display their structured leaf segment while preserving full stored IDs for links and identity details.

  Existing IDs are not rewritten and existing files are not moved or migrated. Files created under the previous prefix-stripping or nested-note conventions require operator review.

- Add Studio virtual-folder navigation, explicit folder/collection search, and folder-aware creation with server-encoded IDs and conditional writes. Preserve direct entity links, history, permissions, and ordinary singleton/capture flows.

  Directory-sync supplies read-only destination previews and creates missing parent directories for nested notes without changing placement. No folder entities, ID rewrites, file moves, or database migrations are introduced.

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.388

## 0.2.0-alpha.387

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.387

## 0.2.0-alpha.386

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.386

## 0.2.0-alpha.385

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.385

## 0.2.0-alpha.384

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.384

## 0.2.0-alpha.383

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.383

## 0.2.0-alpha.382

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.382

## 0.2.0-alpha.381

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.381

## 0.2.0-alpha.380

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.380

## 0.2.0-alpha.379

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.379

## 0.2.0-alpha.378

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.378

## 0.2.0-alpha.377

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.377

## 0.2.0-alpha.376

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.376

## 0.2.0-alpha.375

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.375

## 0.2.0-alpha.374

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.374

## 0.2.0-alpha.373

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.373

## 0.2.0-alpha.372

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.372

## 0.2.0-alpha.371

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.371

## 0.2.0-alpha.370

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.370

## 0.2.0-alpha.369

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.369

## 0.2.0-alpha.368

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.368

## 0.2.0-alpha.367

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.367

## 0.2.0-alpha.366

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.366

## 0.2.0-alpha.365

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.365

## 0.2.0-alpha.364

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.364

## 0.2.0-alpha.363

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.363

## 0.2.0-alpha.362

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.362

## 0.2.0-alpha.361

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.361

## 0.2.0-alpha.360

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.360

## 0.2.0-alpha.359

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.359

## 0.2.0-alpha.358

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.358

## 0.2.0-alpha.357

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.357

## 0.2.0-alpha.356

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.356

## 0.2.0-alpha.355

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.355

## 0.2.0-alpha.354

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.354

## 0.2.0-alpha.353

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.353

## 0.2.0-alpha.352

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.352

## 0.2.0-alpha.351

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.351

## 0.2.0-alpha.350

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.350

## 0.2.0-alpha.349

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.349

## 0.2.0-alpha.348

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.348

## 0.2.0-alpha.347

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.347

## 0.2.0-alpha.346

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.346

## 0.2.0-alpha.345

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.345

## 0.2.0-alpha.344

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.344

## 0.2.0-alpha.343

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.343

## 0.2.0-alpha.342

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.342

## 0.2.0-alpha.341

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.341

## 0.2.0-alpha.340

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.340

## 0.2.0-alpha.339

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.339

## 0.2.0-alpha.338

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.338

## 0.2.0-alpha.337

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.337

## 0.2.0-alpha.336

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.336

## 0.2.0-alpha.335

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.335

## 0.2.0-alpha.334

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.334

## 0.2.0-alpha.333

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.333

## 0.2.0-alpha.332

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.332

## 0.2.0-alpha.331

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.331

## 0.2.0-alpha.330

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.330

## 0.2.0-alpha.329

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.329

## 0.2.0-alpha.328

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.328

## 0.2.0-alpha.327

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.327

## 0.2.0-alpha.326

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.326

## 0.2.0-alpha.325

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.325

## 0.2.0-alpha.324

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.324

## 0.2.0-alpha.323

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.323

## 0.2.0-alpha.322

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.322

## 0.2.0-alpha.321

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.321

## 0.2.0-alpha.320

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.320

## 0.2.0-alpha.319

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.319

## 0.2.0-alpha.318

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.318

## 0.2.0-alpha.317

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.317

## 0.2.0-alpha.316

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.316

## 0.2.0-alpha.315

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.315

## 0.2.0-alpha.314

### Patch Changes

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

- [`d339319`](https://github.com/rizom-ai/brains/commit/d339319dabea7f856b69c829e46d3937254880d3) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Fold `@brains/notification-contracts` into `@brains/contracts`.

  A private 67-line package with three in-repo consumers has no cohesion argument
  under the single-brain model — the email contracts already live inside
  `@brains/contracts`, and this was the only contracts module holding its own
  package boundary without lexicons or assets to justify it. The module moves to
  `shared/contracts/src/notification.ts` with its types now derived from the
  schemas (`z.input`/`z.output`) instead of hand-mirrored beside them.

- [`ae06107`](https://github.com/rizom-ai/brains/commit/ae06107694a825378e23183c26261c91166edfdf) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Pin the published copy of the JSON type machinery to the canonical one.

  `@rizom/site` is published and may not depend on private `@brains/*` packages,
  so it carries its own copy of `JsonValue`, `JsonObject`, `IsJsonValue`, and
  `JsonObjectOutputGuard` — 54 lines of recursive conditional types including a
  depth cap. The copy is deliberate; nothing held the two together, and only the
  `@brains/contracts` side had tests.

  A typecheck-time parity assertion now fails the build if either side gains,
  loses, or reshapes a member, which is the same guarantee the deploy scripts get
  from their generator plus drift test.

- [`17507e8`](https://github.com/rizom-ai/brains/commit/17507e806efc5fde1c30496700de74b53575d350) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Renderer-neutral SSR contracts.

  `ImageRenderer` was `marked`'s `renderer.image` callback signature —
  `(href, title: string | null, text)` — re-exported from the component library
  and made the build engine's public contract, so swapping the markdown library
  would have been a breaking change to `@brains/site-engine`'s API.
  `HeadProps`/`HeadCollectorInterface` had the same inverted ownership.

  Both now live in `@brains/contracts` with library-neutral shapes:
  `ImageRenderer` takes a `RenderedImageRef` (`{href, alt, title?}`), and
  `markdown-html` adapts marked's AST to it at the boundary that owns the marked
  dependency. ui-library re-exports the types, so template imports are unchanged.

- [`497fbc0`](https://github.com/rizom-ai/brains/commit/497fbc0f6d672e23afd5263a519c4e73a740c2c5) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Declare the site-build manifest filename once, in `@brains/contracts`.

  The manifest must never be served: the webserver blocks its path and the HTTP
  route registry reserves it. But the filename was a string literal in three
  packages that cannot import each other, so renaming it in the site builder
  would have left two dead reservations behind and silently started serving the
  build manifest publicly. All three now derive from one constant next to the
  other site-build contracts.

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.314

## 0.2.0-alpha.313

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.313

## 0.2.0-alpha.312

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.312

## 0.2.0-alpha.311

### Patch Changes

- Updated dependencies [[`0b4d2bc`](https://github.com/rizom-ai/brains/commit/0b4d2bca39b83d60183c0040f63f4bb9c2f9d029)]:
  - @brains/utils@0.2.0-alpha.311

## 0.2.0-alpha.310

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.310

## 0.2.0-alpha.309

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.309

## 0.2.0-alpha.308

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.308

## 0.2.0-alpha.307

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.307

## 0.2.0-alpha.306

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.306

## 0.2.0-alpha.305

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.305

## 0.2.0-alpha.304

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.304

## 0.2.0-alpha.303

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.303

## 0.2.0-alpha.302

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.302

## 0.2.0-alpha.301

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.301

## 0.2.0-alpha.300

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.300

## 0.2.0-alpha.299

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.299

## 0.2.0-alpha.298

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.298

## 0.2.0-alpha.297

### Minor Changes

- [#144](https://github.com/rizom-ai/brains/pull/144) [`f6d93c7`](https://github.com/rizom-ai/brains/commit/f6d93c7aa49acccd691b049b090a7fdbbe7b6a1a) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Rename the email workflow package, add destination-resolved source-specific Inbox follow-ups, and ship private locator-backed IMAP detail reads plus an Admin-only reply drafting workspace. Original messages remain mailbox-owned and non-persistent; only operator-authored reply drafts are stored.

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.297

## 0.2.0-alpha.296

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.296

## 0.2.0-alpha.295

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.295

## 0.2.0-alpha.294

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.294

## 0.2.0-alpha.293

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.293

## 0.2.0-alpha.292

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.292

## 0.2.0-alpha.291

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.291

## 0.2.0-alpha.290

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.290

## 0.2.0-alpha.289

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.289

## 0.2.0-alpha.288

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.288

## 0.2.0-alpha.287

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.287

## 0.2.0-alpha.286

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.286

## 0.2.0-alpha.285

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.285

## 0.2.0-alpha.284

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.284

## 0.2.0-alpha.283

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.283

## 0.2.0-alpha.282

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.282

## 0.2.0-alpha.281

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.281

## 0.2.0-alpha.280

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.280

## 0.2.0-alpha.279

### Minor Changes

- [#111](https://github.com/rizom-ai/brains/pull/111) [`bd1eb47`](https://github.com/rizom-ai/brains/commit/bd1eb4768ee154570f5ba144f59a145c7f00aa51) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Connect recognizable Inbox senders to verified People identities. Normalize privacy-safe inbound email identity resolution, derive bounded sender labels without retaining mailbox addresses, carry a structured optional contact through the Inbox contract, and link resolved contacts to the exact person through the registered Admin surface while keeping Dashboard and digest projections redacted. Consume shared Dashboard widget primitives from the UI library rather than importing across plugin boundaries.

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.279

## 0.2.0-alpha.278

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.278

## 0.2.0-alpha.277

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.277

## 0.2.0-alpha.276

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.276

## 0.2.0-alpha.275

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.275

## 0.2.0-alpha.274

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.274

## 0.2.0-alpha.273

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.273

## 0.2.0-alpha.272

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.272

## 0.2.0-alpha.271

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.271

## 0.2.0-alpha.270

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.270

## 0.2.0-alpha.269

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.269

## 0.2.0-alpha.268

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.268

## 0.2.0-alpha.267

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.267

## 0.2.0-alpha.266

### Patch Changes

- Updated dependencies [[`e70ab12`](https://github.com/rizom-ai/brains/commit/e70ab12745c6cf757f685389f4cd6de8991de95f)]:
  - @brains/utils@0.2.0-alpha.266

## 0.2.0-alpha.265

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.265

## 0.2.0-alpha.264

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.264

## 0.2.0-alpha.263

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.263

## 0.2.0-alpha.262

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.262

## 0.2.0-alpha.261

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.261

## 0.2.0-alpha.260

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.260

## 0.2.0-alpha.259

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.259

## 0.2.0-alpha.258

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.258

## 0.2.0-alpha.257

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.257

## 0.2.0-alpha.256

### Patch Changes

- Updated dependencies [[`1e45eca`](https://github.com/rizom-ai/brains/commit/1e45ecaaed5351964cbf8a0754a301507b15c298)]:
  - @brains/utils@0.2.0-alpha.256

## 0.2.0-alpha.255

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.255

## 0.2.0-alpha.254

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.254

## 0.2.0-alpha.253

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.253

## 0.2.0-alpha.252

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.252

## 0.2.0-alpha.251

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.251

## 0.2.0-alpha.250

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.250

## 0.2.0-alpha.249

### Minor Changes

- [#77](https://github.com/rizom-ai/brains/pull/77) [`84dca8c`](https://github.com/rizom-ai/brains/commit/84dca8c9ddf83fcf01784f54da479e2229eba09c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add the shared inbound-email source reference contract and the opt-in email-triage capability. Meaningful inbound mail is conservatively filtered, classified into a restricted derived mail item, persisted before acknowledgement, and retried with a safe unclassified fallback without copying mailbox content into Brain storage or logs. Admins can review the derived queue through a typed CMS workspace, a combined-filter tool, status actions, and a compact dashboard contribution.

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.249

## 0.2.0-alpha.248

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.248

## 0.2.0-alpha.247

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.247

## 0.2.0-alpha.246

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.246

## 0.2.0-alpha.245

### Patch Changes

- [#76](https://github.com/rizom-ai/brains/pull/76) [`e2fa886`](https://github.com/rizom-ai/brains/commit/e2fa886134594d834582c5b55704e893fcb0988a) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add optional IMAP intake to the Email interface. Configured interfaces now connect to a read-only mailbox, parse MIME messages, publish the exported `EMAIL_INBOUND` contract, and persist an acknowledgement-gated, UIDVALIDITY-scoped cursor for at-least-once delivery. Poison messages no longer block later mail. Intake stays live through per-connection IDLE fallback and capped reconnect backoff, including failed initial connections, and enriches known senders through the auth principal registry. Outbound-only setups remain unchanged, and mailbox content, addresses, and credentials stay out of logs.

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.245

## 0.2.0-alpha.244

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.244

## 0.2.0-alpha.243

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.243

## 0.2.0-alpha.242

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.242

## 0.2.0-alpha.239

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.239

## 0.2.0-alpha.238

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.238

## 0.2.0-alpha.237

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.237

## 0.2.0-alpha.236

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.236

## 0.2.0-alpha.235

### Patch Changes

- [`31e732a`](https://github.com/rizom-ai/brains/commit/31e732a79a394a4e385ce7b25015c3daa8bf0afd) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Render site builds into isolated generation directories, validate a complete artifact manifest, and publish successful generations through an active-output symlink. Preserve the previous site on renderer, validation, and pointer-switch failures. Generate RSS and SEO files in staging so post-build events do not mutate committed generations. Snapshot binary app `public/` files during preparation within a bounded size budget and account for them explicitly in the artifact manifest. Stamp the one-time migration backup at migration time and retire it through the stale sweep once a committed generation exists to roll back to. Cancel superseded and shutdown builds across preparation, image work, rendering, CSS, assets, and SEO without interrupting an admitted output commit. Preserve each environment's configured public URL in staged RSS, robots, and sitemap output. Hash every committed artifact, derive sitemap timestamps from the prepared snapshot, and remove stale uncommitted generations safely. Keep the schema-complete build manifest out of the public site while continuing to serve legitimate dot-prefixed paths such as `/.well-known/` discovery and verification assets. Fail a build whose staged artifacts could not be written, so a swallowed RSS failure can no longer publish a generation with no feed, and reject a deployed production build that has no configured site URL instead of publishing sitemap, robots, and feed links against a placeholder domain. Use the runtime's explicit localhost URL for locally served builds so production-output verification still works without configuring a public domain.

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.235

## 0.2.0-alpha.234

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.234

## 0.2.0-alpha.233

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.233

## 0.2.0-alpha.232

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.232

## 0.2.0-alpha.231

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.231

## 0.2.0-alpha.230

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.230

## 0.2.0-alpha.229

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.229

## 0.2.0-alpha.228

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.228

## 0.2.0-alpha.227

### Minor Changes

- [`f7b3500`](https://github.com/rizom-ai/brains/commit/f7b350042c5bbcd6c5a43016d25e95e35ea3bfed) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Separate Admin authorization from Anchor ownership. Permission roles now use only `admin`, `trusted`, and `public`; a generated auth migration converts historical role rows and persists one person-or-collective brain Anchor. Principals expose `isAnchor` independently, personal Anchors must remain active Admins, collective brains can be run by any active Admin, and last-active-Admin protection stays atomic. Propagate both facets through authenticated and configured A2A, evaluation, chat, Discord, MCP, CLI, web-chat, action, tool, confirmation, and model-instruction contexts.

  Finish the standalone Admin console target model with an Anchor ownership card, Admin/Anchor member facets, profile and optional peer-brain sections, responsive roster/detail layouts, typed Anchor mutations, and a console-local TanStack Query cache with targeted mutation invalidation.

- [`fa8e4eb`](https://github.com/rizom-ai/brains/commit/fa8e4eb3a237aaec54eeeb815f68e792d3a1715b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Persist exact interface grants and Anchor bindings in private auth runtime storage, seed declarations only on first initialization, make connected accounts authoritative, keep the no-login channel allowlist out of the person-centered Admin console, and provide explicit access-only CLI recovery.

### Patch Changes

- [`500a6dc`](https://github.com/rizom-ai/brains/commit/500a6dc284a590e1e9bb6af9fa0995332eeb8c58) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Replace ambiguous flattened actor identifiers with a discriminated `ActorRef` model for authenticated users, opaque external identities, agents, and services. Require `ActorRef` through tool execution, MCP routing, AI call options, create interceptors, tool events, and job provenance; remove flattened `userId` and `canonicalId` tool-context fields rather than deprecating them. Jobs retain every requester as `requestedByActor` and project `requestedByUserId` only through the centralized authenticated-user policy. New messages and durable memory use the new model, while legacy persisted actor metadata is normalized at read boundaries.

- Updated dependencies [[`5c1bed1`](https://github.com/rizom-ai/brains/commit/5c1bed1134f92701f4ead9b25a6f432cd208ac29)]:
  - @brains/utils@0.2.0-alpha.227

## 0.2.0-alpha.226

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.226

## 0.2.0-alpha.225

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.225

## 0.2.0-alpha.224

### Patch Changes

- Updated dependencies [[`b7c5df6`](https://github.com/rizom-ai/brains/commit/b7c5df61ebe0aa44f6b786695f16daa7ee151e61)]:
  - @brains/utils@0.2.0-alpha.224

## 0.2.0-alpha.223

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.223

## 0.2.0-alpha.222

### Patch Changes

- [#70](https://github.com/rizom-ai/brains/pull/70) [`4943d79`](https://github.com/rizom-ai/brains/commit/4943d79ecf4abefd4cf79a38a526e203ea32064a) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Refresh known ATProto agent cards from a daily recurring check, preserving local relationship metadata while updating remote-owned snapshots and centralizing domain message-channel constants.

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.222

## 0.2.0-alpha.221

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.221

## 0.2.0-alpha.220

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.220

## 0.2.0-alpha.219

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.219

## 0.2.0-alpha.218

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.218

## 0.2.0-alpha.217

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.217

## 0.2.0-alpha.216

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.216

## 0.2.0-alpha.215

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.215

## 0.2.0-alpha.214

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.214

## 0.2.0-alpha.213

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.213

## 0.2.0-alpha.212

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.212

## 0.2.0-alpha.211

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.211

## 0.2.0-alpha.210

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.210

## 0.2.0-alpha.209

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.209

## 0.2.0-alpha.208

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.208

## 0.2.0-alpha.207

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.207

## 0.2.0-alpha.206

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.206

## 0.2.0-alpha.205

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.205

## 0.2.0-alpha.204

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.204

## 0.2.0-alpha.203

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.203

## 0.2.0-alpha.202

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.202

## 0.2.0-alpha.201

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.201

## 0.2.0-alpha.200

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.200

## 0.2.0-alpha.199

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.199

## 0.2.0-alpha.198

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.198

## 0.2.0-alpha.197

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.197

## 0.2.0-alpha.196

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.196

## 0.2.0-alpha.195

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.195

## 0.2.0-alpha.194

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.194

## 0.2.0-alpha.193

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.193

## 0.2.0-alpha.192

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.192

## 0.2.0-alpha.191

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.191

## 0.2.0-alpha.190

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.190

## 0.2.0-alpha.189

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.189

## 0.2.0-alpha.188

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.188

## 0.2.0-alpha.187

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.187

## 0.2.0-alpha.186

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.186

## 0.2.0-alpha.185

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.185

## 0.2.0-alpha.184

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.184

## 0.2.0-alpha.183

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.183

## 0.2.0-alpha.182

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.182

## 0.2.0-alpha.181

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.181

## 0.2.0-alpha.180

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.180

## 0.2.0-alpha.179

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.179

## 0.2.0-alpha.178

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.178

## 0.2.0-alpha.177

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.177

## 0.2.0-alpha.176

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.176

## 0.2.0-alpha.175

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.175

## 0.2.0-alpha.174

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.174

## 0.2.0-alpha.173

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.173

## 0.2.0-alpha.172

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.172

## 0.2.0-alpha.171

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.171

## 0.2.0-alpha.170

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.170

## 0.2.0-alpha.169

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.169

## 0.2.0-alpha.168

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.168

## 0.2.0-alpha.167

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.167

## 0.2.0-alpha.166

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.166

## 0.2.0-alpha.165

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.165

## 0.2.0-alpha.164

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.164

## 0.2.0-alpha.163

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.163

## 0.2.0-alpha.162

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.162

## 0.2.0-alpha.161

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.161

## 0.2.0-alpha.160

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.160

## 0.2.0-alpha.159

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.159

## 0.2.0-alpha.158

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.158

## 0.2.0-alpha.157

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.157

## 0.2.0-alpha.156

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.156

## 0.2.0-alpha.155

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.155

## 0.2.0-alpha.154

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.154

## 0.2.0-alpha.153

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.153

## 0.2.0-alpha.152

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.152

## 0.2.0-alpha.151

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.151

## 0.2.0-alpha.150

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.150

## 0.2.0-alpha.149

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.149

## 0.2.0-alpha.148

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.148

## 0.2.0-alpha.147

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.147

## 0.2.0-alpha.146

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.146

## 0.2.0-alpha.145

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.145

## 0.2.0-alpha.144

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.144

## 0.2.0-alpha.143

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.143

## 0.2.0-alpha.142

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.142

## 0.2.0-alpha.141

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.141

## 0.2.0-alpha.140

### Patch Changes

- Updated dependencies [[`a30edc7`](https://github.com/rizom-ai/brains/commit/a30edc7ac66807c66cba2bc94e78206f133710d6), [`cea906c`](https://github.com/rizom-ai/brains/commit/cea906c689d40dee5f06ab949d5289c2660bfd37)]:
  - @brains/utils@0.2.0-alpha.140

## 0.2.0-alpha.139

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.139

## 0.2.0-alpha.138

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.138

## 0.2.0-alpha.137

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.137

## 0.2.0-alpha.136

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.136

## 0.2.0-alpha.135

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.135

## 0.2.0-alpha.134

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.134

## 0.2.0-alpha.133

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.133

## 0.2.0-alpha.132

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.132

## 0.2.0-alpha.131

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.131

## 0.2.0-alpha.130

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.130

## 0.2.0-alpha.129

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.129

## 0.2.0-alpha.128

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.128

## 0.2.0-alpha.127

## 0.2.0-alpha.126

## 0.2.0-alpha.125

## 0.2.0-alpha.124

## 0.2.0-alpha.123

## 0.2.0-alpha.122

## 0.2.0-alpha.121

## 0.2.0-alpha.120

## 0.2.0-alpha.119

## 0.2.0-alpha.118

## 0.2.0-alpha.117

## 0.2.0-alpha.116

## 0.2.0-alpha.115

## 0.2.0-alpha.114

## 0.2.0-alpha.113

## 0.2.0-alpha.112

## 0.2.0-alpha.111

## 0.2.0-alpha.110

## 0.2.0-alpha.109

## 0.2.0-alpha.108

## 0.2.0-alpha.107

## 0.2.0-alpha.106

## 0.2.0-alpha.105

## 0.2.0-alpha.104

## 0.2.0-alpha.103

## 0.2.0-alpha.102

## 0.2.0-alpha.101

## 0.2.0-alpha.100

## 0.2.0-alpha.99

## 0.2.0-alpha.98

## 0.2.0-alpha.97

## 0.2.0-alpha.96

## 0.2.0-alpha.95

## 0.2.0-alpha.94

## 0.2.0-alpha.93

## 0.2.0-alpha.92

## 0.2.0-alpha.91

## 0.2.0-alpha.90

## 0.2.0-alpha.89

## 0.2.0-alpha.88

## 0.2.0-alpha.87

## 0.2.0-alpha.86

## 0.2.0-alpha.85

## 0.2.0-alpha.84

## 0.2.0-alpha.83

## 0.2.0-alpha.82

## 0.2.0-alpha.81

## 0.2.0-alpha.80

## 0.2.0-alpha.79

## 0.2.0-alpha.78

## 0.2.0-alpha.77

## 0.2.0-alpha.76

## 0.2.0-alpha.75

## 0.2.0-alpha.74

## 0.2.0-alpha.73

## 0.2.0-alpha.72

## 0.2.0-alpha.71

## 0.2.0-alpha.70

## 0.2.0-alpha.69

## 0.2.0-alpha.68

## 0.2.0-alpha.67

## 0.2.0-alpha.66
