---
"@rizom/ops": patch
---

`brains-ops secrets:encrypt` no longer gives one user's brain another user's Discord bot or AT Protocol password. It preferred `DISCORD_BOT_TOKEN`, `DISCORD_PUBLIC_KEY`, `DISCORD_APPLICATION_ID` and `ATPROTO_APP_PASSWORD` in the operator's environment or `.env.local` over what the user's encrypted file already held. With one user's values still there, adding a key for another user replaced theirs, and two brains answered as one bot.

These four now come only from `users/<handle>.secrets.yaml` or the user's encrypted file. If you kept them in `.env.local`, put them in that user's file when you add or change one; the command names any it found in your environment and did not use. `user:add --discord` lists all three Discord values in the file it makes. To check a fleet, compare the Discord application each brain signs in as: if two are the same, stage the right values for one of them and encrypt again.
