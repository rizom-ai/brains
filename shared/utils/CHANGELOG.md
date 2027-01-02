# @brains/utils

## 0.2.0-alpha.1360

### Patch Changes

- [#2243](https://github.com/rizom-ai/brains/pull/2243) [`84dc45a`](https://github.com/rizom-ai/brains/commit/84dc45a6e9d3d7c903649a8745cd14e3b35bcf2a) Thanks [@yeehaa123](https://github.com/yeehaa123)! - One id with a stray percent sign, such as `did:web:100%.example`, no longer closes **People** and **Invitations**. An admin could link a brain under such an id, and from then on both pages failed to open, with the button to unlink it. The page now shows the id as it is written, and a new one that cannot be read is refused. The same slip is repaired elsewhere. An entry with an image at such an address opens in Studio again instead of showing "Something went wrong". A book with such a file name can be read. One such link no longer stops the conversion of a brain's links. A reference to an author whose id cannot be read takes the brain from the address of the page. A brain card with such an id is turned down instead of tried again.

## 0.2.0-alpha.1359

### Patch Changes

- [#2251](https://github.com/rizom-ai/brains/pull/2251) [`d0357e4`](https://github.com/rizom-ai/brains/commit/d0357e44b0a4ae6d525e547ca0719bd0ef230a1f) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A few networks can no longer use up the newsletter's sign-ups for everyone else. The form still takes 100 attempts an hour and 10 from one network, but only 20 of the 100 now go to networks that made one already. The other 80 are kept for first attempts, so it takes 80 networks instead of 10 to close the form and the brain's confirmation mails. Visitors behind a proxy the brain was not told about share the 20, where they shared 100 before: set `http.proxy` to match your proxy.

## 0.2.0-alpha.1358

No changes in this release.

## 0.2.0-alpha.1357

No changes in this release.

## 0.2.0-alpha.1356

No changes in this release.

## 0.2.0-alpha.1355

No changes in this release.

## 0.2.0-alpha.1354

No changes in this release.

## 0.2.0-alpha.1353

No changes in this release.

## 0.2.0-alpha.1352

No changes in this release.

## 0.2.0-alpha.1351

No changes in this release.

## 0.2.0-alpha.1350

No changes in this release.

## 0.2.0-alpha.1349

No changes in this release.

## 0.2.0-alpha.1348

No changes in this release.

## 0.2.0-alpha.1347

No changes in this release.

## 0.2.0-alpha.1346

No changes in this release.

## 0.2.0-alpha.1345

### Patch Changes

- [#2224](https://github.com/rizom-ai/brains/pull/2224) [`0f62681`](https://github.com/rizom-ai/brains/commit/0f62681098b09a8f371b3fe6dffe70eb7c735926) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Links and pictures in a newsletter now work in the mail. Links to entries lead to their page on the site, links within the site have their full address, and pictures are shown, served by the brain at `/newsletter-pictures/<id>`. A draft, an entry without a page or a picture that is not public is there by its words. The plain-text part keeps its paragraphs and gives each link's address. An issue written from posts links to those posts, where it had to guess their addresses before.

  Publishing an entry no longer writes the bytes of its pictures into its text, and no longer hands them to the service it publishes to. Both also happened to a picture that is not public.

## 0.2.0-alpha.1344

No changes in this release.

## 0.2.0-alpha.1343

No changes in this release.

## 0.2.0-alpha.1342

No changes in this release.

## 0.2.0-alpha.1341

No changes in this release.

## 0.2.0-alpha.1340

No changes in this release.

## 0.2.0-alpha.1339

No changes in this release.

## 0.2.0-alpha.1338

### Patch Changes

- [#2212](https://github.com/rizom-ai/brains/pull/2212) [`3c906d3`](https://github.com/rizom-ai/brains/commit/3c906d3552eb6341d9e3a396ee40c56e3d4f5923) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The upgrade that writes `visibility: public` into the files of your public events, decisions and insights now changes nothing else. Each file gains that one line and keeps its quotes, blank lines, comments, time zones, line endings and your own fields as you wrote them. The entries keep their dates, and nothing that follows a changed entry, such as a site build, runs because of it. Before, a file written by hand was written again in the brain's own layout, its entry got a new date, and the change was announced as an edit.

  A file that already said `visibility: public` is left alone. A header written in braces or as JSON takes no added line: its entry stays public, its file stays as written, and **Settings → Sync** in Studio lists it with what to add.

  A header field the brain does not keep, such as `decidedByAliases` on a decision that names nobody under `decidedBy`, now stays in its file. The next export used to remove it, right after the import had said the file is left as written. This holds for every entity type. When the brain has a newer version of the entry, your file is kept as a conflict in the Inbox first, as it already was for text a type has no place for.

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

## 0.2.0-alpha.1336

No changes in this release.

## 0.2.0-alpha.1335

No changes in this release.

## 0.2.0-alpha.1334

### Patch Changes

- [#2198](https://github.com/rizom-ai/brains/pull/2198) [`6919c88`](https://github.com/rizom-ai/brains/commit/6919c885131914f44b615586d0f0b46f3dfb2cda) Thanks [@yeehaa123](https://github.com/yeehaa123)! - One visitor can no longer stop everyone else from connecting an app such as Claude, signing in with another brain or using Paperstage when a brain is behind a proxy that `http.proxy` does not name. Every visitor has the proxy's address there, and these three still counted them all as one network. They now keep only the limits for everyone together, as forms and visitor questions already did: 300 new apps a minute, 1,000 started sign-ins in ten minutes, and in Paperstage 30 drawings and 30 outlines an hour within the brain's budget for visitors. Where the proxy names its visitors, as the generated deployment does, the limits for one network stay, and a home connection's IPv6 addresses now count as one network when it connects apps.

## 0.2.0-alpha.1333

No changes in this release.

## 0.2.0-alpha.1332

No changes in this release.

## 0.2.0-alpha.1331

### Patch Changes

- [#2187](https://github.com/rizom-ai/brains/pull/2187) [`3d0feee`](https://github.com/rizom-ai/brains/commit/3d0feee3ccbf26c2e31f19a5a67a9159676bf253) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Importing a file no longer takes out what its author wrote. A note with a header field the brain does not accept, such as `status: done` from Obsidian, keeps its title and that field; where a type would put its own value there instead, the file is left untouched and an issue names the file and the field. An edit no longer changes what the other header values say (`01234` stays `01234`, not `668`) and keeps the comments above them, a header under a blank first line is read, so its `visibility: restricted` counts, and a private or group note keeps the indentation of its first line.

## 0.2.0-alpha.1330

No changes in this release.

## 0.2.0-alpha.1329

### Patch Changes

- [#2192](https://github.com/rizom-ai/brains/pull/2192) [`4d1b89d`](https://github.com/rizom-ai/brains/commit/4d1b89dcc0a89a1088b561afbb20a8554ddb71ba) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A newsletter or social post that may already have gone out is no longer shown as failed with a plain **Retry**. When the provider never answers, or the brain stops before it does, the entry says **May have gone out**. Queueing, retrying and publishing it are refused, also after a restart or an edit of its status. **Send again…** in Studio, or `send-again` in Chat and the CLI, sends it after a confirmation that says it may go out twice. Before that the brain asks Buttondown or Bluesky whether it went out, and sends nothing if it did. Resend and LinkedIn cannot be asked, so check there first.

  Buttondown's answers are read as its API documents them. A newsletter it accepted with a status such as `in_flight`, or without a publish date, was marked failed before, and a retry mailed every subscriber again.

  Mail to an SMTP relay that refuses the connection was treated as possibly delivered and held back for 24 hours. It counts as not sent now, and the next try sends it.

  Package authors: a provider throws `PublishNotSentError` when a publish certainly did not go out; any other error means nobody knows. Add `unconfirmed` to the `status` values of a type that publishes elsewhere, and `findPublished` to a provider that can look up what it sent.

## 0.2.0-alpha.1328

No changes in this release.

## 0.2.0-alpha.1327

### Patch Changes

- [#2181](https://github.com/rizom-ai/brains/pull/2181) [`90e364f`](https://github.com/rizom-ai/brains/commit/90e364f323e6aecf3e1e1720e57646ad4d92dcb5) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A long title no longer stops a brain's files and Git. A name made from a title is cut to what a file name holds in any script; names of up to 200 bytes stay as they are.

  An entry whose file cannot be written no longer holds back the others, and the Sync page names it. A brain that was stuck on a long name catches up when it starts with this version. An existing entry with a name too long for a file stays in the brain and is listed on the Sync page: copy its text into a new entry, then delete it.

## 0.2.0-alpha.1326

### Patch Changes

- [#2183](https://github.com/rizom-ai/brains/pull/2183) [`49c0851`](https://github.com/rizom-ai/brains/commit/49c0851032ecbc048f08aa3975628b7d7dedf709) Thanks [@yeehaa123](https://github.com/yeehaa123)! - One visitor can no longer use up the public budget or close a form for everyone. A computer that dropped its cookie before every question was a new visitor each time, and a question it walked away from was charged the full $0.05 cap, so a $10 month was gone in about six minutes and Ask closed for everyone. Everyone behind one internet connection now counts together: at most 20 questions an hour and 60 a day, two at a time, 20 open browser sessions, and 2% of the monthly budget in an hour or 3% in a day. A visitor past that is told that too much came from their network and when to come back, and everyone else is still answered. A question is charged what it cost: one whose visitor leaves is finished and charged as usual, and one that fails is charged for the AI calls it finished. The cap is left for a cost nobody can know. The contact form, quizzes and every other form on the site take at most a quarter of their hourly limit from one network, 25 submissions and 250 page views, where one visitor could use all of it; `intake.admission` in `brain.yaml` still overrides that. A brain behind a proxy that `http.proxy` does not name sees every visitor at the proxy's address. It keeps only the limits for the whole site then, newsletter sign-up included, and says so once in its log and as the warning `shell:visitor-address` in `/health/operate`. The generated deployment, with Cloudflare in front, needs no setting.

## 0.2.0-alpha.1325

No changes in this release.

## 0.2.0-alpha.1324

No changes in this release.

## 0.2.0-alpha.1323

### Patch Changes

- [#2180](https://github.com/rizom-ai/brains/pull/2180) [`01a0985`](https://github.com/rizom-ai/brains/commit/01a0985dcca0b01918c8580e0570ee6055d5594a) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Symbolic links in a brain's content folder are no longer followed. A link committed to the content repository could make the brain import a text file from elsewhere on the server, write or rename files there, and push what it read. The brain now reads, writes, renames and deletes nothing through a link, and an issue under Sync names the link. `brain assets:reconcile` and `brain assets:verify` read no link under `image/` or `document/` either: they name each one and end with a failure.

  On Windows, `brain vault` no longer writes an entry named like `D:note.md` to another drive: it lists the entry as an issue. An entry whose name has no place in the folder no longer stops the sync of the others.

## 0.2.0-alpha.1322

No changes in this release.

## 0.2.0-alpha.1321

No changes in this release.

## 0.2.0-alpha.1320

No changes in this release.

## 0.2.0-alpha.1319

No changes in this release.

## 0.2.0-alpha.1318

No changes in this release.

## 0.2.0-alpha.1317

No changes in this release.

## 0.2.0-alpha.1316

No changes in this release.

## 0.2.0-alpha.1315

### Patch Changes

- [#2167](https://github.com/rizom-ai/brains/pull/2167) [`b1e3b74`](https://github.com/rizom-ai/brains/commit/b1e3b74a77c1a1de39275dc2bc25e15484f551f6) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Long chat messages no longer split a Unicode code point between messages. Repeated requests triggered inside a callback now share the ongoing work or wait for the trailing debounce, and best-effort calls handle immediate failures like rejected promises.

- [#2167](https://github.com/rizom-ai/brains/pull/2167) [`3d41b1b`](https://github.com/rizom-ai/brains/commit/3d41b1bc4e2dfcde946fb50e47779cbd41af63f4) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A failed status update no longer drops a watched file change or queues it twice. When two requests share a retry key, a late failure from the older request no longer replaces the newer retry.

## 0.2.0-alpha.1314

No changes in this release.

## 0.2.0-alpha.1313

### Patch Changes

- [#2164](https://github.com/rizom-ai/brains/pull/2164) [`6d7061f`](https://github.com/rizom-ai/brains/commit/6d7061f8be7c784564d94672f662d7e24dd60f9b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Studio's Brain page shows what the brain learned lately and the gaps its assessment sees. Settings shows what needs attention: waiting invitations, pages that report a problem and connections that stopped working. Where nothing is due or waiting to go out, the page offers a way to start. On a phone or tablet the menu opens with what waits for you, and one tap goes there.

  An open note has one name instead of two, titles taken from a text no longer show its Markdown marks, Home's number is the sum of its pages', and Connections, Models and Capabilities start at the left like every other page. Sync says on its page how it stands.

## 0.2.0-alpha.1312

No changes in this release.

## 0.2.0-alpha.1311

No changes in this release.

## 0.2.0-alpha.1310

No changes in this release.

## 0.2.0-alpha.1309

No changes in this release.

## 0.2.0-alpha.1308

No changes in this release.

## 0.2.0-alpha.1307

No changes in this release.

## 0.2.0-alpha.1306

No changes in this release.

## 0.2.0-alpha.1305

No changes in this release.

## 0.2.0-alpha.1304

No changes in this release.

## 0.2.0-alpha.1303

### Patch Changes

- [#2148](https://github.com/rizom-ai/brains/pull/2148) [`c712559`](https://github.com/rizom-ai/brains/commit/c7125598aac4b58bbd33fe6da9a620a7ecb16fb1) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Paperstage no longer loses a visitor's work. Their own words, whether typed, brought back after a reload or imported, are kept before anything is written over them, and **Put mine back** returns them however many times that happened. A talk's draft stays in the browser until the talk is there. Going back from a made talk gives an editor that works. A drawing, a redraw, an outline or a tidied deck is waited for through a restart of the server, and is called failed only when the server says so. When the answer to a press was lost, pressing again follows the same drawing or outline, and nothing is paid for twice.

  A published talk stays, whichever way it was published: it no longer goes when the 30 days of an unclaimed talk are over, and taken back to a draft it stays too. **Show in the gallery** publishes the version its owner was shown; a talk edited meanwhile comes back to the Inbox as it is now.

  A file that could not be read because its reader did not load can be tried again, an answer about an earlier file is ignored, and "Keep it as it is" holds when the tidied deck arrives later. A talk that an edit takes out of the gallery always has its to-do in the Inbox. A talk made just after My paperstages was opened is kept with its maker's email. The editor goes on waiting for the mailed drawing link through a lost connection, and five wrong codes are five, also when they are sent at once.

  Someone on the paid waitlist who is on the newsletter already is not mailed another link, and joining while the daily maintenance runs sends one mail. The answer to a join no longer waits for the newsletter, so how long it takes tells nobody whether an address is on it. One part of that maintenance that fails no longer stops the others, and each failure is in the log by itself. The page still closes until a maintenance succeeds.

## 0.2.0-alpha.1302

No changes in this release.

## 0.2.0-alpha.1301

No changes in this release.

## 0.2.0-alpha.1300

No changes in this release.

## 0.2.0-alpha.1299

No changes in this release.

## 0.2.0-alpha.1298

No changes in this release.

## 0.2.0-alpha.1297

No changes in this release.

## 0.2.0-alpha.1296

No changes in this release.

## 0.2.0-alpha.1295

No changes in this release.

## 0.2.0-alpha.1294

No changes in this release.

## 0.2.0-alpha.1293

No changes in this release.

## 0.2.0-alpha.1292

No changes in this release.

## 0.2.0-alpha.1291

No changes in this release.

## 0.2.0-alpha.1290

No changes in this release.

## 0.2.0-alpha.1289

No changes in this release.

## 0.2.0-alpha.1288

No changes in this release.

## 0.2.0-alpha.1287

No changes in this release.

## 0.2.0-alpha.1286

No changes in this release.

## 0.2.0-alpha.1285

No changes in this release.

## 0.2.0-alpha.1284

### Patch Changes

- [#2105](https://github.com/rizom-ai/brains/pull/2105) [`c501c01`](https://github.com/rizom-ai/brains/commit/c501c01f3e7bed44797a0ea54e23b144a3a2fafb) Thanks [@yeehaa123](https://github.com/yeehaa123)! - An alert you dismiss stays dismissed when the brain is still sending it at that moment. Before, the send finishing put it back in the inbox.

  `@brains/utils/state-machine` declares a state machine as data, and `@brains/utils/write-stored` changes a stored value only over the version it was made from.

## 0.2.0-alpha.1283

No changes in this release.

## 0.2.0-alpha.1282

No changes in this release.

## 0.2.0-alpha.1281

No changes in this release.

## 0.2.0-alpha.1280

No changes in this release.

## 0.2.0-alpha.1279

No changes in this release.

## 0.2.0-alpha.1278

No changes in this release.

## 0.2.0-alpha.1277

No changes in this release.

## 0.2.0-alpha.1276

No changes in this release.

## 0.2.0-alpha.1275

No changes in this release.

## 0.2.0-alpha.1274

No changes in this release.

## 0.2.0-alpha.1273

No changes in this release.

## 0.2.0-alpha.1272

No changes in this release.

## 0.2.0-alpha.1271

### Patch Changes

- [#2064](https://github.com/rizom-ai/brains/pull/2064) [`38fb9c8`](https://github.com/rizom-ai/brains/commit/38fb9c871d0f5462c6da10dfaee828c4bce47cb3) Thanks [@yeehaa123](https://github.com/yeehaa123)! - When you name a weekday, the brain now uses the right date. In the last week of December it often took "Thursday" for January 1, a Friday, and could save that as a task's deadline.

  When you approve a new deadline for a task, the weekday is shown with the date, so a wrong day is easy to spot.

## 0.2.0-alpha.1270

No changes in this release.

## 0.2.0-alpha.1269

No changes in this release.

## 0.2.0-alpha.1268

No changes in this release.

## 0.2.0-alpha.1267

No changes in this release.

## 0.2.0-alpha.1266

### Patch Changes

- [#2068](https://github.com/rizom-ai/brains/pull/2068) [`48feaed`](https://github.com/rizom-ai/brains/commit/48feaed2260a46a3cda68e48af26f0d0cb110226) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Studio's Board is now called Tasks, and what stands on it are tasks everywhere: in the menu, on projects, in search, in the Inbox and in the notices the brain posts in a channel. Searching for "board", "kanban" or "cards" still finds the page, and every link to it keeps working. The "Library tools" group is gone from the menu: Tasks, Calendar, Opportunities and Comments are under Home, Memory is with the Library's Insights, and a page a plugin adds is listed with your content under its own name. Chat's Task center is now Background work.

## 0.2.0-alpha.1265

No changes in this release.

## 0.2.0-alpha.1264

No changes in this release.

## 0.2.0-alpha.1263

No changes in this release.

## 0.2.0-alpha.1262

No changes in this release.

## 0.2.0-alpha.1261

### Patch Changes

- [#2060](https://github.com/rizom-ai/brains/pull/2060) [`6337b44`](https://github.com/rizom-ai/brains/commit/6337b441292c78843f4bbf587b24e483fbd5178c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Opportunities have one page. **Agenda**, **Board** and **List** are three ways to see it, and you can move an opportunity in all of them. The list holds every opportunity, won, lost and passed ones included. It finds one by its words, shows one status, and can put the first due on top. The Library no longer has a second, read-only list of the same opportunities, and links to it lead to this page.

  The lens for investments, grants and calls, or partners and clients narrows all three, and its counts follow what you see.

  Ask reads what the list is narrowed to, and the brain can now find won, lost and passed opportunities by their words or status.

  The Library's map and deadline calendar of opportunities are gone. An opportunity's place shows among its facts.

## 0.2.0-alpha.1260

No changes in this release.

## 0.2.0-alpha.1259

No changes in this release.

## 0.2.0-alpha.1258

No changes in this release.

## 0.2.0-alpha.1257

No changes in this release.

## 0.2.0-alpha.1256

No changes in this release.

## 0.2.0-alpha.1255

No changes in this release.

## 0.2.0-alpha.1254

No changes in this release.

## 0.2.0-alpha.1253

No changes in this release.

## 0.2.0-alpha.1252

No changes in this release.

## 0.2.0-alpha.1251

No changes in this release.

## 0.2.0-alpha.1250

No changes in this release.

## 0.2.0-alpha.1249

No changes in this release.

## 0.2.0-alpha.1248

No changes in this release.

## 0.2.0-alpha.1247

No changes in this release.

## 0.2.0-alpha.1246

No changes in this release.

## 0.2.0-alpha.1245

No changes in this release.

## 0.2.0-alpha.1244

### Patch Changes

- [#2032](https://github.com/rizom-ai/brains/pull/2032) [`a305067`](https://github.com/rizom-ai/brains/commit/a3050675012185e7a9f93b1a8400903337c80a33) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A visitor who opens `/health/ready` learns only whether the brain is ready. Queue, memory and process figures, and the uptime, are kept for an admin and for requests made on the brain's own machine. `/health/operate` still names each check and daemon with its status, and the version, which a deploy is verified by. The public dashboard shows the version and uptime to a signed-in admin only. `system_status` tells a public caller only whether the brain is ready and which pages it can open, and the public Agent Card's `version` no longer names the software build. The `brains-ops` stress run reads the queue inside the container.

## 0.2.0-alpha.1243

No changes in this release.

## 0.2.0-alpha.1242

No changes in this release.

## 0.2.0-alpha.1241

No changes in this release.

## 0.2.0-alpha.1240

No changes in this release.

## 0.2.0-alpha.1239

### Patch Changes

- [#2022](https://github.com/rizom-ai/brains/pull/2022) [`cbd4d5a`](https://github.com/rizom-ai/brains/commit/cbd4d5a0952fe53e34b12e1fac46843106495f4f) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A key under `plugins` in `brain.yaml` that names no capability or interface of the brain, such as a misspelled one or one a release removed, is now named in the log at start, with the near name if there is one. The brain still starts and ignores the settings, as before. `jobQueue.slots` does the same for a job type the brain does not have, and the existing warning for `add` and `remove` now also reaches the log of a brain started with the published `brain start`.

  The log also names an entity type under `permissions.entityActions` or `permissions.groupActions` that the brain does not have, and a field that `site` or `permissions` does not have; until now such a typo left the permission or setting unset without a word. Settings for a plugin that exists but that no selected bundle brings are named as such, so they are not mistaken for a typo. Only what `brain.yaml` itself says is named.

## 0.2.0-alpha.1238

### Patch Changes

- [#2025](https://github.com/rizom-ai/brains/pull/2025) [`3d25131`](https://github.com/rizom-ai/brains/commit/3d25131b83074cf4707c304b8d4b7e68870234a3) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Studio, Chat in Studio, the public dashboard and the brain's own Ask page now send a full Content-Security-Policy: a script that is not the brain's own does not run, and the page cannot be framed, given another base address or made to post a form elsewhere. Studio still shows the site preview, documents and linked images, and still hands an app password to `brain vault` on your computer. The dashboard and the Ask page still count in Cloudflare Web Analytics. Pages of your site are left as they were, including an Ask page your site brings itself, because they may hold embeds and scripts you chose.

## 0.2.0-alpha.1237

No changes in this release.

## 0.2.0-alpha.1236

No changes in this release.

## 0.2.0-alpha.1235

No changes in this release.

## 0.2.0-alpha.1234

No changes in this release.

## 0.2.0-alpha.1233

No changes in this release.

## 0.2.0-alpha.1232

No changes in this release.

## 0.2.0-alpha.1231

No changes in this release.

## 0.2.0-alpha.1230

No changes in this release.

## 0.2.0-alpha.1229

No changes in this release.

## 0.2.0-alpha.1228

No changes in this release.

## 0.2.0-alpha.1227

No changes in this release.

## 0.2.0-alpha.1226

No changes in this release.

## 0.2.0-alpha.1225

No changes in this release.

## 0.2.0-alpha.1224

No changes in this release.

## 0.2.0-alpha.1223

No changes in this release.

## 0.2.0-alpha.1222

No changes in this release.

## 0.2.0-alpha.1221

No changes in this release.

## 0.2.0-alpha.1220

### Patch Changes

- [#1966](https://github.com/rizom-ai/brains/pull/1966) [`de78a6e`](https://github.com/rizom-ai/brains/commit/de78a6e2a79621aef3c6955e745d0c5fe2f130b3) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Studio has a Comments page under Home, so you hear of a comment without opening the entry. It lists every open thread on an entry you can read, last said first, and what the brain suggests to you from conversations. The number beside it counts what others said since you last opened the page and every suggestion still waiting. Home's "Needs you" names a suggestion, and an answer in a thread you take part in.

## 0.2.0-alpha.1219

No changes in this release.

## 0.2.0-alpha.1218

### Patch Changes

- [#1987](https://github.com/rizom-ai/brains/pull/1987) [`9373eb9`](https://github.com/rizom-ai/brains/commit/9373eb975b00a69391cc91720cccd8d26a4b194c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A brain refuses a request whose body is over 1 MB with 413, where it used to hold up to 128 MB of anyone's. A body that names no length is cut off at the limit. Routes that need more say how much: a chat conversation 32 MB, a message from another agent 8 MB, MCP calls and Slack events 4 MB, an open entry synced with a chat 2 MB, A2A requests 2 MB, chat uploads 50 MB, Studio saves 32 MB, uploads 25 MB and room files 24 MB. Studio says so when a file for a chat is too large. The drive and the Matrix homeserver still apply limits of their own.

  What another brain answers is read up to a limit too, during sign-in and when asking it for entries or skills, and Paperstage's record of who asked in the last hour holds at most 2,000 networks.

## 0.2.0-alpha.1217

No changes in this release.

## 0.2.0-alpha.1216

No changes in this release.

## 0.2.0-alpha.1215

No changes in this release.

## 0.2.0-alpha.1214

No changes in this release.

## 0.2.0-alpha.1213

No changes in this release.

## 0.2.0-alpha.1212

No changes in this release.

## 0.2.0-alpha.1211

No changes in this release.

## 0.2.0-alpha.1210

No changes in this release.

## 0.2.0-alpha.1209

### Patch Changes

- [#1967](https://github.com/rizom-ai/brains/pull/1967) [`b981ead`](https://github.com/rizom-ai/brains/commit/b981ead656ce702293aeee686945a95a5c23b507) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A brain that starts during a deploy no longer signs the older one's Matrix bot out while that one still runs, so an answer it is writing arrives. The older start's devices are removed once it has stopped. An "I didn't get to this one" notice that fails during a deploy is sent by the newer brain instead of being given up.

- [#1983](https://github.com/rizom-ai/brains/pull/1983) [`e7004bb`](https://github.com/rizom-ai/brains/commit/e7004bb103ace89107aed2d3c8b2bde005a3441e) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The link in a Paperstage sign-in or drawing mail always leads to the brain's own configured address: its domain, the `www` one beside it, or its preview. A request that names another host is refused, so nobody can have the brain mail a person a link to a site of theirs with that person's sign-in token in it.

  `X-Forwarded-Host` is read only from the connection the brain's proxy uses, as the visitor's address already was; from any other it is dropped. A proxy that reaches the brain from a public address must pass `Host` on unchanged.

## 0.2.0-alpha.1208

### Patch Changes

- [#1976](https://github.com/rizom-ai/brains/pull/1976) [`3017966`](https://github.com/rizom-ai/brains/commit/301796612877418df759158f8ddac70731c80eee) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Wrong passwords sent to a brain's Matrix address no longer keep its bot from signing in: the brain refuses them before they reach the homeserver. When the homeserver limits the bot's sign-in or is away, the brain keeps trying instead of leaving the bot without encryption until the next start.

## 0.2.0-alpha.1207

No changes in this release.

## 0.2.0-alpha.1206

No changes in this release.

## 0.2.0-alpha.1205

No changes in this release.

## 0.2.0-alpha.1204

No changes in this release.

## 0.2.0-alpha.1203

No changes in this release.

## 0.2.0-alpha.1202

### Patch Changes

- [#1937](https://github.com/rizom-ai/brains/pull/1937) [`f322445`](https://github.com/rizom-ai/brains/commit/f3224458ade1eda6a6e19d945e5b4c933910e2f4) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The brain can suggest comments from conversations. With `captureComments` on for conversation memory (off unless turned on), what people say about a passage of an entry, in the room about that entry or in a channel where they linked to it, is suggested as a comment on it, in their own words and under their own names. Suggestions show beside the entry in Studio, where **Add to comments** makes one a thread and **Dismiss** removes it; until then only the people of that conversation see it. A room about an entry is read for this alone: nothing else is recorded from it. A passage found from words read off the page now takes in the Markdown mark it opens or closes.

- [#1934](https://github.com/rizom-ai/brains/pull/1934) [`2e9beb4`](https://github.com/rizom-ai/brains/commit/2e9beb4fb7dbbf7f019cafe9ae2f44ed944e4d87) Thanks [@yeehaa123](https://github.com/yeehaa123)! - People can comment on a passage of an entry. Select words in Studio and choose Comment: the thread appears beside the entry, with replies, resolving and reopening, and shows for everyone as it is written. A thread stays with its words while the entry is edited and says so when they are gone, so it can be attached to other words. Whoever can read an entry can comment on it, also from the page as it reads; comments are never public. The same threads show in the Obsidian plugin (a Comments panel and marked passages) and in Neovim (`:Brain comments`, `:'<,'>Brain comment`).

## 0.2.0-alpha.1201

No changes in this release.

## 0.2.0-alpha.1200

No changes in this release.

## 0.2.0-alpha.1199

No changes in this release.

## 0.2.0-alpha.1198

No changes in this release.

## 0.2.0-alpha.1197

No changes in this release.

## 0.2.0-alpha.1196

No changes in this release.

## 0.2.0-alpha.1195

No changes in this release.

## 0.2.0-alpha.1194

### Patch Changes

- [#1916](https://github.com/rizom-ai/brains/pull/1916) [`8778dfa`](https://github.com/rizom-ai/brains/commit/8778dfa3ba839467a823f823fe647b0a3a791829) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Use verified source cards instead of duplicate visitor citation lists. Read a uniquely named public section directly when a visitor requests its link, and match search retries to that section.

## 0.2.0-alpha.1193

No changes in this release.

## 0.2.0-alpha.1192

No changes in this release.

## 0.2.0-alpha.1191

No changes in this release.

## 0.2.0-alpha.1190

No changes in this release.

## 0.2.0-alpha.1189

No changes in this release.

## 0.2.0-alpha.1188

No changes in this release.

## 0.2.0-alpha.1187

No changes in this release.

## 0.2.0-alpha.1186

### Patch Changes

- [#1893](https://github.com/rizom-ai/brains/pull/1893) [`2ccf956`](https://github.com/rizom-ai/brains/commit/2ccf9569923ef1893f7f75337e15019e7909803b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Keep usable links in visitor answers' source footers. Omit rejected links and identifiable unlinked titles from those rows without removing labels from ordinary prose or changing source attribution.

## 0.2.0-alpha.1185

No changes in this release.

## 0.2.0-alpha.1184

No changes in this release.

## 0.2.0-alpha.1183

No changes in this release.

## 0.2.0-alpha.1182

No changes in this release.

## 0.2.0-alpha.1181

No changes in this release.

## 0.2.0-alpha.1180

No changes in this release.

## 0.2.0-alpha.1179

No changes in this release.

## 0.2.0-alpha.1178

No changes in this release.

## 0.2.0-alpha.1177

No changes in this release.

## 0.2.0-alpha.1176

No changes in this release.

## 0.2.0-alpha.1175

No changes in this release.

## 0.2.0-alpha.1174

No changes in this release.

## 0.2.0-alpha.1173

### Patch Changes

- [#1857](https://github.com/rizom-ai/brains/pull/1857) [`09430c3`](https://github.com/rizom-ai/brains/commit/09430c3e0a644babb7812055643bb8e08f7b873a) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Resolve visitor answer citations from the public records and peer sources retrieved for that turn. Keep exact page sections and source credits, and show unsupported links as text instead of sending visitors to a guessed address.

## 0.2.0-alpha.1172

No changes in this release.

## 0.2.0-alpha.1171

No changes in this release.

## 0.2.0-alpha.1170

No changes in this release.

## 0.2.0-alpha.1169

No changes in this release.

## 0.2.0-alpha.1168

### Patch Changes

- [#1847](https://github.com/rizom-ai/brains/pull/1847) [`52cbc87`](https://github.com/rizom-ai/brains/commit/52cbc87e80e8da297fceebad43ba5625f3730fda) Thanks [@yeehaa123](https://github.com/yeehaa123)! - In a room in Studio's Chat, people reply to a message and mention someone, the brain included, by typing @ and a name. The list shows how many messages are new; what someone read in Studio counts as read in Element, and the other way around. Files of up to 24 MB are sent and opened there too, encrypted as Element does it: images show in place, anything else is downloaded. A conversation also stays at its newest message when an image in it loads.

## 0.2.0-alpha.1167

No changes in this release.

## 0.2.0-alpha.1166

No changes in this release.

## 0.2.0-alpha.1165

No changes in this release.

## 0.2.0-alpha.1164

No changes in this release.

## 0.2.0-alpha.1163

No changes in this release.

## 0.2.0-alpha.1162

No changes in this release.

## 0.2.0-alpha.1161

No changes in this release.

## 0.2.0-alpha.1160

No changes in this release.

## 0.2.0-alpha.1159

No changes in this release.

## 0.2.0-alpha.1158

No changes in this release.

## 0.2.0-alpha.1157

### Patch Changes

- [#1839](https://github.com/rizom-ai/brains/pull/1839) [`4646e0d`](https://github.com/rizom-ai/brains/commit/4646e0d034feb054d1bb72472a33c5d6391599e8) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Route network questions to peers with matching expertise rather than generic chat and search tools. Apply site-approved link corrections to generated guest answers, omit pages already linked from related reading, and show each contributing Brain's name only once per source row.

## 0.2.0-alpha.1156

No changes in this release.

## 0.2.0-alpha.1155

No changes in this release.

## 0.2.0-alpha.1154

No changes in this release.

## 0.2.0-alpha.1153

No changes in this release.

## 0.2.0-alpha.1152

No changes in this release.

## 0.2.0-alpha.1151

No changes in this release.

## 0.2.0-alpha.1150

No changes in this release.

## 0.2.0-alpha.1149

No changes in this release.

## 0.2.0-alpha.1148

### Patch Changes

- [#1816](https://github.com/rizom-ai/brains/pull/1816) [`979c660`](https://github.com/rizom-ai/brains/commit/979c66062670b581cc20c549046a3f5a6351f0ec) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Every fetch to an address someone else named now connects to the address that was checked. This covers Agent Cards, peer directories, standing JWKS, atproto discovery and did:web, PLC and PDS refresh, Bluesky web fetches, references, stock-photo images, HTTP-signature key fetches, chat attachments, brain sign-in, and OAuth client metadata documents. Each hop, redirects included, looks its host up once and refuses it unless every address is public. It then connects to the first of those addresses, keeping the name in the Host header and as the TLS server name, so the certificate is still verified against the name. Before, the check and the connection looked the name up separately, so a host whose DNS answer changed between the two could reach a private address.

  Brain sign-in and client metadata documents now use the shared address check. They also refuse the special-purpose ranges it refuses, such as 6to4, Teredo and documentation addresses. A sign-in to a brain whose name cannot be looked up now ends as unreachable instead of failing with an unexplained error.

  A guarded fetch now takes only a URL string or URL. Before, it sent only the URL and `init` of a `Request` it was given, silently dropping the request's method, headers, body and signal. Passing a `Request` is now a type error, and an untyped caller that passes one gets a `TypeError` before anything is sent.

## 0.2.0-alpha.1147

No changes in this release.

## 0.2.0-alpha.1146

### Patch Changes

- [#1815](https://github.com/rizom-ai/brains/pull/1815) [`064180b`](https://github.com/rizom-ai/brains/commit/064180b2b55ce1e43399b332ae72113368d71f14) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A message to another brain, and a one-shot request such as asking a peer for a shared entry or its trusted skills, now goes only to an address checked public as it is sent. The peer's host is looked up once for the request, every address it names is checked, and the connection is made to that address, with the host's name kept for the Host header and for the TLS certificate check. A peer whose name answered a public address while its Agent Card was checked and a private one when the message was sent is refused with "resolved to a non-public address" instead of being reached, and the refusal is not retried. Eval peers are answered at the address their names resolve to.

- [#1815](https://github.com/rizom-ai/brains/pull/1815) [`1bf335e`](https://github.com/rizom-ai/brains/commit/1bf335ed94d2b253519abe30e638ad5eb28bc3e0) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A chat attachment that arrives as a link, and a message interface's linked inbound attachment, are now downloaded only from a public `https` address. A link to a loopback or private address, or one that redirects to one, is skipped with "Could not read file upload" instead of being fetched, and a download stops at the upload limit even when the platform declares no size. Each download gives up after a minute.

## 0.2.0-alpha.1145

No changes in this release.

## 0.2.0-alpha.1144

No changes in this release.

## 0.2.0-alpha.1143

No changes in this release.

## 0.2.0-alpha.1142

No changes in this release.

## 0.2.0-alpha.1141

No changes in this release.

## 0.2.0-alpha.1140

No changes in this release.

## 0.2.0-alpha.1139

### Patch Changes

- [#1799](https://github.com/rizom-ai/brains/pull/1799) [`6bdcc2d`](https://github.com/rizom-ai/brains/commit/6bdcc2dc6ac248182b6610d8e1aae7e7fef21427) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A brain without mail now deploys. The generated `.env.schema` no longer marks `MAIL_TO`, `MAIL_API_KEY` and `MAIL_FROM` as required, so the Deploy workflow's env validation passes with none of them set, as `brain init` and the getting-started guide already said. Setting `MAIL_API_KEY` turns mail on, and the schema then requires `MAIL_TO` and `MAIL_FROM` too, so a deploy with the key but without the sender or the owner's address stops at validation. `brain secrets:push --dry-run` lists those two as required only when `MAIL_API_KEY` is set.

  `brain init` now writes `HCLOUD_TOKEN` to `.env.example` with the other Hetzner variables. Provisioning and every deploy need it, and it was missing.

  A new personal, professional or team brain now needs `BRAIN_ENCRYPTION_KEY` before its first deploy, as the deployment guide says: the Studio settings its `brain.yaml` enables cannot be saved without it. Its generated `.env.schema` marks the key required, so `brain secrets:push --dry-run` lists it under "Required before first deploy" instead of "Safe to ignore for now", and the deploy and provision workflows stop at env validation without it. A headless brain is unchanged, and an existing brain keeps its `.env.schema`.

## 0.2.0-alpha.1138

No changes in this release.

## 0.2.0-alpha.1137

No changes in this release.

## 0.2.0-alpha.1136

No changes in this release.

## 0.2.0-alpha.1135

No changes in this release.

## 0.2.0-alpha.1134

No changes in this release.

## 0.2.0-alpha.1133

No changes in this release.

## 0.2.0-alpha.1132

No changes in this release.

## 0.2.0-alpha.1131

### Patch Changes

- [#1756](https://github.com/rizom-ai/brains/pull/1756) [`8577cc7`](https://github.com/rizom-ai/brains/commit/8577cc7dccc17516011e4a1dfd5b5c2db7216f54) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Your Brain now fetches another brain's Agent Card, signing key and directory only from a public address. A host on a private, loopback or link-local address is refused, and so is a name that resolves to one or a redirect that points to one. A link to another brain's entry is checked when it is saved, and again each day, only when you are connected with that brain, so text a visitor sends through a form no longer makes your Brain contact anyone. A directory scan checks and saves at most 100 new agents, and reads at most 100 entries from each peer's directory.

## 0.2.0-alpha.1130

No changes in this release.

## 0.2.0-alpha.1129

No changes in this release.

## 0.2.0-alpha.1128

No changes in this release.

## 0.2.0-alpha.1127

No changes in this release.

## 0.2.0-alpha.1126

No changes in this release.

## 0.2.0-alpha.1125

No changes in this release.

## 0.2.0-alpha.1124

No changes in this release.

## 0.2.0-alpha.1123

No changes in this release.

## 0.2.0-alpha.1122

No changes in this release.

## 0.2.0-alpha.1121

No changes in this release.

## 0.2.0-alpha.1120

No changes in this release.

## 0.2.0-alpha.1119

No changes in this release.

## 0.2.0-alpha.1118

No changes in this release.

## 0.2.0-alpha.1117

No changes in this release.

## 0.2.0-alpha.1116

No changes in this release.

## 0.2.0-alpha.1115

No changes in this release.

## 0.2.0-alpha.1114

No changes in this release.

## 0.2.0-alpha.1113

No changes in this release.

## 0.2.0-alpha.1112

No changes in this release.

## 0.2.0-alpha.1111

No changes in this release.

## 0.2.0-alpha.1110

No changes in this release.

## 0.2.0-alpha.1109

### Patch Changes

- [#1589](https://github.com/rizom-ai/brains/pull/1589) [`6982937`](https://github.com/rizom-ai/brains/commit/69829371a0474cd402d24dcfa1eba6a6797a25e4) Thanks [@yeehaa123](https://github.com/yeehaa123)! - When an AI provider rejects a key, the brain logs one actionable warning, backs off requests using that credential, and reports degraded operational health without taking the site offline. A replacement key can be used immediately, and a successful retry clears the warning.

## 0.2.0-alpha.1108

No changes in this release.

## 0.2.0-alpha.1107

No changes in this release.

## 0.2.0-alpha.1106

No changes in this release.

## 0.2.0-alpha.1105

No changes in this release.

## 0.2.0-alpha.1104

No changes in this release.

## 0.2.0-alpha.1103

No changes in this release.

## 0.2.0-alpha.1102

No changes in this release.

## 0.2.0-alpha.1101

No changes in this release.

## 0.2.0-alpha.1100

No changes in this release.

## 0.2.0-alpha.1099

No changes in this release.

## 0.2.0-alpha.1098

No changes in this release.

## 0.2.0-alpha.1097

No changes in this release.

## 0.2.0-alpha.1096

No changes in this release.

## 0.2.0-alpha.1095

No changes in this release.

## 0.2.0-alpha.1094

No changes in this release.

## 0.2.0-alpha.1093

No changes in this release.

## 0.2.0-alpha.1092

No changes in this release.

## 0.2.0-alpha.1091

No changes in this release.

## 0.2.0-alpha.1090

No changes in this release.

## 0.2.0-alpha.1089

No changes in this release.

## 0.2.0-alpha.1088

No changes in this release.

## 0.2.0-alpha.1087

No changes in this release.

## 0.2.0-alpha.1086

No changes in this release.

## 0.2.0-alpha.1085

No changes in this release.

## 0.2.0-alpha.1084

No changes in this release.

## 0.2.0-alpha.1083

No changes in this release.

## 0.2.0-alpha.1082

No changes in this release.

## 0.2.0-alpha.1081

No changes in this release.

## 0.2.0-alpha.1080

No changes in this release.

## 0.2.0-alpha.1079

No changes in this release.

## 0.2.0-alpha.1078

No changes in this release.

## 0.2.0-alpha.1077

No changes in this release.

## 0.2.0-alpha.1076

No changes in this release.

## 0.2.0-alpha.1075

No changes in this release.

## 0.2.0-alpha.1074

No changes in this release.

## 0.2.0-alpha.1073

No changes in this release.

## 0.2.0-alpha.1072

No changes in this release.

## 0.2.0-alpha.1071

No changes in this release.

## 0.2.0-alpha.1070

No changes in this release.

## 0.2.0-alpha.1069

No changes in this release.

## 0.2.0-alpha.1068

No changes in this release.

## 0.2.0-alpha.1067

No changes in this release.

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

## 0.2.0-alpha.1065

No changes in this release.

## 0.2.0-alpha.1064

### Patch Changes

- [#1565](https://github.com/rizom-ai/brains/pull/1565) [`fe26752`](https://github.com/rizom-ai/brains/commit/fe267520aa91cd58c9c52c692aed36bd878e714b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A brain set to `plugins.mcp.transport: stdio` now works as a stdio MCP server when a client launches `brain start`. Its stdout carries only MCP messages: the startup banner, the `/setup` URL, the ready lines and every other log line of the supervisor, the migration step, the web process and the worker go to stderr. Requests are answered whenever they are sent, including after the worker has started, where they used to be lost. The brain stops when the client closes its end of the connection.

## 0.2.0-alpha.1063

No changes in this release.

## 0.2.0-alpha.1062

No changes in this release.

## 0.2.0-alpha.1061

No changes in this release.

## 0.2.0-alpha.1060

No changes in this release.

## 0.2.0-alpha.1059

No changes in this release.

## 0.2.0-alpha.1058

No changes in this release.

## 0.2.0-alpha.1057

No changes in this release.

## 0.2.0-alpha.1056

No changes in this release.

## 0.2.0-alpha.1055

No changes in this release.

## 0.2.0-alpha.1054

No changes in this release.

## 0.2.0-alpha.1053

No changes in this release.

## 0.2.0-alpha.1052

No changes in this release.

## 0.2.0-alpha.1051

No changes in this release.

## 0.2.0-alpha.1050

No changes in this release.

## 0.2.0-alpha.1049

No changes in this release.

## 0.2.0-alpha.1048

No changes in this release.

## 0.2.0-alpha.1047

### Patch Changes

- [#1527](https://github.com/rizom-ai/brains/pull/1527) [`5989bc9`](https://github.com/rizom-ai/brains/commit/5989bc94c422c0990e06a233460700ee3e191c99) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Help readers check access, hand over decisions, recover a Brain and verify publication. Include section search data on the docs directory and guide band, and avoid implying every Brain supports every guide.

## 0.2.0-alpha.1046

No changes in this release.

## 0.2.0-alpha.1045

No changes in this release.

## 0.2.0-alpha.1044

No changes in this release.

## 0.2.0-alpha.1043

No changes in this release.

## 0.2.0-alpha.1042

No changes in this release.

## 0.2.0-alpha.1041

No changes in this release.

## 0.2.0-alpha.1040

No changes in this release.

## 0.2.0-alpha.1039

No changes in this release.

## 0.2.0-alpha.1038

No changes in this release.

## 0.2.0-alpha.1037

No changes in this release.

## 0.2.0-alpha.1036

No changes in this release.

## 0.2.0-alpha.1035

No changes in this release.

## 0.2.0-alpha.1034

No changes in this release.

## 0.2.0-alpha.1033

No changes in this release.

## 0.2.0-alpha.1032

No changes in this release.

## 0.2.0-alpha.1031

No changes in this release.

## 0.2.0-alpha.1030

No changes in this release.

## 0.2.0-alpha.1029

No changes in this release.

## 0.2.0-alpha.1028

No changes in this release.

## 0.2.0-alpha.1027

No changes in this release.

## 0.2.0-alpha.1026

No changes in this release.

## 0.2.0-alpha.1025

No changes in this release.

## 0.2.0-alpha.1024

No changes in this release.

## 0.2.0-alpha.1023

No changes in this release.

## 0.2.0-alpha.1022

No changes in this release.

## 0.2.0-alpha.1021

No changes in this release.

## 0.2.0-alpha.1020

No changes in this release.

## 0.2.0-alpha.1019

No changes in this release.

## 0.2.0-alpha.1018

No changes in this release.

## 0.2.0-alpha.1017

No changes in this release.

## 0.2.0-alpha.1016

No changes in this release.

## 0.2.0-alpha.1015

No changes in this release.

## 0.2.0-alpha.1014

No changes in this release.

## 0.2.0-alpha.1013

No changes in this release.

## 0.2.0-alpha.1012

No changes in this release.

## 0.2.0-alpha.1011

### Patch Changes

- [#1434](https://github.com/rizom-ai/brains/pull/1434) [`e98aa6c`](https://github.com/rizom-ai/brains/commit/e98aa6c6724196355561fb802abb6d4419844c7a) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Let themes that embed their fonts opt out of remote console font links. Studio can take its mark, selection and writing surface styles from the configured theme. Studio keeps new text typed during a save, makes Markdown easier to find and returns focus when the Details sheet closes. Improve list semantics in the docs index and guide navigation. Fingerprint the final stylesheet and site-provided scripts and styles so returning readers load the assets that match the page.

  Accept spaces within source IDs in references and shared copies, preserving the author's exact ID instead of requiring a slug.

## 0.2.0-alpha.1010

No changes in this release.

## 0.2.0-alpha.1009

### Patch Changes

- [#1460](https://github.com/rizom-ai/brains/pull/1460) [`f0350f4`](https://github.com/rizom-ai/brains/commit/f0350f4cd30eccdacbb04fb72e34359884c1206d) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Keep a visitor's console clean on Paperstage pages. Asking on stage tells a visitor who isn't signed in "no" without an error, a new talk's page only keeps it with an email when the browser is signed in, form and Paperstage pages let the site's Cloudflare analytics load so they're counted too, and every site build writes `/favicon.ico` from the site's icon.

## 0.2.0-alpha.1008

No changes in this release.

## 0.2.0-alpha.1007

No changes in this release.

## 0.2.0-alpha.1006

No changes in this release.

## 0.2.0-alpha.1005

No changes in this release.

## 0.2.0-alpha.1004

No changes in this release.

## 0.2.0-alpha.1003

### Patch Changes

- [#1435](https://github.com/rizom-ai/brains/pull/1435) [`5efb898`](https://github.com/rizom-ai/brains/commit/5efb898864de78b70f194505b2c14475d4e3dbb2) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Tell visitors apart behind the brain's own proxy. Routes now get `visitorAddress` beside the socket peer: behind a private proxy it is the address Cloudflare saw, else the address the proxy forwarded. Form limits count per visitor instead of treating everyone behind the proxy as one network, and OAuth client registration no longer trusts address headers from anyone who sends them.

## 0.2.0-alpha.1002

No changes in this release.

## 0.2.0-alpha.1001

No changes in this release.

## 0.2.0-alpha.1000

No changes in this release.

## 0.2.0-alpha.999

No changes in this release.

## 0.2.0-alpha.998

No changes in this release.

## 0.2.0-alpha.997

No changes in this release.

## 0.2.0-alpha.996

No changes in this release.

## 0.2.0-alpha.995

No changes in this release.

## 0.2.0-alpha.994

No changes in this release.

## 0.2.0-alpha.993

No changes in this release.

## 0.2.0-alpha.992

No changes in this release.

## 0.2.0-alpha.991

No changes in this release.

## 0.2.0-alpha.990

No changes in this release.

## 0.2.0-alpha.989

No changes in this release.

## 0.2.0-alpha.988

No changes in this release.

## 0.2.0-alpha.987

No changes in this release.

## 0.2.0-alpha.986

No changes in this release.

## 0.2.0-alpha.985

No changes in this release.

## 0.2.0-alpha.984

No changes in this release.

## 0.2.0-alpha.983

No changes in this release.

## 0.2.0-alpha.982

No changes in this release.

## 0.2.0-alpha.981

No changes in this release.

## 0.2.0-alpha.980

No changes in this release.

## 0.2.0-alpha.979

No changes in this release.

## 0.2.0-alpha.978

No changes in this release.

## 0.2.0-alpha.977

No changes in this release.

## 0.2.0-alpha.976

No changes in this release.

## 0.2.0-alpha.975

No changes in this release.

## 0.2.0-alpha.974

No changes in this release.

## 0.2.0-alpha.973

No changes in this release.

## 0.2.0-alpha.972

No changes in this release.

## 0.2.0-alpha.971

No changes in this release.

## 0.2.0-alpha.970

No changes in this release.

## 0.2.0-alpha.969

No changes in this release.

## 0.2.0-alpha.968

No changes in this release.

## 0.2.0-alpha.967

No changes in this release.

## 0.2.0-alpha.966

No changes in this release.

## 0.2.0-alpha.965

No changes in this release.

## 0.2.0-alpha.964

No changes in this release.

## 0.2.0-alpha.963

No changes in this release.

## 0.2.0-alpha.962

No changes in this release.

## 0.2.0-alpha.961

No changes in this release.

## 0.2.0-alpha.960

No changes in this release.

## 0.2.0-alpha.959

No changes in this release.

## 0.2.0-alpha.958

No changes in this release.

## 0.2.0-alpha.957

No changes in this release.

## 0.2.0-alpha.956

No changes in this release.

## 0.2.0-alpha.955

No changes in this release.

## 0.2.0-alpha.954

No changes in this release.

## 0.2.0-alpha.953

No changes in this release.

## 0.2.0-alpha.952

No changes in this release.

## 0.2.0-alpha.951

No changes in this release.

## 0.2.0-alpha.950

No changes in this release.

## 0.2.0-alpha.949

No changes in this release.

## 0.2.0-alpha.948

No changes in this release.

## 0.2.0-alpha.947

No changes in this release.

## 0.2.0-alpha.946

No changes in this release.

## 0.2.0-alpha.945

No changes in this release.

## 0.2.0-alpha.944

No changes in this release.

## 0.2.0-alpha.943

No changes in this release.

## 0.2.0-alpha.942

No changes in this release.

## 0.2.0-alpha.941

No changes in this release.

## 0.2.0-alpha.940

No changes in this release.

## 0.2.0-alpha.939

No changes in this release.

## 0.2.0-alpha.938

No changes in this release.

## 0.2.0-alpha.937

No changes in this release.

## 0.2.0-alpha.936

No changes in this release.

## 0.2.0-alpha.935

No changes in this release.

## 0.2.0-alpha.934

No changes in this release.

## 0.2.0-alpha.933

No changes in this release.

## 0.2.0-alpha.932

No changes in this release.

## 0.2.0-alpha.931

No changes in this release.

## 0.2.0-alpha.930

### Patch Changes

- [#1322](https://github.com/rizom-ai/brains/pull/1322) [`fe692e7`](https://github.com/rizom-ai/brains/commit/fe692e7ad571a1ebf608480c7cb02cd95c0c7944) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Another brain's entry now has one address everywhere: `@brain/type/id`, as in a link like `[[@yeehaa.io/post/x]]`.

  - **References and shared copies hold that address.** Their `sourceBrain`, `sourceEntityType` and `sourceEntityId` fields are replaced by one `address` field. A reference keeps `sourceUri` as where it came from. Your stored references and shared copies are moved to the new form once, when the brain starts after this update; nothing else about them changes. A reference's brain is the domain its author's `did:web` names, or else the host of its page.
  - **Shared copies on the drive.** A copy of another brain's entry sits on the drive and in a synced vault at its address, `@brain/type/id.md`, as its owner wrote it. A link to the entry then opens the copy in Obsidian and Neovim, read-only. The drive refuses to save, delete or add anything there, and the vault puts back any edit made there. Connected brains' own records (`agent/`) are no longer on the drive.
  - **Shared entries resolve between trusted brains.** A link to an entry another brain shares with yours, not only a public one, now resolves when that brain trusts yours. Brains from before this update answer as they did.
  - **A link that stops resolving is flagged in the Inbox.** When an entry a link points at is gone, or its brain stops answering, the Inbox says so. The link itself is left as you wrote it.

## 0.2.0-alpha.929

No changes in this release.

## 0.2.0-alpha.928

No changes in this release.

## 0.2.0-alpha.927

No changes in this release.

## 0.2.0-alpha.926

No changes in this release.

## 0.2.0-alpha.925

No changes in this release.

## 0.2.0-alpha.924

No changes in this release.

## 0.2.0-alpha.923

No changes in this release.

## 0.2.0-alpha.922

No changes in this release.

## 0.2.0-alpha.921

### Patch Changes

- [#1312](https://github.com/rizom-ai/brains/pull/1312) [`8e790b1`](https://github.com/rizom-ai/brains/commit/8e790b13f6921d899f6e989fc705932e6959329d) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The link conversion (`system_convert-links`) now also converts Markdown links that point at one of the brain's own entries, whether written as `[words](type:id)`, as a page path like `/docs/some-page`, or as a full address on the brain's own site. Each becomes `[[type/id|words]]`, keeping its words and any heading. Links to other brains and other sites stay as written. As before, the first call only reports what it would change, and nothing is written until it is confirmed.

## 0.2.0-alpha.920

No changes in this release.

## 0.2.0-alpha.919

No changes in this release.

## 0.2.0-alpha.918

No changes in this release.

## 0.2.0-alpha.917

No changes in this release.

## 0.2.0-alpha.916

No changes in this release.

## 0.2.0-alpha.915

No changes in this release.

## 0.2.0-alpha.914

No changes in this release.

## 0.2.0-alpha.913

No changes in this release.

## 0.2.0-alpha.912

No changes in this release.

## 0.2.0-alpha.911

No changes in this release.

## 0.2.0-alpha.910

No changes in this release.

## 0.2.0-alpha.909

No changes in this release.

## 0.2.0-alpha.908

### Patch Changes

- [#1295](https://github.com/rizom-ai/brains/pull/1295) [`c267c1e`](https://github.com/rizom-ai/brains/commit/c267c1e8df267d8c8f2dc3e1df0913a8ebe2ad5d) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A note can link to another brain's entry, and the site links to that entry's page.

  - Write the link as `[[@yeehaa.io/post/scale-without-a-center|words]]`: the brain's domain after `@`, then the entry's type and id, as a link to your own brain's entry is written.
  - When an entry with such a link is saved, your brain asks that brain where the entry is, and asks again every day. The site links the words to the entry's page there once that brain answers. An entry that brain does not show publicly stays as its words, never a dead link.
  - Any brain may ask yours where one of your public, published entries is. It gets the title and the page, never the text, and no AI model runs to answer.
  - Studio shows such a link as its words for now.
  - A type name is lowercase letters, digits and dashes, starting with a letter, so it is never mistaken for a brain's domain. A plugin registering any other name is refused.

## 0.2.0-alpha.907

No changes in this release.

## 0.2.0-alpha.906

No changes in this release.

## 0.2.0-alpha.905

No changes in this release.

## 0.2.0-alpha.904

No changes in this release.

## 0.2.0-alpha.903

No changes in this release.

## 0.2.0-alpha.902

No changes in this release.

## 0.2.0-alpha.901

No changes in this release.

## 0.2.0-alpha.900

No changes in this release.

## 0.2.0-alpha.899

No changes in this release.

## 0.2.0-alpha.898

No changes in this release.

## 0.2.0-alpha.897

No changes in this release.

## 0.2.0-alpha.896

No changes in this release.

## 0.2.0-alpha.895

No changes in this release.

## 0.2.0-alpha.894

No changes in this release.

## 0.2.0-alpha.893

No changes in this release.

## 0.2.0-alpha.892

No changes in this release.

## 0.2.0-alpha.891

No changes in this release.

## 0.2.0-alpha.890

No changes in this release.

## 0.2.0-alpha.889

No changes in this release.

## 0.2.0-alpha.888

No changes in this release.

## 0.2.0-alpha.887

No changes in this release.

## 0.2.0-alpha.886

No changes in this release.

## 0.2.0-alpha.885

No changes in this release.

## 0.2.0-alpha.884

No changes in this release.

## 0.2.0-alpha.883

No changes in this release.

## 0.2.0-alpha.882

No changes in this release.

## 0.2.0-alpha.881

No changes in this release.

## 0.2.0-alpha.880

No changes in this release.

## 0.2.0-alpha.879

No changes in this release.

## 0.2.0-alpha.878

No changes in this release.

## 0.2.0-alpha.877

No changes in this release.

## 0.2.0-alpha.876

No changes in this release.

## 0.2.0-alpha.875

No changes in this release.

## 0.2.0-alpha.874

No changes in this release.

## 0.2.0-alpha.873

No changes in this release.

## 0.2.0-alpha.872

No changes in this release.

## 0.2.0-alpha.871

No changes in this release.

## 0.2.0-alpha.870

No changes in this release.

## 0.2.0-alpha.869

No changes in this release.

## 0.2.0-alpha.868

No changes in this release.

## 0.2.0-alpha.867

No changes in this release.

## 0.2.0-alpha.866

No changes in this release.

## 0.2.0-alpha.865

No changes in this release.

## 0.2.0-alpha.864

No changes in this release.

## 0.2.0-alpha.863

No changes in this release.

## 0.2.0-alpha.862

No changes in this release.

## 0.2.0-alpha.861

No changes in this release.

## 0.2.0-alpha.860

No changes in this release.

## 0.2.0-alpha.859

No changes in this release.

## 0.2.0-alpha.858

No changes in this release.

## 0.2.0-alpha.857

No changes in this release.

## 0.2.0-alpha.856

No changes in this release.

## 0.2.0-alpha.855

No changes in this release.

## 0.2.0-alpha.854

No changes in this release.

## 0.2.0-alpha.853

No changes in this release.

## 0.2.0-alpha.852

No changes in this release.

## 0.2.0-alpha.851

No changes in this release.

## 0.2.0-alpha.850

No changes in this release.

## 0.2.0-alpha.849

No changes in this release.

## 0.2.0-alpha.848

No changes in this release.

## 0.2.0-alpha.847

No changes in this release.

## 0.2.0-alpha.846

No changes in this release.

## 0.2.0-alpha.845

No changes in this release.

## 0.2.0-alpha.844

No changes in this release.

## 0.2.0-alpha.843

No changes in this release.

## 0.2.0-alpha.842

### Minor Changes

- [#1161](https://github.com/rizom-ai/brains/pull/1161) [`9537af7`](https://github.com/rizom-ai/brains/commit/9537af7ec22a3dc90cb4d302982788bc9c625192) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `system_convert-links` writes a brain's links to entries in the one form, `[[type/id|words]]`. A short `[[id]]` gains its type, and a link without words gains the entry's title. The first call reports every change and every link it cannot place (no such entry, or an id several types share) and writes nothing. Only the confirmed call rewrites, and each entry only if it is unchanged since it was read. Admin only: an admin asks for it in chat, and its report comes as the confirmation.

## 0.2.0-alpha.841

No changes in this release.

## 0.2.0-alpha.840

No changes in this release.

## 0.2.0-alpha.839

No changes in this release.

## 0.2.0-alpha.838

No changes in this release.

## 0.2.0-alpha.837

No changes in this release.

## 0.2.0-alpha.836

No changes in this release.

## 0.2.0-alpha.835

No changes in this release.

## 0.2.0-alpha.834

No changes in this release.

## 0.2.0-alpha.833

No changes in this release.

## 0.2.0-alpha.832

No changes in this release.

## 0.2.0-alpha.831

No changes in this release.

## 0.2.0-alpha.830

No changes in this release.

## 0.2.0-alpha.829

No changes in this release.

## 0.2.0-alpha.828

No changes in this release.

## 0.2.0-alpha.827

No changes in this release.

## 0.2.0-alpha.826

No changes in this release.

## 0.2.0-alpha.825

No changes in this release.

## 0.2.0-alpha.824

No changes in this release.

## 0.2.0-alpha.823

No changes in this release.

## 0.2.0-alpha.822

No changes in this release.

## 0.2.0-alpha.821

No changes in this release.

## 0.2.0-alpha.820

No changes in this release.

## 0.2.0-alpha.819

No changes in this release.

## 0.2.0-alpha.818

No changes in this release.

## 0.2.0-alpha.817

No changes in this release.

## 0.2.0-alpha.816

No changes in this release.

## 0.2.0-alpha.815

No changes in this release.

## 0.2.0-alpha.814

No changes in this release.

## 0.2.0-alpha.813

No changes in this release.

## 0.2.0-alpha.812

No changes in this release.

## 0.2.0-alpha.811

No changes in this release.

## 0.2.0-alpha.810

No changes in this release.

## 0.2.0-alpha.809

No changes in this release.

## 0.2.0-alpha.808

No changes in this release.

## 0.2.0-alpha.807

No changes in this release.

## 0.2.0-alpha.806

No changes in this release.

## 0.2.0-alpha.805

No changes in this release.

## 0.2.0-alpha.804

No changes in this release.

## 0.2.0-alpha.803

No changes in this release.

## 0.2.0-alpha.802

No changes in this release.

## 0.2.0-alpha.801

No changes in this release.

## 0.2.0-alpha.800

No changes in this release.

## 0.2.0-alpha.799

No changes in this release.

## 0.2.0-alpha.798

No changes in this release.

## 0.2.0-alpha.797

No changes in this release.

## 0.2.0-alpha.796

No changes in this release.

## 0.2.0-alpha.795

No changes in this release.

## 0.2.0-alpha.794

No changes in this release.

## 0.2.0-alpha.793

No changes in this release.

## 0.2.0-alpha.792

No changes in this release.

## 0.2.0-alpha.791

No changes in this release.

## 0.2.0-alpha.790

No changes in this release.

## 0.2.0-alpha.789

No changes in this release.

## 0.2.0-alpha.788

No changes in this release.

## 0.2.0-alpha.787

No changes in this release.

## 0.2.0-alpha.786

No changes in this release.

## 0.2.0-alpha.785

No changes in this release.

## 0.2.0-alpha.784

No changes in this release.

## 0.2.0-alpha.783

No changes in this release.

## 0.2.0-alpha.782

No changes in this release.

## 0.2.0-alpha.781

No changes in this release.

## 0.2.0-alpha.780

No changes in this release.

## 0.2.0-alpha.779

No changes in this release.

## 0.2.0-alpha.778

No changes in this release.

## 0.2.0-alpha.777

No changes in this release.

## 0.2.0-alpha.776

No changes in this release.

## 0.2.0-alpha.775

No changes in this release.

## 0.2.0-alpha.774

No changes in this release.

## 0.2.0-alpha.773

No changes in this release.

## 0.2.0-alpha.772

No changes in this release.

## 0.2.0-alpha.771

No changes in this release.

## 0.2.0-alpha.770

No changes in this release.

## 0.2.0-alpha.769

No changes in this release.

## 0.2.0-alpha.768

No changes in this release.

## 0.2.0-alpha.767

No changes in this release.

## 0.2.0-alpha.766

No changes in this release.

## 0.2.0-alpha.765

No changes in this release.

## 0.2.0-alpha.764

No changes in this release.

## 0.2.0-alpha.763

No changes in this release.

## 0.2.0-alpha.762

No changes in this release.

## 0.2.0-alpha.761

No changes in this release.

## 0.2.0-alpha.760

No changes in this release.

## 0.2.0-alpha.759

No changes in this release.

## 0.2.0-alpha.758

No changes in this release.

## 0.2.0-alpha.757

No changes in this release.

## 0.2.0-alpha.756

No changes in this release.

## 0.2.0-alpha.755

No changes in this release.

## 0.2.0-alpha.754

No changes in this release.

## 0.2.0-alpha.753

No changes in this release.

## 0.2.0-alpha.752

No changes in this release.

## 0.2.0-alpha.751

No changes in this release.

## 0.2.0-alpha.750

No changes in this release.

## 0.2.0-alpha.749

No changes in this release.

## 0.2.0-alpha.748

No changes in this release.

## 0.2.0-alpha.747

### Patch Changes

- [#1003](https://github.com/rizom-ai/brains/pull/1003) [`2aaa9d1`](https://github.com/rizom-ai/brains/commit/2aaa9d14fb6facf57d4767663729d8e983428f9a) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A file in `brain-data/` edited while its entry also changed in the brain no longer loses silently, and no longer overwrites the newer entry. Directory sync now records the version a file and its entry last agreed on. An edited file over an unchanged entry imports as before; when both changed, the entry stays, the file's text is kept as a conflict in the Inbox, and the file is rewritten with the brain's version. From the Inbox the losing version can be applied over the current one or dismissed, with a diff between the two. A file that was removed while its entry changed deletes nothing and is written back. The new `conflict` entity type is part of the core bundle; it is never public, stays out of search, and cannot be written from Studio, chat or MCP. Directory sync refuses to start in a brain without it.

  A git pull no longer lets the remote overwrite what the brain changed. Changes to different parts of a file merge; where both changed the same lines the brain's version stays and the remote's is kept as a conflict in the Inbox. A file the remote deleted while the brain changed it is kept. A checkout that shares no history with its remote still takes the remote's version.

  A drive save that names no version (rclone, Finder, Explorer) is now based on the version that mount last read or saved. Over a newer version it is kept as a conflict and answered as saved, so the client does not retry it and the newer version is not overwritten; a delete over a newer version is refused with 409. Saves that name their version with `If-Match` still get 412. The drive refuses to start in a brain without the `conflict` type.

  A Studio save over a version that changed since the editor opened it is kept as a conflict in the Inbox before it is refused, so closing the tab no longer loses it. The save and its version check are now one write, and a save that names no version is refused. A save that changes nothing stays a save.

  Background work no longer overwrites an edit made while it was running. Recording a completed or failed publish, setting a stock photo as cover, numbering mail in a thread, refreshing or archiving a discovered agent and merging directory introducers now write only over the version they read, and make their change again on the current version when it moved on. A topic merge synthesized from a version that changed since is dropped and reviewed again on a later run.

  An image file in `brain-data/` or an image saved through the drive never replaces a newer image the brain holds: the file is put back as the brain's image, and the drive refuses the save.

  From the editor's comparison, the person whose save was refused can settle it there: save their kept version over the latest, or take the latest, which removes the conflict from the Inbox. An editor can resolve only a conflict that holds their own save; an admin can resolve any.

## 0.2.0-alpha.746

No changes in this release.

## 0.2.0-alpha.745

No changes in this release.

## 0.2.0-alpha.744

No changes in this release.

## 0.2.0-alpha.743

No changes in this release.

## 0.2.0-alpha.742

No changes in this release.

## 0.2.0-alpha.741

No changes in this release.

## 0.2.0-alpha.740

No changes in this release.

## 0.2.0-alpha.739

No changes in this release.

## 0.2.0-alpha.738

No changes in this release.

## 0.2.0-alpha.737

No changes in this release.

## 0.2.0-alpha.736

No changes in this release.

## 0.2.0-alpha.735

No changes in this release.

## 0.2.0-alpha.734

No changes in this release.

## 0.2.0-alpha.733

No changes in this release.

## 0.2.0-alpha.732

No changes in this release.

## 0.2.0-alpha.731

No changes in this release.

## 0.2.0-alpha.730

No changes in this release.

## 0.2.0-alpha.729

No changes in this release.

## 0.2.0-alpha.728

No changes in this release.

## 0.2.0-alpha.727

No changes in this release.

## 0.2.0-alpha.726

No changes in this release.

## 0.2.0-alpha.725

No changes in this release.

## 0.2.0-alpha.724

No changes in this release.

## 0.2.0-alpha.723

No changes in this release.

## 0.2.0-alpha.722

No changes in this release.

## 0.2.0-alpha.721

No changes in this release.

## 0.2.0-alpha.720

No changes in this release.

## 0.2.0-alpha.719

No changes in this release.

## 0.2.0-alpha.718

No changes in this release.

## 0.2.0-alpha.717

No changes in this release.

## 0.2.0-alpha.716

No changes in this release.

## 0.2.0-alpha.715

No changes in this release.

## 0.2.0-alpha.714

No changes in this release.

## 0.2.0-alpha.713

No changes in this release.

## 0.2.0-alpha.712

No changes in this release.

## 0.2.0-alpha.711

No changes in this release.

## 0.2.0-alpha.710

No changes in this release.

## 0.2.0-alpha.709

No changes in this release.

## 0.2.0-alpha.708

No changes in this release.

## 0.2.0-alpha.707

No changes in this release.

## 0.2.0-alpha.706

No changes in this release.

## 0.2.0-alpha.705

No changes in this release.

## 0.2.0-alpha.704

No changes in this release.

## 0.2.0-alpha.703

No changes in this release.

## 0.2.0-alpha.702

No changes in this release.

## 0.2.0-alpha.701

No changes in this release.

## 0.2.0-alpha.700

No changes in this release.

## 0.2.0-alpha.699

No changes in this release.

## 0.2.0-alpha.698

No changes in this release.

## 0.2.0-alpha.697

No changes in this release.

## 0.2.0-alpha.696

No changes in this release.

## 0.2.0-alpha.695

No changes in this release.

## 0.2.0-alpha.694

No changes in this release.

## 0.2.0-alpha.693

No changes in this release.

## 0.2.0-alpha.692

No changes in this release.

## 0.2.0-alpha.691

No changes in this release.

## 0.2.0-alpha.690

No changes in this release.

## 0.2.0-alpha.689

No changes in this release.

## 0.2.0-alpha.688

No changes in this release.

## 0.2.0-alpha.687

No changes in this release.

## 0.2.0-alpha.686

No changes in this release.

## 0.2.0-alpha.685

No changes in this release.

## 0.2.0-alpha.684

No changes in this release.

## 0.2.0-alpha.683

No changes in this release.

## 0.2.0-alpha.682

No changes in this release.

## 0.2.0-alpha.681

No changes in this release.

## 0.2.0-alpha.680

No changes in this release.

## 0.2.0-alpha.679

No changes in this release.

## 0.2.0-alpha.678

No changes in this release.

## 0.2.0-alpha.677

No changes in this release.

## 0.2.0-alpha.676

No changes in this release.

## 0.2.0-alpha.675

No changes in this release.

## 0.2.0-alpha.674

No changes in this release.

## 0.2.0-alpha.673

No changes in this release.

## 0.2.0-alpha.672

No changes in this release.

## 0.2.0-alpha.671

No changes in this release.

## 0.2.0-alpha.670

No changes in this release.

## 0.2.0-alpha.669

No changes in this release.

## 0.2.0-alpha.668

No changes in this release.

## 0.2.0-alpha.667

No changes in this release.

## 0.2.0-alpha.666

No changes in this release.

## 0.2.0-alpha.665

No changes in this release.

## 0.2.0-alpha.664

No changes in this release.

## 0.2.0-alpha.663

No changes in this release.

## 0.2.0-alpha.662

No changes in this release.

## 0.2.0-alpha.661

No changes in this release.

## 0.2.0-alpha.660

No changes in this release.

## 0.2.0-alpha.659

No changes in this release.

## 0.2.0-alpha.658

No changes in this release.

## 0.2.0-alpha.657

No changes in this release.

## 0.2.0-alpha.656

No changes in this release.

## 0.2.0-alpha.655

No changes in this release.

## 0.2.0-alpha.654

No changes in this release.

## 0.2.0-alpha.653

No changes in this release.

## 0.2.0-alpha.652

No changes in this release.

## 0.2.0-alpha.651

No changes in this release.

## 0.2.0-alpha.650

No changes in this release.

## 0.2.0-alpha.649

No changes in this release.

## 0.2.0-alpha.648

No changes in this release.

## 0.2.0-alpha.647

No changes in this release.

## 0.2.0-alpha.646

No changes in this release.

## 0.2.0-alpha.645

No changes in this release.

## 0.2.0-alpha.644

### Patch Changes

- [#840](https://github.com/rizom-ai/brains/pull/840) [`7963f25`](https://github.com/rizom-ai/brains/commit/7963f256c4c11009fd333643bffc805a0e9119d8) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A service writes its own account settings for an account the runtime vouches for. The `tools` and `routes` slots of a service that declares `accountSettings` are given `accountSettings`: `save(values)` writes the current caller's own account, `claim()` returns a single-use state naming the caller's account and, through a browser session, that session's account, and `redeem(state, produce)` consumes a claim before `produce` runs and writes what it returns, from a session of the same account when the claim was made in one. A refused value is named by its field alone. The consent-state lifetime main's LinkedIn import uses, ten minutes and twenty waiting, is now `CONSENT_STATE_LIFETIME` in `@brains/utils/single-use-store`, which the import and the runtime share.

- [#840](https://github.com/rizom-ai/brains/pull/840) [`4a8d3c7`](https://github.com/rizom-ai/brains/commit/4a8d3c708b793f738f7fb95d29b7d9254ccacee6) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A literal returned inline from a `defineTool` `execute` keeps its literal type, with or without parameters, so an enum value in the output no longer needs a cast. A tool's `confirmation` may be a function of its parsed input. A service tool's failure reaches its caller in its public form, `{ success: false, code, error }`: an `SdkError`'s code and `publicMessage`, or else the code's standard message, never the message a failure was thrown with, which stays in the brain's debug log. Refused input is `invalid_input`, and its message names each offending path and why, as main's class tools always have, cut between whole issues to the 1024-character public bound; another error from `execute` is `handler_failed`, an answer outside the output schema is `invalid_response`, and a call whose caller has gone is `cancelled`. Content-generation limits keep their message as `invalid_input`.

## 0.2.0-alpha.643

No changes in this release.

## 0.2.0-alpha.642

No changes in this release.

## 0.2.0-alpha.641

No changes in this release.

## 0.2.0-alpha.640

No changes in this release.

## 0.2.0-alpha.639

No changes in this release.

## 0.2.0-alpha.638

No changes in this release.

## 0.2.0-alpha.637

No changes in this release.

## 0.2.0-alpha.636

No changes in this release.

## 0.2.0-alpha.635

No changes in this release.

## 0.2.0-alpha.634

No changes in this release.

## 0.2.0-alpha.633

### Patch Changes

- [#828](https://github.com/rizom-ai/brains/pull/828) [`a449334`](https://github.com/rizom-ai/brains/commit/a449334d9d2fd31f95a161444008e3ab5b959891) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A new opt-in `oauth-broker` plugin lets brains connect LinkedIn without their own LinkedIn app. One central brain holds the shared app and its single callback; each instance brain configures `plugins.linkedin-import.broker` (`url`, `instanceId`, `secret`, `returnUri` ending at `/linkedin/oauth/broker/return`) in place of `oauth`. Connecting starts at the broker, LinkedIn returns to the broker, and the broker sends the owner back with a two-minute, single-use grant that only that instance can redeem for the token. Each instance may start ten connections per ten minutes.

## 0.2.0-alpha.632

No changes in this release.

## 0.2.0-alpha.631

No changes in this release.

## 0.2.0-alpha.630

No changes in this release.

## 0.2.0-alpha.629

No changes in this release.

## 0.2.0-alpha.628

No changes in this release.

## 0.2.0-alpha.627

No changes in this release.

## 0.2.0-alpha.626

No changes in this release.

## 0.2.0-alpha.625

No changes in this release.

## 0.2.0-alpha.624

No changes in this release.

## 0.2.0-alpha.623

No changes in this release.

## 0.2.0-alpha.622

No changes in this release.

## 0.2.0-alpha.621

No changes in this release.

## 0.2.0-alpha.620

No changes in this release.

## 0.2.0-alpha.619

No changes in this release.

## 0.2.0-alpha.618

No changes in this release.

## 0.2.0-alpha.617

No changes in this release.

## 0.2.0-alpha.616

No changes in this release.

## 0.2.0-alpha.615

No changes in this release.

## 0.2.0-alpha.614

No changes in this release.

## 0.2.0-alpha.613

No changes in this release.

## 0.2.0-alpha.612

No changes in this release.

## 0.2.0-alpha.611

No changes in this release.

## 0.2.0-alpha.610

No changes in this release.

## 0.2.0-alpha.609

No changes in this release.

## 0.2.0-alpha.608

No changes in this release.

## 0.2.0-alpha.607

No changes in this release.

## 0.2.0-alpha.606

No changes in this release.

## 0.2.0-alpha.605

No changes in this release.

## 0.2.0-alpha.604

No changes in this release.

## 0.2.0-alpha.603

No changes in this release.

## 0.2.0-alpha.602

No changes in this release.

## 0.2.0-alpha.601

No changes in this release.

## 0.2.0-alpha.600

No changes in this release.

## 0.2.0-alpha.599

No changes in this release.

## 0.2.0-alpha.598

No changes in this release.

## 0.2.0-alpha.597

No changes in this release.

## 0.2.0-alpha.596

No changes in this release.

## 0.2.0-alpha.595

No changes in this release.

## 0.2.0-alpha.594

No changes in this release.

## 0.2.0-alpha.593

No changes in this release.

## 0.2.0-alpha.592

No changes in this release.

## 0.2.0-alpha.591

No changes in this release.

## 0.2.0-alpha.590

No changes in this release.

## 0.2.0-alpha.589

No changes in this release.

## 0.2.0-alpha.588

No changes in this release.

## 0.2.0-alpha.587

No changes in this release.

## 0.2.0-alpha.586

No changes in this release.

## 0.2.0-alpha.585

No changes in this release.

## 0.2.0-alpha.584

No changes in this release.

## 0.2.0-alpha.583

No changes in this release.

## 0.2.0-alpha.582

No changes in this release.

## 0.2.0-alpha.581

No changes in this release.

## 0.2.0-alpha.580

No changes in this release.

## 0.2.0-alpha.579

No changes in this release.

## 0.2.0-alpha.578

No changes in this release.

## 0.2.0-alpha.577

No changes in this release.

## 0.2.0-alpha.576

No changes in this release.

## 0.2.0-alpha.575

No changes in this release.

## 0.2.0-alpha.574

No changes in this release.

## 0.2.0-alpha.573

No changes in this release.

## 0.2.0-alpha.572

No changes in this release.

## 0.2.0-alpha.571

No changes in this release.

## 0.2.0-alpha.570

No changes in this release.

## 0.2.0-alpha.569

No changes in this release.

## 0.2.0-alpha.568

No changes in this release.

## 0.2.0-alpha.567

No changes in this release.

## 0.2.0-alpha.566

No changes in this release.

## 0.2.0-alpha.565

No changes in this release.

## 0.2.0-alpha.564

No changes in this release.

## 0.2.0-alpha.563

No changes in this release.

## 0.2.0-alpha.562

No changes in this release.

## 0.2.0-alpha.561

No changes in this release.

## 0.2.0-alpha.560

No changes in this release.

## 0.2.0-alpha.559

No changes in this release.

## 0.2.0-alpha.558

No changes in this release.

## 0.2.0-alpha.557

No changes in this release.

## 0.2.0-alpha.556

No changes in this release.

## 0.2.0-alpha.555

No changes in this release.

## 0.2.0-alpha.554

No changes in this release.

## 0.2.0-alpha.553

No changes in this release.

## 0.2.0-alpha.552

### Patch Changes

- [#632](https://github.com/rizom-ai/brains/pull/632) [`fc9c13a`](https://github.com/rizom-ai/brains/commit/fc9c13abe1c72c6c132c0e3c95ffe745f4930333) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Replace gray-matter's legacy YAML dependency chain with the existing maintained YAML 4 parser, removing sprintf-js from the runtime dependency graph. Preserve YAML/JSON frontmatter, existing octal/base-60 numeric meanings, custom fields, visibility handling, dates, binary values, and publishing-required colon-string quoting through an explicitly owned frontmatter schema.

  Executable JavaScript frontmatter headers are now rejected, including empty executable-language blocks. Parsing is stateless, so document reads do not retain raw content or share mutable parsed objects. Regenerated YAML may use equivalent quoting or binary-tag notation; values and body text remain covered by old-reader round-trip controls.

  This change does not ship downstream application overrides or establish published/deployed consumer adoption.

## 0.2.0-alpha.551

No changes in this release.

## 0.2.0-alpha.550

No changes in this release.

## 0.2.0-alpha.549

No changes in this release.

## 0.2.0-alpha.548

No changes in this release.

## 0.2.0-alpha.547

No changes in this release.

## 0.2.0-alpha.546

No changes in this release.

## 0.2.0-alpha.545

No changes in this release.

## 0.2.0-alpha.544

## 0.2.0-alpha.543

## 0.2.0-alpha.542

## 0.2.0-alpha.541

## 0.2.0-alpha.540

## 0.2.0-alpha.539

## 0.2.0-alpha.538

## 0.2.0-alpha.537

## 0.2.0-alpha.536

## 0.2.0-alpha.535

## 0.2.0-alpha.534

## 0.2.0-alpha.533

## 0.2.0-alpha.532

## 0.2.0-alpha.531

## 0.2.0-alpha.530

## 0.2.0-alpha.529

## 0.2.0-alpha.528

## 0.2.0-alpha.527

## 0.2.0-alpha.526

## 0.2.0-alpha.525

## 0.2.0-alpha.524

## 0.2.0-alpha.523

## 0.2.0-alpha.522

## 0.2.0-alpha.521

## 0.2.0-alpha.520

## 0.2.0-alpha.519

## 0.2.0-alpha.518

## 0.2.0-alpha.517

## 0.2.0-alpha.516

## 0.2.0-alpha.515

## 0.2.0-alpha.514

## 0.2.0-alpha.513

## 0.2.0-alpha.512

## 0.2.0-alpha.511

## 0.2.0-alpha.510

## 0.2.0-alpha.509

### Patch Changes

- [#570](https://github.com/rizom-ai/brains/pull/570) [`010d171`](https://github.com/rizom-ai/brains/commit/010d1713adba894a2151af948016a2073f0cc72c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Raise compatible security-update minimums for the MCP client/server, Hono, PDF.js, JS-YAML, HTML sanitization, mail parsing and PostCSS. Refresh compatible vulnerable transitive dependencies, including nested JS-YAML, Seroval, Axios, Undici, DOMPurify, Mermaid, shell-quote and brace-expansion, without changing AI/Chat SDK versions, Effect pins or database dependencies.

  Migrate the Git broker to simple-git 4.0.2's named export and patched argument parser. Preserve broker ownership, managed hook disabling and credential handling without enabling additional unsafe operations. Add controls for configuration includes, trailer commands, abbreviated executable options and explicitly supplied VISUAL editors.

  This is not a clean-security-audit claim. Remaining advisories without compatible updates are not resolved by this patch.

## 0.2.0-alpha.508

## 0.2.0-alpha.507

## 0.2.0-alpha.506

## 0.2.0-alpha.505

## 0.2.0-alpha.504

## 0.2.0-alpha.503

## 0.2.0-alpha.502

## 0.2.0-alpha.501

## 0.2.0-alpha.500

## 0.2.0-alpha.499

## 0.2.0-alpha.498

## 0.2.0-alpha.497

## 0.2.0-alpha.496

## 0.2.0-alpha.495

### Patch Changes

- [`a3f4b3d`](https://github.com/rizom-ai/brains/commit/a3f4b3de998dd79d4dc58f0c4bc3956960c42892) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Replace the private Git broker transport with bounded Effect RPC over scoped Bun
  socket adapters. Preserve strict operation validation, stable-ID replay,
  broker-owned Git work through observer cancellation, and Promise-based public
  contracts.

- [`7d956d4`](https://github.com/rizom-ai/brains/commit/7d956d4310615b3b04d005ff11281e897731efde) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Upgrade the private Effect control-plane boundary to exactly 4.0.1, migrate service layers and supervised work to v4 APIs, and retain Promise-based public contracts and AbortSignal cancellation. Centralize optional clock injection and add regressions for failure identity, resource ownership, cleanup barriers, and deterministic timing.

## 0.2.0-alpha.494

## 0.2.0-alpha.493

## 0.2.0-alpha.492

## 0.2.0-alpha.491

## 0.2.0-alpha.490

## 0.2.0-alpha.489

## 0.2.0-alpha.488

## 0.2.0-alpha.487

## 0.2.0-alpha.486

## 0.2.0-alpha.485

## 0.2.0-alpha.484

## 0.2.0-alpha.483

## 0.2.0-alpha.482

## 0.2.0-alpha.481

## 0.2.0-alpha.480

## 0.2.0-alpha.479

## 0.2.0-alpha.478

## 0.2.0-alpha.477

## 0.2.0-alpha.476

## 0.2.0-alpha.475

## 0.2.0-alpha.474

## 0.2.0-alpha.473

## 0.2.0-alpha.472

## 0.2.0-alpha.471

## 0.2.0-alpha.470

## 0.2.0-alpha.469

## 0.2.0-alpha.468

## 0.2.0-alpha.467

## 0.2.0-alpha.466

## 0.2.0-alpha.465

## 0.2.0-alpha.464

## 0.2.0-alpha.463

## 0.2.0-alpha.462

## 0.2.0-alpha.461

### Patch Changes

- [`a294aa5`](https://github.com/rizom-ai/brains/commit/a294aa5756acd7a44d55971e30c62becf15708e0) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Harden shell registration, acknowledgement barriers, and resource teardown:

  - Reject duplicate MCP capabilities without overwriting their owners, and propagate registration failures for plugin rollback.
  - Retain failed message collection acknowledgements so successful subscribers cannot hide a failed projection-wave completion effect.
  - Reject scoped plugin acquisition before registry mutation and keep attachment release handles bound to their own registrations.
  - Drain admitted durable progress polling before runtime teardown; progress monitor stop is now terminal and Promise-based.
  - Clear runtime-state prefixes atomically without parsing stale values, preserving literal wildcard, Unicode, and embedded-NUL matching.
  - Separate operator runtime contracts, schemas, action normalization, block normalization, and diagnostics into private responsibility-owned modules without changing rendered output.

## 0.2.0-alpha.460

## 0.2.0-alpha.459

## 0.2.0-alpha.458

## 0.2.0-alpha.457

## 0.2.0-alpha.456

## 0.2.0-alpha.455

## 0.2.0-alpha.454

## 0.2.0-alpha.453

## 0.2.0-alpha.452

## 0.2.0-alpha.451

## 0.2.0-alpha.450

## 0.2.0-alpha.449

## 0.2.0-alpha.448

## 0.2.0-alpha.447

## 0.2.0-alpha.446

## 0.2.0-alpha.445

## 0.2.0-alpha.444

## 0.2.0-alpha.443

## 0.2.0-alpha.442

## 0.2.0-alpha.441

## 0.2.0-alpha.440

## 0.2.0-alpha.439

## 0.2.0-alpha.438

## 0.2.0-alpha.437

## 0.2.0-alpha.436

## 0.2.0-alpha.435

## 0.2.0-alpha.434

## 0.2.0-alpha.433

## 0.2.0-alpha.432

## 0.2.0-alpha.431

## 0.2.0-alpha.430

## 0.2.0-alpha.429

## 0.2.0-alpha.428

## 0.2.0-alpha.427

## 0.2.0-alpha.426

## 0.2.0-alpha.425

### Patch Changes

- [#383](https://github.com/rizom-ai/brains/pull/383) [`125d96f`](https://github.com/rizom-ai/brains/commit/125d96f90cf388ab7e5eaef26d341c40bd4b0f1c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add read-only grouping-source refresh hooks before persistence, projection and grouping-dependent reads, and provide Studio's document-backed definitions contract with independent cardinality and list validation. Refresh failures refuse operations rather than use stale policy; uncached frontmatter parsing keeps repeated malformed-document reads repairable.

  These hooks underpin Studio's document-owned groupings and process-local reprojection readiness. The old configured groupings are used only on the smoke test site. Its test setup will use the new document directly; no legacy converter or automatic conversion is introduced.

## 0.2.0-alpha.424

## 0.2.0-alpha.423

## 0.2.0-alpha.422

## 0.2.0-alpha.421

## 0.2.0-alpha.420

## 0.2.0-alpha.419

## 0.2.0-alpha.418

## 0.2.0-alpha.417

## 0.2.0-alpha.416

## 0.2.0-alpha.415

## 0.2.0-alpha.414

## 0.2.0-alpha.413

## 0.2.0-alpha.412

## 0.2.0-alpha.411

## 0.2.0-alpha.410

## 0.2.0-alpha.409

## 0.2.0-alpha.408

## 0.2.0-alpha.407

## 0.2.0-alpha.406

## 0.2.0-alpha.405

## 0.2.0-alpha.404

### Patch Changes

- Give every unbounded loop an explicit shape. Schema unwrapping, workspace version resolution, redirect following, job-drain polling, SQLite write retries and atomic enqueue retries now recurse once per step, so each step's exit condition sits in its own signature. Stream reading and checkpoint draining keep a loop, but one with a real condition in its head rather than an open `for (;;)` and an interior break.

  Behaviour is unchanged: the same retry budgets, backoff, redirect limits and cursor advancement apply. The atomic enqueue retry now closes its failed transaction before opening the next one rather than after, which was already the intent.

- [#302](https://github.com/rizom-ai/brains/pull/302) [`18f2586`](https://github.com/rizom-ai/brains/commit/18f2586ba20a15400402d34d4289d6035c6f9e3b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Build the browser-safe Chat export separately from server library chunks. Server subpaths still share their runtime, while browser consumers no longer inherit Node-only imports through shared chunks. Keep frontmatter-only contract parsing independent of Markdown AST initialization, so the export also loads in headless runtimes without a DOM. Verify the exact packed export with the existing browser-build and headless canary.

## 0.2.0-alpha.403

## 0.2.0-alpha.402

## 0.2.0-alpha.401

## 0.2.0-alpha.400

## 0.2.0-alpha.399

## 0.2.0-alpha.398

## 0.2.0-alpha.397

## 0.2.0-alpha.396

## 0.2.0-alpha.395

## 0.2.0-alpha.394

## 0.2.0-alpha.393

## 0.2.0-alpha.392

## 0.2.0-alpha.391

## 0.2.0-alpha.390

## 0.2.0-alpha.389

## 0.2.0-alpha.388

## 0.2.0-alpha.387

## 0.2.0-alpha.386

## 0.2.0-alpha.385

## 0.2.0-alpha.384

## 0.2.0-alpha.383

## 0.2.0-alpha.382

## 0.2.0-alpha.381

## 0.2.0-alpha.380

## 0.2.0-alpha.379

## 0.2.0-alpha.378

## 0.2.0-alpha.377

## 0.2.0-alpha.376

## 0.2.0-alpha.375

## 0.2.0-alpha.374

## 0.2.0-alpha.373

## 0.2.0-alpha.372

## 0.2.0-alpha.371

## 0.2.0-alpha.370

## 0.2.0-alpha.369

## 0.2.0-alpha.368

## 0.2.0-alpha.367

## 0.2.0-alpha.366

## 0.2.0-alpha.365

## 0.2.0-alpha.364

## 0.2.0-alpha.363

## 0.2.0-alpha.362

## 0.2.0-alpha.361

## 0.2.0-alpha.360

## 0.2.0-alpha.359

## 0.2.0-alpha.358

## 0.2.0-alpha.357

## 0.2.0-alpha.356

## 0.2.0-alpha.355

## 0.2.0-alpha.354

## 0.2.0-alpha.353

## 0.2.0-alpha.352

## 0.2.0-alpha.351

## 0.2.0-alpha.350

## 0.2.0-alpha.349

## 0.2.0-alpha.348

## 0.2.0-alpha.347

## 0.2.0-alpha.346

## 0.2.0-alpha.345

## 0.2.0-alpha.344

## 0.2.0-alpha.343

## 0.2.0-alpha.342

## 0.2.0-alpha.341

## 0.2.0-alpha.340

## 0.2.0-alpha.339

## 0.2.0-alpha.338

## 0.2.0-alpha.337

## 0.2.0-alpha.336

## 0.2.0-alpha.335

## 0.2.0-alpha.334

## 0.2.0-alpha.333

## 0.2.0-alpha.332

## 0.2.0-alpha.331

## 0.2.0-alpha.330

## 0.2.0-alpha.329

## 0.2.0-alpha.328

## 0.2.0-alpha.327

## 0.2.0-alpha.326

## 0.2.0-alpha.325

## 0.2.0-alpha.324

## 0.2.0-alpha.323

## 0.2.0-alpha.322

## 0.2.0-alpha.321

## 0.2.0-alpha.320

## 0.2.0-alpha.319

## 0.2.0-alpha.318

## 0.2.0-alpha.317

## 0.2.0-alpha.316

## 0.2.0-alpha.315

## 0.2.0-alpha.314

## 0.2.0-alpha.313

## 0.2.0-alpha.312

## 0.2.0-alpha.311

### Patch Changes

- [#151](https://github.com/rizom-ai/brains/pull/151) [`0b4d2bc`](https://github.com/rizom-ai/brains/commit/0b4d2bca39b83d60183c0040f63f4bb9c2f9d029) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Resolve directory-sync environment references inside the dedicated Git broker process before broker host startup.

  Packaged deployments can continue to keep the remote credential in `GIT_SYNC_TOKEN`: the broker resolves the configured reference from its inherited environment, retains the credential only in broker memory, and injects it into each Git network child without persisting it or sending it over the broker protocol.

## 0.2.0-alpha.310

## 0.2.0-alpha.309

## 0.2.0-alpha.308

## 0.2.0-alpha.307

## 0.2.0-alpha.306

## 0.2.0-alpha.305

## 0.2.0-alpha.304

## 0.2.0-alpha.303

## 0.2.0-alpha.302

## 0.2.0-alpha.301

## 0.2.0-alpha.300

## 0.2.0-alpha.299

## 0.2.0-alpha.298

## 0.2.0-alpha.297

## 0.2.0-alpha.296

## 0.2.0-alpha.295

## 0.2.0-alpha.294

## 0.2.0-alpha.293

## 0.2.0-alpha.292

## 0.2.0-alpha.291

## 0.2.0-alpha.290

## 0.2.0-alpha.289

## 0.2.0-alpha.288

## 0.2.0-alpha.287

## 0.2.0-alpha.286

## 0.2.0-alpha.285

## 0.2.0-alpha.284

## 0.2.0-alpha.283

## 0.2.0-alpha.282

## 0.2.0-alpha.281

## 0.2.0-alpha.280

## 0.2.0-alpha.279

## 0.2.0-alpha.278

## 0.2.0-alpha.277

## 0.2.0-alpha.276

## 0.2.0-alpha.275

## 0.2.0-alpha.274

## 0.2.0-alpha.273

## 0.2.0-alpha.272

## 0.2.0-alpha.271

## 0.2.0-alpha.270

## 0.2.0-alpha.269

## 0.2.0-alpha.268

## 0.2.0-alpha.267

## 0.2.0-alpha.266

### Patch Changes

- [`e70ab12`](https://github.com/rizom-ai/brains/commit/e70ab12745c6cf757f685389f4cd6de8991de95f) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Behavior-preserving quality refactors: shared SerialQueue/KeyedSerialQueue primitive in @brains/utils replacing five hand-rolled promise-tail mutexes; directory-sync stress system split into command runner, git checkout, and health monitor modules; job-queue worker heartbeat/deadline/error-callback dedup and table-generic schema column helpers; consolidated pilot starter staleness detection; single-pass HTTP route registry views; projection wave planning simplification with indexed graph edges.

## 0.2.0-alpha.265

## 0.2.0-alpha.264

## 0.2.0-alpha.263

## 0.2.0-alpha.262

## 0.2.0-alpha.261

## 0.2.0-alpha.260

## 0.2.0-alpha.259

## 0.2.0-alpha.258

## 0.2.0-alpha.257

## 0.2.0-alpha.256

### Patch Changes

- [#84](https://github.com/rizom-ai/brains/pull/84) [`1e45eca`](https://github.com/rizom-ai/brains/commit/1e45ecaaed5351964cbf8a0754a301507b15c298) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Bound background job execution with per-handler deadlines and required cancellation signals. Persist worker sessions and renewable attempt leases, fence completion, failure, progress, and heartbeat writes by unique attempt token, and immediately recover attempts when a stable worker slot starts a replacement session.

## 0.2.0-alpha.255

## 0.2.0-alpha.254

## 0.2.0-alpha.253

## 0.2.0-alpha.252

## 0.2.0-alpha.251

## 0.2.0-alpha.250

## 0.2.0-alpha.249

## 0.2.0-alpha.248

## 0.2.0-alpha.247

## 0.2.0-alpha.246

## 0.2.0-alpha.245

## 0.2.0-alpha.244

## 0.2.0-alpha.243

## 0.2.0-alpha.242

## 0.2.0-alpha.241

## 0.2.0-alpha.240

## 0.2.0-alpha.239

## 0.2.0-alpha.238

## 0.2.0-alpha.237

## 0.2.0-alpha.236

## 0.2.0-alpha.235

## 0.2.0-alpha.234

## 0.2.0-alpha.233

## 0.2.0-alpha.232

## 0.2.0-alpha.231

## 0.2.0-alpha.230

## 0.2.0-alpha.229

## 0.2.0-alpha.228

## 0.2.0-alpha.227

### Patch Changes

- [`5c1bed1`](https://github.com/rizom-ai/brains/commit/5c1bed1134f92701f4ead9b25a6f432cd208ac29) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Introduce stable person subjects for auth users and normalized canonical identity claims with independent assertion and verification evidence. Align auth persistence with generated Drizzle Kit migrations and a release-gated, row-preserving bridge for pre-Drizzle databases. Add access-neutral links between local people and independent external peer brains, including atomic peer-first invitations and existing-account linking, without inherited roles, identity claims, or attribution. Because the former representation model never shipped outside the feature branch, replace it through a clean generated schema correction rather than a historical data-copy transform or permanent dual-read path.

  Replace the unreleased My agents and representation-consent flow with the permanent Overview, Members/People, Invitations, and Audit Admin sections. Show passkeys under Sign-in, verified human-facing email and Discord under Connected channels, and optional external peers as a separate account facet. Keep hosted members without peers profileless, retain CMS ownership of the Anchor profile, omit internal IDs and generic Advanced identity tooling, expose actor-attributed audit events through an Admin-only endpoint and plain-language viewer, and bridge approved directory peers into the Admin invitation flow. Keep the monitoring dashboard free of management UI and expose Admin through route-derived console navigation and the Admin-gated command palette.

  Harden the internet-facing OAuth flow by rejecting suspended-user sessions at both authorization endpoints, returning MCP bearer claims plus the active principal from one JWT verification, requiring client-bound revocation, applying per-caller and runtime-wide bounds to open dynamic registration, and pruning stale unconsented clients at startup and on supervised maintenance. Deprecate ambiguous identity-resolution projection in favor of explicit resolved, denied, or unbound access results; bulk-load the Admin roster without per-user query fan-out; avoid duplicate browser-session resolution in web chat; preserve hash-only setup-delivery dedupe per recipient; centralize legacy imports, private mutation guards, safe error projection, mutation feedback, and persisted SHA-256 encodings; and retain exact private identity reconciliation without exposing canonical provider subjects.

## 0.2.0-alpha.226

## 0.2.0-alpha.225

## 0.2.0-alpha.224

### Patch Changes

- [`b7c5df6`](https://github.com/rizom-ai/brains/commit/b7c5df61ebe0aa44f6b786695f16daa7ee151e61) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add bounded, authority-refetched ATProto Jetstream discovery with safe public egress, durable replay state, identity-collision protection, staleness handling, heartbeat publishing, review digests, and per-brain canary configuration.

## 0.2.0-alpha.223

## 0.2.0-alpha.222

## 0.2.0-alpha.221

## 0.2.0-alpha.220

## 0.2.0-alpha.219

## 0.2.0-alpha.218

## 0.2.0-alpha.217

## 0.2.0-alpha.216

## 0.2.0-alpha.215

## 0.2.0-alpha.214

## 0.2.0-alpha.213

## 0.2.0-alpha.212

## 0.2.0-alpha.211

## 0.2.0-alpha.210

## 0.2.0-alpha.209

## 0.2.0-alpha.208

## 0.2.0-alpha.207

## 0.2.0-alpha.206

## 0.2.0-alpha.205

## 0.2.0-alpha.204

## 0.2.0-alpha.203

## 0.2.0-alpha.202

## 0.2.0-alpha.201

## 0.2.0-alpha.200

## 0.2.0-alpha.199

## 0.2.0-alpha.198

## 0.2.0-alpha.197

## 0.2.0-alpha.196

## 0.2.0-alpha.195

## 0.2.0-alpha.194

## 0.2.0-alpha.193

## 0.2.0-alpha.192

## 0.2.0-alpha.191

## 0.2.0-alpha.190

## 0.2.0-alpha.189

## 0.2.0-alpha.188

## 0.2.0-alpha.187

## 0.2.0-alpha.186

## 0.2.0-alpha.185

## 0.2.0-alpha.184

## 0.2.0-alpha.183

## 0.2.0-alpha.182

## 0.2.0-alpha.181

## 0.2.0-alpha.180

## 0.2.0-alpha.179

## 0.2.0-alpha.178

## 0.2.0-alpha.177

## 0.2.0-alpha.176

## 0.2.0-alpha.175

## 0.2.0-alpha.174

## 0.2.0-alpha.173

## 0.2.0-alpha.172

## 0.2.0-alpha.171

## 0.2.0-alpha.170

## 0.2.0-alpha.169

## 0.2.0-alpha.168

## 0.2.0-alpha.167

## 0.2.0-alpha.166

## 0.2.0-alpha.165

## 0.2.0-alpha.164

## 0.2.0-alpha.163

## 0.2.0-alpha.162

## 0.2.0-alpha.161

## 0.2.0-alpha.160

## 0.2.0-alpha.159

## 0.2.0-alpha.158

## 0.2.0-alpha.157

## 0.2.0-alpha.156

## 0.2.0-alpha.155

## 0.2.0-alpha.154

## 0.2.0-alpha.153

## 0.2.0-alpha.152

## 0.2.0-alpha.151

## 0.2.0-alpha.150

## 0.2.0-alpha.149

## 0.2.0-alpha.148

## 0.2.0-alpha.147

## 0.2.0-alpha.146

## 0.2.0-alpha.145

## 0.2.0-alpha.144

## 0.2.0-alpha.143

## 0.2.0-alpha.142

## 0.2.0-alpha.141

## 0.2.0-alpha.140

### Patch Changes

- [`a30edc7`](https://github.com/rizom-ai/brains/commit/a30edc7ac66807c66cba2bc94e78206f133710d6) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Extract shared site-datasource logic: fetchAnchorProfileData (fetch+parse profile) added to identity-service and re-exported via @brains/plugins; fetchRecentEntities and requireCta added to @brains/site-info. The personal/professional homepage and about datasources now compose these instead of repeating profile fetch/parse, entity list/sort/slice/map, and the CTA guard.

- [`cea906c`](https://github.com/rizom-ai/brains/commit/cea906c689d40dee5f06ab949d5289c2660bfd37) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Split the utils grab-bag into explicit subpath modules (@brains/utils/logger, /id, /markdown, /yaml, /progress, /string-utils, …) and delete the root barrel; the pinned zod re-export lives at @brains/utils/zod and the package root exports nothing. All consumers import the specific module they use.

## 0.2.0-alpha.139

## 0.2.0-alpha.138

## 0.2.0-alpha.137

## 0.2.0-alpha.136

## 0.2.0-alpha.135

## 0.2.0-alpha.134

## 0.2.0-alpha.133

## 0.2.0-alpha.132

## 0.2.0-alpha.131

## 0.2.0-alpha.130

## 0.2.0-alpha.129

## 0.2.0-alpha.128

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

## 0.2.0-alpha.65

## 0.2.0-alpha.64

## 0.2.0-alpha.63

## 0.2.0-alpha.62

## 0.2.0-alpha.61

## 0.2.0-alpha.60

## 0.2.0-alpha.59

## 0.2.0-alpha.58

## 0.2.0-alpha.57

## 0.2.0-alpha.56

## 0.2.0-alpha.55

## 0.2.0-alpha.54

## 0.2.0-alpha.53

## 0.2.0-alpha.52

## 0.2.0-alpha.51

## 0.2.0-alpha.50

## 0.2.0-alpha.49

## 0.2.0-alpha.48

## 0.2.0-alpha.47

## 0.2.0-alpha.46

## 0.2.0-alpha.45

## 0.2.0-alpha.44

## 0.2.0-alpha.43

## 0.2.0-alpha.42

## 0.2.0-alpha.41

## 0.2.0-alpha.40

## 0.2.0-alpha.39

## 0.2.0-alpha.38

## 0.2.0-alpha.37

## 0.2.0-alpha.36

## 0.2.0-alpha.35

## 0.2.0-alpha.34

## 0.2.0-alpha.33

## 0.2.0-alpha.32

## 0.2.0-alpha.31

## 0.2.0-alpha.30

## 0.2.0-alpha.29

## 0.2.0-alpha.28

## 0.2.0-alpha.27

## 0.2.0-alpha.26

## 0.2.0-alpha.25

## 0.2.0-alpha.24

## 0.2.0-alpha.23

## 0.2.0-alpha.22

## 0.2.0-alpha.21

## 0.2.0-alpha.20

## 0.2.0-alpha.19

## 0.2.0-alpha.18

## 0.2.0-alpha.17

## 0.2.0-alpha.16

## 0.2.0-alpha.15

## 0.2.0-alpha.14

## 0.2.0-alpha.13

## 0.2.0-alpha.12

## 0.2.0-alpha.11

## 0.2.0-alpha.10

## 0.2.0-alpha.9

## 0.2.0-alpha.8

## 0.2.0-alpha.7

## 0.2.0-alpha.6

## 0.2.0-alpha.5

## 0.2.0-alpha.4

## 0.2.0-alpha.3

## 0.2.0-alpha.2

## 0.2.0-alpha.1

## 1.0.1-alpha.17
