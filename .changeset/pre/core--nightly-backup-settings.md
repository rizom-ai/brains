---
"@brains/deploy-support": patch
"@rizom/brain": patch
"@rizom/ops": patch
---

The nightly backup installer now passes the optional S3 region to uploads. The timer reports a failure if it cannot acquire the lock for reasons other than contention, check the latest point's age, or find a new point after capture. Run the updated installer to apply these changes to a server.
