import { describe, expect, it } from "bun:test";
import type { FieldDescriptor } from "./api";
import {
  consumeStudioCreatePrefill,
  createPrefilledDraft,
  withoutStudioCreatePrefill,
} from "./create-prefill";

const titleField: FieldDescriptor = {
  name: "title",
  label: "Title",
  widget: "text",
  required: false,
};

const readers: FieldDescriptor = {
  name: "visibility",
  label: "Visibility",
  widget: "select",
  required: true,
  default: "shared",
  options: ["public", "shared", "restricted"],
};

const validPrefill = {
  version: 3,
  entityType: "note",
  title: "Review the proposal",
  body: "A collaboration proposal needs an operator decision.",
  source: {
    label: "Open the Inbox item",
    href: "entity://mail-item/mail%2F1",
  },
};

function historyState(): Record<string, unknown> {
  return { studioCreatePrefill: { ...validPrefill } };
}

describe("Studio create prefill", () => {
  it("consumes a content-safe note handoff into a useful unsaved draft", () => {
    let cleared = false;
    const prefill = consumeStudioCreatePrefill(historyState(), "note", () => {
      cleared = true;
    });

    expect(prefill).toEqual({
      title: "Review the proposal",
      body: "A collaboration proposal needs an operator decision.",
      source: validPrefill.source,
    });
    expect(() => createPrefilledDraft([titleField], prefill)).toThrow(
      "Restricted note",
    );
    expect(createPrefilledDraft([titleField, readers], prefill)).toEqual({
      draft: { title: "Review the proposal", visibility: "restricted" },
      body: [
        "A collaboration proposal needs an operator decision.",
        "",
        "## Source",
        "",
        "[Open the Inbox item](entity://mail-item/mail%2F1)",
      ].join("\n"),
    });
    expect(cleared).toBe(true);
  });

  it("removes only the consumed handoff from router history state", () => {
    expect(
      withoutStudioCreatePrefill({
        ...historyState(),
        __TSR_index: 2,
        __TSR_key: "router-key",
      }),
    ).toEqual({ __TSR_index: 2, __TSR_key: "router-key" });
  });

  it("opens an empty draft after the one-shot history state is consumed", () => {
    let state: unknown = historyState();
    const first = consumeStudioCreatePrefill(state, "note", () => {
      state = null;
    });
    const afterReload = consumeStudioCreatePrefill(state, "note", () => {
      throw new Error("empty state must not be consumed");
    });

    expect(first).toBeDefined();
    expect(afterReload).toBeUndefined();
    expect(createPrefilledDraft([titleField], afterReload)).toEqual({
      draft: {},
      body: "",
    });
  });

  it.each([
    null,
    {},
    { studioCreatePrefill: { ...validPrefill, version: 1 } },
    {
      studioCreatePrefill: {
        ...validPrefill,
        entityType: "post",
      },
    },
    {
      studioCreatePrefill: {
        ...validPrefill,
        body: "x".repeat(200_001),
      },
    },
    {
      studioCreatePrefill: {
        ...validPrefill,
        source: { label: "Mail", href: "https://evil.test/mail/1" },
      },
    },
  ])("ignores malformed, cross-type, or expanded handoff state", (state) => {
    let cleared = false;
    expect(
      consumeStudioCreatePrefill(state, "note", () => {
        cleared = true;
      }),
    ).toBeUndefined();
    expect(cleared).toBe(false);
  });

  it.each([
    {
      asked: "restricted",
      offered: ["public", "shared", "restricted"],
      is: "restricted",
    },
    { asked: "restricted", offered: ["public", "shared"], is: "shared" },
    {
      asked: "shared",
      offered: ["public", "shared", "restricted"],
      is: "shared",
    },
  ] as const)(
    "is $is when $asked is asked of someone who can set $offered",
    ({ asked, offered, is }) => {
      const { draft } = createPrefilledDraft(
        [
          titleField,
          {
            name: "visibility",
            label: "Visibility",
            widget: "select",
            required: true,
            default: "public",
            options: [...offered],
          },
        ],
        {
          title: "Poster",
          source: { label: "Board", href: "/chat?room=%21board" },
          visibility: asked,
        },
      );
      expect(draft["visibility"]).toBe(is);
    },
  );

  it.each([
    { offered: ["Board", "Team"], group: "Board", visibility: "shared" },
    // Not in the group: the level asked for, as far as this person may set it.
    { offered: ["Team"], group: undefined, visibility: "restricted" },
  ])(
    "written for a group, is kept for it only when offered $offered",
    ({ offered, group, visibility }) => {
      const { draft } = createPrefilledDraft(
        [
          titleField,
          {
            name: "forGroup",
            label: "Group",
            widget: "select",
            required: false,
            default: "",
            options: [...offered],
          },
          {
            name: "visibility",
            label: "Visibility",
            widget: "select",
            required: true,
            default: "shared",
            options: ["public", "shared", "restricted"],
          },
        ],
        {
          title: "Minutes",
          source: { label: "Board", href: "/chat?room=%21board" },
          visibility: "restricted",
          forGroup: "board",
        },
      );
      expect(draft["forGroup"]).toBe(group ?? "");
      expect(draft["visibility"]).toBe(visibility);
    },
  );

  it("renders a readable source section when no summary is available", () => {
    expect(
      createPrefilledDraft([readers], {
        title: "Review the proposal",
        source: {
          label: "Open the Inbox item",
          href: "entity://mail-item/mail-1",
        },
      }),
    ).toEqual({
      draft: { visibility: "restricted" },
      body: "# Review the proposal\n\n## Source\n\n[Open the Inbox item](entity://mail-item/mail-1)",
    });
  });
});

it("keeps the default level when the one asked for is not offered", () => {
  const { draft } = createPrefilledDraft(
    [
      {
        name: "visibility",
        label: "Visibility",
        widget: "select",
        default: "shared",
        options: ["shared"],
      },
    ],
    {
      title: "Launch",
      visibility: "public",
      source: { label: "Room", href: "/studio" },
    },
  );
  expect(draft["visibility"]).toBe("shared");
});
