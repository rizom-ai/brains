# Onboarding Checklist

1. Run `bun install` so the repo uses its pinned `@rizom/ops` version.
2. Run `bunx brains-ops age-key:bootstrap <repo> --push-to gh`.
3. Fill in `pilot.yaml`.
   - set `githubOrg` to your GitHub organization
   - set `domainSuffix` to your own domain with a dot in front: `.example.com` gives each user `<handle>.example.com`. Wherever these docs say `example.com`, read your own domain. Use the Cloudflare zone's own name: its free certificate covers `<handle>.example.com`, but not `<handle>.brains.example.com`
   - keep `brainVersion`: `init` wrote the Brain version released together with your `@rizom/ops`. A fleet upgrade changes it later
   - confirm shared selectors for `openaiApiKey`, `gitSyncToken`, and `contentRepoAdminToken`
   - use different tokens for `contentRepoAdminToken` and `gitSyncToken`: admin creates/checks content repos; sync is used by runtime directory-sync
   - confirm `agePublicKey`
4. Run `bunx brains-ops user:add <repo> <handle> --cohort <cohort>`.
   - Web chat is the primary interface; it needs no per-user setup beyond the passkey.
   - The default scaffold writes `discord.enabled: false` and does not add `discordBotToken` to the per-user secrets template.
   - To enable Discord, add `--discord`. If the user should be an anchor on Discord, also add `--anchor-id <discord-user-id>`; `--anchor-id` alone still enables Discord for compatibility.
   - The command creates `users/<handle>.yaml`, `users/<handle>.secrets.yaml`, and the cohort membership without duplicating existing entries.
   - The user has no content repo (`contentRepoOverride: false`): the brain keeps its content history on its own server. Set up its off-server backup before real use. To give the user a repo named after the handle instead, remove that line before the first deploy.
5. Edit the generated user file if the anchor profile needs richer metadata.
   - Set `setup.delivery: email` and `setup.email` so the user gets the passkey setup email — this is the default onboarding path.
   - For ATProto publishing, add `atproto.identifier` to the user file; put only `atprotoAppPassword` in the per-user secrets file.
   - For a Resend newsletter, put `resendApiKey` in the per-user secrets file and the provider config in the user file (see the operator playbook's Resend newsletter checklist).
   - Ensure `MAIL_API_KEY` and `MAIL_FROM` exist as GitHub Secrets before deploying any email-setup user.
6. Run `bunx brains-ops render <repo>`.
7. Run `bunx brains-ops ssh-key:bootstrap <repo> --push-to gh`.
8. Run `bunx brains-ops cert:bootstrap <repo> --push-to gh`.
9. Put the user's own credentials in `users/<handle>.secrets.yaml`, which Git ignores. Keep the operator's locally (`.env.local`, file-backed env vars, or equivalent local inputs), including `CONTENT_REPO_ADMIN_TOKEN` for onboarding.
10. Run `bunx brains-ops secrets:encrypt <repo> <handle>`.
11. Commit and push `users/<handle>.secrets.yaml.age`.
12. Run `bunx brains-ops onboard <repo> <handle>`.
13. Verify the deployed canonical contract:
    - `https://<handle>.example.com/health/operate` returns `200`
    - `https://<handle>.example.com/chat` loads the web chat and accepts passkey sign-in
    - unauthenticated `POST https://<handle>.example.com/mcp` returns the expected auth failure
    - an off-server backup is stored, or the user's content repo exists and runtime sync is healthy
    - background jobs are not repeatedly failing, except for expected missing optional integrations
    - when `site` is selected, the browser/Studio surfaces load and the initial app-managed site build completes
14. For fleet upgrades, edit `pilot.yaml.brainVersion` and push once; CI rebuilds the required default/site image tags, refreshes generated user env files, and redeploys affected users. Every external site and theme package keeps its own required exact version pin and never follows the brain version implicitly.
15. Confirm the user received the setup email, registered their passkey, and can sign in to web chat at `https://<handle>.example.com/chat`. That completes the default onboarding; everything below is per-cohort extras.
16. Hand over the browser surfaces:
    - Chat (primary): `https://<handle>.example.com/chat`
    - Dashboard: `https://<handle>.example.com/`
    - Studio: `https://<handle>.example.com/studio`, plus GitHub token guidance if Studio editing is part of their cohort
17. For Discord-enabled cohorts, hand the Discord setup details to the user as a secondary chat surface.
18. If they need direct client access (MCP), use OAuth/passkey-capable clients where possible.
19. If you are also giving them a content repo workflow, describe it as optional and frame git/Obsidian as an advanced file-based path, not the default.
20. Send `docs/user-onboarding.md` to the user as the pilot handoff guide.
