/** @jsxImportSource react */
import { installDomGlobals, type RestoreGlobals } from "@brains/test-utils";
import { deferred, type Deferred } from "@brains/utils/deferred";
import { afterEach, beforeEach, expect, it, spyOn, type Mock } from "bun:test";
import { Window } from "happy-dom";
import { act, type ComponentProps } from "react";
import { createRoot, type Root } from "react-dom/client";
import { Consultation } from "./Consultation";
import type { ConsultationResponse } from "../../src/consultation-contract";

const peers = [
  { domain: "jo.example", name: "Jo" },
  { domain: "sam.example", name: "Sam" },
];
const offer: ConsultationResponse = { state: "offer", peers, signedIn: true };
const review = (expiresIn = 120_000): ConsultationResponse => ({
  state: "review",
  account: "Mira",
  peers,
  message: "The full message",
  expiresAt: Date.now() + expiresIn,
  approvalId: "one",
});

let dom: Window;
let restore: RestoreGlobals;
let root: Root;
let host: HTMLElement;
let fetcher: Mock<typeof fetch>;
/** What this brain still has to answer, by the order it was asked. */
let waiting: Deferred<Response>[];
let sending: boolean[];
let revised: number;

beforeEach(() => {
  dom = new Window({ url: "https://brain.test/ask" });
  restore = installDomGlobals(dom, {
    CustomEvent: dom.CustomEvent,
    KeyboardEvent: dom.KeyboardEvent,
  });
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  waiting = [];
  sending = [];
  revised = 0;
  fetcher = spyOn(globalThis, "fetch").mockImplementation(
    Object.assign(
      (_url: unknown, init?: RequestInit): Promise<Response> => {
        const answer = deferred<Response>();
        init?.signal?.addEventListener("abort", () =>
          answer.reject(new Error("aborted")),
        );
        waiting.push(answer);
        return answer.promise;
      },
      { preconnect: fetch.preconnect },
    ),
  );
});
afterEach(async () => {
  await act(async () => root.unmount());
  fetcher.mockRestore();
  await dom.happyDOM.abort();
  dom.close();
  restore();
});

async function render(
  overrides: Partial<ComponentProps<typeof Consultation>> = {},
): Promise<void> {
  await act(async () =>
    root.render(
      <Consultation
        id="owned"
        question="What is public?"
        cards={undefined}
        current
        onSending={(now) => sending.push(now)}
        hasDraft={false}
        revise={() => {
          revised += 1;
        }}
        {...overrides}
      />,
    ),
  );
}
async function answer(result?: ConsultationResponse): Promise<void> {
  const next = waiting.shift();
  if (!next) throw new Error("Nothing was asked");
  await act(async () =>
    result
      ? next.resolve(Response.json(result))
      : next.resolve(new Response("private detail", { status: 503 })),
  );
}
const button = (text: string): HTMLButtonElement => {
  const found = [...host.querySelectorAll("button")].find((each) =>
    each.textContent.includes(text),
  );
  if (!found) throw new Error(`No ${text} button`);
  return found;
};
const click = (text: string): Promise<void> =>
  act(async () => button(text).click());
const shown = (): string => host.textContent;

async function reviewing(expiresIn?: number): Promise<void> {
  await render();
  await answer(offer);
  await click("Ask these 2 Brains");
  await answer(review(expiresIn));
}

it("prepares a review once, and says when none came of it", async () => {
  await render();
  expect(shown()).toBe("");
  await answer(offer);
  const ask = button("Ask these 2 Brains");
  await act(async () => {
    ask.click();
    ask.click();
  });
  expect(waiting).toHaveLength(1);
  expect(button("Preparing review…").disabled).toBe(true);
  await answer();
  expect(shown()).toBe("Review unavailable. Nothing sent.");
  expect(document.activeElement).toBe(host.querySelector(".brain-consult"));
});

it("asks for an account before a review", async () => {
  await render();
  await answer(offer);
  await click("Ask these");
  await answer({ state: "offer", peers, signedIn: false });
  expect(shown()).toContain("Sign in to review");
  expect(shown()).toContain("Sign in with an active account on this site");
});

it("cancels with Escape, once", async () => {
  await reviewing();
  const escape = (): void => {
    host
      .querySelector(".brain-consult")
      ?.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
      );
  };
  await act(async () => {
    escape();
    escape();
  });
  expect(waiting).toHaveLength(1);
  expect(shown()).toContain("The full message");
  expect(button("Send once").disabled).toBe(true);
  expect(button("Cancel").disabled).toBe(true);
  await answer({ state: "cancelled" });
  expect(shown()).toBe("Cancelled. Nothing sent.");
  expect(sending).toEqual([]);
});

it("never offers to resend a message whose delivery is unknown", async () => {
  await reviewing();
  await click("Send once");
  expect(sending).toEqual([true]);
  expect(shown()).toContain("Waiting for replies…");
  await answer();
  expect(sending).toEqual([true, false]);
  expect(shown()).toContain("It won’t be resent.");
  expect(shown()).not.toContain("private detail");
  expect(host.querySelector("button")).toBeNull();
});

it("takes an answer that does not fit what was sent as no proof of delivery", async () => {
  await reviewing();
  await click("Send once");
  await answer(offer);
  expect(shown()).toContain("The message may have been delivered.");
  expect(host.querySelector("button")).toBeNull();
});

it("ends a review that expires, but not one that is being decided", async () => {
  await reviewing(30);
  await act(async () => Bun.sleep(60));
  expect(shown()).toBe("This review expired. Nothing sent.");

  await act(async () => root.unmount());
  root = createRoot(host);
  await reviewing(30);
  await click("Send once");
  await act(async () => Bun.sleep(60));
  expect(shown()).toContain("Waiting for replies…");
});

it("puts the question back to revise it", async () => {
  await reviewing();
  await click("Revise and ask again");
  await answer({ state: "cancelled" });
  expect(revised).toBe(1);
  expect(shown()).toContain("Ask the revised question here first");
});

it("keeps what was written while the review was cancelled", async () => {
  await reviewing();
  await click("Revise and ask again");
  await render({ hasDraft: true });
  await answer({ state: "cancelled" });
  expect(revised).toBe(0);
  expect(shown()).toBe("Cancelled. Nothing sent.");
});

it("can be asked again after another question interrupted its review", async () => {
  await render();
  await answer(offer);
  await click("Ask these");
  // Another question was sent, turned away, and taken back.
  await render({ current: false });
  expect(shown()).toBe("");
  waiting = [];
  await render();
  await answer(offer);
  expect(button("Ask these 2 Brains").disabled).toBe(false);
  await click("Ask these");
  await answer(review());
  expect(shown()).toContain("The full message");
});

it("keeps a review that another question only hid", async () => {
  await reviewing();
  await render({ current: false });
  expect(shown()).toBe("");
  await render();
  // The brain makes no second review while this one stands.
  await answer(offer);
  expect(shown()).toContain("The full message");
  await click("Send once");
  expect(waiting).toHaveLength(1);
});
