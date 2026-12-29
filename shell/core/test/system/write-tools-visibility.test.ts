import { beforeEach, describe, expect, it } from "bun:test";
import type { Tool, ToolContext } from "@brains/mcp-service";
import { toolResponseSchema } from "@brains/mcp-service";
import type { BaseEntity, ContentVisibility } from "@brains/entity-service";
import { z } from "@brains/utils/zod";
import { createSystemTools } from "../../src/system/tools";
import { createMockSystemServices } from "./mock-services";

const createDataSchema = z.object({
  status: z.string(),
  entityId: z.string().optional(),
  jobId: z.string().optional(),
});

function expectError(raw: unknown): string {
  const response = toolResponseSchema.parse(raw);
  if (!("success" in response) || response.success) {
    throw new Error(
      `Expected error response, got: ${JSON.stringify(response)}`,
    );
  }
  return response.error;
}

interface Parser<T> {
  parse(input: unknown): T;
}

function expectSuccess<T>(raw: unknown, schema: Parser<T>): T {
  const response = toolResponseSchema.parse(raw);
  if (!("success" in response) || !response.success) {
    throw new Error(
      `Expected success response, got: ${JSON.stringify(response)}`,
    );
  }
  return schema.parse(response.data);
}

const confirmationArgsSchema = z.record(z.string(), z.unknown());

function expectConfirmation(raw: unknown): { args: Record<string, unknown> } {
  const response = toolResponseSchema.parse(raw);
  if (!("needsConfirmation" in response)) {
    throw new Error(
      `Expected confirmation response, got: ${JSON.stringify(response)}`,
    );
  }
  return { args: confirmationArgsSchema.parse(response.args) };
}

const makeEntity = (id: string, visibility: ContentVisibility): BaseEntity => ({
  id,
  entityType: "doc",
  content: `body of ${id}`,
  contentHash: `hash-${id}`,
  visibility,
  metadata: { title: id },
  created: "2026-05-01T00:00:00.000Z",
  updated: "2026-05-01T00:00:00.000Z",
});

const baseContext = (
  userPermissionLevel?: ToolContext["userPermissionLevel"],
): ToolContext => ({
  interfaceType: "test",
  actor: { kind: "user", userId: "test" },
  ...(userPermissionLevel && { userPermissionLevel }),
});

describe("write tools cap visibility by caller permission", () => {
  let tools: Tool[];
  let services: ReturnType<typeof createMockSystemServices>;

  beforeEach(() => {
    services = createMockSystemServices();
    services.addEntities([
      makeEntity("doc-public", "public"),
      makeEntity("doc-shared", "shared"),
      makeEntity("doc-restricted", "restricted"),
    ]);
    tools = createSystemTools(services);
  });

  const getTool = (name: string): Tool => {
    const tool = tools.find((t) => t.name === name);
    if (!tool) throw new Error(`${name} not found`);
    return tool;
  };

  async function runCreate(
    input: Record<string, unknown>,
    level: ToolContext["userPermissionLevel"],
  ): Promise<unknown> {
    const { content, document, ...rest } = input;
    const createInput =
      typeof document === "string"
        ? { ...rest, source: { kind: "document", document } }
        : typeof content === "string"
          ? { ...rest, source: { kind: "text", content } }
          : input;
    const result = await getTool("system_create").handler(
      createInput,
      baseContext(level),
    );
    const response = toolResponseSchema.parse(result);
    if (!("needsConfirmation" in response)) {
      return result;
    }
    return getTool("system_create").handler(response.args, baseContext(level));
  }

  async function runUpdate(
    input: Record<string, unknown>,
    level: ToolContext["userPermissionLevel"],
  ): Promise<unknown> {
    return getTool("system_update").handler(input, baseContext(level));
  }

  describe("system_create", () => {
    it("rejects a trusted user explicitly creating restricted content", async () => {
      const result = await runCreate(
        {
          entityType: "doc",
          title: "Restricted note",
          visibility: "restricted",
          content: "---\ntitle: Restricted note\n---\nBody",
        },
        "trusted",
      );
      const error = expectError(result);
      expect(error).toMatch(/visibility/i);
      expect(error).toMatch(/restricted/);
      expect(error).toMatch(/trusted/);
    });

    it("rejects a public user explicitly creating shared content", async () => {
      const result = await runCreate(
        {
          entityType: "doc",
          title: "Shared note",
          visibility: "shared",
          content: "---\ntitle: Shared note\n---\nBody",
        },
        "public",
      );
      const error = expectError(result);
      expect(error).toMatch(/visibility/i);
      expect(error).toMatch(/shared/);
    });

    it("allows a trusted user explicitly creating shared content", async () => {
      const result = await runCreate(
        {
          entityType: "doc",
          title: "Shared note",
          visibility: "shared",
          content: "---\ntitle: Shared note\n---\nBody",
        },
        "trusted",
      );
      const data = expectSuccess(result, createDataSchema);
      expect(data.status).toBe("created");
      expect(services.getEntities().get(data.entityId ?? "")?.visibility).toBe(
        "shared",
      );
    });

    it("allows an admin user explicitly creating restricted content", async () => {
      const result = await runCreate(
        {
          entityType: "doc",
          title: "Restricted note",
          visibility: "restricted",
          content: "---\ntitle: Restricted note\n---\nBody",
        },
        "admin",
      );
      const data = expectSuccess(result, createDataSchema);
      expect(data.status).toBe("created");
      expect(services.getEntities().get(data.entityId ?? "")?.visibility).toBe(
        "restricted",
      );
    });

    it("retains legacy visibility inference from source frontmatter", async () => {
      const result = await runCreate(
        {
          entityType: "doc",
          title: "Legacy Shared Note",
          document:
            "---\ntitle: Legacy Shared Note\nvisibility: shared\n---\nBody",
        },
        "trusted",
      );
      const data = expectSuccess(result, createDataSchema);
      expect(services.getEntities().get(data.entityId ?? "")?.visibility).toBe(
        "shared",
      );
    });

    it("rejects conflicting explicit and frontmatter visibility", async () => {
      const result = await runCreate(
        {
          entityType: "doc",
          title: "Conflicted note",
          visibility: "shared",
          document:
            "---\ntitle: Conflicted note\nvisibility: restricted\n---\nBody",
        },
        "admin",
      );
      const error = expectError(result);
      expect(error).toContain("Conflicting entity visibility");
      expect(error).toContain('requested "shared"');
      expect(error).toContain('declares "restricted"');
    });

    it("allows a public user creating content with default public visibility", async () => {
      const result = await runCreate(
        {
          entityType: "doc",
          title: "Public note",
          content: "---\ntitle: Public note\n---\nBody",
        },
        "public",
      );
      const data = expectSuccess(result, createDataSchema);
      expect(data.status).toBe("created");
      expect(services.getEntities().get(data.entityId ?? "")?.visibility).toBe(
        "public",
      );
    });
  });

  describe("system_update via fields", () => {
    it("rejects a trusted user upgrading visibility to restricted", async () => {
      const confirm = expectConfirmation(
        await runUpdate(
          {
            entityType: "doc",
            id: "doc-shared",
            operation: { fields: { visibility: "restricted" } },
          },
          "trusted",
        ),
      );
      const result = await runUpdate(confirm.args, "trusted");
      const error = expectError(result);
      expect(error).toMatch(/visibility/i);
      expect(error).toMatch(/restricted/);
    });

    it("rejects a public user upgrading visibility to shared", async () => {
      const confirm = expectConfirmation(
        await runUpdate(
          {
            entityType: "doc",
            id: "doc-public",
            operation: { fields: { visibility: "shared" } },
          },
          "public",
        ),
      );
      const result = await runUpdate(confirm.args, "public");
      const error = expectError(result);
      expect(error).toMatch(/visibility/i);
      expect(error).toMatch(/shared/);
    });

    it("allows a trusted user setting visibility to shared", async () => {
      const confirm = expectConfirmation(
        await runUpdate(
          {
            entityType: "doc",
            id: "doc-shared",
            operation: {
              fields: { visibility: "shared", title: "Shared updated" },
            },
          },
          "trusted",
        ),
      );
      const result = await runUpdate(confirm.args, "trusted");
      const data = expectSuccess(result, z.object({ updated: z.string() }));
      expect(data.updated).toBe("doc-shared");
    });

    it("allows an admin user setting visibility to restricted", async () => {
      const confirm = expectConfirmation(
        await runUpdate(
          {
            entityType: "doc",
            id: "doc-shared",
            operation: { fields: { visibility: "restricted" } },
          },
          "admin",
        ),
      );
      const result = await runUpdate(confirm.args, "admin");
      const data = expectSuccess(result, z.object({ updated: z.string() }));
      expect(data.updated).toBe("doc-shared");
    });

    it("allows updating non-visibility fields without touching visibility", async () => {
      const confirm = expectConfirmation(
        await runUpdate(
          {
            entityType: "doc",
            id: "doc-public",
            operation: { fields: { title: "renamed" } },
          },
          "public",
        ),
      );
      const result = await runUpdate(confirm.args, "public");
      const data = expectSuccess(result, z.object({ updated: z.string() }));
      expect(data.updated).toBe("doc-public");
    });
  });

  describe("system_update via content replacement", () => {
    it("rejects a trusted user replacing content with frontmatter visibility: restricted", async () => {
      const confirm = expectConfirmation(
        await runUpdate(
          {
            entityType: "doc",
            id: "doc-shared",
            operation: {
              document:
                "---\ntitle: Promoted\nvisibility: restricted\n---\nNew body",
            },
          },
          "trusted",
        ),
      );
      const result = await runUpdate(confirm.args, "trusted");
      const error = expectError(result);
      expect(error).toMatch(/visibility/i);
      expect(error).toMatch(/restricted/);
    });

    // Content replacement must not double as a demotion. Export never writes
    // `visibility: public`, so hand-edited or regenerated content routinely
    // arrives without the key — treating that as "make it public" would
    // silently publish restricted entities.
    it("preserves existing restricted visibility when replacing content without visibility frontmatter", async () => {
      const confirm = expectConfirmation(
        await runUpdate(
          {
            entityType: "doc",
            id: "doc-restricted",
            operation: {
              document: "---\ntitle: Edited\n---\nNew body",
            },
          },
          "admin",
        ),
      );
      const result = await runUpdate(confirm.args, "admin");

      expectSuccess(result, z.object({ updated: z.string() }));
      expect(services.getEntities().get("doc-restricted")?.visibility).toBe(
        "restricted",
      );
    });

    it("still allows an explicit visibility: public to demote an entity", async () => {
      const confirm = expectConfirmation(
        await runUpdate(
          {
            entityType: "doc",
            id: "doc-restricted",
            operation: {
              document: "---\ntitle: Edited\nvisibility: public\n---\nNew body",
            },
          },
          "admin",
        ),
      );
      const result = await runUpdate(confirm.args, "admin");

      expectSuccess(result, z.object({ updated: z.string() }));
      expect(services.getEntities().get("doc-restricted")?.visibility).toBe(
        "public",
      );
    });

    it("allows replacing content that keeps the visibility within the caller's writable scope", async () => {
      const confirm = expectConfirmation(
        await runUpdate(
          {
            entityType: "doc",
            id: "doc-shared",
            operation: {
              document:
                "---\ntitle: Demoted\nvisibility: public\n---\nNew body",
            },
          },
          "trusted",
        ),
      );
      const result = await runUpdate(confirm.args, "trusted");
      const data = expectSuccess(result, z.object({ updated: z.string() }));
      expect(data.updated).toBe("doc-shared");
    });
  });

  describe("in a shared place, for an admin", () => {
    const inTeamChannel: ToolContext = {
      ...baseContext("trusted"),
      actorPermissionLevel: "admin",
    };

    it("finds nothing above the place, in the words it uses for nothing", async () => {
      const update = (id: string): Promise<unknown> =>
        getTool("system_update").handler(
          { entityType: "doc", id, operation: { fields: { title: "New" } } },
          inTeamChannel,
        );
      const remove = (id: string): Promise<unknown> =>
        getTool("system_delete").handler(
          { entityType: "doc", id },
          inTeamChannel,
        );
      const read = (id: string): Promise<unknown> =>
        getTool("system_get").handler({ entityType: "doc", id }, inTeamChannel);
      for (const call of [update, remove, read]) {
        const hidden = expectError(await call("doc-restricted"));
        const absent = expectError(await call("doc-absent"));
        expect(hidden.replaceAll("doc-restricted", "ID")).toBe(
          absent.replaceAll("doc-absent", "ID"),
        );
        expect(hidden).toContain("not found");
        expect(hidden).toContain("offer to do it privately instead");
      }
    });

    it("offers no private answer to someone who would find no more there", async () => {
      const absent = await getTool("system_update").handler(
        {
          entityType: "doc",
          id: "doc-absent",
          operation: { fields: { title: "New" } },
        },
        { ...baseContext("trusted"), actorPermissionLevel: "trusted" },
      );
      expect(expectError(absent)).toBe("Entity not found: doc/doc-absent");
    });

    it("still lets them do what only an admin may, to what the place shows", async () => {
      expectConfirmation(
        await getTool("system_delete").handler(
          { entityType: "doc", id: "doc-shared" },
          inTeamChannel,
        ),
      );
      const asked = expectConfirmation(
        await getTool("system_update").handler(
          {
            entityType: "doc",
            id: "doc-shared",
            operation: { fields: { visibility: "restricted" } },
          },
          inTeamChannel,
        ),
      );
      const done = await getTool("system_update").handler(
        asked.args,
        inTeamChannel,
      );
      expectSuccess(done, z.object({ updated: z.string() }));
      expect(services.getEntities().get("doc-shared")?.visibility).toBe(
        "restricted",
      );
    });

    it("does not let the place lend anyone a right they lack", async () => {
      const result = await getTool("system_create").handler(
        {
          entityType: "doc",
          title: "Team note",
          visibility: "shared",
          source: { kind: "text", content: "Body" },
        },
        { ...baseContext("public"), actorPermissionLevel: "public" },
      );
      expect(expectError(result)).toMatch(/visibility/i);
    });
  });
});
