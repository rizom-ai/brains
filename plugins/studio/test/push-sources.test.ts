import { afterEach, expect, it } from "bun:test";
import { PushSources } from "../src/push-sources";

const sources = new PushSources();
afterEach(() => sources.stop());

it("reads a source again when it changed while it was read", () => {
  sources.changed("inbox");
  expect([...sources.take()]).toEqual(["inbox"]);
  expect(sources.hasQueued()).toBe(false);
  sources.changed("inbox");
  expect([...sources.take()]).toEqual([]);
  sources.done("inbox");
  expect([...sources.take()]).toEqual(["inbox"]);
  sources.done("inbox");
  expect(sources.hasQueued()).toBe(false);
});

it("leaves a change to a failing source to its retry, and counts from the start once it went well", async () => {
  sources.changed("inbox");
  sources.take();
  sources.changed("inbox");
  expect(sources.failed("inbox")).toBe(1);
  const queued = Promise.withResolvers<void>();
  sources.retry("inbox", 5, queued.resolve);
  sources.changed("inbox");
  expect(sources.hasQueued()).toBe(false);
  await queued.promise;
  expect([...sources.take()]).toEqual(["inbox"]);
  expect(sources.failed("inbox")).toBe(2);
  sources.done("inbox");
  expect(sources.failed("inbox")).toBe(1);
});
