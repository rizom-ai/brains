/** @jsxImportSource react */
import { installDomGlobals, type RestoreGlobals } from "@brains/test-utils";
import { deferred, type Deferred } from "@brains/utils/deferred";
import { afterEach, beforeEach, expect, it } from "bun:test";
import { Window } from "happy-dom";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { ConfirmationPart } from "./data-parts";

let dom: Window;
let restore: RestoreGlobals;
let root: Root;
let responses: { id: string; approved: boolean }[];
let answer: Deferred<void>;

beforeEach(() => {
  dom = new Window({ url: "https://brain.test/" });
  restore = installDomGlobals(dom);
  root = createRoot(document.body.appendChild(document.createElement("div")));
  responses = [];
});
afterEach(async () => {
  await act(async () => root.unmount());
  await dom.happyDOM.abort();
  dom.close();
  restore();
});

const render = (data: unknown): Promise<void> =>
  act(async () =>
    root.render(
      <ConfirmationPart
        data={data}
        addToolApprovalResponse={(input) => {
          responses.push(input);
          answer = deferred<void>();
          return answer.promise;
        }}
      />,
    ),
  );
const buttons = (): HTMLButtonElement[] => [
  ...document.querySelectorAll("button"),
];
async function click(label: string): Promise<void> {
  const button = buttons().find((each) => each.textContent === label);
  if (!button) throw new Error(`Missing ${label}`);
  await act(async () => button.click());
}
const state = (): string | null | undefined =>
  document.querySelector("section")?.getAttribute("data-state");
const error = (): string | undefined =>
  document.querySelector(".web-chat-error")?.textContent;

it("says why a decision did not arrive, and takes it again", async () => {
  await render({ id: "approval-1", title: "Publish the note?" });
  expect(state()).toBe("pending");
  await click("Approve");
  expect(buttons().map((each) => each.disabled)).toEqual([true, true]);
  await act(async () => answer.reject(new Error("Offline")));
  expect(error()).toBe("Offline");
  expect(state()).toBe("pending");
  expect(buttons().map((each) => each.disabled)).toEqual([false, false]);

  await click("Approve");
  expect(error()).toBeUndefined();
  await act(async () => answer.resolve());
  expect(responses).toEqual([
    { id: "approval-1", approved: true },
    { id: "approval-1", approved: true },
  ]);
  expect(state()).toBe("resolved");
  expect(buttons()).toHaveLength(0);
});

it("shows a declined action as decided", async () => {
  await render({ approval: { id: "approval-2" }, title: "Publish the note?" });
  await click("Decline");
  await act(async () => answer.resolve());
  expect(responses).toEqual([{ id: "approval-2", approved: false }]);
  expect(buttons()).toHaveLength(0);
});

it("sends nothing without an approval to answer", async () => {
  await render({ title: "Publish the note?" });
  await click("Approve");
  expect(responses).toEqual([]);
  expect(error()).toBe("Missing approval id");
});
