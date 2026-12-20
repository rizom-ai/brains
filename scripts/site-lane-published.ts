#!/usr/bin/env bun
/**
 * Whether every package the site lane publishes is on npm at its workspace
 * version. Exits 0 when all are, 1 when any is missing. A site release that
 * published @rizom/site but not every theme is unfinished, so checking the
 * site package alone is not enough.
 *
 * --wait: keep checking while the registry catches up with a publish, up to
 * the registry propagation deadline.
 */
import { getPackages } from "@manypkg/get-packages";
import { RegistryNotReady, untilPublished } from "./lib/registry-propagation";
import {
  missingSiteLanePackages,
  siteLanePackages,
  type SiteLanePackage,
} from "./lib/site-lane-published";

async function onNpm(name: string, version: string): Promise<boolean> {
  const view = Bun.spawn(["npm", "view", `${name}@${version}`, "version"], {
    stdout: "pipe",
    stderr: "ignore",
  });
  const output = (await new Response(view.stdout).text()).trim();
  await view.exited;
  return output === version;
}

function describe(missing: readonly SiteLanePackage[]): string {
  return missing.map(({ name, version }) => `${name}@${version}`).join(", ");
}

const lane = siteLanePackages((await getPackages(process.cwd())).packages);
const wait = process.argv.includes("--wait");

const check = async (): Promise<void> => {
  const missing = await missingSiteLanePackages(lane, onNpm);
  if (missing.length > 0) {
    throw new RegistryNotReady(`Not on npm: ${describe(missing)}`);
  }
};

try {
  await (wait ? untilPublished(check) : check());
  console.log(`All ${lane.length} site-lane packages are on npm.`);
} catch (error) {
  if (!(error instanceof RegistryNotReady)) throw error;
  console.log(error.message);
  process.exit(1);
}
