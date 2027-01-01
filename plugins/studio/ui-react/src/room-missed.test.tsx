/** @jsxImportSource react */
import { installDomGlobals, type RestoreGlobals } from "@brains/test-utils";
import type { Room } from "@brains/contracts";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { Window } from "happy-dom";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { StudioApi } from "./api";
import { RoomMissed } from "./room-missed";
import { StudioApiProvider } from "./studio-api-context";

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
let requests: {
  signal: AbortSignal | null | undefined;
  answer: ReturnType<typeof Promise.withResolvers<Response>>;
}[];
const api = new StudioApi({
  basePath: "/studio",
  fetch: async (_input, init): Promise<Response> => {
    const answer = Promise.withResolvers<Response>();
    requests.push({ signal: init?.signal, answer });
    return answer.promise;
  },
});
const button = (label: string): HTMLButtonElement => {
  const found = [...document.querySelectorAll("button")].find(
    (one) =>
      one.textContent === label || one.getAttribute("aria-label") === label,
  );
  if (!found) throw new Error(`No ${label}: ${document.body.textContent}`);
  return found;
};
const press = (label: string): Promise<void> =>
  act(async () => button(label).click());
const said = (): string | undefined =>
  document.querySelector('[role="status"], [role="alert"]')?.textContent;
const show = (isAsked = false): Promise<void> =>
  act(async () =>
    root.render(
      <StudioApiProvider api={api}>
        <RoomMissed
          room={ROOM}
          news={{ count: 7, after: "$1", first: "$2" }}
          isAsked={isAsked}
        />
      </StudioApiProvider>,
    ),
  );
const answer = (body: unknown, status = 200): Promise<void> =>
  act(async () => {
    requests.at(-1)?.answer.resolve(Response.json(body, { status }));
    await Bun.sleep(1);
  });

beforeEach(() => {
  windowInstance = new Window({ url: "http://brain.test/chat" });
  restoreGlobals = installDomGlobals(windowInstance, {});
  requests = [];
  const page = document.createElement("div");
  document.body.append(page);
  root = createRoot(page);
});
afterEach(async () => {
  await act(async () => root.unmount());
  await windowInstance.happyDOM.abort();
  windowInstance.close();
  restoreGlobals();
});

describe("what someone missed in a room", () => {
  it("is offered, asked for once at a time, and asked again after a failure", async () => {
    await show();
    expect(said()).toBe("7 new messages since you were here.");
    await press("What did I miss?");
    expect(said()).toBe("Reading what you missed…");
    expect(button("What did I miss?").disabled).toBe(true);
    await answer({ error: "no" }, 502);
    expect(said()).toBe("The brain could not answer just now.");
    await press("Try again");
    // None of the messages could be read: that is no answer either.
    await answer({ points: [], count: 0, isAll: false });
    expect(said()).toBe("The brain could not answer just now.");
    await press("Try again");
    await answer({ points: ["Tomas booked it."], count: 7, isAll: true });
    expect(document.body.textContent).toContain("Tomas booked it.");
    expect(document.body.textContent).toContain("Made from the 7 new messages");
    expect(requests).toHaveLength(3);
  });

  it("is told at once when asked for, and no longer read once closed", async () => {
    await show(true);
    expect(requests).toHaveLength(1);
    expect(requests[0]?.signal?.aborted).toBe(false);
    await press("Close what you missed");
    expect(requests[0]?.signal?.aborted).toBe(true);
    await answer({ points: ["Late."], count: 7, isAll: true });
    expect(document.body.textContent).toBe("");
  });
});
