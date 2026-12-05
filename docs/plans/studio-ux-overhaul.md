# Plan: Studio UX overhaul

Last updated: 2026-12-05

## Status

**Phases 0–6 shipped; what is left is listed below.** Studio is arranged around what an operator comes to do, not around how the brain is built. Five fixed sections (Home, Library, Publish, Chat, Brain) replace the six areas, and a plugin places its pages with `section` on its workspace registration, never by adding a section (#1066). The editor gives the document the center, with the title as its heading, an inspector for properties, a derived address and draft recovery in the browser (#1064); it now opens on the writing with a live preview (#1140). Lists share one row grammar, with an Images view (#1065). Series is a group on the post, and a series or topic lists what it holds, answered by its plugin (#1070, #1075). Home replaces Overview and is built from attention items (#1076). Publishing is one board, Drafts → Queued → Published → Failed; a type's `publish` declaration names its `requiredFields`, content-pipeline refuses to queue or publish until they are filled, and Studio starts a new entry of a publishable type as a draft with them left empty (#1077). Site leads with the site itself, drawn by a `webpage` view block (#1107). Chat links what it names and sits beside the editor, grounded in the open entry (#1078, #1079, #1083). ⌘K is Studio's own palette, with Ask about the open entry, actions, pages and entries at the caller's visibility; a workspace action joins it with `palette: true` when it needs no input and no confirmation (#1091, #1093, #1094). Later Studio polish lives in [studio-ux-pass.md](./studio-ux-pass.md).

## What remains

- **Calendar and per-entry scheduling.** The pipeline schedules per type (cron), and nothing sets a per-entry time yet. The Publish board gains a Scheduled state and a calendar view of scheduled and published items.
- **A general lifecycle declaration.** An entity type declares its states and the transitions its owning plugin runs, and the host draws the path of lights and the primary transition button from it. content-pipeline declares it for posts, social posts and newsletters, and action-board for action items. The board uses content-pipeline's declared publication actions directly until then. Types without a lifecycle show no path.
- **Palette actions that need input or a confirmation.** Publish this and Invite someone still live on their pages. Actions about the open entry come from what its type can do (publish, refine), beyond Ask.
- **A Recent group** in the palette before anything is typed. It now shows Actions, Pages and Entries.

## Decisions

- **Extensibility:** the host fixes the sections; plugins declare which section their pages belong to and cannot add sections.
- **Status as action:** the status field is read-only in the editor; status changes only through the Publish/Queue control, which the owning plugin's lifecycle runs.
- **Draft recovery:** unsaved edits are kept in this browser only, per person, per brain and per entry, and never synced. They are cleared on a successful save, on Discard, on logout and after 7 days. Fields that hold credentials are never stored.

## Boundaries

- Authorization, persistence, search, conflict detection and the pinned content hash stay server-owned.
- Declarative workspaces keep the closed host-rendered vocabulary. New contribution points (lifecycle, calendar) extend that vocabulary; none accepts browser code.

## Validation

- Mounted UI tests and editor workflow tests for each changed flow, written before the change, and the `bun run visual:console --surface-prefix=studio- --a11y` matrix at desktop, tablet and phone in both themes.
- Manual screen-reader and focus checks for the editor, Home and the docked Chat panel, plus the accessibility audit's outstanding manual items: announcements, focus order and restoration, obscured content, dialog background isolation and the contrast cases axe marks incomplete.
- Release-candidate verification with a working AI provider and configured site-launch URLs. Placeholder credentials exercise failure recovery, not successful AI turns, and local QA is not deployed-fleet acceptance.
