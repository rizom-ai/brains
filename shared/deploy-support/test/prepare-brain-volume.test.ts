import { afterEach, describe, expect, it } from "bun:test";
import { runProcess } from "@brains/utils/run-process";
import { renderKamalDeploy } from "../src";
import {
  BRAIN_VOLUME_DIRECTORIES,
  prepareBrainVolume,
  renderPrepareBrainVolumeScript,
} from "../src/deploy-scripts/prepare-brain-volume";

const device = process.env["BRAIN_VOLUME_DEVICE"];

afterEach(() => {
  if (device === undefined) delete process.env["BRAIN_VOLUME_DEVICE"];
  else process.env["BRAIN_VOLUME_DEVICE"] = device;
});

describe("the brain volume", () => {
  it("holds every durable directory a deploy mounts", () => {
    const mounted = [
      ...renderKamalDeploy({ serviceName: "rover" }).matchAll(
        /- \/opt\/(brain-[a-z]+):/g,
      ),
    ].map((match) => match[1] ?? "");
    // Pulled and built again by a deploy.
    const rebuilt = ["brain-models", "brain-dist"];
    expect(
      [...new Set(mounted)].filter((n) => !rebuilt.includes(n)).sort(),
    ).toEqual([...BRAIN_VOLUME_DIRECTORIES].sort());
  });

  it("renders a script bash accepts", async () => {
    const result = await runProcess(["bash", "-n"], {
      stdin: renderPrepareBrainVolumeScript(),
    });
    expect(result.exitCode).toBe(0);
  });

  it("holds back Docker's socket as well as Docker until the disk is mounted", () => {
    expect(renderPrepareBrainVolumeScript()).toContain(
      "for unit in docker.service docker.socket; do",
    );
  });

  it("takes only a disk name that survives a reboot", async () => {
    process.env["BRAIN_VOLUME_DEVICE"] = "/dev/sdb";
    await expect(prepareBrainVolume()).rejects.toThrow("/dev/disk/by-id/");
  });
});
