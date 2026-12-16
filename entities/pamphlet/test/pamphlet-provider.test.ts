import { describe, expect, it, mock } from "bun:test";
import { createPluginHarness } from "@brains/plugins/test";
import { createPamphletPrintableProvider } from "../src/attachments/pamphlet-provider";
import { pamphletPlugin, type PamphletEntityPlugin } from "./pamphlet-plugin";

describe("the pamphlet printable", () => {
  it("renders a pamphlet's own text and title page, laid out by its page", async () => {
    const renderPdf = mock(async (url: string) => {
      expect(url).toContain("/_media/printable/pamphlet/common-sense-again/");
      const html = await (await fetch(url)).text();
      expect(html).toContain("Common Sense, Again");
      expect(html).toContain("Addressed to the Inhabitants of the Network");
      expect(html).toContain("Of the origin of networks");
      expect(html).toContain("A. Writer");
      expect(html).toContain("example.com");
      expect(html).toContain("brainMediaReady");
      return Buffer.from("%PDF-pamphlet");
    });
    const harness = createPluginHarness<PamphletEntityPlugin>();
    await harness.installPlugin(pamphletPlugin());
    await harness.getEntityService().createEntity({
      entity: {
        id: "common-sense-again",
        entityType: "pamphlet",
        visibility: "public",
        content:
          "## Of the origin of networks\n\nSociety in every state is a blessing.",
        metadata: {
          title: "Common Sense, Again",
          slug: "common-sense-again",
          subtitle: "Addressed to the Inhabitants of the Network",
          author: "A. Writer",
          status: "ready",
        },
      },
    });
    const context = harness.getEntityContext("test");

    const attachment = await createPamphletPrintableProvider(
      {
        entityService: harness.getEntityService(),
        themeCSS: "",
        identity: context.identity,
        views: context.views,
        domain: "example.com",
      },
      { renderPdf },
    ).resolve({
      sourceEntityType: "pamphlet",
      sourceEntityId: "common-sense-again",
      attachmentType: "printable",
    });

    expect(renderPdf).toHaveBeenCalled();
    expect(attachment).toEqual({
      type: "document",
      data: Buffer.from("%PDF-pamphlet"),
      mimeType: "application/pdf",
      filename: "common-sense-again-printable.pdf",
    });
  });
});
