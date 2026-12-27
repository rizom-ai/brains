---
id: A52
# Reviewed at alpha.1218: commitments and prerequisites extend cards, not a second board.
# Reviewed at alpha.1214: decision follow-through requires matching revision and team audience.
theme: Shared team memory
title: A board for action items
canDo: "Work the action items from conversations on a board: filter and create cards by project, find your assignments, ask about the whole Board, confirm moves and project, owner and due date changes to several cards at once in chat, move cards between columns, add cards by hand or from saved notes; blocked items go to the Inbox"
feature: "`action-board` add-on (team recipe); Inbox tracking uses identifier-only links and shows the card audience before creation"
packages:
  - "@brains/action-board"
bundles: [add-on]
docs: [guides/team]
maturity: Shipped
note: the team setup it is part of is still a pilot
# Library shows cards by lifecycle status; taking and moving stay on the full Board.
checkedAt: 0.2.0-alpha.1258 # Project membership review: a card whose file is changed outside Studio stays in its project, also under a custom project field. Home and Projects shortcuts open the full Board without an inherited project. A Library project opens its own Board with exact membership and the existing actions, not cards from other projects. Page questions review: Ask with no card open is about the whole Board at its filters; the brain can move several cards and set their owner, project or date in one proposal, which names each card and what happens to it, and a card changed meanwhile stops the whole proposal. One page review: a card has one page, which people and the brain change together and see change as it happens, its title and text included. Project board review: a project’s Done count covers every finished card, a card kept for a group can be taken by its members, a card held by someone without an account is not to take, and a long title stays whole in the card’s text. Chat reads a card's own deadline separately from the Board list. A requested explanation after an approved edit uses the visible card and unfinished work from its source conversation. Moves and notes use listed card IDs; assignment, date and project changes still need a revision. Open project cards can be taken from Home without replacing another assignee. Board reads and writes the configured grouping, with explicit review for agent membership changes.
---
