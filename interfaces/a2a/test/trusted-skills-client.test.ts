import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { AuthService, authServicePlugin } from "@brains/auth-service";
import { keyFingerprint, signRequest } from "@brains/http-signatures";
import type { Plugin } from "@brains/plugins";
import { createPluginHarness } from "@brains/plugins/test";
import { createSilentLogger } from "@brains/test-utils";
import type { A2AClientDeps, FetchFn } from "../src/client";
import { fetchTrustedSkills } from "../src/trusted-skills-client";
import { createA2APlugin, resolvePublicHost, routeOf } from "./a2a-plugin";

const SERVING = "serving.example";
const ASKING = "asking.example";

/**
 * This brain asks a peer for the skills it shows only the brains it trusts.
 * The peer is a real brain in this process; only the network between the
 * two is a function that hands each request to the peer's own routes.
 */
describe("asking a peer for its trusted-only skills", () => {
  let harness: ReturnType<typeof createPluginHarness>;
  const tempDirs: string[] = [];

  beforeEach(() => {
    harness = createPluginHarness({
      domain: SERVING,
      logger: createSilentLogger("a2a-trusted-skills"),
    });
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
    const dir = await mkdtemp(join(tmpdir(), "brains-a2a-trusted-"));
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
      examples: [],
    },
    visibility,
  });

  /**
   * The serving brain, trusting the asking brain or not, and the asking
   * brain's client deps: its own key, and a network into the serving brain.
   */
  async function brains(
    options: {
      trusts?: boolean;
      approved?: boolean;
      saved?: "approved" | "archived" | null;
      signs?: boolean;
    } = {},
  ): Promise<{ deps: A2AClientDeps; peerRequests: Request[] }> {
    const asking = new AuthService({
      storageDir: await tempStorageDir(),
      issuer: `https://${ASKING}`,
    });
    const askingJwks = await asking.getJwks();
    const askingKey = askingJwks.keys.find((key) => key.alg === "EdDSA");
    if (!askingKey) throw new Error("Expected the asking brain's A2A key");

    harness.getMockShell().serveHttp();
    await harness.installPlugin(
      authServicePlugin({
        storageDir: await tempStorageDir(),
        issuer: `https://${SERVING}`,
      }),
    );
    harness.addEntities([
      skill("Public Skill", "public"),
      skill("Shared Skill", "shared"),
      skill("Restricted Skill", "restricted"),
    ]);
    if (options.trusts !== false) {
      const local = harness.getMockShell().getAuthRegistry().get();
      if (!(local instanceof AuthService)) throw new Error("Expected auth");
      await local.grantA2APeerTrust({
        domain: ASKING,
        keyFingerprint: keyFingerprint(askingKey),
        grantedLevel: "trusted",
      });
    }
    const serving: Plugin = createA2APlugin(
      {},
      {
        // The serving brain fetches the asking brain's keys to verify it.
        fetch: async (): Promise<Response> => Response.json(askingJwks),
        resolveHostname: resolvePublicHost,
      },
    );
    await harness.installPlugin(serving);
    harness.getMockShell().getProfileKindRegistry().finalize();
    await serving.ready?.();

    const peerRequests: Request[] = [];
    const network: FetchFn = async (url, init) => {
      const request = new Request(url, init);
      peerRequests.push(request.clone());
      const path = new URL(request.url).pathname;
      return routeOf(serving, request.method, path).handler(request);
    };
    const saved = options.saved === undefined ? "approved" : options.saved;
    return {
      peerRequests,
      deps: {
        fetch: network,
        resolveHostname: resolvePublicHost,
        isContactApproved: async () => options.approved !== false,
        entityService: {
          getEntity: async () =>
            saved
              ? {
                  id: SERVING,
                  content: "",
                  metadata: { status: saved, url: `https://${SERVING}/a2a` },
                }
              : null,
        },
        ...(options.signs !== false && {
          requestSigner: async (request): Promise<void> => {
            const key = await asking.getA2ASigningKey();
            await signRequest(request, key.privateJwk, key.keyId);
          },
        }),
      },
    };
  }

  it("gets the skills a trusting peer shows beyond its public card", async () => {
    const { deps } = await brains();

    expect(await fetchTrustedSkills({ agent: SERVING }, deps)).toEqual({
      status: "found",
      skills: [
        {
          id: "shared-skill",
          name: "Shared Skill",
          description: "Shared Skill capability",
          tags: ["shared"],
        },
      ],
    });
  });

  it("finds none at a peer that does not trust this brain", async () => {
    const { deps } = await brains({ trusts: false });

    expect(await fetchTrustedSkills({ agent: SERVING }, deps)).toEqual({
      status: "found",
      skills: [],
    });
  });

  it("asks no peer it has not approved, saved, or cannot sign for", async () => {
    for (const [options, code] of [
      [{ approved: false }, "agent_not_approved"],
      [{ saved: null }, "agent_not_saved"],
      [{ saved: "archived" }, "agent_archived"],
      [{ signs: false }, "unsigned"],
    ] as const) {
      const { deps, peerRequests } = await brains(options);

      expect(await fetchTrustedSkills({ agent: SERVING }, deps)).toEqual({
        status: "refused",
        code,
        error: expect.any(String),
      });
      expect(
        peerRequests.filter((request) => request.method === "POST"),
      ).toEqual([]);
      await harness.getMockShell().getDaemonRegistry().stopPlugin("a2a");
      await harness
        .getMockShell()
        .getDaemonRegistry()
        .stopPlugin("auth-service");
      await harness.reset();
    }
  });

  it("is refused when the peer cannot be reached", async () => {
    const { deps } = await brains();
    const unreachable: A2AClientDeps = {
      ...deps,
      fetch: async (): Promise<Response> => {
        throw new Error("connection refused");
      },
    };

    expect(await fetchTrustedSkills({ agent: SERVING }, unreachable)).toEqual({
      status: "refused",
      code: "agent_card_unavailable",
      error: expect.any(String),
    });
  });
});
