import { afterEach, describe, expect, it, spyOn } from "bun:test";
import { describeError } from "../src/describe-error";
import { ConsoleLogger } from "../src/logger";

const spies: Array<{ mockRestore: () => void }> = [];
afterEach(() => {
  for (const spy of spies.splice(0)) spy.mockRestore();
});

/** What the console prints for one logged error. */
function printed(...args: unknown[]): string {
  const spy = spyOn(console, "error").mockImplementation(() => {});
  spies.push(spy);
  ConsoleLogger.createFresh().error("Job failed", ...args);
  return (spy.mock.calls[0] ?? [])
    .map((value) => (typeof value === "string" ? value : Bun.inspect(value)))
    .join(" ");
}

function failure(): Error {
  const error = new Error("the provider refused the key"); // a source line
  return error;
}

describe("an error a logger prints", () => {
  // Bun prints an error with the source lines it was thrown from: out of the
  // bundled CLI, kilobytes of minified code around the one useful line.
  it("shows its message and stack, never the source it was thrown from", () => {
    expect(Bun.inspect(failure())).toContain("// a source line");

    const output = printed(failure());

    expect(output).toContain("Error: the provider refused the key");
    expect(output).toMatch(/\n {4}at failure \(.*logged-errors\.test\.ts:\d+/);
    expect(output).not.toContain("a source line");
  });

  it("shows no source for an error inside an object or a list either", () => {
    const output = printed({ jobId: "job-1", error: failure() }, [failure()]);

    expect(output).toContain("job-1");
    expect(output.match(/the provider refused the key/g)).toHaveLength(2);
    expect(output).not.toContain("a source line");
  });

  it("keeps an error's code and what caused it", () => {
    const error = Object.assign(
      new Error("Upload failed", { cause: failure() }),
      { code: "ECONNRESET" },
    );

    const output = printed(error);

    expect(output).toContain("Error: Upload failed (ECONNRESET)");
    expect(output).toContain("Caused by: Error: the provider refused the key");
    expect(output).not.toContain("a source line");
  });

  it("keeps where a request was refused, and drops what it sent", () => {
    const refused = Object.assign(new Error("Not Found"), {
      statusCode: 404,
      url: "http://models:11434/v1/embeddings",
      requestBodyValues: { input: ["the whole note"] },
    });

    const output = printed(refused);

    expect(output).toContain(
      "Error: Not Found (404 http://models:11434/v1/embeddings)",
    );
    expect(output).not.toContain("the whole note");
  });

  it("keeps the message in a JSON line", () => {
    const spy = spyOn(console, "error").mockImplementation(() => {});
    spies.push(spy);

    ConsoleLogger.createFresh({ format: "json" }).error(
      "Job failed",
      failure(),
      { error: failure() },
    );

    const line = String(spy.mock.calls[0]?.[0]);
    expect(line.match(/the provider refused the key/g)).toHaveLength(2);
    expect(line).not.toContain("a source line");
  });

  it("trims a deep stack", () => {
    const deep = new Error("deep");
    deep.stack = `Error: deep\n${Array.from({ length: 40 }, (_, line) => `    at step (/brain.js:${line}:1)`).join("\n")}`;

    expect(describeError(deep).split("\n")).toHaveLength(9);
  });

  it("survives an error that is its own cause, and objects that nest themselves", () => {
    const error = new Error("loop");
    error.cause = error;
    const holder: Record<string, unknown> = { error };
    holder["self"] = holder;

    expect(printed(holder)).toContain("loop");
  });

  it("leaves an error that prints itself to do so", () => {
    const error = Object.assign(new Error("Port 8080 is taken"), {
      [Symbol.for("nodejs.util.inspect.custom")]: () => "Port 8080 is taken",
    });

    expect(describeError(error)).toBe("Port 8080 is taken");
  });
});
