import { describe, expect, it } from "bun:test";
import {
  a2aEntryResolveContract,
  connectedBrainsContract,
  ENTITY_CHANNELS,
  entryLinkResolveContract,
  SHARED_COPY_ENTITY_TYPE,
} from "@brains/contracts";
import type { Plugin } from "@brains/plugins";
import { createPluginHarness } from "@brains/plugins/test";
import { z } from "@brains/utils/zod";
import { contactApprovalStore } from "../src/lib/contact-approvals";
import {
  agentDiscoveryPlugins,
  installAll,
  sharedCopyPlugins,
} from "./agent-discovery-plugins";
import { createTestAgent } from "./fixtures/agent";

type Harness = ReturnType<typeof createPluginHarness<Plugin>>;

/** A brain that keeps three agents: one approved, one archived, one only discovered. */
async function connectedBrain(): Promise<Harness> {
  const harness = createPluginHarness<Plugin>({});
  await installAll(harness, agentDiscoveryPlugins());
  const service = harness.getEntityService();
  const approvals = contactApprovalStore(
    harness.getMockShell().getRuntimeState(),
  );
  const saved: Array<{
    id: string;
    name: string;
    status: "approved" | "archived" | "discovered";
    shownAs?: string;
  }> = [
    { id: "yeehaa.io", name: "Yeehaa", status: "approved", shownAs: "Jan" },
    { id: "rizom.ai", name: "Rizom", status: "approved" },
    { id: "old.example", name: "Old", status: "archived" },
    { id: "new.example", name: "New", status: "discovered" },
  ];
  for (const agent of saved) {
    await service.createEntity({
      entity: createTestAgent({ ...agent, url: `https://${agent.id}/a2a` }),
    });
  }
  for (const domain of ["yeehaa.io", "rizom.ai", "old.example"]) {
    await approvals.set(domain, { approvedAt: "2026-12-07" });
  }
  return harness;
}

async function ask(
  harness: Harness,
  type: string,
  payload: Record<string, unknown>,
): Promise<unknown> {
  return harness.getMockShell().getMessageBus().send({
    type,
    payload,
    sender: "webdav",
  });
}

describe("the brains a person may link to", () => {
  it("are the approved brains this brain keeps and has not archived, by domain and the name it shows", async () => {
    const harness = await connectedBrain();

    const response = await ask(harness, connectedBrainsContract.name, {
      userPermissionLevel: "admin",
    });

    expect(response).toEqual({
      success: true,
      data: {
        brains: [
          { domain: "rizom.ai", name: "Rizom" },
          { domain: "yeehaa.io", name: "Jan" },
        ],
      },
    });
  });
});

describe("following a link to another brain's entry, as the brain answers it", () => {
  it("asks the brain the address names, through A2A", async () => {
    const harness = await connectedBrain();
    const asked: unknown[] = [];
    harness.subscribe<unknown, unknown>(
      a2aEntryResolveContract.name,
      async (message) => {
        asked.push(message.payload);
        return {
          success: true,
          data: {
            status: "found",
            entry: {
              entityType: "post",
              id: "tea",
              title: "Tea",
              url: "https://yeehaa.io/essays/tea",
            },
          },
        };
      },
    );

    const response = await ask(harness, entryLinkResolveContract.name, {
      address: "@yeehaa.io/post/tea",
      userPermissionLevel: "trusted",
    });

    expect(response).toEqual({
      success: true,
      data: {
        status: "found",
        title: "Tea",
        url: "https://yeehaa.io/essays/tea",
      },
    });
    expect(asked).toEqual([
      { brain: "yeehaa.io", entityType: "post", id: "tea" },
    ]);
  });
});

describe("links to other brains' entries, when what links to them is saved", () => {
  /** What A2A was asked to resolve, answering every ask with a page. */
  function resolving(harness: Harness): unknown[] {
    const asked: unknown[] = [];
    harness.subscribe<unknown, unknown>(
      a2aEntryResolveContract.name,
      async (message) => {
        asked.push(message.payload);
        return {
          success: true,
          data: {
            status: "found",
            entry: {
              entityType: "note",
              id: "x",
              title: "X",
              url: "https://yeehaa.io/x",
            },
          },
        };
      },
    );
    return asked;
  }

  it("asks only brains this brain is connected with, so a visitor's text asks no one", async () => {
    const harness = await connectedBrain();
    const asked = resolving(harness);

    // A contact form's record: restricted, written by a visitor.
    await harness.getEntityService().createEntity({
      entity: {
        id: "contact-1",
        entityType: "base",
        content: [
          "[[@127.0.0.1:8443/note/x]] [[@169.254.169.254/note/y]]",
          "[[@stranger.example/note/z]] [[@new.example/note/w]]",
          "[[@old.example/note/v]] [[@yeehaa.io/note/x]]",
        ].join("\n"),
        metadata: {},
        visibility: "restricted",
        created: "2026-12-07T00:00:00.000Z",
        updated: "2026-12-07T00:00:00.000Z",
      },
    });
    await harness
      .getMockShell()
      .getMessageBus()
      .send({
        type: ENTITY_CHANNELS.created,
        payload: { entityType: "base", entityId: "contact-1" },
        sender: "entity-service",
        broadcast: true,
      });

    expect(asked).toEqual([
      { brain: "yeehaa.io", entityType: "note", id: "x", shared: true },
    ]);
  });

  it("re-asks daily only about links to brains still connected", async () => {
    const harness = await connectedBrain();
    const asked = resolving(harness);
    const check = harness
      .getMockShell()
      .getRecurringCheck("agent-discovery:entry-link-refresh");
    if (!check) throw new Error("No entry-link refresh");
    const store = harness.getMockShell().getRuntimeState().scoped({
      namespace: "agent-discovery.entry-links",
      schema: z.unknown(),
    });
    for (const address of [
      "@169.254.169.254/note/y",
      "@old.example/note/v",
      "@yeehaa.io/note/x",
    ]) {
      await store.set(address, {
        status: "unreachable",
        resolvedAt: "2026-12-06T00:00:00.000Z",
      });
    }

    await check.run({ signal: new AbortController().signal });

    expect(asked).toEqual([
      { brain: "yeehaa.io", entityType: "note", id: "x", shared: true },
    ]);
  });
});

describe("links to other brains' entries, rechecked daily", () => {
  it("are asked about with shared entries, and one that stops resolving is flagged in the Inbox, not removed", async () => {
    const harness = await connectedBrain();
    let shared = true;
    const asked: unknown[] = [];
    harness.subscribe<unknown, unknown>(
      a2aEntryResolveContract.name,
      async (message) => {
        asked.push(message.payload);
        return {
          success: true,
          data: shared
            ? {
                status: "shared",
                entity: {
                  entityType: "note",
                  id: "pricing",
                  markdown: "---\ntitle: Pricing\n---\nWhat we charge.",
                  contentHash: "hash",
                  attestation: {
                    signedAt: "2026-12-07T00:00:00.000Z",
                    keyId: "https://yeehaa.io/.well-known/jwks.json#k1",
                    signature: "c2lnbmVk",
                  },
                },
              }
            : { status: "not-found" },
        };
      },
    );
    const check = harness
      .getMockShell()
      .getRecurringCheck("agent-discovery:entry-link-refresh");
    if (!check) throw new Error("No entry-link refresh");
    const store = harness.getMockShell().getRuntimeState().scoped({
      namespace: "agent-discovery.entry-links",
      schema: z.unknown(),
    });
    await store.set("@yeehaa.io/note/pricing", {
      status: "found",
      title: "Pricing",
      url: "https://yeehaa.io/pricing",
      resolvedAt: "2026-12-06T00:00:00.000Z",
    });

    const first = await check.run({ signal: new AbortController().signal });
    shared = false;
    const second = await check.run({ signal: new AbortController().signal });

    expect(first).toEqual({ alerts: [] });
    expect(asked[0]).toEqual({
      brain: "yeehaa.io",
      entityType: "note",
      id: "pricing",
      shared: true,
    });
    expect(second.alerts).toEqual([
      {
        dedupeKey: expect.stringContaining("@yeehaa.io/note/pricing"),
        title: "A link to another brain's entry stopped resolving",
        body: expect.stringContaining("Pricing (@yeehaa.io/note/pricing)"),
      },
    ]);
    expect(await store.get("@yeehaa.io/note/pricing")).toMatchObject({
      status: "not-found",
    });
  });
});

describe("following a link from an editor that can show an entry's text", () => {
  const signed = {
    entityType: "note",
    id: "pricing",
    markdown: "---\ntitle: Pricing\n---\nWhat we charge.",
    contentHash: "hash",
    attestation: {
      signedAt: "2026-12-07T00:00:00.000Z",
      keyId: "https://yeehaa.io/.well-known/jwks.json#k1",
      signature: "c2lnbmVk",
    },
  };

  /** A brain holding a copy of yeehaa.io's pricing note, and what A2A was asked. */
  async function holding(
    sourceState: "active" | "withdrawn",
  ): Promise<{ harness: Harness; asked: unknown[] }> {
    const harness = await connectedBrain();
    await installAll(harness, sharedCopyPlugins());
    await harness.getEntityService().createEntity({
      entity: {
        id: "yeehaa-io--note--pricing",
        entityType: SHARED_COPY_ENTITY_TYPE,
        content: "What we charge.",
        metadata: {
          title: "Pricing",
          address: "@yeehaa.io/note/pricing",
          sourceState,
          sourceContentHash: "hash",
          receivedAt: "2026-12-07T00:00:00.000Z",
          sourceSignedAt: "2026-12-07T00:00:00.000Z",
          sourceKeyId: "https://yeehaa.io/.well-known/jwks.json#k1",
          sourceSignature: "c2lnbmVk",
        },
        visibility: "shared",
        created: "2026-12-07T00:00:00.000Z",
        updated: "2026-12-07T00:00:00.000Z",
      },
    });
    const asked: unknown[] = [];
    harness.subscribe<{ shared?: boolean }, unknown>(
      a2aEntryResolveContract.name,
      async (message) => {
        asked.push(message.payload);
        return {
          success: true,
          data: message.payload.shared
            ? { status: "shared", entity: signed }
            : { status: "not-found" },
        };
      },
    );
    return { harness, asked };
  }

  it("answers from the copy held here, asking no brain", async () => {
    const { harness, asked } = await holding("active");

    const response = await ask(harness, entryLinkResolveContract.name, {
      address: "@yeehaa.io/note/pricing#Rates",
      userPermissionLevel: "trusted",
      readable: true,
    });

    expect(response).toEqual({
      success: true,
      data: {
        status: "copy",
        title: "Pricing",
        path: "@yeehaa.io/note/pricing.md",
        copyId: "yeehaa-io--note--pricing",
      },
    });
    expect(asked).toEqual([]);
  });

  it("does not show the copy to a person who may not see it, nor ask for shared text for them", async () => {
    const { harness, asked } = await holding("active");

    const response = await ask(harness, entryLinkResolveContract.name, {
      address: "@yeehaa.io/note/pricing",
      userPermissionLevel: "public",
      readable: true,
    });

    expect(response).toEqual({ success: true, data: { status: "not-found" } });
    expect(asked).toEqual([
      { brain: "yeehaa.io", entityType: "note", id: "pricing" },
    ]);
  });

  it("does not count a withdrawn copy, and shows the text a trusted brain shares", async () => {
    const { harness, asked } = await holding("withdrawn");

    const response = await ask(harness, entryLinkResolveContract.name, {
      address: "@yeehaa.io/note/pricing",
      userPermissionLevel: "trusted",
      readable: true,
    });

    expect(response).toEqual({
      success: true,
      data: {
        status: "shared",
        title: "Pricing",
        text: "---\ntitle: Pricing\n---\nWhat we charge.",
      },
    });
    expect(asked).toEqual([
      { brain: "yeehaa.io", entityType: "note", id: "pricing", shared: true },
    ]);
  });

  it("answers an editor from before with pages only", async () => {
    const { harness, asked } = await holding("active");

    const response = await ask(harness, entryLinkResolveContract.name, {
      address: "@yeehaa.io/note/pricing",
      userPermissionLevel: "trusted",
    });

    expect(response).toEqual({ success: true, data: { status: "not-found" } });
    expect(asked).toEqual([
      { brain: "yeehaa.io", entityType: "note", id: "pricing" },
    ]);
  });
});
