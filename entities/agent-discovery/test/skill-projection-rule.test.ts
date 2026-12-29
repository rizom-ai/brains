import { createSkillContent } from "../src/lib/agent-content";
import { createMockEntityService } from "@brains/entity-service/test";
import { createMockEntityPluginContext } from "@brains/plugins/test";
import { describe, expect, it, jest, spyOn } from "bun:test";
import type {
  BaseEntity,
  ProjectionExecutionContext,
  ProjectionInputContext,
} from "@brains/plugins";
import { createSilentLogger } from "@brains/test-utils";
import { createSkillProjectionRule } from "../src/lib/skill-projection";
import type { SkillFrontmatter } from "../src/schemas/skill";

const now = "2026-04-30T00:00:00.000Z";

type Visibility = BaseEntity["visibility"];

function entity(input: {
  id: string;
  entityType: string;
  content: string;
  metadata: Record<string, unknown>;
  visibility?: Visibility;
}): BaseEntity {
  return {
    ...input,
    contentHash: `hash:${input.id}`,
    visibility: input.visibility ?? "public",
    created: now,
    updated: now,
  };
}

function skill(
  id: string,
  metadata: SkillFrontmatter,
  visibility: Visibility = "public",
): BaseEntity {
  return entity({
    id,
    entityType: "skill",
    content: createSkillContent(metadata),
    metadata,
    visibility,
  });
}

function topic(name: string, visibility: Visibility = "public"): BaseEntity {
  return entity({
    id: name.toLowerCase().replace(/\s+/g, "-"),
    entityType: "topic",
    content: `---\nname: ${name}\n---`,
    metadata: { name },
    visibility,
  });
}

// What each read scope sees, as the entity service enforces it.
const visibleIn: Record<Visibility, readonly Visibility[]> = {
  public: ["public"],
  shared: ["public", "shared"],
  restricted: ["public", "shared", "restricted"],
};

function inputContext(
  entities: BaseEntity[],
  projectionOwnedIds: ReadonlySet<string> = new Set(),
): ProjectionInputContext {
  const service = createMockEntityService({
    entityTypes: ["topic", "agent", "skill"],
    listEntitiesImpl: async ({ entityType, options }) => {
      const scope = options?.filter?.visibilityScope;
      return entities.filter(
        (candidate) =>
          candidate.entityType === entityType &&
          (typeof scope !== "string" ||
            visibleIn[scope].includes(candidate.visibility)),
      );
    },
  });
  service.isProjectionOwnedEntity = async ({
    entityType,
    id,
  }): Promise<boolean> => entityType === "skill" && projectionOwnedIds.has(id);
  return {
    entities: service,
    resolvePrompt: async (_reference, fallback) => fallback,
    appInfo: async () => ({
      version: "0.0.0",
      model: "test-model",
      uptime: 0,
      entities: 0,
      entityCounts: [],
      embeddings: 0,
      backgroundWork: {
        status: "operational",
        reasons: [],
        worker: {
          state: "active",
          activeSessions: 1,
          staleSessions: 0,
          latestHeartbeatAgeMs: 0,
        },
        queue: {
          duePending: 0,
          processing: 0,
          oldestDuePendingAgeMs: null,
          latestClaimAgeMs: null,
          stalled: false,
        },
      },
      ai: { model: "test-model", embeddingModel: "test-embedding-model" },
      daemons: [],
      endpoints: [],
      interactions: [],
    }),
    identityInput: () => ({ name: "Test Brain" }),
  };
}

function executionContext(generatedSkills: SkillFrontmatter[]): {
  context: ProjectionExecutionContext;
  generate: ProjectionExecutionContext["ai"]["generate"];
} {
  const pluginContext = createMockEntityPluginContext({
    returns: { ai: { generate: { skills: generatedSkills } } },
  });
  return {
    context: {
      ai: pluginContext.ai,
      logger: createSilentLogger("skill-projection-rule-test"),
    },
    generate: pluginContext.ai.generate,
  };
}

describe("skill projection rule", () => {
  it.each(["request deadline", "worker cancellation"] as const)(
    "discards a late result after %s and generates only once per attempt",
    async (reason) => {
      const rule = createSkillProjectionRule();
      const attempt = new AbortController();
      const deadline = new AbortController();
      const selected = await rule.selectInput(
        { waveId: "slow", inputs: [] },
        inputContext([topic("Architecture")]),
        attempt.signal,
      );
      const { context, generate } = executionContext([
        {
          name: "Systems",
          description: "Systems design",
          tags: ["design"],
          examples: ["Design an app"],
        },
      ]);
      const timer = spyOn(AbortSignal, "timeout").mockReturnValueOnce(
        deadline.signal,
      );
      try {
        // The mock resolves successfully in the next microtask, even on abort.
        const first = rule.derive(selected, context, attempt.signal);
        const failure = new Error(reason);
        (reason === "request deadline" ? deadline : attempt).abort(failure);
        await expect(first).rejects.toBe(failure);
        expect(timer).toHaveBeenCalledWith(90_000);
        expect(generate).toHaveBeenCalledTimes(1);
        expect(generate).toHaveBeenCalledWith(
          expect.anything(),
          expect.anything(),
          expect.objectContaining({ aborted: true }),
        );
      } finally {
        timer.mockRestore();
      }
      const retry = await rule.derive(
        selected,
        context,
        new AbortController().signal,
      );
      expect(generate).toHaveBeenCalledTimes(2);
      expect(retry).toHaveLength(1);
      expect(retry[0]?.operation).toBe("upsert");
    },
  );

  it("interrupts a pending hosted request before the worker deadline", async () => {
    const rule = createSkillProjectionRule();
    const attempt = new AbortController();
    const selected = await rule.selectInput(
      { waveId: "pending", inputs: [] },
      inputContext([topic("Architecture")]),
      attempt.signal,
    );
    const { context } = executionContext([]);
    const deadline = new AbortController();
    const timer = spyOn(AbortSignal, "timeout").mockReturnValueOnce(
      deadline.signal,
    );
    try {
      const pending = rule.derive(
        selected,
        {
          ...context,
          ai: {
            ...context.ai,
            generate: async (_config, _schema, signal): Promise<never> => {
              if (!signal) throw new Error("Missing generation signal");
              return new Promise((_resolve, reject) => {
                signal.addEventListener("abort", () => reject(signal.reason), {
                  once: true,
                });
              });
            },
          },
        },
        attempt.signal,
      );
      const failure = new Error("Generation timed out");
      deadline.abort(failure);
      expect(attempt.signal.aborted).toBe(false);
      await expect(pending).rejects.toBe(failure);
    } finally {
      timer.mockRestore();
      attempt.abort();
    }
  });

  it("keeps the worker's full budget for local generation", async () => {
    const rule = createSkillProjectionRule();
    const signal = new AbortController().signal;
    const selected = await rule.selectInput(
      { waveId: "local", inputs: [] },
      inputContext([topic("Architecture")]),
      signal,
    );
    const { context, generate } = executionContext([]);
    await rule.derive({ ...selected, model: "local:small" }, context, signal);
    expect(jest.mocked(generate).mock.calls[0]?.[2]).toBe(signal);
  });

  it("derives desired skills, deletes stale projection outputs, and preserves authored skills", async () => {
    const existing = {
      name: "Existing",
      description: "Old description",
      tags: ["old"],
      examples: ["Old example"],
    };
    const stale = {
      name: "Stale",
      description: "Remove this",
      tags: ["stale"],
      examples: ["Stale example"],
    };
    const desired = {
      name: "Systems Design",
      description: "Design resilient systems",
      tags: ["systems", "design"],
      examples: ["Design this system"],
    };
    const rule = createSkillProjectionRule();
    const signal = new AbortController().signal;
    const selected = await rule.selectInput(
      { waveId: "wave-1", inputs: [] },
      inputContext(
        [
          entity({
            id: "topic-1",
            entityType: "topic",
            content: "---\nname: Architecture\n---",
            metadata: { name: "Architecture" },
          }),
          skill("existing", existing),
          skill("stale", stale),
        ],
        new Set(["stale"]),
      ),
      signal,
    );
    // The derived skills it already made are offered for keeping, so a rerun
    // does not rename (delete and recreate) skills that still fit.
    expect(selected["prompt"]).toContain("- Stale");
    expect(selected["prompt"]).not.toContain("- Existing");
    const { context, generate } = executionContext([desired]);

    const intents = await rule.derive(selected, context, signal);

    expect(generate).toHaveBeenCalledTimes(1);
    expect(intents).toEqual([
      {
        operation: "upsert",
        entity: {
          id: "systems-design",
          entityType: "skill",
          content: createSkillContent(desired),
          metadata: desired,
          visibility: "public",
        },
      },
      { operation: "delete", entityType: "skill", id: "stale" },
    ]);
  });

  it("does not overwrite an authored skill whose id matches generated output", async () => {
    const authored = {
      name: "Systems Design",
      description: "Authored description",
      tags: ["authored"],
      examples: ["Authored example"],
    };
    const generated = {
      name: "Systems Design",
      description: "Generated description",
      tags: ["generated"],
      examples: ["Generated example"],
    };
    const rule = createSkillProjectionRule();
    const signal = new AbortController().signal;
    const selected = await rule.selectInput(
      { waveId: "wave-1", inputs: [] },
      inputContext([
        entity({
          id: "topic-1",
          entityType: "topic",
          content: "---\nname: Architecture\n---",
          metadata: { name: "Architecture" },
        }),
        skill("systems-design", authored),
      ]),
      signal,
    );
    const { context } = executionContext([generated]);

    expect(await rule.derive(selected, context, signal)).toEqual([]);
  });

  it("withdraws derived public skills without a model call when no public topic remains", async () => {
    const derived = {
      name: "Old Work",
      description: "Described a topic that is no longer public",
      tags: ["old"],
      examples: ["Old example"],
    };
    const authored = {
      name: "Authored",
      description: "Keep this",
      tags: ["authored"],
      examples: ["Authored example"],
    };
    const rule = createSkillProjectionRule();
    const signal = new AbortController().signal;
    const selected = await rule.selectInput(
      { waveId: "wave-1", inputs: [] },
      inputContext(
        [
          topic("Client Work", "restricted"),
          skill("old-work", derived),
          skill("authored", authored),
        ],
        new Set(["old-work"]),
      ),
      signal,
    );
    const { context, generate } = executionContext([]);

    expect(await rule.derive(selected, context, signal)).toEqual([
      { operation: "delete", entityType: "skill", id: "old-work" },
    ]);
    expect(generate).not.toHaveBeenCalled();
  });

  it("does not call the model or touch authored skills when no topics exist", async () => {
    const existing = {
      name: "Existing",
      description: "Keep this",
      tags: ["existing"],
      examples: ["Existing example"],
    };
    const rule = createSkillProjectionRule();
    const signal = new AbortController().signal;
    const selected = await rule.selectInput(
      { waveId: "wave-1", inputs: [] },
      inputContext([skill("existing", existing)]),
      signal,
    );
    const { context, generate } = executionContext([]);

    expect(await rule.derive(selected, context, signal)).toEqual([]);
    expect(generate).not.toHaveBeenCalled();
  });

  it("leaves shared topics out of the public skills", async () => {
    const rule = createSkillProjectionRule();
    const selected = await rule.selectInput(
      { waveId: "wave-1", inputs: [] },
      inputContext([topic("Architecture"), topic("Partner Finance", "shared")]),
      new AbortController().signal,
    );

    expect(selected["prompt"]).toContain("- Architecture");
    expect(selected["prompt"]).not.toContain("Partner Finance");
  });
});

describe("shared skill projection rule", () => {
  const publicSkill = {
    name: "Systems Design",
    description: "Design resilient systems",
    tags: ["systems", "design"],
    examples: ["Design this system"],
  };
  const sharedSkill = {
    name: "Mission-Aligned Finance",
    description: "Build finance models that fit a mission",
    tags: ["finance", "mission"],
    examples: ["Model our funding mix"],
  };

  it("has its own rule id beside the public one", () => {
    expect(createSkillProjectionRule().id).toBe("skill-derivation");
    expect(createSkillProjectionRule("shared").id).toBe(
      "skill-derivation-shared",
    );
  });

  it("adds shared skills for what the public skills do not cover, and never repeats one", async () => {
    const rule = createSkillProjectionRule("shared");
    const signal = new AbortController().signal;
    const selected = await rule.selectInput(
      { waveId: "wave-1", inputs: [] },
      inputContext(
        [
          topic("Architecture"),
          topic("Partner Finance", "shared"),
          skill("systems-design", publicSkill),
        ],
        new Set(["systems-design"]),
      ),
      signal,
    );
    // The model sees every domain it may describe, and the public skills as
    // already covered.
    expect(selected["prompt"]).toContain("- Architecture");
    expect(selected["prompt"]).toContain("- Partner Finance");
    expect(selected["prompt"]).toContain("already advertised publicly");
    expect(selected["prompt"]).toContain("- Systems Design");
    const { context } = executionContext([publicSkill, sharedSkill]);

    expect(await rule.derive(selected, context, signal)).toEqual([
      {
        operation: "upsert",
        entity: {
          id: "mission-aligned-finance-shared",
          entityType: "skill",
          content: createSkillContent(sharedSkill),
          metadata: sharedSkill,
          visibility: "shared",
        },
      },
    ]);
  });

  it("deletes only its own stale shared skills, never public ones", async () => {
    const stale = {
      name: "Old Partner Work",
      description: "No longer supported",
      tags: ["old"],
      examples: ["Old example"],
    };
    const rule = createSkillProjectionRule("shared");
    const signal = new AbortController().signal;
    const selected = await rule.selectInput(
      { waveId: "wave-1", inputs: [] },
      inputContext(
        [
          topic("Partner Finance", "shared"),
          skill("systems-design", publicSkill),
          skill("old-partner-work-shared", stale, "shared"),
        ],
        new Set(["systems-design", "old-partner-work-shared"]),
      ),
      signal,
    );
    const { context } = executionContext([sharedSkill]);

    const intents = await rule.derive(selected, context, signal);

    expect(intents).toContainEqual({
      operation: "delete",
      entityType: "skill",
      id: "old-partner-work-shared",
    });
    expect(intents).not.toContainEqual(
      expect.objectContaining({ id: "systems-design" }),
    );
  });

  it("does not call the model when no topic is shared", async () => {
    const rule = createSkillProjectionRule("shared");
    const signal = new AbortController().signal;
    const selected = await rule.selectInput(
      { waveId: "wave-1", inputs: [] },
      inputContext([topic("Architecture")]),
      signal,
    );
    const { context, generate } = executionContext([sharedSkill]);

    expect(await rule.derive(selected, context, signal)).toEqual([]);
    expect(generate).not.toHaveBeenCalled();
  });

  it("withdraws derived shared skills once the last shared topic is narrowed", async () => {
    const stale = {
      name: "Client X Acquisition",
      description: "Described a topic that is now restricted",
      tags: ["client"],
      examples: ["Client example"],
    };
    const authored = {
      name: "Partner Intake",
      description: "Keep this",
      tags: ["partner"],
      examples: ["Partner example"],
    };
    const rule = createSkillProjectionRule("shared");
    const signal = new AbortController().signal;
    const selected = await rule.selectInput(
      { waveId: "wave-1", inputs: [] },
      inputContext(
        [
          topic("Architecture"),
          topic("Client X Acquisition", "restricted"),
          skill("client-x-acquisition-shared", stale, "shared"),
          skill("partner-intake-shared", authored, "shared"),
        ],
        new Set(["client-x-acquisition-shared"]),
      ),
      signal,
    );
    const { context, generate } = executionContext([sharedSkill]);

    expect(await rule.derive(selected, context, signal)).toEqual([
      {
        operation: "delete",
        entityType: "skill",
        id: "client-x-acquisition-shared",
      },
    ]);
    expect(generate).not.toHaveBeenCalled();
  });
});
