import { describe, expect, it } from "bun:test";
import { createSilentLogger } from "@brains/test-utils";
import type { FetchLike } from "@brains/utils/fetch-like";
import { z } from "@brains/utils/zod";
import {
  BlueskyClient,
  blueskyLength,
  linkFacets,
} from "../../src/lib/bluesky-client";

interface Call {
  url: string;
  method: string;
  body: unknown;
}

const SESSION = {
  did: "did:plc:abc",
  handle: "ada.bsky.social",
  accessJwt: "access",
  refreshJwt: "refresh",
};

/** A PDS and the public web, answered from memory; every request recorded. */
function fakeNetwork(pages: Record<string, string> = {}): {
  pds: FetchLike;
  web: FetchLike;
  calls: Call[];
} {
  const calls: Call[] = [];
  const pds: FetchLike = async (input, init) => {
    const url = String(input);
    const body =
      typeof init?.body === "string" ? JSON.parse(init.body) : init?.body;
    calls.push({ url, method: init?.method ?? "GET", body });
    if (url.endsWith("com.atproto.server.createSession")) {
      return Response.json(SESSION);
    }
    if (url.endsWith("com.atproto.repo.uploadBlob")) {
      return Response.json({
        blob: {
          $type: "blob",
          ref: { $link: "bafyimage" },
          mimeType: "image/png",
          size: 3,
        },
      });
    }
    if (url.endsWith("com.atproto.repo.createRecord")) {
      return Response.json({
        uri: "at://did:plc:abc/app.bsky.feed.post/3kpost",
        cid: "bafypost",
      });
    }
    return new Response("not found", { status: 404 });
  };
  const web: FetchLike = async (input) => {
    const url = String(input);
    calls.push({ url, method: "GET", body: undefined });
    const page = pages[url];
    return page === undefined
      ? new Response("gone", { status: 404 })
      : new Response(page, { headers: { "content-type": "text/html" } });
  };
  return { pds, web, calls };
}

function client(network: ReturnType<typeof fakeNetwork>): BlueskyClient {
  return new BlueskyClient(
    {
      identifier: "ada.bsky.social",
      appPassword: "app-password",
      pdsEndpoint: "https://pds.example",
    },
    createSilentLogger("bluesky-test"),
    { pdsFetch: network.pds, webFetch: network.web },
  );
}

function createdRecord(calls: Call[]): Record<string, unknown> {
  const call = calls.find((c) => c.url.endsWith("createRecord"));
  if (!call) throw new Error("no post was created");
  const body = z
    .object({
      repo: z.string(),
      collection: z.string(),
      record: z.record(z.string(), z.unknown()),
    })
    .parse(call.body);
  expect(body.repo).toBe("did:plc:abc");
  expect(body.collection).toBe("app.bsky.feed.post");
  return body.record;
}

describe("link facets", () => {
  it("marks each link by its UTF-8 byte range, after multi-byte text", () => {
    const text = "Café ☕ — see https://paperstage.tech/write.";
    const facets = linkFacets(text);
    expect(facets).toHaveLength(1);
    const [facet] = facets;
    const bytes = new TextEncoder().encode(text);
    const linked = new TextDecoder().decode(
      bytes.slice(facet?.index.byteStart, facet?.index.byteEnd),
    );
    expect(linked).toBe("https://paperstage.tech/write");
    expect(facet?.features).toEqual([
      {
        $type: "app.bsky.richtext.facet#link",
        uri: "https://paperstage.tech/write",
      },
    ]);
  });

  it("links a bare domain to its https address, but not an email", () => {
    const facets = linkFacets(
      "Free: paperstage.tech/write, mail ada@example.com",
    );
    expect(facets.map((f) => f.features[0].uri)).toEqual([
      "https://paperstage.tech/write",
    ]);
  });
});

describe("the Bluesky length", () => {
  it("counts graphemes, as Bluesky does", () => {
    expect(blueskyLength("👩‍👩‍👧 é")).toBe(3);
  });
});

describe("publishing to Bluesky", () => {
  it("posts the text with its link facet and a card for the first link", async () => {
    const network = fakeNetwork({
      "https://paperstage.tech/write":
        '<html><head><meta property="og:title" content="Make a talk"><meta property="og:description" content="Write it, play it."></head></html>',
    });
    const result = await client(network).publish(
      "Try it: https://paperstage.tech/write",
      { platform: "bluesky", title: "Try it" },
    );
    const record = createdRecord(network.calls);
    expect(record["$type"]).toBe("app.bsky.feed.post");
    expect(record["text"]).toBe("Try it: https://paperstage.tech/write");
    expect(record["facets"]).toEqual(
      linkFacets("Try it: https://paperstage.tech/write"),
    );
    expect(record["embed"]).toEqual({
      $type: "app.bsky.embed.external",
      external: {
        uri: "https://paperstage.tech/write",
        title: "Make a talk",
        description: "Write it, play it.",
      },
    });
    expect(result).toEqual({
      id: "at://did:plc:abc/app.bsky.feed.post/3kpost",
      url: "https://bsky.app/profile/ada.bsky.social/post/3kpost",
    });
  });

  it("still posts the card from the address when the page can't be read", async () => {
    const network = fakeNetwork();
    await client(network).publish("See https://gone.example/x", {});
    expect(createdRecord(network.calls)["embed"]).toEqual({
      $type: "app.bsky.embed.external",
      external: {
        uri: "https://gone.example/x",
        title: "gone.example",
        description: "",
      },
    });
  });

  it("posts a cover image instead of a card", async () => {
    const network = fakeNetwork();
    await client(network).publish(
      "Look https://paperstage.tech",
      { title: "A picture" },
      { data: new Uint8Array([1, 2, 3]), mimeType: "image/png" },
    );
    expect(createdRecord(network.calls)["embed"]).toEqual({
      $type: "app.bsky.embed.images",
      images: [
        {
          alt: "A picture",
          image: {
            $type: "blob",
            ref: { $link: "bafyimage" },
            mimeType: "image/png",
            size: 3,
          },
        },
      ],
    });
  });

  it("posts plain text without facets or embed", async () => {
    const network = fakeNetwork();
    await client(network).publish("Just words.", {});
    const record = createdRecord(network.calls);
    expect(record["facets"]).toBeUndefined();
    expect(record["embed"]).toBeUndefined();
  });

  it("refuses a post longer than 300 graphemes before posting", async () => {
    const network = fakeNetwork();
    expect(client(network).publish("x".repeat(301), {})).rejects.toThrow(
      "Bluesky posts are at most 300 characters; this one has 301",
    );
    expect(network.calls).toEqual([]);
  });

  it("refuses video and documents, which it can't carry yet", async () => {
    const network = fakeNetwork();
    expect(
      client(network).publish("A video", {}, undefined, undefined, {
        type: "video",
        mimeType: "video/mp4",
        filename: "v.mp4",
        sizeBytes: 1,
        open: async (): Promise<AsyncIterable<Uint8Array>> => ({
          async *[Symbol.asyncIterator](): AsyncGenerator<Uint8Array> {},
        }),
      }),
    ).rejects.toThrow("Bluesky posts can't carry a video yet");
    expect(
      client(network).publish("A deck", {}, undefined, [
        {
          type: "document",
          data: new Uint8Array([1]),
          mimeType: "application/pdf",
          filename: "d.pdf",
        },
      ]),
    ).rejects.toThrow("Bluesky posts can't carry documents");
    expect(network.calls).toEqual([]);
  });
});
