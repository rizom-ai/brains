import { describe, expect, it } from "bun:test";
import { createPluginHarness, probeService } from "@brains/plugins/test";
import {
  instantiatePluginPackageDefinition,
  SYSTEM_CHANNELS,
} from "@brains/plugins";
import translationPackage from "@brains/translation";
import { siteMetadataContract } from "@brains/site-composition";
import { parseMarkdown } from "@brains/utils/markdown-frontmatter";
import { siteInfoPlugins } from "./site-info-plugin";

/**
 * The site's words in another language are site-info's language version:
 * `site-info/site-info.<lang>.yaml` next to it, its header's translatable
 * texts in its header's shape (see docs/plans/translations.md).
 */

type Harness = ReturnType<typeof createPluginHarness>;

async function brain(): Promise<Harness> {
  const harness = createPluginHarness({ dataDir: "/tmp/test-site-info" });
  // Language versions, as every site installs them.
  for (const plugin of instantiatePluginPackageDefinition(
    translationPackage,
    {},
    { name: "@brains/translation", version: "0.0.0-test" },
    { pluginId: "translation" },
  ))
    await harness.installPlugin(plugin);
  for (const plugin of siteInfoPlugins()) await harness.installPlugin(plugin);
  return harness;
}

const header = `---
represents: anchor
copyright: ©2026 The Fourth
ctaHeading: Start your fourth act
ctaButtonText: Let's talk
ctaButtonLink: /work-with-us
---
`;

async function stored(harness: Harness, content: string): Promise<void> {
  await harness.getEntityService().createEntity({
    entity: {
      id: "site-info",
      entityType: "site-info",
      visibility: "public",
      content,
      // As the store decodes it.
      metadata:
        harness
          .getEntityRegistry()
          .getAdapter("site-info")
          .fromMarkdown(content).metadata ?? {},
    },
  });
}

async function version(
  harness: Harness,
  language: string,
  yaml: string,
): Promise<void> {
  await harness.getEntityService().createEntity({
    entity: {
      id: `site-info:site-info:${language}`,
      entityType: "translation",
      visibility: "public",
      content: `---\n${yaml}---\n`,
      metadata: {},
    },
  });
}

describe("site-info's translatable texts", () => {
  it("are its header's title, description, copyright and call to action, and Studio edits only its section blurbs in the body", async () => {
    const harness = await brain();
    expect(
      harness.getEntityRegistry().getEntityTypeConfig("site-info").translatable,
    ).toBe(true);
    const { runtime } = await probeService(harness.getMockShell());
    expect(
      Object.keys(
        runtime.entityShapes.bodyFields("site-info")?.schema.shape ?? {},
      ),
    ).toEqual(["sections"]);
  });
});

describe("the site in another language", () => {
  it("takes its version's words over what the site says, its own title from the anchor included", async () => {
    const harness = await brain();
    await stored(harness, header);
    await version(
      harness,
      "zh-TW",
      "title: 第四\nctaHeading: 開始你的第四幕\nctaButtonLink: /zh-tw/work-with-us\n",
    );
    const metadata = await harness.sendMessage(siteMetadataContract.name, {});
    expect(metadata).toMatchObject({
      title: "Test Owner",
      translations: {
        "zh-TW": {
          title: "第四",
          copyright: "©2026 The Fourth",
          cta: {
            heading: "開始你的第四幕",
            buttonText: "Let's talk",
            buttonLink: "/zh-tw/work-with-us",
          },
        },
      },
    });
  });

  it("is built from an old translations block until it is moved, then from the version it moved to", async () => {
    const harness = await brain();
    await stored(
      harness,
      `${header}
## Translations

### zh-TW

- **Title:** 第四
- **CTA heading:** 開始你的第四幕
- **CTA button text:** 聊聊
- **CTA button link:** /zh-tw/work-with-us
`,
    );
    const before = await harness.sendMessage(siteMetadataContract.name, {});
    await harness.sendMessage(SYSTEM_CHANNELS.startupContentSettled, {
      timestamp: new Date().toISOString(),
    });
    const moved = await harness.getEntityService().getEntity({
      entityType: "translation",
      id: "site-info:site-info:zh-TW",
    });
    expect(parseMarkdown(moved?.content ?? "").frontmatter).toEqual({
      title: "第四",
      ctaHeading: "開始你的第四幕",
      ctaButtonText: "聊聊",
      ctaButtonLink: "/zh-tw/work-with-us",
    });
    const record = await harness.getEntityService().getEntity({
      entityType: "site-info",
      id: "site-info",
    });
    if (!record) throw new Error("site-info was not kept");
    expect(record.content).not.toContain("Translations");
    expect(await harness.sendMessage(siteMetadataContract.name, {})).toEqual(
      before,
    );
  });
});
