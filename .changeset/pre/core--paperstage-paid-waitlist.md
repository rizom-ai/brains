---
"@rizom/brain": patch
---

Paperstage keeps a waitlist for its paid plan. `POST /paperstage/waitlist` takes an address from the Pricing page and keeps it under its hash, with the address for the one mail and the consent notice's version, in the brain's runtime state; `GET /paperstage/waitlist` gives the page the notice to show. Each address is also added to the newsletter through `newsletter:subscribers`; without a newsletter the addition waits and the paste service's maintenance makes it later. An address already on the list gets the same answer as a new one, and joins are limited per network, per address and per brain each hour. Studio shows the count under Publish → Paid waitlist. The bar has a slot for the Pricing page with no primary of its own.
