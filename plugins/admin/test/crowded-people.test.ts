import { afterEach, describe, expect, it } from "bun:test";
import { authServiceOf, authServicePlugin } from "@brains/auth-service";
import type { Plugin } from "@brains/plugins";
import { createMockShell, createTempDataDir } from "@brains/plugins/test";
import { z } from "@brains/utils/zod";
import {
  administrationTab,
  adminActor,
  captureAdminWorkspaces,
} from "./studio-workspace-test-helpers";

const authPlugins: Plugin[] = [];

afterEach(async () => {
  for (const plugin of authPlugins.splice(0)) await plugin.shutdown?.();
});

const TABS = ["people", "groups", "invitations", "audit"] as const;
type Tab = (typeof TABS)[number];

/** Administration of a brain whose people have these names. */
async function administered(names: readonly string[]): Promise<{
  page(tab: Tab, query?: Record<string, unknown>): Promise<unknown>;
  userIds: string[];
}> {
  const shell = createMockShell({ domain: "brain.test" });
  shell.getChannelRegistry().registerDescriptor("test", {
    type: "manual-test",
    displayName: "Manual test",
    subjectLabel: "Address",
    manualDelivery: true,
  });
  shell.getChannelRegistry().finalize();
  const auth = authServicePlugin({
    storageDir: await createTempDataDir("brains-crowded-people-"),
  });
  authPlugins.push(auth);
  await auth.register(shell);
  const service = authServiceOf(shell.getAuthRegistry());
  await service.initialize();
  const userIds = await names.reduce<Promise<string[]>>(
    async (made, displayName) => [
      ...(await made),
      (await service.createUser({ displayName, role: "trusted" })).userId,
    ],
    Promise.resolve([]),
  );
  const registrations = await captureAdminWorkspaces(shell);
  return {
    page: async (tab, query = {}) =>
      administrationTab(registrations, tab).dataProvider(adminActor, query),
    userIds,
  };
}

function findById(value: unknown, id: string): unknown {
  if (value === null || typeof value !== "object") return undefined;
  if (Reflect.get(value, "id") === id) return value;
  return Object.values(value)
    .map((child) => findById(child, id))
    .find((found) => found !== undefined);
}

const rosterSchema = z.object({
  items: z.array(z.object({ id: z.string(), title: z.string() })),
});
const roster = (page: unknown): z.output<typeof rosterSchema>["items"] =>
  rosterSchema.parse(findById(page, "people-roster")).items;

const numbered = (count: number): string[] =>
  Array.from(
    { length: count },
    (_, index) => `Person ${String(index + 1).padStart(3, "0")}`,
  );

describe("Administration, whoever is in it", () => {
  it("opens every tab when one person's name is longer than a label", async () => {
    const { page } = await administered(["Ada", "M".repeat(200), "Zoe"]);

    for (const tab of TABS) {
      expect(JSON.stringify(await page(tab))).toContain("administration-tabs");
    }
    expect(roster(await page("people"))).toMatchObject([
      { title: "Ada" },
      { title: "M".repeat(200) },
      { title: "Zoe" },
    ]);
  });

  it("opens every tab with more than a hundred people, and offers each of them", async () => {
    const { page, userIds } = await administered(numbered(101));

    for (const tab of TABS) {
      expect(JSON.stringify(await page(tab))).toContain("administration-tabs");
    }
    const linkForm = JSON.stringify(
      findById(await page("people"), "people-peers"),
    );
    const activity = JSON.stringify(
      findById(await page("audit"), "audit-filters"),
    );
    for (const userId of userIds) {
      expect(linkForm).toContain(userId);
      expect(activity).toContain(userId);
    }
  });

  it("pages the roster, so nobody is out of an admin's reach", async () => {
    const { page } = await administered(numbered(230));

    const pages = await Promise.all(
      [0, 100, 200].map((offset) => page("people", { offset })),
    );
    expect(pages.map((shown) => roster(shown).length)).toEqual([100, 100, 30]);
    expect(
      pages.flatMap((shown) => roster(shown).map(({ title }) => title)),
    ).toEqual(numbered(230));
    expect(findById(pages[1], "people-pages")).toMatchObject({
      pagination: { offset: 100, limit: 100, total: 230 },
    });
  });

  it("opens the invitation of a brain that goes by a long name", async () => {
    const { page } = await administered(["Ada"]);
    const displayName = "Harbor ".repeat(40).trim();
    const invite = JSON.stringify(
      findById(
        await page("invitations", { peerId: "peer:harbor", displayName }),
        "invitation-delivery",
      ),
    );
    expect(invite).toContain(displayName);
  });

  it("offers no pages while everyone fits on one", async () => {
    const { page } = await administered(numbered(3));
    expect(findById(await page("people"), "people-pages")).toBeUndefined();
  });
});
