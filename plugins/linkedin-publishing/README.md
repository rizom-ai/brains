# @brains/linkedin-publishing

The Anchor's LinkedIn connection for publishing. The brain's LinkedIn publisher (`social-media`) asks for the token at publish time, so a new connection applies to the next post without a restart. The Anchor's agent reads the connection with `linkedin-publishing_status` and disconnects it with `linkedin-publishing_act`, asking first; connecting stays in Studio.

## How it works

The Anchor connects LinkedIn from the **LinkedIn** workspace in Studio's Publish section. The plugin runs LinkedIn's authorization-code flow for `openid profile w_member_social` against the instance's own LinkedIn app:

1. **Connect LinkedIn** opens `/linkedin/publishing/oauth/start`, which requires the Anchor's session and sends them to LinkedIn's consent page with a single-use state that expires after ten minutes.
2. LinkedIn returns to `/linkedin/publishing/oauth/callback`. The callback accepts the state only once and only from the session that started the flow, exchanges the code server-side, stores the token in the Anchor's account settings, encrypted, and records which account connected. The token never reaches the browser.
3. The Anchor lands back in the workspace, which shows when the connection ends and **Disconnect LinkedIn**.

The plugin answers `linkedin-publishing:token` in every process: the token while the account that connected is still the active Anchor and the token has not expired, otherwise `not-connected` or `expired`.

## Configuration

Publishing needs its own LinkedIn app, with the **Share on LinkedIn** and **Sign In with OpenID Connect** products. LinkedIn invalidates an app's earlier tokens when it is asked for different scopes, so the profile import's app cannot also hold this connection.

```yaml
add:
  - linkedin-publishing

plugins:
  linkedin-publishing:
    oauth:
      clientId: ${LINKEDIN_PUBLISHING_CLIENT_ID}
      clientSecret: ${LINKEDIN_PUBLISHING_CLIENT_SECRET}
      redirectUri: https://your-brain.example/linkedin/publishing/oauth/callback
```

### Posting as an organization

Set `organizationId`, the number in the page's admin URL (quoted), to post on an organization's LinkedIn page instead of the Anchor's profile:

```yaml
plugins:
  linkedin-publishing:
    organizationId: "12345"
    oauth: # as above
```

The app then needs the **Community Management API** product instead, which LinkedIn reviews. Consent asks for `w_organization_social` only, and whoever connects must be an admin of the page. The token answer carries the organization, so `social-media` needs no `organizationId` of its own. The two modes keep separate connections: after a switch, the Anchor connects again.

Without `oauth` the plugin registers nothing. Account settings need `BRAIN_ENCRYPTION_KEY`. LinkedIn tokens last 60 days; reconnecting before they expire skips LinkedIn's consent screen.
