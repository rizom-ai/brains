import { describe, expect, it } from "bun:test";
import { z } from "@brains/utils/zod";
import { ChangeFeed } from "../src/dav-changes";
import { doc, drive, hrefs, type As } from "./drive";
import { fakeBrain, type FakeBrain } from "./fake-brain";
import { entity } from "./fake-reader";

const PRICING = "---\ntitle: Pricing\n---\nWhat we charge.";

/** A brain with its own entries, a connected brain's record, and two copies of a peer's. */
function library(): FakeBrain {
  return fakeBrain(
    [
      entity("note", "readme", { content: doc("Readme") }),
      entity("post", "first", { content: doc("First") }),
      entity("agent", "peer.example", { content: doc("Peer") }),
      entity("shared-copy", "peer-example--note--pricing", {
        content:
          "---\ntitle: Pricing\naddress: '@peer.example/note/pricing'\n---\nWhat we charge.",
        visibility: "shared",
        metadata: {
          title: "Pricing",
          address: "@peer.example/note/pricing",
          sourceHeader: "title: Pricing",
          sourceState: "active",
        },
      }),
      entity("shared-copy", "peer-example--post--old", {
        content: "",
        visibility: "shared",
        metadata: {
          title: "Old",
          address: "@peer.example/post/old",
          sourceState: "withdrawn",
        },
      }),
    ],
    ["note", "post", "agent", "shared-copy"],
  );
}

const depth1 = { headers: { depth: "1" } };
const admin: As = { level: "admin" };

describe("other brains' entries on the drive", () => {
  it("lays out a shared copy by its address, and leaves connected brains' records and the copies' own folder off", async () => {
    const dav = drive(library());

    const root = await hrefs(await dav("PROPFIND", "/dav/", depth1));
    expect(root).toContain("/dav/%40peer.example/");
    expect(root).toContain("/dav/post/");
    expect(root).not.toContain("/dav/agent/");
    expect(root).not.toContain("/dav/shared-copy/");
    expect(
      await hrefs(await dav("PROPFIND", "/dav/%40peer.example/", depth1)),
    ).toEqual(["/dav/%40peer.example/", "/dav/%40peer.example/note/"]);
    expect(
      await hrefs(await dav("PROPFIND", "/dav/%40peer.example/note/", depth1)),
    ).toEqual([
      "/dav/%40peer.example/note/",
      "/dav/%40peer.example/note/pricing.md",
    ]);

    const read = await dav("GET", "/dav/@peer.example/note/pricing.md");
    expect(read.status).toBe(200);
    expect(await read.text()).toBe(PRICING);
    for (const gone of [
      "/dav/shared-copy/peer-example--note--pricing.md",
      "/dav/agent/peer.example.md",
      "/dav/@peer.example/post/old.md",
      "/dav/@other.example/note/pricing.md",
    ]) {
      expect((await dav("GET", gone, { as: admin })).status).toBe(404);
    }
  });

  it("shows a copy only to those who may see what is shared with this brain", async () => {
    const brain = library();
    brain.entities.forEach((each) => {
      if (each.entityType === "shared-copy") each.visibility = "restricted";
    });
    const dav = drive(brain);

    expect(await hrefs(await dav("PROPFIND", "/dav/", depth1))).not.toContain(
      "/dav/%40peer.example/",
    );
    expect(
      (await dav("GET", "/dav/@peer.example/note/pricing.md")).status,
    ).toBe(404);
  });

  it("refuses every save, delete and new file under a copy's address", async () => {
    const brain = library();
    const dav = drive(brain);

    // Deleted first: a delete just after a refused save keeps the file anyway.
    expect(
      (await dav("DELETE", "/dav/@peer.example/note/pricing.md")).status,
    ).toBe(403);
    expect(
      (
        await dav("PUT", "/dav/@peer.example/note/pricing.md", {
          body: doc("Pricing, changed here"),
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await dav("PUT", "/dav/@peer.example/note/new.md", {
          body: doc("New"),
        })
      ).status,
    ).toBeGreaterThanOrEqual(400);
    expect(brain.updates).toEqual([]);
    expect(brain.creates).toEqual([]);
    expect(brain.deletes).toEqual([]);
  });

  it("tells a sync client that a copy changed as a change under @", async () => {
    const brain = library();
    const feed = new ChangeFeed();
    brain.options.changes = feed;
    const dav = drive(brain);
    const sync = { headers: { "x-brain-sync": "1" } };
    const start = z
      .object({ cursor: z.string() })
      .parse(
        await (await dav("GET", "/dav/.brain/changes?wait=0", sync)).json(),
      );

    feed.record("shared-copy");

    expect(
      await (
        await dav(
          "GET",
          `/dav/.brain/changes?wait=0&since=${start.cursor}`,
          sync,
        )
      ).json(),
    ).toMatchObject({ types: ["@"] });
  });
});
