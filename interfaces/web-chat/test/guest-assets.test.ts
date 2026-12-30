import { afterEach, describe, expect, it, spyOn } from "bun:test";
import { GuestAssets } from "../src/guest-assets";
import { ASK_BOX_VERSION_PATH } from "../src/ask-box-boot";

let file: ReturnType<typeof spyOn> | undefined;
afterEach(() => {
  file?.mockRestore();
});

describe("the Ask box's version", () => {
  it("is read again on the next request after a failed read", async () => {
    const assets = new GuestAssets(async () => true);
    const version = async (): Promise<Response> => {
      const route = assets
        .routes()
        .find((candidate) => candidate.path === ASK_BOX_VERSION_PATH);
      if (!route) throw new Error("Expected the version route");
      return route.handler(
        new Request(`https://brain.test${ASK_BOX_VERSION_PATH}`),
        { remoteAddress: "127.0.0.1" },
      );
    };
    file = spyOn(Bun, "file").mockImplementation(() => {
      throw new Error("Too many open files");
    });
    const failed = await version().catch((error: unknown): unknown => error);
    expect(failed).toBeInstanceOf(Error);
    file.mockRestore();

    const answered = await version();
    expect(answered.status).toBe(200);
    expect(await answered.json()).toEqual({ version: expect.any(String) });
  });
});
