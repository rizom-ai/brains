import { isRecord } from "@brains/utils/is-record";
import { describe, expect, it } from "bun:test";
import {
  createHetznerImageBackups,
  deletionDate,
  pruneOffboardBackups,
  type OffboardBackup,
  type OffboardBackupStore,
} from "../src/offboard-backup";

const subject = { handle: "bob", instanceName: "rover-bob", serverId: 42 };

interface Call {
  method: string;
  path: string;
  body?: unknown;
}

/** A Hetzner project with one server and the snapshots made of it. */
function hetzner(serverStatus = "running"): {
  calls: Call[];
  images: Array<Record<string, unknown>>;
  actions: Array<{ command: string; started: string }>;
  server: { status: string };
  fetch: (
    input: string | URL | Request,
    init?: RequestInit,
  ) => Promise<Response>;
} {
  const calls: Call[] = [];
  const images: Array<Record<string, unknown>> = [];
  const server = { status: serverStatus };
  const actions = [
    { command: "create_server", started: "2026-10-01T08:00:00+00:00" },
    { command: "start_server", started: "2026-10-01T08:00:20+00:00" },
  ];
  // Each image reports "creating" once before it becomes available.
  const reads = new Map<number, number>();
  const fetch = async (
    input: string | URL | Request,
    init?: RequestInit,
  ): Promise<Response> => {
    const url = new URL(String(input));
    const method = init?.method ?? "GET";
    const path = url.pathname.replace(/^\/v1\//, "");
    calls.push({
      method,
      path: `${path}${url.search}`,
      ...(typeof init?.body === "string"
        ? { body: JSON.parse(init.body) }
        : {}),
    });
    if (method === "GET" && path === "servers/42")
      return Response.json({ server: { id: 42, status: server.status } });
    if (method === "GET" && path === "servers/42/actions") {
      const page = Number(url.searchParams.get("page") ?? 1);
      return Response.json({
        actions: actions.slice((page - 1) * 2, page * 2),
        meta: {
          pagination: {
            next_page: page * 2 < actions.length ? page + 1 : null,
          },
        },
      });
    }
    if (method === "POST" && path === "servers/42/actions/shutdown") {
      server.status = "off";
      actions.push({
        command: "shutdown_server",
        started: "2026-12-20T08:00:00+00:00",
      });
      return Response.json({ action: { id: 1, status: "running" } });
    }
    if (method === "POST" && path === "servers/42/actions/create_image") {
      const body: unknown = JSON.parse(String(init?.body));
      if (!isRecord(body)) throw new Error("expected a JSON object");
      const image = {
        id: 900 + images.length,
        type: "snapshot",
        status: "creating",
        created: "2026-12-20T08:01:00+00:00",
        description: body["description"],
        labels: body["labels"],
      };
      images.push(image);
      actions.push({
        command: "create_image",
        started: "2026-12-20T08:01:00+00:00",
      });
      return Response.json({ image, action: { id: 2, status: "running" } });
    }
    const one = /^images\/(\d+)$/.exec(path);
    if (one && method === "GET") {
      const id = Number(one[1]);
      const image = images.find((candidate) => candidate["id"] === id);
      const seen = (reads.get(id) ?? 0) + 1;
      reads.set(id, seen);
      if (image && seen > 1 && image["status"] === "creating")
        image["status"] = "available";
      return Response.json({ image });
    }
    if (one && method === "DELETE") {
      const id = Number(one[1]);
      images.splice(
        images.findIndex((candidate) => candidate["id"] === id),
        1,
      );
      return new Response(null, { status: 204 });
    }
    if (method === "GET" && path === "images") {
      const selector = url.searchParams.get("label_selector") ?? "";
      const [key, value] = selector.split("=");
      const matching = images.filter((image) => {
        const labels = image["labels"];
        if (!isRecord(labels)) return false;
        return (
          key !== undefined &&
          key in labels &&
          (value === undefined || labels[key] === value)
        );
      });
      const page = Number(url.searchParams.get("page") ?? 1);
      const perPage = 2;
      return Response.json({
        images: matching.slice((page - 1) * perPage, page * perPage),
        meta: {
          pagination: {
            next_page: page * perPage < matching.length ? page + 1 : null,
          },
        },
      });
    }
    throw new Error(`unexpected ${method} ${path}`);
  };
  return { calls, images, actions, server, fetch };
}

function store(
  fetch: ReturnType<typeof hetzner>["fetch"],
): OffboardBackupStore {
  return createHetznerImageBackups({
    token: "mock",
    fetchImpl: fetch,
    intervalMs: 0,
  });
}

describe("Hetzner image offboard backups", () => {
  it("shuts the server down, waits until it is off and keeps a labeled image that says how to restore it", async () => {
    const provider = hetzner();
    const backup = await store(provider.fetch).capture(subject, "2027-01-19");
    expect(backup).toEqual({
      id: "900",
      handle: "bob",
      serverId: 42,
      deleteAfter: "2027-01-19",
      location: "Hetzner image 900",
    });
    const writes = provider.calls.filter((call) => call.method !== "GET");
    expect(writes.map((call) => call.path)).toEqual([
      "servers/42/actions/shutdown",
      "servers/42/actions/create_image",
    ]);
    expect(writes[1]?.body).toMatchObject({
      type: "snapshot",
      labels: {
        "brains-offboard-handle": "bob",
        "brains-offboard-server": "42",
        "brains-offboard-delete-after": "2027-01-19",
      },
    });
    const sent = writes[1]?.body;
    const description = isRecord(sent) ? String(sent["description"]) : "";
    expect(description).toContain("rover-bob");
    expect(description).toContain("2027-01-19");
    expect(description).toContain("without public networking");
    expect(provider.images[0]?.["status"]).toBe("available");
  });

  it("images an already stopped server without asking it to shut down", async () => {
    const provider = hetzner("off");
    await store(provider.fetch).capture(subject, "2027-01-19");
    expect(
      provider.calls.some((call) => call.path.endsWith("/actions/shutdown")),
    ).toBe(false);
  });

  it("fails without an image when the server never powers off", async () => {
    const provider = hetzner();
    const stuck: typeof provider.fetch = async (input, init) => {
      const response = await provider.fetch(input, init);
      provider.server.status = "running";
      return response;
    };
    const backups = createHetznerImageBackups({
      token: "mock",
      fetchImpl: stuck,
      intervalMs: 0,
      shutdownTimeoutMs: 0,
    });
    await expect(backups.capture(subject, "2027-01-19")).rejects.toThrow(
      "did not power off",
    );
    expect(provider.images).toEqual([]);
  });

  it("fails when the image cannot become available", async () => {
    const provider = hetzner("off");
    const broken: typeof provider.fetch = async (input, init) => {
      const response = await provider.fetch(input, init);
      for (const image of provider.images) image["status"] = "unavailable";
      return response;
    };
    await expect(store(broken).capture(subject, "2027-01-19")).rejects.toThrow(
      "unavailable",
    );
  });

  it("finds this server's finished image, waiting for one still being made", async () => {
    const provider = hetzner("off");
    const backups = store(provider.fetch);
    expect(await backups.find(subject)).toBeUndefined();
    const taken = await backups.capture(subject, "2027-01-19");
    provider.images.push({
      id: 950,
      status: "available",
      labels: {
        "brains-offboard-handle": "alice",
        "brains-offboard-server": "43",
        "brains-offboard-delete-after": "2027-01-19",
      },
    });
    expect(await backups.find(subject)).toEqual(taken);
    if (provider.images[0]) provider.images[0]["status"] = "creating";
    expect(await backups.find(subject)).toEqual(taken);
  });

  it("finds the image deleted last when an expired one has not been pruned yet", async () => {
    const provider = hetzner("off");
    const backups = store(provider.fetch);
    const image = (
      id: number,
      deleteAfter: string,
    ): Record<string, unknown> => ({
      id,
      status: "available",
      labels: {
        "brains-offboard-handle": "bob",
        "brains-offboard-server": "42",
        "brains-offboard-delete-after": deleteAfter,
      },
    });
    provider.images.push(image(960, "2026-12-20"), image(961, "2027-01-19"));
    expect((await backups.find(subject))?.id).toBe("961");
  });

  it("finds the image taken last of two deleted on the same day", async () => {
    const provider = hetzner("off");
    const backups = store(provider.fetch);
    const first = await backups.capture(subject, "2027-01-19");
    const second = await backups.capture(subject, "2027-01-19");
    if (provider.images[1])
      provider.images[1]["created"] = "2026-12-20T19:00:00+00:00";
    expect((await backups.find(subject))?.id).toBe(second.id);
    expect(first.id).not.toBe(second.id);
  });

  it("fails when the server is started while its image is made", async () => {
    const provider = hetzner();
    const started: typeof provider.fetch = async (input, init) => {
      const response = await provider.fetch(input, init);
      if (String(input).endsWith("/actions/create_image"))
        provider.server.status = "running";
      return response;
    };
    await expect(store(started).capture(subject, "2027-01-19")).rejects.toThrow(
      "nothing was deleted",
    );
  });

  describe("the server since its backup", () => {
    const taken = async (): Promise<{
      provider: ReturnType<typeof hetzner>;
      ranSince: () => Promise<boolean>;
    }> => {
      const provider = hetzner();
      const backups = store(provider.fetch);
      const backup = await backups.capture(subject, "2027-01-19");
      return {
        provider,
        ranSince: (): Promise<boolean> => backups.ranSince(subject, backup),
      };
    };

    it("did not run when it stayed off", async () => {
      const { ranSince } = await taken();
      expect(await ranSince()).toBe(false);
    });

    it("may have run when it is on", async () => {
      const { provider, ranSince } = await taken();
      provider.server.status = "running";
      expect(await ranSince()).toBe(true);
    });

    it("ran when it was started and stopped again", async () => {
      const { provider, ranSince } = await taken();
      provider.actions.push(
        { command: "start_server", started: "2026-12-20T12:00:00+00:00" },
        { command: "shutdown_server", started: "2026-12-20T18:00:00+00:00" },
      );
      expect(await ranSince()).toBe(true);
    });

    it("may have run when the provider no longer tells what was done since", async () => {
      const { provider, ranSince } = await taken();
      provider.actions.splice(0, provider.actions.length, {
        command: "shutdown_server",
        started: "2026-12-21T18:00:00+00:00",
      });
      expect(await ranSince()).toBe(true);
      provider.actions.splice(0);
      expect(await ranSince()).toBe(true);
    });

    it("may have run when the image does not say when it was made", async () => {
      const { provider, ranSince } = await taken();
      if (provider.images[0]) delete provider.images[0]["created"];
      expect(await ranSince()).toBe(true);
    });
  });

  it("lists every expired backup across pages and deletes only those", async () => {
    const provider = hetzner();
    const dates = [
      "2026-12-01",
      "2026-12-20",
      "2026-12-21",
      "2027-01-19",
      "bad",
    ];
    provider.images.push(
      ...dates.map((date, index) => ({
        id: 800 + index,
        status: "available",
        labels: {
          "brains-offboard-handle": `user${index}`,
          "brains-offboard-server": String(100 + index),
          "brains-offboard-delete-after": date,
        },
      })),
    );
    const backups = store(provider.fetch);
    const expired = await backups.expired("2026-12-20");
    expect(expired.map((backup) => backup.id)).toEqual(["800", "801"]);
    for (const backup of expired) await backups.remove(backup);
    expect(provider.images.map((image) => image["id"])).toEqual([
      802, 803, 804,
    ]);
  });
});

describe("pruneOffboardBackups", () => {
  const backups = (
    held: OffboardBackup[],
    removed: string[],
  ): OffboardBackupStore => ({
    kind: "Hetzner image",
    find: async (): Promise<undefined> => undefined,
    ranSince: async (): Promise<boolean> => false,
    capture: async (): Promise<never> => {
      throw new Error("not used");
    },
    expired: async (today): Promise<OffboardBackup[]> =>
      held.filter((backup) => backup.deleteAfter <= today),
    remove: async (backup): Promise<void> => {
      removed.push(backup.id);
    },
  });
  const held: OffboardBackup[] = [
    {
      id: "1",
      handle: "alice",
      serverId: 1,
      deleteAfter: "2026-12-19",
      location: "Hetzner image 1",
    },
    {
      id: "2",
      handle: "carol",
      serverId: 2,
      deleteAfter: "2027-01-02",
      location: "Hetzner image 2",
    },
  ];
  const now = (): Date => new Date("2026-12-20T08:00:00Z");

  it("deletes expired backups and keeps the rest", async () => {
    const removed: string[] = [];
    const lines: string[] = [];
    await pruneOffboardBackups({
      backups: backups(held, removed),
      now,
      logger: (line) => lines.push(line),
    });
    expect(removed).toEqual(["1"]);
    expect(lines).toEqual([
      "Deleted expired offboard backup Hetzner image 1 (alice, due 2026-12-19)",
    ]);
  });

  it("only reports in a dry run", async () => {
    const removed: string[] = [];
    const lines: string[] = [];
    await pruneOffboardBackups({
      backups: backups(held, removed),
      now,
      dryRun: true,
      logger: (line) => lines.push(line),
    });
    expect(removed).toEqual([]);
    expect(lines).toEqual([
      "Would delete expired offboard backup Hetzner image 1 (alice, due 2026-12-19)",
    ]);
  });

  it("dates a backup's deletion 30 days after it is taken", () => {
    expect(deletionDate(new Date("2026-12-20T23:30:00Z"))).toBe("2027-01-19");
  });
});
