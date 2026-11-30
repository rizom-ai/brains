import {
  MAIL_FONT,
  MAIL_INK,
  MAIL_MUTED,
  mailHeaderRow,
  renderMailFrame,
} from "@brains/utils/mail-frame";
import { escapeHtml } from "@brains/utils/string-utils";

/** One answer as the owner reads it: the field's label and what was given. */
export interface FormAlertAnswer {
  label: string;
  value: string;
}

export interface FormAlertContent {
  answers: FormAlertAnswer[];
  /** A scored submission's results: each dimension and its outcome. */
  outcomes?: FormAlertAnswer[] | undefined;
  /** Where the owner marks the submission done. */
  inboxUrl: string;
  /** The alert's Reply-To is the person who submitted it. */
  replyable: boolean;
}

/** The alert's text: each answer under its label, then where to deal with it.
 * A multi-line answer starts on its own line. */
export function formAlertText(content: FormAlertContent): string {
  const answers = content.answers
    .filter((answer) => answer.value !== "")
    .map((answer) =>
      answer.value.includes("\n")
        ? `${answer.label}:\n${answer.value}`
        : `${answer.label}: ${answer.value}`,
    );
  const outcomes = (content.outcomes ?? []).map(
    (outcome) => `${outcome.label}: ${outcome.value}`,
  );
  return [
    ...answers,
    "",
    ...(outcomes.length > 0 ? ["Results:", ...outcomes, ""] : []),
    ...(content.replyable ? ["Reply to this email to answer."] : []),
    `Mark it done in your Inbox: ${content.inboxUrl}`,
  ].join("\n");
}

/** One answer as a paragraph: its label small above what was given, each
 * line of it kept. */
function answerHtml(answer: FormAlertAnswer): string {
  const value = answer.value.split("\n").map(escapeHtml).join("<br />");
  return `<p style="margin:0 0 14px;font-size:15px;line-height:1.5;"><span style="font-size:13px;color:${MAIL_MUTED};">${escapeHtml(answer.label)}</span><br />${value}</p>`;
}

/** The alert in the brain's mail frame: the form's title under the brain's
 * name, each answer, the results, and a button to the Inbox. */
export function formAlertHtml(
  content: FormAlertContent,
  frame: { readonly brainName: string; readonly title: string },
): string {
  const answers = content.answers
    .filter((answer) => answer.value !== "")
    .map(answerHtml)
    .join("");
  const outcomes = content.outcomes ?? [];
  const results =
    outcomes.length > 0
      ? `<p style="margin:8px 0 10px;font-size:13px;font-weight:600;color:${MAIL_INK};">Results</p>${outcomes.map(answerHtml).join("")}`
      : "";
  const inbox = escapeHtml(content.inboxUrl);
  return renderMailFrame({
    title: frame.title,
    rows: [
      mailHeaderRow({ eyebrow: frame.brainName, heading: frame.title }),
      `<tr><td style="padding:8px 32px 0;font-family:${MAIL_FONT};color:${MAIL_INK};">${answers}${results}
<table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:12px;"><tr><td style="background:${MAIL_INK};border-radius:6px;"><a href="${inbox}" style="display:inline-block;padding:10px 18px;font-size:14px;font-weight:600;color:#ffffff;text-decoration:none;">Mark it done in your Inbox</a></td></tr></table>
</td></tr>`,
    ],
    footer: content.replyable ? "Reply to this email to answer." : "",
  });
}
