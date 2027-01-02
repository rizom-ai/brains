---
"@brains/admin": patch
"@brains/auth-service": patch
"@brains/contracts": patch
"@brains/utils": patch
"@brains/reference": patch
"@brains/atproto": patch
"@brains/atproto-client": patch
"@brains/studio": patch
"@brains/document": patch
"@brains/core": patch
"@rizom/brain": patch
---

One id with a stray percent sign, such as `did:web:100%.example`, no longer closes **People** and **Invitations**. An admin could link a brain under such an id, and from then on both pages failed to open, with the button to unlink it. The page now shows the id as it is written, and a new one that cannot be read is refused. The same slip is repaired elsewhere. An entry with an image at such an address opens in Studio again instead of showing "Something went wrong". A book with such a file name can be read. One such link no longer stops the conversion of a brain's links. A reference to an author whose id cannot be read takes the brain from the address of the page. A brain card with such an id is turned down instead of tried again.
