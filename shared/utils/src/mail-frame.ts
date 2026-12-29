import { escapeHtml } from "./string-utils";

/**
 * The one look of the brain's own mail: a white card on a light ground,
 * the brain's name small above a heading, and a quiet footer. Table
 * layout and inline styles, as mail clients need; a `<style>` block only
 * for mail whose body is rendered markdown, which inline styles cannot
 * reach.
 */
export const MAIL_FONT = "-apple-system,'Segoe UI',Helvetica,Arial,sans-serif";
export const MAIL_MONO = "ui-monospace,SFMono-Regular,Menlo,Consolas,monospace";
export const MAIL_INK = "#1d2126";
export const MAIL_MUTED = "#5f6873";
export const MAIL_FAINT = "#7a838d";

/** The class a row's cell takes when it holds rendered markdown. */
export const MAIL_MARKDOWN_CLASS = "mail-markdown";

const LANGUAGE_TAG = /^[A-Za-z]{2,8}(?:-[A-Za-z0-9]{1,8})*$/u;

const MARKDOWN_STYLE = `<style>
.${MAIL_MARKDOWN_CLASS} h1{margin:24px 0 10px;font-size:20px;line-height:1.3;font-weight:600;}
.${MAIL_MARKDOWN_CLASS} h2{margin:24px 0 10px;font-size:17px;line-height:1.35;font-weight:600;}
.${MAIL_MARKDOWN_CLASS} h3{margin:20px 0 8px;font-size:15px;font-weight:600;}
.${MAIL_MARKDOWN_CLASS} p,.${MAIL_MARKDOWN_CLASS} li{font-size:15px;line-height:1.6;}
.${MAIL_MARKDOWN_CLASS} p{margin:0 0 12px;}
.${MAIL_MARKDOWN_CLASS} ul,.${MAIL_MARKDOWN_CLASS} ol{margin:0 0 12px;padding-left:22px;}
.${MAIL_MARKDOWN_CLASS} a{color:${MAIL_INK};}
.${MAIL_MARKDOWN_CLASS} blockquote{margin:0 0 12px;padding:8px 14px;border-left:3px solid ${MAIL_INK};background:#f6f7f8;}
.${MAIL_MARKDOWN_CLASS} code{font-family:${MAIL_MONO};font-size:13px;background:#f1f3f5;border-radius:4px;padding:1px 5px;}
.${MAIL_MARKDOWN_CLASS} > :first-child{margin-top:0;}
</style>`;

export interface MailFrameInput {
  /** The reader's language, as a language tag; English by default. */
  readonly lang?: string | undefined;
  /** The page title, as plain text. */
  readonly title: string;
  /** The card's rows, each a whole `<tr>`, in order. */
  readonly rows: readonly string[];
  /** The footer's HTML, set small and faint beneath the rows. */
  readonly footer: string;
  /** Whether a row holds rendered markdown, which then gets its type. */
  readonly markdown?: boolean | undefined;
}

export function renderMailFrame(input: MailFrameInput): string {
  const lang = input.lang ?? "en";
  if (!LANGUAGE_TAG.test(lang)) throw new Error("Invalid mail language");
  return `<!doctype html>
<html lang="${lang}">
<head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" /><title>${escapeHtml(input.title)}</title>${input.markdown ? MARKDOWN_STYLE : ""}</head>
<body style="margin:0;padding:0;background:#f6f7f8;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f6f7f8;"><tr><td align="center" style="padding:32px 16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border:1px solid #e1e4e8;border-radius:8px;">
${input.rows.join("\n")}
<tr><td style="padding:24px 32px 32px;font-family:${MAIL_FONT};font-size:12px;line-height:1.5;color:${MAIL_FAINT};">${input.footer}</td></tr>
</table>
</td></tr></table>
</body>
</html>
`;
}

/** The opening row: the brain's name, small, above the mail's heading. */
export function mailHeaderRow(input: {
  readonly eyebrow: string;
  readonly heading: string;
}): string {
  return `<tr><td style="padding:32px 32px 8px;font-family:${MAIL_FONT};color:${MAIL_INK};">
<p style="margin:0 0 6px;font-size:13px;color:${MAIL_MUTED};">${escapeHtml(input.eyebrow)}</p>
<h1 style="margin:0 0 16px;font-size:22px;line-height:1.3;font-weight:600;">${escapeHtml(input.heading)}</h1>
</td></tr>`;
}

/** A row of rendered markdown, typeset by the frame's markdown style. */
export function mailMarkdownRow(html: string): string {
  return `<tr><td class="${MAIL_MARKDOWN_CLASS}" style="padding:8px 32px 0;font-family:${MAIL_FONT};color:${MAIL_INK};">${html}</td></tr>`;
}

/** Plain text as a row of paragraphs: a blank line parts them, a single
 * line break stays one. */
export function mailTextRows(text: string): string {
  const paragraphs = text
    .split(/\n{2,}/u)
    .map((paragraph) => paragraph.trim())
    .filter((paragraph) => paragraph !== "")
    .map(
      (paragraph) =>
        `<p style="margin:0 0 12px;font-size:15px;line-height:1.6;">${paragraph
          .split("\n")
          .map(escapeHtml)
          .join("<br />")}</p>`,
    )
    .join("");
  return `<tr><td style="padding:8px 32px 0;font-family:${MAIL_FONT};color:${MAIL_INK};">${paragraphs}</td></tr>`;
}
