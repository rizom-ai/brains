import { afterEach, describe, expect, it } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { AuthService, authServicePlugin } from "@brains/auth-service";
import { ENTITY_CHANNELS, a2aPeerTrustChangedChannel } from "@brains/contracts";
import { SYSTEM_CHANNELS, type Plugin } from "@brains/plugins";
import {
  confirmationArgs,
  createPluginHarness,
  expectConfirmation,
} from "@brains/plugins/test";
import { contactApprovalStore } from "../src/lib/contact-approvals";
import { agentEntitySchema, type AgentEntity } from "../src/schemas/agent";
import {
  agentDiscoveryPlugins,
  agentToolsPlugins,
  installAll,
} from "./agent-discovery-plugins";
import { createTestAgent } from "./fixtures/agent";

type Status = AgentEntity["metadata"]["status"];

const cleanups: Array<() => Promise<void>> = [];
afterEach(async () => {
  await Promise.all(cleanups.splice(0).map((cleanup) => cleanup()));
});

/** A brain with an auth service, whose entity writes are announced by hand. */
async function brain(): Promise<{
  auth: AuthService;
  harness: ReturnType<typeof createPluginHarness<Plugin>>;
  trust: (domain: string) => Promise<void>;
  isTrusted: (domain: string) => Promise<boolean>;
  approve: (domain: string) => Promise<void>;
  isApproved: (domain: string) => Promise<boolean>;
  changes: unknown[];
  save: (id: string, status: Status, url?: string) => Promise<void>;
  remove: (id: string) => Promise<void>;
  settle: () => Promise<void>;
}> {
  const storageDir = await mkdtemp(join(tmpdir(), "brains-inbound-trust-"));
  const harness = createPluginHarness<Plugin>({});
  const authPlugin = authServicePlugin({
    storageDir,
    issuer: "https://local.example",
  });
  await harness.installPlugin(authPlugin);
  await installAll(harness, agentDiscoveryPlugins());
  await installAll(harness, agentToolsPlugins());
  cleanups.push(async () => {
    await authPlugin.shutdown?.();
    await harness.reset();
    await rm(storageDir, { recursive: true, force: true });
  });
  const auth = harness.getMockShell().getAuthRegistry().get();
  if (!(auth instanceof AuthService)) throw new Error("Expected an auth");
  const bus = harness.getMockShell().getMessageBus();
  const changes: unknown[] = [];
  bus.subscribe(a2aPeerTrustChangedChannel.name, async (message) => {
    changes.push(message.payload);
    return { success: true };
  });
  const entities = harness.getEntityService();
  const read = (id: string): Promise<AgentEntity | null> =>
    entities.getEntity(
      { entityType: "agent", id, visibilityScope: "restricted" },
      agentEntitySchema,
    );
  const announce = async (type: string, payload: unknown): Promise<void> => {
    await bus.send({ type, payload, sender: "test", broadcast: true });
  };
  const approvals = contactApprovalStore(
    harness.getMockShell().getRuntimeState(),
  );
  return {
    auth,
    harness,
    changes,
    approve: (domain) =>
      approvals.set(domain, { approvedAt: "2026-11-26T00:00:00.000Z" }),
    isApproved: (domain) => approvals.has(domain),
    trust: async (domain): Promise<void> => {
      await auth.grantA2APeerTrust({
        domain,
        keyFingerprint: `key-of-${domain}`,
        grantedLevel: "trusted",
      });
    },
    isTrusted: async (domain) =>
      (await auth.getA2APeerTrust(domain)) !== undefined,
    save: async (id, status, url = `https://${id}/a2a`): Promise<void> => {
      const previous = await read(id);
      const entity = createTestAgent({ id, name: id, url, status });
      if (previous) await entities.updateEntity({ entity });
      else await entities.createEntity({ entity });
      await announce(
        previous ? ENTITY_CHANNELS.updated : ENTITY_CHANNELS.created,
        {
          entityType: "agent",
          entityId: id,
          entity: await read(id),
          ...(previous && { previousMetadata: previous.metadata }),
        },
      );
    },
    remove: async (id): Promise<void> => {
      const entity = await read(id);
      await entities.deleteEntity({ entityType: "agent", id });
      await announce(ENTITY_CHANNELS.deleted, {
        entityType: "agent",
        entityId: id,
        entity,
      });
    },
    settle: () =>
      announce(SYSTEM_CHANNELS.startupContentSettled, {
        timestamp: "2026-12-25T00:00:00.000Z",
      }),
  };
}

describe("a peer's trusted inbound access follows its contact", () => {
  it("ends when the contact is deleted, and only that peer's", async () => {
    const { save, trust, remove, isTrusted, changes } = await brain();
    await save("peer.example", "approved");
    await save("other.example", "approved");
    await trust("peer.example");
    await trust("other.example");

    await remove("peer.example");

    expect(await isTrusted("peer.example")).toBe(false);
    expect(await isTrusted("other.example")).toBe(true);
    // What else follows trust, as Matrix federation does, hears of it.
    expect(changes).toEqual([{ domain: "peer.example", level: "public" }]);
  });

  it("ends when any writer archives the contact, as a file edit or an expired card does", async () => {
    const { save, trust, isTrusted } = await brain();
    await save("peer.example", "discovered");
    await trust("peer.example");

    await save("peer.example", "archived");

    expect(await isTrusted("peer.example")).toBe(false);
  });

  it("ends when the contact is given another address", async () => {
    const { save, trust, isTrusted } = await brain();
    await save("peer.example", "approved");
    await trust("peer.example");

    await save("peer.example", "approved", "https://elsewhere.example/a2a");

    expect(await isTrusted("peer.example")).toBe(false);
  });

  it("stands through every other change to a contact", async () => {
    const { save, trust, isTrusted, changes } = await brain();
    await save("peer.example", "discovered");
    await trust("peer.example");

    await save("peer.example", "discovered");

    expect(await isTrusted("peer.example")).toBe(true);
    expect(changes).toEqual([]);
  });

  it("is not judged before the startup import has brought its contact back", async () => {
    const { save, trust, isTrusted, settle } = await brain();
    await trust("peer.example");
    await trust("other.example");

    // The import writes one contact while the other is still to come.
    await save("other.example", "approved");
    expect(await isTrusted("peer.example")).toBe(true);
    await save("peer.example", "approved");
    await settle();

    expect(await isTrusted("peer.example")).toBe(true);
    expect(await isTrusted("other.example")).toBe(true);
  });

  it("ends at startup when the contact went while the brain was not listening", async () => {
    const { auth, harness, save, trust, isTrusted, settle } = await brain();
    await save("kept.example", "approved");
    await harness.getEntityService().createEntity({
      entity: createTestAgent({
        id: "archived.example",
        name: "Archived",
        url: "https://archived.example/a2a",
        status: "archived",
      }),
    });
    await trust("kept.example");
    await trust("gone.example");
    await trust("archived.example");

    await settle();

    expect(await isTrusted("kept.example")).toBe(true);
    expect((await auth.listA2APeerTrust()).map(({ domain }) => domain)).toEqual(
      ["kept.example"],
    );
  });

  it("cannot be granted to an archived contact", async () => {
    const { harness, save, isTrusted } = await brain();
    await save("peer.example", "archived");

    const result = await harness.executeTool("agent_set_standing", {
      agent: "peer.example",
      level: "trusted",
    });

    expect(result).toMatchObject({ success: false, code: "agent_archived" });
    expect(await isTrusted("peer.example")).toBe(false);
  });
});

describe("this brain's approval to contact a peer follows its contact", () => {
  it("ends when the contact is deleted, so one saved again is not approved", async () => {
    const { save, approve, remove, isApproved } = await brain();
    await save("peer.example", "approved");
    await save("other.example", "approved");
    await approve("peer.example");
    await approve("other.example");

    await remove("peer.example");
    await save("peer.example", "discovered");

    expect(await isApproved("peer.example")).toBe(false);
    expect(await isApproved("other.example")).toBe(true);
  });

  it("ends when any writer archives the contact", async () => {
    const { save, approve, isApproved } = await brain();
    await save("peer.example", "approved");
    await approve("peer.example");

    await save("peer.example", "archived");

    expect(await isApproved("peer.example")).toBe(false);
  });

  it("ends when the contact is edited back to discovered, and does not return with the status", async () => {
    const { save, approve, isApproved } = await brain();
    await save("peer.example", "approved");
    await approve("peer.example");

    await save("peer.example", "discovered");
    expect(await isApproved("peer.example")).toBe(false);

    await save("peer.example", "approved");
    expect(await isApproved("peer.example")).toBe(false);
  });

  it("stands while its entry is still to show it", async () => {
    const { save, approve, isApproved } = await brain();
    await save("peer.example", "discovered");
    await approve("peer.example");

    // A card refresh lands between the approval and the entry that shows it.
    await save("peer.example", "discovered");
    await save("peer.example", "approved");

    expect(await isApproved("peer.example")).toBe(true);
  });

  it("stands through every other change", async () => {
    const { save, approve, isApproved } = await brain();
    await save("peer.example", "approved");
    await approve("peer.example");

    await save("peer.example", "approved", "https://elsewhere.example/a2a");

    expect(await isApproved("peer.example")).toBe(true);
  });

  it("ends at startup when the contact was edited back to discovered meanwhile", async () => {
    const { save, approve, isApproved, settle } = await brain();
    await save("kept.example", "approved");
    await save("edited.example", "discovered");
    await approve("kept.example");
    await approve("edited.example");

    await settle();

    expect(await isApproved("kept.example")).toBe(true);
    expect(await isApproved("edited.example")).toBe(false);
  });

  it("is not judged before the startup import has brought its contact back", async () => {
    const { save, approve, isApproved, settle } = await brain();
    await approve("peer.example");

    await save("other.example", "discovered");
    expect(await isApproved("peer.example")).toBe(true);
    await save("peer.example", "approved");
    await settle();

    expect(await isApproved("peer.example")).toBe(true);
  });

  it("ends at startup when the contact went while the brain was not listening", async () => {
    const { save, approve, isApproved, settle } = await brain();
    await save("kept.example", "approved");
    await approve("kept.example");
    await approve("gone.example");

    await settle();

    expect(await isApproved("kept.example")).toBe(true);
    expect(await isApproved("gone.example")).toBe(false);
  });

  it("ends on a brain with no auth service too", async () => {
    const harness = createPluginHarness<Plugin>({});
    await installAll(harness, agentDiscoveryPlugins());
    cleanups.push(() => harness.reset());
    const approvals = contactApprovalStore(
      harness.getMockShell().getRuntimeState(),
    );
    await approvals.set("gone.example", { approvedAt: "2026-11-26" });

    await harness
      .getMockShell()
      .getMessageBus()
      .send({
        type: SYSTEM_CHANNELS.startupContentSettled,
        payload: { timestamp: "2026-12-25T00:00:00.000Z" },
        sender: "test",
        broadcast: true,
      });

    expect(await approvals.has("gone.example")).toBe(false);
  });
});

describe("archiving a contact whose trust cannot be revoked", () => {
  it("says so and changes nothing, so the contact can be archived again", async () => {
    const { auth, harness, save, trust, isTrusted } = await brain();
    await save("peer.example", "approved");
    await trust("peer.example");
    const approvals = contactApprovalStore(
      harness.getMockShell().getRuntimeState(),
    );
    await approvals.set("peer.example", { approvedAt: "2026-11-26" });
    const revoke = auth.revokeA2APeerTrust.bind(auth);
    auth.revokeA2APeerTrust = async (): Promise<never> => {
      throw new Error("auth database is locked");
    };
    const archive = async (): Promise<unknown> => {
      const confirmation = await harness.executeTool("agent_set_standing", {
        agent: "peer.example",
        contact: "archived",
      });
      expectConfirmation(confirmation);
      return harness.executeTool(
        "agent_set_standing",
        confirmationArgs(confirmation),
      );
    };
    const statusOf = async (): Promise<unknown> =>
      (
        await harness.getEntityService().getEntity({
          entityType: "agent",
          id: "peer.example",
        })
      )?.metadata["status"];

    expect(await archive()).toMatchObject({
      success: false,
      error:
        "peer.example was not archived: its trusted inbound access could not be revoked (auth database is locked). Try again.",
      code: "trust_not_revoked",
    });
    expect(await statusOf()).toBe("approved");
    expect(await approvals.has("peer.example")).toBe(true);

    auth.revokeA2APeerTrust = revoke;
    expect(await archive()).toMatchObject({
      success: true,
      data: { contact: "archived", trustRevoked: true },
    });
    expect(await isTrusted("peer.example")).toBe(false);
    expect(await statusOf()).toBe("archived");
    expect(await approvals.has("peer.example")).toBe(false);
  });
});
