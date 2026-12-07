import { describe, expect, it } from "bun:test";
import {
  a2aEntryResolveContract,
  connectedBrainsContract,
  entryLinkResolveContract,
} from "@brains/contracts";
import type { Plugin } from "@brains/plugins";
import { createPluginHarness } from "@brains/plugins/test";
import { contactApprovalStore } from "../src/lib/contact-approvals";
import { agentDiscoveryPlugins, installAll } from "./agent-discovery-plugins";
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
