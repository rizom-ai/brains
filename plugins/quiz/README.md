# @brains/quiz

Quizzes on a brain's site, on the forms engine (`@brains/forms`). A quiz is a
form defined in the brain's content that targets `quiz-result`; each one taken
is a `quiz-result` record. The package is in the canonical catalog for explicit
addition (`add: [quiz]`) and belongs to no bundle. The package default-exports
a declarative service on the forms engine (`createQuizPackage()`), which owns
the `quiz-result` type; the canonical brain composes it under the plugin id
`quiz`, after `QUIZ_DEPENDENCIES`. There are no built-in quizzes and no public
tools. The package also owns `quiz-report`, the report a quiz may have written
from each result.

## Quiz results

A `quiz-result` is restricted and never embedded, indexed or used as a
projection source. It says itself what was asked and answered, so a later edit
to its quiz never changes it:

- `quiz` (the form's id), `language` when it was taken in a translation, and
  `receivedAt`;
- `results`: each scored dimension's result as it was shown (`dimension`,
  `title`, `outcome`, `outcomeTitle`);
- `answers`: each answered question as the taker saw it (`field`, `label`, and
  the text given or the words of the options chosen);
- `name` and `email` when the quiz asks for them and the taker gave them;
- `status` (`new` or `handled`) and `notification` (`pending`, `sent`,
  `failed`, or `none` for a quiz that sends no alert).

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

- A result of such a quiz is stored → a `quiz:report` job is queued with the
  result's id, never its content → the job writes a `quiz-report` from the
  result and the instructions.
- The model is given the quiz's title, the language it was taken in, each
  result as shown with its outcome's text, and each question with its answer.
  It is never given the taker's name or email.
- The report is filed under its quiz as `<result id>-report`, restricted, and
  never embedded, indexed or used as a projection source. Its header names
  its `quiz`, `quizTitle`, `result`, `language` and `writtenAt`; its body is
  the report, the owner's to edit in Studio.
- A report is written once: a job that runs again, a result its owner
  deleted, and a quiz that no longer asks for one all write nothing.
- A failed job is retried, and fails without quoting what was answered. The
  result and the owner's alert do not depend on it.

How every report is written, whatever its quiz, is the prompt `quiz:report`,
editable under Prompts.

A quiz with a report sends each result's answers to the brain's AI provider.
A quiz without one never does.

## Validation

From this package: `bun test` and `bun run typecheck`.
