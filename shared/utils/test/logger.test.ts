import { describe, test, expect, beforeEach, afterEach, spyOn } from "bun:test";
import { ConsoleLogger, LogLevel, withProcessRole } from "../src/logger";
import { z } from "../src/zod";

const logRecordSchema = z.record(z.string(), z.unknown());

function parseLogRecord(line: unknown): z.output<typeof logRecordSchema> {
  return logRecordSchema.parse(JSON.parse(String(line)));
}

describe("Logger", () => {
  beforeEach(() => {
    ConsoleLogger.resetInstance();
  });

  afterEach(() => {
    ConsoleLogger.resetInstance();
  });

  describe("text format (default)", () => {
    test("formats with timestamp and context", () => {
      const spy = spyOn(console, "info").mockImplementation(() => {});
      const logger = ConsoleLogger.createFresh({ context: "TestCtx" });
      logger.info("hello");
      expect(spy).toHaveBeenCalledTimes(1);
      const msg = String(spy.mock.calls[0]?.[0]);
      expect(msg).toMatch(/^\[.*\] \[TestCtx\] hello$/);
      spy.mockRestore();
    });

    test("formats without context", () => {
      const spy = spyOn(console, "info").mockImplementation(() => {});
      const logger = ConsoleLogger.createFresh({});
      logger.info("hello");
      const msg = String(spy.mock.calls[0]?.[0]);
      expect(msg).toMatch(/^\[.*\] hello$/);
      expect(msg).not.toContain("[undefined]");
      spy.mockRestore();
    });
  });

  describe("json format", () => {
    test("outputs JSON line with level, context, and message", () => {
      const spy = spyOn(console, "info").mockImplementation(() => {});
      const logger = ConsoleLogger.createFresh({
        context: "TestCtx",
        format: "json",
      });
      logger.info("hello world");
      expect(spy).toHaveBeenCalledTimes(1);
      const parsed = parseLogRecord(spy.mock.calls[0]?.[0]);
      expect(parsed["level"]).toBe("info");
      expect(parsed["ctx"]).toBe("TestCtx");
      expect(parsed["msg"]).toBe("hello world");
      expect(typeof parsed["ts"]).toBe("string");
      spy.mockRestore();
    });

    test("includes extra args as data field", () => {
      const spy = spyOn(console, "info").mockImplementation(() => {});
      const logger = ConsoleLogger.createFresh({
        format: "json",
      });
      logger.info("event", { key: "value" });
      const parsed = parseLogRecord(spy.mock.calls[0]?.[0]);
      expect(parsed["msg"]).toBe("event");
      expect(parsed["data"]).toEqual([{ key: "value" }]);
      spy.mockRestore();
    });

    test("omits data field when no extra args", () => {
      const spy = spyOn(console, "info").mockImplementation(() => {});
      const logger = ConsoleLogger.createFresh({ format: "json" });
      logger.info("clean");
      const parsed = parseLogRecord(spy.mock.calls[0]?.[0]);
      expect(parsed["data"]).toBeUndefined();
      spy.mockRestore();
    });

    test("works for all log levels", () => {
      const debugSpy = spyOn(console, "debug").mockImplementation(() => {});
      const warnSpy = spyOn(console, "warn").mockImplementation(() => {});
      const errorSpy = spyOn(console, "error").mockImplementation(() => {});

      const logger = ConsoleLogger.createFresh({
        level: LogLevel.DEBUG,
        format: "json",
      });

      logger.debug("d");
      logger.warn("w");
      logger.error("e");

      const dParsed = parseLogRecord(debugSpy.mock.calls[0]?.[0]);
      const wParsed = parseLogRecord(warnSpy.mock.calls[0]?.[0]);
      const eParsed = parseLogRecord(errorSpy.mock.calls[0]?.[0]);

      expect(dParsed["level"]).toBe("debug");
      expect(wParsed["level"]).toBe("warn");
      expect(eParsed["level"]).toBe("error");

      debugSpy.mockRestore();
      warnSpy.mockRestore();
      errorSpy.mockRestore();
    });
  });

  describe("child logger inherits format", () => {
    test("child of json logger outputs json", () => {
      const spy = spyOn(console, "info").mockImplementation(() => {});
      const parent = ConsoleLogger.createFresh({ format: "json" });
      const child = parent.child("ChildCtx");
      child.info("from child");
      const parsed = parseLogRecord(spy.mock.calls[0]?.[0]);
      expect(parsed["ctx"]).toBe("ChildCtx");
      expect(parsed["level"]).toBe("info");
      spy.mockRestore();
    });

    test("child of text logger outputs text", () => {
      const spy = spyOn(console, "info").mockImplementation(() => {});
      const parent = ConsoleLogger.createFresh({});
      const child = parent.child("ChildCtx");
      child.info("from child");
      const msg = String(spy.mock.calls[0]?.[0]);
      expect(msg).toContain("[ChildCtx]");
      expect(msg).not.toStartWith("{");
      spy.mockRestore();
    });
  });

  describe("level filtering", () => {
    test("suppresses messages below configured level", () => {
      const spy = spyOn(console, "debug").mockImplementation(() => {});
      const logger = ConsoleLogger.createFresh({ level: LogLevel.INFO });
      logger.debug("should not appear");
      expect(spy).not.toHaveBeenCalled();
      spy.mockRestore();
    });

    test("applies a level asked of the shared logger after it exists", () => {
      const spy = spyOn(console, "info").mockImplementation(() => {});
      const shared = ConsoleLogger.getInstance({ level: LogLevel.INFO });

      ConsoleLogger.getInstance({ level: LogLevel.WARN });
      shared.info("registration noise");

      expect(spy).not.toHaveBeenCalled();
      spy.mockRestore();
    });
  });

  describe("process role", () => {
    test("prefixes text lines with the role", () => {
      const spy = spyOn(console, "info").mockImplementation(() => {});
      ConsoleLogger.setProcessRole("worker");
      ConsoleLogger.createFresh({ context: "TestCtx" }).info("hello");
      const msg = String(spy.mock.calls[0]?.[0]);
      expect(msg).toMatch(/^\[worker\] \[[^\]]+\] \[TestCtx\] hello$/);
      spy.mockRestore();
    });

    test("adds a role field to JSON lines", () => {
      const spy = spyOn(console, "info").mockImplementation(() => {});
      ConsoleLogger.setProcessRole("git-broker");
      ConsoleLogger.createFresh({ format: "json" }).info("hello");
      const parsed = parseLogRecord(spy.mock.calls[0]?.[0]);
      expect(parsed["role"]).toBe("git-broker");
      spy.mockRestore();
    });

    test("reaches loggers created before the role was known", () => {
      const spy = spyOn(console, "info").mockImplementation(() => {});
      const early = ConsoleLogger.getInstance().child("Early");
      ConsoleLogger.setProcessRole("web");
      early.info("hello");
      expect(String(spy.mock.calls[0]?.[0])).toStartWith("[web] [");
      spy.mockRestore();
    });

    test("labels a line written outside any logger", () => {
      ConsoleLogger.setProcessRole("worker");
      expect(withProcessRole("❌ brain crashed:")).toBe(
        "[worker] ❌ brain crashed:",
      );
    });

    test("leaves a line written outside any logger as is without a role", () => {
      expect(withProcessRole("❌ brain crashed:")).toBe("❌ brain crashed:");
    });

    test("leaves lines unlabeled when no role is set", () => {
      const spy = spyOn(console, "info").mockImplementation(() => {});
      ConsoleLogger.createFresh({ format: "json" }).info("hello");
      const parsed = parseLogRecord(spy.mock.calls[0]?.[0]);
      expect(parsed["role"]).toBeUndefined();
      spy.mockRestore();
    });
  });

  describe("useStderr", () => {
    test("info writes to stderr when useStderr is true", () => {
      const spy = spyOn(console, "error").mockImplementation(() => {});
      const logger = ConsoleLogger.createFresh({ useStderr: true });
      logger.info("stderr msg");
      expect(spy).toHaveBeenCalledTimes(1);
      spy.mockRestore();
    });

    test("every level writes to stderr when useStderr is true", () => {
      const stderr = spyOn(console, "error").mockImplementation(() => {});
      const stdout = spyOn(console, "debug").mockImplementation(() => {});
      const logger = ConsoleLogger.createFresh({
        useStderr: true,
        level: LogLevel.SILLY,
      });
      logger.silly("s");
      logger.verbose("v");
      logger.debug("d");
      expect(stderr).toHaveBeenCalledTimes(3);
      expect(stdout).not.toHaveBeenCalled();
      stderr.mockRestore();
      stdout.mockRestore();
    });
  });

  describe("reserved stdout", () => {
    test("no logger of the process writes to stdout once it is reserved", () => {
      const stderr = spyOn(console, "error").mockImplementation(() => {});
      const stdout = [
        spyOn(console, "log").mockImplementation(() => {}),
        spyOn(console, "info").mockImplementation(() => {}),
        spyOn(console, "debug").mockImplementation(() => {}),
      ];
      // Made before the reservation, as the loggers plugins hold are.
      const earlier = ConsoleLogger.createFresh({ level: LogLevel.SILLY });
      const shared = ConsoleLogger.getInstance({ level: LogLevel.SILLY });

      ConsoleLogger.reserveStdout();
      const later = ConsoleLogger.createFresh({
        level: LogLevel.SILLY,
        format: "json",
      });
      for (const logger of [earlier, shared, later, earlier.child("child")]) {
        logger.silly("s");
        logger.verbose("v");
        logger.debug("d");
        logger.info("i");
      }

      expect(stderr).toHaveBeenCalledTimes(16);
      for (const spy of stdout) expect(spy).not.toHaveBeenCalled();
      for (const spy of [stderr, ...stdout]) spy.mockRestore();
    });

    test("resetting the logger releases stdout", () => {
      const stdout = spyOn(console, "info").mockImplementation(() => {});
      ConsoleLogger.reserveStdout();
      ConsoleLogger.resetInstance();

      ConsoleLogger.createFresh().info("i");

      expect(stdout).toHaveBeenCalledTimes(1);
      stdout.mockRestore();
    });
  });
});
