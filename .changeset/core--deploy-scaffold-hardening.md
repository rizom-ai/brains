---
"@rizom/brain": patch
"@rizom/ops": patch
"@brains/deploy-support": patch
---

A deploy secret that contains a single quote now reaches the brain unchanged. Before, the standalone Deploy workflow wrote it into `.kamal/secrets` with an escape that changed nothing, and the fleet's writer used shell quoting that Kamal's parser does not read, so the brain got a different value; a value with a quote and `$(...)` even ran that command on the runner. Both workflows now run the same writer, `deploy/scripts/write-kamal-secrets.ts`, which writes every value so Kamal reads it back exactly: quotes, `$`, backslashes, `#`, spaces, `=` and line breaks included, so PEM values stay multi-line. A value with a carriage return that is not part of a CRLF line break stops the deploy, because no `.kamal/secrets` line can carry it. An existing standalone brain gets the new workflow step from `brain init . --deploy --regen`.
