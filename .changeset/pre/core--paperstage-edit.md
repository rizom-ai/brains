---
"@rizom/brain": patch
---

The try-it page lets a visitor edit their paperstage. In the browser that made it, the paperstage's page shows **Edit**: the editor opens with its outline, and **Save** writes over the same link. On any other browser a claimed paperstage's **Edit**, and **My paperstages** (in the editor's ⋯ and its starter), ask for the email it was claimed with and send a sign-in link that works once, for 15 minutes, through the same mail and limits as drawing's link. Signed in, `/paperstage/mine` lists every paperstage claimed with that email, each with Open and Edit. A save that started from an older version is refused with "This paperstage changed elsewhere". An unclaimed paperstage can only be edited in the browser that made it.
