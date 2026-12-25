import { describe, expect, it } from "bun:test";
import {
  notePeerContent,
  outsidePeerContent,
  peerContentRead,
  trackPeerContent,
} from "../src";

describe("what was read of other brains", () => {
  it("is kept for the work that read it, and for nothing else", async () => {
    notePeerContent(["untracked.example"]);
    expect(peerContentRead()).toEqual([]);

    const [first, second] = await Promise.all([
      trackPeerContent(async () => {
        notePeerContent(["b.example"]);
        await Bun.sleep(1);
        notePeerContent(["a.example", "b.example"]);
        return peerContentRead();
      }),
      trackPeerContent(async () => {
        await Bun.sleep(1);
        return peerContentRead();
      }),
    ]);
    expect(first).toEqual(["a.example", "b.example"]);
    expect(second).toEqual([]);
    expect(peerContentRead()).toEqual([]);
  });

  it("carries on what was read before, and leaves out work on its own account", () => {
    trackPeerContent(() => {
      expect(peerContentRead()).toEqual(["a.example"]);
      outsidePeerContent(() => {
        expect(peerContentRead()).toEqual([]);
        notePeerContent(["c.example"]);
      });
      expect(peerContentRead()).toEqual(["a.example"]);
    }, ["a.example"]);
  });
});
