---
"@rizom/brain": patch
"@rizom/ops": patch
"@brains/deploy-support": patch
---

A deploy secret that contains a single quote now reaches the brain unchanged. Before, the standalone Deploy workflow wrote it into `.kamal/secrets` with an escape that changed nothing, and the fleet's writer used shell quoting that Kamal's parser does not read, so the brain got a different value; a value with a quote and `$(...)` even ran that command on the runner. Both workflows now run the same writer, `deploy/scripts/write-kamal-secrets.ts`, which writes every value so Kamal reads it back exactly: quotes, `$`, backslashes, `#`, spaces, `=` and line breaks included, so PEM values stay multi-line. A value with a carriage return that is not part of a CRLF line break stops the deploy, because no `.kamal/secrets` line can carry it. An existing standalone brain gets the new workflow step from `brain init . --deploy --regen`.

A standalone brain's image now installs exactly what the committed `bun.lock` pins, as the Deploy job does, instead of resolving its dependencies afresh on every build. A build without `bun.lock` stops with "bun.lock is missing: run bun install and commit bun.lock", and one whose lockfile no longer matches `package.json` stops too. `brain init --deploy` now writes a `.dockerignore`, so the checkout's `.git`, `.env` files, `.kamal/secrets`, `node_modules`, local data and the origin certificate files no longer end up in the image pushed to GHCR. Running `brain init . --deploy` in an existing instance adds the `.dockerignore` and updates an unchanged generated `deploy/Dockerfile`.

A hung deploy no longer holds a GitHub runner for six hours. Every job of the generated Deploy (40 minutes) and Provision (15 minutes) workflows, and of the fleet's Deploy workflow, now has a time limit. The predeploy backup's SSH session stops after 20 minutes, which `PREDEPLOY_BACKUP_TIMEOUT_SECONDS` can raise, and the backup refuses a runtime that does not answer its readiness check within 15 seconds.

`brain init --deploy` now refuses a brain that starts no HTTP listener, such as the `headless` recipe or an existing `brain.yaml` with only `core`, and says why: such a brain serves MCP over stdio and exits when stdin closes, so its container would restart forever and never pass `/health/ready`. The message points to the `personal`, `professional` and `team` recipes or the `web` bundle. The other recipes deploy as before.
