import { describe, expect, it, mock } from "bun:test";
import { createPluginHarness } from "@brains/plugins/test";
import { createBlogPamphletProvider } from "../../src/attachments/pamphlet-provider";
import type { BlogPost } from "../../src/schemas/blog-post";
import { blogPlugin, type BlogEntityPlugin } from "../blog-plugin";

const samplePost: BlogPost = {
  id: "post-1",
  entityType: "post",
  visibility: "public",
  contentHash: "post-hash",
  created: "2024-01-01T00:00:00Z",
  updated: "2024-01-01T00:00:00Z",
  content: `## Of the origin of networks

Society in every state is a blessing.
`,
  metadata: {
    title: "Common Sense, Again",
    slug: "common-sense-again",
    authoredSlug: true,
    status: "published",
    publishedAt: "2024-01-15T00:00:00.000Z",
    excerpt: "Addressed to the inhabitants of the network.",
    author: "A. Writer",
    canonicalUrl: "https://example.com/posts/common-sense-again",
  },
};

describe("Blog pamphlet attachment provider", () => {
  it("registers a post pamphlet attachment provider", async () => {
    const harness = createPluginHarness<BlogEntityPlugin>();
    await harness.installPlugin(blogPlugin());

    const context = harness.getEntityContext("test");
    expect(context.attachments.hasProvider("post", "pamphlet")).toBe(true);
    expect(context.views.hasRenderer("blog:pamphlet", "pdf")).toBe(true);
  });

  it("resolves a blog post into a pamphlet PDF laid out by its own page", async () => {
    const renderPdf = mock(async (url: string) => {
      expect(url).toContain("/_media/pamphlet/post/post-1/");
      const html = await (await fetch(url)).text();
      expect(html).toContain("Common Sense, Again");
      expect(html).toContain("Addressed to the inhabitants of the network.");
      expect(html).toContain("Of the origin of networks");
      expect(html).toContain("A. Writer");
      expect(html).toContain("brainMediaReady");
      return Buffer.from("%PDF-post-pamphlet");
    });
    const harness = createPluginHarness<BlogEntityPlugin>();
    await harness.installPlugin(blogPlugin());
    await harness.getEntityService().createEntity({ entity: samplePost });

    const provider = createBlogPamphletProvider(
      {
        entityService: harness.getEntityService(),
        themeCSS: "",
        identity: harness.getEntityContext("test").identity,
        views: harness.getEntityContext("test").views,
        domain: "example.com",
      },
      { renderPdf },
    );

    const attachment = await provider.resolve({
      sourceEntityType: "post",
      sourceEntityId: "post-1",
      attachmentType: "pamphlet",
    });

    expect(renderPdf).toHaveBeenCalled();
    expect(attachment).toEqual({
      type: "document",
      data: Buffer.from("%PDF-post-pamphlet"),
      mimeType: "application/pdf",
      filename: "common-sense-again-pamphlet.pdf",
    });
  });
});
