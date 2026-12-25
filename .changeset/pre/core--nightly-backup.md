---
"@rizom/brain": minor
"@rizom/ops": minor
---

`deploy/scripts/install-nightly-backup.ts` installs a nightly job on a server with a live backup volume: it captures the running brain, stores the encrypted recovery point in your S3 bucket and retries a failed upload. You run it by hand; no existing server changes.
