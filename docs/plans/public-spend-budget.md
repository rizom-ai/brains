# Plan: One public spend budget, set in Studio

## Status

Proposed 2026-12-10; the owner settled its three questions the same day (see Decisions). Nothing built. Phase 1 is next, not before 16 Dec 2026.

## Goal

A brain spends money on model calls it makes for other people: guests in public Ask, visitors drawing pieces and writing outlines in the Paperstage editor, presenters asking on stage. The owner sets one budget for all of it in Studio, sees what each part spent, and changes it there without a deploy.

## Today

Two budgets, set in two places, with two periods:

| Feature                        | Budget                      | Set in                                                        | Charged                                                               |
| ------------------------------ | --------------------------- | ------------------------------------------------------------- | --------------------------------------------------------------------- |
| Public Ask (guest chat)        | monthly, UTC calendar month | Studio, Chat → Guest chat (`interfaces/web-chat`)             | the turn's measured cost from token usage; unknown cost keeps the cap |
| Paperstage draw, write, answer | daily, UTC day, $5 default  | `plugins.paperstage-intake.spend.dailyCapUsd` in `brain.yaml` | a fixed price per call (`PAID_CALL_COST_MICRO_USD`)                   |

Raising Paperstage's cap for a launch took a fleet PR and a redeploy (rover-pilot #474). Neither budget knows about the other, so a brain running both can spend the sum.

Both already keep their ledgers in the brain's runtime state, shared by every process and remembered across restarts. Guest chat's ledger (`interfaces/web-chat/src/guest-admission.ts`) is the stronger model: it reserves a worst-case quote before a call, settles to the measured cost after, and keeps the quote when the cost is unknown. The prices it uses live in `shell/ai-service/src/openai-guest-pricing.ts` (text models only).

## Design

### One ledger, owned by the shell

A shell service, the spend ledger, holds the brain's public budget and its charges in runtime state. Interfaces and plugins reach it through their runtime (`runtime.spend`), never by importing each other: a plugin may not import an interface, and both features need the same ledger.

Each paid public call goes through two steps:

1. **Reserve.** The feature asks for room for one call of a given kind (`guest-turn`, `piece`, `strip`, `outline`, `answer`) with its worst-case quote.
   - Room left → a lease.
   - No room → refused. The feature shows its own "try again later" answer (429 for Paperstage, the closed door for guest chat).
   - Ledger write lost to another process → retried; after the retries, "busy".
2. **Settle.** After the call, the feature settles the lease.
   - Measured cost known → charged that, the rest of the quote freed.
   - Cost unknown (provider gave no usage, call failed midway) → charged the whole quote.
   - Lease never settled (process died) → charged the whole quote once it is overdue, as guest chat does today.

Per-visitor limits stay in the features: six draws and six outlines per network an hour, five answers per showing an hour, guest chat's own per-visitor rules. They keep one visitor from spending the day; the budget bounds the brain.

### Period

The budget is monthly, by UTC calendar month. The owner may also set a daily ceiling, by UTC day, so one busy day (a launch, a crawler) cannot spend the month. A call is refused when either has no room left. With no ceiling set, only the month bounds the brain.

### Measured cost for every call

Guest turns are already measured. Paperstage's calls are charged fixed prices. Phase 3 adds gpt-image-2's image output rate to the price table in `shell/ai-service`, so draws settle to their measured cost like text calls. Until then a Paperstage call reserves its fixed price and settles to the same figure.

### Studio

One section, **Spending**, in the console:

- the monthly budget and the optional daily ceiling, with a form to change them (admin only, behind the console's prepared confirmation);
- spent this month and today, in total and per feature (guest chat, drawing, writing, answers);
- whether the brain is refusing calls, and why: no budget set, the month used, or the day used.

With no budget set, the Studio dashboard says so on its first screen: "Set a budget to turn on drawing and public Ask." A new Paperstage site that nobody set up shows its visitors "try again later", so the owner has to see why.

Guest chat keeps its own on/off switch in Chat → Guest chat; only its budget field moves to Spending. Turning guest chat on with no budget set sends the owner to Spending.

### Migration

- The guest chat budget an owner already set becomes the brain's public budget, with the month's charge carried over.
- `plugins.paperstage-intake.spend` goes away. A brain with no budget set refuses every paid public call, as guest chat does today, so paperstage.tech needs its budget set in Studio before the release that removes the option reaches it.
- Paperstage's daily ledger (runtime-state namespace `paperstage-spend`) is dropped; its day's charge is not carried over.

## Phases

1. **Ledger and Studio, with guest chat.** The shell spend ledger, `runtime.spend`, the Spending section, guest chat moved onto it with its budget migrated. Walking skeleton: one consumer, end to end, on a test app (`personal`).
2. **Paperstage on the ledger.** Draw, write and answer reserve and settle through `runtime.spend`; `SpendBudget` and the `spend` config option removed; per-feature lines in Spending. Fleet: set paperstage.tech's budget in Studio, then remove its `plugins.paperstage-intake` block in rover-pilot with the brain bump.
3. **Measured image cost.** gpt-image-2 rates in the price table; draws settle to measured cost.
4. **Daily ceiling.** The optional daily ceiling beside the monthly budget, in the ledger and in Spending.

Not before 16 Dec 2026: paperstage.tech runs its Show HN launch on 14 Dec on the current daily cap.

## Decisions

Settled by the owner on 2026-12-10:

1. **Period:** a monthly budget with an optional daily ceiling.
2. **Scope:** the budget covers calls made for other people: guests in public Ask, visitors in the Paperstage editor, and presenters asking on stage. The owner's own use (Studio chat, MCP, generation jobs) stays outside it.
3. **No budget set:** every paid public call is refused until the owner sets one; no brain starts with a default. Studio says so plainly.
