---
"@brains/studio": patch
"@brains/forms": patch
"@brains/contracts": patch
"@rizom/brain": patch
---

Studio's form editor can try the test. "Try it" opens a panel beside the parts: choose answers, or answer at random, and the brain scores the form as it is being edited, the way the site scores a submission. The panel shows each part's result with every type's points, each comparison's band and value, and the line a visitor would get. Nothing is saved or sent. When the draft breaks a rule the site needs, the panel names it. The forms package that takes the form's submissions does the scoring. Lines and the trial now read a comparison's bands as the site does: from the top, the first band whose least the value reaches.
