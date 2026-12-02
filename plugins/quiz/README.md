# @brains/quiz

Quizzes on a brain's site, on the forms engine (`@brains/forms`). A quiz is a
form defined in the brain's content that targets `quiz-result`; each one taken
is a `quiz-result` record. The package is in the canonical catalog for explicit
addition (`add: [quiz]`) and belongs to no bundle. The package default-exports
a declarative service on the forms engine (`createQuizPackage()`), which owns
the `quiz-result` type; the canonical brain composes it under the plugin id
`quiz`, after `QUIZ_DEPENDENCIES`. There are no built-in quizzes and no public
tools.

## Quiz results

A `quiz-result` is restricted and never embedded, indexed or used as a
projection source. It says itself what was asked and answered, so a later edit
to its quiz never changes it:

- `quiz` (the form's id), `language` when it was taken in a translation, and
  `receivedAt`;
- `results`: each scored dimension's result as it was shown (`dimension`,
  `title`, `outcome`, `outcomeTitle`, and `secondary` and `secondaryTitle`
  when its dimension names a second outcome);
- `answers`: each answered question as the taker saw it (`field`, `label`, and
  the text given or the words of the options chosen);
- `name` and `email` when the quiz asks for them and the taker gave them;
- `scores`: what every outcome scored in each dimension, behind the results,
  under the titles the taker would have seen; a result written before scores
  were kept has none;
- `readings`: each reading the quiz takes, in the words the taker would have
  seen (`reading`, `title`, and its `value`, `band` and `bandTitle`, its
  `line`, or a profile's dimension as `of` and its `axes`);
- `status` (`new` or `handled`) and `notification` (`pending`, `sent`,
  `failed`, or `none` for a quiz that sends no alert);
- `report`, for a quiz that asks for one: `pending`, `written`, `sent` or
  `failed`;
- `reportText`: the report written from it, as it was sent, last in the body
  under `## Report`, its own headings two levels deeper so they never read as
  the result's sections.

Results are filed under their quiz (`<quiz>:<key>`), so Studio lists them by
quiz. A result is a to-do in the "Quiz results" Inbox source only when its taker
left an email; every result is in Studio. The owner's alert carries the answers
and results, with Reply-To the taker's email when there is one.

A quiz may ask `name` (text) and `email` (email) for contact details; a quiz
asking either as another kind is refused.

## Quiz reports

A quiz asks for a report with a `report` block in its form:

```yaml
report:
  instructions: >-
    Open with a one-line diagnosis. Then read each result in turn, quoting
    the answers that support it, and close with three next steps.
```

`instructions` is the owner's method for that quiz's report, in their own
words: what it covers, how each result is read, and its tone.

- A result of such a quiz is stored with `report: pending` → a `quiz:report`
  job is queued with the result's id, never its content → the job writes the
  report from the result and the instructions, and keeps it on the result.
- The taker left an email → the report is emailed to them, as text and as
  HTML, under the quiz's title → the result says `report: sent`. The mail
  refuses it, or the brain has no notifications → `failed`, and the report is
  kept. No email → `written`.
- The model is given the quiz's title, the language it was taken in, each
  result as shown with its outcome's text, what every outcome scored, and
  each question with its answer. It is never given the taker's name or email.
- Only an owed report is worked on: a job that runs again writes and sends
  nothing twice, and a result its owner deleted is left alone.
- A failed job is retried, and fails without quoting what was answered. What
  is still `pending` is queued again at start and by the daily maintenance.
  The result and the owner's alert do not depend on it.
- The email is answered to the owner's address, when their anchor profile
  gives one: its email, or the email among its links.
- The result's Inbox detail says where its report stands.
- A result taken before its quiz asked for a report, or whose report the mail
  refused, offers **Send report** in the Inbox once the quiz asks for one: it
  marks the report `pending` and queues it.
- Studio edits `instructions` as long text.

How every report is written, whatever its quiz, is the prompt `quiz:report`,
editable under Prompts.

A quiz with a report sends each result's answers to the brain's AI provider,
and mails what the model wrote to the taker without the owner reading it
first. A quiz without one does neither.

## Validation

From this package: `bun test` and `bun run typecheck`.
