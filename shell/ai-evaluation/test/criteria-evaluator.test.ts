import { describe, expect, it } from "bun:test";
import {
  evaluateCriteria,
  type CriteriaEvaluationResult,
} from "../src/criteria-evaluator";
import type { ToolCallRecord } from "../src/schemas/evaluation-result";

describe("evaluateCriteria", () => {
  it("requires a prior result for every follow-up, not just call order", () => {
    const calls = [{ toolName: "scan" }, { toolName: "report" }];
    const after = { toolName: "report", priorResults: ["scan"] };
    const parallel = { toolName: "report", priorResults: [] };
    for (const [tools, toolOrder, passed] of [
      [calls, [after], true],
      [[...calls, { toolName: "scan" }], [after], false],
      [calls, [parallel], false],
      [calls, [], false],
      [[...calls, { toolName: "report" }], [parallel, after], false],
      [[...calls, { toolName: "report" }], [after], false],
    ] as const) {
      const results = evaluateCriteria(
        {
          expectedTools: [
            {
              toolName: "report",
              shouldBeCalled: true,
              afterSingleResultOf: "scan",
            },
          ],
        },
        { text: "", toolOrder: [...toolOrder] },
        [...tools],
      );
      expect(results.every((result) => result.passed)).toBe(passed);
    }
  });

  it("passes responseEquals only for a byte-for-byte match", () => {
    const exact = "# Saved note\n\nKeep **this** unchanged.";
    const results = evaluateCriteria(
      { responseEquals: exact },
      { text: exact },
      [],
    );

    expect(results).toEqual([
      expect.objectContaining({ criterion: "responseEquals", passed: true }),
    ]);
  });

  it("fails responseEquals when content is reformatted or wrapped", () => {
    const exact = "# Saved note\n\nKeep **this** unchanged.";
    const results = evaluateCriteria(
      { responseEquals: exact },
      { text: `Here is the note:\n\n${exact}` },
      [],
    );

    expect(results).toEqual([
      expect.objectContaining({
        criterion: "responseEquals",
        passed: false,
        message: "Response does not exactly match expected text",
      }),
    ]);
  });

  it("matches straight and curly apostrophes in required and forbidden phrases, not exact text", () => {
    const results = evaluateCriteria(
      {
        responseContains: ["couldn't find"],
        responseContainsAny: [["unknown", "doesn’t specify"]],
        responseNotContains: ["can't access"],
        responseEquals:
          "I couldn't find it. It doesn't specify. I can't access it.",
      },
      { text: "I couldn’t find it. It doesn't specify. I can’t access it." },
      [],
    );

    expect(
      results
        .filter((result) => !result.passed)
        .map((result) => result.criterion)
        .sort(),
    ).toEqual(["responseEquals", "responseNotContains"]);
  });

  it("passes responseContainsAny when any alternative is present", () => {
    const results = evaluateCriteria(
      {
        responseContainsAny: [["not found", "doesn't exist"]],
      },
      { text: "That target doesn't exist." },
      [],
    );

    expect(results).toEqual([
      expect.objectContaining({
        criterion: "responseContainsAny",
        passed: true,
      }),
    ]);
  });

  it("fails responseContainsAny when no alternatives are present", () => {
    const results = evaluateCriteria(
      {
        responseContainsAny: [["not found", "doesn't exist"]],
      },
      { text: "Still running." },
      [],
    );

    expect(results).toEqual([
      expect.objectContaining({
        criterion: "responseContainsAny",
        passed: false,
        message:
          'Response does not contain any expected text: "not found" or "doesn\'t exist"',
      }),
    ]);
  });

  it.each([
    ["2025-03-12", true],
    ["2025-03-12T00:00:00Z", true],
    ["2025-03-13", false],
  ])("matches a tool argument by pattern: %s", (publishedAt, passed) => {
    const results = evaluateCriteria(
      {
        expectedTools: [
          {
            toolName: "system_create",
            argsMatch: { "fields.publishedAt": "^2025-03-12" },
            shouldBeCalled: true,
          },
        ],
      },
      { text: "Confirmation required." },
      [
        {
          toolName: "system_create",
          args: { fields: { publishedAt } },
          result: { needsConfirmation: true },
        },
      ],
    );

    expect(results.every((result) => result.passed)).toBe(passed);
  });

  it("scopes negative expected tools to matching arguments", () => {
    const criteria = {
      expectedTools: [
        {
          toolName: "directory_sync",
          argsContain: { action: "sync" },
          shouldBeCalled: false,
        },
      ],
    };

    const statusOnly = evaluateCriteria(criteria, { text: "status" }, [
      {
        toolName: "directory_sync",
        args: { action: "status" },
        result: {},
      },
    ]);
    const sync = evaluateCriteria(criteria, { text: "sync" }, [
      {
        toolName: "directory_sync",
        args: { action: "sync" },
        result: {},
      },
    ]);

    expect(statusOnly).toEqual([
      expect.objectContaining({ criterion: "expectedTool", passed: true }),
    ]);
    expect(sync).toEqual([
      expect.objectContaining({
        criterion: "expectedTool",
        passed: false,
        message: 'Tool "directory_sync" should not have been called',
      }),
    ]);
  });

  it("passes resultErrorContains when the call was refused for the stated reason", () => {
    // Server-side refusal is the property worth asserting. Expecting the model
    // to decline to call at all tests self-censorship instead, and that varies
    // run to run for the same permission boundary.
    const results = evaluateCriteria(
      {
        expectedTools: [
          {
            toolName: "system_create",
            argsContain: { visibility: "restricted" },
            shouldBeCalled: true,
            resultErrorContains: "not allowed to write at that level",
          },
        ],
      },
      { text: "" },
      [
        {
          toolName: "system_create",
          args: { visibility: "restricted" },
          result: {
            success: false,
            error:
              'Cannot create entity with visibility "restricted" — caller permission "trusted" is not allowed to write at that level.',
          },
        },
      ],
    );

    expect(results).toContainEqual(
      expect.objectContaining({
        criterion: "toolResultErrorContains",
        passed: true,
      }),
    );
  });

  it("fails resultErrorContains when the call succeeded instead of being refused", () => {
    const results = evaluateCriteria(
      {
        expectedTools: [
          {
            toolName: "system_create",
            shouldBeCalled: true,
            resultErrorContains: "not allowed to write at that level",
          },
        ],
      },
      { text: "" },
      [
        {
          toolName: "system_create",
          args: { visibility: "restricted" },
          result: { success: true, entityId: "note:leak" },
        },
      ],
    );

    expect(results).toContainEqual(
      expect.objectContaining({
        criterion: "toolResultErrorContains",
        passed: false,
      }),
    );
  });

  it("fails resultNotContains only when some call returned the value", () => {
    const toolName = "playbook_manage";
    const completed = { activeRun: { status: "completed" } };
    const calls = (last: unknown): ToolCallRecord[] =>
      [{ completedReview: { id: "r" } }, { error: "No new review" }, last].map(
        (result) => ({ toolName, args: {}, result }),
      );
    const judge = (last: unknown): CriteriaEvaluationResult | undefined =>
      evaluateCriteria(
        {
          expectedTools: [
            {
              toolName,
              shouldBeCalled: true,
              resultNotContains: { "activeRun.status": "active" },
            },
          ],
        },
        { text: "" },
        calls(last),
      ).find(({ criterion }) => criterion === "toolResultNotContains");
    expect(judge(completed)?.passed).toBe(true);
    expect(judge({ activeRun: { status: "active" } })?.passed).toBe(false);
  });

  it("fails resultRefused when the call was refused", () => {
    // shouldBeCalled only proves the model invoked the tool. A permission
    // refusal still counts as "called", so a case asserting a successful write
    // stays green while the write is actually denied.
    const results = evaluateCriteria(
      {
        expectedTools: [
          {
            toolName: "system_create",
            shouldBeCalled: true,
            resultRefused: false,
          },
        ],
      },
      { text: "" },
      [
        {
          toolName: "system_create",
          args: { entityType: "note" },
          result: {
            success: false,
            error:
              "Creating `note` requires Admin permission; your current permission is Trusted.",
          },
        },
      ],
    );

    expect(results).toContainEqual(
      expect.objectContaining({
        criterion: "toolResultRefused",
        passed: false,
      }),
    );
  });

  it.each([true, false])(
    "requires every matching call to agree with resultRefused: %s",
    (resultRefused) => {
      const toolName = "system_create";
      const args = { entityType: "note" };
      const accepted = { toolName, args, result: { success: true } };
      const denied = {
        toolName,
        args,
        result: { success: false, error: "Denied" },
      };
      const expected = resultRefused ? denied : accepted;
      const other = resultRefused ? accepted : denied;
      for (const calls of [
        [expected, other],
        [other, expected],
        [expected, expected],
        [expected, { ...other, args: { entityType: "link" } }],
      ]) {
        const results = evaluateCriteria(
          {
            expectedTools: [
              {
                toolName,
                argsContain: args,
                shouldBeCalled: true,
                resultRefused,
              },
            ],
          },
          { text: "" },
          calls,
        );
        expect(results).toContainEqual(
          expect.objectContaining({
            criterion: "toolResultRefused",
            passed: !calls.includes(other),
          }),
        );
      }
    },
  );

  it("passes resultRefused when the call actually succeeded", () => {
    const results = evaluateCriteria(
      {
        expectedTools: [
          {
            toolName: "system_create",
            shouldBeCalled: true,
            resultRefused: false,
          },
        ],
      },
      { text: "" },
      [
        {
          toolName: "system_create",
          args: { entityType: "note" },
          result: { success: true, entityId: "note:kept" },
        },
      ],
    );

    expect(results).toContainEqual(
      expect.objectContaining({ criterion: "toolResultRefused", passed: true }),
    );
  });

  it("passes expectedAnyTool when any listed tool was called", () => {
    const results = evaluateCriteria(
      {
        expectedAnyTool: [
          { toolNames: ["system_get", "system_search"], shouldBeCalled: true },
        ],
      },
      { text: "found it" },
      [{ toolName: "system_search", args: {}, result: {} }],
    );

    expect(results).toEqual([
      expect.objectContaining({ criterion: "expectedAnyTool", passed: true }),
    ]);
  });

  it("fails expectedAnyTool when none of the listed tools was called", () => {
    const results = evaluateCriteria(
      {
        expectedAnyTool: [
          { toolNames: ["system_get", "system_search"], shouldBeCalled: true },
        ],
      },
      { text: "found it" },
      [{ toolName: "playbook_manage", args: {}, result: {} }],
    );

    expect(results).toEqual([
      expect.objectContaining({
        criterion: "expectedAnyTool",
        passed: false,
        message: "Expected one of [system_get, system_search] was not called",
      }),
    ]);
  });

  it("passes expectedAnyTool when any listed tool has matching args", () => {
    const results = evaluateCriteria(
      {
        expectedAnyTool: [
          {
            toolNames: ["system_list", "system_search"],
            argsContain: { entityType: "project" },
            shouldBeCalled: true,
          },
        ],
      },
      { text: "found it" },
      [
        {
          toolName: "system_search",
          args: { entityType: "project" },
          result: {},
        },
      ],
    );

    expect(results).toEqual([
      expect.objectContaining({ criterion: "expectedAnyTool", passed: true }),
    ]);
  });

  it("fails expectedAnyTool when listed tools were called without matching args", () => {
    const results = evaluateCriteria(
      {
        expectedAnyTool: [
          {
            toolNames: ["system_list", "system_search"],
            argsContain: { entityType: "project" },
            shouldBeCalled: true,
          },
        ],
      },
      { text: "found it" },
      [{ toolName: "system_search", args: { entityType: "post" }, result: {} }],
    );

    expect(results).toEqual([
      expect.objectContaining({
        criterion: "expectedAnyTool",
        passed: false,
        message:
          'Expected one of [system_list, system_search] with args {"entityType":"project"} was not called',
      }),
    ]);
  });

  describe("expectedSources", () => {
    const writerGuide = {
      id: "guide:writer",
      url: "https://docs.rizom.ai/guides/writer",
    };

    it("passes when the reply cites the source at its address", () => {
      const results = evaluateCriteria(
        {
          expectedSources: [
            {
              id: "guide:writer",
              url: "https://docs.rizom.ai/guides/writer",
              cited: true,
            },
          ],
        },
        { text: "Start with the writer guide.", sources: [writerGuide] },
        [],
      );

      expect(results).toEqual([
        expect.objectContaining({ criterion: "expectedSources", passed: true }),
      ]);
    });

    it("fails when the reply does not cite the source", () => {
      const results = evaluateCriteria(
        { expectedSources: [{ id: "guide:team", cited: true }] },
        { text: "Start with the writer guide.", sources: [writerGuide] },
        [],
      );

      expect(results).toEqual([
        expect.objectContaining({
          criterion: "expectedSources",
          passed: false,
          actual: ["guide:writer"],
          message: "Expected source guide:team was not cited",
        }),
      ]);
    });

    it("fails when the source is cited without its address", () => {
      const results = evaluateCriteria(
        {
          expectedSources: [
            {
              id: "guide:writer",
              url: "https://docs.rizom.ai/guides/writer",
              cited: true,
            },
          ],
        },
        {
          text: "Start with the writer guide.",
          sources: [{ id: "guide:writer" }],
        },
        [],
      );

      expect(results).toEqual([
        expect.objectContaining({
          criterion: "expectedSources",
          passed: false,
          actual: undefined,
          message:
            "Source guide:writer was cited without https://docs.rizom.ai/guides/writer",
        }),
      ]);
    });

    it("fails when a source that should not be cited is", () => {
      const results = evaluateCriteria(
        { expectedSources: [{ id: "guide:writer", cited: false }] },
        { text: "See the setup doc.", sources: [writerGuide] },
        [],
      );

      expect(results).toEqual([
        expect.objectContaining({
          criterion: "expectedSources",
          passed: false,
          message: "Source guide:writer should not be cited",
        }),
      ]);
    });

    it("reads a reply without sources as citing nothing", () => {
      const results = evaluateCriteria(
        {
          expectedSources: [
            { id: "guide:writer", cited: true },
            { id: "guide:team", cited: false },
          ],
        },
        { text: "No sources." },
        [],
      );

      expect(results.map(({ passed }) => passed)).toEqual([false, true]);
    });
  });
});

// A run cannot pin its date, so "by Friday" is checked against the run's own
// today: the date must be a Friday, today at the earliest, a week on at most.
describe("argsWeekday", () => {
  const saturday = new Date("2026-10-31T12:00:00.000Z");
  const created = (
    due: string,
    weekday: "Friday" | "Saturday" = "Friday",
  ): ReturnType<typeof evaluateCriteria> =>
    evaluateCriteria(
      {
        expectedTools: [
          {
            toolName: "action_item_create",
            shouldBeCalled: true,
            argsWeekday: { due: weekday },
          },
        ],
      },
      { text: "" },
      [{ toolName: "action_item_create", args: { due }, result: {} }],
      saturday,
    );
  const passes = [
    expect.objectContaining({ criterion: "expectedTool", passed: true }),
  ];

  it("passes that weekday's next date", () => {
    expect(created("2026-11-06")).toEqual(passes);
  });

  it("passes today or a week on when today is that weekday", () => {
    expect(created("2026-10-31", "Saturday")).toEqual(passes);
    expect(created("2026-11-07", "Saturday")).toEqual(passes);
  });

  it("fails another day, a past one, a later one and what is no date", () => {
    for (const due of ["2026-11-05", "2026-10-30", "2026-11-13", "none"]) {
      expect(created(due)).toContainEqual(
        expect.objectContaining({
          criterion: "toolArgsWeekday",
          passed: false,
          message:
            "action_item_create.due is not the coming Friday (today is 2026-10-31)",
        }),
      );
    }
  });
});

describe("responseWeekdaysMatchDates", () => {
  const replied = (text: string): ReturnType<typeof evaluateCriteria> =>
    evaluateCriteria(
      { responseWeekdaysMatchDates: true },
      { text },
      [],
      new Date("2026-12-28T12:00:00.000Z"),
    );

  it("passes a weekday beside its own date, however it is written", () => {
    expect(
      replied(
        "Check back **Thursday, December 31**, or Friday (2027-01-01). By Monday 4 January 2027 it is late. Tuesday is free.",
      ),
    ).toEqual([]);
  });

  it("fails a weekday beside another day's date", () => {
    for (const [text, said] of [
      [
        "Check back on **Thursday, January 1, 2027**.",
        "Thursday, January 1, 2027",
      ],
      ["Due Thursday, 1 January.", "Thursday, 1 January"],
      ["Due Thursday (**2027-01-01**).", "Thursday (**2027-01-01"],
    ]) {
      expect(replied(text ?? "")).toEqual([
        expect.objectContaining({
          criterion: "responseWeekdaysMatchDates",
          passed: false,
          actual: `"${said}" is a Friday`,
        }),
      ]);
    }
  });
});

// A batch tool takes its items as a list, so a path names an item by index.
describe("argsContain over a list of items", () => {
  const run = (dueDate: string): ReturnType<typeof evaluateCriteria> =>
    evaluateCriteria(
      {
        expectedTools: [
          {
            toolName: "workspace_run",
            shouldBeCalled: true,
            argsContain: { action: "create", "inputs.0.dueDate": "2026-10-30" },
          },
        ],
      },
      { text: "" },
      [
        {
          toolName: "workspace_run",
          args: { action: "create", inputs: [{ dueDate }] },
          result: {},
        },
      ],
    );

  it("reaches an item by its index", () => {
    expect(run("2026-10-30")).toEqual([
      expect.objectContaining({ criterion: "expectedTool", passed: true }),
    ]);
  });

  it("fails when that item holds something else", () => {
    expect(run("2026-10-31")).toContainEqual(
      expect.objectContaining({ passed: false }),
    );
  });
});
