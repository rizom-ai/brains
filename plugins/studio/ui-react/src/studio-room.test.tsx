/** @jsxImportSource react */
import { installDomGlobals, type RestoreGlobals } from "@brains/test-utils";
import {
  ROOM_FILE_MAX_BYTES,
  type Room,
  type RoomMessageView,
} from "@brains/contracts";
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
let sent: {
  roomId: string;
  sendId: string;
  text: string;
  mentions?: string[];
  replyTo?: string;
}[];
let seen: string[];
let sentFiles: string[];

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
    if (init?.method === "POST") {
      const message = JSON.parse(String(init.body));
      if (url.pathname.endsWith("/room-seen")) {
        seen.push(message.messageId);
        return Response.json({ marked: true });
      }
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
  windowInstance = new Window({ url: "http://brain.test/chat" });
  restoreGlobals = installDomGlobals(windowInstance, {
    Event: windowInstance.Event,
    KeyboardEvent: windowInstance.KeyboardEvent,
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
  seen = [];
  sentFiles = [];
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
        <StudioApiProvider api={api}>
          <StudioRoom room={ROOM} phoneHidden={true} onBack={() => {}} />
        </StudioApiProvider>,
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
    await list([{ ...ROOM, unread: 2 }]);
    // The open room shows its messages, and no count.
    expect(shown()).not.toContain("new message");
    const link = document.querySelector("button");
    expect(link?.getAttribute("aria-current")).toBe("true");
    await act(async () => link?.click());
    expect(opened).toEqual([ROOM.id]);
  });
});
