/** @jsxImportSource react */
import { installDomGlobals, type RestoreGlobals } from "@brains/test-utils";
import {
  ROOM_FILE_MAX_BYTES,
  type Room,
  type RoomEditView,
  type RoomMessageView,
  type RoomOpenInput,
} from "@brains/contracts";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { Window } from "happy-dom";
import { QueryClientProvider, type QueryClient } from "@tanstack/react-query";
import { act, type ReactElement, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { StudioApi } from "./api";
import { StudioApiProvider } from "./studio-api-context";
import { watchRequests } from "../../test/fixtures/settled";
import { createStudioQueryClient } from "./query-client";
import { NewConversation } from "./new-conversation";
import { RoomList } from "./room-list";
import type { RoomNote } from "./room-note";
import { StudioRoom } from "./studio-room";

const ROOM: Room = {
  id: "!team:brain",
  kind: "team",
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
let edits: RoomEditView[];
let version: number;
let wake: () => void;
let queries: QueryClient;
let refuse: boolean;
let sent: {
  roomId: string;
  sendId: string;
  text: string;
  mentions?: string[];
  replyTo?: string;
}[];
let seen: string[];
let missed: unknown[];
let catchUp: { points: string[]; count: number; isAll: boolean };
let sentFiles: string[];
let signals: unknown[];
let changes: string[];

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

function Providers({ children }: { children: ReactNode }): ReactElement {
  return (
    <QueryClientProvider client={queries}>
      <StudioApiProvider api={api}>{children}</StudioApiProvider>
    </QueryClientProvider>
  );
}

const { watch, held, settle } = watchRequests();

const api = new StudioApi({
  basePath: "/studio",
  fetch: watch(async (input, init): Promise<Response> => {
    const url = new URL(String(input), "http://brain.test");
    if (url.pathname.endsWith("/room-news")) {
      if (url.searchParams.get("seen") === `v${version}`) {
        await held(
          new Promise<void>((resolve, reject) => {
            wake = resolve;
            init?.signal?.addEventListener("abort", () =>
              reject(new Error("aborted")),
            );
          }),
        );
      }
      return Response.json({ seen: `v${version}` });
    }
    if (init?.body instanceof FormData) {
      const file = init.body.get("file");
      if (!(file instanceof File)) throw new Error("No file");
      // The first takes longest to send.
      if (sentFiles.length === 0) await Bun.sleep(5);
      sentFiles.push(file.name);
      if (refuse) return Response.json({ error: "no" }, { status: 503 });
      const id = `$${String(init.body.get("sendId"))}`;
      happens({
        ...said(id, "@ada:brain", ""),
        body: { kind: "file", name: file.name, bytes: file.size },
      });
      return Response.json({ messageId: id });
    }
    if (url.pathname.endsWith("/room-readers"))
      return Response.json({
        people: [{ id: "@dot:brain", name: "Dot" }],
        brainReads: true,
      });
    if (/\/room-(missed|assignment)$/.test(url.pathname)) {
      const request = JSON.parse(String(init?.body));
      missed.push(request);
      if (request.assignment)
        return Response.json(
          request.assignment.action === "start"
            ? {
                state: "ready",
                result: "Draft plan",
                count: 1,
                partial: true,
                id: request.assignment.id,
                instruction: request.assignment.instruction,
              }
            : { state: "idle" },
        );
      return refuse
        ? Response.json({ error: "no" }, { status: 502 })
        : Response.json(catchUp);
    }
    if (init?.method === "POST") {
      const message = JSON.parse(String(init.body));
      const change = /\/room-(people|leave)$/.exec(url.pathname)?.[1];
      if (change) {
        changes.push(`${change} ${JSON.stringify(message)}`);
        return refuse
          ? Response.json({ error: "no" }, { status: 503 })
          : Response.json({ unreached: [] });
      }
      if (url.pathname.endsWith("/room-activity")) {
        signals.push(message);
        return Response.json([
          { id: "@bob:brain", status: "active", typing: true, read: "$1" },
        ]);
      }
      if (url.pathname.endsWith("/room-seen")) {
        seen.push(message.messageId);
        return Response.json({ marked: true });
      }
      sent.push(message);
      if (message.mark) return Response.json({ messageId: "$marked" });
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
        : { messages, edits, ...(older.length > 0 && { before: "older" }) },
    );
  }),
});

async function show(
  room: Room = ROOM,
  more: Pick<Parameters<typeof StudioRoom>[0], "messageId" | "onMakeNote"> = {},
): Promise<void> {
  await act(async () =>
    root.render(
      <Providers>
        <StudioRoom
          room={room}
          team={[
            { id: "@bob:brain", name: "Bob" },
            { id: "@cy:brain", name: "Cy" },
          ]}
          phoneHidden={false}
          {...more}
          onBack={() => {}}
          onChanged={async () => changes.push("changed")}
          onLeft={() => changes.push("left")}
        />
      </Providers>,
    ),
  );
  await settle();
}

const shown = (): string => document.body.textContent;
const unlockLink = (): string | null | undefined =>
  [...document.querySelectorAll("a")]
    .find((one) => one.textContent === "Open your rooms here too")
    ?.getAttribute("href");
const button = (label: string): HTMLButtonElement => {
  const found = [...document.querySelectorAll("button")].find(
    (one) => one.textContent === label,
  );
  if (!found) throw new Error(`No "${label}" button in: ${shown()}`);
  return found;
};

async function type(text: string): Promise<HTMLTextAreaElement> {
  const field = document.querySelector("textarea");
  if (!field) throw new Error("No message field");
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      windowInstance.HTMLTextAreaElement.prototype,
      "value",
    )?.set?.call(field, text);
    field.setSelectionRange(text.length, text.length);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
  return field;
}

async function write(text: string): Promise<void> {
  await type(text);
  const send = document.querySelector<HTMLButtonElement>(
    'button[aria-label="Send message"]',
  );
  await act(async () => send?.click());
  await settle();
}

beforeEach(() => {
  signals = [];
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
  messages = [said("$1", "@bob:brain", "Morning")];
  older = [];
  edits = [];
  version = 1;
  queries = createStudioQueryClient();
  wake = (): void => {};
  refuse = false;
  sent = [];
  seen = [];
  missed = [];
  catchUp = { points: ["Decided: noon."], count: 6, isAll: true };
  sentFiles = [];
  changes = [];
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
    expect(shown()).toContain("Everyone on the team and the brain");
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

  it("makes a note of the messages picked, in the order they were said", async () => {
    messages.push(
      said("$2", "@ada:brain", "Noon it is"),
      said("$3", "@bob:brain", "Thanks"),
    );
    const notes: RoomNote[] = [];
    await show(ROOM, { onMakeNote: (note) => notes.push(note) });
    const pick = async (label: string, nth = 0): Promise<void> =>
      act(async () =>
        document
          .querySelectorAll<HTMLButtonElement>(`button[aria-label="${label}"]`)
          [nth]?.click(),
      );
    await pick("Note what you said");
    await pick("Note what Bob said");
    await pick("Note what Bob said", 1);
    expect(shown()).toContain("3 messages");
    await pick("Note what Bob said", 1);
    expect(shown()).toContain("2 messages");
    await act(async () => button("Make a note").click());
    expect(notes).toHaveLength(1);
    expect(notes[0]?.title).toBe("Morning");
    expect(notes[0]?.body).toMatch(/Bob[^]*Morning[^]*Ada[^]*Noon it is$/);
    await act(async () => button("Cancel").click());
    expect(shown()).not.toContain("Make a note");
  });

  it("catches up on a quiet room and delegates only after an explicit request", async () => {
    document.body.setAttribute("data-studio-root", "");
    document.body.setAttribute("data-studio-principal-id", "ada");
    await show();
    // Nothing is offered, or asked, until they want it.
    expect(shown()).not.toContain("Catch me up");
    expect(missed).toEqual([]);
    await click("Ask privately");
    await click("Catch me up");
    expect(missed.at(-1)).toEqual({ roomId: ROOM.id });
    expect(shown()).toContain("Decided: noon.");
    await press('[aria-label="Close what you missed"]');
    expect(missed.at(-1)).toMatchObject({
      expectedUserId: "ada",
      assignment: { action: "check" },
    });
    await type("Draft a plan");
    await click("Ask");
    expect(missed.at(-1)).toMatchObject({
      assignment: { action: "start", instruction: "Draft a plan" },
    });
    expect(shown()).toContain("Draft plan");
    expect(shown()).toContain(
      "Based on 1 message. Some messages were left out.",
    );
    expect(sent).toEqual([]);
  });

  it("keeps its tools beside its name, and finds and shows pins from there", async () => {
    await show();
    const tool = (label: string): HTMLButtonElement | null =>
      document.querySelector(`header button[aria-label="${label}"]`);
    await press('header button[aria-label="Search this room"]');
    expect(document.querySelector('input[aria-label="Search room"]')).not.toBe(
      null,
    );
    expect(tool("Search this room")?.getAttribute("aria-pressed")).toBe("true");
    await press('header button[aria-label="Search this room"]');
    expect(document.querySelector('input[aria-label="Search room"]')).toBe(
      null,
    );
    await press('header button[aria-label="Pinned messages"]');
    expect(shown()).toContain("Room pins");
  });

  it("does not offer to ask a brain that is not there", async () => {
    await show({ ...ROOM, kind: "room", people: ROOM.people.slice(1) });
    expect(shown()).not.toContain("Ask privately");
  });

  it("opens a distinct thread and sends its root; pin acknowledgements are not messages", async () => {
    await show();
    await click("React or pin");
    await click("Pin to room");
    expect(sent[0]).toMatchObject({
      mark: { target: "$1", symbol: "pin", on: true },
    });
    expect(shown()).toContain("Pinned");
    await type("For the room");
    await click("Thread");
    expect(document.querySelector("textarea")?.value).toBe("");
    await write("See you");
    expect(sent.at(-1)).toMatchObject({ text: "See you", thread: "$1" });
    await click("Back to room");
    expect(document.querySelector("textarea")?.value).toBe("For the room");
    await type("");
  });

  describe("with news since they were here", () => {
    const NEWS: Room = { ...ROOM, unread: 6, readTo: "$0", firstNew: "$1" };

    it("limits an empty summary to the messages that could be read", async () => {
      catchUp = { points: [], count: 2, isAll: false };
      await show(NEWS);
      await click("What did I miss?");
      expect(shown()).toContain(
        "Nothing stood out in the messages I could read.",
      );
      expect(shown()).toContain("Some messages were left out.");
      expect(shown()).not.toContain("Nothing that needs you");
    });

    it("offers a retry when none of the new messages could be read", async () => {
      catchUp = { points: [], count: 0, isAll: false };
      await show(NEWS);
      await click("What did I miss?");
      expect(shown()).not.toContain("Nothing that needs you");
      catchUp = { points: ["Meet at noon."], count: 4, isAll: false };
      await click("Try again");
      expect(shown()).toContain("Meet at noon.");
      expect(shown()).toContain("Some messages were left out.");
      expect(shown()).not.toContain("last 4");
    });

    it("shows where it begins, and tells what they missed when asked", async () => {
      await show(NEWS);
      expect(document.querySelector(".studio-room-new")).not.toBeNull();
      expect(shown()).toContain("6 new messages since you were here.");
      expect(missed).toEqual([]);
      refuse = true;
      await act(async () => button("What did I miss?").click());
      await settle();
      expect(shown()).toContain("could not answer");
      refuse = false;
      await act(async () => button("Try again").click());
      await settle();
      expect(missed.at(-1)).toEqual({ roomId: ROOM.id, after: "$0" });
      expect(shown()).toContain("Decided: noon.");
      expect(shown()).toContain(
        "Only you see this. Made from the 6 new messages.",
      );
    });

    it.each([
      ["a few messages", { ...NEWS, unread: 4 }],
      [
        "a room without the brain",
        { ...NEWS, kind: "room" as const, people: ROOM.people.slice(1) },
      ],
      ["nothing new", { ...ROOM, unread: 0 }],
    ])("does not offer it for %s", async (_what, room) => {
      await show(room);
      expect(shown()).not.toContain("What did I miss?");
    });
  });

  it("about an entry, lets in only who can read that", async () => {
    await show({
      ...ROOM,
      kind: "room",
      about: { entityType: "note", entityId: "lantern" },
    });
    const who = document.querySelector<HTMLButtonElement>(".studio-room-who");
    await act(async () => who?.click());
    await settle();
    await act(async () => button("Add people").click());
    expect(shown()).toContain("Dot");
    expect(shown()).not.toContain("Cy");
    expect(shown()).toContain("Only people who can read the entry");
  });

  it("shows a passage as a quote", async () => {
    messages = [said("$1", "@bob:brain", "> The lanterns\n\nIs it right?")];
    await show();
    expect(document.querySelector("blockquote")?.textContent).toBe(
      "The lanterns",
    );
    expect(shown()).toContain("Is it right?");
    expect(shown()).not.toContain("> The");
  });

  it("offers no note to someone who cannot make one", async () => {
    await show();
    expect(
      document.querySelector('button[aria-label^="Note what"]'),
    ).toBeNull();
  });

  it("goes back as far as the message a link leads to", async () => {
    older = [said("$0", "@bob:brain", "Long ago")];
    await show(ROOM, { messageId: "$0" });
    await settle();
    expect(document.querySelector("[data-sought]")?.textContent).toContain(
      "Long ago",
    );
  });

  it("says so when the message a link leads to is not there for them", async () => {
    older = [said("$0", "@bob:brain", "Long ago")];
    await show(ROOM, { messageId: "$gone" });
    await settle();
    expect(shown()).toContain("The message this link leads to is not here");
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

  it("shows an edit on a message from before the newest page", async () => {
    older = [
      said("$0", "@bob:brain", "Long ago"),
      said("$0a", "@bob:brain", "Mine"),
    ];
    edits = [
      { target: "$0", from: "@bob:brain", text: "At noon" },
      { target: "$0", from: "@bob:brain", text: "At ten" },
      { target: "$0a", from: "@cy:brain", text: "Forged" },
    ];
    await show();
    await act(async () => button("Earlier messages").click());
    await settle();
    expect(shown()).toContain("At noon (edited)");
    expect(shown()).not.toContain("Long ago");
    expect(shown()).not.toContain("At ten");
    expect(shown()).toContain("Mine");
    expect(shown()).not.toContain("Forged");

    // And one that comes while the message is on screen.
    edits = [{ target: "$0", from: "@bob:brain", text: "At one" }];
    await act(async () => happens(said("$2", "@bob:brain", "Changed it")));
    await settle();
    expect(shown()).toContain("At one (edited)");
    // Which stays once the edit has left the newest page too.
    edits = [];
    await act(async () => happens(said("$3", "@bob:brain", "See above")));
    await settle();
    expect(shown()).toContain("At one (edited)");
  });

  it("lets go of what was removed, also from before the newest page", async () => {
    older = [said("$0", "@bob:brain", "Long ago")];
    await show();
    await act(async () => button("Earlier messages").click());
    await settle();
    messages = [];
    messages.push(
      said("$1a", "@bob:brain", "Before it"),
      said("$2", "@bob:brain", "Still here"),
    );
    await act(async () => happens(said("$3", "@bob:brain", "And this")));
    await settle();
    messages = messages.filter(({ id }) => id !== "$2");
    await act(async () => happens(said("$4", "@bob:brain", "Newer")));
    await settle();
    expect(shown()).toContain("Before it");
    expect(shown()).toContain("And this");
    expect(shown()).not.toContain("Still here");
    await act(async () => button("Earlier messages").click());
    await settle();
    expect(shown()).toContain("Long ago");
    older = [];
    await act(async () =>
      happens({
        ...said("$5", "@ada:brain", ""),
        body: { kind: "note", text: "removed the Discord messages of ines.m" },
      }),
    );
    await settle();
    expect(shown()).toContain("Newer");
    expect(shown()).not.toContain("Long ago");
  });

  it("observes without sharing, and only shares the chosen signals, never draft text", async () => {
    await show();
    expect(signals).toEqual([]);
    await act(async () => button("Live activity").click());
    await settle();
    expect(signals).toEqual([
      { roomId: ROOM.id, expectedPerson: "@ada:brain" },
    ]);
    expect(shown()).toContain("Bob is typing");
    const toggle = async (label: string): Promise<void> => {
      const input = document.querySelector<HTMLInputElement>(
        `input[aria-label="${label}"]`,
      );
      expect(input?.checked).toBe(false);
      await act(async () => input?.click());
      await settle();
    };
    await toggle("Share presence");
    expect(signals.at(-1)).toMatchObject({ update: { status: "active" } });
    await toggle("Share read receipts");
    expect(signals.at(-1)).toMatchObject({ update: { read: "$1" } });
    await toggle("Share typing");
    await type("sensitive draft");
    await settle();
    expect(signals.at(-1)).toMatchObject({ update: { typing: true } });
    expect(JSON.stringify(signals)).not.toContain("sensitive draft");
    await act(async () => button("Stop live activity").click());
    await settle();
    expect(signals.at(-1)).toEqual({
      roomId: ROOM.id,
      expectedPerson: "@ada:brain",
      update: { tab: expect.any(String) },
    });
  });

  it("completes @everyone without sending and leaves expansion to the room", async () => {
    await show();
    const field = await type("Hi @eve");
    const pick = document.querySelector<HTMLButtonElement>('[role="option"]');
    expect(pick?.textContent).toContain("@everyone");
    await act(async () => pick?.click());
    expect(field.value).toBe("Hi @everyone ");
    expect(sent).toEqual([]);
    await write("Hi @everyone!");
    expect(sent).toMatchObject([
      { text: "Hi @everyone!", audience: "everyone" },
    ]);
    expect(sent[0]?.mentions).toBeUndefined();
  });

  it("suggests names after an @, and tells who is meant", async () => {
    await show();
    const field = await type("Ask @ro");
    expect(document.querySelector('[role="option"]')?.textContent).toBe(
      "@Rover",
    );
    await act(async () => {
      field.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
      );
    });
    // Where the next key lands, without waiting for anything.
    expect(field.selectionStart).toBe("Ask @Rover ".length);
    await settle();
    // Enter picked the name, and sent nothing.
    expect(field.value).toBe("Ask @Rover ");
    expect(sent).toEqual([]);
    await write("Ask @Rover what is new");
    expect(sent).toMatchObject([{ mentions: ["@_brain:brain"] }]);
  });

  it("answers a message, and shows what was answered", async () => {
    await show();
    await act(async () =>
      document
        .querySelector<HTMLButtonElement>('button[aria-label="Reply to Bob"]')
        ?.click(),
    );
    await write("Morning to you");
    expect(sent).toMatchObject([
      { text: "Morning to you", replyTo: "$1", mentions: ["@bob:brain"] },
    ]);
    expect(shown()).not.toContain("Don’t reply");
    await act(async () =>
      happens({ ...said("$5", "@bob:brain", "Good"), replyTo: "$1" }),
    );
    await settle();
    expect(document.querySelector(".studio-room-quote")?.textContent).toContain(
      "Bob: Morning",
    );
  });

  it("marks what is on the page as seen, and nothing while on another page", async () => {
    await show();
    expect(seen).toEqual(["$1"]);
    await act(async () =>
      root.render(
        <Providers>
          <StudioRoom
            room={ROOM}
            team={[]}
            phoneHidden={true}
            onBack={() => {}}
            onChanged={async () => undefined}
            onLeft={() => {}}
          />
        </Providers>,
      ),
    );
    await act(async () => happens(said("$2", "@bob:brain", "Later")));
    await settle();
    expect(seen).toEqual(["$1"]);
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

  it("shows images in place, and other files to download", async () => {
    const file = (id: string, name: string, more: object): RoomMessageView => ({
      ...said(id, "@bob:brain", ""),
      body: { kind: "file", name, ...more },
    });
    messages = [
      file("$1", "quay.png", { mediaType: "image/png", bytes: 10 }),
      file("$2", "page.svg", { mediaType: "image/svg+xml", bytes: 2048 }),
      file("$3", "film.mov", { bytes: ROOM_FILE_MAX_BYTES + 1 }),
    ];
    await show();
    const images = [...document.querySelectorAll("img")];
    expect(images.map(({ alt }) => alt)).toEqual(["quay.png"]);
    expect(images[0]?.getAttribute("src")).toBe(
      "/studio/api/room-file?room=%21team%3Abrain&message=%241",
    );
    const links = [...document.querySelectorAll("a[download]")];
    expect(links.map(({ textContent }) => textContent)).toEqual(["page.svg"]);
    expect(shown()).toContain("2 KB");
    expect(shown()).toContain("Too large to open here");
  });

  it("sends chosen files with the message, but none that is too large", async () => {
    await show();
    const choose = async (...files: File[]): Promise<void> => {
      const input = document.querySelector('input[type="file"]');
      if (!input) throw new Error("No way to attach");
      Object.defineProperty(input, "files", {
        value: files,
        configurable: true,
      });
      await act(async () =>
        input.dispatchEvent(new Event("change", { bubbles: true })),
      );
    };
    const huge = new File([], "huge.mov");
    Object.defineProperty(huge, "size", { value: ROOM_FILE_MAX_BYTES + 1 });
    await choose(new File(["a"], "a.txt"), new File(["b"], "b.txt"), huge);
    expect(shown()).toContain("huge.mov: too large");
    await act(async () => button("a.txt ×").click());
    refuse = true;
    await write("");
    expect(sentFiles).toEqual(["b.txt"]);
    expect(sent).toEqual([]);
    refuse = false;
    await act(async () => button("Not sent. Try again").click());
    await settle();
    expect(sentFiles).toEqual(["b.txt", "b.txt"]);
    expect(shown()).not.toContain("Not sent");
    expect(document.querySelector("a[download]")?.textContent).toBe("b.txt");
  });

  it("sends files and what is said with them in that order", async () => {
    await show();
    const input = document.querySelector('input[type="file"]');
    if (!input) throw new Error("No way to attach");
    Object.defineProperty(input, "files", {
      value: [new File(["a"], "a.txt"), new File(["b"], "b.txt")],
    });
    await act(async () =>
      input.dispatchEvent(new Event("change", { bubbles: true })),
    );
    await write("Both plans");
    await settle();
    expect(
      messages.slice(1).map(({ body }) => {
        if (body.kind === "file") return body.name;
        return body.kind === "text" ? body.text : body.kind;
      }),
    ).toEqual(["a.txt", "b.txt", "Both plans"]);
  });

  it("says why it cannot be read here", async () => {
    await show({
      ...ROOM,
      access: "keys-elsewhere",
      unlockPath: "/studio/my-account",
    });
    expect(shown()).toContain("made the keys to your messages");
    expect(document.querySelector("textarea")).toBeNull();
    expect(unlockLink()).toBe("/studio/my-account");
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
    await list([{ ...ROOM, unread: 2 }]);
    // The open room shows its messages, and no count.
    const count = (): string | null | undefined =>
      document.querySelector(".studio-room-unread")?.getAttribute("aria-label");
    expect(count()).toBeUndefined();
    const link = document.querySelector<HTMLButtonElement>(
      "button.studio-room-link",
    );
    expect(link?.getAttribute("aria-current")).toBe("true");
    await act(async () => link?.click());
    expect(opened).toEqual([ROOM.id]);
    await list([{ ...ROOM, id: "!other", unread: 2 }]);
    expect(count()).toBe("2 new messages");
    await list([
      {
        ...ROOM,
        id: "!other",
        recent: [
          {
            id: "$1",
            from: "@bob:brain",
            sentAt: 1,
            preview: "Found you",
            mentioned: true,
            fresh: true,
          },
        ],
      },
    ]);
  });

  const click = async (label: string): Promise<void> => {
    await act(async () => button(label).click());
    await settle();
  };
  const press = async (selector: string): Promise<void> => {
    await act(async () =>
      document.querySelector<HTMLElement>(selector)?.click(),
    );
    await settle();
  };
  const [rover, ada, bob] = ROOM.people;
  if (!rover || !ada || !bob) throw new Error("The room has three people");

  it("groups rooms, people, and chats with the brain", async () => {
    await act(async () =>
      root.render(
        <RoomList
          rooms={[
            { ...ROOM, last: said("$1", "@bob:brain", "Morning") },
            {
              ...ROOM,
              id: "!bob",
              kind: "person",
              name: "Bob",
              people: [ada, bob],
              last: said("$2", "@ada:brain", "Lunch?"),
            },
          ]}
          activeRoomId={null}
          onSelect={() => {}}
        />,
      ),
    );
    expect(shown()).toMatch(
      /Rooms.*Everyone.*Bob: Morning.*People.*Bob.*You: Lunch\?.*With the brain/,
    );
  });

  it("says who can read it, and when the brain is not there", async () => {
    const people = [ada, bob];
    await show({ ...ROOM, kind: "person", name: "Bob", people });
    expect(shown()).toContain("Only the two of you");
    expect(shown()).toContain("The brain is not here.");
    await show({ ...ROOM, id: "!r", kind: "room", name: "Budget", people });
    expect(shown()).toContain("You, Bob, without the brain");
    await show({ ...ROOM, id: "!b", kind: "brain", people: [rover, ada] });
    expect(shown()).toContain("Only you");
    expect(shown()).not.toContain("without the brain");
  });

  it("lets its people bring others in, and leave", async () => {
    const room: Room = { ...ROOM, kind: "room", name: "Budget" };
    await show(room);
    await press(".studio-room-who");
    await click("Add people");
    const options = [...document.querySelectorAll('[role="checkbox"]')];
    // Bob is there already.
    expect(options.map(({ textContent }) => textContent)).toEqual(["CCy"]);
    await press('[role="checkbox"]');
    refuse = true;
    await click("Add to the room");
    expect(shown()).toContain("Could not update room membership");
    refuse = false;
    await click("Add to the room");
    expect(changes.slice(1)).toEqual([
      `people {"roomId":"!team:brain","people":["@cy:brain"]}`,
      "changed",
    ]);
    changes = [];
    await click("Leave room");
    expect(changes).toEqual([]);
    await click("Yes, leave this room");
    expect(changes).toEqual([`leave {"roomId":"!team:brain"}`, "left"]);
  });

  it("tells someone from outside apart, whatever name they took", async () => {
    const guest = { id: "@x:elsewhere", name: "Cy" };
    await show({ ...ROOM, kind: "room", people: [...ROOM.people, guest] });
    await press(".studio-room-who");
    expect(shown()).toContain("CyNot on this team, @x:elsewhere");
    expect(shown().match(/Not on this team/g)).toHaveLength(1);
  });

  it("of a group follows the group", async () => {
    await show({ ...ROOM, kind: "group", name: "Board" });
    expect(shown()).toContain("You, Bob and the brain");
    await press(".studio-room-who");
    expect(shown()).toContain("Whoever is in the group Board is in this room.");
    expect(shown()).not.toContain("Leave room");
  });

  it("of the whole team is nobody's to change", async () => {
    await show();
    await press(".studio-room-who");
    expect(shown()).toContain("It follows the People page");
    expect(shown()).not.toContain("Add people");
    expect(shown()).not.toContain("Leave room");
  });

  const start = async (
    open: (input: RoomOpenInput) => Promise<string[]>,
  ): Promise<string[]> => {
    const happened: string[] = [];
    await act(async () =>
      root.render(
        <NewConversation
          people={[bob, { id: "@cy:brain", name: "Cy" }]}
          teams={[{ id: "alder.test", name: "Marrow Quay" }]}
          brainName="Rover"
          open={open}
          onAskBrain={() => happened.push("ask")}
          onClose={() => happened.push("closed")}
        />,
      ),
    );
    await settle();
    return happened;
  };
  const choose = async (name: string): Promise<void> => {
    const option = [...document.querySelectorAll("strong")].find(
      ({ textContent }) => textContent === name,
    );
    if (!option) throw new Error(`No "${name}" in: ${shown()}`);
    await act(async () => option.closest("button")?.click());
    await settle();
  };

  it("starts with someone by choosing them, and says when that failed", async () => {
    const opened: RoomOpenInput[] = [];
    const happened = await start(async (input) => {
      opened.push(input);
      if (opened.length === 1) throw new Error("away");
      return [];
    });
    await choose("Message somebody");
    await choose("Cy");
    expect(shown()).toContain("Could not start the conversation");
    expect(happened).toEqual([]);
    await choose("Cy");
    expect(opened[1]).toEqual({ kind: "person", person: "@cy:brain" });
    expect(happened).toEqual(["closed"]);
  });

  const name = (value: string): Promise<void> =>
    act(async () => {
      const field = document.querySelector("input");
      Object.getOwnPropertyDescriptor(
        windowInstance.HTMLInputElement.prototype,
        "value",
      )?.set?.call(field, value);
      field?.dispatchEvent(new Event("input", { bubbles: true }));
    });

  it("invites another team, and says when their brain is away", async () => {
    const opened: RoomOpenInput[] = [];
    const happened = await start(async (input) => {
      opened.push(input);
      return ["alder.test"];
    });
    await choose("Open a room");
    await name("Lantern night");
    await choose("Marrow Quay");
    expect(shown()).toContain("Marrow Quay will choose who takes part");
    expect(shown()).toContain("says only what both teams may see");
    await click("Open room");
    expect(opened).toEqual([
      {
        kind: "room",
        name: "Lantern night",
        people: [],
        teams: ["alder.test"],
        brain: true,
      },
    ]);
    expect(shown()).toContain("The brain of Marrow Quay could not be reached");
    expect(happened).toEqual([]);
  });

  it("starts as a room with a name, some people, and the brain or not", async () => {
    const opened: RoomOpenInput[] = [];
    await start(async (input) => {
      opened.push(input);
      return [];
    });
    await choose("Open a room");
    expect(button("Open room").disabled).toBe(true);
    await name("Poster");
    await choose("Bob");
    await choose("Rover, the brain");
    await click("Open room");
    expect(opened).toEqual([
      { kind: "room", name: "Poster", people: ["@bob:brain"], brain: false },
    ]);
  });
});
