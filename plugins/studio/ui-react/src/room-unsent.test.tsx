/** @jsxImportSource react */
import type { Room, RoomMessageView } from "@brains/contracts";
import { installDomGlobals, type RestoreGlobals } from "@brains/test-utils";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it } from "bun:test";
import { Window } from "happy-dom";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { watchRequests } from "../../test/fixtures/settled";
import { StudioApi } from "./api";
import { StudioApiProvider } from "./studio-api-context";
import { StudioRoom } from "./studio-room";

const { watch, held, settle } = watchRequests();
let restoreGlobals: RestoreGlobals;
let windowInstance: Window;
let root: Root;
let visit = 0;
let team: Room;
let other: Room;
let messages: RoomMessageView[];
let sent: string[];
/** How the room answers a message that is sent. */
let onSend: (sendId: string) => Promise<Response>;

const message = (id: string, from: string, text: string): RoomMessageView => ({
  id,
  from,
  sentAt: 1_760_000_000_000,
  body: { kind: "text", text },
});
const arrives = (sendId: string): Response => {
  messages.push(message(`$${sendId}`, "@ada", "Important"));
  return Response.json({ messageId: `$${sendId}` });
};

const api = new StudioApi({
  basePath: "/studio",
  fetch: watch(async (input, init): Promise<Response> => {
    const url = new URL(String(input), "http://brain.test");
    if (url.pathname.endsWith("/room-news"))
      return url.searchParams.get("seen")
        ? held(
            new Promise<Response>((_resolve, reject) =>
              init?.signal?.addEventListener("abort", () =>
                reject(new Error("aborted")),
              ),
            ),
          )
        : Response.json({ seen: "v1" });
    if (init?.method === "POST") {
      if (!url.pathname.endsWith("/room-messages"))
        return Response.json(
          url.pathname.endsWith("/room-seen") ? { marked: true } : [],
        );
      const { sendId }: { sendId: string } = JSON.parse(String(init.body));
      sent.push(sendId);
      return onSend(sendId);
    }
    const here = url.searchParams.get("room") === team.id ? messages : [];
    return Response.json({ messages: here.slice(-2) });
  }),
});

async function open(room: Room, messageId?: string): Promise<void> {
  await act(async () =>
    root.render(
      <QueryClientProvider client={new QueryClient()}>
        <StudioApiProvider api={api}>
          <StudioRoom
            room={room}
            team={[]}
            messageId={messageId}
            phoneHidden={false}
            onBack={() => undefined}
            onChanged={async () => undefined}
            onLeft={() => undefined}
          />
        </StudioApiProvider>
      </QueryClientProvider>,
    ),
  );
  await settle();
}
async function say(text: string): Promise<void> {
  const field = document.querySelector("textarea");
  if (!field) throw new Error("No message field");
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      windowInstance.HTMLTextAreaElement.prototype,
      "value",
    )?.set?.call(field, text);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await act(async () =>
    document
      .querySelector<HTMLButtonElement>('button[aria-label="Send message"]')
      ?.click(),
  );
  await settle();
}
const shown = (): string => document.body.textContent;
const retry = (): HTMLButtonElement | undefined =>
  [...document.querySelectorAll("button")].find(
    (one) => one.textContent === "Not sent. Try again",
  );

beforeEach(() => {
  visit += 1;
  const people: Room["people"] = [
    { id: "@ada", name: "Ada", is: "you" },
    { id: "@bob", name: "Bob" },
  ];
  team = {
    id: `!team-${visit}`,
    kind: "team",
    name: "Everyone",
    access: "ready",
    people,
  };
  other = { ...team, id: `!launch-${visit}`, kind: "room", name: "Launch" };
  messages = [message("$1", "@bob", "Morning")];
  sent = [];
  onSend = async (): Promise<Response> =>
    Response.json({ error: "no" }, { status: 503 });
  windowInstance = new Window({ url: "http://brain.test/chat" });
  restoreGlobals = installDomGlobals(windowInstance, {
    Event: windowInstance.Event,
    HTMLFormElement: windowInstance.HTMLFormElement,
    getComputedStyle: windowInstance.getComputedStyle.bind(windowInstance),
    ResizeObserver: windowInstance.ResizeObserver,
  });
  root = createRoot(document.body.appendChild(document.createElement("div")));
});
afterEach(async () => {
  await act(async () => root.unmount());
  await windowInstance.happyDOM.close();
  restoreGlobals();
});

it("is still there to try again after a visit to another room, and arrives once", async () => {
  await open(team);
  await say("Important");
  await open(other);
  expect(shown()).not.toContain("Important");
  await open(team);
  expect(shown()).toContain("Important");
  onSend = async (sendId): Promise<Response> => arrives(sendId);
  await act(async () => {
    const button = retry();
    button?.click();
    button?.click();
  });
  await settle();
  expect(sent).toHaveLength(2);
  expect(sent[1]).toBe(sent[0] ?? "none");
  expect(shown().split("Important")).toHaveLength(2);
  expect(retry()).toBeUndefined();
});

it("is still there when a link leads to a message in the same room", async () => {
  await open(team);
  await say("Important");
  await open(team, "$1");
  expect(shown()).toContain("Important");
  expect(retry()).toBeDefined();
});

it("fails for who comes back, when it failed after they left", async () => {
  let fail = (): void => undefined;
  onSend = (): Promise<Response> =>
    held(
      new Promise((resolve) => {
        fail = (): void => resolve(Response.json({}, { status: 503 }));
      }),
    );
  await open(team);
  await say("Important");
  await open(other);
  await open(team);
  expect(shown()).toContain("Sending…");
  expect(sent).toHaveLength(1);
  await act(async () => fail());
  await settle();
  expect(retry()).toBeDefined();
});

it("does not stay on its way when the room moved on in the meantime", async () => {
  let arrive = (): void => undefined;
  onSend = (sendId): Promise<Response> =>
    held(
      new Promise((resolve) => {
        arrive = (): void => resolve(arrives(sendId));
      }),
    );
  await open(team);
  await say("Important");
  await open(other);
  await act(async () => {
    arrive();
    messages.push(message("$8", "@bob", "Yes"), message("$9", "@bob", "Noon"));
  });
  await settle();
  await open(team);
  expect(shown()).toContain("Noon");
  expect(shown()).not.toContain("Sending…");
  expect(sent).toHaveLength(1);
});
