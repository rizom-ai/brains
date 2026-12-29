import { describe, expect, test } from "bun:test";
import { findTestAssertionsInSource } from "./check-test-assertions";
import {
  constructsInHookThenExists,
  constructsThenAssertsBehavior,
  constructsThenExists,
  createsThenExists,
  looksUpThenExists,
  unawaitedAsyncAssertions,
  awaitedAsyncAssertions,
} from "./check-test-assertions.fixtures";

describe("instantiation-only tests", () => {
  test("flags a constructed value whose only assertion is toBeDefined", () => {
    expect(
      findTestAssertionsInSource("example.test.ts", constructsThenExists),
    ).toEqual([
      {
        file: "example.test.ts",
        line: 2,
        test: "is instantiable",
        rule: "instantiation",
        detail: "service = new TopicService(...)",
      },
    ]);
  });

  test("flags a factory result checked only for existence", () => {
    expect(
      findTestAssertionsInSource("example.test.ts", createsThenExists),
    ).toEqual([
      {
        file: "example.test.ts",
        line: 2,
        test: "creates a context",
        rule: "instantiation",
        detail: "context = createEntityPluginContext(...)",
      },
    ]);
  });

  test("flags a value constructed in a hook and only checked for existence", () => {
    expect(
      findTestAssertionsInSource("example.test.ts", constructsInHookThenExists),
    ).toEqual([
      {
        file: "example.test.ts",
        line: 8,
        test: "should be instantiable",
        rule: "instantiation",
        detail: "plugin = new TopicsPlugin(...)",
      },
    ]);
  });

  test("accepts toBeDefined on a looked-up value, which can be absent", () => {
    expect(
      findTestAssertionsInSource("example.test.ts", looksUpThenExists),
    ).toEqual([]);
  });

  test("accepts a constructed value with a real assertion besides existence", () => {
    expect(
      findTestAssertionsInSource(
        "example.test.ts",
        constructsThenAssertsBehavior,
      ),
    ).toEqual([]);
  });
});

describe("unawaited async assertions", () => {
  test("flags .rejects, .resolves and toThrow on an async function nobody awaits", () => {
    expect(
      findTestAssertionsInSource("example.test.ts", unawaitedAsyncAssertions),
    ).toEqual([
      {
        file: "example.test.ts",
        line: 3,
        test: "refuses the upgrade",
        rule: "unawaited",
        detail: `expect(upgrade(repo)).rejects.toThrow("dirty");`,
      },
      {
        file: "example.test.ts",
        line: 4,
        test: "refuses the upgrade",
        rule: "unawaited",
        detail:
          "expect( offboard(root, { driver }), ).resolves.toEqual({ removed: 1 });",
      },
      {
        file: "example.test.ts",
        line: 7,
        test: "refuses the upgrade",
        rule: "unawaited",
        detail: `expect(async () => { await manager.enqueue([]); }).toThrow("empty batch");`,
      },
      {
        file: "example.test.ts",
        line: 10,
        test: "refuses the upgrade",
        rule: "unawaited",
        detail: `void expect(load()).rejects.toThrow("missing");`,
      },
    ]);
  });

  test("accepts async assertions that are awaited or returned", () => {
    expect(
      findTestAssertionsInSource("example.test.ts", awaitedAsyncAssertions),
    ).toEqual([]);
  });
});
