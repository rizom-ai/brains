/** @jsxImportSource react */
import { installDomGlobals, type RestoreGlobals } from "@brains/test-utils";
import { afterEach, beforeEach, expect, it } from "bun:test";
import { Window } from "happy-dom";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { untilShown, watchRequests } from "../../test/fixtures/settled";
import { StudioApi, type EntityDetail } from "./api";
import { ApplicationChanges } from "./application-changes";
import { CanvasSession } from "./chat-canvas-session";
import { StudioApiProvider } from "./studio-api-context";

const updated = "2026-12-01T00:00:00.000Z";
const call: EntityDetail = {
  entityType: "opportunity",
  id: "harbor-call",
  contentHash: "call-1",
  frontmatter: { title: "Harbor call" },
  body: "",
  created: updated,
  updated,
};
const sources = [
  { entityType: "project", id: "harbor", updated },
  { entityType: "opportunity", id: call.id, updated },
];
const before = "## 1. Team\n\nWe are a team.";

let restoreGlobals: RestoreGlobals;
let root: Root;
let canvas: CanvasSession;
/** Answers each source that is read again. */
let read: () => Response | Promise<Response>;

const { watch, held, settle } = watchRequests();
const api = new StudioApi({
  basePath: "/studio",
  fetch: watch(async () => read()),
});
const button = (label: string): HTMLButtonElement => {
  const found = [...document.querySelectorAll("button")].find(
    (one) => one.textContent === label,
  );
  if (!found) throw new Error(`No ${label}: ${document.body.textContent}`);
  return found;
};
async function press(label: string): Promise<void> {
  await act(async () => button(label).click());
}
const body = (): string | undefined => canvas.snapshot().document?.draft.body;
const status = (): string | undefined =>
  document.querySelector('[role="status"], [role="alert"]')?.textContent;
async function accept(): Promise<void> {
  await press("Review revision 1");
  await press("Accept");
  await press("Apply accepted to draft");
}

beforeEach(async () => {
  const windowInstance = new Window({ url: "http://brain.test/studio" });
  restoreGlobals = installDomGlobals(windowInstance, {
    Event: windowInstance.Event,
    CustomEvent: windowInstance.CustomEvent,
    NodeFilter: windowInstance.NodeFilter,
    HTMLInputElement: windowInstance.HTMLInputElement,
    MutationObserver: windowInstance.MutationObserver,
    getComputedStyle: windowInstance.getComputedStyle.bind(windowInstance),
  });
  read = (): Response => Response.json({ entity: call });
  canvas = new CanvasSession();
  canvas.application(call, before, sources);
  const page = document.createElement("div");
  page.setAttribute("data-studio-root", "");
  page.setAttribute("data-studio-principal-id", "u-mara");
  document.body.append(page);
  root = createRoot(page);
  await act(async () =>
    root.render(
      <StudioApiProvider api={api}>
        <ApplicationChanges
          canvas={canvas}
          project="harbor"
          opportunity={call.id}
          requirements={[{ requirement: "Team", draft: "We are a crew." }]}
          owner="u-mara"
        />
      </StudioApiProvider>,
    ),
  );
});
afterEach(async () => {
  await act(async () => root.unmount());
  restoreGlobals();
});

it("applies a revision once every source was read again", async () => {
  const answers = Promise.withResolvers<void>();
  read = async (): Promise<Response> => {
    await held(answers.promise);
    return Response.json({ entity: call });
  };
  await accept();
  expect(button("Review revision 1").disabled).toBe(true);
  expect(body()).toBe(before);
  await act(async () => answers.resolve());
  await untilShown(() => status() !== undefined, "what came of it");
  expect(status()).toBe("Accepted changes applied to your private draft.");
  expect(body()).toBe("## 1. Team\n\nWe are a crew.");
});

it.each([
  [
    (): Response =>
      Response.json({
        entity: { ...call, updated: "2026-12-02T00:00:00.000Z" },
      }),
    "The sources or canvas changed, or the draft is too long. No revision applied.",
  ],
  [
    (): Response => Response.json({ error: "gone" }, { status: 404 }),
    "Could not verify this revision. Your draft is unchanged.",
  ],
])(
  "leaves the draft as it was, and can be tried again",
  async (reply, text) => {
    read = reply;
    await accept();
    await settle();
    expect(status()).toBe(text);
    expect(body()).toBe(before);
    expect(button("Review revision 1").disabled).toBe(false);

    read = (): Response => Response.json({ entity: call });
    await accept();
    await settle();
    expect(status()).toBe("Accepted changes applied to your private draft.");
  },
);
