import { describe, expect, test } from "bun:test";
import { join } from "node:path";
import { z } from "@brains/utils/zod";

/**
 * The rule as the repository runs it: through `bun lint` with the root
 * configuration, on source given as a file of the Studio interface.
 */

const RULE = "brains/undeclared-action-state";
const repositoryRoot = join(import.meta.dir, "../..");
const reportSchema = z.array(
  z.object({
    messages: z.array(
      z.object({ ruleId: z.string().nullable(), line: z.number() }),
    ),
  }),
);

/** The lines the rule reports in a component with this body. */
async function reported(body: string): Promise<number[]> {
  const source = `import { useState } from "react";\nexport function Probe() {\n${body}\n  return null;\n}\n`;
  const lint = Bun.spawn(
    [
      process.execPath,
      "lint",
      "--no-script",
      "--no-type-aware",
      "--format=json",
      "--stdin",
      "--stdin-filename=plugins/studio/ui-react/src/probe.tsx",
    ],
    {
      cwd: repositoryRoot,
      stdin: new Blob([source]),
      stdout: "pipe",
      stderr: "pipe",
    },
  );
  const output = await new Response(lint.stdout).text();
  await lint.exited;
  return reportSchema
    .parse(JSON.parse(output))
    .flatMap(({ messages }) => messages)
    .filter(({ ruleId }) => ruleId === RULE)
    .map(({ line }) => line - 2);
}

describe("undeclared action state", () => {
  test("reports a busy flag beside a separate failure", async () => {
    expect(
      await reported(`  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  async function save() {
    setBusy(true);
    try {
      await store();
    } catch (cause) {
      setError(String(cause));
    } finally {
      setBusy(false);
    }
  }`),
    ).toEqual([1]);
  });

  test("goes by what the setters do, not by what they are called", async () => {
    expect(
      await reported(`  const [notice, tell] = useState("");
  const [checking, wait] = useState(false);
  const run = async () => {
    wait(true);
    try {
      await store();
      tell("Saved.");
    } catch {
      tell("Not saved.");
    }
    wait(false);
  };`),
    ).toEqual([1, 2]);
  });

  test("reports the key of what is running", async () => {
    expect(
      await reported(`  const [running, setRunning] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const run = async (key: string) => {
    setRunning(key);
    try {
      await store(key);
    } catch {
      setFailed(true);
    } finally {
      setRunning(null);
    }
  };`),
    ).toEqual([1]);
  });

  test("follows promise callbacks", async () => {
    expect(
      await reported(`  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const run = () => {
    setBusy(true);
    void store()
      .catch(() => setError("Not saved."))
      .finally(() => setBusy(false));
  };`),
    ).toEqual([1]);
  });

  test("follows a function of the component that sets the state", async () => {
    expect(
      await reported(`  const [last, set] = useState<{ status: string }>();
  const settle = (status: string) => set({ status });
  const run = async () => {
    settle("sending");
    try {
      await store();
      settle("sent");
    } catch {
      settle("unknown");
    }
  };`),
    ).toEqual([1]);
  });

  test("reports one state that moves without a declared machine", async () => {
    expect(
      await reported(`  const [work, setWork] = useState({ kind: "resting" });
  const run = async () => {
    setWork({ kind: "saving" });
    try {
      await store();
      setWork({ kind: "saved" });
    } catch {
      setWork({ kind: "failed" });
    }
  };`),
    ).toEqual([1]);
  });

  test("accepts a declared machine", async () => {
    expect(
      await reported(`  const [work, setWork] = useState({ kind: "resting" });
  const move = (step, next) =>
    setWork((current) => stepped(machine, current, step, next));
  const run = async () => {
    move("save", { kind: "saving" });
    try {
      await store();
      move("finish", { kind: "saved" });
    } catch {
      move("fail", { kind: "failed" });
    }
  };`),
    ).toEqual([]);
  });

  test("accepts what a declared machine answered, shown afterwards", async () => {
    expect(
      await reported(`  const [shown, show] = useState({ kind: "resting" });
  const [notice, setNotice] = useState("");
  const now = { current: shown };
  const move = (step: string, next: { kind: string }) => {
    now.current = stepped(machine, now.current, step, next);
    show(now.current);
  };
  const run = async () => {
    setNotice("");
    move("start", { kind: "running" });
    try {
      await store();
      move("end", { kind: "resting" });
    } catch {
      setNotice("Not stored.");
    }
  };`),
    ).toEqual([]);
  });

  test("reports an outcome without a catch beside a busy flag", async () => {
    expect(
      await reported(`  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async () => {
    setBusy(true);
    const failure = await store();
    setBusy(false);
    setError(failure);
  };`),
    ).toEqual([1]);
  });

  test("reads the states a condition chooses between", async () => {
    expect(
      await reported(`  const [state, setState] = useState("ready");
  const run = async () => {
    setState("loading");
    try {
      await store();
      setState("ready");
    } catch (cause) {
      setState(isStale(cause) ? "stale" : "failed");
    }
  };`),
    ).toEqual([1]);
  });

  test("reports an answer kept apart from its failure", async () => {
    expect(
      await reported(`  const [value, setValue] = useState<string>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setFailed(false);
    void store().then(
      (next) => setValue(next),
      () => setFailed(true),
    );
  }, []);`),
    ).toEqual([1]);
  });

  test("reports a value whose failure only ever says so", async () => {
    expect(
      await reported(`  const [value, setValue] = useState<string>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const load = async () => {
      try {
        setValue(await store());
      } catch {
        setFailed(true);
      }
    };
    void load();
  }, []);`),
    ).toEqual([1]);
  });

  test("reports a text that is also what keeps the button shut", async () => {
    expect(
      await reported(`  const [message, tell] = useState("");
  const run = async (type: string) => {
    tell("Saving…");
    try {
      await store();
      close();
    } catch {
      tell(\`Check the \${type} list.\`);
    }
  };`),
    ).toEqual([1]);
  });

  test("accepts a machine that is asked for its next state", async () => {
    expect(
      await reported(`  const [older, setOlder] = useState("resting");
  const [messages, setMessages] = useState<string[]>([]);
  const move = (step: string) =>
    setOlder((current) => machine.next(current, step) ?? current);
  const read = async () => {
    move("read");
    try {
      const page = await store();
      setMessages((shown) => [...page, ...shown]);
      move("rest");
    } catch {
      move("fail");
    }
  };`),
    ).toEqual([]);
  });

  test("accepts why the work never started", async () => {
    expect(
      await reported(`  const [notice, setNotice] = useState("");
  const [value, setValue] = useState("");
  const run = async () => {
    if (!value) {
      setNotice("Nothing to store.");
      return;
    }
    await store(value);
    setNotice("");
    setValue("stored");
  };`),
    ).toEqual([]);
  });

  test("looks past a wait in a branch that leaves", async () => {
    expect(
      await reported(`  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const run = async (other: boolean) => {
    if (other) {
      await store("other");
      return;
    }
    setBusy(true);
    try {
      await store();
    } catch {
      setError("Not stored.");
    } finally {
      setBusy(false);
    }
  };`),
    ).toEqual([1]);
  });

  test("accepts a flag that is only busy or not", async () => {
    expect(
      await reported(`  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    try {
      await store();
    } finally {
      setBusy(false);
    }
  };`),
    ).toEqual([]);
  });

  test("accepts a value put back when it could not be stored", async () => {
    expect(
      await reported(`  const [value, setValue] = useState("");
  const run = async (next: string) => {
    const before = value;
    setValue(next);
    try {
      await store(next);
    } catch {
      setValue(before);
    }
  };`),
    ).toEqual([]);
  });

  test("keeps the states of two components apart", async () => {
    expect(
      await reported(`  const [error, setError] = useState("");
  const read = async () => {
    try {
      await store();
    } catch {
      setError("Not read.");
    }
  };
  return null;
}
export function Other() {
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    await store();
    setBusy(false);
  };`),
    ).toEqual([]);
  });
});
