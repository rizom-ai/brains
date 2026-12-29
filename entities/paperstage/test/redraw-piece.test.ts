import { afterEach, describe, expect, it } from "bun:test";
import { greenPicture, pieceJobs, type PieceJobs } from "./piece-job-harness";

const opened: PieceJobs[] = [];
afterEach(async () => {
  await Promise.all(opened.splice(0).map((jobs) => jobs.cleanup()));
});

async function open(
  options: Parameters<typeof pieceJobs>[0] = {},
): Promise<PieceJobs> {
  const jobs = await pieceJobs(options);
  opened.push(jobs);
  return jobs;
}

const PIECE = "drawn-a1b2c3d4e5f6";

/** A piece drawn for a visitor, in cut paper, to redraw. */
async function withPiece(jobs: PieceJobs): Promise<void> {
  await jobs.run("paperstage-piece:draw", {
    id: PIECE,
    prompt: "a lighthouse in a storm",
    stage: "paper",
  });
}

describe("redrawing a piece in another family", () => {
  it("redraws it from the piece itself, laid on the green, and keeps it as the piece's drawing for that family", async () => {
    const jobs = await open();
    await withPiece(jobs);

    await jobs.run("paperstage-piece:redraw", { from: PIECE, family: "print" });

    expect(jobs.edits).toHaveLength(1);
    expect(jobs.edits[0]?.prompt).toContain("Redraw this exact piece");
    expect(jobs.edits[0]?.prompt).toContain("risograph");
    expect(jobs.edits[0]).toMatchObject({
      width: 1024,
      height: 1024,
      corner: [0, 255, 0, 255],
    });
    const stored = await jobs.stored(`${PIECE}--print`);
    expect(stored?.visibility).toBe("public");
    expect(stored?.metadata).toMatchObject({
      family: "print",
      from: PIECE,
      mediaType: "image/webp",
      format: "webp",
      width: 10,
      height: 12,
    });
    const bytes = await jobs.bytes(`${PIECE}--print`);
    expect(new TextDecoder().decode(bytes.subarray(8, 12))).toBe("WEBP");
  });

  it("redraws for Theatre in its own indigo cut paper, and records the stage", async () => {
    const jobs = await open();
    await jobs.run("paperstage-piece:draw", {
      id: PIECE,
      prompt: "a lighthouse in a storm",
      stage: "riso",
    });

    await jobs.run("paperstage-piece:redraw", {
      from: PIECE,
      family: "cut-paper",
      stage: "theatre",
    });

    expect(jobs.edits[0]?.prompt).toContain("cut from paper");
    expect(jobs.edits[0]?.prompt).toContain("#1F1B3D");
    const stored = await jobs.stored(`${PIECE}--cut-paper`);
    expect(stored?.metadata).toMatchObject({
      family: "cut-paper",
      from: PIECE,
      stage: "theatre",
    });
  });

  it("traces a flat drawing to an SVG colored by the stage", async () => {
    const jobs = await open({
      edited: async () =>
        greenPicture([
          { x: 8, y: 8, w: 12, h: 6, rgb: [24, 19, 42] },
          { x: 8, y: 14, w: 12, h: 6, rgb: [184, 65, 12] },
        ]),
    });
    await withPiece(jobs);

    await jobs.run("paperstage-piece:redraw", { from: PIECE, family: "flat" });

    expect(jobs.edits[0]?.prompt).toContain("#8A84A0");
    const stored = await jobs.stored(`${PIECE}--flat`);
    expect(stored?.metadata).toMatchObject({
      family: "flat",
      from: PIECE,
      mediaType: "image/svg+xml",
      format: "svg",
      width: 12,
      height: 12,
    });
    const svg = new TextDecoder().decode(await jobs.bytes(`${PIECE}--flat`));
    expect(svg).toStartWith("<svg");
    expect(svg).toContain('viewBox="0 0 12 12"');
    expect(svg).toContain("var(--ps-flat-ink, #18132A)");
    expect(svg).toContain("var(--ps-flat-accent, #B8410C)");
  });

  it("fails, and saves nothing, when the piece is not there", async () => {
    const jobs = await open();

    const failed = await jobs
      .run("paperstage-piece:redraw", { from: PIECE, family: "print" })
      .then(
        () => undefined,
        (error: unknown) => error,
      );

    expect(String(failed)).toContain("No picture to redraw");
    expect(jobs.edits).toHaveLength(0);
    expect(await jobs.stored(`${PIECE}--print`)).toBeNull();
  });

  it("fails before drawing when the image model cannot edit", async () => {
    const jobs = await open({ canEdit: false });
    await withPiece(jobs);

    const failed = await jobs
      .run("paperstage-piece:redraw", {
        from: PIECE,
        family: "print",
        spendLeaseId: "lease-1",
      })
      .then(
        () => undefined,
        (error: unknown) => error,
      );

    expect(String(failed)).toContain("Redrawing is not available");
    expect(jobs.edits).toHaveLength(0);
    expect(jobs.settled).toEqual([{ leaseId: "lease-1", cost: 0 }]);
  });

  it("fails, and saves nothing, when the redraw holds only the ground", async () => {
    const jobs = await open({ edited: async () => greenPicture([]) });
    await withPiece(jobs);

    const failed = await jobs
      .run("paperstage-piece:redraw", { from: PIECE, family: "flat" })
      .then(
        () => undefined,
        (error: unknown) => error,
      );

    expect(String(failed)).toContain("nothing was drawn");
    expect(await jobs.stored(`${PIECE}--flat`)).toBeNull();
  });
});

describe("charging a redraw to the brain's budget", () => {
  it("settles the lease to the measured cost", async () => {
    const jobs = await open({ costMicroUsd: 61_180 });
    await withPiece(jobs);

    await jobs.run("paperstage-piece:redraw", {
      from: PIECE,
      family: "print",
      spendLeaseId: "lease-1",
    });

    expect(jobs.settled).toEqual([{ leaseId: "lease-1", cost: 61_180 }]);
  });

  it("settles to the whole quote when the redraw fails, as it may have been billed", async () => {
    const jobs = await open({
      edited: async () => {
        throw new Error("Image editing failed");
      },
    });
    await withPiece(jobs);

    await jobs
      .run("paperstage-piece:redraw", {
        from: PIECE,
        family: "print",
        spendLeaseId: "lease-1",
      })
      .catch(() => undefined);

    expect(jobs.settled).toEqual([{ leaseId: "lease-1", cost: "unknown" }]);
  });
});
