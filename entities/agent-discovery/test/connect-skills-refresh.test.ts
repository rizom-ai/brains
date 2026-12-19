import { describe, expect, it } from "bun:test";
import { createMockLogger } from "@brains/test-utils";
import { waitForConnectRefresh } from "../src/lib/trusted-skills";

/** A connect stands on its own; asking the peer afterwards may only follow it. */
describe("asking a newly connected peer for its trusted skills", () => {
  it("logs a failed refresh instead of failing the connect", async () => {
    const logger = createMockLogger();

    await waitForConnectRefresh(
      Promise.reject(new Error("runtime state closed")),
      logger,
      "sam.example",
      1000,
    );

    expect(logger.warn).toHaveBeenCalledTimes(1);
  });

  it("stops waiting for a peer that does not answer", async () => {
    const logger = createMockLogger();
    const started = Date.now();

    await waitForConnectRefresh(
      new Promise<void>(() => {}),
      logger,
      "sam.example",
      20,
    );

    expect(Date.now() - started).toBeLessThan(1000);
    expect(logger.warn).not.toHaveBeenCalled();
  });
});
