import { describe, expect, it } from "bun:test";
import { isRecord } from "@brains/utils/is-record";
import { z } from "@brains/utils/zod";
import { siteInfoBodySchema, siteMetadataTranslationSchema } from "../src";

describe("where Studio writes the site's translations", () => {
  const declared = z
    .record(z.string(), z.string())
    .parse(
      siteInfoBodySchema.shape.translations.meta()?.["studioTranslations"],
    );

  it("names the site's own texts, each kept at the same place in a translation", () => {
    const shape = siteInfoBodySchema.shape;
    for (const [source, target] of Object.entries(declared)) {
      expect(source.split(".")[0] ?? "").toBeOneOf(Object.keys(shape));
      expect(target).toBe(source);
    }
  });

  it("covers every text a translation keeps, in the shape it reads", () => {
    const entry = Object.values(declared).reduce<Record<string, unknown>>(
      (built, target) => {
        const [head = "", leaf] = target.split(".");
        const inner = built[head];
        return {
          ...built,
          [head]:
            leaf === undefined
              ? "text"
              : { ...(isRecord(inner) ? inner : {}), [leaf]: "text" },
        };
      },
      {},
    );
    expect(siteMetadataTranslationSchema.strict().parse(entry)).toEqual({
      title: "text",
      description: "text",
      copyright: "text",
      cta: {
        heading: "text",
        subtitle: "text",
        buttonText: "text",
        buttonLink: "text",
      },
    });
  });
});
