import { describe, expect, it } from "bun:test";
import { z } from "@brains/utils/zod";
import { parseMarkdown } from "@brains/utils/markdown";
import { createPluginHarness } from "../src/test/harness";
import { probeService } from "../src/test/probe-service-runtime";
import {
  defineEntity,
  defineEntityPackage,
  instantiatePluginPackageDefinition,
  storedFormCodec,
} from "../src";

/**
 * A type whose stored form keeps some fields in its body, though they are
 * fields and not writing, can have an editor edit them beside its header:
 * read from a stored document and written back into it through the type's
 * own codec, the header and the rest of the body as they were.
 */

const blurbs = z.record(z.string(), z.string());
const metadata = z.object({ title: z.string(), blurbs: blurbs.optional() });

/** Its title in the header; its blurbs in the body, one line each. */
const codec = storedFormCodec<typeof metadata>({
  decode: ({ content, frontmatter }) => ({
    content: "",
    metadata: metadata.parse({
      ...frontmatter,
      ...(content.trim() !== "" && {
        blurbs: Object.fromEntries(
          content
            .trim()
            .split("\n")
            .map((line) => line.split(": ")),
        ),
      }),
    }),
  }),
  encode: ({ metadata: values }) => ({
    frontmatter: { title: values.title },
    content: Object.entries(values.blurbs ?? {})
      .map(([key, blurb]) => `${key}: ${blurb}`)
      .join("\n"),
  }),
  header: z.object({ title: z.string() }),
  bodyFieldsSchema: z.object({ blurbs: blurbs.optional() }),
});

async function shapes(): Promise<
  Awaited<ReturnType<typeof probeService>>["runtime"]["entityShapes"]
> {
  const harness = createPluginHarness();
  for (const plugin of instantiatePluginPackageDefinition(
    defineEntityPackage({
      id: "shelf",
      entities: [
        defineEntity({
          type: "shelf",
          purpose: "A record whose blurbs are kept in its body.",
          metadata,
          hasBody: false,
          markdown: codec,
        }),
        defineEntity({
          type: "plain",
          purpose: "A record that keeps nothing in its body.",
          metadata,
        }),
      ],
    }),
    {},
    { name: "@fixture/shelf", version: "0.1.0" },
  )) {
    await harness.installPlugin(plugin);
  }
  return (await probeService(harness.getMockShell())).runtime.entityShapes;
}

const stored = "---\ntitle: Shelf\n---\nessays: On essays\nnotes: On notes\n";

describe("fields a type's stored form keeps in its body", () => {
  it("are the ones its codec presents beside the header, and only a type's that does", async () => {
    const shelf = (await shapes()).bodyFields("shelf");
    expect(Object.keys(shelf?.schema.shape ?? {})).toEqual(["blurbs"]);
    expect((await shapes()).bodyFields("plain")).toBeUndefined();
  });

  it("are read from a stored document", async () => {
    const shelf = (await shapes()).bodyFields("shelf");
    expect(shelf?.read(stored)).toEqual({
      blurbs: { essays: "On essays", notes: "On notes" },
    });
  });

  it("are written into it by the type's codec, the header as it was", async () => {
    const shelf = (await shapes()).bodyFields("shelf");
    const written = shelf?.write(stored, {
      blurbs: { essays: "Longer pieces" },
    });
    const parsed = parseMarkdown(written ?? "");
    expect(parsed.frontmatter).toEqual({ title: "Shelf" });
    expect(parsed.content.trim()).toBe("essays: Longer pieces");
  });

  it("go when they are written empty", async () => {
    const shelf = (await shapes()).bodyFields("shelf");
    const written = shelf?.write(stored, { blurbs: undefined });
    expect(parseMarkdown(written ?? "").content.trim()).toBe("");
    expect(shelf?.read(written ?? "")).toEqual({});
  });
});
