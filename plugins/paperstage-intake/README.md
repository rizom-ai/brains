# @brains/paperstage-intake

Paperstage's try-it page, on the forms engine (`@brains/forms`). A brain with the `paperstage` capability adds it as `paperstage-intake`; claim alerts go through `notifications`.

- `/write`: anyone pastes a markdown outline (at most 60,000 characters) and is sent to the new paperstage's page. Its old address, `/paperstage/new`, redirects there with its query.
- `/paperstage/<key>`: the pasted paperstage, rendered at request time, text only, `noindex`. Its record is a restricted `paperstage` entity (`paperstage-paste-<key>`), so no site build lists it.
- `/paperstage/claim`: a visitor leaves an email to keep their paperstage, from the browser they made it in: its link is no secret, so the claim also takes the form token it was made with, which only that browser kept. The email then owns the paperstage and edits it from any browser it signs in with. A claim stored before this was asked for counts when it was the paperstage's first. The claim is a restricted `paperstage-claim` record, an Inbox to-do that alerts the owner, and the paperstage no longer expires.
- Signing in by email (`/paperstage/mine`, and the email that drawing takes) works over https and on this machine's own `http://localhost`. At any other plain http address it is refused with a page that says why, and no link or code is mailed or accepted.
- Opening a mailed link, to sign in or to draw, shows a page with one button, and only the button uses the link: mail scanners open every link they deliver.
- Links to sign in and to draw share their limits (`LINK_LIMITS` in `src/access.ts`): in an hour 5 for one network, 3 for one address and 300 from the brain. At most 60 of the 300 go to networks that had one already, so it takes 240 networks to stop the links of everyone else. Each link is a mail to an address that anybody can type; the brain's limit bounds what those mails cost and what they do to its sender's name.
- Unclaimed paperstage expire after 30 days; the engine's daily maintenance deletes them.

Two form services: `paperstage-paste` (target `paperstage`, owned by `@brains/paperstage`, so it runs after it) and `paperstage-claims` (owns `paperstage-claim`).

From this package: `bun test` and `bun run typecheck`.

## Answering on stage

A third service, `paperstage-answer` (its own capability): `/paperstage/answer` lets a signed-in presenter (trusted or admin) ask a question during a showing and get one detail screen written from the brain's notes, stored nowhere. Public notes only on a public paperstage; five answers per showing an hour, each charged to the brain's budget for calls made for others.

## What it may spend

Drawing a piece or a strip, writing an outline and answering on stage are paid model calls made for other people, so they count against the brain's one budget for those calls, which the owner sets in Studio under Chat → Visitor questions → ••• → Spending (`@brains/public-spend`). Each call reserves its quote first (`PAID_CALL_COST_MICRO_USD` in `src/paid-calls.ts`: a piece $0.055, a strip $0.045, an outline $0.005, an answer $0.001) and is refused, as spent, when the budget has no room or none is set. A draw's lease goes with its job, which settles it to what the drawing cost as the provider reported it (its quote when unreported, or when the call failed); writing and answers are charged their quotes. A call that is never made is charged nothing. In Spending they show as Paperstage drawing, writing and answers. Each asker also has an hour, so one visitor cannot spend the whole budget:

- drawing: six per network an hour;
- writing: six per network an hour;
- answering: five per showing an hour.

A network is the visitor's address as the brain's host resolved it (IPv4 /24, IPv6 /64). A local address is that of a proxy `http.proxy` does not name, so it may be anyone's: everyone behind it has one hour together, of 30 drawings and 30 outlines. The hourly limits on sign-in links (the 60 above), codes, saves, counted events and the waitlist follow the same rule.

The hours are kept in the brain's runtime state, so a restart remembers them and every process shares them.
