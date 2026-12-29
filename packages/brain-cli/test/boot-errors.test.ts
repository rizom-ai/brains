import { describe, it, expect } from "bun:test";
import { formatBootError } from "../src/lib/boot-errors";
import { InvalidSettingsError } from "@brains/utils/error";
import { z } from "@brains/utils/zod";
import pkg from "../package.json" with { type: "json" };

describe("formatBootError", () => {
  it("should classify database errors", () => {
    const msg = formatBootError(
      new Error("SQLITE_CANTOPEN: unable to open"),
      "/srv/brain",
    );
    expect(msg).toContain("Database error");
    expect(msg).toContain("data directory");
  });

  // ./data holds the entities, conversations, runtime state and sign-in
  // state: following the advice must never cost the user any of it.
  it("keeps the error and gives only safe next steps for a database error", () => {
    const msg = formatBootError(
      new Error("SQLITE_ERROR: no such column: entities.visibility"),
      "/srv/brain",
    );
    expect(msg).toContain("SQLITE_ERROR: no such column: entities.visibility");
    expect(msg).not.toMatch(/delet|remov|rm /i);
    expect(msg).toContain("The data directory was left untouched.");
    expect(msg).toContain("writable");
    expect(msg).toContain("free space");
    expect(msg).toContain("Make a copy of the data directory");
    expect(msg).toContain(`report it at ${pkg.bugs}`);
    expect(pkg.bugs).toStartWith("https://");
  });

  it("should classify port-in-use errors", () => {
    const msg = formatBootError(
      new Error("listen EADDRINUSE :3333"),
      "/srv/brain",
    );
    expect(msg).toContain("Port already in use");
  });

  it("should classify permission errors", () => {
    const msg = formatBootError(
      new Error("EACCES: permission denied"),
      "/srv/brain",
    );
    expect(msg).toContain("Permission denied");
  });

  it("should classify plugin config errors", () => {
    const msg = formatBootError(
      new Error("Plugin 'blog' config: Zod error"),
      "/srv/brain",
    );
    expect(msg).toContain("Plugin configuration error");
  });

  it("should classify git sync errors", () => {
    const msg = formatBootError(
      new Error("GIT_SYNC_TOKEN not set"),
      "/srv/brain",
    );
    expect(msg).toContain("Git sync error");
    expect(msg).toContain("GIT_SYNC_TOKEN");
    expect(msg).toContain("content repository");
    expect(msg).toContain("write access");
  });

  it("classifies a failed network operation on a remote with no credential as a git sync error", () => {
    // The shape a pull takes when the remote wants a credential and the
    // brain has none: it fails here, at the first network operation.
    const msg = formatBootError(
      new Error(
        "Failed to pull: git fetch --no-tags origin main exited with 128: fatal: could not read Username for 'https://github.com': terminal prompts disabled",
      ),
      "/srv/brain",
    );
    expect(msg).toContain("Git sync error");
    expect(msg).toContain("set GIT_SYNC_TOKEN in .env");
  });

  it("names invalid settings and the file they are in", () => {
    const setting = {
      name: "modelRuntime.url",
      inBrainYaml: true,
      message: "Invalid URL",
    };
    const key = {
      name: "BRAIN_ENCRYPTION_KEY",
      inBrainYaml: false,
      message: "Too small",
    };

    expect(
      formatBootError(new InvalidSettingsError([setting, key]), "/srv/brain"),
    ).toBe(
      [
        "Invalid settings:",
        "  - modelRuntime.url: Invalid URL",
        "  - BRAIN_ENCRYPTION_KEY (environment variable): Too small",
        "",
        "File: /srv/brain/brain.yaml",
      ].join("\n"),
    );
    expect(
      formatBootError(new InvalidSettingsError([key]), "/srv/brain"),
    ).not.toContain("brain.yaml");
  });

  it("prints any other schema refusal as lines, never as its raw issues", () => {
    const result = z
      .object({ database: z.string(), slots: z.number() })
      .safeParse({});

    expect(formatBootError(result.error, "/srv/brain")).toBe(
      [
        "Boot failed:",
        "  - database: Invalid input: expected string, received undefined",
        "  - slots: Invalid input: expected number, received undefined",
      ].join("\n"),
    );
  });

  it("should handle generic errors", () => {
    const msg = formatBootError(
      new Error("something unexpected"),
      "/srv/brain",
    );
    expect(msg).toContain("Boot failed");
    expect(msg).toContain("something unexpected");
  });

  it("should handle non-Error values", () => {
    const msg = formatBootError("string error", "/srv/brain");
    expect(msg).toContain("Boot failed");
  });
});
