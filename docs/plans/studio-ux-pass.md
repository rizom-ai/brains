# Studio and dashboard UX pass

The phone pass (#1117–#1128) made Studio and the dashboard consistent. A full UX check of current main then looked past consistency: does each screen tell people where they are, what an action will do, and what happened. It covered all 819 captures (every screen, at 390, 768, 1024 and 1440, in both climates), axe on every Studio capture and, run by hand, on the dashboard.

This plan fixes what it found, and what the Studio overhaul left, in eleven phases, one PR each, each taken through to smoke. Phases marked **mockup** start with a mockup in `docs/plans/studio-ux-pass-mockups.html` that is agreed before code. Product decisions are listed per phase; each is settled before its phase starts.

## Phase 1: actions say what they do

Done: Refine names entries on the site behind a destructive button (#1221); deleting a conversation reads as destructive, and why it waits is on screen (#1223); confirming and destroying are separate flags (#1228); the agent row opens the agent card (#1232); a refused save says what to do (#1233); the navigation keeps its mark where you are (#1234); a failed job opens the page that can fix it (#1235).

No mockup: the patterns exist (danger variant, `ConfirmDialog`).

- Refine removes the picked entries, published ones too, behind a plain primary "Refine". It names no consequence and says nothing about live entries. `studio-refine.tsx` (ConfirmDialog, no `confirmVariant`).
- Deleting a conversation is a ghost button beside Rename and Archive; "Delete permanently" is a ghost button too. When deleting is blocked, the reason is only a `title` tooltip. `studio-chat-thread-head.tsx`.
- Publish site is drawn as a danger button: `actionVariant` in `operator-view-actions.tsx` makes every action with a confirmation "danger". Confirming and destroying become separate flags.
- The dashboard's agent row links to `/a2a`, which answers a browser with 405. `overview-panel.tsx` (ContactCard).
- After a failed save the title keeps an old server issue with no "Last save:" prefix, and the footer reads "Validation failed Your draft is unchanged". `heading-title.tsx`, `editor-status.tsx`.
- The desktop navigation moves the current-page mark to a section you only browse; collapsed, the rail points at the wrong section. `use-navigation-tree.ts` (`browsingArea ?? currentArea`).
- "Site build failed" on Home leads to History, which repeats it with no diagnostics and no retry. `plugins/studio/src/home.ts`.

Decisions:

- Refine on a published entry: allowed with a warning, or refused?
- Where the agent row leads: the agent card, or a connect page?

## Phase 2: the top bar and the account menu (mockup): shipped in #1133

Besides the defects below, the bar gets a new visual design. The mockup draws three directions (A. Path, B. Instrument strip, C. Floating command) and one account menu. C. Floating command is chosen.

Built as drawn, with three departures:

- On a phone the account sits beside the search capsule on the second line, so the first line is the page's alone. On an entry, the back, the title, Save and the menu need the whole width.
- On a phone the account menu drops down full width under the bar rather than rising as a sheet. A sheet would need a dialog in place of the menu, and the menu's keyboard and screen-reader behavior would go with it.
- "Public site" appears only for a brain with the site builder and a public address, so local test apps don't show it.

The phone header is now two lines, about 115px. The harness's phone budget, scroll padding and page-start checks measure from that.

- On a phone and a tablet (≤900px) there is no command palette and no climate switch: both are hidden and nothing else opens them. `studio-chrome.styles.ts` (`command`, `climate`).
- Under a page with a way back, the account button is hidden, so the account is reachable only from top-level pages.
- The desktop bar says "ROVER COLLECTIVE / STUDIO" and the sidebar head says "STUDIO" again. The location is one word ("Home", "Account"), while a tablet shows "Library · Field notes".
- The sidebar foot's "Commands" repeats the bar's search.
- The climate button is an unlabeled "◐".
- The account menu holds three items: Account, View public dashboard, Sign out. It has no climate, no commands, no link to the site. "View public dashboard ↗" opens in the same tab.
- The avatar is initials in mono at every width; the menu shows name and role only once opened.
- The harness never captures the account menu open.

## Phase 3: the editor writes with live preview (mockup)

Done: live preview (#1140), the writing tools (#1143), images (#1154), links to entries (#1159), the link conversion (#1161), Details in plain words (#1170) and drafts that save as you type (#1171). Still to do: run the link conversion on each brain, its report reviewed first.

The editor works only for people who write Markdown. It opens on the Markdown source. The Preview, which looks like the page, is read-only. Nothing helps with formatting: no toolbar, no ⌘B or ⌘K, no `/` menu. Nothing puts an image or a link in the text: paste and drop do nothing, and only the cover image has a picker. `body-editor.tsx` (Source, Split, Preview); `App.tsx` opens on `"source"`.

Live preview, as Obsidian draws it, is chosen over rich text. Formatting renders as you type. The marks show faintly only on the line being edited, and the file stays byte for byte what was typed. A rich-text editor would rewrite the Markdown on save, against what Git sync, Obsidian and Neovim rely on. It builds on the CodeMirror editor Studio already has. The mockup is the editor section of `studio-ux-pass-mockups.html`.

- The editor opens on the writing. The plain Markdown stays one step away, quietly: M↓ at the end of the formatting bar or ⌘/ on a desktop, "Show Markdown" in the ••• menu on a phone. Studio remembers each person's choice.
- A formatting bar, a `/` menu (heading, lists, checklist, quote, image, link to an entry, divider), and ⌘B and ⌘I. ⌘K with text selected adds a link; with nothing selected it opens search, as everywhere in Studio.
- Selecting text offers a small bar: bold, italic, link, quote, Ask.
- Images by paste, drop or the picker; each becomes an image entry, with its caption.
- Links to entries by searching their titles, or to a web address.
- On a phone the tools sit above the keyboard; adding an image is a sheet.
- Details in plain words:
  - Web address, with the site's address before it.
  - Summary, with "Write one for me".
  - Series and topics.
  - The cover image as one group, saved with the entry.
  - "On the site", saying what a draft means.

  This takes the editor's items from phases 7 and 9.

Built in four PRs, each through to smoke:

1. Live preview and the quiet Markdown toggle. The writing view draws headings, emphasis, links, quotes, bullets, checkboxes (tick to toggle), rules, fenced code in its language's colors and tables as tables. A table shows its Markdown while the cursor is in it. Read-only entries keep the rendered page. Split and Preview are gone; on a phone the panes are the writing and Details.
2. The formatting bar, the `/` menu and the shortcuts.
3. Images and links: paste, drop, the picker; links to entries by searching their titles, or to a web address.
4. Converting existing links to entries to the one form, per brain, dry run first.
5. Details in plain words, and drafts that save as you type.

Links to entries have one form everywhere: `[[type/id|words]]`. The vault mirrors the brain's folders (`post/notes-from-the-rhizome.md`), so Obsidian follows these links as they are. Studio draws and follows them, the editor writes them, and the site turns them into the entry's page address, or plain words where the entry has no page. A short `[[id]]` typed in Obsidian is understood (matched by file name, as Obsidian does) but left as typed. Renaming an entry's id breaks links to it; changing its title does not. Existing links to entries are converted by an action run per brain: it first reports what it would change and what it cannot resolve, and rewrites nothing until the report is reviewed. External links stay as they are.

Decided:

- Drafts save as you type ("Saved just now"). A published entry changes on the site only through Publish.

## Phase 4: the account page (mockup)

Done: one scrolling page with an index (#1246), sessions named by browser and device (#1255), passkeys renamed (#1256). Personal settings are one section per plugin; the only real one today is LinkedIn's token, so the mailbox in the mockup lives only in the visual fixture.

The mockup is "The account page" in `studio-ux-pass-mockups.html`: one scrolling page with an index, not four tabs. It needs two things from the server: sessions keep the browser and device they signed in from, and a passkey can be renamed.

- At 1440 the page is a 480px form in a 1,136px column, under a rule that runs the full width.
- "Your account" in the head, "Account" in the bar.
- The "not shared services" disclaimer appears in the page intro, the tab intro and the section intro.
- On a phone the four tabs scroll, and "Personal settings" starts off screen as "Pe…".
- Save name is outlined and Save settings is filled; both are always enabled. The editor's rule (outlined until there is something to save) applies.
- Sessions are named "This session" and "Browser session", with no device or browser. Dates are mono "1 Jan 2025, 00:00 UTC". "Your final passkey is protected from revocation" is jargon. "Access changes require an Admin." sits above the session buttons it doesn't govern.
- Passkeys can't be renamed.
- Linked identities heads "email" in lowercase (`kind={channel.type}`) and offers no way to link or unlink.
- Personal mailbox doesn't say what the brain does with it. Remove sits beside Save, with no confirmation.

Decided:

- Linked identities stay read-only here, shown plainly ("Email" and the address), with the note that an admin links or unlinks them. Linking yourself needs proof that you own the channel, a flow that does not exist yet; an admin attaching it is the trust check today. Revisited in the last phase.

## Phase 5: the dashboard tells the truth and can be read

Done: status signals agree and Ask follows the web chat (#1259); muted text and an 11px floor on the dashboard (#1266) and on sites (#1268); text on accents and darker greens (#1275); legends draw the map's own marks (#1282); archived agents marked, not faded (#1285); every map label at AA with a halo (#1289); site map labels at 11px at every width (#1292); maps work from the keyboard with a list of agents, and axe checks every dashboard surface (#1293). Left for a decision: rizom.ai's light brass as small text (3.05–3.36:1).

No mockup.

- Status signals disagree. Overview's "alive" is always green. Ask and the Chat row stay when Chat is off. A coming-soon surface counts as down in "3 / 4 online" while the verdict says all is well. "published" is always complete. Every check's "Updated" is the render time. `overview-panel.tsx`, `public-header.tsx`, `system-panel.tsx`, `plugin.ts`.
- Contrast fails WCAG AA in both climates. Dark muted text is 4.41:1, from `--color-text-light` at 46% alpha (`app-theme-default.css`). In paper the footer, map labels and stat labels are 3.5–3.9:1.
- Text that carries meaning goes down to 6.5px: map summary labels, coordinates, badges, table heads. The floor is 11px.
- The map legends pick markers from label text, not from how the map draws the category. "High signal", "Background", "Discovered" and "sighting" don't match. `map-legend.ts`.
- On a phone the map pans can't be scrolled from the keyboard (`scrollable-region-focusable`). The agent-discovery widget focuses `<g>` nodes inside `role="img"`, and no text list of agents exists.
- The harness runs axe only on `studio-*`, so the dashboard is never checked. `studio-chat-image-preview-a11y.json` has a fixed name, so every width overwrites the last.

## Phase 6: the dashboard explains itself (mockup)

Done: plain words, counts that add up, labels that stay near their topic, and linked rows marked (#1296).

- On a tablet the knowledge map renders at about 0.48 scale, so territory labels are about 4px and the map is letterboxed. At 1440 they are about 9px.
- Dense atlas labels run under the "→ Practice" coordinate. They are cut to identical prefixes, drift from their territory, and show "+ 12 smaller territories" when all tie.
- Jargon goes unexplained: semantic atlas, projection, territories, strata, constellations, agents in reach, federation open, High signal. The central node is "Brain identity" in one renderer and "Rover identity" in the other. "What is this" never says what a brain is.
- Empty maps keep their legend and repeat their zeros, and the copy is passive. An empty network reads amber "Waiting", like a fault, and doesn't say how to connect.
- System says "236 entities" four times and "fine" seven ways.
- Linked rows look exactly like plain rows. The only cue is a hover color, which touch never gets.
- Counts don't add up: "What I hold" shows the top four types with no "+1 more", and the map maps 15 of 236 without saying so.

Decision:

- The plain words for the dashboard's map and network terms (the mockup proposes them).

## Phase 7: plain words in Studio

No mockup. One vocabulary, applied everywhere.

Done: #1283 (labels in sentence case, one name per type from the site's labels, read-only values in words, schema descriptions as hints, Skill examples as sentences, Chat details, Properties summary, Sync, Inbox, Memory and date wording).

- Internal ids and raw values on screen:
  - `studio-entry · posts:field-notes` (`studio-chat-context-panel.tsx`)
  - `image/recovered-cover` with an "image entity" hint (`entity-fields.tsx`)
  - raw enums and ISO dates in read-only fields (`read-only-value.tsx`)
  - "Git status: M · working tree", "Health: attention" (directory-sync workspace)
  - "Saved through the entity service." (`editor-status.tsx`)
  - "Read-only structured field"
  - "Summarize body" where the body is called Story or Guidance
- The System Properties summary takes the first three fields. That shows the hidden Default Hash and drops SWOT's Threats (`studio-editor-pane.tsx`).
- One thing, several names:
  - an entry type is "Field note" in Library but "Post" in Publishing and Site (raw `entityType` in `content-pipeline/src/lib/studio-workspace.ts` and `site-builder/src/lib/site-workspace.ts`)
  - Inbox says urgency and priority
  - the conflict card says manuscript and entry
  - Memory says Holds and Replaced against Still holds and Overturned
- Dates: Memory uses en-US; everything else is day-first.
- Labels: generated labels are Title Case ("Discovered At", "Site Info"); written ones are sentence case. `formatLabel` in `shared/utils/src/string-utils.ts`. "Brain" is capitalized in some descriptions only.
- Kind hints ("tags", "values") sit beside labels that already say what they hold. Skill Examples, which are sentences, are edited as tags.
- Schema `.describe()` text never reaches the form: `FieldDescriptor` has no description (`api.ts`, `plugins/studio/src/config.ts`).
- Chat details says "No sources or attachments" under a linked context, while the thread holds an attachment.

## Phase 8: open items and lists on a phone (mockup)

Done: #1286 (open items take the screen, Inbox and Board items complete, picked count in the bar, list chrome on a phone, Ask's send, Save in the bar, Chat's entry link, media counts, chart markers named).

- An opened Inbox or Memory item keeps the list's stats, filters and pager above it; on Memory the item starts about 380px down.
- The Inbox item loses the sender, time and priority its row showed. "Done" reads as a status.
- An opened Board card can't be moved and has no Open in editor or Conversation summary. The bar still offers New card, and the text box repeats the title.
- Playbook, Prompt, SWOT and agent entries never show which entry is open (`heading-title.tsx`, `studio-page-head.tsx`).
- While picking for Refine, the bar title collapses to a stray "|" (`studio-library-pane.tsx`).
- A 45–80px empty band sits under the bar on list pages: the head row keeps `minHeight: 44` with nothing in it.
- Ask's send button sits at the bottom left (`studio-chat-composer.tsx` with `allowFiles={false}`).
- Truncation hides meaning: "Brain Charac…" beside Save changes, and Memory's Kind reads "Decisions and insi".
- Library controls take three rows: Compact alone, the count twice ("54 entries", "1–25 of 54"). The Library sheet shows no count for Images.
- Chat's "↗" in the bar never names the entry it opens.
- Traffic's publish marker is explained only in an SVG `<title>`, and is near invisible in dark.

## Phase 9: tablet and desktop layout (mockup)

Done: #1287 (filter panels open in place, pressed controls filled rather than ringed, conflict card folds and offers Use latest version and Keep mine, form hints (Delivery label and mode), Add a person's selects match, tag chips in line, Images tiles, columns, title and delete, form width capped, list rows within reach, Home badge counted once, cover image fields tucked, Chat's About link, format bar wraps). Left for a decision: Add a person and counts on every Administration tab; one Properties pattern for every entry.

- Library's filter panel covers the one result it filtered to; Chat's covers the open conversation's title.
- The conflict card floats over Properties and can't be minimized. "Use latest version" and "Keep mine" sit one dialog deeper.
- "Add a person" uses native selects; every query bar uses the styled one. Delivery label and mode have no hint.
- Tag chips: the × and + sit below the baseline, and the add chip is twice the chips' height.
- Images: the selected ring clips the tile's label. At 1440 the grid leaves a 220px gap. The detail panel has no title and no delete. The empty alt-text note confuses.
- Form fields run about 1,285px wide at 1440, and row actions sit about 1,100px from their title.
- Playbook, Prompt and SWOT fold Properties into a disclosure while a field note gets a side inspector. At 768 the field-note editor drops the section bar the others keep.
- Administration: "Add a person" is on Invitations only, the tabs carry no counts, and Home's badge counts inbox items twice (`studio-navigation-model.ts`).
- Account save buttons, chat header truncation at 768, a pill that repeats the title, and "↗" for in-Studio links.
- Compact's on state looks like a focus ring.
- Entry Details nests the cover image's own Title, Alt text and "Save image details" among the entry's fields.

## Phase 10: the Publish board schedules, and types declare their lifecycle (mockup)

In progress: per-entry times and the Scheduled column (#1288), the calendar (#1290), and lifecycles declared by workspaces and drawn on the entry (#1294). Still to do: action-board declaring the lifecycle of action items.

Left from the Studio overhaul, which arranged Studio in five sections and made publishing an action.

- The pipeline schedules per type (cron), and nothing sets a per-entry time yet. The Publish board gains a Scheduled state and a calendar view of scheduled and published items.
- An entity type declares its states and the transitions its owning plugin runs, and the host draws the path of lights and the primary transition button from it. content-pipeline declares it for posts, social posts and newsletters, and action-board for action items. Until then the board uses content-pipeline's declared publication actions directly. Types without a lifecycle show no path. The declaration extends the host-rendered vocabulary and accepts no browser code.

## Phase 11: the palette does more

Done: #1291 (Recent first before typing; actions that ask for something open their page with the form; Invite someone; Publish this for the open entry).

- Actions that need input or a confirmation join ⌘K: Publish this and Invite someone still live only on their pages.
- Actions about the open entry come from what its type can do (publish, refine), beyond Ask.
- Before anything is typed, a Recent group comes first; the palette now shows Actions, Pages and Entries.

## Phase 12: what's left

After phase 11, a new capture of every screen and a check against this plan. Whatever is left is fixed here. Then the manual checks the axe audit cannot make: screen-reader announcements and focus order and restoration for the editor, Home and the docked Chat panel, obscured content, dialog background isolation and the contrast cases axe marks incomplete. Then this plan is removed.

Revisit before closing: whether linked identities stay read-only on the account page (Phase 4), or people link and unlink their own, with a verification flow for linking.

## Deliberate, not findings

- Ask and the command palette are full screen on a phone. Phase 2 adds a way to open the palette, not a different shape.
- The agent-discovery network widget stays unframed. On a phone the maps are drawn large and pan.
- A tab with nothing to count shows no count.
- Radix focus guards (`aria-hidden-focus` in axe's incomplete list) are the expected modal pattern.
