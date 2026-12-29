# @brains/chat

Multi-platform Chat SDK interface for Brains.

## Status

The chat transport for every brain, replacing the standalone `@brains/discord` interface. Discord is fully supported; Slack support covers a single workspace; Matrix connects the brain's bot to a homeserver (`MATRIX_BASE_URL`, `MATRIX_USER_ID`, `MATRIX_PASSWORD`; see [Interface Setup](../../docs/interface-setup.md#matrix-adapter)). The adapters can be configured independently or enabled together in one interface instance.

## Discord configuration

The Chat SDK Discord adapter requires an existing Discord application/bot. It does **not** create bots for you.

Required credentials:

- `DISCORD_BOT_TOKEN`
- `DISCORD_PUBLIC_KEY`
- `DISCORD_APPLICATION_ID`

The package default-exports a declarative interface definition, which the canonical brain composes under the plugin id `chat` and configures from the environment with `chatConfigFromEnv`. Written by hand, that configuration is:

```ts
(env) => ({
  adapters: {
    discord:
      env["DISCORD_BOT_TOKEN"] &&
      env["DISCORD_PUBLIC_KEY"] &&
      env["DISCORD_APPLICATION_ID"]
        ? {
            botToken: env["DISCORD_BOT_TOKEN"],
            publicKey: env["DISCORD_PUBLIC_KEY"],
            applicationId: env["DISCORD_APPLICATION_ID"],
          }
        : undefined,
  },
});
```

Example `brain.yaml` config:

```yaml
plugins:
  chat:
    adapters:
      discord:
        requireMention: true
        allowDMs: true
        useThreads: true
        captureUrls: true
```

## Slack configuration

Slack supports a single workspace in either webhook or Socket Mode. Create the app from [`slack-app-manifest.yaml`](./slack-app-manifest.yaml), which declares the supported events and scopes, including `files:read` for incoming uploads and `files:write` for native generated-artifact delivery.

For local testing, authorize/install the app in the test workspace, then create an app-level `xapp-...` token with `connections:write`. The manifest enables Socket Mode.

The dedicated Rover trial validates credentials and starts with one command:

```bash
export SLACK_BOT_TOKEN='xoxb-...'
export SLACK_APP_TOKEN='xapp-...'
export OPENAI_API_KEY='...'
export GIT_SYNC_TOKEN='...'

cd brains/rover
bun start:slack
```

The preflight calls `auth.test`, validates Socket Mode, and probes file, conversation, and user access without printing tokens or socket URLs. Workspace authorization, app installation, and app-token creation remain one-time Slack-approved steps. Reapply the manifest after updates so Socket Mode interactivity remains enabled for native confirmation cards.

The dedicated test app configuration is:

```yaml
plugins:
  chat:
    adapters:
      slack:
        mode: socket
        botToken: ${SLACK_BOT_TOKEN}
        appToken: ${SLACK_APP_TOKEN}
        requireMention: true
        allowDMs: true
        allowedChannels: []
```

Socket Mode processes events directly and does not require a signing secret, public URL, or webhook tunnel.

For a publicly reachable webhook deployment, configure:

```yaml
plugins:
  chat:
    adapters:
      slack:
        mode: webhook
        botToken: ${SLACK_BOT_TOKEN}
        signingSecret: ${SLACK_SIGNING_SECRET}
        requireMention: true
        allowDMs: true
        allowedChannels: []
```

Point Slack event subscriptions at:

```text
POST /api/webhooks/chat/slack
```

Subscribe to `app_mention`, `message.channels`, `message.groups`, `message.im`, and `message.mpim`. Webhook Mode verifies Slack signatures and rejects stale or invalid requests. In Socket Mode, enable the same events but leave their Request URL unset.

Permission rules remain platform-scoped and can coexist:

```yaml
permissions:
  rules:
    - pattern: "discord:*"
      level: trusted
    - pattern: "slack:*"
      level: trusted
```

When a brain model adopts this package, add `"chat"` to `evalDisable` so live chat sockets/webhooks do not start during evaluation runs.

## Platform permission guidance

A speaker an Admin has attached to a person resolves through auth-service first: a Discord user ID under the `discord` channel type and a Slack member ID under `slack`. A resolved binding applies that person's role and can raise or lower what a rule grants; a revoked or suspended binding drops the speaker to public. Only unbound speakers fall through to permission rules.

Use `discord:*` and `slack:*` permission rules for their respective adapters. Operator-grade deployments should prefer:

- `requireMention: true` so ordinary channel chatter is not routed as commands.
- `allowedChannels` for production channels where the bot may respond or capture URLs.
- `teamChannels` for the channels only the team can read; the brain keeps to public content in the others.
- `allowDMs: false` unless direct operator DMs are intentionally supported.
- `trusted` or `admin` only for users/channels that may upload source files or resolve prior upload context.

### Shared places

`src/place-level.ts` reads who can read along, anew for every answer, and passes it to the agent as the turn's `audience`. The agent answers with the lower of the asker's level and the place's; the coordinator applies the same level to files, cards and later job results, and holds an answer back when more people can read along by the time it is ready.

A job keeps who could read the answer of the turn that started it (`readers` in its metadata) and who asked. Its progress, result and file are posted only while the thread is open to no more people than that. Otherwise, or when the job does not say, as one queued by an earlier version, the thread hears only that the job ended and that whoever asked can ask for the result.

- **Discord and Slack:** `teamChannels` lists the channels only the team can read. Unset, the brain's `spaces` count as the team's. Every other channel, and a Slack group message, is public.
- **Matrix:** the room's members decide, invited ones included, read from the homeserver each time. When that fails, the room is public. `src/matrix-history.ts` sets a private room's history to begin at the invitation, on joining, at start and before each answer, where the bot's power level allows it: with `shared` history, Matrix apps pass earlier keys on to whoever is invited.
- **Direct messages** keep the asker's own level. On Matrix that means exactly the bot and one person, whatever the room is marked as; the same count decides whether a message needs a mention.

See [what the brain shows in a shared place](../../docs/interface-setup.md#what-the-brain-shows-in-a-shared-place).

Public agent turns require [available public spending credit](../../docs/interface-setup.md#switching-guest-chat-on), including DMs, suggested prompts, paid follow-ups and background link capture. The shared ledger reserves $0.05 and counts the full reservation when the agent reports no measured cost. Owners and granted roles bypass this check.

Upload handling is permission-gated before download: public users' Discord, Slack or Matrix attachments are not fetched or passed to the agent. Confirmation safety is enforced by the agent permission layer and explicit approval-id selection when multiple approvals are pending.

## Stored uploads

Discord, Slack and Matrix source uploads are kept in the runtime's shared upload store (`upload`), with unguessable `upload-<uuid>` refs, as web chat's are. Chat serves no upload route of its own. Guardrails:

- only trusted/admin platform users can create reusable upload refs;
- public users cannot cause attachments to be fetched or reused;
- refs are random UUIDs and runtime uploads are pruned by the shared upload registry.

On Matrix, a file is downloaded from the bot's own homeserver with the bot's session, never from an address in the message: only an `mxc://` address names a file. The download stops at the upload limit. In an encrypted room the file is checked against the hash in its message, then decrypted with the key there. A file that fails either check is reported as one that could not be read. When a message has a caption, the caption is the text and the file keeps its own name; a message that is only a file has no text. Generated files are sent as native Matrix files, and to an encrypted room only encrypted: if the bot cannot tell yet whether a room is encrypted, sending fails.

The per-platform upload stores chat kept before it wrote the shared one (`discord-chat`, `slack-chat`) are retired: chat deletes their `uploads` directories at startup, and their old URLs (`/api/webhooks/chat/discord/uploads`, `/api/webhooks/chat/slack/uploads`) answer 404.

Generated image/PDF artifact cards are posted as native Discord files for trusted/admin users when the card can be resolved to a stored `image` or `document` entity visible to that permission level. Link summaries remain as the only fallback; this package does not add signed or Discord-authenticated artifact routes. When the resolved artifact exists but is out of the caller's visibility scope, its link and metadata are suppressed so fallback links never expose protected artifacts. Public users do not receive native protected artifact files or fallback links to shared/restricted generated artifacts.

## Current test coverage

Slack's initial slice covers:

- Slack-only, Discord-only, combined, and unconfigured adapter wiring;
- webhook verification/delegation and unconfigured-route rejection;
- abortable Socket Mode lifecycle, webhook suppression, and coexistence with the Discord gateway;
- app mentions, DMs, allowed-channel policy, permission attribution, and subscribed-thread follow-ups;
- isolated durable Discord and Slack subscription namespaces;
- self/bot filtering through the shared routing policy;
- trusted/admin-only authenticated text, image, and PDF ingestion, durable follow-up reuse, and a platform-scoped upload route;
- Slack's 4000-character response chunking.

Slack Block Kit actions, native artifact delivery, and a live workspace trial remain pending.

Discord parity coverage includes:

- Discord adapter credentials and subscription-state wiring
- no chat adapter or daemon registration when none is configured
- unsupported Chat SDK threads ignored
- Discord-scoped permission lookup (`discord:*`, not `chat:*`)
- mentions and subscribed thread routing
- existing Discord thread safety: a mention inside an arbitrary existing thread gets a one-time response but does not subscribe the thread, and subscribed-message routing is gated by the persisted subscription record
- thread subscription policy when `useThreads` is disabled or subscription fails
- typing indicator policy when `showTypingIndicator` is disabled
- unmentioned channel routing when `requireMention: false`
- DMs with `allowDMs`
- allowed-channel gating for chat, URL capture, and thread subscription
- URL capture, disabled URL capture, and blocked domains
- self-message filtering, plus bot-message filtering unless mentioned, including passive URL capture
- trusted/admin-only text, image, and PDF uploads as durable native agent attachments with Discord source metadata
- prior upload follow-up reuse by filename, first/oldest, or most-recent wording, including restart reload from stored conversation metadata
- queued input for a busy thread: while a turn runs, up to five newer messages in that thread wait in memory. When the turn ends, each person whose messages the brain will answer gets a turn of their own, in the order the messages arrived, as that person and with their permissions and files. A turn takes one person's messages up to the next one that someone else wants answered: it answers the last, with the others passed in as coalesced context, each under its speaker's name. What people wrote that the brain only listens to is context too. A message the brain will answer carries ⏳ while it waits and loses it when it is picked up. A sixth waiting message drops the oldest one, and a message still waiting 30 minutes after it arrived is dropped when the turn ends; the brain then replies "I didn't get to this one. Send it again if it still matters." and takes the ⏳ away. A brain that stops sends the same reply to its waiting messages, after giving the running turn three seconds to end; after a crash, the next one does. On Discord it is a reply to the message itself; on Slack and Matrix it quotes the message in its thread. Channel chatter the brain only listens to gets neither. Without permission to react, a waiting message is not marked, and the replies still go out
- a turn that is running when the brain stops is cut off and not resumed: its sender is told it failed and can send it again, or nothing after a crash
- user-visible skipped-upload notices for unsupported, oversized, or spoofed uploads using shared message-interface upload policy
- yes/no/cancel confirmation flow with readable pending-approval instructions, SDK approval cards with Confirm/Cancel buttons for single pending approvals, card-based confirmation result summaries, chained approvals, remaining-approval reminders, retry after confirmation errors, restart reload from stored approval cards, unrecognized replies, and exact approval-id selection for multiple pending approvals
- a turn that fails says so in one fixed sentence, to anyone; the error itself is only in the brain's log
- structured artifact, approval, source, action, and confirmation result summaries formatted with shared message-interface display rules without raw JSON leakage, including SDK artifact/source cards with link buttons for absolute URLs, prompt-action buttons for suggested actions, disabled unavailable buttons for event actions, stale suggested-action notices after restart, suppression of relative/localhost browser links in Discord summaries, and visibility-scoped native Discord file posting for trusted/Admin generated image/PDF artifacts returned by chat or confirmations, with link/metadata suppression for artifacts out of the caller's visibility scope
- live tool activity status cards edited in place, with failed-tool fallback cards
- async job progress, completion, and failure cards for tracked tool-result or artifact-card responses and standalone progress messages; the end of a job is also reported in a thread that was idle for over an hour or was forgotten in a restart
- suggested-action and approval buttons answer in the thread they are clicked in, however long it was idle; an approval that is no longer pending says so
- platform response chunking for Discord's 2000-character limit
- Discord webhook route delegation
- stored Discord upload download route
- abortable direct-mode gateway loop

## Runtime state policy

Discord and Slack thread subscriptions are persisted independently through `chat.discord.subscriptions` and `chat.slack.subscriptions` so subscribed-thread routing can survive restart without cross-platform reads or writes. Source uploads are kept in the shared upload store. Subscribed-message routing uses that same subscription record as the ownership gate. Subscription records also persist mention-required routing policy for threads that become multi-human discussions, including whether the one-time notice has already been sent. Messages waiting behind a running turn are recorded in `chat.waiting-messages` (the instance that queued them, thread id, message id, opening words and, on Matrix, the id of the ⏳) until they are picked up or answered.

A deploy runs the old and the new container side by side over the same runtime state, so each instance answers for its own messages. It records in `chat.instances` every 10 seconds that it is alive, and deletes that record when it has stopped and told its senders. Another instance answers a waiting message only when its owner has no such record, or one older than 60 seconds, and only after changing the record in one compare-and-set, so a message gets one notice whoever finds it. A notice that fails is left to a newer instance if one runs, which sends it once the older one has stopped; otherwise it is given up. Discord and Matrix send every message to both containers, and new messages belong to the one that started last, since the older one is about to be stopped. `chat.received-messages` keeps, for five minutes, which messages an instance took on; the first to record a message takes it, and the other ignores it. An instance that sees a newer one waits two seconds before it tries, so it takes only what the newer one did not receive. A follow-up in a thread whose turn still runs in the older container also goes to the newer one: it is answered at once, beside that turn and possibly before its answer, instead of waiting in a container that may stop. Slack sends a message to one connection only, so whichever container gets it takes it.

The queue itself, like Chat SDK locks, caches, lists, suggested-action callback tokens, OAuth installations, and other operational state, remains memory-backed.

Suggested-action button tokens are intentionally not durable: they reference in-memory prompts instead of embedding prompt text in Discord component payloads. After restart, clicking an old suggested-action button returns an "Action unavailable" notice and does not call the agent.

## Known gaps

- Which file a job still owes a thread is kept in memory only. A job that finishes after a restart reports its end in the thread stored with the job, but its file is not delivered there. Nothing is reported for a job that ends before the chat app is connected again, in a direct message of a Discord bot connected in Studio, or in a Matrix room the bot has not synced within seven seconds.
- Files on messages that waited behind a running turn are not read. The text of the earlier messages is passed on as context, but only the answered message's attachments are fetched, and no notice says that the others were left out.
- HTTP Discord webhook/interactions endpoint validation is conditional. Test it only when a deployment explicitly configures a Discord Interactions Endpoint URL or a shared gateway forwarder; gateway-mode deployments do not need it.
- Public/external access to protected generated artifacts is intentionally not implemented; fallback links are only rendered when they do not point at an out-of-scope stored artifact.
- Shared gateway mode is not implemented here yet.
