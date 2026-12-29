import { describe, expect, it } from "bun:test";
import { runProcess } from "@brains/utils/run-process";
import { defineStateMachine } from "@brains/utils/state-machine";
import {
  buildMoveBrainVolumeCommand,
  VOLUME_MOVE,
  renderMoveBrainVolumeScript,
} from "../src/deploy-scripts/move-brain-volume";
import {
  configureMountsShell,
  renderPrepareBrainVolumeScript,
} from "../src/deploy-scripts/prepare-brain-volume";

describe("moving a running brain to a backup volume", () => {
  it.each([
    ["the script", renderMoveBrainVolumeScript()],
    ["the command that installs it", buildMoveBrainVolumeCommand(10)],
  ])("renders %s so bash accepts it", async (_name, stdin) => {
    const result = await runProcess(["bash", "-n"], { stdin });
    expect(result.exitCode).toBe(0);
  });

  it("goes from one state to the next as declared", () => {
    expect(() => defineStateMachine(VOLUME_MOVE)).not.toThrow();
    const script = renderMoveBrainVolumeScript();
    for (const state of VOLUME_MOVE.states) {
      expect(script).toContain(`\n  ${state})`);
    }
  });

  it("mounts the volume at boot the way a new server does", () => {
    expect(renderMoveBrainVolumeScript()).toContain(configureMountsShell);
    expect(renderPrepareBrainVolumeScript()).toContain(configureMountsShell);
  });

  it("reserves the space again after a trim and before Docker starts", () => {
    const script = renderMoveBrainVolumeScript();
    expect(script).toContain(
      String.raw`'[Service]\nExecStartPost=/usr/bin/fallocate --length %sG %s\n'`,
    );
    expect(script).toContain(
      String.raw`'[Service]\nExecStartPre=-/usr/bin/fallocate --length %sG %s\n'`,
    );
  });

  it("undoes the move on any failure until the brain is ready", () => {
    const script = renderMoveBrainVolumeScript();
    const at = (text: string): number => {
      const index = script.indexOf(text);
      expect(index).toBeGreaterThan(-1);
      return index;
    };
    const undoArmed = at("trap 'status=$?");
    const disarmed = at("\ntrap - EXIT\n");
    expect(undoArmed).toBeLessThan(at('fallocate --length "'));
    expect(at("did not become ready on the new volume")).toBeLessThan(disarmed);
    expect(disarmed).toBeLessThan(at('rm "$before/moving"'));
  });

  it("runs the move apart from the connection that started it", () => {
    expect(buildMoveBrainVolumeCommand(10)).toContain("systemd-run");
  });

  it.each([Number.NaN, 0, 4, 7.5])("refuses a volume of %p GB", (size) => {
    expect(() => buildMoveBrainVolumeCommand(size)).toThrow(
      "BRAIN_VOLUME_SIZE_GB",
    );
  });
});
