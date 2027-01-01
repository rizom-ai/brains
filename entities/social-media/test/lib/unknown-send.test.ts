import { describe, expect, it } from "bun:test";
import {
  isPublishNotSent,
  type PublishAttemptInfo,
  type PublishProvider,
} from "@brains/contracts";
import { createSilentLogger } from "@brains/test-utils";
import type { FetchLike } from "@brains/utils/fetch-like";
import { z } from "@brains/utils/zod";
import { BlueskyClient } from "../../src/lib/bluesky-client";
import { LinkedInClient } from "../../src/lib/linkedin-client";
import { allSocialPlatforms, platformPublisher } from "../../src/platforms";

const logger = createSilentLogger("unknown-send");
const attempt: PublishAttemptInfo = {
  key: "attempt-1",
  firstTriedAt: "2026-06-04T12:00:00.000Z",
  lastTriedAt: "2026-06-04T12:00:00.000Z",
};
const DID = "did:plc:abc";

/** A network where the call that puts a post out is answered by `send`. */
function network(
  send: FetchLike,
  prepare?: FetchLike,
): { fetch: FetchLike; sent: () => number } {
  const calls = { sent: 0 };
  return {
    sent: () => calls.sent,
    fetch: async (input, init): Promise<Response> => {
      const url = String(input);
      if (url.endsWith("/ugcPosts") || url.endsWith("repo.createRecord")) {
        calls.sent += 1;
        return send(input, init);
      }
      if (prepare) return prepare(input, init);
      if (url.endsWith("/userinfo")) return Response.json({ sub: "ada" });
      return Response.json({
        did: DID,
        handle: "ada.bsky.social",
        accessJwt: "access",
        refreshJwt: "refresh",
      });
    },
  };
}

function bluesky(fetch: FetchLike): PublishProvider {
  return new BlueskyClient(
    {
      identifier: "ada.bsky.social",
      appPassword: "app-password",
      pdsEndpoint: "https://pds.example",
    },
    logger,
    { pdsFetch: fetch, webFetch: fetch },
  );
}
function linkedin(fetch: FetchLike): PublishProvider {
  return new LinkedInClient({ accessToken: "token" }, logger, { fetch });
}
const PROVIDERS: Array<[string, (fetch: FetchLike) => PublishProvider]> = [
  ["LinkedIn", linkedin],
  ["Bluesky", bluesky],
];

async function thrownBy(publishing: Promise<unknown>): Promise<unknown> {
  return publishing.then(
    () => {
      throw new Error("It was published");
    },
    (error: unknown) => error,
  );
}
const answering =
  (status: number): FetchLike =>
  async () =>
    Response.json({ error: "Refused", message: "No" }, { status });
const throwing =
  (error: Error): FetchLike =>
  async () => {
    throw error;
  };
const refusedConnection = Object.assign(new TypeError("Unable to connect"), {
  code: "ECONNREFUSED",
  syscall: "connect",
});
const droppedConnection = Object.assign(new Error("Connection closed"), {
  code: "ECONNRESET",
});

describe.each(PROVIDERS)("a post %s did not confirm", (_name, provider) => {
  it.each<[string, FetchLike, boolean]>([
    ["refused (400)", answering(400), true],
    ["refused as one too many (429)", answering(429), true],
    ["never connected", throwing(refusedConnection), true],
    ["an error of its own (500)", answering(500), false],
    ["a dropped connection", throwing(droppedConnection), false],
    [
      "no answer in time",
      throwing(new DOMException("Timed out", "TimeoutError")),
      false,
    ],
  ])("is known not to be out when: %s", async (_what, send, notSent) => {
    const { fetch, sent } = network(send);
    const error = await thrownBy(provider(fetch).publish("Hello", {}));
    expect(sent()).toBe(1);
    expect(isPublishNotSent(error)).toBe(notSent);
  });

  it("is known not to be out when it stopped before it was sent", async () => {
    const { fetch, sent } = network(
      answering(500),
      throwing(droppedConnection),
    );
    const error = await thrownBy(provider(fetch).publish("Hello", {}));
    expect(sent()).toBe(0);
    expect(isPublishNotSent(error)).toBe(true);
  });
});

describe("a post on Bluesky", () => {
  const keyOf = async (named?: PublishAttemptInfo): Promise<unknown> => {
    const keys: unknown[] = [];
    const { fetch } = network(async (_input, init) => {
      const { rkey } = z
        .looseObject({ rkey: z.string().optional() })
        .parse(JSON.parse(String(init?.body)));
      keys.push(rkey);
      return Response.json({
        uri: `at://${DID}/app.bsky.feed.post/${String(rkey)}`,
        cid: "cid",
      });
    });
    await bluesky(fetch).publish(
      "Hello",
      {},
      undefined,
      undefined,
      undefined,
      named,
    );
    return keys[0];
  };

  it("has the same key each time it is tried, and one of its own", async () => {
    const key = await keyOf(attempt);
    expect(key).toMatch(/^[234567abcdefghij][234567a-z]{12}$/);
    expect(
      await keyOf({ ...attempt, lastTriedAt: "2026-06-05T12:00:00.000Z" }),
    ).toBe(key);
    expect(await keyOf({ ...attempt, key: "attempt-2" })).not.toBe(key);
    expect(await keyOf()).toBeUndefined();
  });

  it("is found by that key when it went out after all", async () => {
    const key = String(await keyOf(attempt));
    const asked: URL[] = [];
    const { fetch } = network(answering(500), async (input) => {
      const url = new URL(String(input));
      if (url.pathname.endsWith("createSession"))
        return Response.json({
          did: DID,
          handle: "ada.bsky.social",
          accessJwt: "access",
          refreshJwt: "refresh",
        });
      asked.push(url);
      return Response.json({
        uri: `at://${DID}/app.bsky.feed.post/${key}`,
        cid: "cid",
        value: {},
      });
    });

    expect(await bluesky(fetch).findPublished?.(attempt, {})).toEqual({
      outcome: "sent",
      result: {
        id: `at://${DID}/app.bsky.feed.post/${key}`,
        url: `https://bsky.app/profile/ada.bsky.social/post/${key}`,
      },
    });
    expect(asked[0]?.searchParams.get("rkey")).toBe(key);
  });

  it.each([
    [400, { outcome: "unknown" }],
    [404, { outcome: "unknown" }],
    [500, "threw"],
  ])(
    "may still be on its way when it is not there: %s",
    async (status, answer: unknown) => {
      const session = network(answering(500)).fetch;
      const { fetch } = network(answering(500), async (input, init) =>
        String(input).includes("getRecord")
          ? answering(status)(input, init)
          : session(input, init),
      );
      const found: unknown = await bluesky(fetch)
        .findPublished?.(attempt, {})
        .catch(() => "threw");
      expect(found).toEqual(answer);
    },
  );
});

describe("the publisher of social posts", () => {
  const configs = { linkedin: { accessToken: "token" } };
  const runtime = {
    messaging: {
      request: async (): Promise<never> => {
        throw new Error("no messaging in this test");
      },
    },
  };

  it("never sent a post for a platform that is not set up", async () => {
    const publisher = platformPublisher(configs, logger, runtime);
    for (const platform of ["bluesky", "x"])
      expect(
        isPublishNotSent(
          await thrownBy(publisher.publish("Hello", { platform })),
        ),
      ).toBe(true);
  });

  it("asks the platform a post names, and knows nothing where it cannot tell", async () => {
    const asked: unknown[] = [];
    const telling: PublishProvider = {
      name: "telling",
      publish: async () => ({ id: "posted" }),
      findPublished: async (...args) => {
        asked.push(args);
        return { outcome: "sent", result: { id: "posted" } };
      },
    };
    const metadata = { platform: "linkedin" };
    const publisher = platformPublisher(
      configs,
      logger,
      runtime,
      allSocialPlatforms.map((platform) => ({
        ...platform,
        provider: (): PublishProvider => telling,
      })),
    );
    expect(await publisher.findPublished?.(attempt, metadata)).toEqual({
      outcome: "sent",
      result: { id: "posted" },
    });
    expect(asked).toEqual([[attempt, metadata]]);
    expect(
      await platformPublisher(configs, logger, runtime).findPublished?.(
        attempt,
        metadata,
      ),
    ).toEqual({ outcome: "unknown" });
  });
});
