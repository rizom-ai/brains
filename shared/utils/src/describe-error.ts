import { isPlainRecord } from "./predicates";

const INSPECT = Symbol.for("nodejs.util.inspect.custom");

/** What a system error or a refused request says beyond its message. */
const DETAILS = ["code", "statusCode", "url"];

/** Enough frames to find the failing call and who made it. */
const STACK_FRAMES = 8;

/** How deep a logged value is searched for errors. */
const SEARCH_DEPTH = 4;

/**
 * An error as a log line shows it: name, message, code or status and URL,
 * the first frames of its stack, and what caused it. Bun's own inspection adds the source lines
 * the error was thrown from, which from the bundled CLI are kilobytes of
 * minified code, and every property, such as a failed request's whole body.
 * An error that defines how it is inspected is shown its own way.
 */
export function describeError(error: Error): string {
  return describe(error, new Set());
}

function describe(error: Error, seen: Set<unknown>): string {
  seen.add(error);
  const inspect: unknown = Reflect.get(error, INSPECT);
  if (typeof inspect === "function") return String(inspect.call(error));

  const details = DETAILS.map((key): unknown => Reflect.get(error, key)).filter(
    (value) => typeof value === "string" || typeof value === "number",
  );
  const label = details.length > 0 ? ` (${details.join(" ")})` : "";
  const parts = error instanceof AggregateError ? error.errors : [];
  return [
    `${error.name}: ${error.message}${label}`,
    ...stackFrames(error),
    ...parts.flatMap((part: unknown) => related("Includes", part, seen)),
    ...related("Caused by", error.cause, seen),
  ].join("\n");
}

function stackFrames(error: Error): string[] {
  const stack = error.stack ?? "";
  // The message leads the stack, and may itself hold lines that look like frames.
  const start = stack.indexOf(error.message);
  return stack
    .slice(start === -1 ? 0 : start + error.message.length)
    .split("\n")
    .filter((line) => /^\s+at /.test(line))
    .slice(0, STACK_FRAMES);
}

function related(label: string, value: unknown, seen: Set<unknown>): string[] {
  if (value instanceof Error)
    return seen.has(value) ? [] : [`${label}: ${describe(value, seen)}`];
  return typeof value === "string" ? [`${label}: ${value}`] : [];
}

/**
 * A logged value with each error in it, at the top or inside plain objects
 * and lists, replaced by its description.
 */
export function withDescribedErrors(value: unknown): unknown {
  return value instanceof Error
    ? describeError(value)
    : describeNested(value, SEARCH_DEPTH);
}

function describeNested(value: unknown, depth: number): unknown {
  if (value instanceof Error)
    // Printed as it is, not as a quoted string on one line.
    return {
      [INSPECT]: (): string => describeError(value),
      toJSON: (): string => describeError(value),
    };
  if (depth === 0) return value;
  if (Array.isArray(value))
    return value.map((item) => describeNested(item, depth - 1));
  if (!isPlainRecord(value)) return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [
      key,
      describeNested(item, depth - 1),
    ]),
  );
}
