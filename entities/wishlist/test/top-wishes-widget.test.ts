import { describe, expect, it } from "bun:test";
import { createPluginHarness } from "@brains/plugins/test";
import {
  SYSTEM_CHANNELS,
  dashboardWidgetRegisterContract,
  type UserPermissionLevel,
} from "@brains/plugins";
import { z } from "@brains/utils/zod";
import { wishlistPlugin } from "./wishlist-plugin";

interface Registration {
  id: string;
  pluginId: string;
  dataProvider(input: {
    caller: {
      actor: { id: string };
      permission: UserPermissionLevel;
      isAnchor: boolean;
    } | null;
    signal: AbortSignal;
  }): Promise<unknown>;
}

function isRegistration(value: unknown): value is Registration {
  return (
    typeof value === "object" &&
    value !== null &&
    "dataProvider" in value &&
    typeof value.dataProvider === "function"
  );
}

// The Dashboard's top wishes read at the viewer's visibility: a viewer sees
// the wishes they may see, the owner every one.
describe("the top wishes widget", () => {
  it("reads wishes at the viewer's visibility", async () => {
    const harness = createPluginHarness({
      dataDir: "/tmp/test-wishlist-widget",
    });
    const registered: Registration[] = [];
    harness
      .getMockShell()
      .getMessageBus()
      .subscribe(dashboardWidgetRegisterContract.name, async (message) => {
        if (isRegistration(message.payload)) registered.push(message.payload);
        return { success: true };
      });
    await harness.installPlugin(wishlistPlugin());
    await harness.sendMessage(SYSTEM_CHANNELS.pluginsRegistered, {});
    for (const [id, visibility] of [
      ["send-emails", "public"],
      ["board-minutes", "restricted"],
    ] as const) {
      await harness.getEntityService().createEntity({
        entity: {
          id,
          entityType: "wish",
          content: "",
          metadata: {
            title: id,
            status: "new",
            priority: "medium",
            requested: 1,
            slug: id,
          },
          visibility,
        },
      });
    }
    const [widget] = registered;
    if (!widget) throw new Error("No widget registered");
    const load = (permission: UserPermissionLevel): Promise<unknown> =>
      widget.dataProvider({
        caller: { actor: { id: "viewer" }, permission, isAnchor: false },
        signal: new AbortController().signal,
      });

    expect(widget).toMatchObject({ id: "top-wishes", pluginId: "wishlist" });
    expect(await load("public")).toMatchObject({
      digest: { items: [{ label: "Top wish", value: "send-emails · ×1" }] },
    });
    expect(await load("public")).toMatchObject({
      view: {
        blocks: [{ items: [expect.objectContaining({ id: "send-emails" })] }],
      },
    });
    expect(await load("admin")).toMatchObject({
      view: {
        blocks: [
          {
            items: expect.arrayContaining([
              expect.objectContaining({ id: "send-emails" }),
              expect.objectContaining({ id: "board-minutes" }),
            ]),
          },
        ],
      },
    });
    await harness.reset();
  });
});

// A viewer nobody signed in sees the wishlist as it stood before the public
// Dashboard read published work only: every public wish but a declined one,
// as the widget's fixed projection, never a wish's body.
describe("the top wishes widget for a viewer nobody signed in", () => {
  const statuses = ["new", "planned", "in-progress", "done", "declined"];

  async function installed(seeded = statuses): Promise<{
    harness: ReturnType<typeof createPluginHarness>;
    widget: Registration;
  }> {
    const harness = createPluginHarness({
      dataDir: "/tmp/test-wishlist-widget-anonymous",
    });
    const registered: Registration[] = [];
    harness
      .getMockShell()
      .getMessageBus()
      .subscribe(dashboardWidgetRegisterContract.name, async (message) => {
        if (isRegistration(message.payload)) registered.push(message.payload);
        return { success: true };
      });
    await harness.installPlugin(wishlistPlugin());
    await harness.sendMessage(SYSTEM_CHANNELS.pluginsRegistered, {});
    for (const status of seeded) {
      await harness.getEntityService().createEntity({
        entity: {
          id: `wish-${status}`,
          entityType: "wish",
          content: `Secret request body for the ${status} wish`,
          metadata: {
            title: `Wish ${status}`,
            status,
            priority: "medium",
            requested: 1,
            slug: `wish-${status}`,
          },
          visibility: "public",
        },
      });
    }
    const [widget] = registered;
    if (!widget) throw new Error("No widget registered");
    return { harness, widget };
  }

  const itemsOf = (data: unknown): Array<Record<string, unknown>> => {
    const parsed = z
      .object({
        view: z.object({
          blocks: z.array(
            z.object({ items: z.array(z.record(z.string(), z.unknown())) }),
          ),
        }),
      })
      .parse(data);
    return parsed.view.blocks.flatMap((block) => block.items);
  };

  it("lists every public wish but a declined one, as title and count", async () => {
    const { harness, widget } = await installed();
    try {
      const data = await widget.dataProvider({
        caller: null,
        signal: new AbortController().signal,
      });
      const items = itemsOf(data);
      expect(items.map((item) => item["title"]).sort()).toEqual([
        "Wish done",
        "Wish in-progress",
        "Wish new",
        "Wish planned",
      ]);
      for (const item of items) {
        expect(Object.keys(item).sort()).toEqual(["count", "id", "title"]);
      }
      expect(JSON.stringify(data)).not.toContain("Secret request body");
      expect(JSON.stringify(data)).not.toContain("Wish declined");
    } finally {
      await harness.reset();
    }
  });

  it("ranks every wish by requests, then the latest update, before it takes ten", async () => {
    const { harness, widget } = await installed([]);
    try {
      const day = (n: number): string =>
        new Date(Date.UTC(2026, 0, n)).toISOString();
      const add = (
        id: string,
        requested: number,
        updated: number,
        status = "new",
      ): Promise<unknown> =>
        harness.getEntityService().createEntity({
          entity: {
            id,
            entityType: "wish",
            content: "",
            metadata: {
              title: id,
              status,
              priority: id === "low-priority" ? "low" : "high",
              requested,
              slug: id,
            },
            visibility: "public",
            created: day(1),
            updated: day(updated),
          },
        });
      // The oldest is asked for most; the newest are declined or asked once.
      await add("often", 9, 1);
      await add("high-priority", 2, 2);
      await add("low-priority", 2, 3);
      for (const n of [10, 11, 12, 13, 14, 15, 16, 17, 18]) {
        await add(`once-${n}`, 1, n);
        await add(`declined-${n}`, 5, n, "declined");
      }

      const items = itemsOf(
        await widget.dataProvider({
          caller: null,
          signal: new AbortController().signal,
        }),
      );

      expect(items.map((item) => item["title"])).toEqual([
        "often",
        "low-priority",
        "high-priority",
        "once-18",
        "once-17",
        "once-16",
        "once-15",
        "once-14",
        "once-13",
        "once-12",
      ]);
    } finally {
      await harness.reset();
    }
  });

  it("still lists every wish, declined included, to an admin", async () => {
    const { harness, widget } = await installed();
    try {
      const items = itemsOf(
        await widget.dataProvider({
          caller: {
            actor: { id: "owner" },
            permission: "admin",
            isAnchor: true,
          },
          signal: new AbortController().signal,
        }),
      );
      expect(items.map((item) => item["title"]).sort()).toEqual(
        statuses.map((status) => `Wish ${status}`).sort(),
      );
    } finally {
      await harness.reset();
    }
  });

  it("keeps wishes unpublished for every other public reader", async () => {
    const { harness } = await installed();
    try {
      // What a public caller's system_list and system_search ask for.
      expect(
        await harness.getEntityService().listEntities({
          entityType: "wish",
          options: {
            filter: { visibilityScope: "public" },
            publishedOnly: true,
          },
        }),
      ).toEqual([]);
      expect(
        await harness.getEntityService().countEntities({
          entityType: "wish",
          options: {
            filter: { visibilityScope: "public" },
            publishedOnly: true,
          },
        }),
      ).toBe(0);
    } finally {
      await harness.reset();
    }
  });
});
