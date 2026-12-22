import { beforeEach, describe, expect, it } from "bun:test";
import { createPluginHarness } from "@brains/plugins/test";
import type { ContentGenerationConfig, JobHandler } from "@brains/plugins";
import {
  BODY_OPENING_BLOCK_CASES,
  createMockProgressReporter,
} from "@brains/test-utils";
import type { FitCheck } from "../src";
import { pamphletPlugin } from "./pamphlet-plugin";

/** Text its writer already marked as a pamphlet. */
const text =
  "Society in every state is a blessing.\n\n## Of networks\n\n### Of hubs\n\nThe last paragraph.";

/** Text with no pamphlet marks of its own, such as a post. */
const plain =
  "Society in every state is a blessing.\n\n## Of networks\n\nThe last paragraph.";

/** The brain's theme, drawing two pictograms. */
const THEME = `:root {
  --brand-glyph-brain: url("data:image/svg+xml,%3Csvg%2F%3E");
  --brand-glyph-network: url("data:image/svg+xml,%3Csvg%2F%3E");
}`;

function refused(cut: number | null, add: number | null): FitCheck {
  return {
    fits: false,
    reason: `Doesn't fit: cut about ${cut} words, or add about ${add} words.`,
    cut: cut === null ? null : { words: cut, pages: 2 },
    add: add === null ? null : { words: add, pages: 6 },
  };
}

describe("fitting a pamphlet to its pages", () => {
  let harness: ReturnType<typeof createPluginHarness>;
  let handler: JobHandler;
  let checks: FitCheck[];
  let checked: string[];
  let pagesAsked: (number | null | undefined)[];
  let printedAs: { brandLabel: string | null | undefined; themeCSS: string }[];
  let prompts: string[];
  let templates: string[];

  beforeEach(async () => {
    harness = createPluginHarness({ domain: "example.com" });
    checks = [];
    checked = [];
    pagesAsked = [];
    printedAs = [];
    prompts = [];
    templates = [];
    harness.getMockShell().getThemeCSS = (): string => THEME;
    await harness.installPlugin(
      pamphletPlugin({
        checkFit: async (pamphlet, page) => {
          checked.push(pamphlet.body);
          pagesAsked.push(pamphlet.pages);
          printedAs.push({
            brandLabel: pamphlet.brandLabel,
            themeCSS: page.themeCSS,
          });
          return checks.shift() ?? { fits: true };
        },
      }),
    );
    harness.getMockShell().generateContent = async (
      config: ContentGenerationConfig,
    ): Promise<unknown> => {
      templates.push(config.templateName);
      if (config.templateName.endsWith("layout"))
        return { content: "Laid out" };
      prompts.push(config.prompt);
      return { content: `Edited ${prompts.length}` };
    };
    const registered = harness
      .getMockShell()
      .getJobQueueService()
      .getHandler("pamphlet:generation");
    if (!registered) throw new Error("No pamphlet generation");
    handler = registered;
  });

  async function fit(
    stated: { pages?: number } = {},
    content = text,
  ): Promise<unknown> {
    await harness.getEntityService().createEntity({
      entity: {
        id: "common-sense-again",
        entityType: "pamphlet",
        content,
        visibility: "public",
        metadata: {
          title: "Common Sense, Again",
          slug: "common-sense-again",
          status: "generating",
        },
      },
    });
    return handler.process(
      handler.validateAndParse({
        authority: {
          actor: { kind: "service", serviceId: "pamphlet" },
          permissionCeiling: "public",
        },
        input: { title: "Common Sense, Again", content, ...stated },
        entityId: "common-sense-again",
        byPackage: true,
      }),
      "job-1",
      createMockProgressReporter(),
      new AbortController().signal,
    );
  }

  async function stored(): Promise<Record<string, unknown>> {
    const pamphlet = await harness.getEntityService().getEntity({
      entityType: "pamphlet",
      id: "common-sense-again",
      visibilityScope: "restricted",
    });
    if (!pamphlet) throw new Error("No pamphlet");
    return { content: pamphlet.content, ...pamphlet.metadata };
  }

  it("keeps text that already fits as written", async () => {
    await fit();

    expect(prompts).toEqual([]);
    expect(pagesAsked).toEqual([null]);
    expect(await stored()).toMatchObject({ content: text, status: "ready" });
  });

  it("lays the text out as it prints, in the brain's theme and under its brand", async () => {
    await fit();

    expect(printedAs).toEqual([{ brandLabel: "example.com", themeCSS: THEME }]);
  });

  it("keeps the marks of text its writer laid out", async () => {
    await fit();

    expect(templates).toEqual([]);
  });

  it("lays out text without marks of its own before fitting it", async () => {
    await fit({}, plain);

    expect(templates).toEqual(["pamphlet:layout"]);
    expect(checked).toEqual(["Laid out"]);
    expect(await stored()).toMatchObject({
      content: "Laid out",
      status: "ready",
    });
  });

  it("offers the layout only the pictograms the brain's theme draws", async () => {
    const layouts: string[] = [];
    const generate = harness.getMockShell().generateContent;
    harness.getMockShell().generateContent = async (
      config: ContentGenerationConfig,
    ): Promise<unknown> => {
      if (config.templateName.endsWith("layout")) layouts.push(config.prompt);
      return generate(config);
    };

    await fit({}, plain);

    expect(layouts[0]).toContain("{.brain}, {.network}");
    expect(layouts[0]).toContain(plain);
  });

  it("fits the text to the page count it is given, and keeps it", async () => {
    await fit({ pages: 2 });

    expect(pagesAsked).toEqual([2]);
    expect(await stored()).toMatchObject({ pages: 2, status: "ready" });
  });

  it("cuts the words the layout asks for, then checks the edit fits", async () => {
    checks = [refused(300, 500)];

    await fit();

    expect(prompts).toHaveLength(1);
    expect(prompts[0]).toContain("about 300 words shorter");
    expect(checked).toEqual([text, "Edited 1"]);
    expect(await stored()).toMatchObject({
      content: "Edited 1",
      status: "ready",
    });
  });

  it("adds words instead when that is the smaller edit", async () => {
    checks = [refused(400, 120)];

    await fit();

    expect(prompts[0]).toContain("about 120 words longer");
  });

  it("gives up after three edits, keeping the text with the reason", async () => {
    checks = [
      refused(300, 500),
      refused(200, 600),
      refused(100, 700),
      refused(90, 710),
    ];

    await fit().catch(() => undefined);

    expect(prompts).toHaveLength(3);
    expect(await stored()).toMatchObject({
      content: text,
      status: "failed",
      error: expect.stringContaining("cut about 90 words"),
    });
  });

  // The layout is asked for the pamphlet's text, never for frontmatter:
  // whatever the laid-out text opens with is the pamphlet's text.
  it.each(BODY_OPENING_BLOCK_CASES)(
    "keeps laid-out text that opens with %s as the pamphlet's text",
    async (_name, body) => {
      harness.getMockShell().generateContent = async (): Promise<unknown> => ({
        content: body,
      });

      expect(await fit({}, plain)).toMatchObject({ success: true });

      expect(checked).toEqual([body]);
      const pamphlet = await stored();
      expect(String(pamphlet["content"]).trim()).toBe(body.trim());
      expect(pamphlet).toMatchObject({
        title: "Common Sense, Again",
        status: "ready",
      });
      expect(pamphlet).not.toHaveProperty("key");
    },
  );
});
