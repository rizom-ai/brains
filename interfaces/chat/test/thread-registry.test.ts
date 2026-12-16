import { describe, expect, it } from "bun:test";
import type { SentMessage } from "chat";
import { ThreadRegistry } from "../src/thread-registry";
import type { ChatThread } from "../src/types";

/** Only the id matters to the registry; nothing here posts or edits. */
function sent(id: string): SentMessage {
  // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- the registry stores the message and reads only its id
  return { id } as SentMessage;
}

function thread(id: string): ChatThread {
  // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- the registry stores the thread and reads only its id
  return { id } as ChatThread;
}

describe("ThreadRegistry sent messages", () => {
  it("keeps at most the configured number, evicting the oldest first", () => {
    const registry = new ThreadRegistry(60_000, 3);

    for (const id of ["m1", "m2", "m3", "m4", "m5"]) {
      registry.trackMessage("slack:C1:t1", sent(id));
    }

    expect(registry.getMessage("slack:C1:t1", "m1")).toBeUndefined();
    expect(registry.getMessage("slack:C1:t1", "m2")).toBeUndefined();
    expect(registry.getMessage("slack:C1:t1", "m3")?.id).toBe("m3");
    expect(registry.getMessage("slack:C1:t1", "m5")?.id).toBe("m5");
  });

  it("counts a message edited in place as recent, so a live turn keeps it", () => {
    const registry = new ThreadRegistry(60_000, 3);

    registry.trackMessage("slack:C1:t1", sent("progress"));
    registry.trackMessage("slack:C1:t1", sent("m2"));
    registry.trackMessage("slack:C1:t1", sent("m3"));
    // The progress message is edited again: it is tracked anew.
    registry.trackMessage("slack:C1:t1", sent("progress"));
    registry.trackMessage("slack:C1:t1", sent("m4"));

    expect(registry.getMessage("slack:C1:t1", "progress")?.id).toBe("progress");
    expect(registry.getMessage("slack:C1:t1", "m2")).toBeUndefined();
  });

  it("keeps a running turn's progress editable during traffic in other threads", () => {
    const registry = new ThreadRegistry(60_000, 2);
    const end = registry.beginTurn("slack:C1:t1");
    registry.trackMessage("slack:C1:t1", sent("progress"));
    registry.trackMessage("slack:C2:t2", sent("m1"));
    registry.trackMessage("slack:C2:t2", sent("m2"));
    expect(registry.getMessage("slack:C1:t1", "progress")?.id).toBe("progress");
    expect(registry.getMessage("slack:C2:t2", "m1")).toBeUndefined();
    end();
    registry.trackMessage("slack:C2:t2", sent("m3"));
    expect(registry.getMessage("slack:C1:t1", "progress")).toBeUndefined();
  });

  it("clearing a channel does not discard another thread whose id extends it", () => {
    const registry = new ThreadRegistry();
    registry.set(thread("slack:C1"), "one");
    registry.set(thread("slack:C1:t1"), "two");
    registry.trackMessage("slack:C1:t1", sent("progress"));
    registry.clearOwner("one");
    expect(registry.get("slack:C1")).toBeUndefined();
    expect(registry.getMessage("slack:C1:t1", "progress")?.id).toBe("progress");
  });

  it("drops a thread's messages when the thread itself expires", async () => {
    const registry = new ThreadRegistry(5);
    registry.set(thread("slack:C1:t1"));
    registry.trackMessage("slack:C1:t1", sent("m1"));

    await Bun.sleep(10);
    // Registering any thread sweeps the expired ones.
    registry.set(thread("slack:C1:t2"));
    registry.trackMessage("slack:C1:t2", sent("m2"));

    expect(registry.getMessage("slack:C1:t1", "m1")).toBeUndefined();
    expect(registry.getMessage("slack:C1:t2", "m2")?.id).toBe("m2");
  });
});
