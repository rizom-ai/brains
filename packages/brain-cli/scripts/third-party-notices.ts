import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { bundledPackages } from "@brains/build-tools";
import { z } from "@brains/utils/zod";

const packageSchema = z.object({
  name: z.string().min(1),
  version: z.string().min(1),
  license: z.string().min(1).optional(),
});

// These name their license only in the license file they ship, not in
// package.json. Read the file before adding one.
const named = new Map([["khroma", "MIT"]]);

// These tarballs don't include a top-level license file. Preserve the
// notices from their upstream licenses or READMEs alongside the terms.
// Where the project names only its license, identify it without inventing
// a copyright year or copyright holder. Review new omissions at build time.
const supplements = new Map([
  ["@ai-sdk/provider-utils", "Copyright 2023 Vercel, Inc."],
  ["drizzle-orm", "https://github.com/drizzle-team/drizzle-orm"],
  ["@libsql/client", "Copyright (c) 2023 libSQL"],
  ["@libsql/core", "Copyright (c) 2023 libSQL"],
  ["@libsql/isomorphic-ws", "Copyright 2023 the sqld authors"],
  [
    "react-remove-scroll-bar",
    "Copyright (c) 2025 Anton Korzunov <thekashey@gmail.com>",
  ],
  [
    "promise-limit",
    "Author: Tim Macfarlane (https://github.com/featurist/promise-limit)",
  ],
  ["@stylexjs/stylex", "Copyright (c) Meta Platforms, Inc. and affiliates."],
  [
    "@sapphire/async-queue",
    "Copyright © 2020 The Sapphire Community and its contributors",
  ],
  [
    "@sapphire/snowflake",
    "Copyright © 2020 The Sapphire Community and its contributors",
  ],
  ["yoga-layout", "Copyright (c) Facebook, Inc. and its affiliates."],
  ["agent-base", "Copyright (c) 2013 Nathan Rajlich <nathan@tootallnate.net>"],
  [
    "https-proxy-agent",
    "Copyright (c) 2013 Nathan Rajlich <nathan@tootallnate.net>",
  ],
  ["fastdom", "Copyright (c) 2016 Wilson Page <wilsonpage@me.com>"],
  ["http_ece", "Copyright (c) 2015 Martin Thomson"],
  [
    "@beeper/chat-adapter-matrix",
    "https://github.com/beeper/chat-adapter-matrix",
  ],
  [
    "@hono/bun-compress",
    "https://github.com/honojs/middleware/tree/main/packages/bun-compress",
  ],
  ["boolbase", "Author: Felix Boehm (https://github.com/fb55/boolbase)"],
  [
    "proxy-agent-negotiate",
    "Author: Nathan Rajlich (https://github.com/TooTallNate/proxy-agents)",
  ],
]);

function uiPackages(root: string): string[] {
  const inventory = readFileSync(
    join(root, "dist/bundled-packages.json"),
    "utf8",
  );
  return z
    .array(z.string())
    .parse(JSON.parse(inventory))
    .map((dir) => resolve(root, dir));
}

function packageNotice(directory: string): string {
  const {
    name,
    version,
    license = named.get(name),
  } = packageSchema.parse(
    JSON.parse(readFileSync(join(directory, "package.json"), "utf8")),
  );
  if (!license)
    throw new Error(`Check the unnamed license of ${name}@${version}`);
  const files = readdirSync(directory, { withFileTypes: true })
    .filter(
      (entry) =>
        entry.isFile() &&
        /^(?:licen[cs]e|copying|notice|copyright)(?:[.-]|notice|$)/iu.test(
          entry.name,
        ),
    )
    .map((entry) => entry.name)
    .sort();
  const texts = files.map((file) =>
    readFileSync(join(directory, file), "utf8").trim(),
  );
  if (!files.some((file) => /^(?:licen[cs]e|copying)/iu.test(file))) {
    const supplement = supplements.get(name);
    if (!supplement || !["ISC", "MIT", "Apache-2.0"].includes(license)) {
      throw new Error(`Check the missing license for ${name}@${version}`);
    }
    texts.push(
      supplement,
      readFileSync(
        join(import.meta.dir, "notices", `${license}.txt`),
        "utf8",
      ).trim(),
    );
  }
  if (name === "@ai-sdk/provider-utils") {
    texts.push(
      readFileSync(
        join(import.meta.dir, "notices", "zod-to-json-schema.txt"),
        "utf8",
      ).trim(),
    );
  }
  return [`${name}@${version} (${license})`, ...texts].join("\n\n");
}

/** Use emitted bytes rather than the lockfile, which includes test-only,
 * external and tree-shaken dependencies not distributed in these bundles. */
export function thirdPartyNotices(
  metafiles: readonly (Bun.BuildMetafile | undefined)[],
  uiRoots: readonly string[] = [],
): string {
  const directories = new Set([
    ...metafiles
      .flatMap(bundledPackages)
      .map((directory) => resolve(directory)),
    ...uiRoots.flatMap(uiPackages),
  ]);
  const notices = new Set([...directories].map(packageNotice));
  return `Third-party notices for the bundled CLI, library exports and browser UIs\n\n${[...notices].sort().join("\n\n----------------------------------------\n\n")}\n`;
}
