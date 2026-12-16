---
retired:
  - id: A44
    reason: Moved to the planned items as C18 (Import a LinkedIn profile)
  - id: A56
    reason: Dropped; hosting is a service, not part of the product
  - id: C12
    reason: Installable Studio moved into the product as A59 (Shipped)
  - id: C14
    reason: Run all AI on your own hardware moved into the product as A39 (local models, Pilot)
  - id: C5
    reason: Opportunity pipeline moved into the product as A58 (Pilot)
  - id: C16
    reason: Dropped
---

Ids that were used once and are never reused, so references made before they were retired stay unambiguous. `scripts/check-capabilities.ts` fails an entry that takes one of these ids, and any id up to the highest in use that is neither an entry nor listed here.
