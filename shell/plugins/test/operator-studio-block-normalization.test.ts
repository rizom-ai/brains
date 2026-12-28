import { describe, expect, it } from "bun:test";
import { z } from "@brains/utils/zod";
import {
  defineWorkspaceAction,
  safeParseRuntimeStudioOperatorView,
} from "../src";
import { normalizeStudioListItem } from "../src/operator/operator-studio-block-normalization";

const refresh = defineWorkspaceAction({
  name: "refresh",
  label: "Refresh",
  permission: "trusted",
  input: z.object({ id: z.string() }),
  output: z.object({ refreshed: z.string() }),
});
const undeclared = defineWorkspaceAction({
  name: "undeclared",
  label: "Undeclared",
  input: z.object({}),
  output: z.object({}),
});

describe("normalizeStudioListItem", () => {
  it("copies only the optional fields the item declares", () => {
    const item = {
      id: "a",
      title: "First",
      description: "About it",
      metadata: ["one"],
      tags: ["tag"],
      count: 0,
      badges: [{ label: "New" }],
      filterValues: ["open"],
      links: [
        {
          label: "Open",
          target: { kind: "external" as const, href: "https://example.com" },
        },
      ],
      tone: "good" as const,
      link: { kind: "external" as const, href: "https://example.com/a" },
    };

    expect(
      normalizeStudioListItem({ id: "b", title: "Bare" }, [], [], "trusted"),
    ).toStrictEqual({ item: { id: "b", title: "Bare" }, issues: [] });
    expect(
      normalizeStudioListItem(item, ["items", 0], [], "trusted"),
    ).toStrictEqual({ item, issues: [] });
  });

  it("normalizes the item's actions and keeps their label with them", () => {
    const normalized = normalizeStudioListItem(
      {
        id: "a",
        title: "First",
        actionsLabel: "More",
        actions: [{ action: refresh, input: { id: "a" } }],
      },
      ["blocks", 0, "items", 0],
      [refresh],
      "trusted",
    );

    expect(normalized).toStrictEqual({
      item: {
        id: "a",
        title: "First",
        actions: [
          { actionId: "refresh", label: "Refresh", input: { id: "a" } },
        ],
        actionsLabel: "More",
      },
      issues: [],
    });
  });

  it("drops the actions label when no action survives the permission check", () => {
    expect(
      normalizeStudioListItem(
        {
          id: "a",
          title: "First",
          actionsLabel: "More",
          actions: [{ action: refresh, input: { id: "a" } }],
        },
        ["blocks", 0, "items", 0],
        [refresh],
        "public",
      ),
    ).toStrictEqual({ item: { id: "a", title: "First" }, issues: [] });
  });

  it("reports action issues under the item's path", () => {
    expect(
      normalizeStudioListItem(
        {
          id: "a",
          title: "First",
          actions: [{ action: undeclared, input: {} }],
        },
        ["blocks", 2, "cells", 1, "items", 3],
        [refresh],
        "trusted",
      ),
    ).toStrictEqual({
      item: { id: "a", title: "First" },
      issues: [
        {
          path: ["blocks", 2, "cells", 1, "items", 3, "actions", 0, "action"],
          message: 'Action "undeclared" is not declared by this workspace',
        },
      ],
    });
  });
});

describe("studio list and matrix items", () => {
  function listAndMatrix(item: unknown): unknown {
    return {
      blocks: [
        { type: "list", id: "l", empty: "Empty", items: [item] },
        {
          type: "matrix",
          id: "m",
          cells: [
            { id: "c0", label: "C0", empty: "Empty", items: [] },
            { id: "c1", label: "C1", empty: "Empty", items: [item] },
          ],
        },
      ],
    };
  }

  it("normalize identically", () => {
    const item = {
      id: "a",
      title: "First",
      count: 0,
      actionsLabel: "More",
      actions: [{ action: refresh, input: { id: "a" } }],
    };
    const normalized = {
      id: "a",
      title: "First",
      count: 0,
      actions: [{ actionId: "refresh", label: "Refresh", input: { id: "a" } }],
      actionsLabel: "More",
    };

    expect(
      safeParseRuntimeStudioOperatorView(listAndMatrix(item), {
        actions: [refresh],
        permission: "trusted",
      }),
    ).toStrictEqual({
      success: true,
      data: {
        blocks: [
          { type: "list", id: "l", empty: "Empty", items: [normalized] },
          {
            type: "matrix",
            id: "m",
            cells: [
              { id: "c0", label: "C0", empty: "Empty", items: [] },
              { id: "c1", label: "C1", empty: "Empty", items: [normalized] },
            ],
          },
        ],
      },
    });
  });

  it("let a column say how many it holds and where the rest are", () => {
    const column = {
      id: "done",
      label: "Done",
      count: 27,
      empty: "Empty",
      items: [],
      more: {
        label: "All 27",
        target: { kind: "query", query: { status: "done" } },
      },
    };
    const blocks = [{ type: "matrix", id: "m", cells: [column] }];
    expect(
      safeParseRuntimeStudioOperatorView(
        { blocks },
        { actions: [], permission: "trusted" },
      ),
    ).toEqual({
      success: true,
      data: expect.objectContaining({ blocks }),
    });
  });

  it("refuse the retired meta field; detail lines go in metadata", () => {
    const result = safeParseRuntimeStudioOperatorView(
      listAndMatrix({ id: "a", title: "First", meta: "Yesterday" }),
      { actions: [], permission: "trusted" },
    );

    expect(result.success).toBe(false);
  });

  it("report action issues under their own paths", () => {
    const item = {
      id: "a",
      title: "First",
      actions: [
        { action: refresh, input: { id: "a" } },
        { action: undeclared, input: {} },
      ],
    };
    const result = safeParseRuntimeStudioOperatorView(listAndMatrix(item), {
      actions: [refresh],
      permission: "trusted",
    });

    expect(result).toEqual({
      success: false,
      issues: [
        {
          path: ["blocks", 0, "items", 0, "actions", 1, "action"],
          message: 'Action "undeclared" is not declared by this workspace',
        },
        {
          path: ["blocks", 1, "cells", 1, "items", 0, "actions", 1, "action"],
          message: 'Action "undeclared" is not declared by this workspace',
        },
      ],
    });
  });
});

describe("matrix drops", () => {
  const move = defineWorkspaceAction({
    name: "move",
    label: "Move",
    input: z.object({ id: z.string(), to: z.string() }),
    output: z.object({ status: z.string() }),
  });

  function board(actions: unknown[]): unknown {
    return {
      blocks: [
        {
          type: "matrix",
          id: "m",
          cells: [
            {
              id: "open",
              label: "To do",
              empty: "Empty",
              items: [{ id: "a", title: "First", actions }],
            },
            { id: "doing", label: "Doing", empty: "Empty", items: [] },
          ],
        },
      ],
    };
  }

  const discard = defineWorkspaceAction({
    name: "discard",
    label: "Discard",
    confirmation: { kind: "static", message: "Discard it?" },
    input: z.object({ id: z.string() }),
    output: z.object({ status: z.string() }),
  });

  const parse = (
    view: unknown,
  ): ReturnType<typeof safeParseRuntimeStudioOperatorView> =>
    safeParseRuntimeStudioOperatorView(view, {
      actions: [move, discard],
      permission: "trusted",
    });

  it("carry the cell a card's action runs for when dropped there", () => {
    const result = parse(
      board([
        { action: move, input: { id: "a", to: "doing" }, dropTarget: "doing" },
      ]),
    );

    expect(result).toStrictEqual({
      success: true,
      data: {
        blocks: [
          {
            type: "matrix",
            id: "m",
            cells: [
              {
                id: "open",
                label: "To do",
                empty: "Empty",
                items: [
                  {
                    id: "a",
                    title: "First",
                    actions: [
                      {
                        actionId: "move",
                        label: "Move",
                        input: { id: "a", to: "doing" },
                        dropTarget: "doing",
                      },
                    ],
                  },
                ],
              },
              { id: "doing", label: "Doing", empty: "Empty", items: [] },
            ],
          },
        ],
      },
    });
  });

  it("belong to matrix cards only", () => {
    const result = parse({
      blocks: [
        {
          type: "list",
          id: "l",
          empty: "Empty",
          items: [
            {
              id: "a",
              title: "First",
              actions: [
                {
                  action: move,
                  input: { id: "a", to: "doing" },
                  dropTarget: "doing",
                },
              ],
            },
          ],
        },
      ],
    });

    expect(result.success).toBe(false);
  });

  it("name another cell of the same matrix, once per card", () => {
    const issues = (actions: unknown[]): unknown => {
      const result = parse(board(actions));
      return result.success ? [] : result.issues.map((issue) => issue.message);
    };

    expect(
      issues([
        { action: move, input: { id: "a", to: "done" }, dropTarget: "done" },
      ]),
    ).toEqual(['Drop target "done" is not a cell of this matrix']);
    expect(
      issues([
        { action: move, input: { id: "a", to: "open" }, dropTarget: "open" },
      ]),
    ).toEqual(['Drop target "open" is the card\'s own cell']);
    expect(
      issues([
        { action: move, input: { id: "a", to: "doing" }, dropTarget: "doing" },
        { action: move, input: { id: "a", to: "doing" }, dropTarget: "doing" },
      ]),
    ).toEqual(['Drop target "doing" has more than one action on this card']);
  });

  it("run at once, so they never ask for confirmation or a form", () => {
    const messages = (actions: unknown[]): unknown => {
      const result = parse(board(actions));
      return result.success ? [] : result.issues.map((issue) => issue.message);
    };
    const runsAtOnce =
      'Drop target "doing" needs an action that runs without confirmation or a form';

    expect(
      messages([{ action: discard, input: { id: "a" }, dropTarget: "doing" }]),
    ).toEqual([runsAtOnce]);
    expect(
      messages([
        {
          action: move,
          input: { id: "a" },
          form: { fields: { to: { label: "To", control: "text" } } },
          dropTarget: "doing",
        },
      ]),
    ).toEqual([runsAtOnce]);
  });
});
