---
"@rizom/brain": patch
"@brains/newsletter": patch
---

With Buttondown, unsubscribing someone now always unsubscribes them. With an API key made for version 2024-09-30 or later of its API it deleted them, and with that the record that they had left. For a paying subscriber, Buttondown also ends the paid subscription. An address that is pending or undeliverable cannot be unsubscribed; the brain says so and changes nothing.

The subscriber list no longer fails when someone has another status than free, pending or unsubscribed. Paying subscribers are listed as `premium`, `gifted` or `churning`, in Buttondown's own words.

Every request now asks for one version of Buttondown's API, so the brain works the same with a key of any version, sending issues included.

Someone who never followed the confirmation mail and signs up again gets it once more, at most three times a day.
