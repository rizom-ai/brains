# Onboarding emails and the AI tools page

## Status

In progress. Both parts shipped in `@rizom/brain@0.2.0-alpha.486` (#514, #516): the Account AI tools tab with six client cards, and personal onboarding emails that link to it. Two clients are verified against deployed brains (5 December): Claude's cloud connector reaches `smoke.rizom.ai`, and Claude Code reaches `yeehaa.io` over MCP. Remaining: ChatGPT, Cursor, VS Code and an `mcp-remote` bridge. Copy and layout are drafted in [../onboarding-ai-tools-mockups.html](../onboarding-ai-tools-mockups.html).

## Current state

- Studio's Account has an AI tools tab (`plugins/studio/ui-react/src/account/ai-tool-clients.ts`) showing the brain's MCP address and one card per client: Claude, ChatGPT, Claude Code, Cursor, VS Code, and other MCP clients.
- `renderOnboardingEmail` (`shell/auth-service/src/onboarding-emails.ts`) greets the person by name when known, states the brain's purpose when one is set, and links to chat, Studio and the AI tools tab at the paths the brain serves.

## Decisions

### An AI tools tab in Account

The Studio Account workspace (`studio:account`, open to every signed-in user) has an **AI tools** tab next to Profile, Sign-in & sessions, Linked identities, Personal settings and Drive. Connecting a client is personal: the client acts as the signed-in user, with that user's access.

The tab shows the brain's MCP address with a copy button, what a connected tool can do (talk to the brain as the user does in chat, within the user's access), and one card per client:

| Client                   | Steps on the card                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Claude (desktop and web) | Settings → Connectors → Add custom connector; name it with the server name; paste the address; sign in with the passkey.                                                                                                                                                                                                                                                                                                                                        |
| ChatGPT                  | Settings → Apps & Connectors → Advanced → Developer mode; Create; name it; paste the address; choose OAuth; sign in.                                                                                                                                                                                                                                                                                                                                            |
| Claude Code              | `claude mcp add --transport http <name> <address>` with a copy button; then start Claude Code, run `/mcp`, choose the server and sign in.                                                                                                                                                                                                                                                                                                                       |
| Cursor                   | Cursor Settings → MCP → Add new global MCP server, or the `~/.cursor/mcp.json` entry `{"mcpServers": {"<name>": {"url": "<address>"}}}` with a copy button, plus how to merge it into an existing file; sign in when Cursor asks.                                                                                                                                                                                                                               |
| VS Code                  | Command Palette → `MCP: Add Server` → HTTP → paste the address → name it → Global; or the user configuration entry `{"servers": {"<name>": {"type": "http", "url": "<address>"}}}` from `MCP: Open User Configuration`, plus how to merge it; sign in when asked.                                                                                                                                                                                               |
| Any other MCP client     | The settings to enter: the name, type remote Streamable HTTP (not stdio or SSE), the address as URL, OAuth with API key, token, client ID and secret left empty (the client registers itself). Then: the brain's "Authorize <client>?" page, approved with the passkey; the client gets the `chat` and `confirm` tools. For clients that only run local stdio servers or ask for an API key: an `npx -y mcp-remote <address>` bridge config with a copy button. |

The address, Claude and ChatGPT are always visible: they cover most people and need only the address and a passkey sign-in. Claude Code, Cursor, VS Code and any other MCP client sit in one collapsed section, **Developer tools and other clients**, shown in full when opened: commands, configuration snippets with merge instructions, the `mcp-remote` bridge and protocol details. Cards have no further collapsing.

Every card uses the same server name, derived from the brain's host with dots replaced by dashes (`becca.rizom.ai` → `becca-rizom-ai`), so a person connected to several brains keeps one entry per brain. Snippets that live in a shared configuration file say to add only this server's entry when the file already lists others.

The cards are one typed list in the Studio account UI; adding a client is one entry. Commands and config snippets are shown exactly as they are copied: JSON pretty-printed over several lines, never wrapped inside a token, scrolling horizontally when wider than the card. A client stays on the tab only once it has been connected to a deployed brain and completed the passkey sign-in; those checks are outstanding for all six. Client steps follow each vendor's current settings labels and are rechecked when a card is added or changed.

The address comes from the registered `mcp` interaction (`interfaces/mcp/src/mcp-interface.ts`), resolved against the issuer origin and passed to the Account bootstrap as `mcpUrl`. Without an HTTP MCP interaction the tab is not rendered.

The tab is deep-linkable: `?section=ai-tools` on the Account workspace URL opens it.

### Shorter, personal emails

- **Greeting.** When the auth anchor is a person and its profile name resolves, the anchor email says "Hi Becca, your brain is ready" (subject "Becca, your brain is ready"). Team and organization anchors, and unnamed ones, keep "Your brain is ready".
- **Purpose.** Invitations carry the brain character's purpose as "What it’s for: …". The anchor setup email has no purpose line: it only goes to brand-new brains, whose character is still the brain model's stock one, and a seeded stock character cannot be told apart from a customised one.
- **MCP section.** The connection steps leave the email. One paragraph remains: the AI tools you already use — Claude, ChatGPT, Cursor and others — can work with the brain directly; Account → AI tools has the address and the steps for each one. It links to the deep link above.
- **Links from the brain.** Chat, Studio and AI tools links are resolved at send time from the brain's registered `chat`, `studio` and `mcp` interactions, through shared ids and the `studioAiToolsHref` builder in `@brains/contracts`. AI tools needs both Studio and MCP. A link whose target is not registered is left out with its sentence.

`AuthInvitationService` takes a `getOnboardingContext` option: `AuthRuntime` supplies the brain name and `AuthServicePlugin` supplies the purpose and links through a `getOnboardingDetails` option, read at send time so resends and recovered deliveries carry them. The anchor setup email reads the same details in `AuthServicePlugin`.

## Remaining

1. Verify on `bun start:personal` in `packages/brain-cli`: sign in, open the deep link, and connect Cursor, VS Code and an `mcp-remote` bridge to the local brain.
2. Verify ChatGPT's connector against `smoke.rizom.ai`: it reaches the brain from OpenAI's servers, so it cannot use a local brain. A client whose sign-in fails is removed from the list.
