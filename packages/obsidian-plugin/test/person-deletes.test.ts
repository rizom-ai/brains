import { describe, expect, it } from "bun:test";
import { PersonDeletes } from "../src/obsidian/person-deletes";
import { Soon, type Timers } from "../src/obsidian/soon";

/** A clock the test moves. */
function clock(): { now: () => number; pass: (ms: number) => void } {
  const time = { at: 1_000 };
  return {
    now: (): number => time.at,
    pass: (ms): void => {
      time.at += ms;
    },
  };
}

describe("which deletes are the person's", () => {
  it("does not take a file removed outside Obsidian for the person's delete", () => {
    const deletes = new PersonDeletes(clock().now);

    // A git branch switch or another sync tool: Obsidian was asked nothing.
    expect(deletes.covers("Idea.md")).toBe(false);
  });

  it("takes a file Obsidian was asked to delete for the person's", () => {
    const time = clock();
    const deletes = new PersonDeletes(time.now);

    const done = deletes.asked("Idea.md");
    // The event may come while the file goes to the trash, or just after.
    expect(deletes.covers("Idea.md")).toBe(true);
    time.pass(60_000);
    expect(deletes.covers("Idea.md")).toBe(true);
    done();
    time.pass(500);
    expect(deletes.covers("Idea.md")).toBe(true);
    expect(deletes.covers("Other.md")).toBe(false);
  });

  it("takes the files of a folder Obsidian was asked to delete", () => {
    const deletes = new PersonDeletes(clock().now);

    deletes.asked("post");
    expect(deletes.covers("post/one.md")).toBe(true);
    expect(deletes.covers("post/2026/two.md")).toBe(true);
    expect(deletes.covers("poster.md")).toBe(false);
    expect(deletes.covers("postscript/three.md")).toBe(false);
  });

  it("forgets the ask a moment after Obsidian finished", () => {
    const time = clock();
    const deletes = new PersonDeletes(time.now);

    deletes.asked("Idea.md")();
    time.pass(10_000);
    // The same name removed later by something else is not the person's.
    expect(deletes.covers("Idea.md")).toBe(false);
  });

  it("keeps an ask that is still running when an earlier one of the path finished", () => {
    const time = clock();
    const deletes = new PersonDeletes(time.now);

    const first = deletes.asked("Idea.md");
    deletes.asked("Idea.md");
    first();
    time.pass(10_000);
    expect(deletes.covers("Idea.md")).toBe(true);
  });
});

/** Timers the test fires. */
function timers(): Timers & { fire: () => void; waiting: () => number[] } {
  const set = new Map<number, { run: () => void; ms: number }>();
  const next = { id: 0 };
  return {
    set: (run, ms): number => {
      next.id += 1;
      set.set(next.id, { run, ms });
      return next.id;
    },
    clear: (id): void => {
      set.delete(id);
    },
    fire: (): void => {
      const due = [...set.values()];
      set.clear();
      due.forEach((one) => one.run());
    },
    waiting: (): number[] => [...set.values()].map((one) => one.ms),
  };
}

describe("a sync soon after a delete or a rename", () => {
  it("runs once, a moment after the last of a run of asks", () => {
    const fake = timers();
    const runs: number[] = [];
    const soon = new Soon(() => runs.push(1), 1_000, fake);

    soon.ask();
    soon.ask();
    soon.ask();
    expect(runs).toEqual([]);
    expect(fake.waiting()).toEqual([1_000]);

    fake.fire();
    expect(runs).toEqual([1]);
    expect(fake.waiting()).toEqual([]);

    soon.ask();
    fake.fire();
    expect(runs).toEqual([1, 1]);
  });

  it("does not run once it is stopped", () => {
    const fake = timers();
    const runs: number[] = [];
    const soon = new Soon(() => runs.push(1), 1_000, fake);

    soon.ask();
    soon.stop();
    fake.fire();
    expect(runs).toEqual([]);
  });
});
