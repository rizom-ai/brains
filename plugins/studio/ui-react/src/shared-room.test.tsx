/** @jsxImportSource react */
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import type { Room, RoomInvitation, RoomMessageView } from "@brains/contracts";
import { QueryClientProvider, type QueryClient } from "@tanstack/react-query";
import { act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { Window } from "happy-dom";
import { StudioApi } from "./api";
import { createStudioQueryClient } from "./query-client";
import { AnswerInvitation } from "./room-invitation";
import { RoomList } from "./room-list";
import { whoReads } from "./room-words";
import { StudioApiProvider } from "./studio-api-context";
import { watchRequests } from "../../test/fixtures/settled";
import { StudioRoom } from "./studio-room";
import { installDomGlobals, type RestoreGlobals } from "@brains/test-utils";

const ALDER = { id: "alder.test", name: "Marrow Quay" };
const SHARED: Room = {
  id: "!lantern",
  kind: "room",
  name: "Lantern night",
  access: "ready",
  teams: [ALDER],
  people: [
    { id: "@_brain:juniper.test", name: "Juniper", is: "brain" },
    { id: "@mara:juniper.test", name: "Mara Quist", is: "you" },
    { id: "@noor:juniper.test", name: "Noor Reed" },
    {
      id: "@_brain:alder.test",
      name: "Alder",
      is: "their-brain",
      team: ALDER.id,
    },
    { id: "@lena:alder.test", name: "Lena Okafor", team: ALDER.id },
  ],
};
const INVITATION: RoomInvitation = {
  roomId: "!lantern",
  name: "Lantern night",
  from: "Mara Quist",
  team: { id: "juniper.test", name: "Harbor Studio" },
};

let restoreGlobals: RestoreGlobals;
let root: Root;
let queries: QueryClient;
let messages: RoomMessageView[];
let posted: [path: string, body: unknown][];

const { watch, held, settle } = watchRequests();
const api = new StudioApi({
  basePath: "/studio",
  fetch: watch(async (input, init): Promise<Response> => {
    const path = new URL(String(input), "http://brain.test").pathname
      .split("/")
      .at(-1);
    if (path === "room-news") {
      if (new URL(String(input), "http://b").searchParams.has("seen"))
        await held(
          new Promise((_, reject) =>
            init?.signal?.addEventListener("abort", () =>
              reject(new Error("aborted")),
            ),
          ),
        );
      return Response.json({ seen: "v1" });
    }
    if (init?.method === "POST") {
      if (path === "room-seen") return Response.json({ marked: true });
      posted.push([path ?? "", JSON.parse(String(init.body))]);
      return Response.json({ unreached: [] });
    }
    return Response.json(
      path === "room-doors" ? { channels: [] } : { messages },
    );
  }),
});

const render = async (view: ReactElement): Promise<void> => {
  await act(async () =>
    root.render(
      <QueryClientProvider client={queries}>
        <StudioApiProvider api={api}>{view}</StudioApiProvider>
      </QueryClientProvider>,
    ),
  );
  await settle();
};
const show = (room: Room, isAdmin = true): Promise<void> =>
  render(
    <StudioRoom
      room={room}
      team={[{ id: "@noor:juniper.test", name: "Noor Reed" }]}
      teams={[ALDER, { id: "fern.test", name: "Fern Hall" }]}
      isAdmin={isAdmin}
      phoneHidden={false}
      onBack={() => undefined}
      onChanged={async () => undefined}
      onLeft={() => undefined}
    />,
  );
const shown = (): string => document.body.textContent;
const press = async (label: string): Promise<void> => {
  const found = [...document.querySelectorAll("button")].find(
    (one) =>
      one.textContent === label ||
      one.querySelector("strong")?.textContent === label,
  );
  if (!found) throw new Error(`No "${label}" in: ${shown()}`);
  await act(async () => found.click());
  await settle();
};
const said = (id: string, from: string, text: string): RoomMessageView => ({
  id,
  from,
  sentAt: 1_760_000_000_000,
  body: { kind: "text", text },
});

beforeEach(() => {
  const windowInstance = new Window({ url: "http://brain.test/chat" });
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
  queries = createStudioQueryClient();
  posted = [];
  messages = [
    said("$1", "@mara:juniper.test", "Welcome!"),
    said("$2", "@lena:alder.test", "Hello"),
  ];
  const container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});
afterEach(async () => {
  await act(async () => root.unmount());
  // A dialog gives the focus back a moment later.
  await settle();
  queries.clear();
  restoreGlobals();
});

describe("a room with another team", () => {
  it("says at the top, beside each name and where one writes who reads it", async () => {
    await show(SHARED);
    expect(shown()).toContain(
      "2 from your team, 1 from Marrow Quay and both brains",
    );
    expect(whoReads(SHARED, true)).toBe("Your team and Marrow Quay");
    expect(
      [...document.querySelectorAll(".studio-room-via")].map(
        ({ textContent }) => textContent,
      ),
    ).toEqual(["Marrow Quay"]);
    expect(shown()).toContain(
      "People from Marrow Quay see this too. To ask their brain, write @Alder.",
    );
  });

  it("shows people under their own team, and invites one more", async () => {
    await show(SHARED);
    await act(async () =>
      document.querySelector<HTMLElement>(".studio-room-who")?.click(),
    );
    await settle();
    const ofTeam = (name: string): string =>
      document.querySelector(`section[aria-label="${name}"]`)?.textContent ??
      "";
    expect(ofTeam("Your team")).toContain("Noor Reed");
    expect(ofTeam("Your team")).not.toContain("Lena");
    expect(ofTeam("Marrow Quay")).toContain("Lena Okafor");
    expect(ofTeam("Marrow Quay")).toContain("Their brain");
    await press("Invite a team");
    await press("Fern Hall");
    await press("Invite them");
    expect(posted).toEqual([
      ["room-people", { roomId: "!lantern", people: [], teams: ["fern.test"] }],
    ]);
  });

  it("is left with the whole team by an admin, who is asked twice", async () => {
    await show(SHARED, false);
    await act(async () =>
      document.querySelector<HTMLElement>(".studio-room-who")?.click(),
    );
    expect(shown()).not.toContain("Leave with your team");
    await show(SHARED);
    await press("Leave with your team");
    expect(posted).toEqual([]);
    await press("Yes, leave with everyone");
    expect(posted).toEqual([
      ["room-leave", { roomId: "!lantern", withTeam: true }],
    ]);
  });

  it("marks who a message is for, and waits for the brain it asks", async () => {
    messages = [
      {
        ...said("$1", "@mara:juniper.test", "@Alder and @nobody, hi"),
        sentAt: Date.now(),
      },
    ];
    await show(SHARED);
    const marked = [...document.querySelectorAll(".studio-room-mention")];
    expect(marked.map(({ textContent }) => textContent)).toEqual(["@Alder"]);
    expect(shown()).toContain("Waiting for Alder…");
  });

  it("says where the rooms are of someone whose Matrix app holds their keys", async () => {
    const everyone: Room = {
      id: "!all",
      kind: "team",
      name: "Everyone",
      access: "keys-elsewhere",
      unlockPath: "/studio/my-account",
      people: [],
    };
    await render(
      <RoomList rooms={[everyone]} activeRoomId={null} onSelect={() => {}} />,
    );
    expect(shown()).toContain("Locked here for now");
    expect(shown()).toContain("Your rooms are locked here");
    expect(document.querySelector("a")?.getAttribute("href")).toBe(
      "/studio/my-account",
    );
    expect(shown()).not.toContain("Nothing said yet");
    await render(
      <AnswerInvitation
        invitation={INVITATION}
        team={[]}
        brainName="Alder"
        readsElsewhere
        onAnswer={async () => undefined}
        onClose={() => undefined}
      />,
    );
    expect(shown()).toContain("in your Matrix app, not here");
  });

  it("takes an invitation back until the other team answers it", async () => {
    await show(SHARED);
    const openPeople = (): Promise<void> =>
      act(async () =>
        document.querySelector<HTMLElement>(".studio-room-who")?.click(),
      );
    await openPeople();
    expect(shown()).not.toContain("Withdraw invitation");
    const people = SHARED.people.filter(({ id }) => !id.startsWith("@lena"));
    await show({ ...SHARED, people });
    expect(shown()).toContain(
      "Marrow Quay has not answered the invitation yet",
    );
    expect(shown()).toContain("and the brain · Marrow Quay invited");
    expect(shown()).not.toContain("see this too");
    await press("Withdraw invitation");
    expect(posted).toContainEqual([
      "room-withdraw",
      { roomId: SHARED.id, teamId: ALDER.id },
    ]);
  });

  it("can be left with the whole team once the trust has ended too", async () => {
    const { teams: _, ...room } = SHARED;
    const people = room.people.map(({ id, name, is, team }) =>
      team ? { id, name } : { id, name, is },
    );
    await show({ ...room, people });
    await act(async () =>
      document.querySelector<HTMLElement>(".studio-room-who")?.click(),
    );
    await press("Leave with your team");
    expect(shown()).toContain("and so can the others");
  });

  it("can still be read after they left, and not written in", async () => {
    await show({ ...SHARED, access: "over" });
    expect(shown()).toContain("Hello");
    expect(shown()).toContain("Your team can read this until where it left.");
    expect(document.querySelector("textarea")).toBeNull();
    expect(shown()).not.toContain("Reply");
  });

  it("begins with an invitation, answered with who comes", async () => {
    const chosen: RoomInvitation[] = [];
    await render(
      <RoomList
        rooms={[]}
        invitations={[INVITATION]}
        onAnswer={(one) => chosen.push(one)}
        activeRoomId={null}
        onSelect={() => undefined}
      />,
    );
    expect(shown()).toContain("Harbor Studio invites your team");
    await press("Lantern night");
    expect(chosen).toEqual([INVITATION]);

    const answers: string[][] = [];
    const answer = (): ReactElement => (
      <AnswerInvitation
        key={answers.length}
        invitation={INVITATION}
        team={[
          { id: "@lena:alder.test", name: "Lena Okafor", is: "you" },
          { id: "@sam:alder.test", name: "Sam Idris" },
        ]}
        brainName="Alder"
        onAnswer={async (people) => void answers.push(people)}
        onClose={() => undefined}
      />
    );
    await render(answer());
    expect(shown()).toContain("Mara Quist of Harbor Studio invites your team");
    await press("Sam Idris");
    await press("Join");
    await render(answer());
    await press("Decline");
    expect(answers).toEqual([["@lena:alder.test", "@sam:alder.test"], []]);
  });
});
