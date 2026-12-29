import { describe, expect, it } from "bun:test";
import { defineConfig } from "../src/config";
import { toAppConfig } from "../src/shell-config";

describe("app config with settings that do not validate", () => {
  it("names them as brain.yaml and the environment do", () => {
    const input = {
      encryptionKey: "too-short",
      profileKind: " ",
      deployment: { ports: { production: -1 } },
    };

    for (const parse of [defineConfig, toAppConfig]) {
      expect(() => parse(input)).toThrow(
        "BRAIN_ENCRYPTION_KEY (environment variable): Too small",
      );
      expect(() => parse(input)).toThrow("  - kind: Too small");
      expect(() => parse(input)).not.toThrow("encryptionKey");
    }
  });
});
