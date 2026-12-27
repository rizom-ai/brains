---
id: A52
# Reviewed at alpha.1218: commitments and prerequisites extend cards, not a second board.
# Reviewed at alpha.1214: decision follow-through requires matching revision and team audience.
theme: Shared team memory
title: A board for action items
canDo: "Work the action items from conversations on one page, as a board or a list: filter and create cards by project, find a card or your assignments, ask about the whole Board, confirm moves and project, owner and due date changes to several cards at once in chat, move cards between columns, add cards by hand or from saved notes; blocked items go to the Inbox"
feature: "`action-board` add-on (team recipe); Inbox tracking uses identifier-only links and shows the card audience before creation"
packages:
  - "@brains/action-board"
bundles: [add-on]
docs: [guides/team]
maturity: Shipped
note: the team setup it is part of is still a pilot
# The Board is the cards' only list; the Library has no second one.
checkedAt: 0.2.0-alpha.1263 # A submitted card note keeps its original notes revision across retries. Studio checks for saved words after an interrupted reply and returns focus on Keep editing. Leaving a changed card asks before discarding. The Board reads its own card and combines overlapping action and live refresh requests. One opportunities page review: the Board reads where a page of its list starts as before, from a shared rule; nothing else about it changed. One cards page review: the same page shows the cards as a board or a list, and moves them in both; the list finds a card by its words, shows one status, dropped cards included, and orders by due date; each column counts what it holds, for everyone or for one person; a project's Board is this page with its own cards. Project membership review: a card whose file is changed outside Studio stays in its project, also under a custom project field. Home and Projects shortcuts open the full Board without an inherited project. A project opens its own Board with exact membership and the existing actions, not cards from other projects. Page questions review: Ask with no card open is about the whole Board at its filters; the brain can move several cards and set their owner, project or date in one proposal, which names each card and what happens to it, and a card changed meanwhile stops the whole proposal. One page review: a card has one page, which people and the brain change together and see change as it happens, its title and text included. Project board review: a project’s Done count covers every finished card, a card kept for a group can be taken by its members, a card held by someone without an account is not to take, and a long title stays whole in the card’s text. Chat reads a card's own deadline separately from the Board list. A requested explanation after an approved edit uses the visible card and unfinished work from its source conversation. Moves and notes use listed card IDs; assignment, date and project changes still need a revision. Open project cards can be taken from Home without replacing another assignee. Board reads and writes the configured grouping, with explicit review for agent membership changes. The list flags notes without exposing their contents. Opening a Done card distinguishes its status from the historical description.
---
