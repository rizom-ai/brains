---
"@brains/dashboard": patch
"@brains/web-chat": patch
"@brains/operator-view-react": patch
"@brains/plugins": patch
"@rizom/brain": patch
---

The public dashboard now tells the truth about the brain. The "alive" mark on the overview follows what the brain reports about itself: it turns amber when the brain is degraded, red when it is not ready, and says "status unknown" when the brain could not be asked. The System tab's verdict follows the same signal and adds a readiness check with the time it was taken. Web Chat now advertises its public Ask as a way in: open while guest chat is on, off while it is off. The dashboard's Ask button and its "Ways to connect" follow that door, so Ask shows whenever guest chat is on and disappears when it is switched off. A surface that is coming soon or switched off is still listed, as "Soon" or "Off", but no longer counts as down. The content pipeline no longer claims everything is published, and checks without a time of their own no longer show the page's render time as their update.
