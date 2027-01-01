# @brains/forms

The engine behind a brain site's public forms. A form is a definition; its
submissions become entities of its target's type, stored by the package that
owns that type. The engine stores nothing itself. `@brains/contact` and
`@brains/quiz` run it.

## A form

`formDefinitionSchema` describes one form:

- `id` and `target` (the entity type its submissions become);
- `path` (default `/forms/<id>`; its thanks page is `<path>/thanks`), `title`,
  `pageTitle`, `intro`, `submitLabel` and `thanks` (`title`, `body`,
  `showResults`);
- `steps`, each with an optional `title` and `intro` and its fields: `text`,
  `email`, `longText` (each with `required`, `maxLength`, `autocomplete`;
  a `longText` takes 4000 characters unless it asks for up to 60000),
  `choice` (radio buttons) and `choices` (checkboxes, at most `max`), whose
  options each have a `value` and a `label`; `token` and `website` are reserved;
- optional `scoring`: dimensions, each with its outcomes (`title`, `body`); an
  option counts towards an outcome in a dimension with a `weight` (default 1,
  fractions allowed), and each dimension's highest-scoring outcome is its
  result. A tie goes to the outcome its `tieBreaker` question counted most
  towards, then to the one listed first. A dimension may name a second outcome
  beside its result (`secondaryRatio`: when it scores at least that ratio of
  the top), need a clear result (`minShare`: the top's least share of the
  dimension's points), and fall back to a `default` when nothing scored.
  `tables` hold a number for each pair of outcomes, and `readings` are taken
  from the results: a `similarity` of two dimensions with the same outcomes
  (the cosine of their shares, 0–100, with an `unclear` band when either has
  no clear result), a `lookup` of two results in a table (its value, and the
  line written for that pair), and a `profile` of dimensions on axes (each
  outcome's values weighed by its share). Similarities and lookups may name
  `bands`: the first, as listed, whose `min` the value reaches. Rounding
  follows Python's `round`, so a method checked against a Python reference
  reads the same;
- optional `report`: the owner's `instructions` (long text in Studio) for a report written from each
  submission, for a target that writes them (`quiz-result`); a target that
  writes none refuses the form;
- `notify` (whether a submission emails the owner, and the email's title);
- steps with an `id` (a step without one is known by its place, `step-1`).

A form in another language is its language version, `form/<id>.<lang>.yaml`
next to it: the form's shape holding only translated text, list items by
their key (steps and questions by `id`, options by `value`, dimensions,
outcomes, readings, bands and axes by `id`). It is served at
`/<lang>/<path>`; whatever it leaves out stays as written. A form's old
`translations` block is read until it is moved to versions on load.

Visible copy may name the site's owner as `{owner}`.

In a brain's content a form is a `form` entity (`@brains/form`): its id is the
form's, its frontmatter the rest of the definition, its body the intro
(`parseFormMarkdown`, `formMarkdown`, `formFrontmatterSchema`).

## A target

A package becomes a target by implementing `FormTarget` for its entity type:
whether it can hold a form (`refuse`), answers it takes no record for
(`refuseAnswers`), the record a submission becomes, whether
a stored record is a given submission, its alert state, whether its owner has
dealt with it, what the owner's alert carries, and how its ids join the form's
id (`-`, or `:` to file records in a folder per form).

A target whose new records are to-dos in the owner's Inbox declares `inbox`
(`FormInbox`): the source's id and display name, the labels its errors use, any
metadata a to-do also has, each new record as an item (title, summary,
`receivedAt`) or none, the admin-only plain-text detail, and the record marked
handled. The engine's `FormInboxSource` lists new records, gives an admin
alone their detail, read at the admin's scope, and a Done action that writes
the record handled only if it is unchanged since it was read; errors never echo
a record's content.

## The service

A target package is `defineFormPackage(...)`: a declarative service with its
id, label, declared target type, target and built-in forms (`BuiltInForm`: the
definition and optionally its own engine wording, a prefill from the link,
legacy state names, an endpoint, a route role and `saved`, where a saved post
goes instead of the thanks page, given its record's id), configured by
`formPluginConfigSchema` (the owner's `intake` overrides of the engine's
policy, over the package's own `intake` defaults, such as a larger body for a
long field: up to 256 KB, as a record may be). A package whose target type
another package owns names no `entity` and runs after that package; its
extension may add `routes` of its own, such as a page for each record. It runs one `FormService` on its service runtime, and is composed
after `formPackageDependencies(type)`. The service registers the
target's Inbox source when it declares one, serves the built-in forms at their paths and every form content defines for its
target; a content form with a built-in form's id rewords that form and keeps its
path. Content forms are claimed per request through claim routes, so a form
added in Studio is served without a restart, and their pages come to each site
build through `siteBuilderPagesContract`. A translated form is served at
`/<lang>/<path>`, with the engine's own words in that language (English and
Traditional Chinese), and its pages are built in each language the site has
site-info for.

Per form:

- **Admission** (`forms.<id>.admission`): origin and same-site checks, a body
  capped in bytes and read time with only the form's fields, a honeypot,
  network identity from the visitor's address as the host resolved it (IPv4
  /24, IPv6 /64), fixed-window limits on requests, forms and submissions, for
  everyone together and for one network, which takes a quarter at most; a local
  address (a proxy `http.proxy` does not name) has only the first, 32-byte
  tokens stored hashed, and HMAC dedup giving identical retries one record and
  changed retries a 409.
- **Intake**: answers validated against the definition with per-field errors,
  the record created conditionally and read back before the visitor is told it
  is saved.
- **The in-flight ledger** (`forms.<id>.storage`): a slot per submission whose
  write or alert has not settled, at most 1000. A sent alert frees its slot; a
  failed one is held until its record is dealt with; a deleted record's slot is
  let go. Submissions are kept until their owner deletes them.
- **Delivery**: a durable `notify` job with the record id only, leased,
  bounded attempts within a retry window, one provider idempotency key per
  record. The alert carries each answer under its label and, for a scored form,
  its results, with Reply-To the submitted email when there is one.
- **Results**: the server scores; the redirect after a scored post carries an
  opaque receipt (`forms.<id>.receipts`, hashed, for the receipt lifetime), and
  the thanks page shows that submission's results unless the form keeps them
  back.

Daily maintenance re-enqueues pending alerts and releases settled slots; intake
closes while it is failed or more than 26 hours old. Health reports counts only.

## Rendering

Forms render at request time into the slot of the site's own page for them,
or into a fallback page on the theme's tokens. The markup is semantic and
works without JavaScript; a small inline script shows a multi-step form one
step at a time. Stable classes: `form`, `form__step`, `form__step-intro`,
`form__field`, `form__field--long`, `form__field--choice`, `form__choice`,
`form__error`, `form__notice`, `form__progress`, `form__back`, `form__next`,
`form__outcomes`, `form__outcome`. The engine's own look starts every rule at
`:where(.form)`, so a site restyles any part with `.form` in front of its
selector.

## Validation

From this package: `bun test` and `bun run typecheck`.
