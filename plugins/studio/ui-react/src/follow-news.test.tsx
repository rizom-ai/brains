/** @jsxImportSource react */
import { installDomGlobals, type RestoreGlobals } from "@brains/test-utils";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { Window } from "happy-dom";
import { act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { StudioApi } from "./api";
import { useStudioComments } from "./use-entry-comments";
import { useRoom } from "./use-room";

const ENTRY = { entityType: "note", entityId: "lantern-night" };

let restoreGlobals: RestoreGlobals;
let windowInstance: Window;
let root: Root;
/** How often the page asked for news. */
let asked: number;

/** A brain that is stopping: it holds nobody, and has nothing new to say. */
const api = new StudioApi({
  basePath: "/studio",
  fetch: async (input): Promise<Response> => {
    const { pathname } = new URL(String(input), "http://brain.test");
    if (pathname.endsWith("-news")) {
      asked += 1;
      // Each answer takes a turn, as over a network.
      await new Promise((resolve) => setTimeout(resolve, 1));
      return Response.json({ seen: "v1" });
    }
    return Response.json(
      pathname.endsWith("/comments")
        ? {
            available: true,
            threads: [],
            proposals: [],
            me: "noor",
            admin: false,
            seen: "v1",
          }
        : { messages: [] },
    );
  },
});

function OpenEntry(): ReactElement {
  useStudioComments(api, ENTRY);
  return <p>An entry</p>;
}

function OpenRoom(): ReactElement {
  useRoom(api.rooms, "!lantern", "noor");
  return <p>A room</p>;
}

beforeEach(() => {
  windowInstance = new Window({ url: "http://brain.test/studio" });
  restoreGlobals = installDomGlobals(windowInstance);
  const container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  asked = 0;
});

afterEach(async () => {
  await act(async () => root.unmount());
  restoreGlobals();
  await windowInstance.happyDOM.close();
});

describe("an open page while the brain is stopping", () => {
  for (const [what, page] of [
    ["an entry", <OpenEntry key="entry" />],
    ["a room", <OpenRoom key="room" />],
  ] as const)
    it(`with ${what}, it leaves a moment before it asks for news again`, async () => {
      await act(async () => root.render(page));
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 200));
      });
      expect(asked).toBeGreaterThan(0);
      expect(asked).toBeLessThan(4);
    });
});
