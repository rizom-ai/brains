import {
  MAIL_FONT,
  MAIL_INK,
  MAIL_MUTED,
  mailHeaderRow,
  renderMailFrame,
} from "@brains/utils/mail-frame";
import { escapeHtml } from "@brains/utils/string-utils";

/** The mail that asks an address whether it signed up. It repeats nothing the
 * form was given, so a stranger cannot write to someone through it. */
export function confirmationMail(
  link: string,
  brainName: string,
): { title: string; body: string; html: string } {
  const title = `Confirm your subscription to ${brainName}`;
  const asked = `Someone signed this address up for the ${brainName} newsletter. If that was you, confirm it`;
  const fine =
    "The link works once, for a day. Didn't sign up? Ignore this mail; you won't be subscribed.";
  const safe = escapeHtml(link);
  return {
    title,
    body: [`${asked}:`, "", link, "", fine].join("\n"),
    html: renderMailFrame({
      title,
      rows: [
        mailHeaderRow({ eyebrow: brainName, heading: title }),
        `<tr><td style="padding:8px 32px 0;font-family:${MAIL_FONT};color:${MAIL_INK};font-size:15px;line-height:1.5;">
<p style="margin:0 0 16px;">${escapeHtml(asked)}.</p>
<table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="background:${MAIL_INK};border-radius:6px;"><a href="${safe}" style="display:inline-block;padding:10px 18px;font-size:14px;font-weight:600;color:#ffffff;text-decoration:none;">Confirm subscription</a></td></tr></table>
<p style="margin:16px 0 0;font-size:13px;color:${MAIL_MUTED};">${escapeHtml(fine)}</p>
</td></tr>`,
      ],
      footer: escapeHtml(brainName),
    }),
  };
}
