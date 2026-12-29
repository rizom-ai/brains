import { afterEach, describe, expect, it } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { AuthService, authServicePlugin } from "@brains/auth-service";
import { keyFingerprint, signRequest } from "@brains/http-signatures";
import { createPluginHarness } from "@brains/plugins/test";
import { createSilentLogger } from "@brains/test-utils";
import { createA2APlugin, resolvePublicHost, routeOf } from "./a2a-plugin";

/**
 * A signed request is answered at its signer's trust level only when it was
 * signed for this brain: the audience is the brain's own configured origin,
 * never the Host the request arrives with, and one signature is used once.
 */
describe("A2A signature audience", () => {
  const tempDirs: string[] = [];
  let harness: ReturnType<typeof createPluginHarness> | undefined;

  afterEach(async () => {
    if (harness) {
      await harness.getMockShell().getDaemonRegistry().stopPlugin("a2a");
      await harness
        .getMockShell()
        .getDaemonRegistry()
        .stopPlugin("auth-service");
      await harness.reset();
      harness = undefined;
    }
    await Promise.all(
      tempDirs
        .splice(0)
        .map((dir) => rm(dir, { recursive: true, force: true })),
    );
  });

  async function tempStorageDir(): Promise<string> {
    const dir = await mkdtemp(join(tmpdir(), "brains-a2a-audience-"));
    tempDirs.push(dir);
    return dir;
  }

  /** This brain, trusting remote.example, and the levels it answered at. */
  async function trustingBrain(options: { domain?: string } = {}): Promise<{
    post: (request: Request) => Promise<Response>;
    levels: string[];
    remote: AuthService;
  }> {
    const brain = createPluginHarness({
      logger: createSilentLogger("a2a-audience"),
      ...(options.domain ? { domain: options.domain } : {}),
    });
    harness = brain;
    brain.getMockShell().serveHttp();
    await brain.installPlugin(
      authServicePlugin({
        storageDir: await tempStorageDir(),
        issuer: "https://local.example",
      }),
    );
    const levels: string[] = [];
    brain.setAgentService({
      chat: async (_message, _conversationId, context) => {
        levels.push(context?.userPermissionLevel ?? "public");
        return {
          text: "ok",
          usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
        };
      },
      confirmPendingAction: async () => ({
        text: "ok",
        usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
      }),
      invalidateAgent: () => {},
    });

    const remote = new AuthService({
      storageDir: await tempStorageDir(),
      issuer: "https://remote.example",
    });
    const remoteJwks = await remote.getJwks();
    const remoteKey = remoteJwks.keys.find((key) => key.alg === "EdDSA");
    if (!remoteKey) throw new Error("Expected remote A2A public key");
    const localAuth = brain.getMockShell().getAuthRegistry().get();
    if (!(localAuth instanceof AuthService)) {
      throw new Error("Expected active auth service");
    }
    await localAuth.grantA2APeerTrust({
      domain: "remote.example",
      keyFingerprint: keyFingerprint(remoteKey),
      grantedLevel: "trusted",
    });

    const plugin = createA2APlugin(
      {},
      {
        fetch: async (): Promise<Response> => Response.json(remoteJwks),
        resolveHostname: resolvePublicHost,
      },
    );
    await brain.installPlugin(plugin);
    const route = routeOf(plugin, "POST", "/a2a");
    return {
      post: async (request): Promise<Response> => route.handler(request),
      levels,
      remote,
    };
  }

  /** What remote.example sends to a brain whose card names `audience`. */
  async function signedBy(
    signer: AuthService,
    audience: string,
  ): Promise<{ headers: Headers; body: string }> {
    const body = JSON.stringify({
      jsonrpc: "2.0",
      id: crypto.randomUUID(),
      method: "message/send",
      params: {
        message: {
          kind: "message",
          messageId: crypto.randomUUID(),
          role: "user",
          parts: [{ kind: "text", text: "hello" }],
        },
      },
    });
    const headers = new Headers({ "Content-Type": "application/json" });
    const key = await signer.getA2ASigningKey();
    await signRequest(
      { method: "POST", url: `${audience}/a2a`, headers, body },
      key.privateJwk,
      key.keyId,
    );
    return { headers, body };
  }

  /** The signed bytes as they reach this brain's internal hop. */
  function arriving(
    signed: { headers: Headers; body: string },
    extraHeaders: Record<string, string> = {},
  ): Request {
    const headers = new Headers(signed.headers);
    Object.entries(extraHeaders).forEach(([name, value]) =>
      headers.set(name, value),
    );
    return new Request("http://localhost:8080/a2a", {
      method: "POST",
      headers,
      body: signed.body,
    });
  }

  it("refuses a peer's request signed for another brain and replayed with that brain's Host", async () => {
    const brain = await trustingBrain({ domain: "brain.example.com" });
    // remote.example signed this for evil.example; evil.example replays it.
    const signed = await signedBy(brain.remote, "https://evil.example");

    const response = await brain.post(
      arriving(signed, {
        host: "evil.example",
        "x-forwarded-proto": "https",
      }),
    );

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: "Invalid HTTP signature" });
    expect(brain.levels).toEqual([]);
  });

  it("verifies a request signed for the brain's domain, whatever Host the internal hop carries", async () => {
    const brain = await trustingBrain({ domain: "brain.example.com" });
    const signed = await signedBy(brain.remote, "https://brain.example.com");

    const response = await brain.post(arriving(signed));

    expect(response.status).toBe(200);
    expect(brain.levels).toEqual(["trusted"]);
  });

  it("verifies a request signed for the brain's auth issuer", async () => {
    const brain = await trustingBrain();
    const signed = await signedBy(brain.remote, "https://local.example");

    const response = await brain.post(
      arriving(signed, { host: "local.example", "x-forwarded-proto": "https" }),
    );

    expect(response.status).toBe(200);
    expect(brain.levels).toEqual(["trusted"]);
  });

  it("answers one signed request once, refusing the same bytes sent again", async () => {
    const brain = await trustingBrain({ domain: "brain.example.com" });
    const signed = await signedBy(brain.remote, "https://brain.example.com");

    const first = await brain.post(arriving(signed));
    const replayed = await brain.post(arriving(signed));

    expect(first.status).toBe(200);
    expect(replayed.status).toBe(401);
    expect(await replayed.json()).toEqual({ error: "Invalid HTTP signature" });
    expect(brain.levels).toEqual(["trusted"]);
  });
});
