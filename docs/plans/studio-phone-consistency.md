# Studio and dashboard on a phone: consistency pass

## Where this comes from

A review of every phone capture (390px wide, paper and instrument) in `test/visual/console/baselines/`, checked against the phone section of `studio-ux-overhaul-mockups.html` (`#phone`). About seventy findings, many with one cause: a phone still gets the desktop page head, the desktop editor and five different overlays. The fixes below go at the causes; each phase is one PR.

The direction is the mockup's, where it says something. Elsewhere it is the pattern most screens already follow.

## Phase 1: the phone top bar carries the page

The mockup's phone screens have one bar at the top: the page's name, a back chevron on a screen under another, and the page's one primary action on the right ("Publish…", "+" on Posts). Today a phone shows the name in the top bar and again as a large serif title under it, with the back link and the primary action in a second head below.

- On a phone, the page head's title, back link and primary action move into the top bar. The large serif title and its rule are dropped there; descriptions, facts and switches stay in the page.
- The back link becomes a 44px chevron in the top bar: the chat thread now; entries and singletons with the editor in phase 2; Inbox and Board details in phase 5, where they become screens of their own.
- The primary action is an accent-filled button in the top bar on every screen: Save changes, Publish site, Sync now, Add a person, New card, New conversation, and New field note (missing on a phone today).
- The top bar's label names the section as Library does ("Brain · Agents", not "Agents").
- The chat thread loses its second bar: the conversation's title, Open entry and ••• go in the top bar.

## Phase 2: the editor opens on the writing

- On a phone the editor opens on the title and body, not on Properties.
- A bottom bar holds Details, Ask and the word count; Details is a sheet pulled up over the writing.
- One scroll: the writing scrolls as the page, not inside a pane inside the page. This also applies to system entries' bodies (Style Guide, Anchor profile, playbooks, prompts, SWOT) and the series preview.
- Source and Preview open on the same tab for every type: Source when the body is empty, Preview otherwise. Their divider runs the full width.
- Code blocks and tables in the preview scroll inside their own box instead of running past the right edge.
- An invalid title keeps wrapping instead of becoming a clipped one-line input.
- The save conflict opens as a sheet with bordered buttons instead of a card over the text.

## Phase 3: shared foundations

- **Gutters:** 16px on every phone screen, as the mockup sets. Today pages use 20, the editor 18, Chat 12 to 18, sheets 19, the dashboard 14 to 16; fields inside an open disclosure sit at 36 to 40.
- **Scrollbars:** none drawn on a phone. A classic scrollbar pulls the right edge in by 15px and shifts the tab bar between screens.
- **Touch targets:** 44px for every control: row actions (Open in editor, Move, Queue, Done, Review, Details, Manage person…), disclosure summaries, ⋯, ×, tag ×, the composer's +, pagination, checkboxes, palette rows, the header's R mark and avatar.
- **Borders and outlines:** StyleX drops a shorthand border or outline, so 45 of them never drew: tag chips without a border, the rule under Source and Preview cut short, quotes without their bar, focus rings falling back to the browser's. They are written longhand, and a test keeps them so.
- **Disclosures:** one style for every fold (Properties, Sync details, Repository details, External brains…), at the gutter, with full-width fields inside.
- **Focus:** one accent ring with rounded corners, drawn inside the control.
- **Buttons:** one label size and weight per role. Pressed toggles (Filter and sort, Compact) share the accent "on" state. No trailing → on some buttons and not their neighbors.
- **Fields:** labels, inputs and selects look the same in a sheet as on a page, with 16px text (smaller text zooms the page on iOS). Field spacing tightens (about 50px between fields today).
- **Tags:** bordered chips with a 44px ×; Add tag is a plain bordered control, not a dashed oval.
- **Footer:** the rule above Saved / Ask is the same hairline in both climates.
- **Lists:** row actions a finger's height on a phone.
- **Desktop-only hints** (⌘↵, ⌘J) are not shown on a phone.

## Phase 4: one sheet for everything that opens over a page

Today: the navigation sheet, the palette, the refine and delete dialogs, Ask, the save conflict, chat details and the invitation form each look different (backdrop, close, title, padding). On a phone they become one bottom sheet: blurred backdrop, a title, one 44px close, actions as bordered buttons, the 16px gutter, and fields as they read on a page (16px text, so a phone does not zoom). The section sheet from the tab bar moves onto it. The delete dialog's decorative × becomes ⌫, since a × reads as a close.

## Phase 5: screen by screen

- **Brain entries:** agents and skills are called by their name where they keep one, not their id; a record named for its type alone (SWOT) is called by the type's label.
- **Collections:** the entry count sits in the head on every collection (phase 1 let it show on a phone).
- **Images:** a chosen image opens as a sheet, not below the whole grid; the preview is as wide as the fields; the chosen tile's outline stays inside it.
- **Account:** tabs fit on one row or scroll, and each tab doesn't repeat its own name as a heading.
- **Administration:** the head keeps its height on every tab.
- **Board and Publishing:** a column's edge is one weight all round; only a column with a tone marks its top.
- **Text blocks** (a card's text, notes, a message) read in the interface face; verbatim output keeps mono.
- **Inbox and Board details:** open as their own screen at the gutter, not as a card inside the list.
- **Chat:** search and Filter stay on one row when Filter opens; the list has no search when there is nothing to search.
- **Traffic:** each share bar sits under its own row; the dark climate's quieter day bars stay visible.
- **Long screens:** the top bar stays when the page scrolls (the Studio frame was capped at the screen's height, so the sticky bar left with it).
- **Chat attachments:** Open and Download are buttons without underlines.

## Phase 6: the dashboard

- Card meta, stat labels, check sublabels, the footer and the knowledge map's corner labels are too faint in both climates.
- The footer leaves an empty band below it, and an empty strip sits under the sticky header.
- The tab row runs off the right edge with no hint that it scrolls; Network loses its count when waiting.
- Agent proximity's head wraps where every other card's stays on one line.
- The knowledge card clips its count and its topic labels.
- The two network maps differ: frame, label size, legend, summary. Align to the framed one.
- Card content insets differ by card, and cards sit 14px from the edge against the title's 16px.
- "3 / 4 online" stays green while the card says it needs attention.

## Not changed

- Ask and the command palette stay full screen on a phone: both are typed into, and a sheet would leave them under the keyboard. Their close is the same 44px control.

- Account lights no tab: it is not one of the five sections, and the avatar marks it as the page you are on.
- Save changes is outlined until there is something to save, then filled. The captures have nothing unsaved.
- A read-only entry has no Ask: Ask needs the assist capability, which read-only types do not have.
- The phone editor already opened on the writing; the captures showed Properties because their flows open it.

- Section heads (sans, semibold) and small group labels (mono capitals: Chat's days, Members, chart captions) are two roles the mockups themselves use, not one style drawn two ways.
- Chat's conversations have no separators between rows, and the open one's bar sits at the screen's edge, as the mockup draws them.
- The navigation capture with a collapsed rail is identical to the open one on a phone, because collapsing is a desktop control. The phone capture of it is dropped instead.
