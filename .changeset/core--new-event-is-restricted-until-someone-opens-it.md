---
"@rizom/brain": patch
"@brains/entity-service": patch
"@brains/plugins": patch
"@brains/sdk": patch
"@brains/core": patch
"@brains/studio": patch
"@brains/webdav": patch
"@brains/directory-sync": patch
"@brains/calendar": patch
"@brains/opportunity": patch
"@brains/conversation-memory": patch
---

A new event is Restricted until someone opens it, however it is made. Studio's editor, a file put on the drive and an imported file that names no audience made it Public, so it was in the public calendar at `/calendar/public.ics` for anyone. An entity type now says where its new entries start (`defaultVisibility`), and Studio, the drive, the importer and `system_create` all start there.

Opportunities are always Restricted. Studio leaves out the audience selector, and a request to store an opportunity at another level explains why it was refused. Decisions and insights start Shared, and nobody can make a new one Public.

Entries you already have keep the audience they have. To find events that became public this way, open **Library → Events** in Studio and set the visibility filter to Public. The files of public events, decisions and insights now say `visibility: public`. The brain adds that line to the files it has when it starts, and the audience stays the same.
