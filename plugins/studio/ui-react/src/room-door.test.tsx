/** @jsxImportSource react */
import { installDomGlobals, type RestoreGlobals } from "@brains/test-utils";
import type {
  Room,
  RoomDoorChangeInput,
  RoomDoorOutcome,
  RoomDoorsView,
  RoomMessageView,
} from "@brains/contracts";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { Window } from "happy-dom";
import { QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { StudioApi } from "./api";
import { createStudioQueryClient } from "./query-client";
import { roomPreview, whoReads } from "./room-words";
import { StudioApiProvider } from "./studio-api-context";
import { watchRequests } from "../../test/fixtures/settled";
import { StudioRoom } from "./studio-room";

const ROOM: Room = {
  id: "!team:brain",
  kind: "team",
  name: "Everyone",
  access: "ready",
  people: [
    { id: "@_brain:brain", name: "Juniper", is: "brain" },
    { id: "@mara:brain", name: "Mara Quist", is: "you" },
    { id: "@tomas:brain", name: "Tomas Lund" },
  ],
};
const CONNECTED: Room = { ...ROOM, door: { app: "Discord", channel: "team" } };
const INES = {
  id: "77",
  name: "ines.m",
  hasAsked: false,
  messages: 1,
};
const channel = (
  name: string,
  more: Partial<RoomDoorsView["channels"][number]> = {},
): RoomDoorsView["channels"][number] => ({
  platform: "discord",
  channelId: name,
  name,
  isTeams: true,
  isTaken: false,
  ...more,
});
const OPEN: RoomDoorsView = {
  door: {
    state: "open",
    platform: "discord",
    channel: "team",
    people: [
      INES,
      {
        id: "88",
        name: "tomas_l",
        linkedTo: "@tomas:brain",
        hasAsked: false,
        messages: 4,
      },
    ],
  },
  channels: [],
};

let restoreGlobals: RestoreGlobals;
let windowInstance: Window;
let root: Root;
let doors: RoomDoorsView;
let messages: RoomMessageView[];
let outcome: RoomDoorOutcome | undefined;
let missing: string[];
let asked: string[];
let changes: RoomDoorChangeInput["change"][];
let answering: Promise<void> | undefined;

const { watch, held, settle } = watchRequests();
const api = new StudioApi({
  basePath: "/studio",
  fetch: watch(async (input, init): Promise<Response> => {
    const url = new URL(String(input), "http://brain.test");
    const path = url.pathname.split("/").at(-1) ?? "";
    asked.push(path);
    if (path === "room-news") {
      // Nothing more happens in the room.
      if (url.searchParams.has("seen"))
        await held(
          new Promise((_, reject) =>
            init?.signal?.addEventListener("abort", () =>
              reject(new Error("aborted")),
            ),
          ),
        );
      return Response.json({ seen: "1" });
    }
    if (path === "room-seen") return Response.json({ marked: true });
    if (path === "room-notes")
      return Response.json({
        notes: [{ id: "n", title: "Volunteers", href: "/studio/note/n" }],
      });
    if (path !== "room-doors") return Response.json({ messages });
    if (init?.method !== "POST") return Response.json(doors);
    changes.push(JSON.parse(String(init.body)).change);
    if (answering) await held(answering);
    return outcome
      ? Response.json({
          outcome,
          ...(outcome === "not-allowed" && { missing }),
        })
      : Response.json({ error: "no" }, { status: 503 });
  }),
});

async function show(room: Room = ROOM, isAdmin = true): Promise<void> {
  await act(async () =>
    root.render(
      <QueryClientProvider client={createStudioQueryClient()}>
        <StudioApiProvider api={api}>
          <StudioRoom
            room={room}
            team={[{ id: "@tomas:brain", name: "Tomas Lund" }]}
            isAdmin={isAdmin}
            phoneHidden={false}
            onBack={() => {}}
            onChanged={async () => {}}
            onLeft={() => {}}
          />
        </StudioApiProvider>
      </QueryClientProvider>,
    ),
  );
  await settle();
  await press(document.querySelector<HTMLElement>(".studio-room-who"));
}
const shown = (): string => document.body.textContent;
async function press(element: HTMLElement | null | undefined): Promise<void> {
  if (!element) throw new Error(`Not there: ${shown()}`);
  await act(async () => element.click());
  await settle();
}
const button = (label: string): HTMLButtonElement | undefined =>
  [...document.querySelectorAll("button")].find(
    (one) => one.textContent === label,
  );

beforeEach(() => {
  windowInstance = new Window({ url: "http://brain.test/chat" });
  restoreGlobals = installDomGlobals(windowInstance, {
    Event: windowInstance.Event,
    CustomEvent: windowInstance.CustomEvent,
    NodeFilter: windowInstance.NodeFilter,
    KeyboardEvent: windowInstance.KeyboardEvent,
    HTMLFormElement: windowInstance.HTMLFormElement,
    HTMLInputElement: windowInstance.HTMLInputElement,
    getComputedStyle: windowInstance.getComputedStyle.bind(windowInstance),
    ResizeObserver: windowInstance.ResizeObserver,
    MutationObserver: windowInstance.MutationObserver,
  });
  doors = {
    channels: [channel("team"), channel("welcome", { isTeams: false })],
  };
  messages = [];
  outcome = "done";
  missing = ["Manage Webhooks"];
  asked = [];
  changes = [];
  answering = undefined;
  const container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});
afterEach(async () => {
  await act(async () => root.unmount());
  await windowInstance.happyDOM.abort();
  windowInstance.close();
  restoreGlobals();
});

describe("a channel of another chat app", () => {
  it("is connected once an admin says who can read it", async () => {
    await show();
    await press(button("Connect a channel"));
    expect(shown()).toContain("Guests can read this one");
    const [team, welcome] =
      document.querySelectorAll<HTMLButtonElement>('[role="radio"]');
    expect(team?.getAttribute("aria-checked")).toBe("true");
    expect(welcome?.disabled).toBe(true);
    expect(button("Connect #team")?.disabled).toBe(true);
    expect(shown()).toContain(
      "Tick the box first, if only your team can read #team",
    );
    expect(shown()).toContain("Only people on our team can read #team");
    await press(document.querySelector<HTMLElement>('[type="checkbox"]'));
    outcome = "not-allowed";
    await press(button("Connect #team"));
    expect(shown()).not.toContain("Tick the box first");
    expect(shown()).toContain(
      "still missing “Manage Webhooks” in this channel",
    );
    outcome = "done";
    await press(button("Connect #team"));
    expect(changes.at(-1)).toEqual({
      kind: "connect",
      platform: "discord",
      channelId: "team",
    });
    expect(document.querySelector('[role="dialog"]')).toBeNull();
  });

  it("can come from either app, and says what each needs", async () => {
    doors = {
      channels: [
        channel("team"),
        channel("plans", { platform: "slack", channelId: "C1" }),
      ],
    };
    await show();
    expect(shown()).toContain("From Discord or Slack");
    await press(button("Connect a channel"));
    expect(shown()).toContain("team on Discord");
    const slack = [
      ...document.querySelectorAll<HTMLElement>('[role="radio"]'),
    ].find((one) => one.textContent.includes("plans on Slack"));
    await press(slack);
    expect(shown()).toContain("Slack keeps its own copy");
    await press(document.querySelector<HTMLElement>('[type="checkbox"]'));
    outcome = "not-allowed";
    missing = ["chat:write.customize"];
    await press(button("Connect #plans"));
    expect(shown()).toContain("chat:write.customize");
    expect(changes.at(-1)).toEqual({
      kind: "connect",
      platform: "slack",
      channelId: "C1",
    });
    // Another choice does not make it about the other app.
    await press(document.querySelector<HTMLElement>('[role="radio"]'));
    expect(shown()).toContain(
      "Slack app is still missing “chat:write.customize”",
    );
    expect(shown()).not.toContain("still missing “chat:write.customize” in");
  });

  it("is nobody's to connect but an admin's, nor where there is none", async () => {
    await show(CONNECTED, false);
    expect(asked).not.toContain("room-doors");
    expect(shown()).toContain("What is said here is said there too.");
    expect(button("Disconnect #team")).toBeUndefined();
    await act(async () => root.render(null));
    doors = { channels: [] };
    await show();
    expect(shown()).not.toContain("From Discord");
  });

  it("cannot be connected while someone from outside is in the room", async () => {
    doors = { ...doors, shut: "outsiders" };
    await show();
    expect(shown()).toContain("Someone here is not on this team");
    expect(button("Connect a channel")).toBeUndefined();
  });

  it("is told of wherever someone reads or writes", async () => {
    doors = OPEN;
    messages = [
      {
        id: "$1",
        from: "@mara:brain",
        sentAt: 1,
        body: { kind: "note", text: "connected #team on Discord to this room" },
      },
      {
        id: "$2",
        from: "@_door_discord_77:brain",
        name: "ines.m",
        via: "Discord",
        sentAt: 2,
        body: { kind: "text", text: "Can I still join?" },
      },
    ];
    await show(CONNECTED);
    expect(shown()).toContain(
      "Everyone on the team, the brain and #team on Discord",
    );
    expect(shown()).toContain("People in #team on Discord see this too.");
    expect(document.querySelector(".studio-room-event")?.textContent).toBe(
      "You connected #team on Discord to this room",
    );
    expect(document.querySelector(".studio-room-via")?.textContent).toBe(
      "Discord",
    );
    expect(button("Reply")?.getAttribute("aria-label")).toBe("Reply to ines.m");
    expect(shown()).toContain("On the team, also writes from Discord");
    expect(shown()).toContain("ines.mNot linked");
    expect(shown()).not.toContain("tomas_l");
  });

  it("lets an admin say who somebody from there is", async () => {
    doors = OPEN;
    await show(CONNECTED);
    await press(button("Link…"));
    expect(shown()).toContain("Discord ID 77");
    expect(button("Link")?.disabled).toBe(true);
    const people = [
      ...document.querySelectorAll<HTMLElement>('[role="radio"]'),
    ];
    // Tomas has an account there already, and the brain is nobody.
    expect(people).toHaveLength(1);
    await press(people[0]);
    await press(button("Link to you"));
    expect(changes.at(-1)).toEqual({
      kind: "link-person",
      person: "77",
      account: "@mara:brain",
    });
    expect(document.querySelector('[role="dialog"]')).toBeNull();
  });

  it("loses what one person wrote, after saying which notes stay", async () => {
    doors = OPEN;
    await show(CONNECTED);
    await press(button("Remove…"));
    expect(shown()).toContain("Remove what ines.m wrote on Discord?");
    expect(shown()).toContain("One message in this room.");
    expect(document.querySelector('a[href="/studio/note/n"]')).not.toBeNull();
    expect(shown()).toContain("The brain deletes its own copy.");
    expect(shown()).toContain(
      "Decisions, insights and action items made from it stay. Delete them on the Memory page or in the Library.",
    );
    expect(shown()).not.toContain("forgets");
    outcome = "partly";
    await press(button("Remove"));
    expect(shown()).toContain("Some messages could not be removed yet.");
    outcome = "done";
    await press(button("Remove"));
    expect(changes).toEqual([
      { kind: "remove-person", person: "77" },
      { kind: "remove-person", person: "77" },
    ]);
  });

  it("leaves the next question open when a cancelled one is done late", async () => {
    doors = OPEN;
    await show(CONNECTED);
    await press(button("Remove…"));
    const answer = Promise.withResolvers<void>();
    answering = answer.promise;
    await press(button("Remove"));
    expect(button("One moment…")?.disabled).toBe(true);
    await press(button("Cancel"));
    await press(button("Disconnect #team"));
    await act(async () => answer.resolve());
    await settle();
    expect(changes).toEqual([{ kind: "remove-person", person: "77" }]);
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain(
      "Disconnect #team?",
    );
  });

  it("is let go with its messages kept, unless asked to delete them", async () => {
    doors = OPEN;
    await show(CONNECTED);
    await press(button("Disconnect #team"));
    outcome = undefined;
    await press(button("Disconnect"));
    expect(shown()).toContain("Could not make this change.");
    const [, remove] =
      document.querySelectorAll<HTMLButtonElement>('[role="radio"]');
    await press(remove);
    outcome = "done";
    await press(button("Disconnect"));
    expect(changes).toEqual([
      { kind: "disconnect", keep: true },
      { kind: "disconnect", keep: false },
    ]);
  });

  it("can still be cleared after it was let go", async () => {
    doors = {
      ...doors,
      door: {
        state: "ended",
        platform: "discord",
        channel: "team",
        people: [INES],
      },
    };
    await show();
    expect(shown()).toContain("#team is no longer connected.");
    expect(button("Connect a channel")).toBeDefined();
    await press(button("Delete what came from Discord"));
    await press(button("Delete"));
    expect(changes).toEqual([{ kind: "disconnect", keep: false }]);
  });

  it("reads well in the list and in a room without people", () => {
    const last = (from: string, body: RoomMessageView["body"]): Room => ({
      ...CONNECTED,
      last: { id: "$1", from, name: "ines.m", sentAt: 1, body },
    });
    expect(roomPreview(last("@x:brain", { kind: "text", text: "Hello" }))).toBe(
      "ines.m: Hello",
    );
    expect(
      roomPreview(last("@mara:brain", { kind: "note", text: "left it" })),
    ).toBe("You left it");
    expect(whoReads(ROOM)).toBe("Everyone on the team and the brain");
  });
});
