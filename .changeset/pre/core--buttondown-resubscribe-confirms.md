---
"@rizom/brain": patch
"@brains/newsletter": patch
---

With Buttondown, someone who unsubscribed can come back through the newsletter form. Buttondown mails them its confirmation, and they are on the list again once they follow it; before, nothing happened and no mail came. This also holds with `doubleOptIn: false`, since anyone can type in someone else's address. The form answers every address alike, and says that a returning reader should check their email.

Sign-ups and the subscriber list now also work with a Buttondown API key made for a current version of its API, whose answers name the address and status differently.
