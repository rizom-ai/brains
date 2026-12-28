/** @jsxImportSource react */
import { expect, test } from "bun:test";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { Window } from "happy-dom";
import { installDomGlobals } from "@brains/test-utils";
import type {
  RuntimeOperatorActionControl,
  RuntimeStudioWorkspaceData,
} from "@brains/sdk/internal/service-runtime";
import { OperatorViewRenderer } from "@brains/operator-view-react";
import {
  CSS_COMPONENTS,
  type OperatorViewComponents,
} from "./operator-view-host";

/** An open card whose words are edited where they stand. */
function data(
  card: { id: string; revision: string; words: string },
  presentation: "in-place" | "disclosure" | "inline" = "in-place",
): RuntimeStudioWorkspaceData {
  return {
    view: {
      title: "Board",
      blocks: [
        {
          type: "detail",
          id: "cards",
          queryKey: "card",
          empty: "Choose a card.",
          master: { type: "list", id: "items", empty: "Nothing.", items: [] },
          open: {
            forId: card.id,
            title: card.id,
            blocks: [
              {
                type: "action",
                id: "words",
                actionId: "reword",
                label: "Edit text",
                input: {
                  id: card.id,
                  wordsRevision: card.revision,
                  text: card.words,
                },
                form: {
                  presentation,
                  submitLabel: "Save",
                  fields: [
                    {
                      name: "text",
                      label: "Text",
                      control: "textarea",
                      required: false,
                    },
                  ],
                },
              },
            ],
          },
        },
      ],
    },
  };
}

interface Page {
  show: (view: RuntimeStudioWorkspaceData, card?: string) => Promise<void>;
  press: (label: string) => Promise<void>;
  type: (text: string) => Promise<void>;
  field: () => HTMLTextAreaElement | null;
  text: () => string;
  sent: RuntimeOperatorActionControl[];
}

async function onPage(
  run: (page: Page) => Promise<void>,
  answer: () => unknown = () => ({}),
  components?: OperatorViewComponents,
): Promise<void> {
  const window = new Window();
  const restoreGlobals = installDomGlobals(window, {
    Event: window.Event,
    FormData: window.FormData,
  });
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  const sent: RuntimeOperatorActionControl[] = [];
  const field = (): HTMLTextAreaElement | null =>
    container.querySelector("textarea");
  try {
    await run({
      sent,
      field,
      text: () => container.textContent,
      show: (view, card = "maps") =>
        act(async () =>
          root.render(
            <OperatorViewRenderer
              data={view}
              components={components}
              query={{ card }}
              onQueryChange={() => {}}
              onAction={async (action) => {
                sent.push(action);
                return answer();
              }}
              onOpenEntity={() => {}}
            />,
          ),
        ),
      press: async (label) => {
        const button = [
          ...container.querySelectorAll<HTMLElement>("button, summary"),
        ].find((candidate) => candidate.textContent === label);
        if (!button) throw new Error(`No button "${label}"`);
        await act(async () => button.click());
      },
      type: async (text) => {
        const control = field();
        if (!control) throw new Error("Nothing to type in");
        await act(async () => {
          control.value = text;
          control.dispatchEvent(new Event("input", { bubbles: true }));
        });
      },
    });
  } finally {
    await act(async () => root.unmount());
    restoreGlobals();
    window.close();
  }
}

const maps = { id: "maps", revision: "one", words: "Three maps." };

test("words are read until they are edited, then written where they stood", () =>
  onPage(async (page) => {
    await page.show(data(maps));
    expect(page.text()).toContain("Three maps.");
    expect(page.field()).toBeNull();
    await page.press("Edit text");
    expect(page.field()?.value).toBe("Three maps.");
    await page.type("Four maps.");
    await page.press("Save");
    expect(page.sent.map(({ input }) => input)).toEqual([
      { id: "maps", wordsRevision: "one", text: "Four maps." },
    ]);
    expect(page.field()).toBeNull();
  }));

test("only changed forms signal unsaved work, relative to the revision opened", () =>
  onPage(async (page) => {
    const dirty = (): boolean => !!page.field()?.closest("form[data-unsaved]");
    await page.show(data(maps));
    await page.press("Edit text");
    expect(dirty()).toBe(false);
    await page.type("");
    expect(dirty()).toBe(true);
    await page.show(data({ ...maps, revision: "two", words: "Theirs." }));
    expect(dirty()).toBe(true);
    await page.type(maps.words);
    expect(dirty()).toBe(false);
    await page.type("Mine");
    await page.press("Save");
    expect(dirty()).toBe(false);
  }));

test("Cancel leaves the words as they were", () =>
  onPage(async (page) => {
    await page.show(data(maps));
    await page.press("Edit text");
    await page.type("Four maps.");
    await page.press("Cancel");
    expect(page.sent).toEqual([]);
    expect(page.text()).toContain("Three maps.");
    await page.press("Edit text");
    expect(page.field()?.value).toBe("Three maps.");
  }));

test("words can be cleared", () =>
  onPage(async (page) => {
    await page.show(data(maps));
    await page.press("Edit text");
    await page.type("");
    await page.press("Save");
    expect(page.sent[0]?.input).toEqual({
      id: "maps",
      wordsRevision: "one",
      text: "",
    });
  }));

for (const presentation of ["in-place", "disclosure", "inline"] as const) {
  test(`what is typed stays when someone else changes the card (${presentation})`, () =>
    onPage(async (page) => {
      await page.show(data(maps, presentation));
      if (presentation !== "inline") await page.press("Edit text");
      await page.type("Mine, half");
      await page.show(
        data({ ...maps, revision: "two", words: "Theirs." }, presentation),
      );
      expect(page.field()?.value).toBe("Mine, half");
      await page.press("Save");
      // Written against what was read, so theirs is never overwritten unseen.
      expect(page.sent[0]?.input).toMatchObject({
        wordsRevision: "one",
        text: "Mine, half",
      });
    }));
}

test("what is typed for one card is never carried to another", () =>
  onPage(async (page) => {
    await page.show(data(maps));
    await page.press("Edit text");
    await page.type("Mine, half");
    await page.show(
      data({ id: "door", revision: "nine", words: "One paragraph." }),
      "door",
    );
    expect(page.field()).toBeNull();
    expect(page.text()).toContain("One paragraph.");
    expect(page.text()).not.toContain("Mine, half");
  }));

test("a remounted form respects a pending submission and host review", async () => {
  let state = { pending: true, disabled: false, review: "" };
  await onPage(
    async (page) => {
      await page.show(data(maps, "inline"));
      await page.press("Working…");
      expect(page.sent).toHaveLength(0);
      state = {
        pending: false,
        disabled: true,
        review: "Check the saved version",
      };
      await page.show(data(maps, "inline"));
      expect(page.text()).toContain(state.review);
      await page.press("Save");
      expect(page.sent).toHaveLength(0);
      state = { pending: false, disabled: false, review: "" };
      await page.show(data(maps, "inline"));
      await page.press("Save");
      expect(page.sent).toHaveLength(1);
    },
    () => ({}),
    { ...CSS_COMPONENTS, formState: () => state },
  );
});

test("a refused save keeps what was typed and says why", () =>
  onPage(
    async (page) => {
      await page.show(data(maps));
      await page.press("Edit text");
      await page.type("Mine");
      await page.press("Save");
      expect(page.field()?.value).toBe("Mine");
      expect(page.field()?.form?.hasAttribute("data-unsaved")).toBe(true);
      expect(page.text()).toContain("Someone else changed this text");
    },
    () => {
      throw new Error("Someone else changed this text");
    },
  ));
