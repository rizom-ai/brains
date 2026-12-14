import { describe, expect, it } from "bun:test";
import { siteEdgePurgeContract } from "@brains/contracts";
import {
  instantiatePluginPackageDefinition,
  type Plugin,
} from "@brains/plugins";
import { createPluginHarness } from "@brains/plugins/test";
import { createCloudflareCachePackage } from "../src";

interface Sent {
  url: string;
  init: RequestInit | undefined;
}

function setup(answer: () => Response): {
  harness: ReturnType<typeof createPluginHarness>;
  sent: Sent[];
  plugin: Plugin;
} {
  const sent: Sent[] = [];
  const pkg = createCloudflareCachePackage({
    fetch: async (url, init) => {
      sent.push({ url: String(url), init });
      return answer();
    },
  });
  const [plugin] = instantiatePluginPackageDefinition(
    pkg,
    { zoneId: "zone-1", apiToken: "token-1" },
    { name: "@brains/cloudflare-cache", version: "0.0.0-test" },
    { pluginId: "cloudflare-cache" },
  );
  if (!plugin) throw new Error("No plugin installed");
  return { harness: createPluginHarness(), sent, plugin };
}

const purge = (
  harness: ReturnType<typeof createPluginHarness>,
): Promise<unknown> =>
  harness.getMockShell().getMessageBus().send({
    type: siteEdgePurgeContract.name,
    payload: {},
    sender: "site-builder",
    broadcast: true,
  });

describe("cloudflare-cache", () => {
  it("empties the zone's cache when a production build publishes", async () => {
    const { harness, sent, plugin } = setup(() =>
      Response.json({ success: true }),
    );
    await harness.installPlugin(plugin);
    await purge(harness);

    expect(sent).toHaveLength(1);
    expect(sent[0]?.url).toBe(
      "https://api.cloudflare.com/client/v4/zones/zone-1/purge_cache",
    );
    expect(sent[0]?.init?.method).toBe("POST");
    expect(new Headers(sent[0]?.init?.headers).get("authorization")).toBe(
      "Bearer token-1",
    );
    expect(sent[0]?.init?.body).toBe(
      JSON.stringify({ purge_everything: true }),
    );
  });

  it("refuses a config without its zone or token", () => {
    expect(() =>
      instantiatePluginPackageDefinition(
        createCloudflareCachePackage(),
        { zoneId: "zone-1" },
        { name: "@brains/cloudflare-cache", version: "0.0.0-test" },
        { pluginId: "cloudflare-cache" },
      ),
    ).toThrow();
  });

  it("does not throw into the build when Cloudflare refuses", async () => {
    const { harness, sent, plugin } = setup(
      () => new Response("denied", { status: 403 }),
    );
    await harness.installPlugin(plugin);
    await purge(harness);
    expect(sent).toHaveLength(1);
  });
});
