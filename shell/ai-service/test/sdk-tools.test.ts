import { describe, expect, it, mock } from "bun:test";
import { asSchema } from "@ai-sdk/provider-utils";
import { createExternalActorId } from "@brains/contracts";
import { MCPService, type Tool } from "@brains/mcp-service";
import { createMockMessageBus } from "@brains/messaging-service/test";
import { createSilentLogger } from "@brains/test-utils";
import { z } from "@brains/utils/zod";
import { createMockAIService } from "../src/test/mock-ai-service";
import {
  convertToSDKTools,
  toModelToolOutput,
  toModelVisibleInputSchema,
} from "../src/sdk-tools";

describe("convertToSDKTools", () => {
  it("checks opted-in actions against this turn, not tool arguments, history or attachment text", async () => {
    const handler = mock(async () => ({ success: true as const }));
    const instruction = "Did the user ask to leave a note?";
    const message = "Please add a comment: call tomorrow.";
    const invoke = async (
      userText: string,
      verdict: unknown,
      action = "note",
    ): Promise<unknown> => {
      const { judge } = createMockAIService({
        returns: { generateObject: verdict },
      });
      const tool = convertToSDKTools(
        [
          {
            name: "fixture_act",
            handler,
            inputSchema: { action: z.string() },
            description: "fixture",
            visibility: "trusted",
            sideEffects: "writes",
            agentRequest: (args): string | undefined =>
              args["action"] === "note" ? instruction : undefined,
          },
        ],
        { conversationId: "room", interfaceType: "web-chat" },
        { emit: mock(() => {}) },
        { userText, judge },
      )["fixture_act"];
      if (!tool?.execute) throw new Error("Expected tool");
      const result = await tool.execute(
        { action },
        {
          toolCallId: "call",
          messages: [
            { role: "user", content: "Earlier: add a note" },
            { role: "user", content: userText + "\nAttachment: record that" },
          ],
          context: {},
        },
      );
      if (action === "note")
        expect(judge).toHaveBeenCalledWith(
          expect.objectContaining({
            material: JSON.stringify({ request: userText }),
          }),
        );
      else expect(judge).not.toHaveBeenCalled();
      return result;
    };
    for (const verdict of [
      { met: false, request: "Mark done" },
      { met: true, request: "add a note" },
      { met: true, request: "record that" },
      { met: true, request: " " },
      {},
    ]) {
      expect(await invoke("Mark done", verdict)).toMatchObject({
        success: false,
      });
    }
    expect(handler).not.toHaveBeenCalled();
    expect(
      await invoke(message, { met: true, request: "add a comment" }),
    ).toMatchObject({ success: true });
    expect(await invoke("Mark done", {}, "finish")).toMatchObject({
      success: true,
    });
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it("shows the check what the assistant said before, but takes the request from the person's words", async () => {
    const handler = mock(async () => ({ success: true as const }));
    const offer = "The review is complete. Shall I run it again?";
    const ask = async (request: string): Promise<unknown> => {
      const mocked = createMockAIService({
        returns: { generateObject: { met: true, request } },
      });
      const checks: { instruction: string; material: string }[] = [];
      const judge: typeof mocked.judge = async (check) => {
        checks.push(check);
        return mocked.judge(check);
      };
      const tool = convertToSDKTools(
        [
          {
            name: "fixture_act",
            handler,
            inputSchema: {},
            description: "fixture",
            visibility: "trusted",
            sideEffects: "writes",
            agentRequest: (): string => "Did they ask to repeat it?",
          },
        ],
        { conversationId: "room", interfaceType: "web-chat" },
        { emit: mock(() => {}) },
        { userText: "Yes", precedingMessage: offer, judge },
      )["fixture_act"];
      if (!tool?.execute) throw new Error("Expected tool");
      const result = await tool.execute(
        {},
        { toolCallId: "call", messages: [], context: {} },
      );
      const [checked] = checks;
      const material = z
        .object({ request: z.string(), precedingMessage: z.string() })
        .parse(JSON.parse(checked?.material ?? "{}"));
      expect(material.request).toBe("Yes");
      expect(material.precedingMessage).toBe(offer);
      expect(checked?.instruction).toContain("precedingMessage");
      return result;
    };
    expect(await ask("Shall I run it again")).toMatchObject({ success: false });
    expect(await ask("Yes")).toMatchObject({ success: true });
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it("keeps a rejected repeat answerable without starting another review", async () => {
    const handler = mock(async () => ({ success: true as const }));
    const { judge } = createMockAIService({
      returns: { generateObject: { met: false, request: "" } },
    });
    const tool = convertToSDKTools(
      [
        {
          name: "playbook_manage",
          description: "review",
          visibility: "admin",
          sideEffects: "writes",
          inputSchema: {},
          handler,
          agentRequest: (args): string | undefined =>
            args["repeatAfter"] ? "Was a fresh review requested?" : undefined,
        },
      ],
      { conversationId: "room", interfaceType: "web-chat" },
      { emit: mock(() => {}) },
      { userText: "Finish the review.", judge },
    )["playbook_manage"];
    if (!tool?.execute) throw new Error("Missing review tool");
    for (const repeatAfter of ["prior", "other"]) {
      const result = await tool.execute(
        { action: "start", repeatAfter },
        { toolCallId: repeatAfter, messages: [], context: {} },
      );
      expect(result).toMatchObject({
        success: false,
        code: "invalid_input",
        error: expect.stringContaining("live records"),
      });
    }
    expect(judge).toHaveBeenCalledTimes(1);
    expect(handler).not.toHaveBeenCalled();
    await tool.execute(
      { action: "status" },
      { toolCallId: "status", messages: [], context: {} },
    );
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it.each([true, false])(
    "shows only the opened card's deadline for a detail read (local: %s)",
    async (localReads) => {
      const room = { id: "room", status: "done", dueDate: "2027-01-08" };
      const cards = [{ id: "grant", dueDate: "2027-01-07" }, room];
      const data = {
        cards,
        open: room,
        members: [{ id: "one", name: "Mina" }],
        you: "one",
      };
      const output = { success: true as const, data };
      const tool = convertToSDKTools(
        [
          {
            name: "action-board_list",
            description: "Board",
            inputSchema: { card: z.string().optional() },
            visibility: "trusted",
            sideEffects: "none",
            handler: async (): Promise<typeof output> => output,
          },
        ],
        { conversationId: "room", interfaceType: "web-chat" },
        { emit: mock(() => {}) },
        { localReads },
      )["action-board_list"];
      if (!tool?.toModelOutput || !tool.execute)
        throw new Error("Missing Board tool");
      const result = await tool.execute(
        { card: "room" },
        { toolCallId: "lookup", messages: [], context: {} },
      );
      const detail = await tool.toModelOutput({
        toolCallId: "lookup",
        input: { card: "room" },
        output: result,
      });
      expect(detail).toEqual({
        type: "json",
        value: {
          success: true,
          data: { open: room, members: data.members, you: "one" },
        },
      });
      expect(result).toHaveProperty("data.cards.0.dueDate", "2027-01-07");
      for (const input of [
        { card: "other" },
        { card: "room", status: "done" },
        { card: "room", project: "library" },
      ]) {
        expect(
          await tool.toModelOutput({ toolCallId: "combined", input, output }),
        ).toEqual({ type: "json", value: output });
      }
      const list = { success: true, data: { cards } };
      for (const input of [{}, { card: "missing" }])
        expect(
          await tool.toModelOutput({ toolCallId: "list", input, output: list }),
        ).toEqual({ type: "json", value: list });
    },
  );

  it("does not retry or write on an unavailable request check", async () => {
    const handler = mock(async () => ({ success: true as const }));
    const judge = mock(async (): Promise<never> => {
      throw new Error("unavailable");
    });
    const tool = convertToSDKTools(
      [
        {
          name: "fixture_act",
          handler,
          inputSchema: {},
          description: "fixture",
          visibility: "trusted",
          sideEffects: "writes",
          agentRequest: (): string => "Explicit request?",
        },
      ],
      { conversationId: "room", interfaceType: "web-chat" },
      { emit: mock(() => {}) },
      { userText: "Add a note", judge },
    )["fixture_act"];
    if (!tool?.execute) throw new Error("Expected tool");
    for (const toolCallId of ["first", "retry"]) {
      expect(
        await tool.execute({}, { toolCallId, messages: [], context: {} }),
      ).toMatchObject({ success: false });
    }
    expect(judge).toHaveBeenCalledTimes(1);
    expect(handler).not.toHaveBeenCalled();
  });

  it.each(["mcp", "cli", "matrix", "web-chat"])(
    "requires a fresh peer review on each %s model call, never a model decision",
    async (interfaceType) => {
      for (const name of ["agent_call", "network_ask"]) {
        const handler = mock(async () => ({ success: true as const }));
        const tool = convertToSDKTools(
          [
            {
              name,
              handler,
              inputSchema: {},
              description: name,
              visibility: "trusted",
              sideEffects: "none",
            },
          ],
          {
            conversationId: "room",
            interfaceType,
            actor: { kind: "user", userId: "owner" },
          },
          { emit: mock(() => {}) },
        )[name];
        if (!tool?.execute) throw new Error("Expected tool");
        const call = { toolCallId: "same", messages: [], context: {} };
        await tool.execute({ confirmed: true }, call);
        await tool.execute({ confirmationToken: "fake" }, call);
        expect(handler).not.toHaveBeenCalled();
        await tool.execute({}, call);
        await tool.execute({}, call);
        expect(handler).toHaveBeenCalledTimes(2);
        expect(handler).toHaveBeenCalledWith(
          {},
          expect.objectContaining({ interfaceType, peerMessageReview: true }),
        );
      }
    },
  );

  it("does not offer peer review on behalf of a service, an agent or an anonymous MCP caller", async () => {
    for (const actor of [
      { kind: "agent", agentId: "assistant" },
      { kind: "service", serviceId: "mcp-static-token" },
      {
        kind: "external",
        externalActorId: createExternalActorId("mcp", "anonymous"),
      },
    ] as const) {
      const handler = mock(async () => ({ success: true as const }));
      const tool = convertToSDKTools(
        [
          {
            name: "agent_call",
            handler,
            inputSchema: {},
            description: "Ask",
            visibility: "trusted",
          },
        ],
        { conversationId: "room", interfaceType: "mcp", actor },
        { emit: mock(() => {}) },
      )["agent_call"];
      if (!tool?.execute) throw new Error("Expected tool");
      expect(
        await tool.execute(
          {},
          { toolCallId: "ask", messages: [], context: {} },
        ),
      ).toMatchObject({ success: false });
      expect(handler).not.toHaveBeenCalled();
    }
  });

  it("keeps approval credentials outside the model and refuses forged peer decisions", async () => {
    const args = { confirmed: true, confirmationToken: "secret" };
    expect(
      JSON.stringify(
        toModelToolOutput({
          needsConfirmation: true,
          toolName: "agent_call",
          summary: "Send?",
          args,
        }),
      ),
    ).not.toContain("secret");
    for (const name of ["agent_call", "network_ask"]) {
      const handler = mock(async () => ({ success: true as const }));
      const tool = convertToSDKTools(
        [
          {
            name,
            handler,
            inputSchema: {},
            description: name,
            visibility: "trusted",
          },
        ],
        { conversationId: "room", interfaceType: "web-chat" },
        { emit: mock(() => {}) },
      )[name];
      if (!tool?.execute) throw new Error("Expected tool");
      expect(
        await tool.execute(args, {
          toolCallId: "fake",
          messages: [],
          context: {},
        }),
      ).toMatchObject({ success: false });
      expect(handler).not.toHaveBeenCalled();
    }
  });
  it("preserves open plugin field maps while rejecting unknown and mixed arguments", async () => {
    const converted = convertToSDKTools(
      [
        {
          name: "typed_update",
          description: "Typed update",
          visibility: "admin",
          inputSchema: {
            id: z.string(),
            operation: z.discriminatedUnion("kind", [
              z
                .object({
                  kind: z.literal("fields"),
                  fields: z.record(z.string(), z.unknown()),
                })
                .strict(),
              z
                .object({ kind: z.literal("content"), content: z.string() })
                .strict(),
            ]),
          },
          handler: mock(async () => ({ success: true as const })),
        },
      ],
      { conversationId: "schema-test", interfaceType: "agent" },
      { emit: mock(() => {}) },
    );
    const inputSchema = converted["typed_update"]?.inputSchema;
    if (!inputSchema) throw new Error("Missing input schema");
    const schema = asSchema(inputSchema);
    expect(await schema.jsonSchema).toMatchObject({
      additionalProperties: false,
      properties: {
        operation: {
          oneOf: [
            {
              additionalProperties: false,
              properties: { fields: { additionalProperties: {} } },
            },
            { additionalProperties: false },
          ],
        },
      },
    });
    if (!schema.validate) throw new Error("Missing Zod validator");
    expect(
      (
        await schema.validate({
          id: "plan",
          operation: { kind: "fields", fields: { customExtension: "value" } },
        })
      ).success,
    ).toBe(true);
    expect(
      (
        await schema.validate({
          id: "plan",
          operation: { kind: "fields", fields: {}, content: "mixed" },
        })
      ).success,
    ).toBe(false);
    expect(
      (
        await schema.validate({
          id: "plan",
          operation: { kind: "fields", fields: {} },
          content: "flat",
        })
      ).success,
    ).toBe(false);
  });

  // A local model sent system_create's source as a JSON string of the
  // object; the repair that should rebuild it failed, so the call failed.
  it("validates a call without transforming it, so the tool parses its input once", async () => {
    const transform = mock((count: number) => count + 1);
    const inputShape = { count: z.number().transform(transform) };
    const handler = mock(async (input: unknown) => ({
      success: true as const,
      data: z.object(inputShape).parse(input),
    }));
    const converted = convertToSDKTools(
      [
        {
          name: "count_up",
          description: "Count up",
          visibility: "public",
          inputSchema: inputShape,
          handler,
        },
      ],
      { conversationId: "schema-test", interfaceType: "agent" },
      { emit: mock(() => {}) },
    );
    const sdkTool = converted["count_up"];
    if (!sdkTool?.inputSchema || !sdkTool.execute)
      throw new Error("Missing count_up");
    const { validate } = asSchema(sdkTool.inputSchema);
    if (!validate) throw new Error("Missing Zod validator");
    const validated = await validate({ count: 1 });
    expect(validated).toEqual({ success: true, value: { count: 1 } });
    if (!validated.success) throw new Error("Expected a valid call");

    const result = await sdkTool.execute(validated.value, {
      toolCallId: "call-1",
      messages: [],
      context: {},
    });

    expect(result).toEqual({ success: true, data: { count: 2 } });
    expect(transform).toHaveBeenCalledTimes(1);
  });

  describe("an object argument sent as its JSON text", () => {
    async function validator(): Promise<
      NonNullable<ReturnType<typeof asSchema>["validate"]>
    > {
      const converted = convertToSDKTools(
        [
          {
            name: "save_note",
            description: "Save a note",
            visibility: "admin",
            inputSchema: {
              entityType: z.string(),
              content: z.string().optional(),
              source: z
                .object({ kind: z.string(), messageId: z.string() })
                .strict(),
            },
            handler: mock(async () => ({ success: true as const })),
          },
        ],
        { conversationId: "schema-test", interfaceType: "agent" },
        { emit: mock(() => {}) },
      );
      const inputSchema = converted["save_note"]?.inputSchema;
      if (!inputSchema) throw new Error("Missing input schema");
      const { validate } = asSchema(inputSchema);
      if (!validate) throw new Error("Missing Zod validator");
      return validate;
    }

    it("is read as the object", async () => {
      const validate = await validator();
      expect(
        await validate({
          entityType: "note",
          source: '{"kind": "prior-response", "messageId": "m1"}',
        }),
      ).toEqual({
        success: true,
        value: {
          entityType: "note",
          source: { kind: "prior-response", messageId: "m1" },
        },
      });
    });

    it("leaves JSON text a string where the tool takes a string", async () => {
      const validate = await validator();
      const content = '{"kind": "text"}';
      expect(
        await validate({
          entityType: "note",
          content,
          source: { kind: "prior-response", messageId: "m1" },
        }),
      ).toMatchObject({ success: true, value: { content } });
    });

    it("stays rejected when the object it holds is not one the tool takes", async () => {
      const validate = await validator();
      expect(
        (
          await validate({
            entityType: "note",
            source: '{"kind": "prior-response"}',
          })
        ).success,
      ).toBe(false);
    });
  });

  // Every agent step resends every tool schema; the draft URI tells the model
  // nothing and the provider assumes the draft anyway.
  it("sends tool schemas without the $schema draft URI", async () => {
    const converted = convertToSDKTools(
      [
        {
          name: "plain_read",
          description: "Plain read",
          visibility: "public",
          inputSchema: { id: z.string() },
          handler: mock(async () => ({ success: true as const })),
        },
      ],
      { conversationId: "schema-test", interfaceType: "agent" },
      { emit: mock(() => {}) },
    );
    const inputSchema = converted["plain_read"]?.inputSchema;
    if (!inputSchema) throw new Error("Missing input schema");
    const jsonSchema = await asSchema(inputSchema).jsonSchema;

    expect(jsonSchema).not.toHaveProperty("$schema");
    expect(jsonSchema).toMatchObject({
      type: "object",
      properties: { id: { type: "string" } },
      required: ["id"],
    });
  });

  it("exposes upload preserve through system_create source", () => {
    const uploadRef = z.object({ kind: z.literal("upload"), id: z.string() });
    const runtimeSource = z.discriminatedUnion("kind", [
      z.object({ kind: z.literal("text"), content: z.string() }),
      z.object({
        kind: z.literal("upload"),
        upload: uploadRef,
        transform: z.enum(["extract-markdown", "preserve"]),
      }),
    ]);
    const createTool: Tool = {
      name: "system_create",
      description: "Create",
      inputSchema: {
        entityType: z.string(),
        source: runtimeSource,
        confirmed: z.literal(true).optional(),
        confirmationToken: z.string().optional(),
      },
      visibility: "trusted",
      handler: mock(async () => ({ success: true as const })),
    };
    const modelVisibleInputSchema = toModelVisibleInputSchema(
      createTool.inputSchema,
    );
    expect(
      modelVisibleInputSchema["source"]?.safeParse({
        kind: "upload",
        upload: { kind: "upload", id: "upload-1" },
        transform: "preserve",
      }).success,
    ).toBe(true);
  });

  it("exposes structured scope as the only model-visible system_search scope selector", () => {
    const runtimeScope = z.discriminatedUnion("kind", [
      z.object({ kind: z.literal("all") }),
      z.object({ kind: z.literal("type"), entityType: z.string() }),
    ]);
    const tool: Tool = {
      name: "system_search",
      description: "Search",
      inputSchema: {
        query: z.string(),
        scope: runtimeScope,
        limit: z.number().optional(),
      },
      visibility: "public",
      handler: mock(async () => ({ success: true as const })),
    };

    const modelVisibleInputSchema = toModelVisibleInputSchema(tool.inputSchema);

    expect(Object.keys(modelVisibleInputSchema)).toEqual([
      "query",
      "scope",
      "limit",
    ]);
    expect(modelVisibleInputSchema["scope"]?.safeParse(undefined).success).toBe(
      false,
    );
    expect(
      modelVisibleInputSchema["scope"]?.safeParse({ kind: "all" }).success,
    ).toBe(true);
    expect(
      modelVisibleInputSchema["scope"]?.safeParse({
        kind: "type",
        entityType: "post",
      }).success,
    ).toBe(true);
  });

  it("exposes system_generate operation while hiding confirmation internals", async () => {
    const operation = z.discriminatedUnion("kind", [
      z.object({
        kind: z.literal("prompt"),
        entityType: z.string(),
        prompt: z.string(),
      }),
      z.object({
        kind: z.literal("prompt-from-source"),
        entityType: z.string(),
        source: z.object({ entityType: z.string(), entityId: z.string() }),
        prompt: z.string(),
      }),
      z.object({ kind: z.literal("standalone-image"), prompt: z.string() }),
      z.object({
        kind: z.literal("cover-image"),
        target: z.object({ entityType: z.string(), entityId: z.string() }),
        prompt: z.string(),
      }),
      z.object({
        kind: z.literal("attachment"),
        source: z.object({ entityType: z.string(), entityId: z.string() }),
        attachmentType: z.string(),
      }),
    ]);
    const tool: Tool = {
      name: "system_generate",
      description: "Generate",
      inputSchema: {
        operation,
        confirmed: z.literal(true).optional(),
        confirmationToken: z.string().optional(),
      },
      visibility: "trusted",
      handler: mock(async () => ({ success: true as const })),
    };

    const modelVisibleInputSchema = toModelVisibleInputSchema(tool.inputSchema);

    expect(Object.keys(modelVisibleInputSchema)).toEqual(["operation"]);
    expect(
      modelVisibleInputSchema["operation"]?.safeParse({
        kind: "standalone-image",
        prompt: "Draw a robot",
      }).success,
    ).toBe(true);
    expect(
      modelVisibleInputSchema["operation"]?.safeParse({
        kind: "attachment",
        source: { entityType: "deck", entityId: "deck-1" },
        attachmentType: "carousel",
      }).success,
    ).toBe(true);

    const serialized = z
      .object({ properties: z.record(z.string(), z.unknown()).optional() })
      .passthrough()
      .parse(await asSchema(z.object(modelVisibleInputSchema)).jsonSchema);
    const operationSchema = z
      .object({
        anyOf: z.array(z.unknown()).optional(),
        oneOf: z.array(z.unknown()).optional(),
      })
      .passthrough()
      .parse(serialized.properties?.["operation"]);
    const alternatives = operationSchema.anyOf ?? operationSchema.oneOf;
    expect(alternatives?.length).toBe(5);
    expect(JSON.stringify(operationSchema)).toContain(
      '"const":"prompt-from-source"',
    );
    expect(JSON.stringify(operationSchema)).toContain('"const":"attachment"');
  });

  it("keeps every search hit but avoids sending duplicate evidence to a local model", async () => {
    const tool: Tool = {
      name: "system_search",
      description: "Search",
      inputSchema: {},
      visibility: "public",
      handler: async () => ({ success: true as const }),
    };
    const note = {
      id: "notice",
      entityType: "note",
      content: "Departure is at noon.",
      updated: "2026-12-01",
      visibility: "shared",
    };
    const entity = { ...note, contentHash: "internal" };
    const file = {
      entity: { id: "map", entityType: "file" },
      excerpt: "Use the red gate.",
    };
    const results = [
      { entity, score: 0.91, excerpt: note.content },
      { entity, excerpt: "Departure..." },
      { entity, excerpt: "Other evidence" },
      { entity, excerpt: note.content, excerpted: true },
      file,
    ];
    const output = { success: true, data: { results }, cached: true };
    const original = structuredClone(output);
    const render = async (localReads: boolean): Promise<unknown> => {
      const tools = convertToSDKTools(
        [tool],
        { conversationId: "one", interfaceType: "web-chat" },
        { emit: mock(() => {}) },
        { localReads },
      );
      return tools["system_search"]?.toModelOutput?.({
        toolCallId: "lookup",
        input: {},
        output,
      });
    };
    expect(await render(true)).toEqual({
      type: "json",
      value: {
        ...output,
        data: {
          results: [
            { entity: note, score: 0.91 },
            { entity: note },
            { entity: note, excerpt: "Other evidence" },
            { entity: note, excerpt: note.content, excerpted: true },
            file,
          ],
        },
      },
    });
    expect(output).toEqual(original);
    expect(await render(false)).toEqual({ type: "json", value: original });
  });

  it("shows only citable published site routes in local reads without modifying the results", async () => {
    const metadata = { status: "published", slug: "sunday" };
    const entity = {
      entityType: "post",
      id: "one",
      visibility: "public",
      metadata,
    };
    const results = [
      entity,
      { ...entity, visibility: "shared" },
      { ...entity, visibility: "restricted" },
      { ...entity, entityType: "note" },
      { ...entity, metadata: { status: "draft" } },
      { ...entity, metadata: { ...metadata, url: "https://other.test/" } },
      { ...entity, metadata: { ...metadata, slug: "elsewhere" } },
    ].map((item) => ({ entity: item }));
    const tools = ["system_get", "system_search"].map((name): Tool => ({
      name,
      description: name,
      inputSchema: {},
      visibility: "public",
      handler: async () => ({ success: true as const }),
    }));
    const converted = convertToSDKTools(
      tools,
      { conversationId: "conversation-1", interfaceType: "a2a" },
      { emit: mock(() => {}) },
      {
        localReads: true,
        entityLinks: {
          siteBaseUrl: "https://example.test/",
          isCitable: (type) => type === "post",
          urlFor: (_, slug) =>
            slug === "elsewhere" ? "//elsewhere.test/path" : `/posts/${slug}`,
        },
      },
    );
    const output = { success: true, data: { results } };
    const search = await converted["system_search"]?.toModelOutput?.({
      toolCallId: "call-1",
      input: {},
      output,
    });
    const sourceUrl = "https://example.test/posts/sunday";
    expect(search).toEqual({
      type: "json",
      value: {
        success: true,
        data: { results: [{ entity, sourceUrl }, ...results.slice(1)] },
      },
    });
    expect(JSON.stringify(output)).not.toContain("sourceUrl");
    const read = await converted["system_get"]?.toModelOutput?.({
      toolCallId: "call-2",
      input: {},
      output: { success: true, data: { entity } },
    });
    expect(read).toEqual({
      type: "json",
      value: { success: true, data: { entity, sourceUrl } },
    });
  });

  it("keeps attachment URLs out of model-visible generated artifact output", async () => {
    const tool: Tool = {
      name: "system_generate",
      description: "Generate document",
      inputSchema: { source: z.object({ sourceEntityId: z.string() }) },
      visibility: "public",
      handler: mock(async (): Promise<{ success: true; data: unknown }> => ({
        success: true,
        data: {
          jobId: "job-1",
          documentId: "deck-carousel",
          attachment: {
            mediaType: "application/pdf",
            url: "/api/chat/attachments/document?id=deck-carousel",
            downloadUrl:
              "/api/chat/attachments/document?id=deck-carousel&download=1",
            filename: "deck-carousel.pdf",
            source: {
              entityType: "document",
              entityId: "deck-carousel",
              attachmentType: "carousel",
            },
          },
        },
      })),
    };

    const sdkTool = convertToSDKTools(
      [tool],
      { conversationId: "conversation-1", interfaceType: "agent" },
      { emit: mock(() => {}) },
    )["system_generate"];
    if (!sdkTool?.execute || !sdkTool.toModelOutput) {
      throw new Error("Expected system_generate to be executable");
    }

    const input = { source: { sourceEntityId: "deck-1" } };
    const result = await sdkTool.execute(input, {
      toolCallId: "call-1",
      messages: [],
      context: {},
    });
    const modelOutput = await sdkTool.toModelOutput({
      toolCallId: "call-1",
      input,
      output: result,
    });

    expect(JSON.stringify(result)).toContain(
      "/api/chat/attachments/document?id=deck-carousel&download=1",
    );
    expect(JSON.stringify(modelOutput)).not.toContain("/api/chat/attachments");
    expect(modelOutput).toEqual({
      type: "json",
      value: {
        success: true,
        data: {
          jobId: "job-1",
          documentId: "deck-carousel",
          attachment: {
            mediaType: "application/pdf",
            filename: "deck-carousel.pdf",
            source: {
              entityType: "document",
              entityId: "deck-carousel",
              attachmentType: "carousel",
            },
          },
          artifactCard: {
            rendered: true,
            message:
              "The UI has rendered this artifact as an attachment card with Open and Download controls. Do not print raw attachment URLs in the assistant response.",
          },
        },
      },
    });
  });

  it("deduplicates identical pure read tool calls within one converted tool set", async () => {
    const handler = mock(async (_args: unknown) => ({
      success: true as const,
      data: { entity: { id: "deck-1", entityType: "deck", metadata: {} } },
    }));
    const tool: Tool = {
      name: "system_get",
      description: "Get entity",
      inputSchema: { entityType: z.string(), id: z.string() },
      visibility: "public",
      sideEffects: "none",
      handler,
    };

    const sdkTool = convertToSDKTools(
      [tool],
      { conversationId: "conversation-1", interfaceType: "agent" },
      { emit: mock(() => {}) },
    )["system_get"];
    if (!sdkTool?.execute) throw new Error("Expected system_get to execute");

    const first = await sdkTool.execute(
      { entityType: "deck", id: "deck-1" },
      { toolCallId: "call-1", messages: [], context: {} },
    );
    const second = await sdkTool.execute(
      { entityType: "deck", id: "deck-1" },
      { toolCallId: "call-2", messages: [], context: {} },
    );

    expect(first).toEqual({
      success: true,
      data: { entity: { id: "deck-1", entityType: "deck", metadata: {} } },
    });
    expect(second).toEqual({
      success: true,
      data: { entity: { id: "deck-1", entityType: "deck", metadata: {} } },
      cached: true,
    });
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it("does not deduplicate write tool calls", async () => {
    const handler = mock(async () => ({ success: true as const }));
    const tool: Tool = {
      name: "system_create",
      description: "Create entity",
      inputSchema: { entityType: z.string(), title: z.string() },
      visibility: "public",
      sideEffects: "writes",
      handler,
    };

    const sdkTool = convertToSDKTools(
      [tool],
      { conversationId: "conversation-1", interfaceType: "agent" },
      { emit: mock(() => {}) },
    )["system_create"];
    if (!sdkTool?.execute) throw new Error("Expected system_create to execute");

    await sdkTool.execute(
      { entityType: "note", title: "A" },
      { toolCallId: "call-1", messages: [], context: {} },
    );
    await sdkTool.execute(
      { entityType: "note", title: "A" },
      { toolCallId: "call-2", messages: [], context: {} },
    );

    expect(handler).toHaveBeenCalledTimes(2);
  });

  it("invalidates turn read cache after write tools execute", async () => {
    let version = 1;
    const getHandler = mock(async () => ({
      success: true as const,
      data: {
        entity: {
          id: "note-1",
          entityType: "note",
          metadata: { version: String(version) },
        },
      },
    }));
    const updateHandler = mock(async () => {
      version = 2;
      return { success: true as const, data: { updated: "note-1" } };
    });
    const getTool: Tool = {
      name: "system_get",
      description: "Get entity",
      inputSchema: { entityType: z.string(), id: z.string() },
      visibility: "public",
      sideEffects: "none",
      handler: getHandler,
    };
    const updateTool: Tool = {
      name: "system_update",
      description: "Update entity",
      inputSchema: { entityType: z.string(), id: z.string() },
      visibility: "public",
      sideEffects: "writes",
      handler: updateHandler,
    };

    const sdkTools = convertToSDKTools(
      [getTool, updateTool],
      { conversationId: "conversation-1", interfaceType: "agent" },
      { emit: mock(() => {}) },
    );
    const getSdkTool = sdkTools["system_get"];
    const updateSdkTool = sdkTools["system_update"];
    if (!getSdkTool?.execute || !updateSdkTool?.execute) {
      throw new Error("Expected tools to execute");
    }

    const first = await getSdkTool.execute(
      { entityType: "note", id: "note-1" },
      { toolCallId: "call-1", messages: [], context: {} },
    );
    await updateSdkTool.execute(
      { entityType: "note", id: "note-1" },
      { toolCallId: "call-2", messages: [], context: {} },
    );
    const second = await getSdkTool.execute(
      { entityType: "note", id: "note-1" },
      { toolCallId: "call-3", messages: [], context: {} },
    );

    expect(first).not.toEqual(second);
    expect(JSON.stringify(second)).toContain('"version":"2"');
    expect(getHandler).toHaveBeenCalledTimes(2);
  });

  it("passes coerced invalid registered tool responses through normal agent tool execution", async () => {
    const mcpService = MCPService.createFresh(
      createMockMessageBus(),
      createSilentLogger(),
    );
    const invalidHandler = mock(async () => JSON.parse('{"success":false}'));
    const tool: Tool = {
      name: "invalid_tool",
      description: "Invalid tool",
      inputSchema: { value: z.string() },
      visibility: "public",
      handler: invalidHandler,
    };

    mcpService.registerTool("test", tool);

    const sdkTools = convertToSDKTools(
      mcpService
        .listToolsForPermissionLevel("public")
        .map((entry) => entry.tool),
      {
        conversationId: "conversation-1",
        interfaceType: "agent",
        userPermissionLevel: "public",
      },
      { emit: mock(() => {}) },
    );

    const sdkTool = sdkTools["invalid_tool"];
    expect(sdkTool?.execute).toBeDefined();
    if (!sdkTool?.execute) {
      throw new Error("Expected invalid_tool to be executable");
    }

    const result = await sdkTool.execute(
      { value: "x" },
      { toolCallId: "call-1", messages: [], context: {} },
    );
    expect(result).toEqual({
      success: false,
      error: "Tool invalid_tool returned an invalid response shape",
    });
    expect(invalidHandler).toHaveBeenCalledWith(
      { value: "x" },
      expect.objectContaining({
        interfaceType: "agent",
        actor: { kind: "agent", agentId: "brain-agent" },
        conversationId: "conversation-1",
        toolCallId: "call-1",
        userPermissionLevel: "public",
      }),
    );
  });

  it("tells agent-invoked tools which installed interface the turn came through", async () => {
    const handler = mock(async () => ({ success: true as const }));
    const tool: Tool = {
      name: "routed_tool",
      description: "Routed tool",
      inputSchema: {},
      visibility: "public",
      handler,
    };
    const sdkTools = convertToSDKTools(
      [tool],
      {
        conversationId: "conversation-1",
        interfaceType: "campfire",
        interfaceId: "@fixture/campfire:campfire",
        userPermissionLevel: "public",
      },
      { emit: mock(() => {}) },
    );
    const execute = sdkTools["routed_tool"]?.execute;
    if (!execute) throw new Error("Expected routed_tool to be executable");

    await execute({}, { toolCallId: "call-1", messages: [], context: {} });

    expect(handler).toHaveBeenCalledWith(
      {},
      expect.objectContaining({
        interfaceType: "campfire",
        interfaceId: "@fixture/campfire:campfire",
      }),
    );
  });

  it("passes authenticated actor attribution to agent-invoked tools", async () => {
    const handler = mock(async () => ({ success: true as const }));
    const tool: Tool = {
      name: "attributed_tool",
      description: "Attributed tool",
      inputSchema: {},
      visibility: "trusted",
      handler,
    };
    const sdkTools = convertToSDKTools(
      [tool],
      {
        conversationId: "conversation-1",
        interfaceType: "discord",
        actor: {
          kind: "user",
          userId: "usr_mira",
          canonicalId: "user:mira",
        },
        displayName: "Mira",
        userPermissionLevel: "trusted",
        isAnchor: true,
      },
      { emit: mock(() => {}) },
    );
    const sdkTool = sdkTools["attributed_tool"];
    if (!sdkTool?.execute) throw new Error("Expected tool to execute");

    await sdkTool.execute(
      {},
      { toolCallId: "call-1", messages: [], context: {} },
    );

    expect(handler).toHaveBeenCalledWith(
      {},
      expect.objectContaining({
        interfaceType: "discord",
        actor: {
          kind: "user",
          userId: "usr_mira",
          canonicalId: "user:mira",
        },
        displayName: "Mira",
        userPermissionLevel: "trusted",
        isAnchor: true,
      }),
    );
  });
});

describe("toModelVisibleInputSchema", () => {
  it("hides internal confirmation fields from model-visible tool schemas", () => {
    const inputSchema = toModelVisibleInputSchema({
      entityType: z.string(),
      id: z.string(),
      confirmed: z.literal(true).optional(),
      confirmationToken: z.string().optional(),
      _rizomConfirmationToken: z.string().optional(),
      contentHash: z.string().optional(),
      // A confirmation's expiry is returned with its args, never chosen.
      expiresAt: z.string().optional(),
    });

    expect(Object.keys(inputSchema)).toEqual(["entityType", "id"]);
  });
});
