---
"@rizom/brain": patch
---

A brain writes its defaults, such as a site's starting texts and site-info's default record, only after its startup content has been imported. The plugin that imports it says so once, up front (`withStartupImport`; directory-sync with initial sync), and the shell waits for that import. When the import fails, or that plugin cannot start, no default is written over content that may still be on disk. site-info now creates its default record once startup content settles instead of after any finished sync, a failed one included; a brain that imports no content at startup gets that record at boot, as it gets its other defaults.
