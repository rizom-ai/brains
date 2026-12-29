import { expect, it } from "bun:test";
import { use } from "@rizom/brain";
import {
  defineAction,
  defineAgentCapability,
  defineRead,
  defineServicePlugin,
  z,
} from "@rizom/brain/services";
import { startTestBrain, type TestBrain } from "@rizom/brain/testing";
import deadlines, { dueWork } from "../src/due-work";

// A second service imports the contract, not the first service's handlers.
const reviewsDue = defineRead({
  name: "count",
  description: "Private reviews awaiting the owner.",
  permission: "admin",
  input: dueWork.input,
  output: dueWork.output,
});
const reviews = defineServicePlugin(
  { id: "reviews", config: z.object({}) },
  {
    operations: (context) => [
      dueWork.bind(
        "reviews",
        reviewsDue.bind(context, () => ({ count: 2 })),
      ),
    ],
  },
);

// Reuse this contract test for each new contributor.
async function checkMember(
  brain: TestBrain,
  member: string,
  dedicated: string,
  count: number,
): Promise<void> {
  const params = { by: "2030-02-01" };
  const names = brain.agentTools("admin");
  expect(names.filter((name) => name === "capability_due-work")).toHaveLength(
    1,
  );
  expect(names).not.toContain(dedicated);
  expect(
    await brain.agentTool("admin", "capability_due-work", { member, params }),
  ).toEqual(await brain.tool(dedicated, params));
  expect(
    await brain.agentTool("admin", "capability_due-work", { member, params }),
  ).toMatchObject({ success: true, data: { count } });
  expect(
    await brain.agentTool("admin", "capability_due-work", {
      member,
      params: { by: "invalid" },
    }),
  ).toMatchObject({ success: false, code: "invalid_input" });
}

it("shares a public capability without widening either service's grant", async () => {
  const brain = await startTestBrain({
    plugins: [use(deadlines), use(reviews)],
  });
  try {
    await checkMember(brain, "deadlines", "deadlines_due", 1);
    await checkMember(brain, "reviews", "reviews_count", 2);
    expect(brain.agentTools("public")).not.toContain("capability_due-work");
    expect(brain.agentCapabilities("public")).toEqual([]);
    expect(brain.operations("trusted")).toMatchObject([
      {
        pluginId: "deadlines",
        operation: "due",
        member: "deadlines",
        tool: "capability_due-work",
        confirmation: "none",
      },
    ]);
    expect(
      await brain.read(reviewsDue, { by: "2030-02-01" }, { level: "trusted" }),
    ).toMatchObject({ code: "permission_denied" });
    expect(brain.agentCapabilities("trusted")).toEqual([
      {
        tool: "capability_due-work",
        member: "deadlines",
        pluginId: "deadlines",
        operation: "due",
        kind: "read",
        permission: "trusted",
      },
    ]);
    expect(
      brain
        .agentCapabilities("admin")
        .map(({ member }) => member)
        .sort(),
    ).toEqual(["deadlines", "reviews"]);
    expect(
      await brain.agentTool("trusted", "capability_due-work", {
        member: "reviews",
        params: { by: "2030-02-01" },
      }),
    ).toMatchObject({ success: false, code: "permission_denied" });
  } finally {
    await brain.stop();
  }
});

const postpone = defineAgentCapability({
  name: "postpone",
  kind: "action",
  description: "Postpone a deadline to a new date.",
  input: z.object({ id: z.string(), until: z.iso.date() }),
  output: z.object({ due: z.iso.date() }),
});
const reschedule = defineAction({
  name: "reschedule",
  description: "Change a review date.",
  permission: "admin",
  confirmation: { kind: "prepared" },
  input: postpone.input,
  output: postpone.output,
});

it("rejects, approves and rechecks a shared action without exposing a token", async () => {
  const dates = new Map<string, string>();
  const planner = defineServicePlugin(
    { id: "planner", config: z.object({}) },
    {
      operations: (context) => [
        postpone.bind(
          "reviews",
          reschedule.bind(
            context,
            ({ input }) => {
              dates.set(input.id, input.until);
              return { due: input.until };
            },
            ({ input }) => ({
              summary: `Move ${input.id} to ${input.until}?`,
              revision: dates.get(input.id) ?? "unscheduled",
            }),
          ),
        ),
      ],
    },
  );
  const brain = await startTestBrain({ plugins: [use(planner)] });
  try {
    expect(brain.operations("trusted")).toEqual([]);
    expect(brain.operations("admin")).toMatchObject([
      {
        operation: "reschedule",
        member: "reviews",
        tool: "capability_postpone",
        confirmation: "prepared",
      },
    ]);
    const first = { id: "grant", until: "2030-04-02" };
    const second = { id: "budget", until: "2030-04-05" };
    const cancelled = await brain.action(reschedule, first);
    if (!("needsConfirmation" in cancelled))
      throw new Error("Expected a preview");
    expect(cancelled.summary).toBe("Move grant to 2030-04-02?");
    expect(cancelled.reject()).toBeTrue();
    expect(cancelled.reject()).toBeFalse();
    expect(await cancelled.approve()).toMatchObject({
      success: false,
      code: "conflict",
    });
    expect(dates.size).toBe(0);

    const batch = await brain.action(reschedule, [first, second]);
    const newer = await brain.action(reschedule, {
      ...first,
      until: "2030-04-09",
    });
    if (!("needsConfirmation" in batch) || !("needsConfirmation" in newer))
      throw new Error("Expected two previews");
    expect(await newer.approve()).toMatchObject({ data: { done: 1 } });
    expect(await batch.approve()).toMatchObject({
      success: true,
      data: {
        done: 1,
        skipped: 1,
        failed: 0,
        results: [
          { item: 1, status: "skipped" },
          { item: 2, status: "done", output: { due: second.until } },
        ],
      },
    });
    expect(dates.get(first.id)).toBe("2030-04-09");
    expect(await batch.approve()).toMatchObject({
      success: false,
      code: "conflict",
    });
  } finally {
    await brain.stop();
  }
});
