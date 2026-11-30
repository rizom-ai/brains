---
"@rizom/brain": patch
"@rizom/ops": patch
---

The mail settings are named for what they carry: `MAIL_TO`, `MAIL_API_KEY` and `MAIL_FROM` replace `SETUP_EMAIL_TO`, `SETUP_EMAIL_API_KEY` and `SETUP_EMAIL_FROM`. `brain init`, the deploy files and the fleet templates use the new names. Until 0.3.0 a brain reads each under either name, so an existing `.env` or `brain.yaml` keeps working, and a brain started with only a former name set says so once. A regenerated `.env.schema` asks for the new names.
