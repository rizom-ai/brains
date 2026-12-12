# Plan: Your brand on Paperstage, paid

## Status

Proposed. Nothing built. The owner's direction: a stage in your own brand is a paid feature. The open questions at the end are the owner's to answer, one at a time, before any building starts.

## Goal

A visitor plays their talks on a stage dressed in their own brand: their logo on the title card and in a corner, and their colors and type on the stage. They try it for free in the editor and pay to make talks with it. Everything that is free today stays free.

## Non-goals

- Accounts with passwords. The signed-in email stays the key, as for drawing and My paperstages.
- Card details on our pages. Payment happens on the payment provider's own hosted pages.
- Team seats, invoices by hand, or prices in code. The price lives in the provider's dashboard.
- Custom domains for a talk. That can be a later paid feature on the same plumbing.

## What exists today

- **Stages are a stylesheet contract** (`--ps-*` tokens and switches; [paperstage.md](paperstage.md), Stages from outside). `site` already plays a talk in a website's colors on the flat behavior, so a brand stage is the same mechanism with the visitor's values instead of a theme's.
- **Identity without accounts**: a sign-in link or six-digit code sets `ps_drawer`. The address is stored only as a hash (`plugins/paperstage-intake/src/access.ts`). Talks are claimed to an address (`claim.ts`) and listed on My paperstages.
- **Durable state** lives in runtime state namespaces, shared by every process and kept across restarts.
- **No uploads**: a visitor can't add their own picture today (`page.ts`). The plan's "someday" item, transparent logos behind the email gate, is the first upload this plan adds.
- **No payments anywhere** in the repository.

## Design

### What the brand is

A `paperstage-brand` entity, markdown with frontmatter, one per address:

- the name shown as maker on the title card;
- a logo: one image entity, PNG or WebP with transparency (no SVG: an uploaded SVG can carry script);
- paper, ink and accent colors, checked for contrast (ink on paper at least 4.5:1). If they fall short, the editor says which pair and offers the nearest color that passes;
- a heading font from a short list the library already serves (no font uploads);
- where the logo sits: the title card, a corner on every screen, or both.

It renders as a stage, `brand-<id>`: a `.paperstage[data-stage="brand-<id>"]` rule setting the tokens, on the flat behavior, served with the talk's page. A talk names it in its frontmatter as any other stage.

### Who may use it

An **entitlement** belongs to the hashed address: `brand: active | lapsed | none`, with the date it runs to. It's kept in runtime state (`paperstage-entitlements`) and set only by the payment provider's webhook.

### Flow: making a brand (free to try)

1. A signed-in visitor opens ⋯ → Stage → Your brand.
   - Not signed in → the sign-in sheet, then back here.
2. The brand sheet: upload the logo, pick colors and a font. The stage previews it live.
   - The logo is not PNG or WebP, over 2 MB, or wider than 4000 px → refused, saying which.
   - The logo has no transparency → kept, with a note that a white box will show.
   - The colors fail contrast → the nearest passing color is offered; nothing is saved until the colors pass.
3. Save. The brand entity is written for that address. The editor plays the talk on it with a "Preview" ribbon.

### Flow: making a talk with the brand

1. The visitor presses Make it (or Save) on a talk staged on their brand.
2. Entitlement check:
   - `active` → made as usual, on the brand stage, no ribbon.
   - `none` or `lapsed` → the sheet "Your brand is a paid feature", showing the price and terms from the provider, with Subscribe (primary) and "Make it on Paper instead" (secondary).
     - Subscribe → the provider's hosted checkout, for that address.
       - Paid → the webhook sets `active`; the provider returns the visitor to the editor; the talk is made.
       - Cancelled at checkout → back in the editor, nothing changed.
       - Returned before the webhook arrived → "Confirming your payment…" waits on the entitlement. If it still hasn't arrived after a minute, the draft is kept and the visitor is told it will be made as soon as payment confirms.
     - Make it on Paper instead → made on Paper, as today.

### Flow: renewal, cancellation, lapse

- The provider renews: the webhook moves the date on.
- The visitor cancels: through the provider's customer portal, linked from My paperstages ("Manage your subscription"). The entitlement stays `active` to the end of the paid period, then `lapsed`.
- A renewal fails: the provider's dunning retries; when it gives up, the webhook sets `lapsed`.
- **Lapsed (recommended):** talks already made keep playing on their brand, because their links are out in the world. The brand can't be edited or applied to new talks until the visitor subscribes again.

### Webhook

`POST /paperstage/billing/webhook`, in the intake plugin:

- Signature checked with the provider's signing secret; unsigned or wrong → 400, logged without the body.
- Events handled: subscription created, renewed, cancelled, ended, and payment failed. Each one is matched to the address by the provider's customer metadata (the address hash, never the address itself).
- Idempotent per event id, kept for 30 days. A repeated event changes nothing.
- Unknown event type → 200, ignored.

### Payment provider

Recommended: Stripe.

- Hosted Checkout and Customer Portal mean no card data reaches us.
- Stripe Tax handles EU VAT.
- It has a test mode for building end to end.

Mollie is the Dutch alternative. It's equally possible, with its own subscriptions API. The merchant is whichever legal entity the owner names. Creating the account and entering its keys is the owner's step; the keys go in as fleet secrets, never in the repository.

### Where the code lives

- The brand entity, its stage rendering and the editor sheets: `plugins/paperstage-intake` and `@brains/paperstage-format`.
- Checkout, portal, webhook and entitlements: written against a small `billing:*` bus contract in `@brains/contracts`, answered by a `@brains/billing` service plugin. Selling is a general capability, and other brains will want it, so the provider code doesn't belong inside Paperstage.

## Slices

Each slice ends with something a person can open and use.

1. **Brand stage, no payment.** The brand entity and sheet, logo upload with its checks, and the brand stage rendered and previewed. It's open to the owner's address only, through a config list. The talk plays on the brand live.
2. **Billing in test mode.** `@brains/billing` with Stripe test keys: checkout, the webhook, entitlements, and the paid gate on Make it. Verified end to end with Stripe's test cards on the test app.
3. **Manage and lapse.** The portal link on My paperstages, cancel and lapse handling, and the "Confirming your payment…" wait.
4. **Live.** Live keys as fleet secrets, the terms and privacy pages updated, the price in the dashboard, and a deploy. The owner makes the first real purchase themselves.

## Open questions

1. **What is paid, and how.** A monthly or yearly subscription per address (recommended), or a one-off payment per talk?
2. **Lapsed talks.** Keep their brand (recommended), or fall back to Paper?
3. **Provider and merchant.** Stripe (recommended) or Mollie, and which legal entity sells.
4. **What else the subscription carries.** Brand only, or also more drawings a day and no "Made with Paperstage" mark?

## Verification

- Unit tests:
  - the brand schema;
  - the contrast check;
  - the upload checks, including a PNG with an embedded payload and an SVG renamed to PNG;
  - the webhook: signature, idempotency, unknown events;
  - the entitlement states and every branch of the gate.
- The test app with Stripe test mode: subscribe, make, cancel, lapse, and a failed renewal (Stripe's test clocks).
- Live: the owner's own purchase, then a refund through the dashboard.
