---
"@rizom/brain": patch
"@brains/plugins": patch
"@brains/studio": patch
"@brains/action-board": patch
"@brains/operator-view-react": patch
"@brains/app-ui-react": patch
---

Cards have one page. **Board** and **List** are two ways to see it, and you can move a card in both. The list finds a card by its words, shows one status, dropped cards included, and can put the cards due first on top. The Library no longer has a second, read-only list of the same cards, and links to it lead to this page.

A project's Board is that same page with only the project's cards. The project's name and tabs stay in view when you open a card, and Back returns you to where you were.

Each column says how many cards it holds, for everyone or for you alone, and leads to the rest when it shows only some.

After you move a card from a list, the **Move** window closes by itself. It stays open when the move did not work, and says why.
