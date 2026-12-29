---
"@brains/core": patch
"@rizom/brain": patch
---

A Paperstage outline can show drawn cut-outs without an image of its own: the try page's editor has a Pictures drawer with the `paperstage` library's landscape set (0.4.0), and a click puts a piece on the screen being written. A pasted paperstage shows these pieces, in the inks of its stage, and still no other pictures. The pieces are served at `/paperstage/cutouts/<palette>/<id>.svg`.

A made paperstage's link previews when shared: its page carries Open Graph and Twitter tags with its title and the Paperstage card (`/paperstage/card.jpg`), and its note has a Copy button for the link.
