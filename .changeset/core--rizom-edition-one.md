---
"@rizom/brain": patch
"@brains/utils": patch
"@brains/console-theme": patch
"@brains/studio": patch
"@brains/site-builder-plugin": patch
"@brains/dashboard": patch
"@brains/doc": patch
"@brains/guide": patch
---

Let themes that embed their fonts opt out of remote console font links. Studio can take its mark, selection and writing surface styles from the configured theme. Studio keeps new text typed during a save, makes Markdown easier to find and returns focus when the Details sheet closes. Improve list semantics in the docs index and guide navigation. Fingerprint the final stylesheet and site-provided scripts and styles so returning readers load the assets that match the page.

Accept spaces within source IDs in references and shared copies, preserving the author's exact ID instead of requiring a slug.
