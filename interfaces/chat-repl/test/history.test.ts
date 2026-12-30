import { describe, expect, it } from "bun:test";
import { CommandHistory } from "../src/features/history";

describe("the terminal chat's command history", () => {
  it("starts from the last command again after it was sent once more", () => {
    const history = new CommandHistory();
    history.add("a");
    history.add("b");
    expect(history.previous()).toBe("b");
    history.add("b");
    expect(history.previous()).toBe("b");
    expect(history.previous()).toBe("a");
    expect(history.getAll()).toEqual(["a", "b"]);
  });
});
