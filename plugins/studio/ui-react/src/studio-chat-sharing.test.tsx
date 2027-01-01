/** @jsxImportSource react */
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { act } from "react";
import { OPEN_STUDIO_PALETTE_EVENT } from "./palette-events";
import { StudioChatDraftStore } from "./studio-chat-drafts";
import {
  type StudioChatFixture,
  createStudioChatFixture,
  click,
} from "./studio-chat-fixture";

let fixture: StudioChatFixture;
beforeEach(() => {
  fixture = createStudioChatFixture();
});
afterEach(() => fixture.close());

describe("sharing a chat", () => {
  const ada = { id: "ada", name: "Ada Vale", you: true };
  const bob = { id: "bob", name: "Bob Reed", you: false };
  const cy = { id: "cy", name: "Cy Lund", you: false };
  const mine = {
    sharing: null,
    readers: [ada],
    owned: {
      held: 1,
      people: [bob, cy],
      groups: [{ id: "grp_board", name: "Board", people: [ada, bob] }],
    },
  };
  let readers: unknown;
  let messages: unknown[];
  let shared: unknown[];
  let owner: string | undefined;
  let gone: boolean;

  beforeEach(() => {
    readers = mine;
    messages = [];
    shared = [];
    owner = undefined;
    gone = false;
    const listed = fixture.chatFetch;
    fixture.chatFetch = async (input, init): Promise<Response> => {
      const url = String(input);
      if (url.startsWith("/api/chat/sessions/sharing")) {
        if (gone)
          return new Response("Conversation not found", { status: 404 });
        if (init?.method === "PUT") {
          const { sharing } = JSON.parse(String(init.body));
          shared.push(sharing);
          readers = { ...mine, sharing, readers: [ada, bob] };
        }
        return Response.json(readers);
      }
      if (url.startsWith("/api/chat/messages"))
        return gone
          ? new Response("Conversation not found", { status: 404 })
          : Response.json({ messages });
      if (url === "/api/chat/sessions" && owner)
        return Response.json({
          sessions: [
            {
              id: "conversation-1",
              title: "Launch narrative",
              lastActiveAt: "2026-09-02T09:48:00.000Z",
              shared: { owner },
            },
          ],
        });
      return listed(input, init);
    };
  });

  const button = (name: string): HTMLButtonElement | undefined =>
    [...document.querySelectorAll("button")].find((item) =>
      item.textContent.startsWith(name),
    );
  const option = (name: string): HTMLElement | undefined =>
    [
      ...document.querySelectorAll<HTMLElement>("[role=radio],[role=checkbox]"),
    ].find((item) => item.querySelector("strong")?.textContent === name);

  it("is only yours until you choose who reads it, and says what they do not", async () => {
    await fixture.mountChat(new StudioChatDraftStore());
    expect(document.querySelector(".studio-chat-who")?.textContent).toContain(
      "Only you",
    );
    click(button("Share"), "Share");
    await fixture.settle();
    expect(option("Just me")?.getAttribute("aria-checked")).toBe("true");
    expect(document.body.textContent).not.toContain("stays with you");

    click(option("Certain people"), "Certain people");
    await fixture.settle();
    expect(button("Share with 0 people")?.disabled).toBe(true);
    expect(document.body.textContent).toContain("One answer stays with you");
    click(option("Bob Reed"), "Bob");
    await fixture.settle();
    click(button("Share with 1 person"), "Share with one");
    await fixture.settle();
    expect(shared).toEqual([{ kind: "people", personIds: ["bob"] }]);
    expect(document.querySelector(".studio-chat-who")?.textContent).toContain(
      "Shared with Bob",
    );

    click(button("Sharing"), "Sharing");
    await fixture.settle();
    click(option("Just me"), "Just me");
    await fixture.settle();
    click(button("Keep it to myself"), "Keep it");
    await fixture.settle();
    expect(shared.at(-1)).toBeNull();
  });

  it("can be shared with a group, whoever is in it", async () => {
    await fixture.mountChat(new StudioChatDraftStore());
    click(button("Share"), "Share");
    await fixture.settle();
    expect(option("Board")?.textContent).toContain(
      "Bob, and whoever joins this group",
    );
    click(option("Board"), "Board");
    await fixture.settle();
    click(button("Share with 1 person"), "Share");
    await fixture.settle();
    expect(shared).toEqual([{ kind: "group", groupId: "grp_board" }]);
  });

  it("names who wrote what, and marks what only the owner sees", async () => {
    messages = [
      { id: "q1", role: "user", content: "The fee?", onlyYou: true },
      { id: "a1", role: "assistant", content: "It is 900.", onlyYou: true },
      { id: "q2", role: "user", content: "And who opens?", author: "Bob Reed" },
    ];
    await fixture.mountChat(new StudioChatDraftStore());
    const turns = [...document.querySelectorAll("[data-chat-turn]")].map(
      (turn) => turn.textContent,
    );
    expect(turns[0]).toStartWith("You");
    expect(turns[1]).toContain("Only you see this question and its answer.");
    expect(turns[2]).toStartWith("Bob Reed");
    expect(document.body.textContent.split("Only you see this")).toHaveLength(
      2,
    );
  });

  it("leaves what is the owner's to them, and is gone once it is not shared", async () => {
    owner = "Bob Reed";
    readers = { sharing: { kind: "team" }, readers: [bob, ada] };
    messages = [
      { id: "q", role: "user", content: "A plan", author: "Bob Reed" },
    ];
    await fixture.mountChat(new StudioChatDraftStore());
    expect(document.body.textContent).toContain("Shared by Bob Reed");
    expect(
      [...document.querySelectorAll("button")].map((item) => item.textContent),
    ).not.toContain("Sharing");
    await fixture.openDetails();
    expect(document.querySelector('[aria-label="Delete conversation"]')).toBe(
      null,
    );
    expect(button("Archive")).toBeUndefined();

    gone = true;
    await act(async () => fixture.queryClient.refetchQueries());
    await fixture.settle();
    expect(document.querySelector("[data-chat-turn]")).toBeNull();
    expect(document.body.textContent).toContain("no longer shared with you");
    expect(button("Retry conversation")).toBeUndefined();
  });
});

describe("checking an uncited answer", () => {
  for (const scenario of [
    "uncited",
    "cited",
    "unavailable",
    "attachment",
  ] as const) {
    it(`offers a separate lookup only on request: ${scenario}`, async () => {
      const events: unknown[] = [];
      window.addEventListener(OPEN_STUDIO_PALETTE_EVENT, (event) => {
        if (event instanceof CustomEvent) events.push(event.detail);
      });
      const previous = fixture.chatFetch;
      fixture.chatFetch = async (input, init): Promise<Response> => {
        if (!String(input).startsWith("/api/chat/messages?id="))
          return previous(input, init);
        return Response.json({
          messages: [
            { id: "q", role: "user", content: "Where did we meet?" },
            {
              id: "r",
              role: "assistant",
              content: "I don't know.",
              ...(scenario === "cited" && {
                cards: [
                  {
                    kind: "sources",
                    id: "s",
                    sources: [{ id: "p", source: "note" }],
                  },
                ],
              }),
              ...(scenario === "attachment" && {
                cards: [
                  {
                    kind: "attachment",
                    id: "file",
                    title: "Landscape",
                    attachment: {
                      mediaType: "image/png",
                      url: "/images/landscape.png",
                    },
                  },
                ],
              }),
            },
          ],
        });
      };
      await fixture.mountChat(
        new StudioChatDraftStore(),
        "conversation-1",
        "/api/chat",
        null,
        scenario !== "unavailable",
      );
      await fixture.settle();
      expect(
        document.querySelector('[data-role="assistant"]')?.textContent,
      ).toContain("I don't know.");
      expect(events).toEqual([]);
      const button = [...document.querySelectorAll("button")].find(
        (element) => element.textContent === "Search saved entries",
      );
      if (scenario === "uncited") {
        click(button, "lookup");
        expect(events).toEqual(["Where did we meet?"]);
      } else expect(button).toBeUndefined();
    });
  }
});
