---
"@brains/plugins": minor
"@brains/operator-view-react": minor
"@brains/site-builder-plugin": minor
"@brains/studio": minor
"@rizom/brain": minor
---

Site leads with the site itself.

- The preview is drawn beside how it stands against the live site ("The preview is 3 changes ahead of your live site."), with the entries changed since the last publish listed as links that open them.
- Publish site is the page's one head action; Build preview sits beside the preview it rebuilds.
- Builds are a short history in words with lights; builds that changed nothing are left out. Routes, rebuild timing and environment details fold under Technical.
- A new `webpage` view block shows a web page as it renders: drawn at a desktop width and scaled into its frame, sandboxed apart from Studio and out of the tab order. Only http and https addresses are accepted.
