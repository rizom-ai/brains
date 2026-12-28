#!/usr/bin/env bun
/**
 * Build entrypoint for @rizom/brain.
 *
 * This file is the single entry point that the build script compiles
 * into dist/brain.js. It wires together:
 *
 * 1. The canonical brain definition
 * 2. The boot function (reads brain.yaml, resolves config, boots App)
 * 3. The CLI (parseArgs, runCommand)
 *
 * In the monorepo, this file is NOT used — `bun run brain` runs
 * src/index.ts directly (no models registered, subprocess runner path).
 */

// Passkey verification (@simplewebauthn/server, through @peculiar/x509) uses
// tsyringe, which needs this polyfill evaluated before it. The order must not
// depend on which module happens to be evaluated first.
import "reflect-metadata";

// ─── Register the canonical definition and built-in package refs ─────────

import { setCanonicalDefinition } from "../src/lib/definition-registry";
import { processPeerChannel } from "../src/lib/process-peer-channel";

// Loaded when a definition is first asked for: the brain's whole module graph
// is evaluated only by a process that boots it, never by the supervisor or a
// command such as `--version`.
setCanonicalDefinition(async () => {
  const [
    { default: canonicalBrain },
    { registerPackage },
    { default: defaultSite },
    { default: organizationSite },
    { default: defaultTheme },
    { default: rizomTheme },
  ] = await Promise.all([
    import("../src/model/canonical-brain"),
    import("@brains/app"),
    import("@brains/site-default"),
    import("@brains/site-organization"),
    import("@rizom/theme-default"),
    import("@brains/theme-rizom"),
  ]);
  registerPackage("@brains/site-default", defaultSite);
  registerPackage("@brains/site-organization", organizationSite);
  registerPackage("@rizom/theme-default", defaultTheme);
  registerPackage("@brains/theme-rizom", rizomTheme);
  return canonicalBrain;
});

// ─── Register boot function ───────────────────────────────────────────────

import { setBootFn, type BootedBrain } from "../src/lib/boot";
import { startWorkerHeartbeat } from "../src/lib/process-supervisor";
import { startPeriodicCollection } from "../src/lib/periodic-collection";
import { readFileSync } from "fs";
import { join } from "path";
import { ConsoleLogger, withProcessRole } from "@brains/utils/logger";

setBootFn(async (cwd, definition, flags): Promise<BootedBrain | void> => {
  // Data, cache and dist paths default relative to the process, and the
  // supervised children already run in the instance directory. Boot there
  // too, or a CLI launched elsewhere (dev scripts set INIT_CWD) migrates and
  // reads stores the children never open.
  if (process.cwd() !== cwd) process.chdir(cwd);

  const {
    resolve,
    parseBrainYaml,
    InstanceOverridesParseError,
    App,
    handleCLI,
    registerOverridePackages,
  } = await import("@brains/app");
  const { registerConventionalSiteTheme } =
    await import("../src/lib/register-conventional-site-theme");

  const yaml = readFileSync(join(cwd, "brain.yaml"), "utf-8");
  let brainYaml;
  try {
    brainYaml = parseBrainYaml(yaml);
  } catch (err) {
    // Printed before the brain's logging is configured; still names the
    // child it came from.
    if (err instanceof InstanceOverridesParseError) {
      console.error(withProcessRole(`❌ ${err.message}`));
    } else {
      console.error(
        withProcessRole(
          `❌ unexpected error parsing brain.yaml: ${getErrorMessage(err)}`,
        ),
      );
    }
    process.exit(1);
  }

  const { overrides } = brainYaml;

  // Dynamically import @-prefixed package refs from brain.yaml
  // (site.package, plugin config values) and register them in the
  // package registry so resolve() can find them. Without this step,
  // brain.yaml's site.package override silently falls back to the
  // brain definition's default site.
  await registerOverridePackages(overrides);

  // Convention-based local authoring: if brain.yaml does not pick a site
  // package or theme explicitly, use ./src/site.tsx and ./src/theme.css.
  const effectiveOverrides = await registerConventionalSiteTheme(
    cwd,
    overrides,
  );

  // What brain.yaml gets wrong is logged once per start: by the migrate child,
  // or by a boot in place. Web and worker read the same file right after, and
  // a one-off command starts nothing.
  const reportsSettings = !flags.childRole && flags.mode !== "register-only";
  const config = resolve(
    definition,
    process.env,
    effectiveOverrides,
    reportsSettings ? ConsoleLogger.getInstance() : undefined,
    brainYaml,
  );

  if (flags.operation === "migrate") {
    const app = App.create(config);
    await app.migrate({ activateModels: true });
    return;
  }

  if (flags.mode) {
    const app = App.create(config);
    await app.initialize({ mode: flags.mode });
    return app;
  }

  if (flags.chat) {
    // `brain chat` carries no `--cli` on its command line, so the REPL is
    // asked for here.
    await handleCLI(config, { cli: true });
    return;
  }

  await handleCLI(config, {
    ...(flags.migrationsCompleted && { migrationsCompleted: true }),
    ...(flags.stopOnStdinEnd && { stopOnStdinEnd: true }),
    ...(flags.childRole && {
      processRole: flags.childRole,
      // Tells the other app role, through the supervisor, what this one changed.
      peerChannel: processPeerChannel(process),
    }),
    ...(flags.childRole === "web" &&
      process.send && {
        requestModelRestart: (): void => {
          process.send?.({ type: "restart-models" });
        },
      }),
    ...(flags.childRole && {
      onRuntimeReady: (): void => {
        const sendSupervisorMessage = (
          type: "runtime-ready" | "worker-ready" | "worker-heartbeat",
        ): void => {
          if (!process.send) {
            throw new Error(
              `Supervised Brain ${flags.childRole} child has no IPC channel`,
            );
          }
          process.send({ type });
        };

        sendSupervisorMessage(
          flags.childRole === "web" ? "runtime-ready" : "worker-ready",
        );
        // An import burst's garbage would otherwise stay resident.
        startPeriodicCollection();
        if (flags.childRole === "worker") {
          startWorkerHeartbeat((): void =>
            sendSupervisorMessage("worker-heartbeat"),
          );
        }
      },
    }),
  });
});

// ─── Run CLI ──────────────────────────────────────────────────────

import { parseCommandLine } from "../src/parse-args";
import { runCommand } from "../src/run-command";
import { reexecLocalBrain } from "../src/lib/local-reexec";
import { getInvocationCwd } from "../src/lib/invocation-cwd";
import { getErrorMessage } from "@brains/utils/error";
import { printCommandResult } from "../src/lib/print-command-result";

// Resolve the directory the user invoked us from. Mirrors src/index.ts —
// must be passed explicitly into runCommand because the minifier may inline
// away the `cwd ?? process.cwd()` fallback inside runCommand otherwise.
const cwd = getInvocationCwd();

// Local over global: a local install that isn't this process runs the command.
const handedOff = await reexecLocalBrain({ cwd, args: process.argv.slice(2) });
if (handedOff !== undefined) process.exit(handedOff);

const commandLine = parseCommandLine(process.argv.slice(2));
const status = printCommandResult(
  "failure" in commandLine
    ? commandLine.failure
    : await runCommand(commandLine.parsed, cwd),
);
if (status !== 0) process.exit(status);
