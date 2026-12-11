---
"@brains/job-queue": patch
"@brains/core": patch
"@brains/app": patch
"@brains/plugins": patch
"@brains/paperstage": patch
"@brains/paperstage-intake": patch
"@rizom/brain": patch
---

A job type can now run in slots of its own, beside the brain's shared ones, so jobs that mostly wait on another service no longer queue behind the brain's own work or hold it up. `brain.yaml` sets both: `jobQueue.workerConcurrency` for the shared slots (default 4) and `jobQueue.slots` per job type. Paperstage's drawing, redrawing and outline writing get 12 slots each by default.

On paperstage.tech, a visitor waiting for a drawing or an outline now sees how many wait ahead of theirs, then a running clock once it starts. The editor keeps waiting while the job is alive, instead of reporting a failure after three minutes while the drawing was still coming. Visitors can ask for the next drawing while one is on its way; one line says how many are drawing and how many wait. A drawing asked for before a reload still arrives in Pictures, and a spent budget says so instead of "paused for now".
