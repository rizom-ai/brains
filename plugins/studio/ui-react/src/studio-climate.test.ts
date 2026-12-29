import { describe, expect, it } from "bun:test";
import {
  applyClimateChoice,
  readClimateChoice,
  type ClimateEnvironment,
} from "./studio-climate";

function environment(systemDark: boolean): ClimateEnvironment & {
  stored: Map<string, string>;
  attributes: Map<string, string>;
} {
  const stored = new Map<string, string>();
  const attributes = new Map<string, string>();
  return {
    stored,
    attributes,
    storage: {
      getItem: (key) => stored.get(key) ?? null,
      setItem: (key, value) => void stored.set(key, value),
      removeItem: (key) => void stored.delete(key),
    },
    root: {
      setAttribute: (name, value) => void attributes.set(name, value),
    },
    systemDark: () => systemDark,
  };
}

describe("the light and dark choice", () => {
  it("follows the system until one is chosen", () => {
    const env = environment(true);
    expect(readClimateChoice(env)).toBe("system");
  });

  it("keeps a chosen climate, under the key every console surface shares", () => {
    const env = environment(true);
    applyClimateChoice("paper", env);
    expect(env.stored.get("console.climate")).toBe("paper");
    expect(env.attributes.get("data-climate")).toBe("paper");
    expect(env.attributes.get("data-theme")).toBe("light");
    expect(readClimateChoice(env)).toBe("paper");
  });

  it("returns to the system's scheme when Auto is chosen", () => {
    const env = environment(true);
    applyClimateChoice("paper", env);
    applyClimateChoice("system", env);
    expect(env.stored.has("console.climate")).toBe(false);
    expect(env.attributes.get("data-climate")).toBe("instrument");
    expect(env.attributes.get("data-theme")).toBe("dark");
    expect(readClimateChoice(env)).toBe("system");
  });
});
