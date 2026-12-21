---
"@rizom/site-rizom-ai": patch
---

The founding-supporters page (`/support`) is rebuilt around the ask: the €50,000 beside the opening, the four promises as a numbered row, each further part with its heading on the left, and a pledge form at the foot of the page in place of the email link. The form sends a contact request through the brain's `/contact`, with who the visitor writes for and their fund or organization as the first lines of the message, so a brain serving this site needs the `contact` plugin; without script the page links to `/contact` instead. The page's sections use new `support:*` templates: `opening`, `goals`, `gets`, `trust`, `ways` and `pledge` keep their ids with a new shape, `why` replaces `why-now`, and `head` is gone, so copy already kept in the brain under `site-content/support/` has to be rewritten to match.
