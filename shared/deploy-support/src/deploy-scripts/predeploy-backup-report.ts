import { appendFileSync } from "node:fs";
import { redact } from "./deploy-log";
import { ASSET_FAILURE_PREFIX } from "./predeploy-backup-capture";

/** What the last failed capture left of its check of the brain's assets. */
export const ASSET_REPORT = "asset-verify.json";

/** The asset counts a backup reports, read back from its output. */
export interface PredeployAssetSummary {
  referenced: number;
  verified: number;
  failed: number;
}

export type PredeployBackupResult =
  /** `reason`: a new server, or one just restored from a recovery point. */
  | { applicable: false; reason: string }
  | {
      applicable: true;
      snapshotId: string;
      backupPath: string;
      sourceVersion: string;
      targetVersion: string;
      totalBytes: number;
      durationSeconds: number;
      verification: "passed";
      /** Absent when the backup reported no asset counts. */
      assets?: PredeployAssetSummary;
    };

/** The asset counts the capture printed, when it printed them. */
function parseAssetSummary(output: string): PredeployAssetSummary | undefined {
  const count = (name: string): number | undefined => {
    const match = new RegExp(`^${name}=(\\d+)$`, "m").exec(output);
    return match?.[1] === undefined ? undefined : Number(match[1]);
  };
  const referenced = count("ASSETS_REFERENCED");
  const verified = count("ASSETS_VERIFIED");
  const failed = count("ASSETS_FAILED");
  return referenced === undefined ||
    verified === undefined ||
    failed === undefined
    ? undefined
    : { referenced, verified, failed };
}

function assetSummaryLine(assets: PredeployAssetSummary): string {
  return `pre-deploy snapshot assets: ${assets.referenced} referenced, ${assets.verified} verified, ${assets.failed} failed`;
}

/** What the deploy log shows for a backup that completed. */
export function predeployBackupLogLines(
  result: PredeployBackupResult,
): string[] {
  if (!result.applicable) {
    return [`pre-deploy snapshot: not applicable (${result.reason})`];
  }
  return [
    `pre-deploy snapshot verified: ${result.snapshotId}`,
    ...(result.assets ? [assetSummaryLine(result.assets)] : []),
  ];
}

/** An entry's ID is often its title, so the log counts the entries instead. */
function countEntries(line: string): string {
  return line.replace(/ \((.*)\): /, (_, entries: string) => {
    const count = entries.split(", ").length;
    return ` (${count} ${count === 1 ? "entry" : "entries"}, named on the server in /opt/brain-state/backups/${ASSET_REPORT}): `;
  });
}

/**
 * What the deploy log shows for a backup that failed: the asset counts the
 * capture reached, and each failed asset with how many entries reference it.
 */
export function predeployBackupFailureLines(
  stdout: string,
  stderr: string,
): string[] {
  const assets = parseAssetSummary(stdout);
  return [
    ...(assets ? [assetSummaryLine(assets)] : []),
    ...stderr
      .split("\n")
      .filter((line) => line.startsWith(ASSET_FAILURE_PREFIX))
      .map(
        (line) =>
          `::error title=Pre-deploy backup::${countEntries(line.slice("pre-deploy snapshot: ".length).trim())}`,
      ),
  ];
}

/** Why a backup failed, in the server's own words and without what is private. */
export function predeployBackupDiagnostic(stderr: string): string {
  return stderr
    .split("\n")
    .filter((line) => !line.startsWith(ASSET_FAILURE_PREFIX))
    .map(redact)
    .join("\n")
    .trim()
    .slice(0, 1000);
}

/** The runtime's own notices from a successful capture, as workflow warnings;
 * other remote output (ssh host notes) stays out of the log. */
export function predeployBackupNotices(stderr: string): string[] {
  const prefix = "pre-deploy snapshot: ";
  return stderr
    .split("\n")
    .filter((line) => line.startsWith(prefix))
    .map(
      (line) =>
        `::warning title=Pre-deploy backup::${line.slice(prefix.length).trim()}`,
    );
}

export function parsePredeployBackupOutput(
  output: string,
): PredeployBackupResult {
  const reason = /^pre-deploy snapshot: not applicable \((.+)\)$/m.exec(
    output,
  )?.[1];
  if (reason !== undefined) return { applicable: false, reason };
  const values = new Map<string, string>();
  for (const line of output.split(/\r?\n/)) {
    const index = line.indexOf("=");
    if (index > 0) values.set(line.slice(0, index), line.slice(index + 1));
  }
  const snapshotId = values.get("SNAPSHOT_ID");
  const backupPath = values.get("BACKUP");
  const sourceVersion = values.get("SOURCE_VERSION");
  const targetVersion = values.get("TARGET_VERSION");
  const totalBytes = Number(values.get("TOTAL_BYTES"));
  const durationSeconds = Number(values.get("DURATION_SECONDS"));
  if (
    !snapshotId ||
    !backupPath ||
    !sourceVersion ||
    !targetVersion ||
    !Number.isSafeInteger(totalBytes) ||
    totalBytes < 0 ||
    !Number.isSafeInteger(durationSeconds) ||
    durationSeconds < 0 ||
    values.get("VERIFICATION") !== "passed"
  ) {
    throw new Error("Incomplete predeploy backup result");
  }
  const assets = parseAssetSummary(output);
  return {
    applicable: true,
    snapshotId,
    backupPath,
    sourceVersion,
    targetVersion,
    totalBytes,
    durationSeconds,
    verification: "passed",
    ...(assets && { assets }),
  };
}

export function appendWorkflowResult(result: PredeployBackupResult): void {
  const outputPath = process.env["GITHUB_OUTPUT"];
  const summaryPath = process.env["GITHUB_STEP_SUMMARY"];
  if (outputPath) {
    appendFileSync(
      outputPath,
      result.applicable
        ? `applicable=true\nsnapshot_id=${result.snapshotId}\nbackup_path=${result.backupPath}\n`
        : "applicable=false\n",
    );
  }
  if (summaryPath) {
    appendFileSync(
      summaryPath,
      result.applicable
        ? `### Verified pre-deploy snapshot\n- Snapshot: \`${result.snapshotId}\`\n- Path: \`${result.backupPath}\`\n- Bytes: \`${result.totalBytes}\`\n- Duration: \`${result.durationSeconds}s\`\n- Verification: passed\n${result.assets ? `- Assets: ${result.assets.referenced} referenced, ${result.assets.verified} verified, ${result.assets.failed} failed\n` : ""}`
        : `### Pre-deploy snapshot\nNot applicable: ${result.reason}.\n`,
    );
  }
}
