---
"@brains/studio": minor
"@brains/operator-view-react": minor
"@rizom/brain": minor
---

Studio's screens, one by one, made consistent on a phone.

- An open item (an inbox message, a board card) is a screen of its own on a phone: the top bar leads back to the list, and the item sits at the page's gutter without a card around it. Hosts can carry a detail's way back in their own bar through the renderer's new `onDetailChange`.
- The top bar stays at the top of long screens as they scroll; the Studio frame no longer stops at the screen's height.
- Agents and skills are called by their name rather than their id; a record named for its type (SWOT) by the type.
- A chosen image's details are a sheet over the grid, with Done; its preview is as wide as its fields.
- Account's tabs are one row that scrolls, keeping the open tab in view, and a tab no longer repeats its own name as a heading.
- A page head keeps its height whether a tab offers an action or not.
- A text block (a card's text, notes, a message) reads in the interface face rather than mono.
- A column's edge is one weight all round; only a column with a tone marks its top.
- In Chat, Filter stays beside the search when it opens, and an empty list offers no search.
- Traffic's share bars sit under their own rows, each row opening its entry; a published day stays visible in the dark climate.
- Open and Download on a chat attachment read as buttons, without an underline.
