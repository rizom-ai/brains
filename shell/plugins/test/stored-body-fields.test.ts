import { describe, expect, it } from "bun:test";
import { z } from "@brains/utils/zod";
import { parseMarkdown } from "@brains/utils/markdown";
import { createPluginHarness } from "../src/test/harness";
import { probeService } from "../src/test/probe-service-runtime";
import {
  defineEntity,
  defineEntityPackage,
  instantiatePluginPackageDefinition,
  storedDocumentCodec,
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

/**
 * A type read as its stored document keeps its metadata to what it indexes,
 * so the fields of its body are not metadata: its codec states how they are
 * read from the body and written into it.
 */

const ledgerHeader = z.object({ title: z.string() });
const ledgerBody = z.object({
  summary: z.string().meta({ studioWidget: "provenance" }),
  remarks: z.string().optional(),
});
const line = (body: string, label: string): string | undefined =>
  body
    .split("\n")
    .find((candidate) => candidate.startsWith(`${label}: `))
    ?.slice(label.length + 2);

const ledgerCodec = storedDocumentCodec<
  typeof ledgerHeader,
  typeof ledgerHeader
>({
  header: ledgerHeader,
  deriveMetadata: (header) => header,
  readAsWritten: true,
  bodyFields: {
    schema: ledgerBody,
    read: (body) => ({
      ...(line(body, "summary") !== undefined && {
        summary: line(body, "summary"),
      }),
      ...(line(body, "remarks") !== undefined && {
        remarks: line(body, "remarks"),
      }),
    }),
    write: (_body, values) =>
      ["summary", "remarks"]
        .flatMap((label) =>
          typeof values[label] === "string"
            ? [`${label}: ${values[label]}\n`]
            : [],
        )
        .join(""),
  },
});

async function ledgerShapes(): Promise<
  Awaited<ReturnType<typeof probeService>>["runtime"]["entityShapes"]
> {
  const harness = createPluginHarness();
  for (const plugin of instantiatePluginPackageDefinition(
    defineEntityPackage({
      id: "ledger",
      entities: [
        defineEntity({
          type: "ledger",
          purpose: "A record whose body fields are not its metadata.",
          metadata: ledgerHeader,
          markdown: ledgerCodec,
        }),
      ],
    }),
    {},
    { name: "@fixture/ledger", version: "0.1.0" },
  )) {
    await harness.installPlugin(plugin);
  }
  return (await probeService(harness.getMockShell())).runtime.entityShapes;
}

const ledger =
  "---\ntitle: Ledger\nkept: as written\n---\nsummary: From its source\nremarks: Mine\n";

describe("body fields a stored document's codec states", () => {
  it("are presented beside the header, as its schema marks them", async () => {
    const fields = (await ledgerShapes()).bodyFields("ledger");
    expect(Object.keys(fields?.schema.shape ?? {})).toEqual([
      "summary",
      "remarks",
    ]);
  });

  it("are read from the document's body, never from its metadata", async () => {
    const fields = (await ledgerShapes()).bodyFields("ledger");
    expect(fields?.read(ledger)).toEqual({
      summary: "From its source",
      remarks: "Mine",
    });
  });

  it("are written into its body by the codec, the header as it was", async () => {
    const fields = (await ledgerShapes()).bodyFields("ledger");
    const written = fields?.write(ledger, {
      summary: "From its source",
      remarks: "Still mine",
    });
    const parsed = parseMarkdown(written ?? "");
    expect(parsed.frontmatter).toEqual({ title: "Ledger", kept: "as written" });
    expect(parsed.content.trim()).toBe(
      "summary: From its source\nremarks: Still mine",
    );
  });
});

/**
 * A type whose body holds its fields and, after them, its writing: the
 * writing is a body, never a header, whatever it opens with.
 */

const noteMetadata = z.object({
  title: z.string(),
  mood: z.string().optional(),
});

/** Its title in the header; its mood on the body's first line, then its writing. */
const moodCodec = storedFormCodec<typeof noteMetadata>({
  decode: ({ content, frontmatter }) => {
    const [first = "", ...rest] = content.split("\n");
    const mood = first.startsWith("mood: ") ? first.slice(6) : undefined;
    return {
      content: mood === undefined ? content : rest.join("\n"),
      metadata: noteMetadata.parse({
        ...frontmatter,
        ...(mood !== undefined && { mood }),
      }),
    };
  },
  encode: ({ metadata: values, content }) => ({
    frontmatter: { title: values.title },
    content:
      values.mood === undefined ? content : `mood: ${values.mood}\n${content}`,
  }),
  header: z.object({ title: z.string() }),
  bodyFieldsSchema: z.object({ mood: z.string().optional() }),
});

async function moodShapes(): Promise<
  Awaited<ReturnType<typeof probeService>>["runtime"]["entityShapes"]
> {
  const harness = createPluginHarness();
  for (const plugin of instantiatePluginPackageDefinition(
    defineEntityPackage({
      id: "moods",
      entities: [
        defineEntity({
          type: "mood-note",
          purpose: "A note whose mood is kept in its body, over its writing.",
          metadata: noteMetadata,
          markdown: moodCodec,
        }),
      ],
    }),
    {},
    { name: "@fixture/moods", version: "0.1.0" },
  )) {
    await harness.installPlugin(plugin);
  }
  return (await probeService(harness.getMockShell())).runtime.entityShapes;
}

describe("body fields over writing that opens with a block", () => {
  it.each([
    ["a block of key: value lines", "---\nkey: value\n---\nAfter the block."],
    [
      "a block naming a title and a status",
      "---\ntitle: Smuggled\nstatus: published\n---\nAfter the block.",
    ],
    [
      "a horizontal rule and a later rule",
      "---\n\nPart one.\n\n---\n\nPart two.",
    ],
    ["a ---js line", "---js\nconsole.log(1)\n---\nAfter."],
    ["an empty block", "---\n---\nAfter the empty block."],
  ])(
    "are written over writing that opens with %s, the writing whole",
    async (_case, writing) => {
      const fields = (await moodShapes()).bodyFields("mood-note");
      const document = `---\ntitle: Moods\n---\nmood: calm\n${writing}\n`;

      expect(fields?.write(document, { mood: "bright" })).toBe(
        `---\ntitle: Moods\n---\nmood: bright\n${writing}\n`,
      );
    },
  );
});
