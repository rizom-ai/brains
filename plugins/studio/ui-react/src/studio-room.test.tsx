/** @jsxImportSource react */
import { installDomGlobals, type RestoreGlobals } from "@brains/test-utils";
import type { Room, RoomMessageView } from "@brains/contracts";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { Window } from "happy-dom";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { StudioApi } from "./api";
import { StudioApiProvider } from "./studio-api-context";
import { RoomList, StudioRoom } from "./studio-room";

const ROOM: Room = {
  id: "!team:brain",
  name: "Everyone",
  access: "ready",
  people: [
    { id: "@_brain:brain", name: "Rover", is: "brain" },
    { id: "@ada:brain", name: "Ada Lovelace", is: "you" },
    { id: "@bob:brain", name: "Bob" },
  ],
};

let restoreGlobals: RestoreGlobals;
let windowInstance: Window;
let root: Root;
/** The room as the server has it, oldest first. */
let messages: RoomMessageView[];
let older: RoomMessageView[];
let version: number;
let wake: () => void;
let refuse: boolean;
let sent: { roomId: string; sendId: string; text: string }[];

const said = (id: string, from: string, text: string): RoomMessageView => ({
  id,
  from,
  sentAt: 1_760_000_000_000,
  body: { kind: "text", text },
});

/** Something happens in the room, and whoever waits hears of it. */
function happens(message: RoomMessageView): void {
  messages.push(message);
  version += 1;
  wake();
}

const api = new StudioApi({
  basePath: "/studio",
  fetch: async (input, init): Promise<Response> => {
    const url = new URL(String(input), "http://brain.test");
    if (url.pathname.endsWith("/room-news")) {
      if (url.searchParams.get("seen") === `v${version}`) {
        await new Promise<void>((resolve, reject) => {
          wake = resolve;
          init?.signal?.addEventListener("abort", () =>
            reject(new Error("aborted")),
          );
        });
      }
      return Response.json({ seen: `v${version}` });
    }
    if (init?.method === "POST") {
      const message = JSON.parse(String(init.body));
      sent.push(message);
      if (refuse) return Response.json({ error: "no" }, { status: 503 });
      const id = `$${message.sendId}`;
      if (!messages.some((one) => one.id === id)) {
        happens(said(id, "@ada:brain", message.text));
      }
      return Response.json({ messageId: id });
    }
    return Response.json(
      url.searchParams.get("before")
        ? { messages: older }
        : { messages, ...(older.length > 0 && { before: "older" }) },
    );
  },
});

async function settle(): Promise<void> {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 15));
  });
}

async function show(room: Room = ROOM): Promise<void> {
  await act(async () =>
    root.render(
      <StudioApiProvider api={api}>
        <StudioRoom room={room} phoneHidden={false} onBack={() => {}} />
      </StudioApiProvider>,
    ),
  );
  await settle();
}

const shown = (): string => document.body.textContent;
const button = (label: string): HTMLButtonElement => {
  const found = [...document.querySelectorAll("button")].find(
    (one) => one.textContent === label,
  );
  if (!found) throw new Error(`No "${label}" button in: ${shown()}`);
  return found;
};

async function write(text: string): Promise<void> {
  const field = document.querySelector("textarea");
  if (!field) throw new Error("No message field");
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      windowInstance.HTMLTextAreaElement.prototype,
      "value",
    )?.set?.call(field, text);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
  const send = document.querySelector<HTMLButtonElement>(
    'button[aria-label="Send message"]',
  );
  await act(async () => send?.click());
  await settle();
}

beforeEach(() => {
  windowInstance = new Window({ url: "http://brain.test/chat" });
  restoreGlobals = installDomGlobals(windowInstance, {
    Event: windowInstance.Event,
    HTMLFormElement: windowInstance.HTMLFormElement,
    ResizeObserver: windowInstance.ResizeObserver,
    MutationObserver: windowInstance.MutationObserver,
  });
  messages = [said("$1", "@bob:brain", "Morning")];
  older = [];
  version = 1;
  wake = (): void => {};
  refuse = false;
  sent = [];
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

describe("a room in Studio", () => {
  it("shows who said what, and new messages as they come", async () => {
    await show();
    expect(shown()).toContain("Rover, you, Bob");
    expect(shown()).toContain("Morning");
    await act(async () => happens(said("$2", "@eve:else", "Hello there")));
    await settle();
    expect(shown()).toContain("Hello there");
    expect(shown()).toContain("eve");
  });

  it("sends a message once and shows it once", async () => {
    await show();
    await write("See you at noon");
    expect(sent).toMatchObject([{ roomId: ROOM.id, text: "See you at noon" }]);
    expect(shown().split("See you at noon")).toHaveLength(2);
    expect(shown()).not.toContain("Sending");
    expect(document.querySelector("textarea")?.value).toBe("");
  });

  it("keeps a message that was not sent, and tries the same one again", async () => {
    refuse = true;
    await show();
    await write("Important");
    expect(shown()).toContain("Important");
    refuse = false;
    await act(async () => button("Not sent. Try again").click());
    await settle();
    expect(sent).toHaveLength(2);
    expect(sent[1]?.sendId).toBe(sent[0]?.sendId ?? "none");
    expect(shown().split("Important")).toHaveLength(2);
    expect(shown()).not.toContain("Not sent");
  });

  it("puts earlier messages above, until there are none", async () => {
    older = [said("$0", "@bob:brain", "Long ago")];
    await show();
    await act(async () => button("Earlier messages").click());
    await settle();
    expect(shown().indexOf("Long ago")).toBeLessThan(
      shown().indexOf("Morning"),
    );
    expect(shown()).toContain("Long ago");
    expect(shown()).not.toContain("Earlier messages");
  });

  it("starts from the newest page when more came than one page holds", async () => {
    await show();
    // The laptop slept: nothing on the newest page is known here.
    older = [...messages];
    messages = [];
    await act(async () => happens(said("$90", "@bob:brain", "Much later")));
    await settle();
    expect(shown()).toContain("Much later");
    expect(shown()).not.toContain("Morning");
    await act(async () => button("Earlier messages").click());
    await settle();
    expect(shown()).toContain("Morning");
  });

  it("says why it cannot be read here", async () => {
    await show({ ...ROOM, access: "keys-elsewhere" });
    expect(shown()).toContain("Another Matrix app holds the keys");
    expect(document.querySelector("textarea")).toBeNull();
  });

  it("is listed only where there are rooms", async () => {
    const opened: string[] = [];
    const list = async (rooms: Room[]): Promise<void> =>
      act(async () =>
        root.render(
          <RoomList
            rooms={rooms}
            activeRoomId={ROOM.id}
            onSelect={(id) => opened.push(id)}
          />,
        ),
      );
    await list([]);
    expect(shown()).toBe("");
    await list([ROOM]);
    const link = document.querySelector("button");
    expect(link?.getAttribute("aria-current")).toBe("true");
    await act(async () => link?.click());
    expect(opened).toEqual([ROOM.id]);
  });
});
