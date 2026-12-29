# @brains/linkedin-publishing

The Anchor's LinkedIn connection for publishing. The brain's LinkedIn publisher (`social-media`) asks for the token at publish time, so a new connection applies to the next post without a restart. The Anchor's agent reads the connection with `linkedin-publishing_status` and disconnects it with `linkedin-publishing_act`, asking first; connecting stays in Studio.

## How it works

The Anchor connects LinkedIn from the **LinkedIn** workspace in Studio's Publish section. The plugin runs LinkedIn's authorization-code flow for `openid profile w_member_social` against the brain's own LinkedIn app:

1. **Connect LinkedIn** opens `/linkedin/publishing/oauth/start`, which requires the Anchor's session and sends them to LinkedIn's consent page with a single-use state that expires after ten minutes.
2. LinkedIn returns to `/linkedin/publishing/oauth/callback`. The callback accepts the state only once and only from the session that started the flow, exchanges the code server-side, stores the token in the Anchor's account settings, encrypted, and records which account connected. The token never reaches the browser.
3. The Anchor lands back in the workspace, which shows when the connection ends and **Disconnect LinkedIn**.

The plugin answers `linkedin-publishing:token` in every process: the token while the account that connected is still the active Anchor and the token has not expired, otherwise `not-connected` or `expired`.

## Setup

```yaml
add:
  - linkedin-publishing
```

The plugin takes no configuration. An Admin enters the LinkedIn app in Studio under **Brain → Connections → LinkedIn posting**:

- **Client ID** and **Client secret**, from the app's Auth tab. The form shows the redirect URL to add there.
- **Page number**, to post on an organization's page instead of the Anchor's profile. It is the number in the page's admin address.

| Posts appear on        | Products the LinkedIn app needs                  | Consent asks for                 | Who connects                        |
| ---------------------- | ------------------------------------------------ | -------------------------------- | ----------------------------------- |
| The Anchor's profile   | Share on LinkedIn, Sign In with OpenID Connect   | `openid profile w_member_social` | The Anchor                          |
| An organization's page | Community Management API, which LinkedIn reviews | `w_organization_social`          | The Anchor, as an admin of the page |

For the Anchor, **Save and connect LinkedIn** saves the app and goes straight to LinkedIn's consent. Another Admin can save the app; the Anchor then connects from the LinkedIn workspace.

The app is kept encrypted on the brain, which needs `BRAIN_ENCRYPTION_KEY`, and read at each use, so a change applies without a restart. A token counts only for the app and page it was issued for: after either changes, the Anchor connects again. Pausing the app stops LinkedIn posts.

LinkedIn invalidates an app's earlier tokens when it is asked for different scopes, so the profile import needs an app of its own. LinkedIn tokens last 60 days; reconnecting before they expire skips LinkedIn's consent screen.
