---
"@brains/email": patch
---

The SMTP sender no longer repeats a message after a timeout or broken connection that could have hidden the relay's acceptance. It reports `smtp_delivery_unconfirmed` so you can check the relay before resending. A shared 24-hour reservation guards confirmed and uncertain deliveries against caller retries, including after a restart.
