# Matrix Server Plugin

`@brains/matrix-server` gives a brain its own Matrix homeserver at its domain. The plugin and the `matrix` bundle front a Tuwunel homeserver with forwarding, the well-known documents, the `@_brain` bot and the `matrix-homeserver` client, and keep a room for each trusted peer, opened and closed by `a2a:peer-trust-changed`.

## How it fits together

- **Sign-in.** auth-service is an OpenID Connect provider with a fixed `preferred_username` per person, so a person signs in to the homeserver with their brain account and passkey. A provisioned OAuth client can declare the identity its sign-ins prove, which the brain records as a verified claim.
- **Chat.** `@brains/chat` talks Matrix through `@beeper/chat-adapter-matrix` 0.2.0, held there by the lockfile and a version-keyed patch (`patches/README.md`) that adds `isDM`, records direct invites in `m.direct` and adds an `inviteAutoJoin.accept` hook. The `matrix` channel delivers straight to the homeserver.
- **Delivery in encrypted rooms.** Notifications, invitations and link messages go out encrypted there or not at all. The job worker asks the web process, which holds the bot's crypto, for the encrypted form over `matrix:encrypt`, and sends it from the bot's fixed delivery device, so a retry never posts twice. While that encryption is still starting, delivery throws and the job tries again. It is refused with `matrix:recipient-no-device` when the recipient has no Matrix device yet, since nobody could ever read the message, and with `matrix:encrypted-room` when the brain holds no keys. Rooms delivery opens itself are encrypted when the bot is; without held keys, unencrypted rooms work as before.
- **Provisioning.** The brain writes the homeserver's configuration and secrets into the directory they share, and the chat interface asks for the bot's password over `matrix:bot-credentials`. The deploy runs Tuwunel as a Kamal accessory when `brain.yaml`'s bundles include `matrix`, restarts it when the brain writes a new configuration, and takes an online backup of it before each deploy.
- **Held keys.** The brain holds each person's Matrix recovery key and its bot's, sealed in runtime state by the shell, with a key it derives from `BRAIN_ENCRYPTION_KEY`. Without that secret it holds no keys: the bot chats without encryption and people set up their own keys in their Matrix app.
- **Own account.** Each person's Matrix section of their Account in Studio shows their account, a new device waiting for approval and the accounts they linked. The account on a brain they sign in through comes along by itself: auth-service announces it on `auth:identity-linked`, the bot invites it to the rooms they share, and it goes only with that brain. The one-time link is for accounts elsewhere. Their agent reads the same with `matrix-server_account` and approves or declines a device or unlinks an account with `matrix-server_act`, asking first where Studio does. The recovery key and linking an account stay in Studio.
- **Names.** The bot shows under the brain's own name and follows a change of it. New accounts get the person's name alone: the homeserver's default of adding 💕 to every name is turned off, and the brain takes it off names the homeserver assigned earlier, for people whose keys it holds. A name someone chose is never touched.
- **Locally.** The `matrix` test app runs it all beside a local homeserver from `scripts/local-homeserver.ts`.

Verified against Tuwunel 2.0.0, from an empty directory, and live on smoke and rizom-team: federation between them and their shared rooms, a peer brain's bot answering only when it mentions this brain, and passkey sign-in from a Matrix client.

## Risks

- **Federation is open by default.** Server ACLs restrict brain-created rooms only. Rooms that people create themselves federate with any server, as on any Matrix homeserver.
- **A young adapter.** 0.2.0 has a single maintainer organization, and the brain carries a patch for it. An upgrade must rebase or drop the patch and keep the direct-message tests and a live direct message passing.
- **The Chat SDK core is held at 4.41.1.** A root override keeps the Matrix adapter's looser range from lifting `chat` past the other adapters. Upgrading the Chat SDK means moving the override with them.
- **A lost configuration file orphans the bot.** The secrets live only in `tuwunel.toml`; if it is deleted while the database stays, the brain writes new secrets and the bot can no longer log in to its existing account. The predeploy backup and the homeserver's own backup keep them together.
