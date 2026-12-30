#!/usr/bin/env bun
/**
 * Whether every package the site lane publishes is on npm at the version the
 * checked-out commit gives it. Exits 0 when all are, 1 when any is missing. A
 * site release that published @rizom/site but not every theme is unfinished,
 * so checking the site package alone is not enough.
 *
 * --wait: keep checking while the registry catches up with a publish, up to
 * the registry propagation deadline.
 */
import {
  describePackages,
  lanePackagesAt,
  missingPackages,
} from "./lib/lane-published";
import {
  NEVER_SERVED_ADVICE,
  RegistryNotReady,
  untilPublished,
} from "./lib/registry-propagation";
import { gitIn } from "./lib/version-commit";

async function onNpm(name: string, version: string): Promise<boolean> {
  const view = Bun.spawn(["npm", "view", `${name}@${version}`, "version"], {
    stdout: "pipe",
    stderr: "ignore",
  });
  const output = (await new Response(view.stdout).text()).trim();
  await view.exited;
  return output === version;
}

const lane = await lanePackagesAt(gitIn(process.cwd()), "HEAD", "site");
const wait = process.argv.includes("--wait");

const check = async (): Promise<void> => {
  const missing = await missingPackages(lane, onNpm);
  if (missing.length > 0) {
    throw new RegistryNotReady(`Not on npm: ${describePackages(missing)}`);
  }
};

try {
  await (wait
    ? untilPublished(check, { atDeadline: NEVER_SERVED_ADVICE })
    : check());
  console.log(`All ${lane.length} site-lane packages are on npm.`);
} catch (error) {
  if (!(error instanceof RegistryNotReady)) throw error;
  console.log(error.message);
  process.exit(1);
}
