import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { useAction, type Action } from "../src";

interface Deferred {
  readonly promise: Promise<void>;
  readonly resolve: () => void;
  readonly reject: (cause: Error) => void;
}

const deferred = (): Deferred => Promise.withResolvers<void>();

let root: Root;
let action: Action;

function Probe(): ReactElement | null {
  action = useAction();
  return null;
}

beforeEach(async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  root = createRoot(document.createElement("div"));
  await act(async () => root.render(<Probe />));
});

afterEach(async () => {
  await act(async () => root.unmount());
  Reflect.deleteProperty(globalThis, "IS_REACT_ACT_ENVIRONMENT");
});

describe("useAction", () => {
  it("runs, and rests when there is nothing to say", async () => {
    const work = deferred();
    let done: Promise<boolean> | undefined;
    expect(action.state).toEqual({ kind: "resting" });
    await act(async () => {
      done = action.run(() => work.promise, {
        failed: "Not saved.",
        what: "save",
        saying: "Saving…",
      });
    });
    expect(action.running).toBe(true);
    expect(action.state).toEqual({
      kind: "running",
      what: "save",
      said: "Saving…",
    });
    await act(async () => work.resolve());
    expect(await done).toBe(true);
    expect(action.state).toEqual({ kind: "resting" });
  });

  it("says how the work ended", async () => {
    await act(async () => {
      await action.run(async () => ({ done: "Saved." }), { failed: "No." });
    });
    expect(action.state).toEqual({ kind: "done", said: "Saved." });
    expect(action.failure).toBeUndefined();

    let done: boolean | undefined;
    await act(async () => {
      done = await action.run(async () => ({ failed: "Changed meanwhile." }), {
        failed: "No.",
      });
    });
    expect(done).toBe(false);
    expect(action.failure).toBe("Changed meanwhile.");
  });

  it("says why the work threw", async () => {
    await act(async () => {
      await action.run(
        async () => {
          throw new Error("offline");
        },
        { failed: (cause) => `Not saved: ${String(cause)}` },
      );
    });
    expect(action.failure).toBe("Not saved: Error: offline");
    expect(action.running).toBe(false);
  });

  it("starts nothing while it runs, also within one moment", async () => {
    const work = deferred();
    let started = 0;
    const press = (): Promise<boolean> =>
      action.run(
        () => {
          started += 1;
          return work.promise;
        },
        { failed: "No." },
      );
    let second: Promise<boolean> | undefined;
    await act(async () => {
      void press();
      second = press();
    });
    expect(started).toBe(1);
    expect(await second).toBe(false);
    await act(async () => work.resolve());
    await act(async () => void (await press()));
    expect(started).toBe(2);
  });

  it("no longer reports work that was forgotten, and starts anew", async () => {
    const first = deferred();
    const currents: boolean[] = [];
    await act(async () => {
      void action.run(
        async ({ current, say }) => {
          await first.promise;
          currents.push(current());
          say("Late.");
          return { done: "Late." };
        },
        { failed: "No." },
      );
    });
    await act(async () => action.forget());
    expect(action.state).toEqual({ kind: "resting" });

    const next = deferred();
    await act(async () => {
      void action.run(() => next.promise, { failed: "No.", what: "next" });
    });
    await act(async () => first.resolve());
    expect(currents).toEqual([false]);
    expect(action.state).toMatchObject({ kind: "running", what: "next" });
    await act(async () => next.resolve());
    expect(action.state).toEqual({ kind: "resting" });
  });

  it("takes its last word away, but not from work that runs", async () => {
    await act(async () => {
      await action.run(async () => ({ done: "Saved." }), { failed: "No." });
    });
    await act(async () => action.clear());
    expect(action.state).toEqual({ kind: "resting" });

    const work = deferred();
    await act(async () => {
      void action.run(() => work.promise, { failed: "No." });
    });
    await act(async () => action.clear());
    expect(action.running).toBe(true);
    await act(async () => work.resolve());
    expect(action.running).toBe(false);
  });

  it("tells the work that the component is gone", async () => {
    const work = deferred();
    const currents: boolean[] = [];
    await act(async () => {
      void action.run(
        async ({ current }) => {
          currents.push(current());
          await work.promise;
          currents.push(current());
        },
        { failed: "No." },
      );
    });
    await act(async () => root.unmount());
    await act(async () => work.resolve());
    expect(currents).toEqual([true, false]);
  });

  it("says how far it is", async () => {
    const work = deferred();
    await act(async () => {
      void action.run(
        async ({ say }) => {
          say("Checking…");
          await work.promise;
        },
        { failed: "No." },
      );
    });
    expect(action.said).toBe("Checking…");
    await act(async () => work.resolve());
    expect(action.said).toBeUndefined();
  });
});
