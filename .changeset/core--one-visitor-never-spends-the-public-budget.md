---
"@brains/web-chat": patch
"@brains/ai-service": patch
"@brains/contracts": patch
"@brains/forms": patch
"@brains/contact": patch
"@brains/http-host": patch
"@brains/core": patch
"@brains/utils": patch
"@rizom/brain": patch
---

One visitor can no longer use up the public budget or close a form for everyone. A computer that dropped its cookie before every question was a new visitor each time, and a question it walked away from was charged the full $0.05 cap, so a $10 month was gone in about six minutes and Ask closed for everyone. Everyone behind one internet connection now counts together: at most 20 questions an hour and 60 a day, two at a time, 20 open browser sessions, and 2% of the monthly budget in an hour or 3% in a day. A visitor past that is told that too much came from their network and when to come back, and everyone else is still answered. A question is charged what it cost: one whose visitor leaves is finished and charged as usual, and one that fails is charged for the AI calls it finished. The cap is left for a cost nobody can know. The contact form, quizzes and every other form on the site take at most a quarter of their hourly limit from one network, 25 submissions and 250 page views, where one visitor could use all of it; `intake.admission` in `brain.yaml` still overrides that. A brain behind a proxy that `http.proxy` does not name sees every visitor at the proxy's address. It keeps only the limits for the whole site then, newsletter sign-up included, and says so once in its log and as the warning `shell:visitor-address` in `/health/operate`. The generated deployment, with Cloudflare in front, needs no setting.
