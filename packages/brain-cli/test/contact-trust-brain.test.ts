import { afterAll, beforeAll, expect, it } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { App } from "@brains/app";
import { authServiceOf, type AuthService } from "@brains/auth-service";
import type { Shell } from "@brains/core";
import { withinTime } from "@brains/utils/within-time";
import { createFullPresetApp } from "./helpers/full-preset-app";

/**
 * One whole brain whose contacts change in ways no trust tool hears of: the
 * peers it trusted lose their way in through the entity events alone.
 */

let directory: string;
let app: App;
let shell: Shell;
let auth: AuthService;

beforeAll(async () => {
  directory = await mkdtemp(join(tmpdir(), "contact-trust-"));
  app = createFullPresetApp(directory);
  await app.initialize({ mode: "startup-check" });
  shell = app.getShell();
  auth = authServiceOf(shell.getAuthRegistry());
}, 60_000);

afterAll(async () => {
  await app.stop();
  await rm(directory, { recursive: true, force: true });
});

const agentFile = (domain: string, status: string): string => `---
name: Peer
kind: person
brainName: Peer Brain
url: https://${domain}/a2a
status: ${status}
discoveredAt: "2026-12-01T00:00:00.000Z"
---

## About

A peer.

## Skills

## Notes
`;

/** Write an agent as directory sync does: from the text of its file. */
async function importFile(domain: string, status: string): Promise<void> {
  const entities = shell.getEntityService();
  const content = agentFile(domain, status);
  const { metadata } = entities.deserializeEntity(content, "agent");
  const now = new Date().toISOString();
  await entities.upsertEntity({
    entity: {
      id: domain,
      entityType: "agent",
      content,
      metadata: metadata ?? {},
      contentHash: "",
      visibility: "public",
      created: now,
      updated: now,
    },
  });
}

async function trustedPeer(domain: string): Promise<void> {
  await importFile(domain, "discovered");
  await auth.grantA2APeerTrust({
    domain,
    keyFingerprint: `key-of-${domain}`,
    grantedLevel: "trusted",
  });
}

async function untrusted(domain: string): Promise<boolean> {
  if ((await auth.getA2APeerTrust(domain)) === undefined) return true;
  await Bun.sleep(20);
  return untrusted(domain);
}

it("takes trust from a peer whose contact was deleted or archived in its file", async () => {
  await trustedPeer("deleted.example");
  await trustedPeer("archived.example");
  await trustedPeer("kept.example");

  await shell
    .getEntityService()
    .deleteEntity({ entityType: "agent", id: "deleted.example" });
  await importFile("archived.example", "archived");
  await importFile("kept.example", "discovered");

  expect(await withinTime(3_000, () => untrusted("deleted.example"))).toBe(
    true,
  );
  expect(await withinTime(3_000, () => untrusted("archived.example"))).toBe(
    true,
  );
  expect(await auth.getA2APeerTrust("kept.example")).toBeDefined();
}, 20_000);
