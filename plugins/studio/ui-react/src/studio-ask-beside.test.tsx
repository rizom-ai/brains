/** @jsxImportSource react */
import { AppFetchProvider, type AppFetch } from "@brains/app-ui-react";
import type { Room, RoomsView } from "@brains/contracts";
import { installDomGlobals, type RestoreGlobals } from "@brains/test-utils";
import { QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { Window } from "happy-dom";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { StudioApi } from "./api";
import type { AskSelection } from "./ask-panel-model";
import { createStudioQueryClient } from "./query-client";
import { StudioApiProvider } from "./studio-api-context";
import { StudioAskBeside } from "./studio-ask-beside";
import { StudioChatDraftStore } from "./studio-chat-drafts";
import { watchRequests } from "../../test/fixtures/settled";

const ADA = { id: "@ada:brain", name: "Ada", is: "you" as const };
const BOB = { id: "@bob:brain", name: "Bob Reed" };
const CY = { id: "@cy:brain", name: "Cy" };
const BRAIN = { id: "@_brain:brain", name: "Rover", is: "brain" as const };
const SELECTED = [{ name: "selection", label: "Selection" }];
const ABOUT = { entityType: "note", entityId: "lantern" };
const TALK: Room = {
  id: "!talk",
  kind: "room",
  name: "Lantern night",
  access: "ready",
  about: ABOUT,
  people: [BRAIN, ADA, BOB],
};

let restoreGlobals: RestoreGlobals;
let windowInstance: Window;
let root: Root;
let view: RoomsView;
let posted: { path: string; body: unknown }[];
let sharing: unknown;
let brainReads: boolean;
let inChat: string[];
let dropped: number;
let answers: unknown[];
let applied: { text: string; fromBrains: readonly string[] }[];

const { watch, held, settle } = watchRequests();

const fetch: AppFetch = watch(async (input, init) => {
  const { pathname } = new URL(String(input), "http://brain.test");
  if (pathname === "/api/chat/uploads")
    return Response.json({
      id: "upload-6f1d2c3b-8a4e-4d5f-9b6a-7c8d9e0f1a2b",
      ref: {
        kind: "upload",
        id: "upload-6f1d2c3b-8a4e-4d5f-9b6a-7c8d9e0f1a2b",
      },
      filename: "selection.md",
      mediaType: "text/markdown",
      sizeBytes: 12,
      createdAt: "2026-12-24T12:00:00Z",
      url: "/api/chat/uploads/passage",
      downloadUrl: "/api/chat/uploads/passage?download=true",
    });
  if (init?.method === "POST" && !pathname.endsWith("/room-seen"))
    posted.push({ path: pathname, body: JSON.parse(String(init.body)) });
  if (pathname === "/api/chat/context-sessions")
    return Response.json({ conversationId: "own" });
  if (pathname.startsWith("/api/chat/messages"))
    return Response.json({ messages: answers });
  if (pathname.endsWith("/ask-agent"))
    return Response.json({
      agentId: "boreal.example",
      state: "completed",
      response: "The lanterns stay lit.",
      sources: [],
    });
  if (pathname.startsWith("/api/chat/sessions")) return Response.json(sharing);
  if (pathname.endsWith("/room-readers"))
    return Response.json({ people: [BOB], brainReads });
  if (pathname.endsWith("/room-messages") && init?.method === "POST")
    return Response.json({ messageId: "$1" });
  if (pathname.endsWith("/room-messages"))
    return Response.json({ messages: [] });
  if (pathname.endsWith("/room-news"))
    return held(
      new Promise((_resolve, reject) =>
        init?.signal?.addEventListener("abort", () => reject(new Error("off"))),
      ),
    );
  if (pathname.endsWith("/rooms") && init?.method === "POST") {
    view = { ...view, rooms: [...view.rooms, TALK] };
    return Response.json({ roomId: TALK.id, unreached: [] });
  }
  if (pathname.endsWith("/rooms")) return Response.json(view);
  return Response.json({});
});

beforeEach(() => {
  windowInstance = new Window({ url: "http://brain.test/studio" });
  restoreGlobals = installDomGlobals(windowInstance, {
    ResizeObserver: windowInstance.ResizeObserver,
    Event: windowInstance.Event,
  });
  const container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  view = { rooms: [], people: [BOB, CY], teams: [], invitations: [] };
  posted = [];
  sharing = { sharing: null, readers: [{ id: "ada", name: "Ada", you: true }] };
  brainReads = true;
  inChat = [];
  dropped = 0;
  answers = [];
  applied = [];
});
afterEach(async () => {
  await act(async () => root.unmount());
  restoreGlobals();
  await windowInstance.happyDOM.close();
});

async function show(
  more: { roomId?: string; selection?: AskSelection; project?: boolean } = {},
): Promise<void> {
  await act(async () =>
    root.render(
      <AppFetchProvider fetch={fetch}>
        <QueryClientProvider client={createStudioQueryClient()}>
          <StudioApiProvider
            api={new StudioApi({ basePath: "/studio", fetch })}
          >
            <StudioAskBeside
              chatApiPath="/api/chat"
              draftStore={new StudioChatDraftStore()}
              entityType={more.project ? "project" : ABOUT.entityType}
              entityId={ABOUT.entityId}
              title="Lantern night"
              typeLabel="note"
              draft={{
                read: () => "The lanterns go out at eleven.",
                saved: () => "The lanterns go out at eleven.",
                write: (_field, text, fromBrains) =>
                  void applied.push({ text, fromBrains }),
              }}
              selection={more.selection ?? null}
              onClearSelection={() => void (dropped += 1)}
              fields={[{ name: "body", label: "Body" }, ...SELECTED]}
              agents={[{ id: "boreal.example", label: "Boreal" }]}
              onClose={() => undefined}
              onOpenInChat={(id) => void inChat.push(id)}
              roomId={more.roomId}
            />
          </StudioApiProvider>
        </QueryClientProvider>
      </AppFetchProvider>,
    ),
  );
  await settle();
}
const text = (): string => document.body.textContent;
function find(name: string): HTMLButtonElement {
  const found = [...document.querySelectorAll("button")].find(
    (one) =>
      one.getAttribute("aria-label") === name || one.textContent.includes(name),
  );
  if (!found) throw new Error(`No button ${name} in: ${text()}`);
  return found;
}
const press = async (name: string): Promise<void> => {
  await act(async () => find(name).click());
  await settle();
};
const began = (): boolean =>
  posted.some(({ path }) => path.endsWith("/context-sessions"));

describe("an answer put into the draft", () => {
  it("says which brains' content this brain's own answer may hold", async () => {
    answers = [
      {
        id: "a1",
        role: "assistant",
        content: "Here:\n\n```proposal body\nTheir rota.\n```",
        fromBrains: ["atlas.example"],
      },
    ];
    await show();
    await press("Replace the whole text");
    expect(applied).toEqual([
      { text: "Their rota.", fromBrains: ["atlas.example"] },
    ]);
  });

  it("says which brain a connected brain's answer is from", async () => {
    await show({ selection: { from: 0, to: 12, text: "The lanterns" } });
    const who = document.querySelector<HTMLSelectElement>("#studio-ask-who");
    const ask = document.querySelector<HTMLTextAreaElement>(
      "textarea.studio-chat-message",
    );
    if (!who || !ask) throw new Error("No one to ask");
    const type = (
      field: HTMLSelectElement | HTMLTextAreaElement,
      value: string,
    ): void => {
      const proto = Object.getPrototypeOf(field);
      Object.getOwnPropertyDescriptor(proto, "value")?.set?.call(field, value);
      field.dispatchEvent(new Event("input", { bubbles: true }));
      field.dispatchEvent(new Event("change", { bubbles: true }));
    };
    await act(async () => type(who, "boreal.example"));
    await act(async () => type(ask, "Rewrite this"));
    await act(async () =>
      ask.form?.dispatchEvent(
        new Event("submit", { bubbles: true, cancelable: true }),
      ),
    );
    await settle();
    await press("Replace selection");
    expect(text()).toContain("Replaced the selected text in the draft.");
    expect(applied).toEqual([
      {
        text: "The lanterns stay lit. go out at eleven.",
        fromBrains: ["boreal.example"],
      },
    ]);
  });
});

describe("the conversations beside an entry", () => {
  it("begin with one's own, with no tabs", async () => {
    await show();
    expect(began()).toBe(true);
    expect(text()).toContain("Only you see this.");
    expect(document.querySelectorAll("[aria-pressed]")).toHaveLength(0);
    expect(find("Bring in people")).toBeTruthy();
  });

  it("project membership pickup requires a separate explicit choice", async () => {
    await show({ project: true });
    await press("Bring in people");
    await press("Bob Reed");
    const opt = document.querySelector<HTMLInputElement>(
      'input[name="project-pickup"]',
    );
    expect(opt?.checked).toBe(false);
    await act(async () => opt?.click());
    await press("Start talking");
    expect(posted.at(-1)).toMatchObject({
      body: {
        about: {
          entityType: "project",
          entityId: ABOUT.entityId,
          projectPickup: true,
        },
      },
    });
  });
  it("start a new one with people who can read the entry", async () => {
    await show();
    await press("Bring in people");
    expect(text()).toContain("Bob Reed");
    expect(text()).not.toContain("Cy");
    expect(find("Start talking").disabled).toBe(true);
    await press("Bob Reed");
    await press("Start talking");
    expect(posted.at(-1)).toEqual({
      path: "/studio/api/rooms",
      body: {
        kind: "room",
        name: "Lantern night",
        people: [BOB.id],
        brain: true,
        about: ABOUT,
      },
    });
    expect(text()).toContain("Bob sees this too.");
    await press("Open in Chat");
    expect(inChat).toEqual([TALK.id]);
  });

  it("say when the brain cannot read the entry there", async () => {
    brainReads = false;
    await show();
    await press("Bring in people");
    expect(text()).toContain("though it cannot read this note there");
  });

  it("show only the rooms about this entry", async () => {
    view.rooms = [
      TALK,
      {
        ...TALK,
        id: "!else",
        about: { ...ABOUT, entityId: "x" },
        people: [CY],
      },
    ];
    await show();
    expect(find("Only you").getAttribute("aria-pressed")).toBe("true");
    expect(text()).not.toContain("Cy");
    await press("Bob");
    expect(text()).toContain("Bob sees this too.");
  });

  it("open on the room a link led from, and begin no chat of one's own", async () => {
    view.rooms = [TALK];
    await show({ roomId: TALK.id });
    expect(text()).toContain("Bob sees this too.");
    expect(began()).toBe(false);
    await press("Only you");
    expect(began()).toBe(true);
  });

  it("say so when that room is not theirs", async () => {
    await show({ roomId: "!gone" });
    expect(text()).toContain("This conversation is not open to you.");
    await press("Ask the brain instead");
    expect(began()).toBe(true);
  });

  it("quote the selected passage", async () => {
    view.rooms = [TALK];
    await show({
      roomId: TALK.id,
      selection: { from: 0, to: 12, text: "The lanterns" },
    });
    const field = document.querySelector("textarea");
    if (!field) throw new Error("Nowhere to write");
    await act(async () => {
      Object.getOwnPropertyDescriptor(
        windowInstance.HTMLTextAreaElement.prototype,
        "value",
      )?.set?.call(field, "Is eleven right?");
      field.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await press("Send message");
    expect(posted.at(-1)?.body).toMatchObject({
      text: "> The lanterns\n\nIs eleven right?",
    });
    expect(dropped).toBe(1);
  });
});
