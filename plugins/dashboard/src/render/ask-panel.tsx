/** @jsxImportSource react */
import type { JSX } from "react";
import { ASK_STYLED_ATTRIBUTE } from "@brains/contracts";

/** Opening the invitation, not visiting the page, starts guest admission. */
export function AskPanel(): JSX.Element {
  return (
    <details className="dashboard-ask">
      <summary className="brain-invite">
        Ask a question <span aria-hidden="true">+</span>
      </summary>
      <div id="ask" data-guest-dashboard="" {...{ [ASK_STYLED_ATTRIBUTE]: "" }}>
        <p>Chat is unavailable until the public Ask interface is loaded.</p>
        <noscript>
          JavaScript is needed to ask a question. No question has been sent.
        </noscript>
      </div>
      <link rel="stylesheet" href="/ask/assets/dashboard.css" />
      <script type="module" src="/ask/assets/dashboard.js" />
    </details>
  );
}
