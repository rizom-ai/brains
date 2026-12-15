# @brains/dashboard

Public brain card fed by public declarative data. The Knowledge tab presents public topic projections as a quiet semantic atlas with ranked territory detail rather than exposing internal diagnostics.

The Dashboard route is anonymous-facing and renders four tabs: **Overview**,
**Knowledge**, **Network**, and **System**. With `plugins.dashboard.ask: true`
(default `false`) and a route serving the `ask` role (Web Chat's guest Ask),
an **Ask** tab follows Overview and mounts the guest conversation from
`/ask/assets/`; guest admission belongs to Web Chat. Overview explains the
brain's public identity and ownership boundary, lists public contact doors and
entity holdings, and shows advertised skills in the mockup's fixed four-card
composition. Knowledge renders the public topic/corpus projection as a semantic
map; Network renders the public agent directory as a proximity map. System is
always last and summarizes public surface availability, map freshness, runtime
metadata, and render-time checks without exposing private operations.

The Dashboard registry accepts only `DeclarativeOperatorWidget` registrations.
Plugin packages declare widgets with `defineDashboardWidget()` from
`@rizom/brain/services`; the runtime scopes IDs, validates data and views, and
registers them after plugin setup. Public definitions feed the fixed skills and
map slots rather than appending generic cards below Overview. Trusted and Admin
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

Dashboard and Studio use the self-contained Rizom console design, independent of the website. **Studio → Brain → Appearance** previews the public heading. Only an administrator can read or update `/api/console/appearance`; saves require same-origin JSON and the current revision. The Dashboard stores the accent, introduction, logo and cover IDs in per-brain runtime state. The public image route accepts only a selected slot and matching revision and rechecks public visibility on each read. No custom CSS, remote image URLs, or private Library previews are served.

The host serves its CSS, interaction controller, and shared Rizom theme CSS from
same-origin content-addressed URLs under `<routePath>/assets/`.

See:

- [`docs/external-plugin-authoring.md`](../../docs/external-plugin-authoring.md)
- [stable authoring ledger](../../docs/public-release/AUTHORING_API_0.2.md)
- [checked operator fixture](../../packages/brain-cli/test/fixtures/public-authoring/operator-surface/src/index.ts)
