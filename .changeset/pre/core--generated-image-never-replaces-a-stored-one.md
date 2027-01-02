---
"@rizom/brain": patch
"@brains/plugins": patch
"@brains/image-plugin": patch
---

Generating an image never writes over a picture that only has the same name. Before, asking for an image titled "Passport" replaced a photo saved as "Passport", with its description, and every page that showed the photo showed the new image. That also happened when the photo was private and the person asking could not see it, and when a social post or a generated entry got a graphic whose name was taken. The new image now gets the next free name, such as `passport-2`, and the photo stays as it was.

Asking again for the cover of an entry still replaces the cover that was generated for that entry before, and an image that failed is still tried again in place.
