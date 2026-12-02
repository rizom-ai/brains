import { describe, expect, it } from "bun:test";
import { createPluginHarness, probeService } from "@brains/plugins/test";
import { parseMarkdown } from "@brains/utils/markdown";
import { z } from "@brains/utils/zod";
import { readMetadata } from "@brains/utils/zod-introspect";
import { siteInfoPlugins } from "./site-info-plugin";

/**
 * The site's translations are kept in the body of site-info's file, under
 * its header. Studio edits them in place, language by language, beside the
 * header fields they translate.
 */

async function siteInfo(): Promise<{
  bodyFields: NonNullable<
    ReturnType<
      Awaited<
        ReturnType<typeof probeService>
      >["runtime"]["entityShapes"]["bodyFields"]
    >
  >;
  write: (metadata: Record<string, unknown>) => string;
}> {
  const harness = createPluginHarness({ dataDir: "/tmp/test-site-info" });
  for (const plugin of siteInfoPlugins()) await harness.installPlugin(plugin);
  const adapter = harness.getEntityRegistry().getAdapter("site-info");
  const { runtime } = await probeService(harness.getMockShell());
  const bodyFields = runtime.entityShapes.bodyFields("site-info");
  if (!bodyFields) throw new Error("site-info presents no body fields");
  return {
    bodyFields,
    write: (metadata) =>
      adapter.toMarkdown({
        id: "site-info",
        entityType: "site-info",
        content: "",
        contentHash: "",
        visibility: "public",
        created: "",
        updated: "",
        metadata,
      }),
  };
}

const translated = {
  title: "The Fourth",
  description: "A brand studio.",
  cta: {
    heading: "Work with us",
    buttonText: "Get in touch",
    buttonLink: "/contact",
  },
  translations: {
    "zh-TW": {
      title: "第四",
      cta: {
        heading: "與我們合作",
        buttonText: "聯絡我們",
        buttonLink: "/zh-tw/contact",
      },
    },
  },
};

describe("site-info's translations in Studio", () => {
  it("are presented beside its header, with its section blurbs", async () => {
    const { bodyFields } = await siteInfo();
    expect(Object.keys(bodyFields.schema.shape).sort()).toEqual([
      "sections",
      "translations",
    ]);
  });

  it("say which header text each one translates, and where it is kept", async () => {
    const { bodyFields } = await siteInfo();
    const declared = z
      .record(z.string(), z.string())
      .parse(
        readMetadata(bodyFields.schema.shape["translations"])?.[
          "studioTranslations"
        ],
      );
    expect(declared).toEqual({
      title: "title",
      description: "description",
      copyright: "copyright",
      ctaHeading: "cta.heading",
      ctaButtonText: "cta.buttonText",
      ctaButtonLink: "cta.buttonLink",
    });
  });

  it("are read from the body of its file", async () => {
    const { bodyFields, write } = await siteInfo();
    expect(bodyFields.read(write(translated))).toEqual({
      translations: translated.translations,
    });
  });

  it("are written into the body, the header and the other languages' texts as they were", async () => {
    const { bodyFields, write } = await siteInfo();
    const stored = write(translated);
    const written = bodyFields.write(stored, {
      translations: {
        "zh-TW": {
          ...translated.translations["zh-TW"],
          title: "第四工作室",
        },
      },
    });
    expect(parseMarkdown(written).frontmatter).toEqual(
      parseMarkdown(stored).frontmatter,
    );
    expect(bodyFields.read(written)).toEqual({
      translations: {
        "zh-TW": { ...translated.translations["zh-TW"], title: "第四工作室" },
      },
    });
    // Only the one translated line changed.
    const changed = written
      .split("\n")
      .filter((line) => !stored.split("\n").includes(line));
    expect(changed).toEqual([expect.stringContaining("第四工作室")]);
  });
});
