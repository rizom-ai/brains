import { describe, expect, it } from "bun:test";
import { z } from "@brains/utils/zod";
import { StructuredContentFormatter } from "@brains/content-formatters";
import { createMockShell } from "../src/test/mock-shell";
import { probeService } from "../src/test/probe-service-runtime";

const hero = z.object({
  headline: z.string(),
  points: z.array(z.object({ label: z.string() })),
  note: z.string().default(""),
});

async function runtimeWithTemplates(): Promise<
  Awaited<ReturnType<typeof probeService>>["runtime"]
> {
  const shell = createMockShell();
  const { runtime } = await probeService(shell);
  runtime.template(
    "hero",
    {
      name: "hero",
      description: "A page's opening",
      schema: hero,
      basePrompt: "",
      requiredPermission: "public",
      formatter: new StructuredContentFormatter(hero, {
        title: "Hero",
        mappings: [
          { key: "headline", label: "Headline", type: "string" },
          {
            key: "points",
            label: "Points",
            type: "array",
            itemType: "object",
            itemMappings: [{ key: "label", label: "Label", type: "string" }],
          },
          { key: "note", label: "Note", type: "string" },
        ],
      }),
    },
    { namespace: "home" },
  );
  runtime.template(
    "drawn",
    {
      name: "drawn",
      description: "Drawn only",
      schema: hero,
      basePrompt: "",
      requiredPermission: "public",
    },
    { namespace: "home" },
  );
  return runtime;
}

describe("a template's fields", () => {
  it("read a stored text as its content and write content as the text it stores", async () => {
    const runtime = await runtimeWithTemplates();
    const fields = runtime.templateFields("home:hero");
    if (!fields) throw new Error("No fields");
    expect(Object.keys(fields.schema.shape)).toEqual([
      "headline",
      "points",
      "note",
    ]);
    const text = fields.write({
      headline: "Start",
      points: [{ label: "One" }],
      note: "",
    });
    expect(fields.read(text)).toEqual({
      headline: "Start",
      points: [{ label: "One" }],
      note: "",
    });
  });

  it("refuse content the template would not read back", async () => {
    const runtime = await runtimeWithTemplates();
    const fields = runtime.templateFields("home:hero");
    expect(() => fields?.write({ headline: 3, points: [] })).toThrow();
  });

  it("are none for a template that stores no text, or that nobody registered", async () => {
    const runtime = await runtimeWithTemplates();
    expect(runtime.templateFields("home:drawn")).toBeUndefined();
    expect(runtime.templateFields("home:missing")).toBeUndefined();
  });
});
