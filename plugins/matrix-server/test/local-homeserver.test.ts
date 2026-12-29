import { describe, expect, it } from "bun:test";
import { localHomeserverCommand } from "../scripts/local-homeserver";

describe("the local homeserver", () => {
  it("listens on this machine alone, though it shares the host's network", () => {
    const command = localHomeserverCommand("brain-matrix", "/tmp/matrix");

    expect(command.slice(command.indexOf("--network")).slice(0, 2)).toEqual([
      "--network",
      "host",
    ]);
    // Over the configuration the brain writes, which a deploy needs open to
    // the other containers.
    expect(command).toContain('TUWUNEL_ADDRESS=["127.0.0.1"]');
  });
});
