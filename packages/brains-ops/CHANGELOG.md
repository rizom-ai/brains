# @brains/ops

## 0.2.0-alpha.1360

No changes in this release.

## 0.2.0-alpha.1359

No changes in this release.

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

### Patch Changes

- [#2241](https://github.com/rizom-ai/brains/pull/2241) [`bbc24ab`](https://github.com/rizom-ai/brains/commit/bbc24ab6a2ac406d4a29c91457a2c14e77026602) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `brains-ops secrets:encrypt` no longer gives one user's brain another user's Discord bot or AT Protocol password. It preferred `DISCORD_BOT_TOKEN`, `DISCORD_PUBLIC_KEY`, `DISCORD_APPLICATION_ID` and `ATPROTO_APP_PASSWORD` in the operator's environment or `.env.local` over what the user's encrypted file already held. With one user's values still there, adding a key for another user replaced theirs, and two brains answered as one bot.

  These four now come only from `users/<handle>.secrets.yaml` or the user's encrypted file. If you kept them in `.env.local`, put them in that user's file when you add or change one; the command names any it found in your environment and did not use. `user:add --discord` lists all three Discord values in the file it makes. To check a fleet, compare the Discord application each brain signs in as: if two are the same, stage the right values for one of them and encrypt again.

## 0.2.0-alpha.1350

### Patch Changes

- [#2233](https://github.com/rizom-ai/brains/pull/2233) [`89853ab`](https://github.com/rizom-ai/brains/commit/89853ab204def584005cce926f7b461d30698897) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The workflow log of a failed deploy no longer holds sign-in links, visitors' addresses or what people wrote. Kamal prints the whole log of a brain that did not become healthy, with the first owner's setup link in it, and the last step printed the proxy's requests. In a public repository anyone can read that. The log now has what Kamal did, what the brain itself says when it gives up, the state of each container, and the proxy's own messages. Tokens, keys, cookies, e-mail addresses and IP addresses are replaced. The rest stays on the server, and the log gives the command to read it there. A backup that fails on a broken image or PDF counts the entries that use it and no longer names them in the log; their names are on the server in `/opt/brain-state/backups/asset-verify.json`. The weekly `Directory Sync Stress` workflow of a fleet no longer uploads the smoke brain's log as an artifact, which anyone can download from a public repository. It prints the command that reads it on the server.

  In an existing deployment, run `brain init . --deploy` (or `brains-ops upgrade .` in a fleet repository) to take over `.github/workflows/deploy.yml`, `deploy/scripts/deploy-log.ts`, `deploy/scripts/create-predeploy-backup.ts` and `deploy/scripts/predeploy-backup-report.ts` together. If the repository is public, delete the logs of earlier failed deploys and the artifacts of earlier stress runs.

## 0.2.0-alpha.1349

No changes in this release.

## 0.2.0-alpha.1348

### Patch Changes

- [#2223](https://github.com/rizom-ai/brains/pull/2223) [`6711a38`](https://github.com/rizom-ai/brains/commit/6711a38ece4e8c002b8bd92ead351608442326a8) Thanks [@yeehaa123](https://github.com/yeehaa123)! - After a deploy that was cancelled halfway, two brains can be running, and the next deploy stops. Its log said only "ambiguous runtime". It now names the container visitors reach and the one to stop, and gives the command: `docker stop --time 30 <name>`. The cancelled deploy's own log says the same. When the proxy names neither container, the log names both and says that either can be stopped. Deploy does not stop one itself, because it cannot tell a cancelled deploy from one that is still running.

  In an existing deployment, take over `deploy/scripts/create-predeploy-backup.ts`, `deploy/scripts/keep-brain-config.ts` and `deploy/scripts/predeploy-backup-remote-steps.ts` together, with `brain init . --deploy` or `brains-ops upgrade .` in a fleet repository.

## 0.2.0-alpha.1347

### Patch Changes

- [#2216](https://github.com/rizom-ai/brains/pull/2216) [`652d349`](https://github.com/rizom-ai/brains/commit/652d3495562683cb16f56b19afa4ddcf480f4cd7) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Two pre-deploy backups for the same version in the same second now both succeed. A snapshot is named after the second it was made in, so the second one found its name taken, and the deploy stopped with exit 1 and no message. It now waits for the next second. In an existing deployment, take over `deploy/scripts/create-predeploy-backup.ts` with `brain init . --deploy`, or `brains-ops upgrade .` in a fleet repository.

## 0.2.0-alpha.1346

No changes in this release.

## 0.2.0-alpha.1345

No changes in this release.

## 0.2.0-alpha.1344

### Patch Changes

- [#2214](https://github.com/rizom-ai/brains/pull/2214) [`f9f68cb`](https://github.com/rizom-ai/brains/commit/f9f68cbbb43a5b31e41a3eb5f9b494697d6f726f) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The Matrix homeserver starts again by itself after a deploy. The pre-deploy backup asked it for a backup with `docker kill --signal USR2`. Docker takes that for a manual stop, so it no longer started the homeserver when it crashed. Nobody could use the brain's rooms until someone started it. The server now sends the signal to the process itself.

  In an existing deployment, take over `deploy/scripts/create-predeploy-backup.ts` and `deploy/scripts/predeploy-backup-remote-steps.ts` together, with `brain init . --deploy` or `brains-ops upgrade .` in a fleet repository. After the next deploy, run `docker restart <service>-matrix` once on each server with a homeserver: Docker forgets the earlier signal only then.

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

No changes in this release.

## 0.2.0-alpha.1337

No changes in this release.

## 0.2.0-alpha.1336

No changes in this release.

## 0.2.0-alpha.1335

No changes in this release.

## 0.2.0-alpha.1334

### Patch Changes

- [#2191](https://github.com/rizom-ai/brains/pull/2191) [`8624dcc`](https://github.com/rizom-ai/brains/commit/8624dcc8753628f966b197fd5b299bb64ac03c2e) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A deploy can now repair a brain, and a failed deploy can be run again. Before, one failed first deploy blocked every later one with "persistent state exists without an identifiable runtime", and a brain that was unhealthy or kept restarting could not be deployed over either. The pre-deploy step now copies such a brain's files as they are, compares the copy with them, and lets the deploy continue. It still stops when the files cannot be copied, and never lets failed repairs push out the last snapshot of a healthy brain.

  A failed deploy also no longer leaves the old brain with the new `brain.yaml`, on which it could fail at its next restart: Deploy puts the old file back. In an existing deployment, run `brain init . --deploy` (or `brains-ops upgrade .` in a fleet repository) to take over `.github/workflows/deploy.yml`, `deploy/scripts/keep-brain-config.ts`, `deploy/scripts/create-predeploy-backup.ts` and `deploy/scripts/predeploy-backup-remote-steps.ts` together.

## 0.2.0-alpha.1333

No changes in this release.

## 0.2.0-alpha.1332

No changes in this release.

## 0.2.0-alpha.1331

No changes in this release.

## 0.2.0-alpha.1330

No changes in this release.

## 0.2.0-alpha.1329

No changes in this release.

## 0.2.0-alpha.1328

No changes in this release.

## 0.2.0-alpha.1327

No changes in this release.

## 0.2.0-alpha.1326

No changes in this release.

## 0.2.0-alpha.1325

### Patch Changes

- [#2188](https://github.com/rizom-ai/brains/pull/2188) [`2bc3ab0`](https://github.com/rizom-ai/brains/commit/2bc3ab045fe187fbb0cace01af21b3b364232e1b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A new fleet repository starts on the current Brain version. `brains-ops init` wrote a version from April 2026 into `pilot.yaml`, which could not read the configuration the same tool generates, so the first brain never started. It now writes the version released together with `@rizom/ops`. A repository created earlier keeps its `brainVersion`: if that is `0.1.1-alpha.14`, change it yourself.

  A new fleet repository no longer names someone else's domain. Its example user is `alice.example.com`, and `brains-ops render` does not look up or contact example names.

  A deploy installs the nightly backup also when the TLS check of a public address fails. On a subdomain such as `mybrain.example.com` that check always fails for the preview address, so a brain there never got its backups. Existing repositories get this with `brain init . --deploy`. The deployment guide now says what works on a subdomain.

## 0.2.0-alpha.1324

No changes in this release.

## 0.2.0-alpha.1323

No changes in this release.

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

No changes in this release.

## 0.2.0-alpha.1314

No changes in this release.

## 0.2.0-alpha.1313

No changes in this release.

## 0.2.0-alpha.1312

No changes in this release.

## 0.2.0-alpha.1311

No changes in this release.

## 0.2.0-alpha.1310

No changes in this release.

## 0.2.0-alpha.1309

No changes in this release.

## 0.2.0-alpha.1308

### Patch Changes

- [#2158](https://github.com/rizom-ai/brains/pull/2158) [`3cc24d2`](https://github.com/rizom-ai/brains/commit/3cc24d22f041001a0a445ff0d45de7136196dfe2) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The nightly backup now also covers a brain with its own Matrix homeserver: rooms, messages, the files people sent and its secrets go into the same recovery point, while everything keeps running. A homeserver put back from a backup signs every app out once, so that nobody misses new messages and no encryption key is used twice. `restore-homeserver.ts` does the same and then restarts the brain.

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

- [#2143](https://github.com/rizom-ai/brains/pull/2143) [`c78ebf2`](https://github.com/rizom-ai/brains/commit/c78ebf272739c8a03e694bea8aba751ab29aa8e3) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The provider key migration checks every file before it writes the first, and one that was stopped halfway is finished by running it again. An age key that is not valid is no longer printed in the error, nor in the log of a deploy.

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

### Patch Changes

- [#2126](https://github.com/rizom-ai/brains/pull/2126) [`57e9c61`](https://github.com/rizom-ai/brains/commit/57e9c617dba7069a3040370c667e3e88d2b39ebd) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The backup before a deploy no longer asks GitHub about a repository the owner connected in Studio: only the running brain has its token. The backup still holds the content, its full Git history and what is not committed yet.

## 0.2.0-alpha.1294

No changes in this release.

## 0.2.0-alpha.1293

No changes in this release.

## 0.2.0-alpha.1292

### Patch Changes

- [#2119](https://github.com/rizom-ai/brains/pull/2119) [`1de49c2`](https://github.com/rizom-ai/brains/commit/1de49c221bbcbf3472504c9ac41b0c4e52e04164) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A brain that is killed halfway through a step picks it up without undoing or repeating it.

  - **Channel notices:** a notice that may have reached the channel is looked for there before it is posted again. When the brain cannot tell, for example because it may not read the channel's history, it does not post it twice: the notice waits in the Inbox, where you can post it.
  - **The first setup link:** a link that was mailed just before the brain was killed keeps working, next to the one the next start mails. Using one ends the other.
  - **Moving to a backup volume:** once the brain has started on the new volume, a move that was killed is finished by the next run. Before, the next run went back to the old directories, without what the brain had written since.
  - **Images and documents in Studio:** details that were saved but could not be read back are shown as saved.

- [#2120](https://github.com/rizom-ai/brains/pull/2120) [`53b27d2`](https://github.com/rizom-ai/brains/commit/53b27d2c0e6e31c2400e24b67057ff9f0071e134) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `user:add` starts a new user without a content repository (`contentRepoOverride: false`) and reminds the operator to set up its off-server backup. Existing users keep their repository. To give a new user a repository named after the handle, remove that line before the first deploy.

## 0.2.0-alpha.1291

No changes in this release.

## 0.2.0-alpha.1290

### Patch Changes

- [#2115](https://github.com/rizom-ai/brains/pull/2115) [`a0f31c7`](https://github.com/rizom-ai/brains/commit/a0f31c7c02a099a1c7fa137c6c111a74a13d3067) Thanks [@yeehaa123](https://github.com/yeehaa123)! - What two people, or a person and the brain, do at the same moment no longer undoes one of the two.

  - **Drive:** a folder the brain cannot store fails only for the person who made it; before, everybody's next request failed too. A new empty PDF or image is accepted and takes its content when that arrives.
  - **Obsidian, Neovim and `brain vault`:** a note that was renamed and then edited stays one entry when the brain could not make the rename yet; before, the edit went up as a second entry. `brain vault` says it is retrying until everything was compared, also when a single file went up meanwhile.
  - **Comments:** a suggestion you accept stays when somebody dismisses it at that moment.
  - **Discussions:** one you dismiss stays dismissed when a refresh was running.
  - **Forms:** a form stays open when the brain is restarted during its daily check.
  - **Email replies:** a revision saved while the one before it is being sent stays a draft.
  - **Paperstage:** declining the newsletter wins over a sign-up on its way, two redraws of one piece at once count one drawing, and a failed drawing is given back without the page being open.
  - **Offboarding:** `brains-ops user:offboard` keeps an earlier final backup only when the server stayed off since. When it was started again, or Hetzner cannot tell, a new one is made before the server is deleted.
  - **Moving to a backup volume:** a move that was killed just before its cleanup no longer leaves deploys locked; the next run releases the lock.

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

No changes in this release.

## 0.2.0-alpha.1283

No changes in this release.

## 0.2.0-alpha.1282

No changes in this release.

## 0.2.0-alpha.1281

### Patch Changes

- [#2104](https://github.com/rizom-ai/brains/pull/2104) [`5947ca9`](https://github.com/rizom-ai/brains/commit/5947ca9691745dd57ab035363c8546670dc67133) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A fleet user can have no content repository: set `contentRepoOverride: false`. The generated `brain.yaml` then names no Git remote, so the brain keeps its content's history on its own server, and no command creates, clones, seeds or archives a repository for that user. Setting it for a user who had a repository leaves that repository as it is.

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

No changes in this release.

## 0.2.0-alpha.1270

No changes in this release.

## 0.2.0-alpha.1269

No changes in this release.

## 0.2.0-alpha.1268

No changes in this release.

## 0.2.0-alpha.1267

No changes in this release.

## 0.2.0-alpha.1266

No changes in this release.

## 0.2.0-alpha.1265

No changes in this release.

## 0.2.0-alpha.1264

No changes in this release.

## 0.2.0-alpha.1263

No changes in this release.

## 0.2.0-alpha.1262

No changes in this release.

## 0.2.0-alpha.1261

No changes in this release.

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

No changes in this release.

## 0.2.0-alpha.1238

No changes in this release.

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

### Minor Changes

- [#2006](https://github.com/rizom-ai/brains/pull/2006) [`44fdb8c`](https://github.com/rizom-ai/brains/commit/44fdb8c9616c1566021d407d11414f7c0501d465) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The generated Deploy workflow now sets up live and nightly backups, which before needed scripts that nothing could run. With the repository variable `BRAIN_VOLUME_DEVICE` the first deploy puts a new server's data on a backup volume; `move_to_backup_volume` on a dispatched Deploy does it for a brain that already runs; `BRAIN_NIGHTLY_BACKUP` installs the nightly backup. New instances' `.env.schema` names the settings it needs. Run `brain init . --deploy` to update the workflow of an existing instance.

  A brain with nightly backups warns when the newest stored backup is more than 50 hours old. Studio Home tells an admin from when it is, and so does the log. `/health/operate` lists the check as `warning`, a new status that leaves the brain operational and the answer 200, so a deploy still goes out; `brains-ops verify-user` prints it. The nightly backup is not installed for a brain with Matrix, which no backup covers yet.

  A second deploy waits for the one that is running, instead of failing on its locks.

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

No changes in this release.

## 0.2.0-alpha.1219

No changes in this release.

## 0.2.0-alpha.1218

No changes in this release.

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

No changes in this release.

## 0.2.0-alpha.1208

No changes in this release.

## 0.2.0-alpha.1207

### Patch Changes

- [#1968](https://github.com/rizom-ai/brains/pull/1968) [`7d9ec44`](https://github.com/rizom-ai/brains/commit/7d9ec449604847d05b2279f768eae1c8b39a65bf) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `brain init --deploy`, `brains-ops init` and `brains-ops upgrade` no longer replace a deploy file you changed. Before, an added `env.secret` entry in `deploy.yml`, or an edit to a deploy script or workflow, was reverted without a word, and the next deploy ran without that secret. Now a file is upgraded in place only when it is exactly what an earlier version generated. That now includes files that used to stay out of date: a standalone brain's workflows, Dockerfile and `extract-brain-config.rb`, and every pilot workflow and guide. `brain init --deploy` prints one line for each file it keeps; `--regen` replaces them.

## 0.2.0-alpha.1206

No changes in this release.

## 0.2.0-alpha.1205

No changes in this release.

## 0.2.0-alpha.1204

No changes in this release.

## 0.2.0-alpha.1203

### Minor Changes

- [#1948](https://github.com/rizom-ai/brains/pull/1948) [`5c5055d`](https://github.com/rizom-ai/brains/commit/5c5055d957ff4c2326eba3ddf4fa6ea28cd20188) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `deploy/scripts/move-brain-volume.ts` moves a running brain into a live backup volume on the server's own disk, so `brain backup --live` works without an extra disk. It puts everything back if the brain does not become ready. You run it by hand; no existing server changes.

## 0.2.0-alpha.1202

No changes in this release.

## 0.2.0-alpha.1201

### Minor Changes

- [#1938](https://github.com/rizom-ai/brains/pull/1938) [`c22de27`](https://github.com/rizom-ai/brains/commit/c22de276bf715c7812b256a1fafcf51e912369f3) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `deploy/scripts/install-nightly-backup.ts` installs a nightly job on a server with a live backup volume: it captures the running brain, stores the encrypted recovery point in your S3 bucket and retries a failed upload. You run it by hand; no existing server changes.

### Patch Changes

- [#1941](https://github.com/rizom-ai/brains/pull/1941) [`919a84e`](https://github.com/rizom-ai/brains/commit/919a84ebf4e88f09c9c3b705d2c23f3842130ea0) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The nightly backup installer now passes the optional S3 region to uploads. The timer reports a failure if it cannot acquire the lock for reasons other than contention, check the latest point's age, or find a new point after capture. Run the updated installer to apply these changes to a server.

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

No changes in this release.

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

No changes in this release.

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

### Patch Changes

- [#1876](https://github.com/rizom-ai/brains/pull/1876) [`d5d2c0f`](https://github.com/rizom-ai/brains/commit/d5d2c0fb45936244f6407b66fea7b4dbbe9544ef) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Deploy projects gain `deploy/scripts/prepare-brain-volume.ts`. Run by an operator before a new server's first deploy, it formats an empty extra disk as btrfs and keeps the brain's durable directories in one subvolume, which `brain backup --live --runtime` needs. It refuses a disk that holds anything and a server that already has a brain. If the disk is missing after a reboot, Docker stays stopped instead of starting the brain on empty directories. No deploy runs it on its own.

## 0.2.0-alpha.1177

### Patch Changes

- [#1874](https://github.com/rizom-ai/brains/pull/1874) [`8851193`](https://github.com/rizom-ai/brains/commit/885119395dcd4e0de2b86fb7ea36b8e7bc15e05a) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `brain backup --live --runtime /app` backs up a deployed brain while it runs, when the directories its deploy configuration mounts share one btrfs subvolume. A separate container from the brain's own image runs it without network access or extra privileges, and the recovery point restores like any other. Unknown storage refuses by name, and a brain with Matrix is not supported yet. The deploy image now includes `btrfs-progs`. Deploys do not create such a volume yet.

- [#1869](https://github.com/rizom-ai/brains/pull/1869) [`a753986`](https://github.com/rizom-ai/brains/commit/a75398617f4c94c3a833c07b03172510aaeac642) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The LinkedIn app a brain publishes with is entered in Studio, under **Brain → Connections → LinkedIn posting**: its client ID, its secret and, to post on a page, the page's number. They are kept encrypted on the brain and apply without a restart. `linkedin-publishing` no longer takes `oauth` or `organizationId` in `brain.yaml`, and `LINKEDIN_PUBLISHING_CLIENT_ID`, `LINKEDIN_PUBLISHING_CLIENT_SECRET` and a fleet user's `linkedinPublishingClientSecret` are gone: a brain that set them removes them and enters the app in Studio.

## 0.2.0-alpha.1176

No changes in this release.

## 0.2.0-alpha.1175

No changes in this release.

## 0.2.0-alpha.1174

No changes in this release.

## 0.2.0-alpha.1173

No changes in this release.

## 0.2.0-alpha.1172

No changes in this release.

## 0.2.0-alpha.1171

No changes in this release.

## 0.2.0-alpha.1170

No changes in this release.

## 0.2.0-alpha.1169

### Patch Changes

- [#1851](https://github.com/rizom-ai/brains/pull/1851) [`f403d21`](https://github.com/rizom-ai/brains/commit/f403d2193f18103e26b9fc9e3528bde37ccec80f) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The files people send in Matrix rooms are now part of the homeserver's backup before each deploy. A new deploy script, `restore-homeserver.ts`, puts the last backup back, and the brain's health says when its homeserver does not answer.

## 0.2.0-alpha.1168

No changes in this release.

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

No changes in this release.

## 0.2.0-alpha.1156

No changes in this release.

## 0.2.0-alpha.1155

No changes in this release.

## 0.2.0-alpha.1154

No changes in this release.

## 0.2.0-alpha.1153

### Patch Changes

- [#1836](https://github.com/rizom-ai/brains/pull/1836) [`6e15aac`](https://github.com/rizom-ai/brains/commit/6e15aace95c190464b0c43e8c500871d18c94acc) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A brain can post to an organization's LinkedIn page through Studio's **Connect LinkedIn**. Set `plugins.linkedin-publishing.organizationId` and use a LinkedIn app with the Community Management API; the person connecting must be an admin of the page. Fleet users keep the app's client secret as `linkedinPublishingClientSecret` in their encrypted secrets.

  LinkedIn posts with a document or a video keep parentheses, asterisks and other characters LinkedIn reads as markup; hashtags still link.

## 0.2.0-alpha.1152

No changes in this release.

## 0.2.0-alpha.1151

No changes in this release.

## 0.2.0-alpha.1150

No changes in this release.

## 0.2.0-alpha.1149

No changes in this release.

## 0.2.0-alpha.1148

No changes in this release.

## 0.2.0-alpha.1147

No changes in this release.

## 0.2.0-alpha.1146

No changes in this release.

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

- [#1801](https://github.com/rizom-ai/brains/pull/1801) [`93ab6fa`](https://github.com/rizom-ai/brains/commit/93ab6fabfd68f6f4a4e07e5dfe0dd1c0671d23a1) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A deploy secret that contains a single quote now reaches the brain unchanged. Before, the standalone Deploy workflow wrote it into `.kamal/secrets` with an escape that changed nothing, and the fleet's writer used shell quoting that Kamal's parser does not read, so the brain got a different value; a value with a quote and `$(...)` even ran that command on the runner. Both workflows now run the same writer, `deploy/scripts/write-kamal-secrets.ts`, which writes every value so Kamal reads it back exactly: quotes, `$`, backslashes, `#`, spaces, `=` and line breaks included, so PEM values stay multi-line. A value with a carriage return that is not part of a CRLF line break stops the deploy, because no `.kamal/secrets` line can carry it. An existing standalone brain gets the new workflow step from `brain init . --deploy --regen`.

  A standalone brain's image now installs exactly what the committed `bun.lock` pins, as the Deploy job does, instead of resolving its dependencies afresh on every build. A build without `bun.lock` stops with "bun.lock is missing: run bun install and commit bun.lock", and one whose lockfile no longer matches `package.json` stops too. `brain init --deploy` now writes a `.dockerignore`, so the checkout's `.git`, `.env` files, `.kamal/secrets`, `node_modules`, local data and the origin certificate files no longer end up in the image pushed to GHCR. Running `brain init . --deploy` in an existing instance adds the `.dockerignore` and updates an unchanged generated `deploy/Dockerfile`.

  A hung deploy no longer holds a GitHub runner for six hours. Every job of the generated Deploy (40 minutes) and Provision (15 minutes) workflows, and of the fleet's Deploy workflow, now has a time limit. The predeploy backup's SSH session stops after 20 minutes, which `PREDEPLOY_BACKUP_TIMEOUT_SECONDS` can raise, and the backup refuses a runtime that does not answer its readiness check within 15 seconds.

  `brain init --deploy` now refuses a brain that starts no HTTP listener, such as the `headless` recipe or an existing `brain.yaml` with only `core`, and says why: such a brain serves MCP over stdio and exits when stdin closes, so its container would restart forever and never pass `/health/ready`. The message points to the `personal`, `professional` and `team` recipes or the `web` bundle. The other recipes deploy as before.

- [#1797](https://github.com/rizom-ai/brains/pull/1797) [`d8b5fd4`](https://github.com/rizom-ai/brains/commit/d8b5fd49d2cf9c75b1f13566af42ccb52bcc3a46) Thanks [@yeehaa123](https://github.com/yeehaa123)! - An offboarding rerun no longer deletes a server whose final backup has expired. Before, a rerun on or after the deletion day of the image an earlier run took deleted that image as expired, still trusted it, and went on to archive, DNS and server deletion with no backup left. `user:offboard` no longer deletes any image; the scheduled `offboard:prune-backups` workflow does. A rerun keeps the earlier image only while its deletion day is still ahead, and otherwise takes a fresh one with a new 30-day deletion day. Right before each server is deleted, the image is looked up again at Hetzner and must be a finished image of that server that is not yet due; if it is missing or due, a fresh one is taken, and if that fails the server is not deleted. The dry run no longer lists expired images of other servers.

- [#1798](https://github.com/rizom-ai/brains/pull/1798) [`497c4e9`](https://github.com/rizom-ai/brains/commit/497c4e935363b9772f07bd27252eea3a97e88aee) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A repo scaffolded by `brains-ops init` now installs. Its `package.json` declared `@brains/utils` as `workspace:*`, a package that exists only inside the brains monorepo, so `bun install` failed in every new repo and with it every scaffolded workflow. The scaffold no longer declares it; nothing in the repo used it. An existing repo that still has the line keeps it: remove `"@brains/utils": "workspace:*"` from its `package.json`.

  The operator playbook a pilot repo gets now matches the CLI. Its offboarding example showed `sunset:alice,bob`, which apply refuses; it now shows the form the dry run prints, `sunset:<project>:<handle>=<server-id>,...`. It said `brains-ops bump` merges the PR and reports the deploys; `bump` only opens the PR, and the playbook now says so.

  `brains-ops init` and `brains-ops upgrade` now say which scaffold files they kept. A file that is neither this version's copy nor one an earlier version generated is left as it is, because it may hold the operator's edits, so it took no later changes, silently: `verify-runtime-image.ts`, the offboard-backups workflow, the Varlock action and the docs among them. Each kept file is now listed, as is a `packageManager` in `package.json` that differs from the scaffold's, with how to see the new copies (`bun x brains-ops init <empty-dir>`, then diff). Nothing is overwritten. `initPilotRepo` returns the same report.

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

### Patch Changes

- [#1766](https://github.com/rizom-ai/brains/pull/1766) [`d233195`](https://github.com/rizom-ai/brains/commit/d23319576bc4e8ab420add5fdc2b91ae4a92088e) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The pre-deploy snapshot now keeps the five most recent verified snapshots by capture time. Before, it sorted them by name, which starts with the target commit hash, so it could delete the newest snapshots and keep older ones. A capture that fails or is interrupted now removes its own `.incomplete` copy, and the next capture removes any copy left by a run that crashed. A second capture started on a server while one is running now stops with "another capture is running on this server".

## 0.2.0-alpha.1132

No changes in this release.

## 0.2.0-alpha.1131

### Patch Changes

- [#1773](https://github.com/rizom-ai/brains/pull/1773) [`71bd37e`](https://github.com/rizom-ai/brains/commit/71bd37ef360e9a8c0c5e80ed411fb6ecf5ebbe83) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `@rizom/ops` no longer reads a brain's encryption key under its earlier name, `accountSettingsEncryptionKey`. Every brain's key moved to `brainEncryptionKey`, and the deploy script now passes `BRAIN_ENCRYPTION_KEY` from that field alone. A secrets file that still uses the old name is refused. Fleets with the deploy script that fell back to the old name are upgraded to the current one.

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

### Patch Changes

- [#1734](https://github.com/rizom-ai/brains/pull/1734) [`017c3e7`](https://github.com/rizom-ai/brains/commit/017c3e7e5e9177fe1df2c30dbbbcda6517e6bdbb) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Generated deploy repos get the predeploy backup as four scripts: `create-predeploy-backup.ts` plus its `predeploy-backup-capture.ts`, `predeploy-backup-remote-steps.ts` and `predeploy-backup-report.ts` parts. `brain init --deploy` and `brains-ops init`/reconcile write all four. The backup itself behaves as before; the program it sends into the runtime is now the standalone `predeploy-backup-capture.ts` rather than the whole script.

## 0.2.0-alpha.1120

No changes in this release.

## 0.2.0-alpha.1119

### Patch Changes

- [#1588](https://github.com/rizom-ai/brains/pull/1588) [`025fbd6`](https://github.com/rizom-ai/brains/commit/025fbd639edf89d5def68715da049cade84c20f8) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A brain without a Git content repository can redeploy after a verified backup. The snapshot includes the local content directory in `content.tar`, even when empty. A missing configured checkout or a failed Git verification still stops the deploy.

## 0.2.0-alpha.1118

### Patch Changes

- [#1586](https://github.com/rizom-ai/brains/pull/1586) [`3334a36`](https://github.com/rizom-ai/brains/commit/3334a3671c62448ed6a37ae0746276de37c9cb4a) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `brain init` asks for a production domain instead of inventing one from the directory name. You can leave it blank for local use. Setup now explains the encryption key and Git sync token, `brain package create site` requires a scoped name that the brain can load, and diagnostics help lists both `search` and `usage`.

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

No changes in this release.

## 0.2.0-alpha.1108

No changes in this release.

## 0.2.0-alpha.1107

No changes in this release.

## 0.2.0-alpha.1106

### Patch Changes

- [#1688](https://github.com/rizom-ai/brains/pull/1688) [`1d199f9`](https://github.com/rizom-ai/brains/commit/1d199f9a9c43fde18dba1d131c73028c4e59e9bf) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Brains now need Bun 1.5.0 or later. Every `brain` command stops on an older Bun and names the version it found, and the packages declare `bun >=1.5.0` in `engines`. Packages from `brain package create` typecheck with `bun check`, Bun's built-in type checker: their `check` script is `bun check --no-script --declaration && bun check --no-script --declaration -p tsconfig.test.json`. Their `build` still runs `tsc`, which writes the declarations. To move an existing package over, copy the new `check` script.

## 0.2.0-alpha.1105

### Patch Changes

- [#1678](https://github.com/rizom-ai/brains/pull/1678) [`3c01ebb`](https://github.com/rizom-ai/brains/commit/3c01ebb82c224a7e30e8bf52eea18ff80746f9c8) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Offboarding now keeps a final backup of each server before it destroys anything. `user:offboard --apply` shuts the server down through the Hetzner API and keeps a snapshot image, labeled with the handle, server ID and a deletion day 30 days out. If the shutdown or image fails, nothing is archived or deleted, and a rerun keeps the image an earlier run took. The log names each image and its deletion day. Restore an image only without public networking or behind a deny-all firewall, because the brain starts on boot. The new `brains-ops offboard:prune-backups` command deletes expired images. A new scheduled `offboard-backups.yml` workflow runs it, and every offboarding runs it too.

- [#1679](https://github.com/rizom-ai/brains/pull/1679) [`be8d9fd`](https://github.com/rizom-ai/brains/commit/be8d9fde8b220ce764f278026ec8b393d254bcc9) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `brains-ops images:lock` keeps a runtime lock an earlier Bun resolved as the record of the image built from it, instead of failing the run on the fleet's Bun 1.4.0 locks. A build from such a lock is refused with the remedy: remove it and lock it again with Bun 1.5.0.

## 0.2.0-alpha.1104

### Patch Changes

- [#1669](https://github.com/rizom-ai/brains/pull/1669) [`0fa6e9f`](https://github.com/rizom-ai/brains/commit/0fa6e9f87625501b4a8003729147d24684ec9153) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Run on Bun 1.5. The generated standalone and fleet Docker images, the repository toolchain and the rover-pilot build workflow move to Bun 1.5.0, and runtime dependency locks must now be generated with it. A bundled Brain keeps Zod's English validation messages: Bun 1.5's bundler drops the side effect that installs them, which turned every refused value into a bare "Invalid input", so the Brain now installs them itself.

  Studio's link search stays by the cursor: it no longer stays where the line sat before it redrew as the search took focus.

## 0.2.0-alpha.1103

No changes in this release.

## 0.2.0-alpha.1102

No changes in this release.

## 0.2.0-alpha.1101

No changes in this release.

## 0.2.0-alpha.1100

No changes in this release.

## 0.2.0-alpha.1099

### Patch Changes

- [#1661](https://github.com/rizom-ai/brains/pull/1661) [`1a51345`](https://github.com/rizom-ai/brains/commit/1a513452f2631e9cf1087a737c7872d0eb956aca) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `deploy/scripts/provision-server.ts` now waits at most five minutes of real time for a new server to come up, instead of a fixed count of polls that slow responses could stretch. The wait is shared with operator provisioning through `waitForHetzner` in `deploy/scripts/hetzner-api.ts`.

## 0.2.0-alpha.1098

No changes in this release.

## 0.2.0-alpha.1097

### Patch Changes

- [#1648](https://github.com/rizom-ai/brains/pull/1648) [`6bd9a41`](https://github.com/rizom-ai/brains/commit/6bd9a41c10342cdc836bad5dfd3d6e18d34d01dd) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Deploy scripts and operator commands now reach the Cloudflare API through one client, `deploy/scripts/cloudflare-api.ts`, which `brain init` and `brains-ops init` add to generated projects. DNS updates during deploys now have a timeout and refuse redirects, as does setting a zone's SSL mode to strict. A failed Cloudflare request reports the step, the status and Cloudflare's own error messages, and no longer echoes the raw response.

- [#1643](https://github.com/rizom-ai/brains/pull/1643) [`13adda6`](https://github.com/rizom-ai/brains/commit/13adda676a6ffd8d1ff598c84dc939aca544bf01) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Deploy scripts and operator commands now reach the Hetzner API through one client, `deploy/scripts/hetzner-api.ts`, which `brain init` and `brains-ops init` add to generated projects. Every Hetzner request now has a timeout and refuses redirects, including server provisioning and SSH key registration, which had neither. Failure messages name the step and status but never echo the response body.

- [#1635](https://github.com/rizom-ai/brains/pull/1635) [`a296041`](https://github.com/rizom-ai/brains/commit/a2960412d4873a1296ff59b8a931ddd37040cd44) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Validate a pilot's decrypted TLS override before exporting any deployment secrets. Only a record with neither field can use shared defaults. Reject empty, malformed, mismatched or mixed-key pairs before Kamal can receive them.

- [#1616](https://github.com/rizom-ai/brains/pull/1616) [`78f0c01`](https://github.com/rizom-ai/brains/commit/78f0c01c609ff0f21b43a62953bd193cf689937c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Ship an opt-in `verify-origin.ts` check for dedicated origin certificates. Check the TLS listener through verified SSH for every configured hostname, with independently pinned CA and leaf fingerprints, exact names and an expiry margin. This does not issue certificates or activate the check on existing deployments.

## 0.2.0-alpha.1096

No changes in this release.

## 0.2.0-alpha.1095

No changes in this release.

## 0.2.0-alpha.1094

### Patch Changes

- [#1620](https://github.com/rizom-ai/brains/pull/1620) [`8219d30`](https://github.com/rizom-ai/brains/commit/8219d30db2b3e9ddd38dfe4235bad435385acb15) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `cert:bootstrap --handle` now requests only the pilot user's deployed names and verifies the returned certificate against the new key and a pinned RSA Origin CA. Supply the shared `CF_ZONE_ID`, `ORIGIN_CA_FILE` and `ORIGIN_CA_SHA256`. A per-user request no longer changes zone settings or overwrites a previous attempt. Shared and standalone bootstrap still request wildcards.

## 0.2.0-alpha.1093

### Patch Changes

- [#1622](https://github.com/rizom-ai/brains/pull/1622) [`315ad99`](https://github.com/rizom-ai/brains/commit/315ad9900256ebab02d8c9ffd548008349d58a94) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Allow contact forms to take a single choice as the message. Operators can stage verified ownership and a setup and notification email together for a new pilot user without creating a server or sending mail.

## 0.2.0-alpha.1092

### Patch Changes

- [#1621](https://github.com/rizom-ai/brains/pull/1621) [`ed7ee81`](https://github.com/rizom-ai/brains/commit/ed7ee818398e72efacefe49f354d81d7b1ce61ed) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Time out each Hetzner request in `verify-host.ts --refresh-firewall` and server provisioning after 10 seconds. A hung provider call now fails the step instead of holding the deploy until the job limit.

## 0.2.0-alpha.1091

No changes in this release.

## 0.2.0-alpha.1090

### Patch Changes

- [#1617](https://github.com/rizom-ai/brains/pull/1617) [`8e2dffe`](https://github.com/rizom-ai/brains/commit/8e2dffedf8a9e06d7141e85a97ffcb8b2caf22e2) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Keep pilot TLS overrides scoped to one user. Stage `certificatePem` and `privateKeyPem` together in the user's local secrets file instead of using fleet environment variables or `_FILE` inputs. Unrelated edits preserve an existing pair. `cert:bootstrap --handle` cannot publish to fleet secrets.

## 0.2.0-alpha.1089

### Patch Changes

- [#1613](https://github.com/rizom-ai/brains/pull/1613) [`1a95c0d`](https://github.com/rizom-ai/brains/commit/1a95c0d3072d7cca77f851b615420e7ad51d707c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add `verify-host.ts --check-firewall` for operators who maintain Hetzner firewalls separately. Verify the authenticated server's dedicated firewall and current Cloudflare ranges without changing provider resources. Existing workflows do not switch modes automatically.

## 0.2.0-alpha.1088

No changes in this release.

## 0.2.0-alpha.1087

No changes in this release.

## 0.2.0-alpha.1086

### Patch Changes

- [#1609](https://github.com/rizom-ai/brains/pull/1609) [`dbc5892`](https://github.com/rizom-ai/brains/commit/dbc589220047208d3b11af8ae8dcc27d68177d2f) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Refuse in-place `init` and `upgrade` when the pilot Deploy workflow references `snapshot_id`. Compare a separate starter instead of replacing operator-owned backup gates and companion scripts.

## 0.2.0-alpha.1085

### Patch Changes

- [#1608](https://github.com/rizom-ai/brains/pull/1608) [`73d2216`](https://github.com/rizom-ai/brains/commit/73d2216777eb2513394662772ab992d42e8f5a13) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Stop `brains-ops bump` at a scoped pull request. It no longer merges its own dependency changes, deletes branches or reports deployment success from unrelated workflow runs. A successful command means the proposal is ready for independent review. Approved merges still use the fleet's automatic deployment workflows.

## 0.2.0-alpha.1084

No changes in this release.

## 0.2.0-alpha.1083

No changes in this release.

## 0.2.0-alpha.1082

No changes in this release.

## 0.2.0-alpha.1081

No changes in this release.

## 0.2.0-alpha.1080

### Patch Changes

- [#1600](https://github.com/rizom-ai/brains/pull/1600) [`245d428`](https://github.com/rizom-ai/brains/commit/245d428c781d0c63c91b73a27a33b888d3fad417) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Operators can rehearse recovery of a stopped, standard local brain with `brain backup` and `brain restore`. The encrypted point includes five durable databases, local files, configuration and any self-contained Git history. Restore checks the domain, software version, keys and file integrity before publishing a new directory. It never starts the brain. This local drill does not replace off-server backups or change deployment policy.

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

### Patch Changes

- [#1577](https://github.com/rizom-ai/brains/pull/1577) [`2a72d31`](https://github.com/rizom-ai/brains/commit/2a72d311f541f4614d86b02c11ce9fb907903631) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Let private pilot operators opt into automatic first-use SSH enrollment for a newly created server. Require a creation-time firewall, a five-minute proof and a checked pin-only PR. Existing servers, replacements and ordinary deploys cannot enroll. The pilot provisioning workflow now requires explicit policy configuration; upgrade verifiers before using the new binding method.

## 0.2.0-alpha.1073

No changes in this release.

## 0.2.0-alpha.1072

No changes in this release.

## 0.2.0-alpha.1071

### Patch Changes

- [#1570](https://github.com/rizom-ai/brains/pull/1570) [`383c139`](https://github.com/rizom-ai/brains/commit/383c13992f9f4207a440d0834b2174ab3cd44af1) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Require a reviewed revocation on current main, drained workflows and explicit project and server IDs before retiring pilot users. Verify deletion by ID and retain the revoked record across retries. Replace handles-only confirmations with the exact confirmation printed by preview.

## 0.2.0-alpha.1070

No changes in this release.

## 0.2.0-alpha.1069

No changes in this release.

## 0.2.0-alpha.1068

No changes in this release.

## 0.2.0-alpha.1067

No changes in this release.

## 0.2.0-alpha.1066

No changes in this release.

## 0.2.0-alpha.1065

No changes in this release.

## 0.2.0-alpha.1064

No changes in this release.

## 0.2.0-alpha.1063

### Patch Changes

- [#1553](https://github.com/rizom-ai/brains/pull/1553) [`b103b32`](https://github.com/rizom-ai/brains/commit/b103b3258057e3268fba0579438e7d142a25b359) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The `@rizom/ops` package from npm carries its license text (the AGPL-3.0 `LICENSE` file), and its type declarations resolve in a TypeScript project: the types of `@rizom/ops` and `@rizom/ops/deploy` are bundled into `dist/index.d.ts` and `dist/deploy.d.ts` and no longer import `@brains/*` packages, which do not exist on npm. The schema types come from `zod`, which is now a dependency. `@rizom/ops/deploy` types now cover everything the entry exports, including `verifyRuntimeImage` and the image helpers.

## 0.2.0-alpha.1062

No changes in this release.

## 0.2.0-alpha.1061

### Patch Changes

- [#1558](https://github.com/rizom-ai/brains/pull/1558) [`5cc8283`](https://github.com/rizom-ai/brains/commit/5cc8283f646a4898a8c19b895a20e2f4474aeab5) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A brain deployed from a GitHub repository whose owner or name has capitals (such as `MyOrg/Brain`) now deploys. The image was pushed to GHCR under its lowercase name, but the deploy asked for the capitalized one, which GHCR refuses. The scaffolded deploy config and the fleet's image scripts now always name the image in lowercase; existing projects pick this up by running `brain init <dir> --deploy --regen`.

  `brain pin` now pins the version of the CLI you ran it with. The published CLI looked its version up at a path that existed only on the machine that built it, so it wrote `"@rizom/brain": "0.1.0"` and the install that followed failed.

## 0.2.0-alpha.1060

No changes in this release.

## 0.2.0-alpha.1059

No changes in this release.

## 0.2.0-alpha.1058

No changes in this release.

## 0.2.0-alpha.1057

No changes in this release.

## 0.2.0-alpha.1056

### Patch Changes

- [#1539](https://github.com/rizom-ai/brains/pull/1539) [`7987814`](https://github.com/rizom-ai/brains/commit/7987814bcf8b8e9be6c3e751135ca97c7513cdc8) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Allow a public deployment repository to verify a private server enrollment against a reviewed digest, without publishing the provider identity. Keep the independent fingerprint and current-main connection checks.

## 0.2.0-alpha.1055

No changes in this release.

## 0.2.0-alpha.1054

No changes in this release.

## 0.2.0-alpha.1053

No changes in this release.

## 0.2.0-alpha.1052

No changes in this release.

## 0.2.0-alpha.1051

### Patch Changes

- [#1532](https://github.com/rizom-ai/brains/pull/1532) [`d3e2735`](https://github.com/rizom-ai/brains/commit/d3e2735cac478f03b15d90e16902bafcf6b83391) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Require an enrolled server identity for unattended deployments, backup, watchdog and stress checks. Server creation moves to a separate, explicitly confirmed workflow. Before adopting the new deployment files, configure HCLOUD_PROJECT, review the operator-owned host pins and migrate customized hooks and maintenance workflows. An unenrolled target fails closed.

## 0.2.0-alpha.1050

No changes in this release.

## 0.2.0-alpha.1049

No changes in this release.

## 0.2.0-alpha.1048

No changes in this release.

## 0.2.0-alpha.1047

No changes in this release.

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

### Patch Changes

- [#1506](https://github.com/rizom-ai/brains/pull/1506) [`3f5c9c8`](https://github.com/rizom-ai/brains/commit/3f5c9c8c86a58c13d08b3662b6fe5ba3493ffdd4) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Pilot deploys no longer create a nested `www` alias for a shared-zone subdomain when its name differs from the brain's handle. The shared wildcard certificate does not cover that extra label. The zone apex and dedicated zones keep their `www` aliases.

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

No changes in this release.

## 0.2.0-alpha.1010

No changes in this release.

## 0.2.0-alpha.1009

No changes in this release.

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

No changes in this release.

## 0.2.0-alpha.1002

### Patch Changes

- [#1440](https://github.com/rizom-ai/brains/pull/1440) [`37e29c0`](https://github.com/rizom-ai/brains/commit/37e29c05c55367de9ef543d0284fc91a6af4c78d) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add `brains-ops bump <repo> <cohort|handle> (--brain <version> | --site <version>)`: moves a cohort to a brain release or a user to a site release from a fresh worktree of `origin/main`, checks the release (and `--contains`), locks runtime images with a fresh Bun cache, merges the PR, watches Build, Reconcile and Deploy, and reads each instance's readiness.

- [#1445](https://github.com/rizom-ai/brains/pull/1445) [`c5770b3`](https://github.com/rizom-ai/brains/commit/c5770b3bff6e25b339849fbde2807ae72439ee56) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Provisioning now gives each brain's server a Hetzner firewall: SSH stays open, and ports 80 and 443 answer only Cloudflare's address ranges, refreshed on every deploy. A request can no longer skip the edge and name its own visitor address. The rover-pilot deploy workflow checks origin TLS through Cloudflare instead of at the server's address.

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

No changes in this release.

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

No changes in this release.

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

No changes in this release.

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

### Patch Changes

- [#1280](https://github.com/rizom-ai/brains/pull/1280) [`26fff80`](https://github.com/rizom-ai/brains/commit/26fff802dbf25518ea7b5f1d9cd38731bf301bc0) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Each fleet brain's encryption key is now named `brainEncryptionKey` in its encrypted secrets, and reaches the brain as `BRAIN_ENCRYPTION_KEY`. The key encrypts every secret the brain stores, not only account settings. `secrets:ensure-keys` moves a key stored as `accountSettingsEncryptionKey` to the new name, keeping its value. Until a brain's file is moved, deploys read the key under its earlier name.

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

### Patch Changes

- [#1265](https://github.com/rizom-ai/brains/pull/1265) [`f61db53`](https://github.com/rizom-ai/brains/commit/f61db533114f0aed741da7bfa6b8ad298d6b9b3f) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Every fleet brain gets its own encryption key, for its account settings and the Matrix keys it holds. The new `brains-ops secrets:ensure-keys` command, run by the Reconcile workflow with the pilot's age identity, generates the key for any brain that lacks one and stores it in that brain's encrypted secrets file. Deploys pass it to the brain as `ACCOUNT_SETTINGS_ENCRYPTION_KEY`, and the Kamal secret list includes it. `secrets:encrypt` keeps an existing key. It now refuses to rewrite an encrypted secrets file it cannot read, where it used to drop that file's stored secrets without a word.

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

### Patch Changes

- [#1183](https://github.com/rizom-ai/brains/pull/1183) [`6cd4829`](https://github.com/rizom-ai/brains/commit/6cd4829a97740a5e7ce960b0f736414cb63c3f39) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A brain's Resend newsletter key now reaches the deployed brain. The deploy config passes `RESEND_API_KEY` to the container, and a fleet keeps it per user: `resendApiKey` in `users/<handle>.secrets.yaml` is encrypted with the user's other secrets and set at deploy time. `secrets:encrypt` takes it only from that file or the existing encrypted secrets, never from the operator's own `RESEND_API_KEY`. `brains-ops upgrade` adds the key to fleet files generated before it existed, including an `.env.schema` that never had an optional block.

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

No changes in this release.

## 0.2.0-alpha.841

No changes in this release.

## 0.2.0-alpha.840

### Patch Changes

- [#1158](https://github.com/rizom-ai/brains/pull/1158) [`83ae431`](https://github.com/rizom-ai/brains/commit/83ae431754874ae1ad4eee85f9f27698b4631925) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The mail settings are named for what they carry: `MAIL_TO`, `MAIL_API_KEY` and `MAIL_FROM` replace `SETUP_EMAIL_TO`, `SETUP_EMAIL_API_KEY` and `SETUP_EMAIL_FROM`. `brain init`, the deploy files and the fleet templates use the new names. Until 0.3.0 a brain reads each under either name, so an existing `.env` or `brain.yaml` keeps working, and a brain started with only a former name set says so once. A regenerated `.env.schema` asks for the new names.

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

### Patch Changes

- [#1071](https://github.com/rizom-ai/brains/pull/1071) [`cb6b480`](https://github.com/rizom-ai/brains/commit/cb6b48053df482998b19859cf60c0c406bbf668b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The model runtime a brain with `local:` models deploys beside it is Ollama 0.40.18 (was 0.40.11), the first release that runs Inkling 2 Mini (`local:inkling-2-mini`) on Linux. The models a brain already names keep working on it.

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

### Patch Changes

- [#1061](https://github.com/rizom-ai/brains/pull/1061) [`f9aae55`](https://github.com/rizom-ai/brains/commit/f9aae553b12c1de03839ef758e1321cf6b86c5cc) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A fleet cohort can name the `matrix` bundle. The canonical bundle ids now live in one list in `@brains/contracts`, which the brain's model is pinned to by a test and the fleet's cohort schema reads, so a new bundle is named in one place. `brains-ops init` scaffolds `deploy/scripts/reload-homeserver.ts`.

## 0.2.0-alpha.779

### Patch Changes

- [#1059](https://github.com/rizom-ai/brains/pull/1059) [`5f2fa43`](https://github.com/rizom-ai/brains/commit/5f2fa435c684147d32220794384f721868a21892) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A fleet brain whose bundles include `matrix` runs its own Matrix homeserver: `resolve-user-config` outputs `matrix_enabled`, the deploy passes it to Kamal so the homeserver accessory and its settings render, and after `kamal setup` the deploy restarts the homeserver when the brain has written it a new configuration.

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

### Patch Changes

- [#1028](https://github.com/rizom-ai/brains/pull/1028) [`ef6d11f`](https://github.com/rizom-ai/brains/commit/ef6d11f90a9949768cc2409e13460f41844e75fd) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The `obsidian-vault` capability is retired: the Rizom Brain plugin for Obsidian writes the templates, fileClasses and bases into the vault itself, from a description of the brain's types the drive gives sync clients (`.brain/vault-shapes.json`). A brain no longer writes `_obsidian/` into `brain-data/`; files already there are left as they are. A `brain.yaml` that still adds `obsidian-vault` boots with a warning that the name is ignored, and `brain config migrate` no longer adds it.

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

No changes in this release.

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

### Patch Changes

- [#994](https://github.com/rizom-ai/brains/pull/994) [`18d3e1d`](https://github.com/rizom-ai/brains/commit/18d3e1d134f551e2fb1af4d53a8e0a01e3635412) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Both scaffolded Deploy workflows take an operator-confirmed `skip_predeploy_backup` input. They are the rover-pilot workflow from `brains-ops init` and the standalone brain workflow from `brain init`. When a manually dispatched deploy sets the input, the verified predeploy snapshot is skipped. That is for a runtime whose own startup work keeps its job queue busy, so it can never pass the idle gate. The input is off by default, and a deploy started by a push or another workflow carries no inputs, so its snapshot always runs. Both workflows render the input and the step condition from one shared definition. `brains-ops init` now keeps the input that pilot repos added by hand instead of dropping it on every upgrade. The operator playbook and the deployment guide document the skip.

## 0.2.0-alpha.736

No changes in this release.

## 0.2.0-alpha.735

No changes in this release.

## 0.2.0-alpha.734

No changes in this release.

## 0.2.0-alpha.733

### Patch Changes

- [#989](https://github.com/rizom-ai/brains/pull/989) [`454af05`](https://github.com/rizom-ai/brains/commit/454af05264d1b93f3b10f5d3e945045abdc92b79) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The pre-deploy backup prints its asset verification in the deploy log: `pre-deploy snapshot assets: N referenced, N verified, N failed` after the verified snapshot line, and the same counts in the step summary. Every referenced asset is checked, not only up to the first bad one. When any fails, the log shows the counts reached and one error per failed asset, naming its digest, the entities that reference it (`type/id`) and why it failed, and the backup still blocks the deploy. `brain.db.asset-verify.json` records the same counts and failures. Regenerate `deploy/scripts/create-predeploy-backup.ts` in existing deployments to adopt it.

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

### Patch Changes

- [#954](https://github.com/rizom-ai/brains/pull/954) [`5b12579`](https://github.com/rizom-ai/brains/commit/5b12579dd395a093fc5b4d140a054eaa0321730b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Offline tools move images stored as inline data URLs into durable assets. Each runs only against a local entity database no other process holds open, detected from open file handles, and never takes a lock.

  - `brain assets:migrate --dry-run` decodes every inline image one row at a time and classifies it as ready, or blocked as SVG, malformed, double-encoded, unsupported or oversized, reporting distinct and duplicate bytes, the full-text rows and content hashes that change, and the peak disk the migration needs. It fails while anything is blocked.
  - `brain assets:migrate` brings the entity schema forward, refuses while anything is blocked, then migrates one row at a time: the bytes are staged in committed chunks and published with the row's new reference, binary metadata and content hash, and its full-text row is removed. Identity, visibility and timestamps are kept; a markdown seed's stored newline is tolerated; a rerun skips migrated rows; the placeholder a pending or failed image held is cleared, while a completed image with the same bytes migrates as any other. Each run is appended to a manifest that never holds bytes.
  - `brain assets:verify` checks that every reference resolves to an intact asset, that no inline image or image full-text row remains and, with `--brain-data`, that each mirrored file holds the stored bytes, a markdown image file compared by the bytes it decodes to.
  - `brain assets:reconcile` restores absent rows and lost assets from `brain-data`, repairs inline rows whose bytes were lost from their file, and reports references that disagree with their file without changing them.

  The pre-deploy backup verifies the image assets in its `brain.db` snapshot, every referenced asset intact and hashing to its digest, or the backup fails and blocks the deploy; it records the asset inventory and orphan uploads beside the snapshot. Regenerate `deploy/scripts/create-predeploy-backup.ts` in existing deployments to adopt it.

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

### Minor Changes

- [#927](https://github.com/rizom-ai/brains/pull/927) [`da9fe21`](https://github.com/rizom-ai/brains/commit/da9fe213e87876c49b87c8c8bfbb8b8fb6a69415) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Each AI provider now reads its own key: `OPENAI_API_KEY`, `ANTHROPIC_API_KEY` and `GOOGLE_GENERATIVE_AI_API_KEY`. `AI_API_KEY` and `AI_IMAGE_KEY` are no longer read. Rename them to the variable of the provider your models use; the default chat, image and embedding models are OpenAI's, so for most brains `AI_API_KEY` becomes `OPENAI_API_KEY`. A brain with only the old names stops at `brain start`, naming the variable it needs.

  `brain start` checks every model in `brain.yaml` before boot and names each missing key; a missing image key only turns image generation off. A key only ever reaches its own provider. `brain init` asks for one key per distinct provider and takes `--openai-api-key`, `--anthropic-api-key`, `--google-api-key`, `--model` and `--image-model` in place of `--ai-api-key`.

  Pilot repos: before deploying this version, run `brains-ops migrate:provider-keys <repo>`, then `brains-ops init <repo>`. `pilot.yaml` takes `openaiApiKey` (overrides: `openaiApiKeyOverride`), and deploys pass `OPENAI_API_KEY`.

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

### Patch Changes

- [#786](https://github.com/rizom-ai/brains/pull/786) [`1b68a6a`](https://github.com/rizom-ai/brains/commit/1b68a6aca508ce1b8bbfe2368ef28fc73f20123b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A brain opts into a local model runtime by naming a `local:` model in `brain.yaml`; every other brain deploys as before. For such a brain, the generated Kamal deploy pulls its local models into `/opt/brain-models` before Kamal starts it, runs a `models` accessory (`ollama/ollama:0.40.11`) beside it, and passes `MODEL_RUNTIME_URL`, which the brain uses when `brain.yaml` sets no `modelRuntime.url`. Fleet users opt in with `embeddingModel` in the registry. Deploy configs generated before the accessory are reconciled on rerun.

  The `models` accessory serves a 32,768-token context, so a local text model receives whole agent prompts.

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

### Patch Changes

- [#859](https://github.com/rizom-ai/brains/pull/859) [`92b3bb7`](https://github.com/rizom-ai/brains/commit/92b3bb74eeffc14b522eb91f55e9fe9f159af195) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Every package a release publishes lands on the `latest` dist-tag, the tag third parties install. In prerelease mode changesets chose each package's tag from its registry history: `latest` while every published version was an alpha, `alpha` once any other version existed. The `0.0.0-stage` placeholder left by `@rizom/brain-ui`'s trusted-publishing bootstrap sent it to `alpha` at alpha.650 while `@rizom/brain` and `@rizom/ops` went to `latest`, so `npm install @rizom/brain-ui` got alpha.649. The publish wrapper now sets the prerelease state aside for the publish in both lanes, which leaves `latest` for every package; the thefourth site and theme, whose `latest` stayed at alpha.1 the same way, follow from their next site release.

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

No changes in this release.

## 0.2.0-alpha.643

No changes in this release.

## 0.2.0-alpha.642

No changes in this release.

## 0.2.0-alpha.641

### Patch Changes

- [#838](https://github.com/rizom-ai/brains/pull/838) [`c3a41f5`](https://github.com/rizom-ai/brains/commit/c3a41f5bbb13935e88fd7b3fc2bb4431eac5617e) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The predeploy backup waits for the running brain instead of failing on its database lock: every snapshot read opens with a busy timeout, so a writer's lock or a WAL recovery in progress delays the copy rather than aborting the deploy.

## 0.2.0-alpha.640

No changes in this release.

## 0.2.0-alpha.639

No changes in this release.

## 0.2.0-alpha.638

No changes in this release.

## 0.2.0-alpha.637

### Patch Changes

- [#832](https://github.com/rizom-ai/brains/pull/832) [`8cdcb18`](https://github.com/rizom-ai/brains/commit/8cdcb18e64f300529c56fd5b10e2d738d0b58436) Thanks [@yeehaa123](https://github.com/yeehaa123)! - An anchor profile's social links can name a podcast: `platform: podcast` sits next to GitHub, Instagram, LinkedIn, email and website. The anchor profile, site-info, the site build and the fleet registry read one shared list of platforms, and the shared social icons draw a microphone for a podcast.

## 0.2.0-alpha.636

No changes in this release.

## 0.2.0-alpha.635

No changes in this release.

## 0.2.0-alpha.634

No changes in this release.

## 0.2.0-alpha.633

No changes in this release.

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

### Patch Changes

- [#724](https://github.com/rizom-ai/brains/pull/724) [`3045b2f`](https://github.com/rizom-ai/brains/commit/3045b2f645076186cffe3d6edbd0cb20e0bce032) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A fleet user file can name shared conversation `spaces` (for example `discord:<channel id>`), rendered into the brain's `brain.yaml`. People in a space are trusted, and the brain keeps the space's conversations as team memory.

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

### Patch Changes

- [#683](https://github.com/rizom-ai/brains/pull/683) [`03e9285`](https://github.com/rizom-ai/brains/commit/03e9285d867deefaf66ba35a75e716d3e5a1c3a6) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Include an exact version-and-pin-set digest in every pinned runtime image tag, including short readable tags, and refuse colliding requirements instead of dropping one. Normalize duplicate pins and preserve deterministic ordering.

  Pinned images use new immutable tags after this change. Existing registry tags must not be overwritten or retagged as a migration workaround.

## 0.2.0-alpha.566

No changes in this release.

## 0.2.0-alpha.565

No changes in this release.

## 0.2.0-alpha.564

No changes in this release.

## 0.2.0-alpha.563

No changes in this release.

## 0.2.0-alpha.562

### Patch Changes

- [#675](https://github.com/rizom-ai/brains/pull/675) [`1389314`](https://github.com/rizom-ai/brains/commit/13893144ccbc119bc82f22b66fdbb726aa444cc4) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Make Discord opt-in for newly scaffolded pilot users. Browser chat/passkey onboarding is now the default, while `--discord` enables Discord explicitly and `--anchor-id` continues to imply it for compatibility.

## 0.2.0-alpha.561

No changes in this release.

## 0.2.0-alpha.560

No changes in this release.

## 0.2.0-alpha.559

### Patch Changes

- [#662](https://github.com/rizom-ai/brains/pull/662) [`312f2b4`](https://github.com/rizom-ai/brains/commit/312f2b4710a48939e5b8e8fb3cc0207a439f8129) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Require reviewed per-image runtime manifests and Bun lockfiles for new fleet image builds. Add a planning-only `images:lock` command, pin the selector-parser security fix in generated manifests, and install production dependencies frozen with lifecycle scripts disabled. Existing published images remain immutable; adopting the scaffold or preparing locks does not replace running containers.

## 0.2.0-alpha.558

No changes in this release.

## 0.2.0-alpha.557

No changes in this release.

## 0.2.0-alpha.556

No changes in this release.

## 0.2.0-alpha.555

No changes in this release.

## 0.2.0-alpha.554

### Patch Changes

- [#640](https://github.com/rizom-ai/brains/pull/640) [`9c96128`](https://github.com/rizom-ai/brains/commit/9c961285cba5fd275782580f9e8953aa7982a588) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A pilot user's `siteOverride` can select a site bundled in `@rizom/brain` (any `@brains/*` package, such as `@brains/site-organization`) without a version pin; the Brain version pins it, and it is never npm-installed into the image. External `@rizom/*` site packages still require an exact `version`, and a `version` on a bundled package is rejected.

## 0.2.0-alpha.553

No changes in this release.

## 0.2.0-alpha.552

No changes in this release.

## 0.2.0-alpha.551

No changes in this release.

## 0.2.0-alpha.550

No changes in this release.

## 0.2.0-alpha.549

### Patch Changes

- [#634](https://github.com/rizom-ai/brains/pull/634) [`d304970`](https://github.com/rizom-ai/brains/commit/d30497070d804dd3a25484d9f4bd6a9c2fa6a3b5) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add an optional per-user `anchorKind` (`person`, `team` or `organization`) to pilot user config, rendered as `anchor:` in the instance `brain.yaml`. A `team` or `organization` anchor makes the brain collectively owned, so its admins can be replaced; left unset, the runtime keeps its `person` default and existing instances are unchanged.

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

### Patch Changes

- [#563](https://github.com/rizom-ai/brains/pull/563) [`c12dde7`](https://github.com/rizom-ai/brains/commit/c12dde78b36fddb67d4995110dd30c472c8133fe) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Deploy finalize no longer conflicts when another deploy lands first: it carries only the generated `users/` config across the reset to the latest main and renders `views/users.md` there, instead of 3-way merging a stale copy of the generated view.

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

## 0.2.0-alpha.508

## 0.2.0-alpha.507

### Patch Changes

- [#580](https://github.com/rizom-ai/brains/pull/580) [`dbaa3b1`](https://github.com/rizom-ai/brains/commit/dbaa3b11b0f4888bea6956e2cd7efa26e388617d) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The pre-deploy snapshot's refusal "job queue is not idle" now names the queue it saw (pending, processing and abandoned counts) and says to rerun once it drains, so a deploy that stops on a busy brain explains itself in the workflow log.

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

### Minor Changes

- [#508](https://github.com/rizom-ai/brains/pull/508) [`ed1b85b`](https://github.com/rizom-ai/brains/commit/ed1b85b34e73683d864bc764eddd7a0b7f26ab74) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Breaking: `auth-service.setupEmail` now takes only the recipient address. The `{ to, subject, body }` form and its `{{setupUrl}}`, `{{expiresAt}}` and `{{origin}}` placeholders are removed; a brain.yaml that still uses them fails config validation. Regenerate pilot brain.yaml files with `brains-ops reconcile` before pinning this release.

  The anchor setup email and the invitation now share one onboarding body after their own opening: a first save-and-ask in chat, Studio, and how to connect AI tools over MCP (the brain's `/mcp` address, the Claude Code command, Claude Desktop custom connectors, OAuth sign-in with the passkey). Both have text and HTML parts. brains-ops no longer writes Rover-specific setup email copy.

## 0.2.0-alpha.484

### Patch Changes

- [#506](https://github.com/rizom-ai/brains/pull/506) [`baca6ba`](https://github.com/rizom-ai/brains/commit/baca6ba4b29f8c768ff1fad1935573e34800f455) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Fleet images are named by their Brain version and their site pins: an instance without a site override runs `brain-<version>`, an instance with one runs `brain-<version>--<pins>` (or a digest of the pins when too long to spell out), and every instance with the same version and pins shares one image. A site's pin change builds that site's image and no other, and deploys on its own, because the generated `users/<handle>/.env` now names the image (`IMAGE_TAG`). Promotion reuses a smoke-tested image unchanged, as its name already carries its pins; an existing image is verified against what its name says it holds. Explicit dispatch builds install exactly the dispatched pins. The scaffolded fleet scripts derive the tag from the instance's own pins.

## 0.2.0-alpha.483

## 0.2.0-alpha.482

## 0.2.0-alpha.481

## 0.2.0-alpha.480

## 0.2.0-alpha.479

## 0.2.0-alpha.478

## 0.2.0-alpha.477

### Patch Changes

- [#472](https://github.com/rizom-ai/brains/pull/472) [`99f6c6b`](https://github.com/rizom-ai/brains/commit/99f6c6b28bef79a39b083142d4c7717f3452fdf9) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The pre-deploy backup verifies embedding databases whether or not they still carry the retired libSQL vector index. Before, it read the index's shadow table unconditionally and failed once the index was dropped. Regenerate `deploy/scripts/create-predeploy-backup.ts` in existing deployments to adopt it.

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

## 0.2.0-alpha.424

## 0.2.0-alpha.423

## 0.2.0-alpha.422

## 0.2.0-alpha.421

## 0.2.0-alpha.420

### Patch Changes

- [#373](https://github.com/rizom-ai/brains/pull/373) [`5a70a6f`](https://github.com/rizom-ai/brains/commit/5a70a6f918644186ee01cfbffe7c23b64c97c479) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A successful pre-deploy backup now shows the runtime's own notices, such as the degraded checks it backed up anyway, as workflow warnings. Before, the remote output of a successful capture was discarded. Regenerate `deploy/scripts/create-predeploy-backup.ts` in existing deployments to adopt it.

## 0.2.0-alpha.419

### Patch Changes

- [#372](https://github.com/rizom-ai/brains/pull/372) [`e3d947f`](https://github.com/rizom-ai/brains/commit/e3d947fcb7aaa67b9ff6a8478e975ef32f816c66) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The pre-deploy backup no longer refuses a runtime whose plugins report degraded health. It still requires a ready runtime with an idle job queue, names the degraded checks in the deploy log and backs the runtime up, because a deploy is often the fix for what a plugin reports. A refusal now states its reason (runtime not ready, job queue not idle) instead of exiting silently. Regenerate `deploy/scripts/create-predeploy-backup.ts` in existing deployments to adopt it.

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

## 0.2.0-alpha.403

## 0.2.0-alpha.402

## 0.2.0-alpha.401

## 0.2.0-alpha.400

## 0.2.0-alpha.399

## 0.2.0-alpha.398

### Minor Changes

- [#323](https://github.com/rizom-ai/brains/pull/323) [`972e900`](https://github.com/rizom-ai/brains/commit/972e900adedb251ee22e3d6b1184ebd822e42234) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add an explicit, dry-run-first `user:offboard` command and scaffolded Offboard workflow that archive pilot content repositories, remove managed DNS, destroy dedicated servers, and commit desired-state removal with exact batch confirmation.

## 0.2.0-alpha.397

## 0.2.0-alpha.396

### Patch Changes

- [#285](https://github.com/rizom-ai/brains/pull/285) [`6fa0d8e`](https://github.com/rizom-ai/brains/commit/6fa0d8edbfc3f3e3363e7ed7ba5c101eba57587c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Compose operator-generated brain configuration as an object and serialize once. Carry per-user canonical plugin configuration through reconciliation, using the runtime's shared merge implementation with explicit preservation of null deletion markers until runtime resolution. Plugin schemas remain authoritative; no dashboard-specific operator switch is introduced.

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

### Patch Changes

- [#243](https://github.com/rizom-ai/brains/pull/243) [`c9ff2d0`](https://github.com/rizom-ai/brains/commit/c9ff2d07802df5c68de827123997c977dd4fd851) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Build each new shared Brain image with the full fleet's exact site/theme package union, including explicit builds, so smoke-to-fleet promotion reuses the same immutable image. Verify actual installed package versions before image reuse and in the scaffolded Deploy workflow before provisioning or container replacement. Fail closed on missing or mismatched packages without overwriting deployed tags.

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

### Patch Changes

- [#221](https://github.com/rizom-ai/brains/pull/221) [`5cd4e82`](https://github.com/rizom-ai/brains/commit/5cd4e8252056516b29f9ed1ab3c61af7c89ad28b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Keep the generated verified predeploy-backup script self-contained so it runs in pilot repositories without private monorepo packages.

## 0.2.0-alpha.354

### Patch Changes

- [#220](https://github.com/rizom-ai/brains/pull/220) [`b905612`](https://github.com/rizom-ai/brains/commit/b905612601329c62adabfb17bc44fec1e873c2a7) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Accept Cloudflare's object-shaped successful DNS mutation response while retaining strict array validation for record lookups.

## 0.2.0-alpha.353

## 0.2.0-alpha.352

### Patch Changes

- [#218](https://github.com/rizom-ai/brains/pull/218) [`f217448`](https://github.com/rizom-ai/brains/commit/f2174483578b3f9cc685f4aefe641ad2e4f3be0d) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Make the shared fleet image topology unconditional: every effective Brain version resolves to one immutable `brain-${brainVersion}` image containing the union of exact site and theme package pins. Remove the image-contract selector and legacy site-hashed image mode.

## 0.2.0-alpha.351

### Patch Changes

- [#216](https://github.com/rizom-ai/brains/pull/216) [`58abb61`](https://github.com/rizom-ai/brains/commit/58abb61a25e9aa2d5b8cc45defebfb61cd4da086) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add an explicit shared fleet image contract so Build emits one immutable image per effective Brain version, installs the version-wide union of exact site and theme package pins, rejects conflicting pins, and keeps Build and Deploy on the same tag contract.

  Ship React declarations with the public Brain package so packed consumers can typecheck the React-backed service view contract.

## 0.2.0-alpha.350

## 0.2.0-alpha.349

## 0.2.0-alpha.348

### Patch Changes

- [#212](https://github.com/rizom-ai/brains/pull/212) [`a83bc11`](https://github.com/rizom-ai/brains/commit/a83bc11cb9af7e1f499d58dd8cb4cf3538807823) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Detect active durable jobs whose types are absent from the finalized execution inventory and report operational health as degraded. Add an exact, confirmation-gated operator recovery command that can terminally retire only known pre-scheduler projection jobs after atomically proving they have no attempt ownership or partial progress.

## 0.2.0-alpha.347

## 0.2.0-alpha.346

## 0.2.0-alpha.345

## 0.2.0-alpha.344

## 0.2.0-alpha.343

### Patch Changes

- [#206](https://github.com/rizom-ai/brains/pull/206) [`5e7d4d9`](https://github.com/rizom-ai/brains/commit/5e7d4d9880451d1c18ddbf4878315e638e01fae1) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Gate stateful deployments on a canonical verified rollback snapshot covering online SQLite captures, exact Git checkout state, deployed configuration, and sanitized container metadata.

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

### Minor Changes

- [#157](https://github.com/rizom-ai/brains/pull/157) [`54eb85b`](https://github.com/rizom-ai/brains/commit/54eb85b05e0d58c1cd02b83456015d8abf7f0c26) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Require `bundleContract: capability-bundles-v1` before resolving the canonical capability taxonomy so overlapping legacy bundle IDs cannot silently change meaning. Standalone migration now requires an explicitly reviewed recipe, while fleet crossover staging binds each expected pilot/cohort source selection to an exact target and preserves separately reviewed site/theme pins.

### Patch Changes

- [#157](https://github.com/rizom-ai/brains/pull/157) [`cedf87d`](https://github.com/rizom-ai/brains/commit/cedf87d16c76292695b86ea38eb1e52dfeffd70d) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Align the repository release toolchain and generated standalone/fleet Docker runtime on Bun 1.4.0 so reviewed instance configurations, operator scaffolding, and published Brain artifacts are validated against one runtime version.

## 0.2.0-alpha.318

## 0.2.0-alpha.317

## 0.2.0-alpha.316

## 0.2.0-alpha.315

## 0.2.0-alpha.314

### Patch Changes

- [#158](https://github.com/rizom-ai/brains/pull/158) [`6b81a2c`](https://github.com/rizom-ai/brains/commit/6b81a2c6549d36dc4d0eda96c6128113cec79fd3) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Bound projection coordination during durable import roots by using a read-only active-barrier check for ordinary mutation wakeups, reserving full batch recovery for startup and periodic recovery sweeps, and scheduling one projection wave after the final child closes the root.

  Prevent recovery-triggered wakeups from recursively entering their own coordination sweep. Retry idempotent durable-batch enqueue state writes across transient SQLite contention without masking the original enqueue failure. Add explicit skill and SWOT derivation controls so directory-sync acceptance runs can enforce a genuinely external-AI-free posture.

## 0.2.0-alpha.313

## 0.2.0-alpha.312

## 0.2.0-alpha.311

## 0.2.0-alpha.310

## 0.2.0-alpha.309

## 0.2.0-alpha.308

## 0.2.0-alpha.307

## 0.2.0-alpha.306

### Patch Changes

- [`e90691d`](https://github.com/rizom-ai/brains/commit/e90691d57852edaf88e9c18bc5d8c13c61e0b6b3) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add a smoke-fleet workflow and operator commands that verify host watchdog ownership isolation, diagnostics, and restart budgeting through the existing fleet deployment credentials and cleanup path.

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

### Patch Changes

- [#143](https://github.com/rizom-ai/brains/pull/143) [`a76d0cb`](https://github.com/rizom-ai/brains/commit/a76d0cb3fa4723112a9c455669e52f9a42a5b337) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Allow explicitly approved smoke-only directory-sync plans to set a bounded external AI call allowance while preserving the default hermetic zero-call gate.

## 0.2.0-alpha.295

## 0.2.0-alpha.294

## 0.2.0-alpha.293

## 0.2.0-alpha.292

## 0.2.0-alpha.291

## 0.2.0-alpha.290

## 0.2.0-alpha.289

## 0.2.0-alpha.288

### Patch Changes

- [#134](https://github.com/rizom-ai/brains/pull/134) [`d370a86`](https://github.com/rizom-ai/brains/commit/d370a86cfd7c6cbfab85da4e1d4528a2cef5af73) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Fail generated pilot Upgrade workflows before checkout when either the repository's GitHub App ID variable or private-key secret is missing. The preflight observes only whether the secret exists; upgraded package code still runs before any privileged App token is minted.

## 0.2.0-alpha.287

### Minor Changes

- [#127](https://github.com/rizom-ai/brains/pull/127) [`5d29b7d`](https://github.com/rizom-ai/brains/commit/5d29b7dd72a61cede56952ef20aae8d2b24072c3) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Make the generated pilot Upgrade workflow mint a repository-scoped GitHub App token with explicit contents, pull-request, and workflow-file permissions, instead of relying on an Actions token that cannot push refreshed workflow files. Checkout persists no credential, and the App token is minted only after freshly published operator tooling finishes and only when there is a change to push. An existing upgrade PR is now detected explicitly rather than inferred from a `gh pr create` failure, so credential and rate-limit errors surface instead of passing silently.

  Requires setup in each existing pilot repository: the workflow fails fast until a dedicated GitHub App is installed and its `OPS_UPGRADE_APP_ID` variable and `OPS_UPGRADE_APP_PRIVATE_KEY` secret are configured. See `docs/operator-playbook.md`.

## 0.2.0-alpha.286

## 0.2.0-alpha.285

## 0.2.0-alpha.284

### Patch Changes

- [`a840b5c`](https://github.com/rizom-ai/brains/commit/a840b5c05389e727c8e5acae3f6c0bcbdb85e78c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Make stalled background work visible and recoverable: expose durable worker and due-queue status, persist configured worker-session expiry, fail the runtime after worker restart-budget exhaustion, persist bounded generation-linked projection incidents, and require operational health in post-deploy verification and fleet status.

## 0.2.0-alpha.283

## 0.2.0-alpha.282

## 0.2.0-alpha.281

## 0.2.0-alpha.280

## 0.2.0-alpha.279

## 0.2.0-alpha.278

## 0.2.0-alpha.277

### Patch Changes

- [#106](https://github.com/rizom-ai/brains/pull/106) [`f8ffa2d`](https://github.com/rizom-ai/brains/commit/f8ffa2d99fe99e19cec1c94d0f1625b5e738d1c8) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add a write-free directory-sync stress credential check and a workflow `verify_only` mode that proves clone and dry-run push access without starting a workload.

## 0.2.0-alpha.276

### Patch Changes

- [#105](https://github.com/rizom-ai/brains/pull/105) [`70417e7`](https://github.com/rizom-ai/brains/commit/70417e783af34ef9c946a4a234195266e119a7cb) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Make deployed directory-sync gates hermetic by requiring embeddings and automatic topic extraction to be disabled, failing on observed external AI usage, and detecting watchdog-driven container restarts through the container start time even when Docker reports a zero restart count.

## 0.2.0-alpha.275

## 0.2.0-alpha.274

## 0.2.0-alpha.273

### Patch Changes

- [#94](https://github.com/rizom-ai/brains/pull/94) [`a53e85d`](https://github.com/rizom-ai/brains/commit/a53e85d0a72277b243e28112372507f60e73677d) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Schedule the smoke directory-sync regression profile weekly with independent cleanup, while retaining manual profile controls and using the content administration token for authenticated Git operations.

## 0.2.0-alpha.272

## 0.2.0-alpha.271

## 0.2.0-alpha.270

## 0.2.0-alpha.269

## 0.2.0-alpha.268

## 0.2.0-alpha.267

## 0.2.0-alpha.266

### Patch Changes

- [`ce85b3d`](https://github.com/rizom-ai/brains/commit/ce85b3d7073d3d39b48ae3aba9fc65ff72eb1a3b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Harden the two defects behind the rizom.ai deploy incident: user profileKind now validates against the runtime's registered profile kinds at parse time (with a lockstep test against @brains/profile) instead of failing at production boot, and forced image builds refuse to overwrite an existing registry tag unless the new Build overwrite input is explicitly confirmed. Tooling workflows (build/deploy/reconcile/upgrade) also reconcile to the template on init rerun; the operator-tuned directory-sync-stress workflow deliberately does not.

- [`e70ab12`](https://github.com/rizom-ai/brains/commit/e70ab12745c6cf757f685389f4cd6de8991de95f) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Behavior-preserving quality refactors: shared SerialQueue/KeyedSerialQueue primitive in @brains/utils replacing five hand-rolled promise-tail mutexes; directory-sync stress system split into command runner, git checkout, and health monitor modules; job-queue worker heartbeat/deadline/error-callback dedup and table-generic schema column helpers; consolidated pilot starter staleness detection; single-pass HTTP route registry views; projection wave planning simplification with indexed graph edges.

## 0.2.0-alpha.265

## 0.2.0-alpha.264

### Patch Changes

- [`98370cb`](https://github.com/rizom-ai/brains/commit/98370cb7d8d0d11a1924c11b67ed7058f24a3619) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add `brains-ops upgrade`: bumps the `@rizom/ops` pin and reruns the scaffold refresh from the upgraded package, plus a scheduled Upgrade workflow template that stages the result as a reviewable PR. Init reruns also stop resurrecting deleted first-run example content (`users/alice.yaml`, `cohorts/cohort-1.yaml`, `docs/canonical-crossover-record.md`).

## 0.2.0-alpha.263

## 0.2.0-alpha.262

### Patch Changes

- [`3c4ac3a`](https://github.com/rizom-ai/brains/commit/3c4ac3afd69e300ac1bb1aeebe25210fe87255c9) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Route-registry review follow-ups: the rover-pilot deploy template's origin-TLS check probes `/health/live` instead of the removed aggregate `/health`, and enqueue-side preflights report "No job type declared" instead of the stale "No handler registered" message now that they check declared validators rather than executable handlers.

- [`e45aba7`](https://github.com/rizom-ai/brains/commit/e45aba721f635b79e79c25a439a4598e17c19852) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Reconcile prior generated deploy scripts on init rerun, so existing standalone and fleet repositories pick up the scoped health watchdog installer (and future script updates) instead of keeping the vintage they were scaffolded with. Content that no longer carries the generated-script fingerprint is treated as owner-customized and left untouched.

## 0.2.0-alpha.261

### Patch Changes

- [#88](https://github.com/rizom-ai/brains/pull/88) [`d2ee712`](https://github.com/rizom-ai/brains/commit/d2ee71207bf8f60d66136bcc1e86b21fa787f28c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Probe routing readiness at `/health/ready` and use `/health/operate` for operational verification and directory-sync diagnostics after removal of the aggregate `/health` endpoint.

## 0.2.0-alpha.260

### Patch Changes

- [#87](https://github.com/rizom-ai/brains/pull/87) [`46f31a0`](https://github.com/rizom-ai/brains/commit/46f31a0b72c4c8a4efe35d63eb31caaae3515027) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Scope the host health watchdog to unhealthy containers carrying the explicit Brain ownership label, and label generated standalone and fleet runtime images accordingly.

## 0.2.0-alpha.259

### Patch Changes

- [#86](https://github.com/rizom-ai/brains/pull/86) [`29ea44e`](https://github.com/rizom-ai/brains/commit/29ea44eaff353984ac470dec6c5aab90900344db) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Clone directory-sync stress targets directly with Git so fine-grained content tokens do not require GitHub GraphQL metadata access.

## 0.2.0-alpha.258

## 0.2.0-alpha.257

## 0.2.0-alpha.256

### Minor Changes

- [#84](https://github.com/rizom-ai/brains/pull/84) [`1e45eca`](https://github.com/rizom-ai/brains/commit/1e45ecaaed5351964cbf8a0754a301507b15c298) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Separate dependency-free liveness from runtime readiness, expose bounded process and queue health signals, terminate unrecoverable job workers, and add Docker plus restart-budgeted host supervision to generated deployments.

### Patch Changes

- [#84](https://github.com/rizom-ai/brains/pull/84) [`1e45eca`](https://github.com/rizom-ai/brains/commit/1e45ecaaed5351964cbf8a0754a301507b15c298) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Harden deployed process ownership by draining aborted Git subprocesses, cancelling and awaiting active Git work during directory-sync shutdown, bounding initialization network probes, and running the packaged Brain entry point under `tini`.

## 0.2.0-alpha.255

### Patch Changes

- [#83](https://github.com/rizom-ai/brains/pull/83) [`ed13b92`](https://github.com/rizom-ai/brains/commit/ed13b9229fbed366fcef05e2b92bc92d00288017) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add a smoke-only directory-sync stress runner with deterministic regression, load, and stress profiles, structured evidence, safety gates, and independent cleanup.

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

### Patch Changes

- [#76](https://github.com/rizom-ai/brains/pull/76) [`e2fa886`](https://github.com/rizom-ai/brains/commit/e2fa886134594d834582c5b55704e893fcb0988a) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Keep observed pilot status rendering out of desired-state reconciliation and include both passes' changed file paths in `reconcile-all --dry-run` output.

## 0.2.0-alpha.244

### Minor Changes

- [#73](https://github.com/rizom-ai/brains/pull/73) [`e1b4422`](https://github.com/rizom-ai/brains/commit/e1b442233e18215f096ea4d758947761ffb4b89c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Activate the single canonical brain contract: require explicit fixed bundles, scaffold recipes into visible instance configuration with composition-owned profile kinds, consolidate eval and runtime assets with suite-specific fixture directories, compose every registered agent-context provider, remove built-in model/preset selection, and replace versioned fleet formats with one strict canonical desired-state contract. Require exact hosted site and external-theme package pins, add temporary secret-free offline crossover staging, and move onboarding to its model-neutral package. Harden canonical model validation by preserving judge evidence, recording failed tool results, aligning migrated fixtures with canonical tools, and clarifying unmet-request, generation, and playbook-status routing. Eval runs without a locally built database drain seed-content ingestion before running turns; `--build-db` remains the fast path and its databases stay out of version control.

- [#73](https://github.com/rizom-ai/brains/pull/73) [`e1b4422`](https://github.com/rizom-ai/brains/commit/e1b442233e18215f096ea4d758947761ffb4b89c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Prepare the clean brain-model crossover without activating it: add deterministic model/preset migration previews, explicit recipe expansion, a typed canonical model subpath, dormant runner/registry/packed-consumer support, and an opt-in next-schema migration preview for hosted desired state. Legacy runtime and ops loaders remain the only active paths until the coordinated crossover.

## 0.2.0-alpha.243

## 0.2.0-alpha.242

## 0.2.0-alpha.241

## 0.2.0-alpha.240

### Patch Changes

- [`b2e45ab`](https://github.com/rizom-ai/brains/commit/b2e45ab653f68fb995821e84143d3be39e9a8dd5) Thanks [@yeehaa123](https://github.com/yeehaa123)! - **LICENSE CHANGE.** The repository has moved from Apache-2.0 to a split licensing model. From this release on, `@rizom/brain` and `@rizom/ops` are licensed **AGPL-3.0-only**, while `@rizom/ui` remains **Apache-2.0** as part of the SDK/interface surface. Plugins, themes, and site packages built against the Apache-licensed interfaces (including type imports from `@rizom/brain`) are not considered derivative works of the runtime and may be licensed however their authors choose. Versions published before this release remain available under Apache-2.0.

## 0.2.0-alpha.239

## 0.2.0-alpha.238

## 0.2.0-alpha.237

### Minor Changes

- [`c46d46b`](https://github.com/rizom-ai/brains/commit/c46d46b74cfbd48ea557dc07350fe9a882a05acc) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Require an explicit themeVersion pin for @rizom-scoped themes in siteOverride. Sites and themes now publish on independent release cadences, so the theme's version can no longer be inferred from the site's — inferring it produced image builds that referenced npm versions that do not exist. Registry loading rejects a @rizom theme without a themeVersion (and a themeVersion on a bundled @brains theme) with a clear per-user error.

## 0.2.0-alpha.236

### Patch Changes

- [`9655faf`](https://github.com/rizom-ai/brains/commit/9655faf210917e322ce2bdce0a95adaabd816a8d) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Replace the standalone Email Resend service with an outbound-first Email message interface. Email now owns its channel descriptor and configured Resend provider, Notifications remains channel-agnostic, channel registration is restricted to message-interface plugins, and brain configuration uses `plugins.email`; existing `plugins.email-resend` configuration must be renamed.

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

- [`7d18545`](https://github.com/rizom-ai/brains/commit/7d18545696fc5dd3908107cbeecc9bfdc2f17655) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Declare Anchor profile flavor in brain configuration, project person/team/organization into auth runtime ownership, remove runtime Anchor mutations, and resolve Admin-console names and CMS links from profile entities.

## 0.2.0-alpha.226

### Patch Changes

- [`79795d4`](https://github.com/rizom-ai/brains/commit/79795d4b06d3e8ef76455907f909818f3acc73ac) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add an optional per-user `profileKind` to pilot user config, rendered into the instance `brain.yaml` composition. Defaults to `professional` when unset, so existing instances are unchanged; instances that select a catalog kind (e.g. `collective`) now publish the correct anchor category instead of the hardcoded default.

## 0.2.0-alpha.225

### Patch Changes

- [`b0001fb`](https://github.com/rizom-ai/brains/commit/b0001fb102c030855586d92c4abef67004ae7987) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Move optional semantic profile kind selection into `brain.yaml`, derive a closed structural category through an app-scoped finalized registry, validate profile persistence with the selected kind schema, and publish the new `{ kind, category }` A2A and ATProto card contract.

## 0.2.0-alpha.224

### Patch Changes

- [`b7c5df6`](https://github.com/rizom-ai/brains/commit/b7c5df61ebe0aa44f6b786695f16daa7ee151e61) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add bounded, authority-refetched ATProto Jetstream discovery with safe public egress, durable replay state, identity-collision protection, staleness handling, heartbeat publishing, review digests, and per-brain canary configuration.

## 0.2.0-alpha.223

## 0.2.0-alpha.222

## 0.2.0-alpha.221

### Patch Changes

- [#68](https://github.com/rizom-ai/brains/pull/68) [`5b7f0b5`](https://github.com/rizom-ai/brains/commit/5b7f0b5b0ea7586647d2c3bd98f69b78a4ad0bd6) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Align preview URL topology across runtime metadata and fleet deployment. Dedicated domains use `preview.<domain>`, while direct sites under the shared `rizom.ai` parent use `<site>-preview.rizom.ai` so both hosts remain covered by one-level wildcard TLS.

## 0.2.0-alpha.220

## 0.2.0-alpha.219

## 0.2.0-alpha.218

## 0.2.0-alpha.217

## 0.2.0-alpha.216

## 0.2.0-alpha.215

## 0.2.0-alpha.214

## 0.2.0-alpha.213

## 0.2.0-alpha.212

### Patch Changes

- [#65](https://github.com/rizom-ai/brains/pull/65) [`2708fb2`](https://github.com/rizom-ai/brains/commit/2708fb232f4aa2fa2e497a544bca117d31b7c1eb) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Default omitted rover-pilot `siteOverride.version` values to each user's effective brain version while preserving explicit exact pins. Document the hosted public site/theme package contract, per-instance image behavior, canary verification, and rollback flow in the scaffolded operator guides.

## 0.2.0-alpha.211

## 0.2.0-alpha.210

## 0.2.0-alpha.209

## 0.2.0-alpha.208

### Patch Changes

- [`ba3dbab`](https://github.com/rizom-ai/brains/commit/ba3dbab5d25577c17259ebf05506ff1ff4b7f26c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Publish canonical AT Protocol lexicon schema records from the DNS-designated authority account on startup.

## 0.2.0-alpha.207

## 0.2.0-alpha.206

### Patch Changes

- [`b138421`](https://github.com/rizom-ai/brains/commit/b1384217bf155b0172c235d62077168d3b8d0586) Thanks [@yeehaa123](https://github.com/yeehaa123)! - secrets:encrypt no longer corrupts long secret values on merge. The merge
  path parsed stored YAML with a flat line-based parser that truncated folded
  scalars (destroying PEM cert pairs); it now uses a real YAML parser, verifies
  the emitted plaintext round-trips byte-identically before encrypting, fails
  loudly on unparseable plaintext or stored payloads, and the scaffolded
  decrypt-user-secrets deploy script rejects non-PEM-shaped TLS values before
  the deploy starts.

## 0.2.0-alpha.205

### Patch Changes

- [`6bc26ff`](https://github.com/rizom-ai/brains/commit/6bc26ffeb782fef8eaae0aa444aa0e824141bbc1) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Member handles under the fleet domain: the atproto plugin serves the owner's account DID at /.well-known/atproto-did when accountDid is configured, so a member's Bluesky handle (@<handle>.<domainSuffix>) verifies against their own brain via the HTTP method — no DNS records. Pilot plumbing: users/<handle>.yaml atproto.accountDid flows into the generated brain.yaml plugin config; operator playbook updated.

## 0.2.0-alpha.204

## 0.2.0-alpha.203

## 0.2.0-alpha.202

## 0.2.0-alpha.201

## 0.2.0-alpha.200

## 0.2.0-alpha.199

## 0.2.0-alpha.198

### Patch Changes

- [`4f70541`](https://github.com/rizom-ai/brains/commit/4f705417d076bf8bdef1c620a6d211a3d1993f0a) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add an explicit, per-handle Rover Pilot deploy option for releasing an operator-confirmed stale Kamal lock before retrying. Normal deployments continue to preserve deploy locks by default.

## 0.2.0-alpha.197

## 0.2.0-alpha.196

## 0.2.0-alpha.195

## 0.2.0-alpha.194

## 0.2.0-alpha.193

### Patch Changes

- [`9374b1e`](https://github.com/rizom-ai/brains/commit/9374b1e040951a3b69b76750fc9c61392c41f7a8) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Parse decrypted pilot secrets as YAML so real long-form certificate and private-key payloads survive folded YAML serialization.

## 0.2.0-alpha.192

## 0.2.0-alpha.191

### Patch Changes

- [`25ae7bb`](https://github.com/rizom-ai/brains/commit/25ae7bb769072598c3e1e320fa8ed004ebda7c50) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Restore rover-pilot custom-domain deployment support through per-user age-encrypted TLS overrides, safe real-PEM file encryption, custom preview and `www` aliases, and per-user Cloudflare zone selection.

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

### Patch Changes

- [#59](https://github.com/rizom-ai/brains/pull/59) [`e52ca13`](https://github.com/rizom-ai/brains/commit/e52ca13cf888013687734af3bb39469859d4e23c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add shell-owned recurring checks with deterministic UTC staggering, a shared Effect test clock, cooperative cancellation, startup catch-up, bounded retries, condition-based alert deduplication, and notification delivery. Agent discovery now scans peer directories daily, while generated Rover and fleet configuration reuse the onboarding recipient for recurring alerts.

## 0.2.0-alpha.179

## 0.2.0-alpha.178

### Patch Changes

- [`b1c4afb`](https://github.com/rizom-ai/brains/commit/b1c4afbe9e1616fb70c99851e76d4a2962cb417e) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Reconcile the rover-pilot scaffold's deploy scripts with the running pilot pipeline so `brains-ops init` produces what actually deploys. Four scripts adopt live's current form: secret masking + CMS_CONTENT_REPO_PAT in decrypt-user-secrets, the BWS bootstrap token excluded from user-secret validation, the reconcile-aware deploy-handle matcher that keys off users/<h>/brain.yaml (and .env/content/.secrets) rather than the raw registry file, and the main()-wrapped sync-content-repo. (provision-server stays on its plain-access form: live's `?.` optional chaining is redundant under the ops types and functionally identical.) update-dns keeps its richer CNAME-migration form — a strict superset that lets a deploy claim a domain currently held by a CNAME (needed for the rizom.* cutover) — and that version is adopted into the live pilot too. The scaffold retains the per-user ATProto app-password wiring (now via the masked writeSecretGitHubEnv path): outbound publishing is implemented and rizom.ai is its flagship, so this is about-to-be-needed capability the live deploy will wire when publishing is switched on. Init's ATProto staleness detector and the init tests are updated to the new script forms.

## 0.2.0-alpha.177

## 0.2.0-alpha.176

## 0.2.0-alpha.175

## 0.2.0-alpha.174

## 0.2.0-alpha.173

## 0.2.0-alpha.172

## 0.2.0-alpha.171

### Patch Changes

- [`fccd93d`](https://github.com/rizom-ai/brains/commit/fccd93dff5635d942bcc43c631a26bc1267630ad) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Sync the rover-pilot scaffold templates to the running pipeline design: build.yml resolves the declared image set from the registry and matrix-builds missing images (replacing the batched resolve-build-config design, which leaked every same-version site override into one shared image), deploy.yml waits long enough for a concurrent build and drops the per-step shared-secret plumbing in favor of varlock, and the deploy scripts derive tags through the shared @rizom/ops helpers. Remaining drift in six templated scripts (update-dns, decrypt-user-secrets, resolve-deploy-handles, sync-content-repo, provision-server, validate-secrets) is bidirectional and tracked as a follow-up.

## 0.2.0-alpha.170

### Patch Changes

- [`5c828fd`](https://github.com/rizom-ai/brains/commit/5c828fd6823b582835f5c7892ed2994b322ba603) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add `resolveImageBuilds` and `runResolveMissingImages` (also on the `/deploy` entry): the Build workflow's resolve step as ops logic — derive the declared image set from the pilot registry, probe the container registry per tag, and emit the missing ones as a GitHub Actions build matrix, with dispatch inputs forcing a single explicit build. rover-pilot's build.yml becomes a thin caller.

## 0.2.0-alpha.169

### Patch Changes

- [`13efe5c`](https://github.com/rizom-ai/brains/commit/13efe5cb1f15ef694e4634914ffee5d68f57c37a) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add image derivation to the ops registry model: `siteImageTag` (moved from rover-pilot's local copy), `sitePackagesFor`, and `requiredImages` — the image set the declared fleet state requires, derived purely from resolved users. This lets rover-pilot's Build workflow build exactly what a config push declares (default image per brain version in use, plus one per-instance sites image per site override) instead of relying on manual dispatches, and lets its deploy resolve tags through the same function so build and deploy can never disagree.

## 0.2.0-alpha.168

## 0.2.0-alpha.167

## 0.2.0-alpha.166

## 0.2.0-alpha.165

## 0.2.0-alpha.164

### Patch Changes

- [`78ff7f2`](https://github.com/rizom-ai/brains/commit/78ff7f294dadd6e4b830ea0f5a262b0c4ec4b9d1) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Fix new users being skipped by every deploy after onboarding. The reconcile and deploy workflows committed generated output via `git diff`, which is blind to untracked files — so a newly added user's generated `users/<handle>/` directory was silently dropped and never appeared in any commit range the deploy handle-resolver inspects. Both workflow templates now stage generated paths with `git add --intent-to-add` before the diff dance.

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

### Patch Changes

- [`47d53f6`](https://github.com/rizom-ai/brains/commit/47d53f635551eaa486449173bcea5703df57cf6f) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Preserve custom-domain certificate secrets when encrypting rover-pilot user secrets.

## 0.2.0-alpha.144

## 0.2.0-alpha.143

## 0.2.0-alpha.142

### Minor Changes

- [`442a843`](https://github.com/rizom-ai/brains/commit/442a843b07b0ee90a7332df86fc56bc8fb15db37) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Allow docs.rizom.ai to run on Rover by making the docs capability opt-in on Rover, letting hosted user config render additional `add:` capabilities, and installing selected `siteOverride.package@version` refs into hash-tagged rover-pilot fleet images.

### Patch Changes

- [`fcab30b`](https://github.com/rizom-ai/brains/commit/fcab30b062c076b3203f8883ee03babf9cf3d25f) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add per-user custom-domain TLS and DNS deploy support for hosted Rover pilot registries.

## 0.2.0-alpha.141

## 0.2.0-alpha.140

### Patch Changes

- [`f30d603`](https://github.com/rizom-ai/brains/commit/f30d603ef2384df63381227754f8178ef6b88a06) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Tech-debt sweep: dashboard CSS extracted to a real stylesheet; deploy scaffolding forks (push-target, run-subprocess, push-secrets, ssh-key-bootstrap) consolidated into @brains/deploy-support with drift-guard tests; atproto-contracts split into modules with the @brains/plugins dependency removed; hackmd, notion, plugin-examples, and mcp-bridge plugins deleted (zero consumers).

## 0.2.0-alpha.139

## 0.2.0-alpha.138

## 0.2.0-alpha.137

## 0.2.0-alpha.136

## 0.2.0-alpha.135

### Patch Changes

- [`cadc0a6`](https://github.com/rizom-ai/brains/commit/cadc0a661ea7b6704a6b823b596155acf5516874) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add a Rover onboarding service plugin that owns bundled onboarding playbooks and registers the first web-chat starter through the playbooks runtime. Playbooks now accepts runtime lifecycle starter registrations, and Rover/ops opt into onboarding through the new plugin config instead of the generic trigger flag.

## 0.2.0-alpha.134

## 0.2.0-alpha.133

## 0.2.0-alpha.132

## 0.2.0-alpha.131

## 0.2.0-alpha.130

## 0.2.0-alpha.129

### Patch Changes

- [`23b84d7`](https://github.com/rizom-ai/brains/commit/23b84d790412efb428a76d8124ea67f4d52a37fc) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Allow rover-pilot users to opt into the Rover onboarding playbook starter with `playbooks.onboarding: true`, rendering the corresponding `playbooks.triggers.first-anchor-web-chat` brain config.

## 0.2.0-alpha.128

## 0.2.0-alpha.127

## 0.2.0-alpha.126

## 0.2.0-alpha.125

## 0.2.0-alpha.124

## 0.2.0-alpha.123

## 0.2.0-alpha.122

## 0.2.0-alpha.121

## 0.2.0-alpha.120

### Patch Changes

- [`3b00ca4`](https://github.com/rizom-ai/brains/commit/3b00ca47d33469b6032bf73f603f2fc8e88f61f7) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Web-chat-first onboarding. The welcome email now sends users to {{origin}}/chat and frames Rover with the guide's own language; the user onboarding guide is rewritten around the user journey (element inventory, capture → ask back → shape loop, agent network as the loop's second payoff, pilot Discord server for questions and feedback); the operator checklist verifies the chat surface for all presets and treats Discord as a per-cohort extra.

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

### Patch Changes

- [`057b63b`](https://github.com/rizom-ai/brains/commit/057b63be6f8fdd65611f85049b09705e7ac725d2) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Merge existing encrypted per-user secrets during `brains-ops secrets:encrypt` so adding a new secret no longer requires re-entering unchanged secret values such as an existing Discord bot token.

## 0.2.0-alpha.109

### Patch Changes

- [`b2c3550`](https://github.com/rizom-ai/brains/commit/b2c355029c06de6368e70d1832be39c084a276a7) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Release ATProto smoke credential wiring after the previous alpha version bump: Rover reads the app password from `ATPROTO_APP_PASSWORD`, rover-pilot user config owns the public ATProto identifier, and ops encrypts/deploys only the per-user ATProto app password.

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

### Patch Changes

- [`5aa339d`](https://github.com/rizom-ai/brains/commit/5aa339d7da43876e0e641567fbf1414387ad440c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Make first-passkey setup emails configurable with product-specific onboarding copy, render Rover pilot onboarding copy in generated configs, and update the pilot user guide for the current passkey/OAuth core flow.

## 0.2.0-alpha.77

### Patch Changes

- [`31601f2`](https://github.com/rizom-ai/brains/commit/31601f2a6b669c4cc9a8660811e34e15f5257150) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `verify-user`: parse `/health` response with Zod instead of a cast, collect per-check failures so an early failure doesn't hide later ones, and report passed and failed checks together. Drop the misleading "content repo" claim from the docs.

## 0.2.0-alpha.76

### Patch Changes

- [`fe7c610`](https://github.com/rizom-ai/brains/commit/fe7c6101ec5a4ac21966788128ee0d9f3f7fde5c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add `brains-ops verify-user <repo> <handle>` to check deployed Rover health, unauthenticated MCP auth gating, and default-preset browser/CMS routes during canary verification.

## 0.2.0-alpha.75

### Patch Changes

- [#6](https://github.com/rizom-ai/brains/pull/6) [`60b5632`](https://github.com/rizom-ai/brains/commit/60b5632ee9d98a95e577d3a9574fd67b87d99b4c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add a manual `brain_version` input to the generated rover-pilot Build workflow so operators can build smoke or cohort override runtime versions without changing `pilot.yaml`.

## 0.2.0-alpha.74

## 0.2.0-alpha.73

## 0.2.0-alpha.72

### Minor Changes

- [`e7e4205`](https://github.com/rizom-ai/brains/commit/e7e4205282726e6c092841bc4a4c9a6b9d35efdf) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Auth-service can now request passkey setup emails via the notifications router, with persistent dedupe keyed to the active setup token (SHA-256 hashed at rest, 0o600). Rover bundles the setup email delivery plugins by default, and brains-ops renders `setup.delivery: email` configuration for pilot users — including the required `SETUP_EMAIL_API_KEY` and `SETUP_EMAIL_FROM` GitHub Secrets.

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

### Patch Changes

- [`697394f`](https://github.com/rizom-ai/brains/commit/697394f96cf828eca5512cc06c2386b829276212) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Upgrade generated publish-image Docker actions to Node.js 24-compatible major versions.

## 0.2.0-alpha.61

### Patch Changes

- [`4a65833`](https://github.com/rizom-ai/brains/commit/4a65833f1d6380d4348bfdd547e7714c33a41621) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Upgrade generated deploy workflow checkout action to avoid Node.js 20 action runtime warnings.

## 0.2.0-alpha.60

## 0.2.0-alpha.59

## 0.2.0-alpha.58

## 0.2.0-alpha.57

## 0.2.0-alpha.56

## 0.2.0-alpha.55

### Patch Changes

- [`5f4b816`](https://github.com/rizom-ai/brains/commit/5f4b8168d39b45eeb58840a9503c42cea97ad44c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add the embedded Brain OAuth/passkey provider for MCP HTTP and operator sessions.

  Rover now includes `auth-service` by default, serves OAuth discovery/JWKS/protected-resource metadata, supports dynamic client registration and PKCE authorization-code flow, persists signing keys/clients/codes/sessions/passkeys/refresh tokens under runtime auth storage, and lets OAuth-capable MCP clients authenticate through browser/passkey login with the `mcp` scope.

  `MCP_AUTH_TOKEN` remains available as a deprecated static fallback. The CLI adds `brain auth reset-passkeys --yes` for local break-glass passkey recovery, onboarding docs now cover first-run `/setup`, and generated deploy templates persist `/app/data` so `./data/auth` survives redeploys outside `brain-data`.

## 0.2.0-alpha.54

## 0.2.0-alpha.53

## 0.2.0-alpha.52

### Patch Changes

- [`d8649c3`](https://github.com/rizom-ai/brains/commit/d8649c327ee659fada1bcd33e02af8e5d9916148) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Move the `@rizom/ops` packed-tarball smoke test out of per-commit CI into the Release workflow's pre-publish step. The test (build + npm pack + bun add + multiple CLI subprocess invocations) was hitting the 20s default timeout on congested runners and blocking unrelated changes from publishing. It now runs only when `RUN_SMOKE_TESTS=1` is set, gated to the actual publish step where its end-to-end "the published artifact works for external consumers" guarantee is most valuable.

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

### Patch Changes

- [`d0970f6`](https://github.com/rizom-ai/brains/commit/d0970f692e232d12698ffef4e2aca1338205a013) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Fix published deploy scaffolding so both CLIs generate deploy files from the shared template source instead of stale package-local copies.

  This keeps standalone and rover-pilot scaffolds aligned with the shared deploy templates, including the persistent runtime mounts for `/data`, `/config`, and `/app/dist`.

## 0.2.0-alpha.36

## 0.2.0-alpha.35

## 0.2.0-alpha.34

## 0.2.0-alpha.33

## 0.2.0-alpha.32

### Patch Changes

- [`4b5c628`](https://github.com/rizom-ai/brains/commit/4b5c6288c766b2c0acd77bbb96ac2556fe82f619) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Fix the rover-pilot deploy scaffold so deploys can run after Reconcile-generated config commits. The generated Deploy workflow now listens for successful Reconcile runs on `main`, the generated handle resolver supports `workflow_run` events, and rerunning `brains-ops init` upgrades older pilot repos that still have the stale pre-fix workflow and resolver templates.

## 0.2.0-alpha.31

## 0.2.0-alpha.30

## 0.2.0-alpha.29

### Patch Changes

- [`700994f`](https://github.com/rizom-ai/brains/commit/700994f91babcb4d1d7e4f137689ef333e5c80c3) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Improve CMS defaults and rover-pilot onboarding guidance.
  - fix `@brains/admin` `/cms` bootstrapping so Sveltia uses the inline config instead of failing to fetch a missing config file
  - make the base entity default to `Note` / `Notes` in `@brains/cms-config` when no explicit display override is provided
  - update the published `@rizom/ops` rover-pilot onboarding docs to frame Discord, Dashboard, and CMS as the default experience, with Git, Obsidian, and MCP as optional workflows

## 0.2.0-alpha.28

### Patch Changes

- [`9bc790c`](https://github.com/rizom-ai/brains/commit/9bc790c3063196c06e628c85c7cfc0000bef5f95) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Update `brains-ops secrets:encrypt` to prefer `users/<handle>.secrets.yaml`, auto-create that plaintext per-user secrets file when required values are missing, and keep environment-variable fallback for compatibility.

## 0.2.0-alpha.27

## 0.2.0-alpha.26

### Patch Changes

- [`48a0ff8`](https://github.com/rizom-ai/brains/commit/48a0ff8d9092898fdf1d476af829598eb9fa3129) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Fix the rover-pilot generated deploy and reconcile workflows so generated config commits rebase onto the latest branch tip before pushing, and let `brains-ops init` reconcile the older direct-push workflow shape on rerun.

## 0.2.0-alpha.25

### Patch Changes

- [`c6ec96d`](https://github.com/rizom-ai/brains/commit/c6ec96d98ceee54acfb7c5ac5f1141d011b78286) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Broaden rover-pilot deploy Dockerfile reconciliation so `brains-ops init` upgrades older Caddy-based Dockerfiles even when packaged runtime formatting drift would otherwise prevent an exact legacy-content match.

## 0.2.0-alpha.24

## 0.2.0-alpha.23

## 0.2.0-alpha.22

## 0.2.0-alpha.21

## 0.2.0-alpha.20

### Patch Changes

- [`628c908`](https://github.com/rizom-ai/brains/commit/628c90859ec4b6f906d1c30cedd0da33829bd477) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Converge the in-repo runtime and deploy path on the shared-host model: local app `src/site.ts` / `src/theme.css` conventions now resolve consistently in the monorepo runner, in-repo apps use the workspace `@rizom/brain`, and the legacy dedicated preview server on port `4321` is removed so preview stays on the shared HTTP host.

## 0.2.0-alpha.19

### Patch Changes

- [`39774de`](https://github.com/rizom-ai/brains/commit/39774def181d2f5d3eaaa1ee26e087c0e8a873d1) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Fix deploy Caddy templates to match preview hosts reliably using a Host header regex that supports both `preview.<domain>` and `*-preview.*` host shapes.

  Also remove the root-to-agent-card redirect from the generic site deploy templates so deployed site homepages continue serving the site root instead of redirecting to A2A discovery.

  Add regression coverage for the generated Caddy templates in both the brain CLI and ops scaffolds.

## 0.2.0-alpha.18

## 0.2.0-alpha.17

## 0.2.0-alpha.16

### Patch Changes

- [`db41123`](https://github.com/rizom-ai/brains/commit/db411235976b9896cb0b77bd09f218714acefa3c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Align preview domain routing across deploy paths.
  - Derive preview URLs consistently from the configured brain domain
  - Support both `preview.<domain>` and `*-preview.*` preview host shapes in deploy Caddy templates
  - Add regression coverage for preview URL derivation and preview host routing

## 0.2.0-alpha.15

## 0.2.0-alpha.14

### Patch Changes

- [`44b03e3`](https://github.com/rizom-ai/brains/commit/44b03e3e560fb17b97b9cf7178c0e2084b9d818e) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Restore `brains-ops secrets:push <repo>` as a shared GitHub Actions secret sync command so operators can push repo-wide pilot secrets like `GIT_SYNC_TOKEN` and `MCP_AUTH_TOKEN` from local env files without hand-written `gh secret set` calls.

## 0.2.0-alpha.13

### Patch Changes

- [`5798b3b`](https://github.com/rizom-ai/brains/commit/5798b3bc70be7475a4fad26c4dab0323d602077b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Replace rover-pilot's per-user GitHub secret push flow with age-encrypted checked-in user secret files, add `brains-ops age-key:bootstrap` and `brains-ops secrets:encrypt`, and update the published deploy scaffold to decrypt per-user overrides while falling back to shared pilot secret selectors.

## 0.2.0-alpha.12

### Patch Changes

- [`30cce87`](https://github.com/rizom-ai/brains/commit/30cce876daba182fdf1063506d4662692873d5fe) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Seed a per-user `anchor-profile` into new Rover content repos and sync generated content seeds through the pilot deploy workflow.

## 0.2.0-alpha.11

### Patch Changes

- [`cf353fd`](https://github.com/rizom-ai/brains/commit/cf353fd41279a1ab59ab5ecd07dee9b1bcfd98dc) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Restore an explicit Caddy redirect from `/` to `/.well-known/agent-card.json` so core-only deployments never return a bare 502 on the root path.

## 0.2.0-alpha.10

### Patch Changes

- [`afd89a0`](https://github.com/rizom-ai/brains/commit/afd89a011595edccab23ed761dda92517ee9d806) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Fix the generated rover-pilot deploy workflow so its final generated-config commit can push successfully from GitHub Actions checkout state.

## 0.2.0-alpha.9

### Patch Changes

- [`676b2c1`](https://github.com/rizom-ai/brains/commit/676b2c15d4a696b400783ad5c46325c7990d9154) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Fix deployed smoke routing so the container healthcheck goes through Caddy, core-only root requests no longer fail when no site webserver is running, and GET `/a2a` returns a helpful non-404 response.

## 0.2.0-alpha.8

### Patch Changes

- [`ddf17de`](https://github.com/rizom-ai/brains/commit/ddf17def0015d19da2647ca42417c93b7c80fe4e) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Sync the shared Kamal deploy template into both published packages so deployed scaffolds use the same package-local runtime copy after install, and align the rover-pilot scaffold with preview host routing.

## 0.2.0-alpha.7

### Patch Changes

- [`b7eb35c`](https://github.com/rizom-ai/brains/commit/b7eb35cee36e1bb1742dcf99af0510f490e5a5cb) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Fix published deploy scaffolds to use package-local deploy templates and sync shared Docker/Caddy sources into both published packages at build time.

## 0.2.0-alpha.6

### Patch Changes

- [`a9c2fbd`](https://github.com/rizom-ai/brains/commit/a9c2fbd4baba6a45a08580177ca8d62fe7875179) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Make `brains-ops render` fill rover-pilot status columns from built-in live probes for DNS, `/health`, and unauthenticated `/mcp` reachability.

## 0.2.0-alpha.5

## 0.2.0-alpha.4

### Patch Changes

- [`6067211`](https://github.com/rizom-ai/brains/commit/60672115d53b6c53b0ed04b2517f2252a80c9d27) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add private `brains-ops ssh-key:bootstrap` and `brains-ops cert:bootstrap` commands for rover-pilot operator bootstrap, and share the Origin CA helper boundary used by `@rizom/brain`.

## 0.2.0-alpha.3

## 0.2.0-alpha.2

### Patch Changes

- [`335dd77`](https://github.com/rizom-ai/brains/commit/335dd770538c84f289c96ea4cf33f218b214bcb4) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add `brains-ops secrets:push <repo> <handle>` for pilot GitHub secret delivery, reusing the CLI-style local env and file-backed secret resolution contract.

## 0.2.0-alpha.1

### Patch Changes

- [`8e39eb7`](https://github.com/rizom-ai/brains/commit/8e39eb78a6927246326262a5ebf1628f8b14e546) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Republish the fixed public package set on the corrected 0.2.x alpha line so installed `@rizom/ops` and `@rizom/ops/deploy` match the repaired artifact.

## 1.0.1-alpha.17

### Patch Changes

- [`9040ba0`](https://github.com/rizom-ai/brains/commit/9040ba04d1c0604314d6138bb292231347387464) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Fix the published `@rizom/ops` package so the installed CLI can scaffold deploy helpers without monorepo-only imports, and the `@rizom/ops/deploy` export resolves correctly from npm.

## 0.2.0-alpha.0

### Minor Changes

- [`e5320f3`](https://github.com/rizom-ai/brains/commit/e5320f3fc5db5147b31c1748af9842ada8c5ae8d) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Make `@brains/ops` publishable and update the `brains-ops init` scaffold to install and invoke the published package from `rover-pilot` workflows instead of checking out the `brains` monorepo at runtime.
