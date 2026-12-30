import { describe, expect, test } from "bun:test";
import {
  UNFINISHED_GRADUATION,
  graduationMachine,
  graduationStage,
  type GraduationFacts,
  type GraduationStage,
} from "../src/graduation-machine";

/** A stable line whose version commit removed an exit state. */
const versioned = (
  facts: Omit<GraduationFacts, "preMode" | "removedMode"> = {},
): GraduationFacts => ({ preMode: undefined, removedMode: "exit", ...facts });

describe("graduationStage", () => {
  test.each<[string, GraduationFacts, GraduationStage | undefined]>([
    ["alphas run", { preMode: "pre" }, "prerelease"],
    ["the exit state is on main", { preMode: "exit" }, "exit"],
    ["the version commit is pushed", versioned(), "versioned"],
    [
      "only part of the site lane is on npm",
      versioned({ onNpm: { site: "part", core: "none" } }),
      "versioned",
    ],
    [
      "the whole site lane is on npm",
      versioned({ onNpm: { site: "all", core: "none" } }),
      "site-published",
    ],
    [
      "one core package of several is on npm",
      versioned({ onNpm: { site: "all", core: "part" } }),
      "core-partly-published",
    ],
    [
      "every core package is on npm",
      versioned({ onNpm: { site: "all", core: "all" } }),
      "finished",
    ],
    [
      "an unfinished one is given up",
      versioned({ onNpm: { site: "all", core: "part" }, abandoned: true }),
      "abandoned",
    ],
    [
      "a finished one cannot be given up",
      versioned({ onNpm: { site: "all", core: "all" }, abandoned: true }),
      "finished",
    ],
    ["no exit lies behind the stable line", { preMode: undefined }, undefined],
    [
      "alphas ended without an exit",
      { preMode: undefined, removedMode: "pre" },
      undefined,
    ],
  ])("when %s", (_label, facts, stage) => {
    expect(graduationStage(facts)).toBe(stage);
  });

  test("refuses a prerelease mode it does not know", () => {
    expect(() => graduationStage({ preMode: "paused" })).toThrow("paused");
  });
});

describe("graduationMachine", () => {
  test("publishes the site lane before any of core", () => {
    expect(graduationMachine.can("versioned", "publish-core")).toBe(false);
    expect(graduationMachine.take("versioned", "publish-site")).toBe(
      "site-published",
    );
    expect(graduationMachine.take("site-published", "publish-core")).toBe(
      "finished",
    );
  });

  test("a half-published core is unfinished, and only finishes or is given up", () => {
    expect(UNFINISHED_GRADUATION).toContain("core-partly-published");
    expect(
      graduationMachine.take("core-partly-published", "publish-core"),
    ).toBe("finished");
    expect(graduationMachine.take("core-partly-published", "abandon")).toBe(
      "abandoned",
    );
  });

  test("nothing more is published of one that is given up", () => {
    expect(UNFINISHED_GRADUATION).not.toContain("abandoned");
    expect(graduationMachine.can("abandoned", "publish-site")).toBe(false);
    expect(graduationMachine.can("abandoned", "publish-core")).toBe(false);
  });

  test("nothing is given up before it was versioned or after it finished", () => {
    expect(UNFINISHED_GRADUATION).toEqual([
      "versioned",
      "site-published",
      "core-partly-published",
    ]);
  });
});
