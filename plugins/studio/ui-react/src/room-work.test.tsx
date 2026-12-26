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

const { watch, settle } = watchRequests();
const api = new StudioApi({
  basePath: "/studio",
  fetch: watch(async (input, init): Promise<Response> => {
    const path = new URL(String(input), "http://brain.test").pathname;
    const body = JSON.parse(String(init?.body));
    if (path.endsWith("/room-review")) {
      reviews.push(body.review);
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
      return Response.json({ messageId: "$shared" });
    }
    return Response.json(assignment);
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
          <RoomAssignment roomId={ROOM.id} room={ROOM} close={() => {}} />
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
});

describe("an update on an assignment", () => {
  const editor = (): HTMLTextAreaElement | null =>
    document.querySelector('[aria-label="Room update"]');

  it("is kept while the assignment finishes, and says that it did", async () => {
    await show("assignment");
    await press("Review room update");
    const before = editor()?.value;
    expect(before).toContain("working");
    assignment = { ...assignment, state: "ready", result: "All set" };
    // The screen asks again every eight seconds.
    await untilShown(
      () => shown().includes("The assignment is now ready"),
      "the screen to ask again",
      12_000,
    );
    expect(editor()?.value).toBe(before);
    await press("Start again from the result");
    expect(editor()?.value).toContain("All set");
    await press("Post update to Everyone");
    expect(shared).toMatchObject([{ state: "ready" }]);
    expect(shared[0]?.text).toContain("All set");
    expect(shown()).toContain("Open shared assignment");
  }, 20_000);
});
