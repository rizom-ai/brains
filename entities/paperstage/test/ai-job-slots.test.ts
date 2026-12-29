import { describe, expect, it } from "bun:test";
import { drawPieceJob } from "../src/jobs/draw-piece";
import { redrawPieceJob } from "../src/jobs/redraw-piece";
import { writeOutlineJob } from "../src/jobs/write-outline";
import { AI_JOB_SLOTS } from "../src/jobs/slots";
import { paperstagePiece } from "../src/paperstage-piece";

// Drawing and writing mostly wait on an AI provider: they run in slots of
// their own, so a queue of visitors' drawings never waits behind a site
// build, and a site build never behind them.
describe("paperstage's AI jobs", () => {
  it("run in slots of their own", () => {
    expect(AI_JOB_SLOTS).toBeGreaterThan(4);
    expect(drawPieceJob(() => paperstagePiece).slots).toBe(AI_JOB_SLOTS);
    expect(redrawPieceJob(() => paperstagePiece).slots).toBe(AI_JOB_SLOTS);
    expect(writeOutlineJob().slots).toBe(AI_JOB_SLOTS);
  });
});
