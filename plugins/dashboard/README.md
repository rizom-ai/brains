# @brains/dashboard

The anonymous Dashboard opens with the owner's introduction and an illustrated
overview. On phones, whole branches open **Knowledge**, **Network** and **Skills**.
With a fine pointer, individual marks also open their public records.
When there are no connections, published answers
can take their place; a citation is never a connection. The lines group records
by kind, not by semantic distance. Search and the complete reading indexes sit
behind the overview. Native fragment links work without JavaScript or embeddings.

**Knowledge → Follow a word** appears when records in different collections share words. It
shows the actual wording in titles, descriptions, examples, tags and answers,
not inferred associations. Visitors can edit and copy advertised examples
without sending them to chat. Up to 12 ranked published answers come from FAQ;
works come from public, published posts, decks and projects with site routes
(up to 200 per type). A work linked by a published answer takes precedence over
the newest year. A skill example naming its format is preferred when available.

**Knowledge** uses the shared site atlas terrain to show public entries and topics.
Selecting a topic highlights its entries and links back to the reading.
**On this map** resolves entity keys to public works, skills, answers and active
published references. **Further reading** matches the topic phrase in other
public titles or excerpts. A matching label never establishes map membership.
**Network** uses the Rizom Ask branching map. Only approved Brains count as
connections; hollow marks are pending review. The nearest-first list also
identifies sightings and archived records. Profiles can link to the approved
Brain’s HTTPS origin and pair a public skill with a local reading when both
excerpts contain the highlighted word. Neither map needs chat enabled.
The footer links to the published site when available and to **About & connect**.
**Back to top** appears only on scrollable pages and keeps the current reading open.
**About & connect** lists ownership and public contact routes. The runtime version and
public checks are under **System status**. The menu also offers sign-in and the climate switch.

With `plugins.dashboard.ask: true` (default `false`) and a route serving the
`ask` role, opening **Ask** mounts the guest conversation from
`/ask/assets/`. Web Chat owns admission and keeps the conversation mounted
when the invitation closes. Otherwise the invitation links to an available
public Ask route. No chat invitation appears when neither option is available.

**Use in Ask** and reading actions open an editable, unsent draft. Browsing,
editing and copying do not start a guest session. Only **Open Ask** hands the
question to Web Chat; sending is a separate action. For same-origin navigation
the tab passes a one-use draft valid for 60 seconds, never the text in a URL.
Other origins or unavailable tab storage use copy and paste instead.

The Dashboard registry accepts only `DeclarativeOperatorWidget` registrations.
Plugin packages declare widgets with `defineDashboardWidget()` from
`@rizom/brain/services`; the runtime scopes IDs, validates data and views, and
registers them after plugin setup. Public definitions feed the fixed skills and
map slots rather than appending generic cards to the profile. Trusted and Admin
definitions are automatically re-homed into Studio's Home through
the same semantic registration, so providers do not duplicate views or depend
on either host.

Every card request loads entity counts at Public visibility and invokes only
Public widget callbacks with an anonymous Public caller. The anonymous page
uses a public identity masthead with Ask and sign-in actions rather than a
cross-product console switcher. When Studio is installed, an active session
enters Studio directly; `?view=public` is the explicit public-preview escape
from Studio's identity menu. Restricted endpoints, interactions, internal
paths, private diagnostics, operator activity, and widget data do not enter
the card.

The host owns all markup, styles, browser behavior, routes, map renderers,
accessibility, and responsive layout. Widget authors provide no React
component, HTML, CSS, script, renderer key, or internal URL. The closed semantic
protocol includes stats, facts, notices, links, lists, tables, tabs, filters,
matrices, spatial views, groups, flows, meters, progress, series charts, and host-resolved
launch intents.

The Dashboard uses the configured site’s theme tokens and fonts, including instance overrides, without its page layout. It falls back to Rizom when no site theme is configured. Studio always uses Rizom. **Studio → Publishing → Site → ••• → Dashboard appearance** previews the public content. Only an administrator can read or update `/api/console/appearance`; saves require same-origin JSON and the current revision. The Dashboard stores the introduction, logo and cover IDs, and optional featured record IDs in per-brain runtime state. The picker uses the same anonymous data as the overview. Saves reject unavailable choices, and withdrawn records automatically drop out of the public portrait. The public image route accepts only a selected slot and matching revision and rechecks public visibility on each read. Appearance settings cannot supply CSS, remote image URLs or private Library previews.

The host serves its CSS, interaction controller, and resolved theme CSS from
same-origin content-addressed URLs under `<routePath>/assets/`.

See:

- [`docs/external-plugin-authoring.md`](../../docs/external-plugin-authoring.md)
- [stable authoring ledger](../../docs/public-release/AUTHORING_API_0.2.md)
- [checked operator fixture](../../packages/brain-cli/test/fixtures/public-authoring/operator-surface/src/index.ts)
