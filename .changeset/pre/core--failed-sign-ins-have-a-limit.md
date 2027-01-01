---
"@brains/auth-service": patch
"@brains/admin": patch
"@rizom/brain": patch
---

Failed sign-ins can no longer fill **Access activity** or the brain's database. Anyone could send wrong passkeys, or made-up returns from another brain, without end, and each one got an entry of its own. Now the first 20 failures of a day are listed (5 from one network), and the rest share one entry that says how many there were at least. After 30 failures in ten minutes from one network, or 1,000 from all of them, nothing more is written down and a wrong passkey is answered with "too many requests". A passkey that belongs to the brain always signs in, also from a network that used up its limit, and setup links keep working.
