/** @jsxImportSource react */
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { Window } from "happy-dom";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { installDomGlobals, type RestoreGlobals } from "@brains/test-utils";
import { useGuestGate, type GuestGate } from "./use-guest-gate";
import { useGuestBoxReopen } from "./use-guest-box-reopen";

let restoreGlobals: RestoreGlobals;
let windowInstance: Window;
let root: Root;

beforeEach(() => {
  windowInstance = new Window({ url: "http://brain.test/" });
  restoreGlobals = installDomGlobals(windowInstance);
  const container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  await windowInstance.happyDOM.abort();
  windowInstance.close();
  restoreGlobals();
});

interface Scheduled {
  work: () => void;
  milliseconds: number;
  cancelled: boolean;
}

async function render(enabled = true): Promise<{
  gate: () => GuestGate;
  scheduled: Scheduled[];
  reopened: () => number;
}> {
  let latest: GuestGate | undefined;
  let reopened = 0;
  const scheduled: Scheduled[] = [];
  function Probe(): null {
    const gate = useGuestGate();
    latest = gate;
    useGuestBoxReopen({
      gate,
      enabled,
      onReopen: (): void => {
        reopened += 1;
      },
      schedule: (work, milliseconds) => {
        const entry: Scheduled = { work, milliseconds, cancelled: false };
        scheduled.push(entry);
        return (): void => {
          entry.cancelled = true;
        };
      },
    });
    return null;
  }
  await act(async () => {
    root.render(createElement(Probe));
  });
  return {
    gate: (): GuestGate => {
      if (!latest) throw new Error("hook did not render");
      return latest;
    },
    scheduled,
    reopened: (): number => reopened,
  };
}

async function pause(gate: () => GuestGate, seconds: number): Promise<void> {
  await act(async () => {
    gate().setBoxReopensAt(Date.now() + seconds * 1000);
    gate().setBoxState("paused");
  });
}

describe("useGuestBoxReopen", () => {
  it("reopens the box when the wait the brain gave has passed, and says so", async () => {
    const harness = await render();
    await pause(harness.gate, 90);

    expect(harness.scheduled).toHaveLength(1);
    const wait = harness.scheduled[0];
    if (!wait) throw new Error("Nothing was scheduled");
    expect(wait.milliseconds).toBeGreaterThan(89_000);
    expect(wait.milliseconds).toBeLessThanOrEqual(90_000);
    expect(harness.gate().boxState).toBe("paused");

    await act(async () => wait.work());

    expect(harness.reopened()).toBe(1);
    expect(harness.gate().boxState).toBe("reopened");
    expect(harness.gate().boxReopensAt).toBeUndefined();
  });

  it("calls the wait off when the visitor has moved on", async () => {
    const harness = await render();
    await pause(harness.gate, 90);
    await act(async () => harness.gate().setBoxState("ready"));

    expect(harness.scheduled[0]?.cancelled).toBe(true);
    expect(harness.reopened()).toBe(0);
  });

  it("waits for nothing outside a pause, or on the full page", async () => {
    const box = await render();
    await act(async () => box.gate().setBoxState("limit"));
    expect(box.scheduled).toHaveLength(0);
    await act(async () => root.unmount());

    const container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
    const page = await render(false);
    await pause(page.gate, 90);
    expect(page.scheduled).toHaveLength(0);
  });
});
