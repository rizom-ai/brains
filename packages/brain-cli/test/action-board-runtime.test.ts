import { afterEach, describe, expect, setSystemTime, test } from "bun:test";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import conversationMemoryPackage from "@brains/conversation-memory";
import type { EntityTypeConfig } from "@brains/entity-service";
import { z } from "@brains/utils/zod";
import { computeContentHash } from "@brains/utils/hash";
import { createActionBoardPlugins } from "./helpers/action-board-plugins";
import { runActionBoardScenario } from "./helpers/action-board-scenario";
import {
  declaredEntityStore,
  type DeclaredEntityStore,
} from "./helpers/declared-entity-store";
import { inNextForm } from "./helpers/memory-next-form";

/**
 * The action board on the brain's own entity store, over action items as
 * main stored them (fixtures/conversation-memory-main-bytes.json), driven
 * through what it registers: its chat tools, the Board, its Inbox source and
 * its track follow-up. What each answered and every card it wrote match
 * what the action-board class answered and wrote on main
 * (fixtures/action-board-main.json, captured with the clock at the same
 * instant), each card in the next stored form: its people as actor refs,
 * each whole in a closing `## People` section, and its source flat. action-item reads as its stored document, so the board reads a
 * card's header, groupings included, from its content, as it did.
 */

const rowSchema = z.object({ id: z.string(), file: z.string() });
const memory = z
  .object({
    itemCurrent: rowSchema,
    itemLegacy: rowSchema,
    itemBoard: rowSchema,
  })
  .parse(
    JSON.parse(
      await readFile(
        join(
          import.meta.dir,
          "fixtures",
          "conversation-memory-main-bytes.json",
        ),
        "utf8",
      ),
    ),
  );
const main = z
  .object({
    answers: z.record(z.string(), z.unknown()),
    rows: z.record(
      z.string(),
      z.object({ content: z.string(), metadata: z.unknown() }).nullable(),
    ),
  })
  .parse(
    JSON.parse(
      await readFile(
        join(import.meta.dir, "fixtures", "action-board-main.json"),
        "utf8",
      ),
    ),
  );

const textBlock = z.object({ id: z.literal("card-text"), text: z.string() });
const labelled = z.looseObject({ label: z.string() });
const columns = z.array(z.looseObject({ items: z.array(z.unknown()) }));
const openBlocks = z.array(z.looseObject({ id: z.string().optional() }));

/**
 * A card has one page: the list no longer leads to the editor beside it, and
 * an open card's text is edited where it stands, its moves under it. Each
 * column says how many it holds.
 */
function inOnePage(key: string, value: unknown): unknown {
  if (key === "links" && Array.isArray(value)) {
    return value.filter(
      (link) => labelled.parse(link).label !== "Open in editor",
    );
  }
  if (key === "cells") {
    return columns
      .parse(value)
      .map((column) => ({ ...column, count: column.items.length }));
  }
  const blocks = openBlocks.safeParse(value);
  if (key === "blocks" && blocks.success) {
    const moves = blocks.data.filter(({ id }) => id === "card-moves");
    if (blocks.data.some(({ id }) => id === "card-facts")) {
      // The form now binds an append to the notes in this captured card.
      const notes = blocks.data.find(({ id }) => id === "card-notes");
      const note = blocks.data.find(({ id }) => id === "card-note");
      if (note && notes) {
        const line = z.string().parse(notes["text"]);
        note["input"] = {
          ...z.looseObject({ id: z.string() }).parse(note["input"]),
          notesRevision: computeContentHash(`- ${line}`),
        };
      }
      return blocks.data
        .filter(({ id }) => id !== "card-moves")
        .flatMap((block) =>
          block.id === "card-facts" ? [...moves, block] : [block],
        );
    }
  }
  const text = textBlock.safeParse(value);
  return text.success
    ? {
        type: "action",
        id: "card-words",
        actionId: "reword",
        label: "Edit text",
        input: expect.objectContaining({ text: text.data.text }),
        form: expect.objectContaining({ presentation: "in-place" }),
      }
    : value;
}

/** The captured New card form predates note and project handoffs. Pin the new
 * bindings for a blank draft on this restricted Board; keep all historical
 * controls, tool responses and stored rows in the comparison. */
function expectedAnswer(name: string, answer: unknown): unknown {
  // The old link carried private text. Pin the identifier-only replacement.
  if (name === "followUp")
    return [
      {
        kind: "track-as-action-item",
        label: "Track as a task",
        href: "/studio/workspaces/action-board%3Aboard?trackSource=contact-requests&trackType=contact-request&trackId=req-2",
      },
    ];
  if (!name.startsWith("board"))
    return JSON.parse(
      JSON.stringify(answer)
        .replaceAll('"summary":"Board",', "")
        .replaceAll("This card is now", "This task is now")
        .replaceAll(
          "This card is no longer on the board.",
          "This task is no longer here.",
        )
        .replaceAll("is already on the board.", "is already in Tasks."),
    );
  const expected = z
    .looseObject({
      view: z.looseObject({
        primaryAction: z.looseObject({
          actionId: z.literal("create"),
          input: z.record(z.string(), z.unknown()),
        }),
      }),
    })
    .parse(
      // An empty Done column no longer claims a time the board never kept.
      JSON.parse(
        JSON.stringify(answer)
          .replaceAll(
            "Nothing finished in the last 14 days.",
            "Nothing finished yet.",
          )
          // A dropped card stays in the page's own list.
          .replaceAll(
            "the Library keeps it.",
            "the list keeps it, under Dropped.",
          )
          // The page is Tasks, and what stands on it are tasks.
          .replaceAll(
            "Action items from the team's conversations.",
            "What has to be done, and who does it.",
          )
          .replaceAll('"New card"', '"New task"')
          .replaceAll('"title":"Board"', '"title":"Tasks"')
          // Where a task came from is said only when it came from somewhere.
          .replaceAll(',"Board"]', "]")
          .replaceAll('"value":"Board"', '"value":"Added by hand"')
          .replaceAll("card is not here", "task is not here")
          .replaceAll("Select a card", "Select a task")
          .replaceAll("Drop this action item?", "Drop this task?"),
        inOnePage,
      ),
    );
  // A Trusted member following that URL cannot read an Admin Inbox preview.
  if (name === "boardTrack") {
    const blocks = z
      .array(z.looseObject({ id: z.string() }))
      .parse(expected.view["blocks"]);
    expected.view["blocks"] = blocks.filter((block) => block.id !== "track");
  }
  // The same page shows its cards as a list.
  expected.view["viewQuery"] = {
    key: "view",
    label: "View",
    allLabel: "Board",
    allFirst: true,
    options: [{ value: "list", label: "List" }],
  };
  Object.assign(expected.view.primaryAction.input, {
    expectedVisibility: "restricted",
    sourceNoteId: "",
    sourceNoteHash: "",
    sourceDecisionId: "",
    sourceDecisionHash: "",
    project: "",
  });
  return expected;
}

const RETIRED = [
  "spaceId",
  "sourceSummaryId",
  "sourceMessageCount",
  "projectionVersion",
];

/** Each memory type's registration, as main's class registered it. */
function typeConfig(entityType: string): EntityTypeConfig {
  return entityType === "action-item"
    ? {
        retiredFields: RETIRED,
        translatedFields: ["timeRange"],
        actionPolicy: { create: "never" },
      }
    : {};
}

const stores: DeclaredEntityStore[] = [];
afterEach(async () => {
  setSystemTime();
  for (const store of stores.splice(0)) await store.close();
});

describe("the action board on the entity store", () => {
  test("answers and writes as main's class did, over main's action items, in the next form", async () => {
    setSystemTime(new Date("2026-04-10T12:00:00.000Z"));
    const opened = await declaredEntityStore(
      conversationMemoryPackage,
      "@brains/conversation-memory",
      "conversation-memory",
      typeConfig,
      [],
      {},
      (registry) =>
        registry.registerGrouping({
          key: "projects",
          field: "projects",
          label: "Projects",
          types: ["action-item"],
        }),
    );
    stores.push(opened);
    for (const row of [
      memory.itemCurrent,
      memory.itemLegacy,
      memory.itemBoard,
    ]) {
      await opened.service.createEntityFromMarkdown({
        input: { entityType: "action-item", id: row.id, markdown: row.file },
      });
    }
    await opened.service.createEntityFromMarkdown({
      input: {
        entityType: "action-item",
        id: "fix-the-gutter",
        markdown:
          "---\norigin: board\ncapturedAt: '2026-03-02T00:00:00.000Z'\nstatus: blocked\n---\n# Action item: Fix the gutter\n\nFix the gutter\n",
      },
    });

    const { answers, rows } = await runActionBoardScenario(
      opened,
      createActionBoardPlugins(),
    );

    expect(rows).toEqual(
      Object.fromEntries(
        Object.entries(main.rows).map(([id, row]) => [
          id,
          row && { ...row, content: inNextForm(row.content) },
        ]),
      ),
    );
    for (const [name, answer] of Object.entries(main.answers)) {
      expect({ [name]: answers[name] }).toEqual({
        [name]: expectedAnswer(name, answer),
      });
    }
    expect(Object.keys(answers)).toEqual(Object.keys(main.answers));
  });
});
