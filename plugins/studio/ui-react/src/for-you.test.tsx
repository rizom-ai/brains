/** @jsxImportSource react */
import { installDomGlobals, type RestoreGlobals } from "@brains/test-utils";
import type { Room } from "@brains/contracts";
import { AppFetchProvider } from "@brains/app-ui-react";
import { QueryClientProvider, type QueryClient } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { Window } from "happy-dom";
import { act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { PlanAction, PlanView } from "../../src/room-plan-contract";
import { watchRequests } from "../../test/fixtures/settled";
import { AccountAssistance } from "./account/account-assistance";
import { StudioApi } from "./api";
import { ForYou } from "./for-you";
import { createStudioQueryClient } from "./query-client";
import { RoomRoutines } from "./room-routines";
import { StudioApiProvider } from "./studio-api-context";

const asked = (id: string, sentAt: number): object => ({
  id,
  from: "@bob",
  sentAt,
  preview: `Question ${id}?`,
  mentioned: true,
  fresh: false,
});
const ROOM: Room = {
  id: "!launch",
  name: "Launch",
  kind: "room",
  access: "ready",
  people: [
    { id: "@ada", name: "Ada", is: "you" },
    { id: "@bob", name: "Bob" },
    { id: "@brain", name: "Brain", is: "brain" },
  ],
};
let restoreGlobals: RestoreGlobals;
let windowInstance: Window;
let root: Root;
let actions: PlanAction[];
let planRequests: number;
let plan: PlanView;
let recent: object[];
let refuse: boolean;
let unreachable: boolean;

const { watch, settle } = watchRequests();
const fetcher = watch(async (input, init): Promise<Response> => {
  const path = new URL(String(input), "http://brain.test").pathname;
  if (path.endsWith("/room-plan")) {
    planRequests++;
    const { plan: action }: { plan: PlanAction } = JSON.parse(
      String(init?.body),
    );
    if (action.kind !== "read") actions.push(action);
    if (refuse) return Response.json({ error: "no" }, { status: 503 });
    if (action.kind === "done")
      plan = { ...plan, done: action.on ? [action.key] : [] };
    if (action.kind === "profile")
      plan = { ...plan, profile: action.text, revision: plan.revision + 1 };
    if (action.kind === "watch")
      plan = {
        ...plan,
        revision: plan.revision + 1,
        rules: [
          {
            id: "4f9c2d1e-8a3b-4c5d-9e6f-7a8b9c0d1e2f",
            roomId: action.roomId,
            topic: action.topic,
            next: 1,
            remaining: 96,
            status: "scheduled",
          },
        ],
      };
    return Response.json(plan);
  }
  if (unreachable) return Response.json({ error: "no" }, { status: 503 });
  if (path.endsWith("/rooms"))
    return Response.json({
      rooms: [{ ...ROOM, recent }],
      people: [],
      teams: [],
      invitations: [],
      owner: "ada",
      preferences: [],
    });
  if (path.includes("sessions")) return Response.json({ sessions: [] });
  return Response.json({ types: [], workspaces: [] });
});
const api = new StudioApi({ basePath: "/studio", fetch: fetcher });
const shown = (): string => document.body.textContent;
async function show(what: ReactElement): Promise<QueryClient> {
  const queries = createStudioQueryClient();
  await act(async () =>
    root.render(
      <QueryClientProvider client={queries}>
        <AppFetchProvider fetch={fetcher}>
          <StudioApiProvider api={api}>{what}</StudioApiProvider>
        </AppFetchProvider>
      </QueryClientProvider>,
    ),
  );
  await settle();
  return queries;
}
async function press(label: string): Promise<void> {
  const button = [...document.querySelectorAll("button")].find(
    (one) => (one.getAttribute("aria-label") ?? one.textContent) === label,
  );
  if (!button) throw new Error(`No ${label}: ${shown()}`);
  await act(async () => button.click());
  await settle();
}
async function type(label: string, text: string): Promise<void> {
  const field = document.querySelector<HTMLInputElement | HTMLTextAreaElement>(
    `[aria-label="${label}"], input[placeholder="${label}"]`,
  );
  if (!field) throw new Error(`No ${label}`);
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      Object.getPrototypeOf(field),
      "value",
    )?.set?.call(field, text);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

beforeEach(() => {
  windowInstance = new Window({ url: "http://brain.test/chat" });
  restoreGlobals = installDomGlobals(windowInstance, {
    Event: windowInstance.Event,
    HTMLFormElement: windowInstance.HTMLFormElement,
    HTMLInputElement: windowInstance.HTMLInputElement,
    MutationObserver: windowInstance.MutationObserver,
    getComputedStyle: windowInstance.getComputedStyle.bind(windowInstance),
  });
  actions = [];
  planRequests = 0;
  refuse = false;
  unreachable = false;
  plan = { revision: 0, profile: "", rules: [], asks: [], done: [] };
  recent = [asked("$1", 100)];
  const page = document.createElement("div");
  page.setAttribute("data-studio-root", "");
  page.setAttribute("data-studio-principal-id", "ada");
  page.setAttribute("data-studio-room-plan", "enabled");
  document.body.append(page);
  root = createRoot(page);
});
afterEach(async () => {
  await act(async () => root.unmount());
  await windowInstance.happyDOM.abort();
  windowInstance.close();
  restoreGlobals();
});
const count = (): string | null | undefined =>
  document.querySelector(".studio-for-you-count")?.getAttribute("aria-label");

describe("For you", () => {
  const list = <ForYou apiPath="/api/chat" />;

  it("shows waiting messages without polling an unavailable private store", async () => {
    document
      .querySelector("[data-studio-root]")
      ?.removeAttribute("data-studio-room-plan");
    await show(list);
    expect(shown()).toContain("Question $1?");
    expect(planRequests).toBe(0);
    expect(document.querySelector('[aria-label^="Mark done"]')).toBeNull();
  });

  it("counts what waits, leads to it, and lets go of it when marked done", async () => {
    await show(list);
    expect(count()).toBe("1 thing waits for you");
    expect(document.querySelector("a")?.getAttribute("href")).toBe(
      "/chat?room=%21launch&message=%241",
    );
    await press("Mark done: Bob asked you · Launch");
    expect(actions).toEqual([
      { kind: "done", key: "ask:!launch/$1", on: true },
    ]);
    expect(count()).toBeUndefined();
    await press("Undo");
    expect(count()).toBe("1 thing waits for you");
    expect(shown()).not.toContain("Undo");
  });

  it("keeps it, and says so, when that was not saved", async () => {
    await show(list);
    refuse = true;
    await press("Mark done: Bob asked you · Launch");
    expect(shown()).toContain("Question $1?");
    expect(shown()).toContain("That was not saved.");
    refuse = false;
    await press("Try it again");
    const done = { kind: "done", key: "ask:!launch/$1", on: true } as const;
    expect(actions).toEqual([done, done]);
    expect(count()).toBeUndefined();
    expect(shown()).toContain("Done.");
  });

  it("takes back later what could not be taken back at once", async () => {
    await show(list);
    await press("Mark done: Bob asked you · Launch");
    refuse = true;
    await press("Undo");
    expect(count()).toBeUndefined();
    expect(shown()).toContain("That was not saved.");
    refuse = false;
    await press("Try it again");
    expect(actions.map((action) => "on" in action && action.on)).toEqual([
      true,
      false,
      false,
    ]);
    expect(count()).toBe("1 thing waits for you");
    expect(shown()).not.toContain("That was not saved.");
  });

  it("keeps showing what it had when a later look fails", async () => {
    const queries = await show(list);
    unreachable = true;
    await act(async () => queries.refetchQueries());
    await settle();
    expect(count()).toBe("1 thing waits for you");
    expect(shown()).toContain("Not everything could be checked just now.");
  });

  it("shows five, and the rest on request", async () => {
    recent = Array.from({ length: 7 }, (_, i) => asked(`$${i}`, 100 - i));
    await show(list);
    expect(count()).toBe("7 things wait for you");
    expect(document.querySelectorAll("a")).toHaveLength(5);
    await press("Show all 7");
    expect(document.querySelectorAll("a")).toHaveLength(7);
  });

  it("takes no room when nothing waits", async () => {
    recent = [];
    await show(list);
    expect(shown()).toBe("");
  });
});

describe("what the brain does in a room for them", () => {
  it("starts, and says what is going on", async () => {
    await show(<RoomRoutines room={ROOM} />);
    await type("e.g. risks to the delivery date", "Budget");
    await press("Watch for a day");
    expect(actions).toEqual([
      { kind: "watch", revision: 0, roomId: ROOM.id, topic: "Budget" },
    ]);
    expect(shown()).toContain("Waiting for its first look");
    await press("Stop: Budget");
    expect(actions.at(-1)).toMatchObject({ kind: "stop", revision: 1 });
  });

  it("is not offered where the brain is not", async () => {
    await show(
      <RoomRoutines room={{ ...ROOM, people: ROOM.people.slice(0, 2) }} />,
    );
    expect(shown()).toBe("");
  });
});

describe("how the brain helps them", () => {
  it("is what they wrote on their account, until they take it back", async () => {
    await show(<AccountAssistance />);
    await type("How the brain helps you", "Lead with dates");
    await press("Save");
    expect(actions).toEqual([
      { kind: "profile", revision: 0, text: "Lead with dates" },
    ]);
    await press("Forget this");
    expect(actions.at(-1)).toEqual({ kind: "profile", revision: 1, text: "" });
  });

  it("is not asked for by a brain that cannot keep it", async () => {
    refuse = true;
    await show(<AccountAssistance />);
    expect(shown()).toBe("");
  });
});
