/** Web Chat owns this mount; the dashboard owns the disclosure. */
import "@brains/utils/zod-without-eval";
import {
  ASK_FILL_ATTRIBUTE,
  ASK_SHEET_ATTRIBUTE,
  ASK_SHEET_MEDIA,
} from "@brains/contracts";
import { mountGuestBox } from "./guest-box";
import "./guest-dashboard.css";

const root = document.querySelector<HTMLElement>("[data-guest-dashboard]");
const invitation = root?.closest("details");
if (root && invitation) {
  let mounted = false;
  const mountWhenOpen = (): void => {
    if (!invitation.open) return;
    const draft = root.getAttribute(ASK_FILL_ATTRIBUTE);
    root.removeAttribute(ASK_FILL_ATTRIBUTE);
    if (!mounted) {
      mounted = true;
      if (draft && window.matchMedia(ASK_SHEET_MEDIA).matches)
        root.setAttribute(ASK_SHEET_ATTRIBUTE, "");
      mountGuestBox(root, false, draft ?? "");
      return;
    }
    const input = root.querySelector("textarea");
    if (!draft || !input) return;
    // As in the site boot, notify React without clicking Send or remounting.
    const setter = Object.getOwnPropertyDescriptor(
      HTMLTextAreaElement.prototype,
      "value",
    )?.set;
    setter?.call(input, draft);
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.focus();
  };
  invitation.addEventListener("toggle", mountWhenOpen);
  mountWhenOpen();
}
