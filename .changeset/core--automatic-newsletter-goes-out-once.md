---
"@rizom/brain": patch
"@brains/content-pipeline": patch
"@brains/contracts": patch
"@brains/newsletter": patch
---

With `autoSendOnPublish`, each blog post is mailed once, when it is first published. Before, a post that went back to draft for a correction and was published again was mailed to every subscriber again, and a post published with **Publish now** was not mailed at all.

The automatic mail is a newsletter entry now, written from the post and sent from the publishing queue. It is on the Publishing board like an issue you write yourself. When the provider refuses it, it is **Failed** with **Retry**. When the provider never answers, it says **May have gone out** and is not sent again until you choose **Send again…**. Before, such a send left only a line in the log.

A post that was published before this release, or a draft that already has a `publishedAt` date, is not mailed when it is published again. To mail one, write a newsletter from it and publish that.

Package authors: `publish:completed` is also broadcast after **Publish now**, and has `republished: true` when the entry already had its publication date.
