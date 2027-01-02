---
"@rizom/brain": patch
"@brains/media-renderer": patch
---

Making a PDF or a carousel no longer fetches addresses inside the server's own network. A picture in the text of an entry is fetched only from a public address over HTTPS, as the brain's other downloads are. Before, a post with a picture at an internal address, for example in text that came from a mail or a link, had the server ask for it and put the answer in the PDF. A picture at a plain `http://` address is now left out.
