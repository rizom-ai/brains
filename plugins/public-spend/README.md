# @brains/public-spend

One budget for the model calls a brain makes for other people: guests in public Ask, visitors drawing and writing in the Paperstage editor, presenters asking on stage. The owner's own use (Studio chat, MCP, generation jobs) is not counted. The plan is [`docs/plans/public-spend-budget.md`](../../docs/plans/public-spend-budget.md).

## Budget

The owner sets it in Studio under **Brain → Spending**: a monthly budget (UTC calendar month) and, optionally, a daily ceiling (UTC day). With no budget set, every paid call is refused, and the dashboard says so. The owner can also ask the agent: it reads the budget with `public-spend_status` and sets it with `public-spend_act`, action `set-budget`, which asks first, the same action as Studio's form.

## For a feature that spends

Ask over the bus; the plugin answers in every process (`@brains/contracts`):

1. `spend:reserve` with the feature (`{ id, label }`) and the call's worst-case quote in micro-USD. The answer is `reserved` with a lease id, or `refused` with `no-budget`, `month-used`, `day-used` or `busy`. An unavailable contract (no plugin) means refused.
2. `spend:settle` with the lease id and the measured cost, or `unknown` to charge the whole quote. A cost of 0 frees a reservation whose call was never made.

   A caller that can only publish, such as an entity job, announces the same on the `spend:settled` channel instead; the plugin hears it in every process.

A lease nobody settles is charged its whole quote once its deadline passes (ten minutes unless the feature names one, at most an hour). `spend:status` gives the budget, this month and today per feature, and why calls are refused. `spend:adopt-budget` hands over a monthly budget a feature kept before this plugin existed: it becomes the brain's only when none is set, and the month's charge is carried over under the feature either way. Guest chat uses it once, at ready.

The ledger lives in the brain's runtime state (namespace `public-spend`), shared by every process and kept across restarts.
