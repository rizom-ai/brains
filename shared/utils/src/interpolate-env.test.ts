import { describe, it, expect, beforeEach, afterEach } from "bun:test";
import { formerEnvNames } from "./env-aliases";
import { interpolateEnvVar, interpolateEnv } from "./string-utils";

describe("interpolateEnvVar", () => {
  beforeEach(() => {
    process.env["TEST_VAR"] = "hello";
    process.env["TEST_VAR_2"] = "world";
  });

  afterEach(() => {
    delete process.env["TEST_VAR"];
    delete process.env["TEST_VAR_2"];
  });

  it("should return string unchanged when no env var references", () => {
    expect(interpolateEnvVar("plain string")).toBe("plain string");
  });

  it("should resolve a single env var", () => {
    expect(interpolateEnvVar("${TEST_VAR}")).toBe("hello");
  });

  it("should resolve multiple env vars", () => {
    expect(interpolateEnvVar("${TEST_VAR} ${TEST_VAR_2}")).toBe("hello world");
  });

  it("should resolve env var embedded in string", () => {
    expect(interpolateEnvVar("sk-${TEST_VAR}-key")).toBe("sk-hello-key");
  });

  it("should return undefined when env var is not set", () => {
    expect(interpolateEnvVar("${MISSING_VAR}")).toBeUndefined();
  });

  it("should treat an empty env var as not set", () => {
    expect(
      interpolateEnvVar("${EMPTY_VAR}", { EMPTY_VAR: "" }),
    ).toBeUndefined();
  });

  it("should return undefined when any env var is missing", () => {
    expect(interpolateEnvVar("${TEST_VAR}-${MISSING_VAR}")).toBeUndefined();
  });
});

describe("interpolateEnv", () => {
  beforeEach(() => {
    process.env["TEST_KEY"] = "sk-secret";
    process.env["TEST_TOKEN"] = "tok-123";
  });

  afterEach(() => {
    delete process.env["TEST_KEY"];
    delete process.env["TEST_TOKEN"];
  });

  it("should resolve against an explicitly supplied environment", () => {
    expect(
      interpolateEnv(
        { credential: "${BROKER_TEST_TOKEN}" },
        { BROKER_TEST_TOKEN: "test-token-not-a-secret" },
      ),
    ).toEqual({ credential: "test-token-not-a-secret" });
  });

  it("should interpolate string values in objects", () => {
    const result = interpolateEnv({
      openai: "${TEST_KEY}",
      anthropic: "${TEST_TOKEN}",
    });
    expect(result).toEqual({
      openai: "sk-secret",
      anthropic: "tok-123",
    });
  });

  it("should pass through literal strings unchanged", () => {
    const result = interpolateEnv({
      openai: "sk-literal",
    });
    expect(result).toEqual({ openai: "sk-literal" });
  });

  it("should remove entries where env var is not set", () => {
    const result = interpolateEnv({
      openai: "${TEST_KEY}",
      missing: "${NOPE}",
    });
    expect(result).toEqual({ openai: "sk-secret" });
  });

  it("should interpolate object keys", () => {
    const result = interpolateEnv({
      "${TEST_TOKEN}": "some-value",
    });
    expect(result).toEqual({ "tok-123": "some-value" });
  });

  it("should interpolate arrays", () => {
    const result = interpolateEnv(["${TEST_KEY}", "literal", "${NOPE}"]);
    expect(result).toEqual(["sk-secret", "literal"]);
  });

  it("should handle nested objects", () => {
    const result = interpolateEnv({
      keys: {
        openai: "${TEST_KEY}",
      },
    });
    expect(result).toEqual({ keys: { openai: "sk-secret" } });
  });

  it("should pass through non-string primitives", () => {
    expect(interpolateEnv(42)).toBe(42);
    expect(interpolateEnv(true)).toBe(true);
    expect(interpolateEnv(null)).toBeNull();
  });
});

describe("a renamed variable", () => {
  it("is read under either name, whichever is set", () => {
    expect(
      interpolateEnvVar("${MAIL_FROM}", { SETUP_EMAIL_FROM: "old@x.y" }),
    ).toBe("old@x.y");
    expect(
      interpolateEnvVar("${SETUP_EMAIL_FROM}", { MAIL_FROM: "new@x.y" }),
    ).toBe("new@x.y");
    expect(
      interpolateEnvVar("${MAIL_FROM}", {
        MAIL_FROM: "new@x.y",
        SETUP_EMAIL_FROM: "old@x.y",
      }),
    ).toBe("new@x.y");
    // An empty name is unset, as an unset secret is passed.
    expect(
      interpolateEnvVar("${MAIL_TO}", {
        MAIL_TO: "",
        SETUP_EMAIL_TO: "me@x.y",
      }),
    ).toBe("me@x.y");
    expect(interpolateEnvVar("${MAIL_API_KEY}", {})).toBeUndefined();
  });

  it("names each former name in use, with the name to use instead", () => {
    expect(
      formerEnvNames({
        SETUP_EMAIL_TO: "me@x.y",
        SETUP_EMAIL_FROM: "",
        MAIL_API_KEY: "k",
        SETUP_EMAIL_API_KEY: "k",
      }),
    ).toEqual([{ former: "SETUP_EMAIL_TO", current: "MAIL_TO" }]);
  });
});
