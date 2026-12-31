import { describe, it, expect, beforeEach } from "bun:test";
import {
  linkedInPublishingTokenContract,
  publishRegisterContract,
  type PublishProvider,
} from "@brains/contracts";
import { caughtError } from "@brains/test-utils";
import { SYSTEM_CHANNELS } from "@brains/plugins";
import { z } from "@brains/utils/zod";

/** What a publish:register message must carry for these tests to mean anything. */
const publishRegistrationSchema = z.looseObject({
  entityType: z.string(),
  provider: z.unknown(),
});

const publishProviderSchema = z.custom<PublishProvider>(
  (value) => typeof value === "object" && value !== null && "publish" in value,
);
import {
  createPluginHarness,
  type PluginTestHarness,
} from "@brains/plugins/test";
import {
  socialMediaPlugin,
  type SocialMediaEntityPlugin,
} from "./social-media-plugin";

/**
 * Regression test: publish:register must work regardless of plugin
 * registration order. social-media defers publish:register to
 * plugins-registered so all plugins have subscribed before the
 * message is sent.
 */
describe("publish:register ordering", () => {
  let harness: PluginTestHarness<SocialMediaEntityPlugin>;

  beforeEach(() => {
    harness = createPluginHarness<SocialMediaEntityPlugin>({
      dataDir: "/tmp/test-order",
    });
  });

  it("should deliver publish:register to a late subscriber after plugins-registered", async () => {
    await harness.installPlugin(
      socialMediaPlugin({
        platforms: { linkedin: { accessToken: "test-token" } },
      }),
    );

    // Subscribe AFTER plugin registered (late subscriber)
    const received: Array<{ entityType: string; provider: unknown }> = [];
    harness.subscribe(publishRegisterContract.name, async (msg) => {
      received.push(publishRegistrationSchema.parse(msg.payload));
      return { success: true };
    });

    await harness.sendMessage(
      SYSTEM_CHANNELS.pluginsRegistered,
      { timestamp: new Date().toISOString(), pluginCount: 2 },
      "shell",
      true,
    );

    expect(received.length).toBe(1);
    expect(received[0]?.entityType).toBe("social-post");
    expect(received[0]?.provider).toHaveProperty("name", "social-media");
  });

  it("should deliver publish:register to an early subscriber after plugins-registered", async () => {
    // Subscribe BEFORE plugin registered (early subscriber)
    const received: Array<{ entityType: string; provider: unknown }> = [];
    harness.subscribe(publishRegisterContract.name, async (msg) => {
      received.push(publishRegistrationSchema.parse(msg.payload));
      return { success: true };
    });

    await harness.installPlugin(
      socialMediaPlugin({
        platforms: { linkedin: { accessToken: "test-token" } },
      }),
    );

    expect(received.length).toBe(0);

    await harness.sendMessage(
      SYSTEM_CHANNELS.pluginsRegistered,
      { timestamp: new Date().toISOString(), pluginCount: 2 },
      "shell",
      true,
    );

    expect(received.length).toBe(1);
    expect(received[0]?.entityType).toBe("social-post");
  });

  it("registers LinkedIn with a linkedin section and no token, failing a publish until LinkedIn is connected", async () => {
    const received: Array<{ entityType: string; provider: unknown }> = [];
    harness.subscribe(publishRegisterContract.name, async (msg) => {
      received.push(publishRegistrationSchema.parse(msg.payload));
      return { success: true };
    });
    harness.subscribe(linkedInPublishingTokenContract.name, async () => ({
      success: true,
      data: { status: "not-connected" },
    }));

    await harness.installPlugin(
      socialMediaPlugin({ platforms: { linkedin: {} } }),
    );
    await harness.sendMessage(
      SYSTEM_CHANNELS.pluginsRegistered,
      { timestamp: new Date().toISOString(), pluginCount: 1 },
      "shell",
      true,
    );

    const provider = publishProviderSchema.parse(received[0]?.provider);
    const refused = await provider
      .publish("Hello", { platform: "linkedin" })
      .then(
        () => "published",
        (error: unknown) => caughtError(error).message,
      );
    expect(refused).toBe(
      "LinkedIn is not connected: connect it in Studio, under Settings → Connections → LinkedIn",
    );
  });

  it("should not send publish:register when no providers are configured", async () => {
    const received: Array<unknown> = [];
    harness.subscribe(publishRegisterContract.name, async (msg) => {
      received.push(msg.payload);
      return { success: true };
    });

    await harness.installPlugin(socialMediaPlugin({}));

    await harness.sendMessage(
      SYSTEM_CHANNELS.pluginsRegistered,
      { timestamp: new Date().toISOString(), pluginCount: 1 },
      "shell",
      true,
    );

    expect(received.length).toBe(0);
  });
});
