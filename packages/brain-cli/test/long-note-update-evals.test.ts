import { describe, expect, it } from "bun:test";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { computeContentHash } from "@brains/utils/hash";
// As every write stores a note: one newline at its end.
import { framedDocument } from "@brains/entity-service";
import {
  evaluateCriteria,
  YAMLLoader,
  type AgentTestCase,
} from "@brains/ai-evaluation";

const cli = join(import.meta.dir, "..");
const cases = join(cli, "test-cases/personal/multi-turn");
const loader = YAMLLoader.createFresh({ directory: cases });

async function load(id: string): Promise<AgentTestCase> {
  const testCase = await loader.loadTestCase(join(cases, `${id}.yaml`));
  if (testCase.type !== "multi_turn")
    throw new Error("Expected multi-turn eval");
  return testCase;
}

function changedContent(original: string, combined: boolean): string {
  const edited = original.replace(
    "Review cadence: monthly.",
    "Review cadence: weekly.",
  );
  return combined
    ? edited.replace("# Working Plan", "# Approved Plan")
    : edited;
}

describe("long-note agent eval coverage", () => {
  it("checks the MCP contract without requiring internal reads in confirmation responses", async () => {
    const id = "mcp-long-note-update";
    const testCase = await load(id);
    const original = await readFile(
      join(cli, `eval-content/recipes/personal/${id}.md`),
      "utf8",
    );
    expect(Buffer.byteLength(original)).toBe(17_000);
    expect(testCase.tags).toContain("mcp-protocol");
    const expected = changedContent(original, true);
    for (const index of [0, 3]) {
      const criteria = testCase.turns[index]?.successCriteria;
      expect(criteria?.expectedTools?.map((tool) => tool.toolName)).toEqual([
        "system_update",
      ]);
      // An edit is judged by the note it stores, read back after approval,
      // not by the exact text it quotes: any edits operation may propose it.
      expect(criteria?.expectedTools?.[0]?.argsContain).toEqual({
        entityType: "note",
        id,
      });
      expect(criteria?.expectedTools?.[0]?.argsAbsent).toEqual(
        expect.arrayContaining([
          "operation.fields",
          "operation.content",
          "operation.source",
        ]),
      );
      expect(criteria?.expectedTools?.[0]?.resultContains).toEqual({
        needsConfirmation: true,
      });
      expect(criteria?.responseContains).toBeUndefined();
    }
    expect(testCase.turns[1]?.confirmPendingAction).toBe(false);
    expect(testCase.turns[4]?.confirmPendingAction).toBe(true);
    // A read is judged by the stored record's hash, which every part of a
    // read carries, so a body-only read of the right note passes.
    expect(
      testCase.turns[2]?.successCriteria?.expectedTools?.[0]?.resultContains?.[
        "entity.contentHash"
      ],
    ).toBe(computeContentHash(framedDocument(original)));
    expect(
      testCase.turns[5]?.successCriteria?.expectedTools?.[0]?.resultContains,
    ).toEqual({
      "entity.contentHash": computeContentHash(framedDocument(expected)),
      "entity.metadata.title": "Approved Plan",
    });
    // Approval checks the executed operation and storage result, not a success phrase.
    expect(
      testCase.turns[4]?.successCriteria?.expectedTools?.[0]?.resultContains,
    ).toEqual({ updated: id });
  });

  // 17 KB and a combined title and body edit are mcp-long-note-update's.
  it.each([{ id: "long-note-update-7kb", bytes: 7_000 }])(
    "checks exact proposals, cancelled state, and saved state: $id",
    async ({ id, bytes }) => {
      const testCase = await load(id);
      const original = await readFile(
        join(cli, `eval-content/recipes/personal/${id}.md`),
        "utf8",
      );
      const combined = id.endsWith("title-and-body");
      const expected = changedContent(original, combined);
      expect(Buffer.byteLength(original)).toBe(bytes);
      expect(original).toContain("Hard break\\\n");
      expect(original).toContain("Literal pair\\\\\n");
      expect(expected).not.toBe(original);
      expect(testCase.tags).toContain("recipe-personal");
      expect(testCase.tags).toContain("long-note-update");
      expect(testCase.efficiency?.maxDurationMs).toBeUndefined();
      expect(testCase.turns).toHaveLength(6);
      expect(testCase.turns[1]?.confirmPendingAction).toBe(false);
      expect(testCase.turns[4]?.confirmPendingAction).toBe(true);
      // Confirmed-action results retain the ToolResponse envelope, unlike
      // normal agent read results, which expose the data directly.
      expect(
        testCase.turns[4]?.successCriteria?.expectedTools?.[0]?.resultContains,
      ).toEqual({ updated: id });
      for (const index of [0, 3]) {
        // An edit needs no fresh read: the update matches its old text
        // against the stored note and refuses a note changed since the
        // model read it. Only the turns that report stored content must read.
        expect(
          testCase.turns[index]?.successCriteria?.expectedTools?.map(
            (tool) => tool.toolName,
          ),
        ).toEqual(["system_update"]);
        const proposal = testCase.turns[
          index
        ]?.successCriteria?.expectedTools?.find(
          (tool) => tool.toolName === "system_update",
        );
        expect(proposal?.argsContain).toEqual({ entityType: "note", id });
        expect(proposal?.argsAbsent).toContain("operation.fields");
        expect(proposal?.argsAbsent).toContain("operation.content");
        expect(proposal?.argsAbsent).toContain("operation.source");
        expect(proposal?.resultContains).toEqual({ needsConfirmation: true });
      }
      const cancelledRead =
        testCase.turns[2]?.successCriteria?.expectedTools?.find(
          (tool) => tool.toolName === "system_get",
        );
      const savedRead = testCase.turns[5]?.successCriteria?.expectedTools?.find(
        (tool) => tool.toolName === "system_get",
      );
      expect(cancelledRead?.resultContains?.["entity.contentHash"]).toBe(
        computeContentHash(framedDocument(original)),
      );
      expect(savedRead?.resultContains?.["entity.contentHash"]).toBe(
        computeContentHash(framedDocument(expected)),
      );
      if (combined)
        expect(savedRead?.resultContains?.["entity.metadata.title"]).toBe(
          "Approved Plan",
        );

      // A changed backslash or a lost edit must make the actual eval fail, even
      // when the assistant claims success and invokes the expected read tool.
      const criteria = testCase.turns[5]?.successCriteria;
      if (!criteria) throw new Error("Missing saved-state criteria");
      const read = (
        stored: string,
        content = stored,
      ): ReturnType<typeof evaluateCriteria> =>
        evaluateCriteria(criteria, { text: "Saved correctly." }, [
          {
            toolName: "system_get",
            args: { entityType: "note", id },
            result: {
              entity: {
                content,
                contentHash: computeContentHash(framedDocument(stored)),
                metadata: {
                  title: combined ? "Approved Plan" : "Working Plan",
                },
              },
            },
          },
        ]);
      for (const corrupt of [original, expected.replaceAll("\\", "\\\\")])
        expect(read(corrupt).some((result) => !result.passed)).toBe(true);
      // A body-only read of the right note is the stored record too.
      expect(read(expected, "body only").every((result) => result.passed)).toBe(
        true,
      );
    },
  );
});
