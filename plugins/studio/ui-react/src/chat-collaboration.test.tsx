/** @jsxImportSource react */
import { afterEach, beforeEach, expect, it } from "bun:test";
import { installDomGlobals, type RestoreGlobals } from "@brains/test-utils";
import type { Room } from "@brains/contracts";
import { createChatClient } from "@brains/contracts/chat";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Window } from "happy-dom";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { destination } from "../../src/chat-request";
import { watchRequests } from "../../test/fixtures/settled";
import { StudioApi } from "./api";
import { CanvasSession } from "./chat-canvas-session";
import { Collaboration } from "./chat-collaboration";
import { StudioApiProvider } from "./studio-api-context";

const room: Room = {
  id: "!mira",
  name: "Mira",
  kind: "person",
  access: "ready",
  directRecipient: "@mira:brain.test",
  people: [
    { id: "@noor:brain.test", name: "Noor", is: "you" },
    { id: "@mira:brain.test", name: "Mira" },
  ],
};
const proposal = {
  id: "0b0e7c1e-6a52-4a0c-9f0e-3a8f4f0c1d11",
  session: "review",
  roomId: room.id,
  recipient: "@mira:brain.test",
  text: "Can you check the budget?",
  audience: destination([room], room.id, "@mira:brain.test") ?? "",
  expires: Date.now() + 600_000,
  claimed: false,
};
const plan = {
  revision: 1,
  profile: "",
  rules: [],
  asks: [],
  done: [],
};

const { watch, settle } = watchRequests();
let restoreGlobals: RestoreGlobals;
let windowInstance: Window;
let root: Root;
/** How the brain answers a message that is sent. */
let onSend: () => Response;
let sent: number;

beforeEach(async () => {
  sent = 0;
  onSend = (): Response =>
    Response.json({
      ...plan,
      proposal: { ...proposal, claimed: true, messageId: "$one" },
    });
  windowInstance = new Window({ url: "http://brain.test/studio" });
  windowInstance.document.body.innerHTML =
    '<div id="root" data-studio-root data-studio-principal-id="noor"></div>';
  restoreGlobals = installDomGlobals(windowInstance);
  const api = new StudioApi({
    basePath: "/studio",
    fetch: watch(async (input, init) => {
      if (String(input).endsWith("/rooms"))
        return Response.json({
          owner: "noor",
          rooms: [room],
          people: [],
          teams: [],
          invitations: [],
        });
      const { plan: action } = JSON.parse(String(init?.body));
      if (action.kind === "send") {
        sent += 1;
        return onSend();
      }
      return Response.json({
        ...plan,
        ...(action.kind === "prepare" && { proposal }),
      });
    }),
  });
  const container = document.getElementById("root");
  if (!container) throw new Error("No root");
  root = createRoot(container);
  await act(async () =>
    root.render(
      <QueryClientProvider client={new QueryClient()}>
        <StudioApiProvider api={api}>
          <Collaboration
            offer={{
              session: "review",
              owner: "noor",
              key: "one",
              review: {
                collaboration: {
                  project: "Harbor",
                  request: proposal.text,
                  colleague: "Mira",
                },
                mode: "review",
                sources: [
                  {
                    entityType: "note",
                    id: "budget",
                    updated: "2026-12-01T00:00:00.000Z",
                    title: "Budget",
                    number: 1,
                  },
                ],
                requirements: [],
              },
            }}
            chatClient={createChatClient({ apiPath: "/api/chat", fetch })}
            canvas={{
              canvas: new CanvasSession(),
              canvasOpen: false,
              dirtyCanvas: false,
            }}
            dismiss={() => {}}
          />
        </StudioApiProvider>
      </QueryClientProvider>,
    ),
  );
  await settle();
});
afterEach(async () => {
  await act(async () => root.unmount());
  await windowInstance.happyDOM.close();
  restoreGlobals();
});

const buttons = (): string[] =>
  [...document.querySelectorAll("button")].map((b) => b.textContent);
const said = (): string | undefined =>
  document.querySelector('p[role="status"]')?.textContent;
async function press(name: string): Promise<void> {
  const button = [...document.querySelectorAll("button")].find(
    (b) => b.textContent === name,
  );
  if (!button) throw new Error(`No button ${name}: ${buttons().join(", ")}`);
  await act(async () => button.click());
  await settle();
}

it("shows a message before it is sent, and where it went", async () => {
  await press("Review message");
  expect(document.body.textContent).toContain("To Mira");
  expect(buttons()).toEqual(["Send", "Edit", "Cancel"]);
  await press("Send");
  expect(document.querySelector("a")?.textContent).toBe("Sent · Open message");
  expect(buttons()).toEqual(["Close"]);
  expect(sent).toBe(1);
});

it("never offers to send again what may have arrived", async () => {
  onSend = (): Response =>
    Response.json(
      { error: "Unconfirmed", code: "unconfirmed" },
      { status: 409 },
    );
  await press("Review message");
  await press("Send");
  expect(said()).toStartWith("Delivery unconfirmed.");
  expect(document.body.textContent).toContain("To Mira");
  expect(buttons()).toEqual(["Close"]);
});

it("goes back to writing when the brain refused before anything left", async () => {
  onSend = (): Response => Response.json({ error: "Changed" }, { status: 409 });
  await press("Review message");
  await press("Send");
  expect(said()).toStartWith("Not sent:");
  expect(buttons()).toEqual(["Review message", "Cancel"]);
  expect(document.querySelector("textarea")?.value).toBe(proposal.text);
  await press("Review message");
  expect(said()).toBeUndefined();
  expect(buttons()).toEqual(["Send", "Edit", "Cancel"]);
});

it("takes a message back to edit it", async () => {
  await press("Review message");
  await press("Edit");
  expect(buttons()).toEqual(["Review message", "Cancel"]);
  expect(sent).toBe(0);
});
