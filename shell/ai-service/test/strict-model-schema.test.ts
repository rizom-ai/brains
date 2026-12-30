import { describe, expect, it, mock } from "bun:test";
import { asSchema } from "@ai-sdk/provider-utils";
import type { Tool } from "@brains/mcp-service";
import { z } from "@brains/utils/zod";
import { inlineToolDefinitions } from "../src/inline-tool-definitions";
import { convertToSDKTools, toSDKInputSchema } from "../src/sdk-tools";
import {
  dropModelNulls,
  toStrictModelSchema,
} from "../src/strict-model-schema";

function jsonOf(schema: z.ZodType): Record<string, unknown> {
  const { $schema: _draft, ...json }: Record<string, unknown> = z.toJSONSchema(
    schema,
    { target: "draft-7", io: "input" },
  );
  return json;
}

describe("a tool's strict model schema", () => {
  it("lists every property, an optional one accepting null, and closes the object", () => {
    expect(
      toStrictModelSchema(
        jsonOf(z.object({ title: z.string(), id: z.string().optional() })),
      ),
    ).toEqual({
      type: "object",
      properties: {
        title: { type: "string" },
        id: { anyOf: [{ type: "string" }, { type: "null" }] },
      },
      required: ["title", "id"],
      additionalProperties: false,
    });
  });

  it("omits editor annotations only at schema positions in strict prompts", async () => {
    const annotations = {
      studioColumn: 1,
      studioWidget: "text",
      translationKey: "title",
      translatable: true,
    };
    const shape = {
      rows: z.array(
        z.strictObject({
          translationKey: z.string().min(2).meta(annotations),
        }),
      ),
      settings: z.strictObject({ translatable: z.boolean() }).default({
        translatable: true,
      }),
    };
    const { inputSchema, strict } = toSDKInputSchema(shape, true);
    expect(strict).toBe(true);
    const path = "properties.rows.items.properties.translationKey";
    const constraints = { type: "string", minLength: 2 };
    expect(inputSchema.jsonSchema).toHaveProperty(path, constraints);
    expect(
      toSDKInputSchema(shape, false).inputSchema.jsonSchema,
    ).toHaveProperty(path, { ...constraints, ...annotations });
    expect(JSON.stringify(inputSchema.jsonSchema)).toContain(
      '"default":{"translatable":true}',
    );
    expect(
      (
        await inputSchema.validate?.({
          rows: [{ translationKey: "a" }],
          settings: null,
        })
      )?.success,
    ).toBe(false);
  });

  it("keeps a field that already accepts null as it is", () => {
    expect(
      toStrictModelSchema(
        jsonOf(z.object({ note: z.string().nullable().optional() })),
      ),
    ).toEqual({
      type: "object",
      properties: { note: { anyOf: [{ type: "string" }, { type: "null" }] } },
      required: ["note"],
      additionalProperties: false,
    });
  });

  it("writes a discriminated union's branches as anyOf, each closed", () => {
    expect(
      toStrictModelSchema(
        jsonOf(
          z.object({
            scope: z.discriminatedUnion("kind", [
              z.object({ kind: z.literal("all") }),
              z.object({ kind: z.literal("type"), entityType: z.string() }),
            ]),
          }),
        ),
      ),
    ).toEqual({
      type: "object",
      properties: {
        scope: {
          anyOf: [
            {
              type: "object",
              properties: { kind: { type: "string", const: "all" } },
              required: ["kind"],
              additionalProperties: false,
            },
            {
              type: "object",
              properties: {
                kind: { type: "string", const: "type" },
                entityType: { type: "string" },
              },
              required: ["kind", "entityType"],
              additionalProperties: false,
            },
          ],
        },
      },
      required: ["scope"],
      additionalProperties: false,
    });
  });

  it("closes the objects inside an array", () => {
    expect(
      toStrictModelSchema(
        jsonOf(
          z.object({
            edits: z.array(
              z.object({ oldText: z.string(), note: z.string().optional() }),
            ),
          }),
        ),
      ),
    ).toEqual({
      type: "object",
      properties: {
        edits: {
          type: "array",
          items: {
            type: "object",
            properties: {
              oldText: { type: "string" },
              note: { anyOf: [{ type: "string" }, { type: "null" }] },
            },
            required: ["oldText", "note"],
            additionalProperties: false,
          },
        },
      },
      required: ["edits"],
      additionalProperties: false,
    });
  });

  it("keeps a string format strict mode supports and drops one it does not", () => {
    expect(
      toStrictModelSchema(
        jsonOf(z.object({ url: z.url(), at: z.iso.datetime() })),
      ),
    ).toMatchObject({
      properties: {
        url: { type: "string" },
        at: { type: "string", format: "date-time" },
      },
    });
    expect(
      JSON.stringify(toStrictModelSchema(jsonOf(z.object({ url: z.url() })))),
    ).not.toContain('"format"');
  });

  it("leaves a field's default value as it is", () => {
    // A default is a value, not a schema: one shaped like an object schema
    // is still written as the value it is.
    const strict = toStrictModelSchema(
      jsonOf(
        z.object({
          layout: z.object({ type: z.string() }).default({ type: "object" }),
        }),
      ),
    );

    const layout = z
      .object({
        properties: z.object({
          layout: z.object({
            anyOf: z.tuple([
              z.looseObject({ default: z.unknown() }),
              z.unknown(),
            ]),
          }),
        }),
      })
      .parse(strict).properties.layout;
    expect(layout.anyOf[0].default).toEqual({ type: "object" });
  });

  it.each([
    ["a map of any keys", z.record(z.string(), z.unknown())],
    ["an object that keeps unknown keys", z.looseObject({ a: z.string() })],
  ])("is not written for %s, which strict mode cannot express", (_, field) => {
    expect(toStrictModelSchema(jsonOf(z.object({ field })))).toBeUndefined();
  });
});

describe("definitions in a strict tool's model prompt", () => {
  it("inlines a single use created by an optional field's description without changing validation", async () => {
    const { inputSchema, strict } = toSDKInputSchema(
      {
        entry: z
          .strictObject({
            tag: z.string().min(2),
            count: z.number().optional(),
          })
          .optional()
          .describe("Optional item"),
      },
      true,
    );
    expect(strict).toBe(true);
    const json = JSON.stringify(inputSchema.jsonSchema);
    expect(json).not.toContain("#/definitions/");
    expect(json).not.toContain('"definitions"');
    expect(json).toContain("Optional item");
    expect(json).toContain('"minLength":2');
    expect(
      await inputSchema.validate?.({ entry: { tag: "ok", count: null } }),
    ).toEqual({ success: true, value: { entry: { tag: "ok" } } });
    expect(
      (await inputSchema.validate?.({ entry: { tag: "x", count: null } }))
        ?.success,
    ).toBe(false);
  });

  it("factors dates even without other definitions", () => {
    const { inputSchema } = toSDKInputSchema(
      { start: z.iso.date(), end: z.iso.date() },
      true,
    );
    const json = JSON.stringify(inputSchema.jsonSchema);
    expect(json.match(/"format":"date"/g)).toHaveLength(1);
    expect(json.match(/"\$ref":/g)).toHaveLength(2);
  });

  it("shares the live uses of single-use dates, not the detached definitions", () => {
    const date = jsonOf(z.iso.date());
    const schema = {
      type: "object",
      definitions: { a: { ...date }, b: { ...date } },
      properties: {
        start: { $ref: "#/definitions/a" },
        end: { $ref: "#/definitions/b" },
      },
    };
    inlineToolDefinitions(schema);
    const json = JSON.stringify(schema);
    expect(json.match(/"format":"date"/g)).toHaveLength(1);
    expect(json.match(/"\$ref":/g)).toHaveLength(2);
    expect(schema.properties.start.$ref).toEqual(schema.properties.end.$ref);
    expect(Object.keys(schema.definitions)).toEqual([
      schema.properties.start.$ref.replace("#/definitions/", ""),
    ]);
  });

  it("keeps a wrapped date inline beside the wrapper's own constraint", () => {
    const date = jsonOf(z.iso.datetime());
    const schema = {
      type: "object",
      definitions: { timestamp: { ...date } },
      properties: {
        start: { maxLength: 20, allOf: [{ $ref: "#/definitions/timestamp" }] },
        end: { ...date },
      },
      required: ["start", "end"],
    };
    inlineToolDefinitions(schema);
    expect(toStrictModelSchema(schema)).toMatchObject({
      properties: { start: { ...date, maxLength: 20 }, end: date },
    });
  });

  it("shares matching date patterns in the prompt only, not the validators", async () => {
    const a = z.iso.date().refine((v) => v !== "2025-10-01");
    const shape = {
      start: a,
      end: z.iso.date(),
      other: z.iso.date().describe("Other date"),
      time: z.iso.datetime(),
      note: z.string().optional().describe("Note"),
    };
    const { strict, inputSchema } = toSDKInputSchema(shape, true, {
      shape,
      toToolInput: (input) => input,
    });
    expect(strict).toBe(true);
    const json = JSON.stringify(inputSchema.jsonSchema);
    expect(json.match(/"format":"date"/g)).toHaveLength(2);
    expect(json).toContain("Other date");
    expect(json).toContain('"format":"date-time"');
    const input = {
      start: "2025-09-30",
      end: "2025-10-01",
      other: "2025-10-02",
      time: "2025-10-02T00:00:00Z",
      note: null,
    };
    expect((await inputSchema.validate?.(input))?.success).toBe(true);
    expect(
      (await inputSchema.validate?.({ ...input, start: input.end }))?.success,
    ).toBe(false);
    expect(
      JSON.stringify(
        toSDKInputSchema(shape, false).inputSchema.jsonSchema,
      ).match(/"format":"date"/g),
    ).toHaveLength(3);
  });

  it("keeps the non-strict fallback for an open record in a draft-7 tuple", () => {
    const { strict, inputSchema } = toSDKInputSchema(
      {
        pair: z.tuple([
          z.string(),
          z.record(z.string(), z.string()).optional().describe("Labels"),
        ]),
      },
      true,
    );
    expect(strict).toBe(false);
    expect(JSON.stringify(inputSchema.jsonSchema)).toContain("Labels");
  });

  it("does not let a definition overwrite guidance on its use", () => {
    const { inputSchema } = toSDKInputSchema(
      {
        city: z
          .string()
          .describe("Generic city")
          .optional()
          .describe("Delivery destination only"),
      },
      true,
    );
    const json = JSON.stringify(inputSchema.jsonSchema);
    expect(json).toContain("Delivery destination only");
    expect(json).toContain("Generic city");
  });

  it("keeps repeated definitions and does not interpret data as references", () => {
    const repeated = z.strictObject({
      label: z.string().optional().describe("Label"),
    });
    const data = { $ref: "#/definitions/__schema0" };
    const { inputSchema } = toSDKInputSchema(
      {
        a: repeated,
        b: z.array(repeated),
        fallback: z.strictObject({ $ref: z.string() }).default(data),
      },
      true,
    );
    const json = JSON.stringify(inputSchema.jsonSchema);
    expect(json.match(/"description":"Label"/g)).toHaveLength(1);
    expect(json).toContain(`"default":${JSON.stringify(data)}`);
    expect(json).toContain('"definitions"');
    expect(json).toContain('"items":{"$ref":');
  });
});

describe("a schema written once and referred to twice", () => {
  const change = z.strictObject({
    name: z.literal("title"),
    note: z.string().optional(),
  });
  const json = (): Record<string, unknown> => {
    const { $schema: _draft, ...rest }: Record<string, unknown> =
      z.toJSONSchema(
        z.object({
          fields: z.array(change).optional(),
          items: z.array(z.object({ fields: z.array(change).optional() })),
        }),
        { target: "draft-7", io: "input", reused: "ref" },
      );
    return rest;
  };

  it("stays one definition, referred to without allOf", () => {
    const strict = JSON.stringify(toStrictModelSchema(json()));

    expect(strict).toContain('"$ref":"#/definitions/');
    expect(strict).not.toContain('"allOf"');
    expect(strict.split('"const":"title"').length - 1).toBe(1);
  });

  it("is referred to alone, its description and default kept beside it", () => {
    expect(
      toStrictModelSchema({
        type: "object",
        properties: {
          action: {
            $ref: "#/definitions/action",
            description: "What to do",
            default: "sync",
          },
        },
        required: ["action"],
        definitions: { action: { type: "string", enum: ["sync", "status"] } },
      }),
    ).toEqual({
      type: "object",
      properties: {
        action: {
          anyOf: [{ $ref: "#/definitions/action" }],
          description: "What to do",
          default: "sync",
        },
      },
      required: ["action"],
      additionalProperties: false,
      definitions: { action: { type: "string", enum: ["sync", "status"] } },
    });
  });

  it("has a null the model writes inside it dropped", () => {
    expect(
      dropModelNulls(
        {
          fields: [{ name: "title", note: null }],
          items: [{ fields: [{ name: "title", note: null }] }],
        },
        json(),
      ),
    ).toEqual({
      fields: [{ name: "title" }],
      items: [{ fields: [{ name: "title" }] }],
    });
  });
});

describe("a null the model sends for a field it leaves out", () => {
  const original = jsonOf(
    z.object({
      title: z.string(),
      id: z.string().optional(),
      note: z.string().nullable().optional(),
      scope: z.discriminatedUnion("kind", [
        z.object({ kind: z.literal("all"), limit: z.number().optional() }),
        z.object({ kind: z.literal("type"), entityType: z.string() }),
      ]),
    }),
  );

  it("is dropped, while a null the field accepts stays", () => {
    expect(
      dropModelNulls(
        {
          title: "Plan",
          id: null,
          note: null,
          scope: { kind: "all", limit: null },
        },
        original,
      ),
    ).toEqual({ title: "Plan", note: null, scope: { kind: "all" } });
  });
});

function createTool(inputSchema: Tool["inputSchema"]): Tool {
  return {
    name: "publishing_manage",
    description: "Publish an entity.",
    inputSchema,
    visibility: "public",
    handler: mock(async () => ({ success: true as const, data: {} })),
  };
}

const context = { conversationId: "c", interfaceType: "agent" };
const emitter = { emit: (): void => {} };

describe("a converted tool", () => {
  it("is sent strict with its strict schema, and runs without the nulls", async () => {
    const tool = createTool({
      entityType: z.string(),
      id: z.string().optional(),
    });
    const sdkTool = convertToSDKTools([tool], context, emitter, {
      strictTools: true,
    })["publishing_manage"];
    if (!sdkTool?.execute) throw new Error("Expected an executable tool");

    expect(sdkTool.strict).toBe(true);
    expect(await asSchema(sdkTool.inputSchema).jsonSchema).toMatchObject({
      required: ["entityType", "id"],
      additionalProperties: false,
    });
    const validated = await asSchema(sdkTool.inputSchema).validate?.({
      entityType: "post",
      id: null,
    });
    expect(validated).toEqual({ success: true, value: { entityType: "post" } });
  });

  it("keeps a tool with an open map as it is, not strict", async () => {
    const tool = createTool({
      entityType: z.string(),
      fields: z.record(z.string(), z.unknown()).optional(),
    });
    const sdkTool = convertToSDKTools([tool], context, emitter, {
      strictTools: true,
    })["publishing_manage"];

    if (!sdkTool) throw new Error("Expected the converted tool");
    expect(sdkTool.strict).toBeUndefined();
    expect(await asSchema(sdkTool.inputSchema).jsonSchema).toMatchObject({
      required: ["entityType"],
    });
  });

  it("writes a schema it uses twice in full each time for a model without strict tools", async () => {
    // A local runtime's model does not follow a reference: it sees no
    // fields behind one, so each use is written out.
    const source = z.object({ startAfter: z.string(), endBefore: z.string() });
    const tool = createTool({ source, fallback: source.optional() });
    const sdkTool = convertToSDKTools([tool], context, emitter)[
      "publishing_manage"
    ];
    if (!sdkTool) throw new Error("Expected the converted tool");

    const json = JSON.stringify(await asSchema(sdkTool.inputSchema).jsonSchema);
    expect(json).not.toContain('"$ref"');
    expect(json.split('"startAfter":{').length - 1).toBe(2);
  });

  it("is sent as it is when its model takes no strict tools", async () => {
    const tool = createTool({
      entityType: z.string(),
      id: z.string().optional(),
    });
    const sdkTool = convertToSDKTools([tool], context, emitter)[
      "publishing_manage"
    ];

    if (!sdkTool) throw new Error("Expected the converted tool");
    expect(sdkTool.strict).toBeUndefined();
    expect(await asSchema(sdkTool.inputSchema).jsonSchema).toMatchObject({
      required: ["entityType"],
    });
  });
});

describe("a tool with its own model input", () => {
  // The model writes field changes as a list; the tool takes them as a map.
  const fieldChange = z.union([
    z.strictObject({
      name: z.literal("status"),
      value: z.enum(["draft", "published"]),
    }),
    z.strictObject({
      name: z.literal("coverImageId"),
      value: z.string().nullable(),
    }),
  ]);
  const tool: Tool = {
    ...createTool({
      entityType: z.string(),
      fields: z.record(z.string(), z.unknown()).optional(),
    }),
    modelInput: {
      inputSchema: () => ({
        entityType: z.string(),
        fields: z.array(fieldChange).optional(),
      }),
      toToolInput: ({ fields, ...input }) => ({
        ...input,
        ...(Array.isArray(fields) && {
          fields: Object.fromEntries(
            fields.map((change) => [change.name, change.value]),
          ),
        }),
      }),
    },
  };

  it("is shown to the model in its own shape, strict", async () => {
    const sdkTool = convertToSDKTools([tool], context, emitter, {
      strictTools: true,
    })["publishing_manage"];
    if (!sdkTool) throw new Error("Expected the converted tool");

    expect(sdkTool.strict).toBe(true);
    expect(await asSchema(sdkTool.inputSchema).jsonSchema).toMatchObject({
      properties: { fields: { anyOf: [{ type: "array" }, { type: "null" }] } },
    });
  });

  it("runs on the tool's own input, a removal kept", async () => {
    const sdkTool = convertToSDKTools([tool], context, emitter, {
      strictTools: true,
    })["publishing_manage"];
    if (!sdkTool) throw new Error("Expected the converted tool");

    expect(
      await asSchema(sdkTool.inputSchema).validate?.({
        entityType: "post",
        fields: [
          { name: "status", value: "published" },
          { name: "coverImageId", value: null },
        ],
      }),
    ).toEqual({
      success: true,
      value: {
        entityType: "post",
        fields: { status: "published", coverImageId: null },
      },
    });
  });

  it("is not shown to a model without strict tools, which writes the tool's own input", async () => {
    const sdkTool = convertToSDKTools([tool], context, emitter)[
      "publishing_manage"
    ];
    if (!sdkTool) throw new Error("Expected the converted tool");

    expect(await asSchema(sdkTool.inputSchema).jsonSchema).toMatchObject({
      properties: { fields: { type: "object" } },
    });
    expect(
      await asSchema(sdkTool.inputSchema).validate?.({
        entityType: "post",
        fields: { status: "published" },
      }),
    ).toEqual({
      success: true,
      value: { entityType: "post", fields: { status: "published" } },
    });
  });

  it("refuses a change the model input has no form for", async () => {
    const sdkTool = convertToSDKTools([tool], context, emitter, {
      strictTools: true,
    })["publishing_manage"];
    if (!sdkTool) throw new Error("Expected the converted tool");

    const validated = await asSchema(sdkTool.inputSchema).validate?.({
      entityType: "post",
      fields: [{ name: "status", value: "archived" }],
    });
    expect(validated?.success).toBe(false);
  });
});

describe("a model-only projection of a handler's schemas", () => {
  it("matches the action group before dropping nulls and preserves original batch items", async () => {
    const transform = mock((value: string) => value.toUpperCase());
    const step = z.strictObject({
      id: z.string(),
      from: z.string().nullable(),
    });
    const note = z.strictObject({
      id: z.string().transform(transform),
      text: z.string().default("empty"),
    });
    const tool = createTool({
      action: z.string(),
      items: z.array(z.union([step, note])),
    });
    tool.modelInput = {
      preserveInput: true,
      inputSchema: (): Tool["inputSchema"] => ({
        batch: z.discriminatedUnion("action", [
          z.strictObject({
            action: z.enum(["start", "block"]),
            items: z.array(step),
          }),
          z.strictObject({
            action: z.enum(["note", "reply"]),
            items: z.array(note),
          }),
        ]),
      }),
      toToolInput: ({ batch }): Record<string, unknown> =>
        z.record(z.string(), z.unknown()).parse(batch),
    };
    const sdk = convertToSDKTools([tool], context, emitter, {
      strictTools: true,
    })[tool.name];
    if (!sdk) throw new Error("Missing tool");
    expect(sdk.strict).toBe(true);
    const { validate } = asSchema(sdk.inputSchema);
    const stepItem = { id: "t1", from: null };
    expect(
      await validate?.({ batch: { action: "block", items: [stepItem] } }),
    ).toEqual({
      success: true,
      value: { action: "block", items: [stepItem] },
    });
    expect(
      await validate?.({
        batch: { action: "note", items: [{ id: "t1", text: null }] },
      }),
    ).toEqual({
      success: true,
      value: { action: "note", items: [{ id: "t1" }] },
    });
    expect(
      (
        await validate?.({
          batch: {
            action: "block",
            items: [stepItem, { id: "t1", text: "waiting" }],
          },
        })
      )?.success,
    ).toBe(false);
    expect(transform).not.toHaveBeenCalled();
  });

  it("keeps the ordinary call when an open map prevents strict grouping", async () => {
    const tool = createTool({ values: z.record(z.string(), z.string()) });
    tool.modelInput = {
      preserveInput: true,
      inputSchema: (): Tool["inputSchema"] => ({
        batch: z.object(tool.inputSchema),
      }),
      toToolInput: (): never => {
        throw new Error("No wrapper expected");
      },
    };
    const sdk = convertToSDKTools([tool], context, emitter, {
      strictTools: true,
    })[tool.name];
    if (!sdk) throw new Error("Missing tool");
    expect(sdk.strict).toBeUndefined();
    const value = { values: { title: "Tide" } };
    expect(await asSchema(sdk.inputSchema).validate?.(value)).toEqual({
      success: true,
      value,
    });
  });
});

describe("a null the model sends inside one branch of a union", () => {
  // Each branch is used twice, so each is written once and referred to.
  const text = z.strictObject({ kind: z.literal("text"), text: z.string() });
  const uploads = z.strictObject({
    kind: z.literal("uploads"),
    items: z.array(
      z.strictObject({ id: z.string(), title: z.string().optional() }),
    ),
  });
  const schema = (): Record<string, unknown> => {
    const { $schema: _draft, ...rest }: Record<string, unknown> =
      z.toJSONSchema(
        z.object({
          source: z.discriminatedUnion("kind", [text, uploads]),
          fallback: z.discriminatedUnion("kind", [text, uploads]).optional(),
        }),
        { target: "draft-7", io: "input", reused: "ref" },
      );
    return rest;
  };

  it("is dropped in the branch the value names, each branch referred to", () => {
    expect(JSON.stringify(schema())).toContain('"oneOf":[{"$ref"');
    expect(
      dropModelNulls(
        {
          source: { kind: "uploads", items: [{ id: "a", title: null }] },
          fallback: null,
        },
        schema(),
      ),
    ).toEqual({ source: { kind: "uploads", items: [{ id: "a" }] } });
  });

  it("is dropped in the one closed branch that has the value's keys", () => {
    expect(
      dropModelNulls(
        { operation: { edits: ["x"], note: null } },
        jsonOf(
          z.object({
            operation: z.union([
              // Read against this branch, the null would stay.
              z.strictObject({
                fields: z.array(z.string()),
                note: z.string().nullable().optional(),
              }),
              z.strictObject({
                edits: z.array(z.string()),
                note: z.string().optional(),
              }),
            ]),
          }),
        ),
      ),
    ).toEqual({ operation: { edits: ["x"] } });
  });
});
