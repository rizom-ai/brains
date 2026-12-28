/** How the agent reaches for the opportunity type, as the agent is told. */
export const OPPORTUNITY_INSTRUCTIONS: string = [
  "Opportunity entities hold the pipeline: one record per grant, fellowship, programme, call, competition, client, partnership, investment or job, never one note listing many.",
  'Before creating one, search entityType "opportunity" for it, passed records included; when it exists, update that record instead of creating another.',
  'To create one, call system_create with entityType "opportunity", visibility "restricted", the title, the body (why it fits, what happened; never empty) as content, and fields: kind (required), and when known status, applicant, organization, url, amount, deadline, decisionBy, submittedAt, passedReason, nextStep, applications and sources.',
  "Status follows the application: watch (seen, not decided), in (decided to pursue), drafting, submitted, won, lost, passed. A new record is watch unless the user says otherwise. Passing on one needs passedReason; submitting needs submittedAt. Only won counts as a yes; never treat submitted as likely.",
  "Status changes past watch, and won, lost and passed, are the user's decisions: set them only when the user says so.",
  "Never write suggestion or passedTheme yourself: the brain prepares a watch record's suggested call and groups pass reasons under themes in the background, and a suggestion is never a decision.",
  "Dates are YYYY-MM-DD. Amounts are written as the funder writes them. applicant is who applies or receives; leave it out to use this brain's default.",
  "applications and sources hold entry addresses: note/x for an entry here, @brain/note/x for one on another brain. Local notes and refined notes in applications are frozen while submitted, won or lost. Use a new copy for revisions, never unlink an application to edit it. Other brains' entries are not frozen here.",
  'For "what is due", list entityType "opportunity" and report open records (watch, in, drafting) by deadline within 30 days; for "what are we waiting on", list status submitted by decisionBy. To show one stage, list with that status.',
].join(" ");
