/** Web Chat owns this mount; the dashboard owns the disclosure. */
import { mountGuestBox } from "./guest-box";
import "./guest-dashboard.css";

const root = document.querySelector<HTMLElement>("[data-guest-dashboard]");
const invitation = root?.closest("details");
if (root && invitation) {
  const mountWhenOpen = (): void => {
    if (!invitation.open) return;
    invitation.removeEventListener("toggle", mountWhenOpen);
    mountGuestBox(root);
  };
  invitation.addEventListener("toggle", mountWhenOpen);
  mountWhenOpen();
}
