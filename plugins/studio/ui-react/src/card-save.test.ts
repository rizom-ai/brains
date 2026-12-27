import { afterEach, beforeEach, expect, test } from "bun:test";
import { Window } from "happy-dom";
import { installDomGlobals, type RestoreGlobals } from "@brains/test-utils";
import { ApiError, type StudioWorkspaceData } from "./api";
import { checkCardSave } from "./card-save";

const edit = {
  actionId: "reword",
  label: "Edit text",
  input: {
    id: "a",
    title: "Book   room",
    text: "Forty people.\n",
    wordsRevision: "first",
  },
};
function board(text: string, id = "a"): StudioWorkspaceData {
  return {
    id: "action-board:board",
    rendererName: "DeclarativeOperatorWorkspace",
    data: {
      view: {
        title: "Board",
        blocks: [
          {
            type: "detail",
            id: "board",
            queryKey: "card",
            empty: "Choose",
            master: { type: "list", id: "cards", items: [], empty: "None" },
            open: {
              title: "Book room",
              forId: id,
              blocks: [
                {
                  type: "action",
                  id: "words",
                  ...edit,
                  input: {
                    id,
                    title: "Book room",
                    text,
                    wordsRevision: "second",
                  },
                },
              ],
            },
          },
        ],
      },
    },
  };
}
let restore: RestoreGlobals;
let browser: Window;
beforeEach(() => {
  browser = new Window();
  restore = installDomGlobals(browser);
  document.body.innerHTML =
    '<main data-studio-root data-studio-principal-id="member"></main>';
});
afterEach(() => {
  restore();
  browser.close();
});
const lost = new Error("Disconnected");
const conflict = new ApiError(409, "Changed");
test("a lost reply or retry conflict is reconciled by reading just the submitted card", async () => {
  for (const error of [lost, conflict]) {
    const reads: unknown[] = [];
    await checkCardSave(
      {
        fetchWorkspace: async (id, query, actor) => {
          reads.push([id, query, actor?.principal]);
          return board("Forty people.");
        },
      },
      edit,
      "member",
      error,
    );
    expect(reads).toEqual([["action-board:board", { card: "a" }, "member"]]);
  }
});
test("different words, cards or accounts never confirm the save", async () => {
  await expect(
    checkCardSave(
      { fetchWorkspace: async () => board("Different") },
      edit,
      "member",
      conflict,
    ),
  ).rejects.toBe(conflict);
  await expect(
    checkCardSave(
      { fetchWorkspace: async () => board("Forty people.", "b") },
      edit,
      "member",
      lost,
    ),
  ).rejects.toThrow("Could not confirm");
  await expect(
    checkCardSave(
      {
        fetchWorkspace: async () => {
          document.body.replaceChildren();
          return board("Forty people.");
        },
      },
      edit,
      "member",
      lost,
    ),
  ).rejects.toThrow("Could not confirm");
});
test("a definite refusal is preserved without another read", async () => {
  const denied = new ApiError(403, "Not allowed");
  let reads = 0;
  await expect(
    checkCardSave(
      {
        fetchWorkspace: async () => {
          reads++;
          return board("Forty people.");
        },
      },
      edit,
      "member",
      denied,
    ),
  ).rejects.toBe(denied);
  expect(reads).toBe(0);
});
