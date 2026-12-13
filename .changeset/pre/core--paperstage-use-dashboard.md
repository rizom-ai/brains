---
"@rizom/brain": patch
---

Studio has a Paperstage page under Publish that shows whether people use Paperstage. It gives counts only, in total and for the last 7 and 30 days. It counts talks made and edits, claims and gallery listings, drawn pieces and strips, "Write it for me" runs, sign-ins by link and by code, the paid waitlist, saves (PDF printed or drawn 16:9, video, Download), Play in the editor, and the ten most played talks. Talks made, claims, the gallery, drawings, written outlines and the waitlist are counted from the brain's records. Edits, sign-ins, saves and plays are counted from the update on. Talk pages and the editor report saves and plays to `POST /paperstage/events`. Each report is a kind from a fixed list, limited per network each hour. No cookie or identifier is read or stored.
