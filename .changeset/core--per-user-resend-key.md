---
"@rizom/brain": patch
"@rizom/ops": patch
---

A brain's Resend newsletter key now reaches the deployed brain. The deploy config passes `RESEND_API_KEY` to the container, and a fleet keeps it per user: `resendApiKey` in `users/<handle>.secrets.yaml` is encrypted with the user's other secrets and set at deploy time. `secrets:encrypt` takes it only from that file or the existing encrypted secrets, never from the operator's own `RESEND_API_KEY`. `brains-ops upgrade` adds the key to fleet files generated before it existed, including an `.env.schema` that never had an optional block.
