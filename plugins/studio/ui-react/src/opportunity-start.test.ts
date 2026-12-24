import { expect, it } from "bun:test";
import { startOpportunityProject } from "./opportunity-start";

const proposal = {
  id: "grant",
  hash: "original",
  grouping: "initiatives",
  field: "initiatives",
  value: "Harbor + #2",
  title: "Harbor",
  goal: "Win the bid",
  carrier: "ada",
  visibility: "restricted" as const,
  cards: [
    { title: "Check costs", keep: true },
    { title: "Skip this", keep: false },
  ],
};
function setup(): {
  writes: unknown[];
  api: Parameters<typeof startOpportunityProject>[0];
} {
  const writes: unknown[] = [];
  const api: Parameters<typeof startOpportunityProject>[0] = {
    fetchEntity: async () => ({
      contentHash: "original",
      body: "Why",
      frontmatter: { status: "watch", kind: "grant" },
    }),
    createEntity: async (input: unknown) => {
      writes.push(input);
      return { entityId: "brief" };
    },
    updateEntity: async (input: unknown) => {
      writes.push(input);
    },
    runWorkspaceAction: async (workspace: string, input: unknown) => {
      writes.push({ workspace, input });
    },
  };
  return { api, writes };
}
it("does not create anything without explicit confirmation or after a stale review", async () => {
  const { api, writes } = setup();
  await expect(
    startOpportunityProject(api, proposal, () => false),
  ).rejects.toThrow();
  await expect(
    startOpportunityProject(api, { ...proposal, hash: "stale" }, () => true),
  ).rejects.toThrow();
  expect(writes).toEqual([]);
});
it("starts only the selected cards and binds the reviewed value, not the brief title", async () => {
  const { api, writes } = setup();
  expect(await startOpportunityProject(api, proposal, () => true)).toBe(
    "brief",
  );
  expect(writes).toEqual([
    {
      entityType: "project",
      frontmatter: {
        title: "Harbor",
        goal: "Win the bid",
        carrier: ["user:ada"],
        grouping: "initiatives",
        value: "Harbor + #2",
        phase: "active",
        visibility: "restricted",
      },
    },
    {
      entityType: "opportunity",
      id: "grant",
      baseContentHash: "original",
      body: "Why",
      frontmatter: {
        kind: "grant",
        status: "in",
        initiatives: ["Harbor + #2"],
      },
    },
    {
      workspace: "action-board:board",
      input: {
        actionId: "create",
        input: {
          title: "Check costs",
          expectedVisibility: "restricted",
          project: "Harbor + #2",
        },
      },
    },
  ]);
});
it("stops on a lost response, never replaying a write or continuing with another card", async () => {
  const { api, writes } = setup();
  api.runWorkspaceAction = async (): Promise<never> => {
    writes.push("attempt");
    throw new Error("offline");
  };
  await expect(
    startOpportunityProject(
      api,
      {
        ...proposal,
        cards: proposal.cards.map((card) => ({ ...card, keep: true })),
      },
      () => true,
    ),
  ).rejects.toThrow("0 of 2");
  expect(writes.slice(2)).toEqual(["attempt"]);
});
