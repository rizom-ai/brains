import { afterEach, beforeEach, expect, test } from "bun:test";
import { s3Bucket } from "../src/lib/backup-bucket";

let objects: Map<string, string>;
let server: ReturnType<typeof Bun.serve>;
const env = (): NodeJS.ProcessEnv => ({
  BRAIN_BACKUP_S3_ENDPOINT: `http://127.0.0.1:${server.port}`,
  BRAIN_BACKUP_S3_BUCKET: "points",
  BRAIN_BACKUP_S3_ACCESS_KEY_ID: "id",
  BRAIN_BACKUP_S3_SECRET_ACCESS_KEY: "secret",
});
const xml = (body: string, status = 200): Response =>
  new Response(`<?xml version="1.0" encoding="UTF-8"?>${body}`, {
    status,
    headers: { "Content-Type": "application/xml" },
  });

/** The three calls a backup makes, two keys to a page. */
beforeEach(() => {
  objects = new Map();
  server = Bun.serve({
    port: 0,
    hostname: "127.0.0.1",
    fetch: async (request) => {
      const url = new URL(request.url);
      const key = decodeURIComponent(url.pathname).replace(/^\/points\/?/, "");
      if (request.method === "PUT") {
        objects.set(key, await request.text());
        return new Response(null, { headers: { ETag: '"1"' } });
      }
      if (key) {
        const body = objects.get(key);
        return body === undefined
          ? xml(
              "<Error><Code>NoSuchKey</Code><Message>-</Message></Error>",
              404,
            )
          : new Response(body);
      }
      const from = Number(url.searchParams.get("continuation-token") ?? 0);
      const names = [...objects.keys()].filter((name) =>
        name.startsWith(url.searchParams.get("prefix") ?? ""),
      );
      const more = names.length > from + 2;
      return xml(
        `<ListBucketResult><Name>points</Name><IsTruncated>${more}</IsTruncated>${
          more
            ? `<NextContinuationToken>${from + 2}</NextContinuationToken>`
            : ""
        }${names
          .slice(from, from + 2)
          .map(
            (name) => `<Contents><Key>${name}</Key><Size>1</Size></Contents>`,
          )
          .join("")}</ListBucketResult>`,
      );
    },
  });
});
afterEach(() => server.stop(true));

test("stores, reads and tells a missing object from a failure", async () => {
  const bucket = s3Bucket(env());
  await bucket.put("manifests/a", "sealed");
  expect(await bucket.get("manifests/a")).toBe("sealed");
  expect(await bucket.get("manifests/b")).toBeUndefined();
  await server.stop(true);
  await expect(bucket.get("manifests/b")).rejects.toThrow();
});

test("lists every page", async () => {
  const bucket = s3Bucket(env());
  for (const name of ["a", "b", "c", "d", "e"])
    await bucket.put(`manifests/${name}`, "x");
  await bucket.put("blocks/a/0", "x");
  expect(await bucket.list("manifests/")).toHaveLength(5);
});

test("sends keys only over https, or to this machine", () => {
  expect(() =>
    s3Bucket({ ...env(), BRAIN_BACKUP_S3_ENDPOINT: "http://example.org" }),
  ).toThrow("https");
});
