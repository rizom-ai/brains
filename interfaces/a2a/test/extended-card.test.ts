import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { AuthService, authServicePlugin } from "@brains/auth-service";
import { keyFingerprint, signRequest } from "@brains/http-signatures";
import type { Plugin } from "@brains/plugins";
import { createPluginHarness } from "@brains/plugins/test";
import { createSilentLogger } from "@brains/test-utils";
import { z } from "@brains/utils/zod";
import { createA2APlugin, resolvePublicHost, routeOf } from "./a2a-plugin";

/**
 * A brain describes itself to the brains it trusts more fully than to
 * everyone: a trusted peer's signed request for the authenticated extended
 * card gets its shared skills too. Every other caller gets exactly the
 * public card, so nobody can tell more exists.
 */
const cardSchema = z.looseObject({
  skills: z.array(z.looseObject({ name: z.string() })),
});
const rpcResultSchema = z.object({
  jsonrpc: z.string(),
  id: z.number(),
  result: z.unknown(),
});

describe("the authenticated extended card", () => {
  let harness: ReturnType<typeof createPluginHarness>;
  const tempDirs: string[] = [];

  beforeEach(() => {
    harness = createPluginHarness({ logger: createSilentLogger("a2a-card") });
  });

  afterEach(async () => {
    await harness.getMockShell().getDaemonRegistry().stopPlugin("a2a");
    await harness.getMockShell().getDaemonRegistry().stopPlugin("auth-service");
    await harness.reset();
    await Promise.all(
      tempDirs
        .splice(0)
        .map((dir) => rm(dir, { recursive: true, force: true })),
    );
  });

  async function tempStorageDir(): Promise<string> {
    const dir = await mkdtemp(join(tmpdir(), "brains-a2a-card-"));
    tempDirs.push(dir);
    return dir;
  }

  const skill = (
    name: string,
    visibility: "public" | "shared" | "restricted",
  ): {
    id: string;
    entityType: string;
    content: string;
    metadata: Record<string, unknown>;
    visibility: "public" | "shared" | "restricted";
  } => ({
    id: name.toLowerCase().replace(/\s+/g, "-"),
    entityType: "skill",
    content: "",
    metadata: {
      name,
      description: `${name} capability`,
      tags: [visibility],
      examples: [`Ask about ${name}`],
    },
    visibility,
  });

  /** A brain with a skill at each visibility, and a peer trusted or not. */
  async function serving(
    trust: "trusted" | "none",
    options: { sharedSkillsUnreadable?: boolean } = {},
  ): Promise<{ plugin: Plugin; peer: AuthService }> {
    harness.getMockShell().serveHttp();
    await harness.installPlugin(
      authServicePlugin({
        storageDir: await tempStorageDir(),
        issuer: "https://local.example",
      }),
    );
    harness.addEntities([
      skill("Public Skill", "public"),
      skill("Shared Skill", "shared"),
      skill("Restricted Skill", "restricted"),
    ]);
    const peer = new AuthService({
      storageDir: await tempStorageDir(),
      issuer: "https://remote.example",
    });
    const peerJwks = await peer.getJwks();
    const peerKey = peerJwks.keys.find((key) => key.alg === "EdDSA");
    if (!peerKey) throw new Error("Expected the peer's A2A key");
    if (trust === "trusted") {
      const local = harness.getMockShell().getAuthRegistry().get();
      if (!(local instanceof AuthService)) throw new Error("Expected auth");
      await local.grantA2APeerTrust({
        domain: "remote.example",
        keyFingerprint: keyFingerprint(peerKey),
        grantedLevel: "trusted",
      });
    }
    if (options.sharedSkillsUnreadable) {
      harness.getMockShell().getEntityService().listEntities = (): never => {
        throw new Error("the skill store is unavailable");
      };
    }
    const plugin = createA2APlugin(
      {},
      {
        fetch: async (): Promise<Response> => Response.json(peerJwks),
        resolveHostname: resolvePublicHost,
      },
    );
    await harness.installPlugin(plugin);
    harness.getMockShell().getProfileKindRegistry().finalize();
    await plugin.ready?.();
    return { plugin, peer };
  }

  const request = {
    jsonrpc: "2.0",
    id: 7,
    method: "agent/getAuthenticatedExtendedCard",
  };

  async function askForCard(
    brain: { plugin: Plugin; peer: AuthService },
    options: { signed?: boolean; tamper?: boolean } = {},
  ): Promise<Response> {
    const bodyText = JSON.stringify(request);
    const headers = new Headers({ "Content-Type": "application/json" });
    if (options.signed !== false) {
      const key = await brain.peer.getA2ASigningKey();
      await signRequest(
        {
          method: "POST",
          url: "https://local.example/a2a",
          headers,
          body: bodyText,
        },
        key.privateJwk,
        key.keyId,
      );
    }
    return routeOf(brain.plugin, "POST", "/a2a").handler(
      new Request("http://brain/a2a", {
        method: "POST",
        headers,
        body: options.tamper ? `${bodyText} ` : bodyText,
      }),
    );
  }

  async function publicCard(plugin: Plugin): Promise<Record<string, unknown>> {
    const response = await routeOf(
      plugin,
      "GET",
      "/.well-known/agent-card.json",
    ).handler(new Request("http://brain/.well-known/agent-card.json"));
    return cardSchema.parse(await response.json());
  }

  const skillNames = (card: unknown): string[] =>
    cardSchema.parse(card).skills.map(({ name }) => name);

  /** A JSON-RPC answer's result, as the peer reads it. */
  async function resultOf(response: Response): Promise<unknown> {
    return rpcResultSchema.parse(await response.json()).result;
  }

  it("advertises the extended card on the public card, which lists public skills only", async () => {
    const brain = await serving("none");

    const card = await publicCard(brain.plugin);

    expect(card["supportsAuthenticatedExtendedCard"]).toBe(true);
    expect(skillNames(card)).toEqual(["Public Skill"]);
  });

  it("gives a trusted peer its public and shared skills, never restricted ones", async () => {
    const brain = await serving("trusted");

    const response = await askForCard(brain);

    expect(response.status).toBe(200);
    const body = rpcResultSchema.parse(await response.json());
    expect(body.jsonrpc).toBe("2.0");
    expect(body.id).toBe(7);
    expect(skillNames(body.result).sort()).toEqual([
      "Public Skill",
      "Shared Skill",
    ]);
    // Everything else on the card is the public card's.
    const { skills: _extended, ...rest } = cardSchema.parse(body.result);
    const { skills: _public, ...publicRest } = await publicCard(brain.plugin);
    expect(rest).toEqual(publicRest);
  });

  it("gives a trusted peer the public card when its shared skills cannot be read", async () => {
    const brain = await serving("trusted", { sharedSkillsUnreadable: true });

    const response = await askForCard(brain);

    expect(response.status).toBe(200);
    expect(await resultOf(response)).toEqual(await publicCard(brain.plugin));
  });

  it("gives a peer it does not trust exactly the public card", async () => {
    const brain = await serving("none");

    const response = await askForCard(brain);

    expect(response.status).toBe(200);
    expect(await resultOf(response)).toEqual(await publicCard(brain.plugin));
  });

  it("gives an unsigned caller exactly the public card", async () => {
    const brain = await serving("trusted");

    const response = await askForCard(brain, { signed: false });

    expect(await resultOf(response)).toEqual(await publicCard(brain.plugin));
  });

  it("refuses a request whose signature does not verify", async () => {
    const brain = await serving("trusted");

    const response = await askForCard(brain, { tamper: true });

    expect(response.status).toBe(401);
    expect(JSON.stringify(await response.json())).not.toContain("Shared Skill");
  });
});
