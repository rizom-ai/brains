---
"@rizom/brain": patch
---

Asking for the status of a playbook run that does not exist now answers "Playbook run not found". `playbook_manage` used to answer with the latest run instead. A guide's own name given as the run id still finds that guide's latest run.
