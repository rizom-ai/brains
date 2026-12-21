import { describe, expect, it } from "bun:test";
import type { BaseEntity } from "@brains/sdk/internal/entity-runtime";
import {
  opportunityMetadataSchema,
  suggestionOf,
} from "@brains/opportunity-pipeline";
import { sha256Hex } from "@brains/utils/hash";
import type { z } from "@brains/utils/zod";
import {
  BACKFILL_LIMIT,
  handleOpportunityChange,
  queueSuggestionBackfill,
  type SuggestionListenerDeps,
} from "../src/suggestion-listener";
import {
  assignPassTheme,
  prepareSuggestion,
  type SuggestionJobDeps,
} from "../src/suggestion-jobs";
import { suggestionBasis } from "../src/suggestion-basis";

const NOW = new Date("2026-12-11T12:00:00.000Z");

type Metadata = Record<string, unknown>;

function entity(id: string, metadata: Metadata, body = ""): BaseEntity {
  const full = {
    kind: "grant",
    applicant: "foundation",
    title: `Record ${id}`,
    ...metadata,
  };
  const content = body;
  return {
    id,
    entityType: "opportunity",
    content,
    created: "2026-12-01T09:00:00.000Z",
    updated: "2026-12-01T09:00:00.000Z",
    visibility: "restricted",
    metadata: full,
    contentHash: sha256Hex(JSON.stringify([content, full])),
  };
}

/** The basis a record's suggestion would be prepared from now. */
function basisOf(stored: BaseEntity): string {
  return suggestionBasis(
    {
      content: stored.content,
      metadata: opportunityMetadataSchema.parse(stored.metadata),
    },
    "body",
  );
}

function prepared(
  stored: BaseEntity,
  call: "go" | "pass" = "go",
): Record<string, unknown> {
  return {
    suggestedCall: call,
    suggestedReason: "Fits the commons work.",
    suggestedFit: "It funds open tools.",
    suggestionBasis: basisOf(stored),
    suggestionPreparedAt: "2026-12-10T09:00:00.000Z",
  };
}

interface Store {
  readonly records: Map<string, BaseEntity>;
  readonly writes: { before: BaseEntity; after: BaseEntity }[];
  readonly enqueued: string[];
  readonly prompts: string[];
  readonly warnings: string[];
  readonly listener: SuggestionListenerDeps;
  jobs(answer: (prompt: string) => unknown): SuggestionJobDeps;
}

function store(records: BaseEntity[]): Store {
  const byId = new Map(records.map((record) => [record.id, record]));
  const writes: Store["writes"] = [];
  const enqueued: string[] = [];
  const prompts: string[] = [];
  const warnings: string[] = [];
  const readStored = async (id: string): Promise<BaseEntity | null> =>
    byId.get(id) ?? null;
  const listByStatus = async (status: string): Promise<BaseEntity[]> =>
    [...byId.values()].filter((record) => record.metadata["status"] === status);
  // The records here are bodies, as a declared opportunity reads.
  const readForm = (): "body" => "body";
  return {
    records: byId,
    writes,
    enqueued,
    prompts,
    warnings,
    listener: {
      readStored,
      listByStatus,
      readForm,
      enqueuePrepare: async (id): Promise<void> => {
        enqueued.push(`prepare:${id}`);
      },
      enqueueTheme: async (id): Promise<void> => {
        enqueued.push(`theme:${id}`);
      },
    },
    jobs: (answer): SuggestionJobDeps => ({
      readStored,
      listByStatus,
      readForm,
      update: async (
        written,
        expectedContentHash,
      ): Promise<"written" | "changed"> => {
        const before = byId.get(written.id);
        if (before?.contentHash !== expectedContentHash) return "changed";
        writes.push({ before, after: written });
        byId.set(written.id, {
          ...written,
          contentHash: sha256Hex(
            JSON.stringify([written.content, written.metadata]),
          ),
        });
        return "written";
      },
      generateObject: async <T>(
        prompt: string,
        schema: z.ZodType<T>,
      ): Promise<{ object: T }> => {
        prompts.push(prompt);
        const answered = answer(prompt);
        if (answered instanceof Error) throw answered;
        return { object: schema.parse(answered) };
      },
      about: () =>
        "Rizom Foundation: builds open tools for institutional memory.",
      now: () => NOW,
      logger: {
        warn: (message: string): void => {
          warnings.push(message);
        },
        debug: (): void => {},
      },
    }),
  };
}

const GO = {
  call: "go",
  reason: "Matches two pursued records.",
  fit: "The foundation's commons work; it funds open tools.",
};

/** An entity event, as the bus hands it on. */
const change = (
  stored: BaseEntity,
  extra: Partial<Parameters<typeof handleOpportunityChange>[1]> = {},
): Parameters<typeof handleOpportunityChange>[1] => ({
  entityType: "opportunity",
  entityId: stored.id,
  entity: stored,
  ...extra,
});

describe("when preparation is queued", () => {
  it("queues a watch record when it is created", async () => {
    const okf = entity("okf", { status: "watch" }, "Open tools.");
    const { listener, enqueued } = store([okf]);
    await handleOpportunityChange(listener, change(okf));
    expect(enqueued).toEqual(["prepare:okf"]);
  });

  it("queues a watch record again when an update changes its basis", async () => {
    const before = entity("okf", { status: "watch" }, "Open tools.");
    const okf = entity(
      "okf",
      { status: "watch", ...prepared(before) },
      "Open tools, two years now.",
    );
    const { listener, enqueued } = store([okf]);
    await handleOpportunityChange(listener, change(okf));
    expect(enqueued).toEqual(["prepare:okf"]);
  });

  it("queues one preparation for an editor save of the body or of the title alone", async () => {
    const before = entity(
      "okf",
      { status: "watch", title: "Fellowship" },
      "Open tools.",
    );
    // As Studio saves: a user, the hidden suggestion carried over unchanged.
    const editorSave = {
      actor: { kind: "user" as const, userId: "u-ada" },
      interfaceType: "studio",
    };
    const bodyEdit = entity(
      "okf",
      { status: "watch", title: "Fellowship", ...prepared(before) },
      "Open tools, two years now.",
    );
    const titleEdit = entity(
      "okf",
      { status: "watch", title: "Fellowship 2027", ...prepared(before) },
      "Open tools.",
    );
    for (const saved of [bodyEdit, titleEdit]) {
      const { listener, enqueued } = store([saved]);
      await handleOpportunityChange(listener, {
        ...change(saved),
        ...editorSave,
      });
      expect(enqueued).toEqual(["prepare:okf"]);
    }
  });

  it("does not queue a record whose suggestion is current, as after its own write", async () => {
    const plain = entity("okf", { status: "watch" }, "Open tools.");
    const okf = entity(
      "okf",
      { status: "watch", ...prepared(plain) },
      "Open tools.",
    );
    const { listener, enqueued } = store([okf]);
    await handleOpportunityChange(listener, change(okf));
    expect(enqueued).toEqual([]);
  });

  it("never queues preparation for a record that is not watched", async () => {
    const records = (["in", "drafting", "submitted", "won", "lost"] as const)
      .map((status) =>
        entity(status, {
          status,
          ...(status === "submitted" || status === "won"
            ? { submittedAt: "2026-11-01" }
            : {}),
        }),
      )
      .concat([
        entity("passed", {
          status: "passed",
          passedReason: "Too small",
          passedTheme: "Size",
        }),
      ]);
    const { listener, enqueued } = store(records);
    for (const record of records) {
      await handleOpportunityChange(listener, change(record));
    }
    expect(enqueued).toEqual([]);
  });

  it("ignores other types and records the rules refuse", async () => {
    const { listener, enqueued } = store([]);
    await handleOpportunityChange(listener, {
      ...change(entity("note", { status: "watch" })),
      entityType: "note",
    });
    await handleOpportunityChange(
      listener,
      change(entity("bad", { status: "passed" })),
    );
    expect(enqueued).toEqual([]);
  });

  it("reads the record when the event names only its id", async () => {
    const okf = entity("okf", { status: "watch" });
    const { listener, enqueued } = store([okf]);
    await handleOpportunityChange(listener, {
      entityType: "opportunity",
      entityId: "okf",
    });
    expect(enqueued).toEqual(["prepare:okf"]);
  });

  it("queues a theme for a passed record without one, and not for one with a theme", async () => {
    const bare = entity("p1", { status: "passed", passedReason: "Too small" });
    const themed = entity("p2", {
      status: "passed",
      passedReason: "US only",
      passedTheme: "Eligibility or geography",
    });
    const { listener, enqueued } = store([bare, themed]);
    await handleOpportunityChange(listener, change(bare));
    await handleOpportunityChange(listener, change(themed));
    expect(enqueued).toEqual(["theme:p1"]);
  });
});

describe("the backfill at start-up", () => {
  it("queues watch records lacking a current suggestion and passed records lacking a theme", async () => {
    const plain = entity("current", { status: "watch" }, "Same.");
    const records = [
      entity("new", { status: "watch" }),
      entity("stale", { status: "watch", ...prepared(plain) }, "Changed."),
      entity("current", { status: "watch", ...prepared(plain) }, "Same."),
      entity("in", { status: "in" }),
      entity("p1", { status: "passed", passedReason: "Too small" }),
      entity("p2", {
        status: "passed",
        passedReason: "US only",
        passedTheme: "Eligibility or geography",
      }),
    ];
    const { listener, enqueued } = store(records);
    await queueSuggestionBackfill(listener);
    expect(enqueued.sort()).toEqual([
      "prepare:new",
      "prepare:stale",
      "theme:p1",
    ]);
  });

  it("queues nothing more once every record is prepared and themed", async () => {
    const plain = entity("okf", { status: "watch" });
    const { listener, enqueued } = store([
      entity("okf", { status: "watch", ...prepared(plain) }),
      entity("p1", {
        status: "passed",
        passedReason: "Too small",
        passedTheme: "Size",
      }),
    ]);
    await queueSuggestionBackfill(listener);
    await queueSuggestionBackfill(listener);
    expect(enqueued).toEqual([]);
  });

  it("queues at most a bounded number of each per start", async () => {
    const many = Array.from({ length: BACKFILL_LIMIT + 5 }, (_, index) =>
      entity(`w${index}`, { status: "watch" }),
    );
    const { listener, enqueued } = store(many);
    await queueSuggestionBackfill(listener);
    expect(enqueued).toHaveLength(BACKFILL_LIMIT);
  });
});

describe("preparing a suggestion", () => {
  const pursued = [
    entity("lib", {
      status: "in",
      title: "City library pilot",
      kind: "client",
    }),
    entity("eu", {
      status: "submitted",
      title: "EU open-source call",
      kind: "call",
      submittedAt: "2026-11-01",
    }),
    entity("p1", {
      status: "passed",
      passedReason: "US entities only",
      passedTheme: "Eligibility or geography",
    }),
    entity("p2", {
      status: "passed",
      passedReason: "Deadline missed",
      passedTheme: "Timing: closed or missed",
    }),
    entity("p3", {
      status: "passed",
      passedReason: "Not in NL",
      passedTheme: "Eligibility or geography",
    }),
  ];

  it("writes the call, reason, fit, basis and time on the record", async () => {
    const okf = entity(
      "okf",
      { status: "watch", title: "Open Knowledge Fellowship" },
      "A year's funding for open tools.",
    );
    const brain = store([okf, ...pursued]);
    expect(
      await prepareSuggestion(
        brain.jobs(() => GO),
        "okf",
      ),
    ).toEqual({
      status: "prepared",
    });
    const stored = brain.records.get("okf");
    expect(stored ? suggestionOf(stored.metadata) : undefined).toEqual({
      suggestedCall: "go",
      suggestedReason: GO.reason,
      suggestedFit: GO.fit,
      suggestionBasis: basisOf(okf),
      suggestionPreparedAt: NOW.toISOString(),
    });
  });

  it("asks from the record, who the brain is, what is pursued and why records were passed", async () => {
    const okf = entity(
      "okf",
      { status: "watch", title: "Open Knowledge Fellowship", amount: "€36k" },
      "A year's funding for open tools.",
    );
    const brain = store([okf, ...pursued]);
    await prepareSuggestion(
      brain.jobs(() => GO),
      "okf",
    );
    const [prompt] = brain.prompts;
    expect(prompt).toContain("Open Knowledge Fellowship");
    expect(prompt).toContain("€36k");
    expect(prompt).toContain("A year's funding for open tools.");
    expect(prompt).toContain("builds open tools for institutional memory");
    expect(prompt).toContain("City library pilot (client)");
    expect(prompt).toContain("EU open-source call (call)");
    expect(prompt).toContain("Eligibility or geography (2)");
    expect(prompt).toContain("Timing: closed or missed (1)");
    expect(prompt).toContain("US entities only");
  });

  it("keeps the prompt bounded however long the body", async () => {
    const okf = entity("okf", { status: "watch" }, "word ".repeat(20_000));
    const brain = store([okf]);
    await prepareSuggestion(
      brain.jobs(() => GO),
      "okf",
    );
    expect(brain.prompts[0]?.length ?? 0).toBeLessThan(12_000);
  });

  it("changes nothing but the suggestion: never the status, the body or another field", async () => {
    const okf = entity(
      "okf",
      { status: "watch", nextStep: "Read the call" },
      "Body.",
    );
    const brain = store([okf]);
    await prepareSuggestion(
      brain.jobs(() => ({ ...GO, call: "pass" })),
      "okf",
    );
    const [write] = brain.writes;
    if (!write) throw new Error("Nothing was written");
    expect(write.after.content).toBe(write.before.content);
    const changed = Object.keys(write.after.metadata).filter(
      (key) =>
        JSON.stringify(write.after.metadata[key]) !==
        JSON.stringify(write.before.metadata[key]),
    );
    expect(changed.sort()).toEqual([
      "suggestedCall",
      "suggestedFit",
      "suggestedReason",
      "suggestionBasis",
      "suggestionPreparedAt",
    ]);
    expect(write.after.metadata["status"]).toBe("watch");
  });

  it("does not call the model for a record whose suggestion is current, or that is no longer watched", async () => {
    const plain = entity("okf", { status: "watch" });
    const brain = store([
      entity("okf", { status: "watch", ...prepared(plain) }),
      entity("lib", { status: "in" }),
    ]);
    const jobs = brain.jobs(() => GO);
    expect(await prepareSuggestion(jobs, "okf")).toEqual({ status: "current" });
    expect(await prepareSuggestion(jobs, "lib")).toEqual({
      status: "not-watch",
    });
    expect(await prepareSuggestion(jobs, "gone")).toEqual({ status: "gone" });
    expect(brain.prompts).toEqual([]);
    expect(brain.writes).toEqual([]);
  });

  it("discards a suggestion when the record changed while the model was asked", async () => {
    const okf = entity("okf", { status: "watch" }, "Before.");
    const brain = store([okf]);
    const result = await prepareSuggestion(
      brain.jobs(() => {
        brain.records.set(
          "okf",
          entity("okf", { status: "watch" }, "Edited meanwhile."),
        );
        return GO;
      }),
      "okf",
    );
    expect(result).toEqual({ status: "discarded" });
    expect(brain.writes).toEqual([]);
    expect(brain.records.get("okf")?.metadata["suggestedCall"]).toBeUndefined();
  });

  it("discards a suggestion when the record was decided meanwhile", async () => {
    const okf = entity("okf", { status: "watch" });
    const brain = store([okf]);
    const result = await prepareSuggestion(
      brain.jobs(() => {
        brain.records.set("okf", entity("okf", { status: "in" }));
        return GO;
      }),
      "okf",
    );
    expect(result).toEqual({ status: "discarded" });
    expect(brain.records.get("okf")?.metadata["status"]).toBe("in");
  });

  it("discards a suggestion the store refuses as written over", async () => {
    const okf = entity("okf", { status: "watch" });
    const brain = store([okf]);
    const jobs = brain.jobs(() => GO);
    const result = await prepareSuggestion(
      { ...jobs, update: async () => "changed" },
      "okf",
    );
    expect(result).toEqual({ status: "discarded" });
  });

  it("leaves the record as it was when the model fails or answers out of shape, saying so once", async () => {
    const okf = entity("okf", { status: "watch" });
    for (const answer of [
      new Error("rate limited"),
      { call: "won", reason: "x", fit: "y" },
      { call: "go" },
    ]) {
      const brain = store([okf]);
      const result = await prepareSuggestion(
        brain.jobs(() => answer),
        "okf",
      );
      expect(result).toEqual({ status: "failed" });
      expect(brain.writes).toEqual([]);
      expect(brain.records.get("okf")).toEqual(okf);
      expect(brain.warnings).toHaveLength(1);
      expect(brain.prompts).toHaveLength(1);
    }
  });
});

describe("assigning a pass theme", () => {
  const themed = [
    entity("p1", {
      status: "passed",
      passedReason: "US entities only",
      passedTheme: "Eligibility or geography",
    }),
    entity("p2", {
      status: "passed",
      passedReason: "Not in NL",
      passedTheme: "Eligibility or geography",
    }),
    entity("p3", {
      status: "passed",
      passedReason: "Takes equity",
      passedTheme: "Commercial model",
    }),
  ];

  it("reuses an existing theme the model names, offered with their counts", async () => {
    const bare = entity("bare", {
      status: "passed",
      passedReason: "Only for German entities",
    });
    const brain = store([bare, ...themed]);
    expect(
      await assignPassTheme(
        brain.jobs(() => ({ theme: "eligibility or geography" })),
        "bare",
      ),
    ).toEqual({ status: "themed", theme: "Eligibility or geography" });
    expect(brain.records.get("bare")?.metadata["passedTheme"]).toBe(
      "Eligibility or geography",
    );
    const [prompt] = brain.prompts;
    expect(prompt).toContain("Only for German entities");
    expect(prompt).toContain("Eligibility or geography (2)");
    expect(prompt).toContain("Commercial model (1)");
  });

  it("creates a new theme when none fits", async () => {
    const bare = entity("bare", {
      status: "passed",
      passedReason: "Bad press for the funder",
    });
    const brain = store([bare, ...themed]);
    expect(
      await assignPassTheme(
        brain.jobs(() => ({ theme: "strategic or optics" })),
        "bare",
      ),
    ).toEqual({ status: "themed", theme: "Strategic or optics" });
  });

  it("writes only the theme", async () => {
    const bare = entity("bare", {
      status: "passed",
      passedReason: "Too small",
    });
    const brain = store([bare]);
    await assignPassTheme(
      brain.jobs(() => ({ theme: "Size" })),
      "bare",
    );
    const [write] = brain.writes;
    if (!write) throw new Error("Nothing was written");
    expect(write.after.content).toBe(write.before.content);
    expect(
      Object.keys(write.after.metadata).filter(
        (key) => write.after.metadata[key] !== write.before.metadata[key],
      ),
    ).toEqual(["passedTheme"]);
  });

  it("keeps a theme the user picked, before the job ran or while it ran", async () => {
    const picked = entity("picked", {
      status: "passed",
      passedReason: "Too small",
      passedTheme: "Size",
    });
    const brain = store([picked]);
    expect(
      await assignPassTheme(
        brain.jobs(() => ({ theme: "Other" })),
        "picked",
      ),
    ).toEqual({ status: "kept" });
    expect(brain.prompts).toEqual([]);

    const bare = entity("bare", {
      status: "passed",
      passedReason: "Too small",
    });
    const racing = store([bare]);
    const result = await assignPassTheme(
      racing.jobs(() => {
        racing.records.set(
          "bare",
          entity("bare", {
            status: "passed",
            passedReason: "Too small",
            passedTheme: "Picked by hand",
          }),
        );
        return { theme: "Size" };
      }),
      "bare",
    );
    expect(result).toEqual({ status: "kept" });
    expect(racing.records.get("bare")?.metadata["passedTheme"]).toBe(
      "Picked by hand",
    );
  });

  it("leaves the record when the model fails, and themes no record that is not passed", async () => {
    const bare = entity("bare", {
      status: "passed",
      passedReason: "Too small",
    });
    const brain = store([bare, entity("w", { status: "watch" })]);
    expect(
      await assignPassTheme(
        brain.jobs(() => new Error("down")),
        "bare",
      ),
    ).toEqual({ status: "failed" });
    expect(
      await assignPassTheme(
        brain.jobs(() => ({ theme: "x y" })),
        "w",
      ),
    ).toEqual({ status: "not-passed" });
    expect(brain.writes).toEqual([]);
    expect(brain.warnings).toHaveLength(1);
  });
});
