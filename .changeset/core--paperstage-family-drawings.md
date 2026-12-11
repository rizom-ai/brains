---
"@rizom/brain": patch
---

Paperstage pieces get a drawing per drawing family. The AI service can edit an image (OpenAI GPT Image edits, cost measured like a drawing), and entity jobs reach it as `images.edit`. A `paperstage-piece:redraw` job redraws a piece from itself in cut paper, print or flat; a flat drawing is traced to an SVG whose four tones the stage colors. Talks show each piece in the stage's family where it has a drawing. In the editor, picking a stage in another family offers to draw the talk's pictures in it, through the same email and budget gate as drawing. Owners get `paperstage_shelf_drawings` and `paperstage_draw_shelves` to draw every shelf piece in the other families.
