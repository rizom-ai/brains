/** @jsxImportSource react */
import { installDomGlobals, type RestoreGlobals } from "@brains/test-utils";
import type { Room } from "@brains/contracts";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { Window } from "happy-dom";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { RoomAssignmentView } from "../../src/room-assignment-contract";
import type { ReviewInput } from "../../src/room-review-contract";
import { StudioApi } from "./api";
import { RoomAssignment } from "./room-assignment";
import { DiscussionReview } from "./room-review";
import { StudioApiProvider } from "./studio-api-context";
import { untilShown, watchRequests } from "../../test/fixtures/settled";

const ROOM: Room = {
  id: "!team:brain",
  kind: "team",
  name: "Everyone",
  access: "ready",
  people: [
    { id: "@_brain:brain", name: "Juniper", is: "brain" },
    { id: "@mara:brain", name: "Mara Quist", is: "you" },
  ],
};
let restoreGlobals: RestoreGlobals;
let windowInstance: Window;
let root: Root;
let reviews: ReviewInput[];
let shared: { state: string; text: string }[];
let assignment: RoomAssignmentView;
let refuse: boolean;
let answering: Promise<void> | undefined;
let actions: string[];

const { watch, held, settle } = watchRequests();
const api = new StudioApi({
  basePath: "/studio",
  fetch: watch(async (input, init): Promise<Response> => {
    const path = new URL(String(input), "http://brain.test").pathname;
    const body = JSON.parse(String(init?.body));
    if (path.endsWith("/room-review")) {
      reviews.push(body.review);
      if (answering) await held(answering);
      return refuse
        ? Response.json({ error: "no" }, { status: 502 })
        : Response.json({
            count: 1,
            partial: false,
            points: [
              {
                kind: "decision",
                text: "Launch on Friday",
                id: "$1",
                from: "Tomas",
                excerpt: "Friday then",
              },
            ],
          });
    }
    if (path.endsWith("/room-assignment-update")) {
      shared.push(body.update);
      if (answering) await held(answering);
      return refuse
        ? Response.json({ error: "no" }, { status: 502 })
        : Response.json({ messageId: "$shared" });
    }
    actions.push(body.assignment.action);
    if (body.assignment.action === "cancel")
      assignment = { ...assignment, state: "cancelled" };
    return refuse && body.assignment.action !== "check"
      ? Response.json({ error: "no" }, { status: 502 })
      : Response.json(assignment);
  }),
});
const shown = (): string => document.body.textContent;
async function press(label: string): Promise<void> {
  const button = [...document.querySelectorAll("button")].find(
    (one) => one.textContent === label,
  );
  if (!button) throw new Error(`No ${label}: ${shown()}`);
  await act(async () => button.click());
  await settle();
}
const offered = (label: string): HTMLButtonElement | undefined =>
  [...document.querySelectorAll("button")].find(
    (one) => one.textContent === label,
  );
async function show(kind: "review" | "assignment"): Promise<void> {
  await act(async () =>
    root.render(
      <StudioApiProvider api={api}>
        {kind === "review" ? (
          <DiscussionReview
            room={ROOM}
            latest="$1"
            kind="meeting"
            close={() => {}}
          />
        ) : (
          <RoomAssignment roomId={ROOM.id} room={ROOM} />
        )}
      </StudioApiProvider>,
    ),
  );
  await settle();
}

beforeEach(() => {
  windowInstance = new Window({ url: "http://brain.test/chat" });
  restoreGlobals = installDomGlobals(windowInstance, {
    Event: windowInstance.Event,
    HTMLInputElement: windowInstance.HTMLInputElement,
    MutationObserver: windowInstance.MutationObserver,
    getComputedStyle: windowInstance.getComputedStyle.bind(windowInstance),
  });
  reviews = [];
  shared = [];
  actions = [];
  answering = undefined;
  refuse = false;
  assignment = {
    state: "working",
    id: "4f9c2d1e-8a3b-4c5d-9e6f-7a8b9c0d1e2f",
    instruction: "Prepare a handover",
  };
  const page = document.createElement("div");
  page.setAttribute("data-studio-root", "");
  page.setAttribute("data-studio-principal-id", "mara");
  document.body.append(page);
  root = createRoot(page);
});
afterEach(async () => {
  await act(async () => root.unmount());
  await windowInstance.happyDOM.abort();
  windowInstance.close();
  restoreGlobals();
});

describe("the minutes of a meeting", () => {
  it("keep to the meeting after its live updates end", async () => {
    await show("review");
    await press("Start live minutes");
    await press("Update minutes");
    await press("End live updates");
    expect(shown()).toContain("Launch on Friday");
    await press("Update minutes");
    expect(reviews).toHaveLength(2);
    expect(reviews[0]?.since).toBeNumber();
    expect(reviews[1]?.since).toBe(reviews[0]?.since);
  });

  it("stay when an update fails", async () => {
    await show("review");
    await press("Update minutes");
    refuse = true;
    await press("Update minutes");
    expect(shown()).toContain("Could not check the discussion");
    expect(shown()).toContain("Launch on Friday");
  });

  it("end their live updates when one fails", async () => {
    await show("review");
    await press("Start live minutes");
    refuse = true;
    await press("Update minutes");
    expect(shown()).toContain("Could not check the discussion");
    expect(offered("End live updates")).toBeUndefined();
    expect(offered("Start live minutes")?.disabled).toBe(false);
  });

  it("leave out an update that was still running when they ended", async () => {
    await show("review");
    await press("Start live minutes");
    const answer = Promise.withResolvers<void>();
    answering = answer.promise;
    await press("Update minutes");
    expect(shown()).toContain("Checking discussion…");
    expect(offered("Update minutes")?.disabled).toBe(true);
    await press("End live updates");
    expect(shown()).not.toContain("Checking discussion…");
    await act(async () => answer.resolve());
    await settle();
    expect(shown()).not.toContain("Launch on Friday");
    expect(offered("Update minutes")?.disabled).toBe(false);
  });
});

describe("an update on an assignment", () => {
  const editor = (): HTMLTextAreaElement | null =>
    document.querySelector('[aria-label="Room update"]');

  it("is kept while the assignment finishes, and says that it did", async () => {
    await show("assignment");
    await press("Share with the room");
    const before = editor()?.value;
    expect(before).toContain("working");
    assignment = { ...assignment, state: "ready", result: "All set" };
    // The screen asks again every eight seconds.
    await untilShown(
      () => shown().includes("The answer is now ready"),
      "the screen to ask again",
      12_000,
    );
    expect(editor()?.value).toBe(before);
    await press("Start again from the answer");
    expect(editor()?.value).toContain("All set");
    await press("Post update to Everyone");
    expect(shared).toMatchObject([{ state: "ready" }]);
    expect(shared[0]?.text).toContain("All set");
    expect(shown()).toContain("Open what you shared");
  }, 20_000);

  it("is not offered again when it may have arrived", async () => {
    await show("assignment");
    await press("Share with the room");
    refuse = true;
    await press("Post update to Everyone");
    expect(shown()).toContain("Check the room before sharing again.");
    expect(offered("Post update to Everyone")).toBeUndefined();
    expect(offered("Share with the room")).toBeUndefined();
    expect(shared).toHaveLength(1);
  });

  it("keeps what is written while an earlier one is posted", async () => {
    await show("assignment");
    await press("Share with the room");
    const answer = Promise.withResolvers<void>();
    answering = answer.promise;
    await press("Post update to Everyone");
    expect(shown()).toContain("Posting…");
    await press("Stop");
    await press("Start again from the question");
    const written = editor()?.value;
    expect(written).toContain("cancelled");
    await act(async () => answer.resolve());
    await settle();
    expect(editor()?.value).toBe(written);
  });
});

describe("a question about a room", () => {
  it("is only checked, not sent again, when it may have arrived", async () => {
    assignment = { state: "idle" };
    await show("assignment");
    const field = document.querySelector<HTMLTextAreaElement>(
      '[aria-label="Ask anything about this room"]',
    );
    await act(async () => {
      Object.getOwnPropertyDescriptor(
        windowInstance.HTMLTextAreaElement.prototype,
        "value",
      )?.set?.call(field, "What is open?");
      field?.dispatchEvent(new Event("input", { bubbles: true }));
    });
    refuse = true;
    await press("Ask");
    expect(document.querySelector('[role="alert"]')?.textContent).toContain(
      "Check before asking again.",
    );
    expect(offered("Ask")).toBeUndefined();
    assignment = {
      state: "ready",
      id: "4f9c2d1e-8a3b-4c5d-9e6f-7a8b9c0d1e2f",
      instruction: "What is open?",
      result: "Two things",
    };
    await press("Check status");
    expect(document.querySelector('[role="alert"]')).toBeNull();
    expect(shown()).toContain("Two things");
    expect(actions).toEqual(["check", "start", "check"]);
  });
});
