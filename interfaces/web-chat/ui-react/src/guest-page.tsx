/** @jsxImportSource react */
import "@brains/utils/zod-without-eval";
import { createRoot } from "react-dom/client";
import { ASK_DRAFT_KEY } from "@brains/contracts/chat";
import { takeAskDraft } from "../../src/ask-draft";
import { GuestApp } from "./GuestApp";

// The public Ask page: the guest conversation alone, never the signed-in app.
const root = document.querySelector<HTMLElement>(
  "[data-web-chat-root][data-guest-chat]",
);

if (root) {
  createRoot(root).render(
    <GuestApp
      initialDraft={takeAskDraft(ASK_DRAFT_KEY)}
      name={root.getAttribute("data-guest-name") ?? "the Brain"}
      siteLabel={root.getAttribute("data-guest-label") ?? "Brain"}
    />,
  );
}
