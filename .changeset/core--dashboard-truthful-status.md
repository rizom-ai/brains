---
"@brains/dashboard": patch
"@rizom/brain": patch
---

The public dashboard now tells the truth about the brain. The "alive" mark on the overview follows what the brain reports about itself: it turns amber when the brain is degraded, red when it is not ready, and says "status unknown" when the brain could not be asked. The System tab's verdict follows the same signal and adds a readiness check with the time it was taken. The Ask button and the doors under "Ways to connect" show only while they are open, so a switched-off chat no longer appears. A surface that is coming soon is still listed, but no longer counts as down in "online", so the count and the verdict agree. The content pipeline no longer claims everything is published, and checks without a time of their own no longer show the page's render time as their update.
