import { describe, expect, it } from "bun:test";
import type { ToolContext } from "@brains/mcp-service";
import type { ReceivedRecord } from "@brains/plugins";
import { createSystemTools } from "../../src/system/tools";
import { createMockSystemServices } from "./mock-services";

const budget: ReceivedRecord = {
  grantId: "erg_budget",
  entity: {
    id: "secret-budget-2027",
    entityType: "doc",
    content: "---\ninternal: remark\n---\nThe budget is 40.",
    contentHash: "h1",
    visibility: "restricted",
    metadata: { internal: "remark" },
    created: "2026-05-01T00:00:00.000Z",
    updated: "2026-05-01T00:00:00.000Z",
  },
  view: { title: "Budget 2027", body: "The budget is 40." },
};

function room(readerGroupId?: string): ToolContext {
  return {
    interfaceType: "test",
    actor: { kind: "user", userId: "test" },
    userPermissionLevel: "trusted",
    ...(readerGroupId && { readerGroupId }),
  };
}

function setup(records = [budget]): {
  run: (tool: string, input: unknown, context: ToolContext) => Promise<string>;
  revoke: () => void;
} {
  let shared = records;
  const services = createMockSystemServices({
    groupRecords: async (id) => (id === "board" ? shared : []),
  });
  services.registerEntityTypes(["doc"]);
  Object.assign(services.entityService, {
    textSimilarity: async (
      _query: string,
      documents: readonly unknown[],
      _signal: AbortSignal,
      authorize: () => Promise<boolean>,
    ) => ((await authorize()) ? documents.map(() => 0.9) : undefined),
  });
  const tools = createSystemTools(services);
  return {
    run: async (name, input, context): Promise<string> => {
      const tool = tools.find((one) => one.name === name);
      if (!tool) throw new Error(`No ${name}`);
      return JSON.stringify(await tool.handler(input, context));
    },
    revoke: (): void => {
      shared = [];
    },
  };
}

const search = { query: "budget", scope: { kind: "all" } };
const get = { entityType: "doc", id: "Budget 2027" };
const list = { entityType: "doc" };

describe("what is shared with a group", () => {
  it("is found, read and listed in the group's own room", async () => {
    const { run } = setup();
    for (const [tool, input] of [
      ["system_search", search],
      ["system_get", get],
      ["system_get", { ...get, id: "erg_budget" }],
    ] as const)
      expect(await run(tool, input, room("board"))).toContain(
        "The budget is 40.",
      );
    expect(await run("system_list", list, room("board"))).toContain(
      "Budget 2027",
    );
  });

  it("reads as it does to its members, without its id or inner remarks", async () => {
    const { run } = setup();
    for (const [tool, input] of [
      ["system_search", search],
      ["system_get", get],
      ["system_list", list],
    ] as const) {
      const answer = await run(tool, input, room("board"));
      expect(answer).not.toContain("secret-budget-2027");
      expect(answer).not.toContain("remark");
      // Said to be restricted, the model withheld it from its own readers.
      expect(answer).not.toContain("restricted");
      expect(answer).toContain("the group in this conversation");
    }
  });

  it("only retrieves group history on request, without granting the replacement", async () => {
    const { run } = setup([
      {
        ...budget,
        entity: {
          ...budget.entity,
          metadata: {
            superseded: true,
            supersededBy: "doc/private-replacement",
          },
        },
      },
    ]);
    for (const [tool, input] of [
      ["system_search", search],
      ["system_list", list],
    ] as const) {
      expect(await run(tool, input, room("board"))).not.toContain(
        "Budget 2027",
      );
      const history = await run(
        tool,
        { ...input, includeHistory: true },
        room("board"),
      );
      expect(history).toContain("Budget 2027");
      expect(history).toContain("superseded");
      expect(history).not.toContain("private-replacement");
    }
    expect(await run("system_get", get, room("board"))).toContain("superseded");
  });

  it("keeps a frozen group entry out of current answers but readable as history", async () => {
    const { run } = setup([
      { ...budget, entity: { ...budget.entity, frozen: true } },
    ]);
    expect(await run("system_search", search, room("board"))).not.toContain(
      "Budget 2027",
    );
    expect(
      await run(
        "system_list",
        { ...list, includeHistory: true },
        room("board"),
      ),
    ).toContain('"frozen":true');
    expect(await run("system_get", get, room("board"))).not.toContain(
      "superseded",
    );
  });

  it("shows a long one, or a file's text, by the part that matches", async () => {
    const long = `# Other\n\n${"filler ".repeat(4000)}\n\n# Budget\n\nIt is 40.`;
    const { run } = setup([
      { ...budget, view: { title: "Budget 2027", body: long } },
    ]);
    const answer = await run("system_search", search, room("board"));
    expect(answer).toContain("It is 40.");
    expect(answer.length).toBeLessThan(long.length);
  });

  it("is nowhere else, for any question", async () => {
    const { run } = setup();
    for (const context of [room(), room("other")])
      for (const [tool, input] of [
        ["system_search", search],
        ["system_get", get],
        ["system_get", { ...get, id: "erg_budget" }],
        ["system_list", list],
      ] as const)
        expect(await run(tool, input, context)).not.toMatch(
          /is 40|"title":"Budget/,
        );
  });

  it("is gone as soon as it is no longer shared", async () => {
    const { run, revoke } = setup();
    revoke();
    expect(await run("system_search", search, room("board"))).not.toContain(
      "40",
    );
  });
});
