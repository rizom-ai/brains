---
title: "Interface Setup"
section: "Run a brain"
order: 140
slug: "interface-setup"
description: "Connect MCP, guest web chat, Discord, Slack and Matrix, email, A2A and the local chat REPL"
---

# Interface Setup Guide

Interfaces are how users, tools, web clients, and peer agents talk to a running brain. Built-in interfaces include MCP, guest web chat, multi-platform chat through Discord, Slack, and Matrix, email, A2A, and the local chat REPL. The runtime itself serves HTTP: the site, Studio, dashboard and every interface's routes share one listener.

Interfaces are selected by the active capability bundles, then refined with `add` / `remove` and configured under `plugins:` in `brain.yaml`.

## Quick reference

| Interface | Plugin id  | Local surface                        | Common use                                               |
| --------- | ---------- | ------------------------------------ | -------------------------------------------------------- |
| MCP       | `mcp`      | `http://localhost:8080/mcp` or stdio | Claude Desktop, Cursor, CLI remote/tooling               |
| Web chat  | `web-chat` | `http://localhost:8080/ask`          | Guest questions on eligible HTTPS sites with a budget    |
| Chat      | `chat`     | Discord, Slack and/or Matrix         | Community, team, and authenticated chat                  |
| Email     | `email`    | Resend (outbound), IMAP (inbound)    | Setup and invitation mail, notifications, mailbox intake |
| A2A       | `a2a`      | `http://localhost:8080/a2a`          | Agent-to-agent communication                             |
| Chat REPL | command    | `brain chat`                         | Local terminal chat                                      |

## Shared setup

**Connecting your own assistant?** Start with [Account → Apps & devices → AI tools](/docs/studio#connect-an-assistant). You don't need to start a second Brain.

**Running the Brain?** Follow [local setup](/docs/getting-started#prerequisites) once. Interactive setup saves the provider key. Don't copy a template over an existing secrets file. For a non-interactive install, follow [Model keys](/docs/getting-started#model-keys).

Most interfaces also need permissions. The common identity forms are:

- `cli:*`
- `mcp:stdio`
- `mcp:http`
- `discord:<user-id>`
- `slack:<user-id>`
- `matrix:<user-id>`
- `web-chat:<session-or-user-id>`
- `a2a:<agent-id-or-domain>`

Example permission config:

```yaml
permissions:
  anchors:
    - "cli:*"
    - "mcp:stdio"
  trusted:
    - "discord:123456789012345678"
    - "slack:U0123456789"
  rules:
    - pattern: "mcp:http"
      level: public
    - pattern: "discord:*"
      level: public
    - pattern: "slack:*"
      level: public
    - pattern: "a2a:*"
      level: public
```

Use `admin` access for identities that can administer the brain. Configure `anchors` separately for caller identities that represent the brain's owner/subject in chat. Use `public` for surfaces that should be able to ask ordinary questions but not perform privileged actions.

## <a name="mcp"></a>MCP

MCP is the main assistant/tooling interface. Its default surface routes clients through the brain agent; an Admin-only debug mode exposes raw tools for operator inspection.

### HTTP MCP

The default MCP transport is HTTP when the brain serves HTTP. It is mounted on the shared HTTP host at `/mcp`.

Start the brain:

```bash
brain start
```

Local URL:

```text
http://localhost:8080/mcp
```

Deployed URL:

```text
https://your-domain.com/mcp
```

HTTP MCP requires authentication. Without `auth-service` or a development token, the brain refuses to start unless you explicitly bind the shared listener to `http.hostname: 127.0.0.1` or `http.hostname: "::1"`. This limits the entire web surface to loopback. Unauthenticated MCP then accepts only direct local clients, not forwarded requests or other browser origins. Use stdio if you only need MCP for one local client.

With `auth-service`, HTTP MCP uses the brain's built-in OAuth provider:

1. First boot prints a one-shot `/setup` URL.
2. The first Admin opens that URL locally and registers a passkey; on a personal brain, that person's subject becomes the Anchor.
3. OAuth-capable MCP clients discover metadata from the brain, identify themselves through a Client ID Metadata Document (or deprecated Dynamic Client Registration fallback), open a browser authorization flow, and request the `mcp` scope.
4. The brain verifies the passkey-backed auth session and issues MCP-scoped bearer tokens.

`MCP_AUTH_TOKEN` is a static token for local development only; a production brain refuses it at boot, so deployed brains use OAuth. If `plugins.mcp.authToken` or `MCP_AUTH_TOKEN` is set, clients must send that value as `Authorization: Bearer <token>` and the OAuth path is bypassed for MCP.

```yaml
plugins:
  # Static MCP token, local development only; a production brain refuses it:
  # mcp:
  #   authToken: ${MCP_AUTH_TOKEN}
```

### MCP tool modes

MCP defaults to `basic` mode. In `basic`, clients see only:

- `chat` for reads, commands, writes, and reasoning requests routed through the brain agent
- `confirm` for approving or denying pending actions returned by `chat`

In `basic` even Admins go through the agent. Raw tool calls, resource reads, resource templates and prompts are unavailable. Pass the opaque `data.conversationId` back to `chat` to continue. After a write, `data.readYourWrites` may contain entity IDs or job IDs. Ask through `chat` to observe the results.

When `needsConfirmation` is true, show the summary and preview of the first request and each entry in `additionalConfirmations`, if present. Ask for a separate decision on each. Call `confirm` once per decision with that request's `args.approvalId`, `args.conversationId` and the user's `confirmed` boolean. Finish these decisions before changing the topic. Check `isError` first: `approval_expired` means the request is gone, `approval_waiting` means it remains unresolved, and `approval_failed` means the action failed. A cancellation is a successful decision, not a write.

Use `debug` only for operator inspection. Admins can call raw tools such as `system_search`, `system_get`, `system_list` and `system_job_status`, and access resources, templates and prompts. Over OAuth, Trusted and Public callers retain `basic` access even on a debug server. The brain checks the caller's current role on every request. Debug requires OAuth or a local development token on HTTP, or an Admin `mcp:stdio` identity on stdio.

```yaml
plugins:
  mcp:
    mode: basic # default; set to debug for local/operator inspection
```

### <a name="stdio-mcp"></a>Stdio MCP

When an MCP client launches a brain that does not host HTTP (for example, `bundles: [core]`), MCP uses stdio by default. Only protocol messages go to stdout; logs go to stderr. To use stdio even when the brain hosts HTTP, set:

```yaml
plugins:
  mcp:
    transport: stdio
```

Claude Desktop-style config:

```json
{
  "mcpServers": {
    "mybrain": {
      "command": "brain",
      "args": ["start"],
      "cwd": "/absolute/path/to/mybrain"
    }
  }
}
```

Stdio clients should run from the instance directory that contains `brain.yaml`. `brain` is the globally installed CLI (`bun add -g @rizom/brain`); it hands over to the version the instance pins. If the client cannot find `brain` on its own `PATH`, give `command` the absolute path that `which brain` prints.

With `transport: stdio`:

- stdout carries only MCP messages; every log line, including the one-time `/setup` URL, goes to stderr, which most clients show in their server log;
- requests sent while the brain is still starting are answered once it is ready;
- the brain stops when the client closes the connection;
- the brain still serves its web surface on its HTTP port, so stop any other instance of the same brain first. MCP itself is then not served at `/mcp`.

### Useful MCP checks

```bash
brain tool system_status
brain tool system_search '{"query":"what content exists?","scope":{"kind":"all"}}'

# Discover the available remote commands, including in basic mode:
brain --remote http://localhost:8080 help

# Requires debug mode. Static tokens are for local development only:
brain --remote http://localhost:8080 --token "$MCP_AUTH_TOKEN" status
```

## Web chat

The `web-chat` interface serves guest chat at `/ask`: site visitors ask questions and the brain answers from its public content. People with an account chat in Studio Chat at `/chat` instead, which is limited to Trusted and Admin users.

### <a name="switching-guest-chat-on"></a>Guest access and spending

**Setting a budget can open guest chat.** There is no separate on/off switch in Studio. The budget also covers other enabled public features. Review public content and the operator's configuration before approving spending.

1. **Operator:** check the HTTPS site address, the chat bundle and whether `plugins.web-chat.guest` is blocked. To keep guest chat off even with a budget, configure `guest: false` under `plugins.web-chat` and apply the configuration. Don't change a shared budget just to block one feature.
2. **Admin:** inspect **Chat → Visitor questions → ••• → Spending**. Only with authorization, use **Set budget** to review and confirm a monthly amount and an optional daily ceiling in USD. A daily ceiling of zero means **no daily cap**, not zero spending. The site and preview draw on the same budget.
3. **Verify:** check **Chat → Visitor questions** for readiness and activity. While the index loads, the Brain may not be ready to answer. Open `/ask` signed out without sending a question. With no budget the normal guest route redirects to Studio Chat or returns `404` without Studio. With an exhausted budget the page can still load. A page load does not prove a paid answer works.

Each answer holds a fixed cap on the brain's budget while it runs, and is charged what it measurably cost. A question that fails is charged for the AI calls it finished, and one whose visitor leaves is finished and charged as usual. The cap is charged only when the cost cannot be measured, such as an answer cut off at its three-minute limit. Once the brain's budget for the month (or its daily ceiling) is used, guest questions are refused until it starts over or the budget is raised. Per-visitor and site-wide rate limits apply as well.

One network cannot use it all up. Everyone behind one internet connection counts together, whatever browsers they use: up to 20 questions an hour and 60 a day, two at a time, and at most 2% of the monthly budget in an hour and 3% in a day. Past that, visitors on that network are told when they can ask again, and everyone else is still answered. Behind a proxy other than Cloudflare, set [`http.proxy`](/docs/brain-yaml-reference) to match it. Until then the brain cannot tell visitors apart: only the limits for the whole site hold, and [it warns](/docs/deployment-guide#proxy-in-front).

At the conversation limit, visitors can select **New question** to start a separate conversation. If chat is busy or rate-limited and the brain gives a wait time, the Ask box reopens after that wait. It never resends a question automatically. If the budget runs out, the box says chat is closed.

The brain keeps up to 1,000 guest questions for 30 days, subject to a storage limit. When the record is full, the site stops offering the Ask box and visitors already using it see that chat is unavailable. The brain's health report explains the limit. Cleanup frees space as records expire.

The `guest: local-test` preset is for loopback testing only, never a deployed site.

### What guests see

- **Welcome and topics**: the `ask-content` entity (`brain-data/ask-content/ask-content.md`, `visibility: public`) supplies the introduction, an optional `title`, and `topics` buttons for `/ask`, the homepage Ask box, and the dashboard's embedded Ask panel (`plugins.dashboard.ask: true`).
- **On a site page**: a site package presents the box with `AskBox` from `@rizom/site`, and its suggested questions with `AskQuestions`. A click on one puts the question in the box and opens it; the visitor still sends it.
- **Screening**: each question is first judged against the brain's public topics and the `ask-content` introduction. An off-topic, abusive, harmful, or injection question gets the site's optional `refusal` line instead of an answer.
- **Provider refusals**: when the AI provider declines a question on content policy, the guest sees "The AI provider declined this request. Try rephrasing your message." as an error, never as an answer.
- **Local answers**: guest turns cannot approve outgoing messages. They can search this brain's public content, but cannot forward a visitor's question to peers.

### Optional account review on Ask

With `plugins.web-chat.networkConsultation: true`, a site's embedded Ask box can suggest a second opinion after a screened local answer. This needs browser sign-in, A2A and matching public contacts approved by the operator. An existing active account can review every selected domain and the complete outgoing message, cancel, revise the question locally or send once. Signing in alone sends nothing and does not grant Studio access. Even an Admin consults as a public caller, without the sending Brain's trusted credentials.

Offers last up to ten minutes and reviews up to two. Review and replies are recorded separately under the account until the guest idle interval has elapsed from review creation. They are not added to guest history or captured as FAQs. Deleting guest history does not erase the account record or any copies held by recipients.

### The guest monitor

**Chat → Visitor questions** in Studio is also the monitor: whether guest chat is on, the brain's budget and what it has spent this month, questions and measured cost today, questions screened out by reason, answers given unscreened because screening failed, and the recent questions. An Admin can save a recent question as a note.

See the [web chat README](https://github.com/rizom-ai/brains/blob/main/interfaces/web-chat/README.md) for the guest API, origins, and page composition.

## HTTP host

The runtime's HTTP host is the shared HTTP surface for the site, Studio, dashboard, MCP HTTP, A2A, health routes, and plugin API routes. Account and administration presentation lives inside Studio. A brain serves HTTP when its bundles include `web`; it listens on `port` (default `8080`), and the preview site shares that port, chosen by a `preview.` or `-preview.` host.

Common local URLs:

```text
http://localhost:8080/           # public site or dashboard route, depending on bundle/config
http://localhost:8080/studio     # Studio when enabled
http://localhost:8080/studio/workspaces/studio%3Aaccount # self-service Account workspace
http://localhost:8080/studio/workspaces/admin%3Aadministration # Admin-only People page: People, Invitations, Access activity
http://localhost:8080/dashboard  # dashboard when enabled
http://localhost:8080/chat       # authenticated native Studio Chat when enabled
http://localhost:8080/ask        # guest Web Chat while guest chat is on; otherwise redirects to /chat
http://localhost:8080/mcp        # MCP HTTP when enabled
http://localhost:8080/a2a        # A2A when enabled
```

Relevant config fields:

```yaml
port: 8080
http:
  enabled: true # default: whether the selected bundles include web
  preview: true # default: whether a site builder runs
  previewRequiresLogin: true # default: true (admins only); false makes the preview, including drafts, public
  hostname: 127.0.0.1 # bind address; default: all interfaces
  # Only for a site no site builder writes; a site builder's own output
  # directories are the ones served.
  productionDistDir: ./dist/site-production
  previewDistDir: ./dist/site-preview
  sharedImagesDir: ./dist/images
```

Preview includes drafts, so by default only admins can open it. Opening a preview link takes you to the main site to sign in with your usual passkey, then returns you to the same preview page. If you’re already signed in as an admin, you return automatically. Anyone else signed in sees a page saying the preview is for admins, with the choice to sign out and sign in as an admin. The role is checked on every preview request, so demoting an admin ends their preview access. Signing out of the main site also ends preview access. Without `auth-service`, the private preview stays closed.

To share the entire preview with anyone who has the address, set `http.previewRequiresLogin: false` in `brain.yaml` and restart the brain. This does not publish the site. Restore `true` and restart to limit it to admins again.

`plugins.webserver` is retired and refused: its port is top-level `port`, its other settings are under `http`.

The old separate internal preview/API listener model has converged on the shared HTTP host for normal app verification. Prefer testing through `http://localhost:8080` or through `brain --remote` against the running app.

### OpenID Connect provider

With `auth-service` enabled, the brain is an OpenID Connect provider as well as the OAuth server MCP clients use. Another service can let people sign in with their brain account and passkey: a sign-in that asks for the `openid` scope gets a signed ID token (ES256) carrying the request's `nonce` and, with `profile`, the person's `name` and `preferred_username`. A person's `preferred_username` is derived from their display name on first use and is kept through renames. Once the person is deleted, nobody else gets it.

| Endpoint                                  | Purpose                                                           |
| ----------------------------------------- | ----------------------------------------------------------------- |
| `/.well-known/openid-configuration`       | Provider metadata (the same document as the OAuth metadata)       |
| `/.well-known/oauth-authorization-server` | OAuth authorization server metadata                               |
| `/.well-known/jwks.json`                  | Public signing keys                                               |
| `/authorize`                              | Browser sign-in with passkey, PKCE required                       |
| `/token`                                  | Code and refresh-token exchange                                   |
| `/userinfo`                               | The same profile claims, for an access token issued with `openid` |
| `/register`                               | Deprecated dynamic client registration                            |
| `/revoke`                                 | Token revocation                                                  |

Supported scopes are `openid`, `profile`, `email`, `offline_access`, and `mcp`. Clients identify themselves with a Client ID Metadata Document, by dynamic registration, or as a confidential client that a plugin provisions with an id and secret of its own (`provisionOAuthClient`); provisioned clients are never pruned.

Operators rarely configure this directly. It matters when:

- you run the `matrix` bundle: the homeserver is provisioned as a client, and people sign in to Matrix through it (see [The brain's own homeserver](#the-brains-own-homeserver));
- you connect another service that should accept brain accounts;
- you debug sign-in: the discovery document and `/userinfo` are the first things to check.

Keep the auth data volume (`/app/data/auth` in a deploy): it holds the signing keys, clients, and sessions, and losing it signs everyone out of every client.

## <a name="multi-platform-chat"></a>Multi-platform chat

The `chat` interface hosts Discord, Slack, and Matrix through the Chat SDK. Each adapter can run by itself, or any of them can run together. A Discord connection managed in Studio has its own listener so changes do not restart Slack or Matrix.

Shared features include mentions, DMs, channel allowlists, subscribed-thread follow-ups, URL capture, confirmations, suggested actions, progress updates, permission-gated uploads, and native generated-artifact delivery.

While the brain works on an answer, up to five newer messages in that thread wait their turn, marked with ⏳. When the turn ends, each person gets an answer of their own, in the order the messages arrived; the others keep their ⏳ until it is their turn. Several messages in a row from one person are answered together. The brain reads the text of all of them, but only the files on the last: send a file again if it was on an earlier one. When a message is left out, because a sixth arrived, it waited over 30 minutes or the brain restarted, the brain replies to it: “I didn't get to this one. Send it again if it still matters.”

**Results of background jobs.** When a job, such as a generated PDF, finishes, the brain reports it in the thread where it was asked for and sends the file there, however long the thread was idle. After a restart it reports the end of the job but does not send the file. When more people can read the thread than when the job was asked for, it says only that the job ended and keeps the result and the file back. It reports nothing when the job:

- finishes before chat is connected again;
- was asked for in a direct message to a Discord bot connected in Studio, and the brain restarted or the message was idle for an hour.

What the job made is still stored in the brain.

### Shared connections in Studio

On **Studio → Settings → Connections**, admins can manage the shared connections the operator has delegated. These are not tied to the admin who set them up. Use a secure browser session (HTTPS or loopback) and a stable `BRAIN_ENCRYPTION_KEY`. Store the key separately from backups of the runtime database. Markdown alone does not restore connections. Never paste credentials into chat or an agent tool.

New web-enabled instances delegate Discord, Slack Socket Mode and outgoing mail through Resend or Lettermint. Existing installations opt in under `plugins` in `brain.yaml` and restart once. [Delegation settings](/docs/brain-yaml-reference#owner-delegation) do not install plugins, change permissions or override deployment credentials. A deployment override can mask a saved connection; disconnect before a permanent handover. Do not point two web listeners at one bot. Workers read active delivery settings when sending, never start listeners.

You can also ask the brain, in Chat or from an AI assistant connected over MCP, to set up a connection. It answers an Admin with a link to the right form and can fill in details you give it, such as a sender address or a LinkedIn client ID. Check them, enter any credential in the form and save. The link changes nothing by itself and never carries a credential. Some details, such as the GitHub repository, can only be entered in the form.

Use **Add connection** to see installed services, setup requirements and account limits. Select **Manage** on an existing account to change it. **Connect** and **Save changes** check the account and its access first, and save nothing when that fails. Leave credentials blank on edits to keep them. A pause prevents new activity but retains settings; already admitted work can finish and queued deliveries may fail or retry. Save while paused to rotate credentials without resuming. **Disconnect** forgets credentials here, not at the provider. Existing conversations and content stay. Revoke credentials at the provider when retiring a bot. Delivery still depends on provider permissions, event subscriptions and availability.

### Discord adapter

Create a Discord application and bot in the [Discord Developer Portal](https://discord.com/developers/applications). Enable **Message Content Intent** and invite the bot with channel, message, thread, history and Add Reactions permissions. Choose one of the following ways to manage it.

#### Studio-managed bot

On a new web-enabled scaffold, the operator supplies a stable `BRAIN_ENCRYPTION_KEY` (at least 32 characters of high-entropy secret material). Keep this key outside the content repository and back it up separately from the runtime database. It also protects the bot's Matrix keys: a brain that loses it can no longer take part in the encrypted room it shares with a trusted peer brain, and Matrix cannot turn that encryption off. On an existing installation also enable `plugins.chat.ownerDiscord: true` and restart. This requires the `chat` interface, Studio and authentication. It does not install code.

1. As an admin, open **Studio → Settings → Connections → Add connection** and choose **Discord**. Give the connection a recognizable name. Use HTTPS or local loopback. Enter the bot token here, never in conversation.
2. Add one to twenty text or announcement channel IDs. Use Discord's Developer Mode to copy IDs. DMs and background link capture start off. Mentions and threaded replies start on. `spaces` can still record messages independently of replies. **Team channel IDs** are the channels [only your team can read](#what-the-brain-shows-in-a-shared-place); in the others the brain uses public content only.
3. **Connect Discord** reads the application and channels from Discord, stores the encrypted settings and starts the listener. It saves nothing when that check fails, and sends no message. Mention the bot in a selected channel to check actual delivery. A running listener is not a delivery receipt.
4. Change options and save, leaving the token blank to keep it, or paste a replacement for the same application. **Disconnect** stops the listener and clears the saved connection. It does not revoke the token at Discord or erase existing knowledge. Disconnect before switching bots or transferring management to the deployment.

You can add up to ten Discord connections. Each needs a distinct Discord application and its own channel list. To add channels to the same bot, use **Manage** instead. Paused connections keep their bot and channels reserved. Pausing, rotating or disconnecting one bot does not restart the others. Slack, Matrix, outgoing email and newsletter delivery each have one shared account per Brain.

An operator-configured Discord adapter takes precedence and is read-only in Studio. Removing delegation, setting deployment credentials or losing the key does **not** delete the encrypted connection. Restoring delegation with the original key and no operator adapter restores that connection. Use Disconnect first if it must not resume.

#### Operator-managed bot

Provide all three application credentials through the deployment. The canonical model reads the complete environment trio automatically. Explicit YAML settings override its defaults:

```bash
DISCORD_BOT_TOKEN=...
DISCORD_PUBLIC_KEY=...
DISCORD_APPLICATION_ID=...
```

```yaml
plugins:
  chat:
    adapters:
      discord:
        botToken: ${DISCORD_BOT_TOKEN}
        publicKey: ${DISCORD_PUBLIC_KEY}
        applicationId: ${DISCORD_APPLICATION_ID}
        requireMention: true
        allowDMs: true
        useThreads: true
        allowedChannels: []
        captureUrls: true
```

Discord supports direct gateway operation and webhook delivery.

### <a name="slack-adapter"></a>Slack adapter

Slack supports one workspace through either Socket Mode or a public webhook. `mode` defaults to `webhook`, which needs `signingSecret`; `socket` needs `appToken`.

For Studio, set `plugins.chat.ownerSlack: true`. Enable Socket Mode in the Slack app, grant the app-level token `connections:write`, subscribe to `app_mention` and the relevant message events, and invite the bot to each channel. Under **Slack**, enter a bot token (`xoxb-`) and app token (`xapp-`) from the same app, then one to twenty channel IDs. Enable DMs separately. The check looks up the bot and its app, checks channel membership and requests a temporary Socket Mode URL without connecting. The event handler admits only the verified app and workspace. Confirm actual delivery by mentioning the bot. Public webhooks stay operator-managed.

For operator-managed Socket Mode, provide a bot token and app-level token:

```bash
SLACK_BOT_TOKEN=xoxb-...
SLACK_APP_TOKEN=xapp-...
```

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

For webhook mode, replace `appToken` with `signingSecret: ${SLACK_SIGNING_SECRET}` and point Slack events at:

```text
POST /api/webhooks/chat/slack
```

Grant `app_mentions:read`, `chat:write`, `users:read`, `channels:read` and `channels:history` for mentions and public channels. Add `groups:read` and `groups:history` for private channels, `im:read`, `im:history` and `im:write` for DMs, `files:read` and `files:write` for attachments, `chat:write.customize` to [connect a channel to a room](#what-the-brain-shows-in-a-shared-place), and `reactions:write` to mark messages that wait their turn. Reinstall the app after changing its scopes. Testing does not establish that two opaque tokens belong to the same Slack app; verify the app in Slack and check an actual mention after setup.

### <a name="matrix-adapter"></a>Matrix adapter

For an external homeserver, the operator can approve one dedicated bot with `plugins.chat.ownerMatrix: { baseUrl: https://matrix.example.org, userId: "@bot:example.org" }`. This is the trusted HTTPS client API origin, not a URL an admin can change from the browser. Join the rooms first. In Studio, enter the bot password and up to twenty room IDs (`!room:example.org`). The check signs in, confirms identity and room membership and signs out. The running adapter keeps its delegated session in memory. Pausing also disables outbound Matrix delivery. A changed homeserver or account requires disconnecting the previous connection. Hosting, encrypted device provisioning and existing `adapters.matrix` remain operator-managed.

The chat interface talks on Matrix as the brain's bot. On someone else's homeserver, set its client API URL and the bot's account:

```bash
MATRIX_BASE_URL=https://brain.example.com
MATRIX_USER_ID=@_brain:brain.example.com
MATRIX_PASSWORD=...
```

With the brain's own homeserver (below), leave `MATRIX_PASSWORD` out: the brain provides it. Without encryption keys of its own, as on someone else's homeserver, the bot logs in with its password once and keeps its session and sync position in runtime state, so a restart resumes that session. When the brain holds the bot's keys, on its own homeserver with `BRAIN_ENCRYPTION_KEY` set, each start signs the bot in again as a fresh chat device, confirms that device with the bot's keys and removes the devices of earlier starts. Matrix shows no cards: approvals arrive as text and are answered by typing yes or no. Files work as on Discord: people granted `trusted` or `admin` can send text files, images and PDFs, and generated images and PDFs arrive as Matrix files. In an encrypted chat, files are encrypted both ways. The bot joins a direct invite while `allowDMs` is on. It joins any other room when a person of this brain with `trusted` or `admin` access invites it, or the bot of a peer brain whose domain this brain trusts at `trusted`. Alone with one person it answers every message; once more people are in the room or invited, only a mention or a reply to it.

The `matrix` channel delivers on its own: invitations and notifications to a `matrix:` recipient open or reuse the bot's direct room with that person. A secret, such as a setup link, goes only to a room where nobody but the bot and that person is joined or invited; if the recorded room no longer qualifies, the bot opens and records a fresh one. A brain has one notification default, which `brain init` sets to the setup email. An admin can change it in **Studio → Settings → Alerts**, choosing Matrix there to send notifications to a Matrix user instead, or name a Matrix user in the configuration:

```yaml
plugins:
  notifications:
    defaultRecipient:
      type: matrix
      address: "@me:brain.example.com"
```

### The brain's own homeserver

The `matrix` bundle adds the `matrix-server` plugin, which fronts a [Tuwunel](https://github.com/matrix-construct/tuwunel) homeserver at the brain's own domain. The brain forwards `/_matrix` and the homeserver's own sign-in pages (`/_tuwunel/oidc` and `/_tuwunel/sso`) to it, and serves `/.well-known/matrix/server` and `/.well-known/matrix/client`, so federation and clients find the homeserver at the brain's domain. Nobody sets a Matrix secret. The brain writes the homeserver's configuration into a directory they share: on its first start with fresh secrets, and afterwards keeping the ones that file holds. That file, next to the homeserver's database, is the only place the secrets live, so a backup or a restore takes them together. When the brain is ready, the plugin registers the bot with the registration token, the only way registration is open, and registers the homeserver as the OAuth client people sign in through. The bot is an ordinary account there, and nobody is an admin of the homeserver. The chat interface asks the plugin for the bot's password.

In a deploy, adding the `matrix` bundle to brain.yaml is the whole setup. The deploy runs Tuwunel as a Kamal accessory on `/opt/brain-matrix`, which the brain mounts too, and sets the values below from the brain's domain. On the first deploy the homeserver restarts until the brain has written its configuration, then starts on it. Later deploys restart the homeserver only when the brain has written it a new configuration, such as after a domain change. Before each deploy, the predeploy backup takes an online backup of the homeserver into `/opt/brain-matrix/backup`.

```bash
MATRIX_SERVER_NAME=brain.example.com
MATRIX_HOMESERVER_URL=http://brain-matrix:6167   # where the brain reaches the homeserver
MATRIX_DATA_DIR=/app/matrix                      # the directory the brain shares with it
# MATRIX_PUBLIC_URL defaults to https://<MATRIX_SERVER_NAME>
```

People sign in to the homeserver with their brain account, through the brain's [OpenID Connect provider](#openid-connect-provider): Matrix clients show "your brain" as the sign-in, and the brain's passkey sign-in follows. A person's Matrix id is `@<username>:<server>`, with a username the brain fixes on their first sign-in and keeps through renames, and the brain records that id as a verified claim on the person. Nobody else gets the username after the person is deleted, because their account stays on the homeserver. With `BRAIN_ENCRYPTION_KEY` set, the brain also signs that account out of every app. It then also notices when the homeserver gave somebody another account than their username names, because a deleted person had that one, and records the account they really have. People have no Matrix password, so the brain does not offer Matrix apps a password sign-in, and refuses one from outside unless it carries its own bot's.

Someone who already has a Matrix id elsewhere is invited by that address. The invitation arrives as a DM over federation, and completing setup records the id as theirs, so no second account is created.

For each peer brain trusted at `trusted`, the plugin keeps a room aliased by the peer's domain, open over federation only to this server and the peer's, and invites the peer's bot. Revoking the trust removes the peer's bot and closes the room to its server, keeping the history.

That room is encrypted once both brains' bots hold keys, so once both brains have `BRAIN_ENCRYPTION_KEY` set. A bot without keys could no longer read or answer there, so until then the room stays unencrypted and works as before, and the log names the peer it waits for. The brain looks again every minute. A room made by an earlier version is turned over the same way: what was said before stays as it was, readable to the homeserver, and what follows is encrypted. Matrix cannot turn encryption off again, so a brain that loses its key afterwards can no longer take part in the room. Each brain does this for the room it keeps, so update both.

The other rooms are encrypted from the start: the Everyone room, a group's room, the rooms and direct messages people open in Studio, and each person's chat with the brain. In an encrypted room the homeserver stores no readable messages, but the brain can still read them, as described next.

**Know who can read and reach what.** Tell the people who use the homeserver both of these:

- **The brain can decrypt what each person can read.** With `BRAIN_ENCRYPTION_KEY` set, the brain holds each person's Matrix recovery key and runs a device on their account. It does so in rooms the brain itself is not in, too. Anyone who has `BRAIN_ENCRYPTION_KEY` and the brain's data can do the same, so limit who can reach them and store the key apart from backups of the data. The exception is a person whose keys another Matrix app set up first: the brain holds none of theirs until they enter their recovery key in Studio, or start over with new keys there. Without `BRAIN_ENCRYPTION_KEY` the brain holds no keys, the bot chats without encryption and people set up their own keys.
- **Federation is on and open to the whole Matrix network.** The brain has no setting to turn it off or to limit it to certain servers. Rooms people make themselves can include accounts from any server. Only the rooms kept for trusted peer brains are limited, to this server and the peer's.

The [Matrix server README](https://github.com/rizom-ai/brains/blob/main/plugins/matrix-server/README.md#risks) has the remaining risks and how the keys are held.

The `matrix` test app runs the bundle locally. From `packages/brain-cli`, with the `MATRIX_*` values from `test-apps/matrix/brain.yaml` exported, start the homeserver with `bun ../../plugins/matrix-server/scripts/local-homeserver.ts`, then the app with `sh scripts/start-test-app.sh matrix`.

### Chat permissions and safety

Permissions remain platform-scoped:

```yaml
permissions:
  rules:
    - pattern: "discord:*"
      level: trusted
    - pattern: "slack:*"
      level: trusted
    - pattern: "matrix:*"
      level: trusted
```

### What the brain shows in a shared place

In a channel or room, the brain keeps to what everyone there may see. That is the lower of two levels: the asker's own and the place's.

| Place                                             | What the brain uses there                   |
| ------------------------------------------------- | ------------------------------------------- |
| Direct message                                    | whatever the asker may see                  |
| Discord or Slack channel marked as the team's     | public and shared content, never restricted |
| Any other Discord or Slack channel, group message | public content only                         |
| Matrix room where the brain knows everyone        | public and shared content, never restricted |
| Matrix room with anyone it does not know          | public content only                         |

This covers everything it posts: answers, recalled memory, cards, links, files, earlier uploads, approvals and the results of background work. Decisions and tasks picked up in a channel follow their own visibility: with `memoryVisibility: restricted`, the default outside the `team` bundle, the brain recalls them in direct messages only.

Decisions, insights, tasks and proposed comments are made only from what the team says. In a place only the team can read, that is everyone who writes there, with or without a linked account. Where guests can read too, it is the team members: people linked to the brain at Trusted level or above, and accounts the brain's configuration trusts (under `admins`, `anchors` or `trusted`, or by a rule). Everyone else there is a guest, whose words are not used, even in a channel of the brain's `spaces`. When a member answers a guest, the record holds what the member said and nothing the guest wrote: “Agreed, we launch on Tuesday” is recorded, a bare “yes” is not. What was recorded before this rule stays. Messages stored before it still count in a place only the team can read; where guests can read, nothing new is recorded from them.

**Discord and Slack** don't tell the brain reliably who can read a channel, so an admin does. Under **Studio → Settings → Connections**, open the connection and enter the **Team channel IDs**: the channels only your team can read. An operator-managed adapter has `teamChannels` for the same list. While the list is empty, channels in the brain's `spaces` count as the team's. Once it has an entry, only the channels in it do. Leave a channel out when guests can read it.

**A Discord or Slack channel can lead into a room.** With the brain's own homeserver, an admin connects one of the team's channels to a room in Studio: open the room in Chat, select who is in it and choose **Connect a channel**. New messages then go both ways, and everyone who reads the channel reads the room. The brain posts what people write in Studio under their own names. On Discord, the bot needs **Manage Webhooks** and **Read Message History** in that channel for this, besides Message Content Intent. On Slack, the app needs the bot scope `chat:write.customize`, besides those for [reading channels and files](#slack-adapter); an answer goes into the thread it belongs to, and a channel shared with another organization cannot be connected. An admin can remove what one person wrote there, or disconnect the channel and keep or delete what came from it.

Removing someone's messages takes them out of the room and blanks them, with the person's name, in the conversation the brain stored. It does not touch what was already made from them: notes, decisions, insights and tasks stay, with the names they mention, and so do the original messages on Discord or Slack. To remove those records too, an Admin opens each one in Studio and chooses **Delete entry** in its menu. For a decision or insight, open it on the **Memory** page and choose **Edit** first. Notes and action items are in the **Library**.

**Matrix** says who is in a room, and the brain looks again for every answer. People who are only invited count too. Someone from another server, or another team's brain, is unknown until linked to a person here. A room people can join by themselves, or whose history anyone can read, is public. Inviting someone the brain does not know lowers the room from the next answer on, and earlier answers written for the team are not used there again. Asked about them, the brain says that others can read along now.

Someone invited later should not read what was said before. Matrix apps pass on the keys to earlier messages when a room's history is set to be shared, so the brain sets it to begin at the invitation: in every room it opens, and in the private rooms it is in, as far as it has the rights. A direct chat someone starts in Element gives it those rights. In an ordinary room, make the brain a moderator or change **Room settings → Security & Privacy → Who can read history** yourself. The brain works there either way. The change covers messages from then on: one sent before the brain joined can still be passed on.

People keep their own rights to act. A trusted person can still ask for a change in a public channel. When a change needs more than the place may see, the brain does it and says only whether it worked. If it needs approval first, the brain asks the person to do it in a direct message instead. Someone who may see more than the place can ask the same question in a direct message, so keep `allowDMs` on for them.

Asked whether there is anything hidden, how much, or which, the brain gives one fixed answer whether or not there is. One hint remains: a new entry with the title of an existing one gets an id ending in `-2`, also when the existing one is not visible in that place.

Recommended production settings:

- keep `requireMention: true` unless all channel messages should reach the brain;
- restrict `allowedChannels` where appropriate;
- list the channels only your team can read as team channels, and no others;
- disable `allowDMs` unless direct messages are intentional;
- grant `trusted` or `admin` only to users who may supply reusable uploads or perform writes.

Public senders on Discord, Slack and Matrix share the [public Ask budget](#switching-guest-chat-on). The `web` bundle includes `public-spend`; the `chat` bundle alone does not. Set the budget in **Studio → Chat → Visitor questions → ••• → Spending**. Review guest access first: setting a budget can also open the site's Ask box.

Each public agent turn reserves $0.05, including suggested prompts, confirmed actions that can generate a reply, and each automatically captured link. The brain counts the measured cost when available and the full $0.05 otherwise. Without available credit, it replies “This brain cannot answer right now.” and skips background link capture silently. Cancelling an action needs no credit. Owners and senders with a trusted or admin role do not use this budget.

Public users' platform attachments are not downloaded or passed to the agent. Discord and Slack keep subscriptions and uploads in separate runtime namespaces.

## Email

In **Studio → Settings → Connections → Add connection → Outgoing email**, choose one provider for invitations and notifications. Enter the sender address and credentials, test, review and connect. No test sends mail. Verify the sending domain with the provider first. Newsletter delivery, IMAP and first-passkey setup are separate.

- **Resend** (`plugins.email.ownerResend: true`): use a key with domain read and sending access. Testing checks domain verification, not permission to send.
- **Lettermint** (`plugins.email.ownerLettermint: true`): [enable SMTP in the project](https://lettermint.co/docs/guides/send-email-with-smtp) and enter its project API token. The Brain uses `smtp.lettermint.co:587` with mandatory STARTTLS and username `lettermint`.
- **SMTP** (`plugins.email.ownerSmtp: { host: smtp.example.org, port: 587 }`): the operator approves the relay. Enter the SMTP username and password in Studio. Port 587 (default) requires STARTTLS; 465 uses implicit TLS. Both SMTP options test sign-in, not sender authorization or delivery.

On an existing Brain, explicitly enable the intended providers and restart. Leave the deployment sender, API key and `smtp` block unset. Deployment credentials or `transport: smtp` keep the deployment in control. An existing Resend delegation alone does not enable a new provider. Disconnect before switching providers or changing the approved relay. If policy changes, the Brain will not send a saved credential to another host. Restore the original policy or disconnect the blocked account before reconnecting. Removing all delegation hides the controls without erasing settings.

The `email` interface, part of the `chat` bundle, sends the brain's email through [Resend](https://resend.com) or any SMTP relay, and can read a mailbox over IMAP.

### Outbound mail

Outbound mail carries the first-passkey setup link, invitations, notifications, and other alerts. `brain init` writes this configuration, reading three values from `.env`:

```bash
MAIL_TO=you@example.com        # where the setup link and notifications go
MAIL_API_KEY=re_...            # Resend API key
MAIL_FROM=brain@example.com    # a sender verified in Resend
```

```yaml
plugins:
  auth-service:
    setupEmail: ${MAIL_TO}
  notifications:
    defaultRecipient:
      type: email
      address: ${MAIL_TO}
  email:
    transport: resend
    apiKey: ${MAIL_API_KEY}
    from: ${MAIL_FROM}
```

Until 0.3.0 each is also read under its former name, `SETUP_EMAIL_TO`, `SETUP_EMAIL_API_KEY` or `SETUP_EMAIL_FROM`, and a brain started with only the former name set says so once.

All three may stay unset. Without `apiKey` or `from` the brain logs a warning and sends no mail: it logs the setup link instead, and invitations are shared as manual links.

An admin can send notifications somewhere else without changing `MAIL_TO`: in **Studio → Settings → Alerts**, set an address, send a test alert, or go back to the configured one. The address set there wins over `defaultRecipient` until it is removed, and it is kept in the brain's runtime state, so a restart keeps it.

Every message goes out under the brain's own name, from its anchor profile, before the `from` address: a brain named The Fourth sends as `The Fourth <brain@example.com>`. A name written in `from` is used only while the brain has none.

#### Through an SMTP relay

Any provider that accepts SMTP can send instead of Resend. Set `transport: smtp` and the relay's `smtp` block; `from` must be an address the relay lets you send from:

```yaml
plugins:
  email:
    transport: smtp
    from: brain@example.com
    smtp:
      host: smtp.example.com
      port: 587 # STARTTLS, required; 465 for implicit TLS
      user: ${SMTP_USER}
      password: ${SMTP_PASSWORD}
```

Add the variables you reference to `.env.schema`, and to `env.secret` in `config/deploy.yml` for a deployed brain. Without `host` or `from`, the brain sends no mail, as above.

The sender retries a temporary refusal (4xx) or a known pre-delivery failure, such as a DNS error or a relay that refuses the connection, up to twice. A permanent refusal fails at once. If the connection drops or times out, the relay may already have accepted the message. The sender reports `smtp_delivery_unconfirmed` without resending. Check the relay's delivery log before trying again.

SMTP has no native idempotency keys. The brain reserves each outgoing key in its shared runtime state for 24 hours, storing hashes rather than the address or message. During that window a caller retry cannot resend confirmed or uncertain mail, even after a restart. Reusing a key for different mail returns `smtp_idempotency_conflict`. A definite refusal, or a relay that was never reached, releases the reservation.

Many cloud hosts block outbound ports 25 and 465, so a relay on 587 is the usual choice.

### Inbound mail

With an `imap` block, the interface watches one mailbox and hands each new message to the brain:

```bash
IMAP_USER=brain@example.com
IMAP_PASSWORD=...
```

```yaml
plugins:
  email:
    imap:
      host: imap.example.com
      port: 993
      user: ${IMAP_USER}
      password: ${IMAP_PASSWORD}
      mailbox: INBOX # default
      pollMode: idle # default; or interval
      pollIntervalMs: 60000 # default, for interval mode
      backfillDays: 14 # optional; first run reads this many days back
```

The first run starts from now: mail already in the mailbox is left alone, and only mail that arrives afterwards is triaged. To triage recent mail as well, set `backfillDays`; the first run then reads the mail received within that many days, and nothing older. The same holds when the mail server rebuilds the mailbox (a new UIDVALIDITY).

A message is acknowledged, and the mailbox cursor moves past it, only once a handler has taken it; until then it waits in the mailbox. A sender whose address belongs to a known person is matched to that person.

The handler is the opt-in `email-workflows` capability, which is in no bundle:

```yaml
add: [email-workflows, unified-inbox]
```

It classifies every message into a `restricted` `mail-item` entity: a title, a short derived summary, a category (`opportunity`, `recruiting`, `work`, `administrative`, `personal`), a priority, and whether it needs a reply. Only spam and automated notices are dropped. Newsletters and other list mail are kept at low priority with no reply needed and stay out of the Inbox; they remain in the **Mail Items** collection. Other items appear in the Inbox, where **Done** marks one handled and **Dismiss** archives it, and in the **Mail Items** collection in Studio. The message itself stays in the mailbox: the brain stores no body, exact subject, or addresses, and reads the original from the mailbox on demand when you open an item.

Automated notices (an `Auto-Submitted` or `X-Auto-Response-Suppress` header, or a sender such as `noreply@` or `notifications@`) leave no `mail-item` and cost no model call; they stay in the mailbox. A notifier that sends neither signal can be named in `automatedSenders`, by address or by domain:

```yaml
plugins:
  email-workflows:
    automatedSenders: [npmjs.com]
```

The brain does not reply to mail. Reply drafting is not part of the shipped capability; see the [email-workflows README](https://github.com/rizom-ai/brains/blob/main/plugins/email-workflows/README.md).

## <a name="a2a"></a>A2A

To try one public question first, see [Ask another Brain](/docs/connect-brains).

A2A enables brain-to-brain communication.

It serves:

- Agent Card: `/.well-known/agent-card.json`
- JSON-RPC endpoint: `/a2a`

Local URLs:

```text
http://localhost:8080/.well-known/agent-card.json
http://localhost:8080/a2a
```

Deployed URLs:

```text
https://your-domain.com/.well-known/agent-card.json
https://your-domain.com/a2a
```

Basic config:

```yaml
plugins:
  a2a:
    organization: "Your Organization"
```

A2A can verify an exact domain for a one-shot call without saving it. To create a durable approved outbound contact, connect the remote brain by domain or URL and complete the returned confirmation:

```bash
brain tool agent_connect '{"source":{"kind":"url","url":"remote.example.com"}}'
```

List saved agents:

```bash
brain tool system_list '{"entityType":"agent"}'
```

Call an approved contact:

```bash
brain tool agent_call '{"agent":"remote.example.com","message":"What can you help with?"}'
```

Inbound trust is separate from outbound contact approval, and `agent_set_standing` sets each: `contact` (`approved` or `archived`) for whether this brain may contact the peer, `level` (`trusted` or `public`) for what the peer may read here. Archiving a contact also revokes its inbound trust; approving or restoring one never grants it. Trusted calls use RFC 9421 HTTP Message Signatures and peer keys published through `/.well-known/jwks.json`.

A2A also exposes the approved public directory at `/.well-known/agent-directory.json`. `agent_scan_directories` can walk approved peers' directories one hop and save unapproved second-order sightings for review.

`network_ask` asks the network as a whole: it picks the approved peers whose skills fit a question (at most three, or the two nearest when none fit), or, with `askAllApproved: true` under `plugins.agents`, every approved peer whatever its skills (the nearest first, still three at most), asks them in parallel with a 30 s budget each (`networkAskTimeoutMs`; a peer's answer is a model turn with retrieval, 15–25 s on the fleet), and returns every answer with its sources attributed to the brain that gave it. Each peer is asked for a brief answer from its own public content with citations. A peer answers at public level and its answer's sources travel back as a `sources` task artifact.

When the assistant proposes `agent_call` or `network_ask`, review the complete outgoing message and every recipient. Only the requester can authorize that delivery, once, in the same conversation. Use a personal sign-in for MCP chat: anonymous and shared service identities cannot approve peer messages. Use **Send**, confirm the specific MCP approval, or reply exactly `yes <approval-id>` on a supported messaging platform. A bare “yes” does not send. Changed recipients require a new review. Direct CLI and direct MCP tool calls still use their existing permissions; MCP `chat` is an assistant turn, not a direct tool call.

Being asked is bounded. Public A2A callers answer under a daily allowance kept in runtime state: `a2a.publicAsks` sets `perCallerPerDay` (60) and `tokensPerCallerPerDay` (300000) per caller domain, `perDay` (600) and `tokensPerDay` (3000000) for all public callers together, `tokensPerAsk` (150000) as the answer tokens each question holds against both token allowances while it is answered, and `enabled` as the switch that stops answering public questions at all. An answer settles its hold to the tokens it used, and a turn that ends without one releases it. A turn stopped for running out of time counts its whole hold, since what it used is not known. So questions asked together cannot spend past the day: once what is used and held reaches an allowance, the next question is refused until an answer settles. Holds live only in the process giving the answers, so a restart with answers in flight frees what they held; questions and settled tokens are kept. Unsigned callers share one anonymous allowance; trusted callers are not counted. A caller over its allowance gets a failed task whose message says why, which an asking brain treats as no answer.

Any brain may also search this brain's entries over the entity-sharing extension, with no model: it gets public, published entries, and shared ones too when this brain trusts it, each as its title, excerpt and page, never its text. Searches are bounded by the brain searched: `a2a.searchesPerCallerPerHour` (60) per caller domain, unsigned callers counted together, and every search also counts against the `a2a.publicAsks` daily allowance, trusted callers included. Past either, the answer is HTTP 429 `{ "error": "busy", "retryAfterSeconds": … }`, and an asking brain leaves that brain alone until then.

Manual smoke test:

```bash
curl http://localhost:8080/.well-known/agent-card.json | jq
```

## Chat REPL

Use `brain chat` for a local terminal conversation loop:

```bash
cd mybrain
brain chat
```

The chat REPL is useful for quick local testing because it runs against the same content, tools, permissions, and AI configuration as the brain instance.

## Troubleshooting

| Symptom                      | Check                                                                                                                                                      |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| MCP HTTP 404                 | Ensure the brain serves HTTP (the `web` bundle or `http.enabled`) and `mcp` is enabled. MCP HTTP mounts on the shared HTTP host.                           |
| MCP HTTP unauthorized        | For OAuth clients, clear stale client auth and repeat the browser/passkey flow. For local-only static-token mode, pass `MCP_AUTH_TOKEN` as a bearer token. |
| Discord bot does not respond | Check all three Discord credentials, Message Content Intent, bot permissions, `requireMention`, and `allowedChannels`.                                     |
| Slack app does not respond   | Check bot/app or signing-secret credentials, installed scopes, Socket Mode/webhook setup, `requireMention`, and `allowedChannels`.                         |
| `/ask` redirects to `/chat`  | Check [guest eligibility and budget status](#switching-guest-chat-on). Don't enable spending just to test access.                                          |
| No email is sent             | Check `MAIL_API_KEY` and `MAIL_FROM`; without them the brain logs a warning and the setup link.                                                            |
| Inbound mail does not appear | Check the `imap` block and credentials, and that `email-workflows` is added; unhandled mail waits in the mailbox.                                          |
| A2A card missing             | Ensure `a2a` is enabled and the brain serves HTTP, on its domain or locally.                                                                               |
| Remote CLI command fails     | Run `brain --remote <url> help`. Basic mode offers only `chat` and `confirm`; check authorization and mode for raw commands.                               |

## Related docs

- [Getting Started](/docs/getting-started)
- [brain.yaml Reference](/docs/brain-yaml-reference)
- [CLI Reference](/docs/cli-reference)
- [A2A interface README](https://github.com/rizom-ai/brains/blob/main/interfaces/a2a/README.md)
- [Multi-platform chat README](https://github.com/rizom-ai/brains/blob/main/interfaces/chat/README.md)
- [Web chat README](https://github.com/rizom-ai/brains/blob/main/interfaces/web-chat/README.md)
- [email-workflows README](https://github.com/rizom-ai/brains/blob/main/plugins/email-workflows/README.md)
- [Studio](/docs/studio)
- [Agent Discovery](/docs/agent-discovery)
