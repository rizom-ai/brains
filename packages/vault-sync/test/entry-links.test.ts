import { afterEach, describe, expect, it } from "bun:test";
import type { HttpResponse } from "../src";
import { connect, fresh, type Synced } from "../src/test";

let synced: Synced | undefined;
afterEach(async () => synced?.brain.close());

const json = (body: unknown, status = 200): HttpResponse => ({
  status,
  headers: { "content-type": "application/json" },
  body: new TextEncoder().encode(JSON.stringify(body)),
});

/** Answer the drive calls under `.brain/<call>` with this; everything else as it is. */
function answering(
  made: Synced,
  call: string,
  answer: (url: URL) => HttpResponse,
): URL[] {
  const asked: URL[] = [];
  const reachable = made.brain.fetch;
  made.brain.fetch = async (request): Promise<HttpResponse> => {
    if (!request.url.includes(`/.brain/${call}`)) return reachable(request);
    const url = new URL(request.url);
    asked.push(url);
    return answer(url);
  };
  return asked;
}

/**
 * A sync client links to other brains' entries: it reads the brains its
 * person may link to, and follows a link to one of their entries to its page.
 */
describe("the brains a vault may link to", () => {
  it("are the brains the brain is connected with, by domain and name", async () => {
    synced = await fresh();
    await connect(synced);
    answering(synced, "brains", () =>
      json({ brains: [{ domain: "yeehaa.io", name: "Yeehaa" }] }),
    );

    expect(await synced.engine.brains()).toEqual({
      status: "ok",
      brains: [{ domain: "yeehaa.io", name: "Yeehaa" }],
    });
  });

  it("are none on a brain connected with none", async () => {
    synced = await fresh();
    await connect(synced);

    expect(await synced.engine.brains()).toEqual({
      status: "ok",
      brains: [],
    });
  });

  it("says when the brain is from before it could tell", async () => {
    synced = await fresh();
    await connect(synced);
    answering(synced, "brains", () => json("Not found", 404));

    expect(await synced.engine.brains()).toEqual({ status: "old-brain" });
  });
});

describe("following a link to another brain's entry", () => {
  it("answers the entry's title and page", async () => {
    synced = await fresh();
    await connect(synced);
    const asked = answering(synced, "resolve", () =>
      json({
        status: "found",
        title: "Tea Ceremonies",
        url: "https://yeehaa.io/essays/tea",
      }),
    );

    expect(await synced.engine.resolve("@yeehaa.io/post/tea")).toEqual({
      status: "found",
      title: "Tea Ceremonies",
      url: "https://yeehaa.io/essays/tea",
    });
    expect(asked[0]?.searchParams.get("address")).toBe("@yeehaa.io/post/tea");
    // An editor that cannot show an entry's text is answered with pages only.
    expect(asked[0]?.searchParams.has("readable")).toBe(false);
  });

  it("says when the brain shows no such entry, when it did not answer, and when the brain is too old to ask", async () => {
    synced = await fresh();
    await connect(synced);
    answering(synced, "resolve", (url) => {
      const address = url.searchParams.get("address");
      if (address === "@yeehaa.io/post/draft") {
        return json({ status: "not-found" }, 404);
      }
      if (address === "@slow.example/post/x") {
        return json({ status: "not-answering" });
      }
      return { status: 404, headers: {}, body: new Uint8Array() };
    });

    expect(await synced.engine.resolve("@yeehaa.io/post/draft")).toEqual({
      status: "not-found",
    });
    expect(await synced.engine.resolve("@slow.example/post/x")).toEqual({
      status: "not-answering",
    });
    expect(await synced.engine.resolve("@old.example/post/x")).toEqual({
      status: "old-brain",
    });
  });

  it("takes no page that is not a web page, since the editor opens it", async () => {
    synced = await fresh();
    await connect(synced);
    answering(synced, "resolve", () =>
      json({
        status: "found",
        title: "Bait",
        url: "javascript:alert(document.cookie)",
      }),
    );

    expect(await synced.engine.resolve("@evil.example/note/x")).toEqual({
      status: "unavailable",
    });
  });

  it("is asked of a real brain, which takes a brain it cannot reach as not answering", async () => {
    synced = await fresh();
    await connect(synced);

    expect(await synced.engine.resolve("@yeehaa.io/post/tea")).toEqual({
      status: "not-answering",
    });
  });
});

describe("following a link from an editor that can show an entry's text", () => {
  it("says so, and is answered with a copy held here or a shared entry's text", async () => {
    synced = await fresh();
    await connect(synced);
    const asked = answering(synced, "resolve", (url) =>
      url.searchParams.get("address") === "@peer.example/note/pricing"
        ? json({
            status: "shared",
            title: "Pricing",
            text: "---\ntitle: Pricing\n---\nWhat we charge.",
          })
        : json({
            status: "copy",
            title: "Tea Ceremonies",
            path: "@yeehaa.io/post/tea.md",
            copyId: "yeehaa-io--post--tea",
          }),
    );

    expect(
      await synced.engine.resolve("@peer.example/note/pricing", {
        readable: true,
      }),
    ).toEqual({
      status: "shared",
      title: "Pricing",
      text: "---\ntitle: Pricing\n---\nWhat we charge.",
    });
    expect(
      await synced.engine.resolve("@yeehaa.io/post/tea", { readable: true }),
    ).toEqual({
      status: "copy",
      title: "Tea Ceremonies",
      path: "@yeehaa.io/post/tea.md",
      copyId: "yeehaa-io--post--tea",
    });
    expect(asked.map((url) => url.searchParams.get("readable"))).toEqual([
      "1",
      "1",
    ]);
  });
});
