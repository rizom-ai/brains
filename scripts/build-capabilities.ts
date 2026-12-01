#!/usr/bin/env bun

import { guideFrontmatterSchema } from "@brains/guide/frontmatter";
import { readMarkdownFrontmatter } from "@brains/utils/markdown-frontmatter";
import {
  existsSync,
  readFileSync,
  readdirSync,
  statSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import {
  CATALOG_DIR,
  catalogThemes,
  parseCatalog,
  solutionsIndexSchema,
  type Capability,
  type CatalogFile,
  type Planned,
  type Solution,
} from "./capability-catalog";
import { parseDocsManifest } from "./docs-manifest";

/**
 * Renders the capability catalog (docs/capabilities/) into the copies that
 * are read elsewhere, so none of them is edited by hand:
 *
 * - docs/capabilities.md, the public page, synced to rizom.ai/docs/capabilities;
 * - the full menu, a shared note in rizom-content written on release: the
 *   rizom.ai brain serves it to trusted peers, and the team brain keeps a
 *   shared copy of it.
 *
 * `--check` fails when the committed public page differs from the catalog.
 * See docs/plans/capability-catalog.md.
 */

export const PUBLIC_PAGE = "docs/capabilities.md";

export interface DocLink {
  title: string;
  /** The doc's source file in this repo, such as docs/studio.md. */
  source: string;
}

interface Catalog {
  capabilities: Capability[];
  solutions: { data: Solution; body: string }[];
  planned: Planned[];
  triggers: { id: string; title: string; detail?: string | undefined }[];
  solutionsBody: string;
  readmeBody: string;
}

function readCatalog(files: readonly CatalogFile[]): Catalog {
  const parsed = parseCatalog(files);
  if (parsed.issues.length > 0) {
    throw new Error(
      `The capability catalog does not parse; run bun run capabilities:check:\n${parsed.issues.join("\n")}`,
    );
  }
  const bodyOf = (name: string): string => {
    const file = files.find((entry) => entry.name === name);
    return file ? readMarkdownFrontmatter(file.content).content.trim() : "";
  };
  const solutionsFile = files.find((entry) => entry.name === "solutions.md");
  const triggers = solutionsFile
    ? solutionsIndexSchema.parse(
        readMarkdownFrontmatter(solutionsFile.content).data,
      ).triggers
    : [];

  const capabilities: Capability[] = [];
  const solutions: Catalog["solutions"] = [];
  const planned: Planned[] = [];
  for (const entry of parsed.entries) {
    if (entry.kind === "capability") capabilities.push(entry.data);
    if (entry.kind === "solution") {
      solutions.push({ data: entry.data, body: entry.body });
    }
    if (entry.kind === "planned") planned.push(entry.data);
  }
  const byNumber = (a: { id: string }, b: { id: string }): number =>
    Number(a.id.slice(1)) - Number(b.id.slice(1));

  return {
    capabilities: capabilities.sort(byNumber),
    solutions: solutions.sort((a, b) => byNumber(a.data, b.data)),
    planned: planned.sort(byNumber),
    triggers,
    solutionsBody: bodyOf("solutions.md"),
    readmeBody: bodyOf("README.md"),
  };
}

/** The text under `## heading` in a markdown body, up to the next `## `. */
function section(body: string, heading: string): string {
  const lines = body.split("\n");
  const start = lines.findIndex((line) => line.trim() === `## ${heading}`);
  if (start === -1) return "";
  const end = lines.findIndex(
    (line, index) => index > start && line.startsWith("## "),
  );
  return lines
    .slice(start + 1, end === -1 ? undefined : end)
    .join("\n")
    .trim();
}

function cell(value: string): string {
  return value.replace(/\s+/g, " ").replace(/\|/g, "\\|").trim();
}

function row(cells: string[]): string {
  return `| ${cells.map(cell).join(" | ")} |`;
}

function withNote(text: string, note: string | undefined): string {
  return note ? `${text} (${note})` : text;
}

function maturityText(capability: Capability): string {
  if (typeof capability.maturity === "string") {
    return withNote(capability.maturity, capability.note);
  }
  const parts = capability.maturity
    .map((part) => withNote(`${part.part}: ${part.tag}`, part.note))
    .join(" · ");
  return withNote(parts, capability.note);
}

function plannedStatus(planned: Planned): string {
  return withNote(planned.status, planned.statusNote);
}

function serviceHost(service: string): string {
  return new URL(service).host;
}

function newestCheck(capabilities: Capability[]): string {
  return capabilities
    .map((capability) => capability.checkedAt)
    .reduce((newest, version) =>
      Bun.semver.order(version, newest) > 0 ? version : newest,
    );
}

// ---------------------------------------------------------------------------
// The public page

export function renderCapabilitiesPage(
  files: readonly CatalogFile[],
  docLinks: ReadonlyMap<string, DocLink>,
): string {
  const catalog = readCatalog(files);
  const docsCell = (capability: Capability): string => {
    if (capability.service) {
      return `[${serviceHost(capability.service)}](${capability.service})`;
    }
    const links = capability.docs.map((slug) => {
      const doc = docLinks.get(slug);
      if (!doc) throw new Error(`No doc in the manifest for ${slug}`);
      const target = path.posix.relative(
        path.posix.dirname(PUBLIC_PAGE),
        doc.source,
      );
      return `[${doc.title}](./${target})`;
    });
    return links.length > 0 ? links.join(", ") : "—";
  };

  const lines = [
    "# Capabilities",
    "",
    `_Generated from [the capability catalog](./capabilities/README.md) by \`scripts/build-capabilities.ts\`. Edit the catalog, not this page._`,
    "",
    "What a Brain lets you do today, and how far along each part is. Every capability is backed by the packages that provide it, and the catalog is checked against the code on every change, so a status here is never older than the release you are reading.",
    "",
    "| Status | Meaning |",
    "| --- | --- |",
    "| **Production** | Proven in real, continuous production use, and on the default path. |",
    "| **Shipped** | In the released product and working, but landed recently, off by default, needs an outside account, or has known rough edges. |",
    "| **Pilot** | Runs, but is still being validated with real users. |",
    "| **Planned** | Not in the product yet. On the roadmap. |",
  ];

  for (const theme of catalogThemes) {
    const inTheme = catalog.capabilities.filter(
      (capability) => capability.theme === theme,
    );
    if (inTheme.length === 0) continue;
    lines.push(
      "",
      `## ${theme}`,
      "",
      "| Capability | What you can do | Status | Docs |",
      "| --- | --- | --- | --- |",
      ...inTheme.map((capability) =>
        row([
          capability.title,
          capability.canDo,
          maturityText(capability),
          docsCell(capability),
        ]),
      ),
    );
  }

  if (catalog.planned.length > 0) {
    lines.push(
      "",
      "## Planned",
      "",
      "None of this is in the product yet. Parked means a plan exists but waits for a need; Partly there means part of it already ships.",
      "",
      "| Capability | What it would unlock | Status |",
      "| --- | --- | --- |",
      ...catalog.planned.map((planned) =>
        row([planned.title, planned.unlocks, plannedStatus(planned)]),
      ),
    );
  }

  return `${lines.join("\n")}\n`;
}

// ---------------------------------------------------------------------------
// The full menu (capabilities, solutions, planned items, notes)

export function renderMenu(files: readonly CatalogFile[]): string {
  const catalog = readCatalog(files);
  const sourceCell = (capability: Capability): string => {
    if (capability.service) return serviceHost(capability.service);
    return capability.docs.length > 0
      ? capability.docs
          .map((slug) =>
            slug === "docs/index" ? "rizom.ai/docs" : `rizom.ai/${slug}`,
          )
          .join(", ")
      : "No public doc yet";
  };

  const lines = [
    "---",
    "visibility: shared",
    "---",
    "# The Brain | User-Facing Capability Menu",
    "",
    "> Generated from [docs/capabilities](https://github.com/rizom-ai/brains/tree/main/docs/capabilities) in rizom-ai/brains on every release. Edit it there: changes made here are overwritten.",
    "",
    "**Purpose:** a menu of things the Brain lets people *do*. Pick items, combine them into a solution for a specific customer situation. Every item is tagged by how mature it is and backed by a real technical feature with a source document.",
    "",
    `**Last checked:** against \`@rizom/brain\` ${newestCheck(catalog.capabilities)}. Sources are the public docs at rizom.ai/docs and rizom.ai/guides.`,
    "",
    "---",
    "",
    "## How to read this",
    "",
    "- **Part A: The menu.** Every user-facing capability, one row each, grouped by theme.",
    '- **Part B: Solutions.** Pre-combined "meals": which menu items solve which customer situation, and whether we can deliver it *today*.',
    '- **Part C: Planned.** Things that are not in the product yet. Never demo these as working. Useful for "where this is going" only.',
  ];

  const tags = section(catalog.readmeBody, "Maturity tags");
  if (tags) lines.push("", "### Maturity tags", "", tags);

  lines.push("", "---", "", "## Part A: The menu");
  catalogThemes.forEach((theme, index) => {
    const inTheme = catalog.capabilities.filter(
      (capability) => capability.theme === theme,
    );
    if (inTheme.length === 0) return;
    lines.push(
      "",
      `### ${index + 1}. ${theme}`,
      "",
      "| # | Capability | So the customer can… | Technical feature behind it | Source | Maturity |",
      "| --- | --- | --- | --- | --- | --- |",
      ...inTheme.map((capability) =>
        row([
          capability.id,
          capability.title,
          capability.canDo,
          capability.feature,
          sourceCell(capability),
          maturityText(capability),
        ]),
      ),
    );
  });

  if (catalog.solutions.length > 0) {
    lines.push("", "---", "", "## Part B: Solutions (menu items combined)");
    const whoFor = section(catalog.solutionsBody, "Who it is for");
    lines.push("", "### Who we sell to", "");
    if (whoFor) lines.push(whoFor, "");
    lines.push(
      "| Trigger | Code |",
      "| --- | --- |",
      ...catalog.triggers.map((trigger) =>
        row([
          trigger.detail
            ? `**${trigger.title}**: ${trigger.detail}`
            : `**${trigger.title}**`,
          `**${trigger.id}**`,
        ]),
      ),
      "",
      "### Trigger coverage at a glance",
      "",
      row(["Solution", ...catalog.triggers.map((trigger) => trigger.id)]),
      `| --- |${catalog.triggers.map(() => " :---: |").join("")}`,
      ...catalog.solutions.map(({ data }) =>
        row([
          `**${data.id}** ${data.title}`,
          ...catalog.triggers.map((trigger) =>
            data.triggers.includes(trigger.id) ? "✓" : "",
          ),
        ]),
      ),
      "",
      "### Detail",
    );
    const reading = section(catalog.solutionsBody, "Reading a solution");
    if (reading) lines.push("", reading);
    lines.push(
      "",
      "| Solution | Knowledge-loss pain it solves | Menu items it combines | Can we deliver it today? |",
      "| --- | --- | --- | --- |",
      ...catalog.solutions.map(({ data, body }) =>
        row([
          `**${data.id}: ${data.title}**`,
          data.pain,
          [
            data.capabilities.join(", "),
            ...(data.optional ?? []).map(
              (extra) =>
                `plus ${extra.capabilities.join(" / ")} if ${extra.when}`,
            ),
          ].join(", "),
          body || `**${data.deliverable}.**`,
        ]),
      ),
    );
  }

  if (catalog.planned.length > 0) {
    lines.push(
      "",
      "---",
      "",
      "## Part C: Planned",
      "",
      'None of this is in the product today. The Status column says how far along each item is. Do not demo or promise; "on our roadmap" only.',
    );
    const statuses = section(catalog.readmeBody, "Plan status");
    if (statuses) lines.push("", "### Status", "", statuses);
    lines.push(
      "",
      "| # | Capability | What it would unlock | Source | Status |",
      "| --- | --- | --- | --- | --- |",
      ...catalog.planned.map((planned) =>
        row([
          planned.id,
          planned.title,
          planned.unlocks,
          `\`${planned.plan}\``,
          plannedStatus(planned),
        ]),
      ),
    );
  }

  const notes = section(catalog.readmeBody, "Notes");
  if (notes) lines.push("", "---", "", "## Extra notes", "", notes);

  return `${lines.join("\n")}\n`;
}

// ---------------------------------------------------------------------------
// CLI

function readCatalogFiles(root: string): CatalogFile[] {
  const directory = path.join(root, CATALOG_DIR);
  return readdirSync(directory)
    .filter((name) => statSync(path.join(directory, name)).isFile())
    .map((name) => ({
      name,
      content: readFileSync(path.join(directory, name), "utf8"),
    }));
}

function readDocLinks(root: string): Map<string, DocLink> {
  const manifest = parseDocsManifest(
    readFileSync(path.join(root, "docs", "docs-manifest.yaml"), "utf8"),
  );
  return new Map([
    ...manifest.docs.map((entry): [string, DocLink] => [
      `docs/${entry.id}`,
      { title: entry.title, source: entry.source },
    ]),
    ...manifest.guides.map((entry): [string, DocLink] => [
      `guides/${entry.id}`,
      {
        title: guideFrontmatterSchema.parse(
          readMarkdownFrontmatter(
            readFileSync(path.join(root, entry.source), "utf8"),
          ).data,
        ).title,
        source: entry.source,
      },
    ]),
  ]);
}

async function formatMarkdown(root: string, markdown: string): Promise<string> {
  const prettier = await import("prettier");
  const config = await prettier.resolveConfig(path.join(root, PUBLIC_PAGE));
  return prettier.format(markdown, { ...config, parser: "markdown" });
}

interface Args {
  check: boolean;
  menu?: string;
}

function parseArgs(argv: string[]): Args {
  const args: Args = { check: false };
  for (let index = 0; index < argv.length; index++) {
    const arg = argv[index];
    if (arg === "--check") {
      args.check = true;
      continue;
    }
    if (arg === "--menu") {
      const value = argv[index + 1];
      if (!value) throw new Error("Missing value for --menu");
      args.menu = value;
      index++;
      continue;
    }
    throw new Error(`Unknown argument: ${arg}`);
  }
  return args;
}

async function main(): Promise<void> {
  const root = process.cwd();
  const args = parseArgs(process.argv.slice(2));
  const files = readCatalogFiles(root);

  if (args.menu) {
    writeFileSync(args.menu, renderMenu(files));
    console.log(`Wrote the capability menu to ${args.menu}`);
    return;
  }

  const page = await formatMarkdown(
    root,
    renderCapabilitiesPage(files, readDocLinks(root)),
  );
  const target = path.join(root, PUBLIC_PAGE);
  if (args.check) {
    const current = existsSync(target) ? readFileSync(target, "utf8") : "";
    if (current !== page) {
      console.error(
        `✖ ${PUBLIC_PAGE} is out of date with ${CATALOG_DIR}/. Run \`bun run capabilities:build\` and commit the result.`,
      );
      process.exit(1);
    }
    console.log(`✓ ${PUBLIC_PAGE} is up to date`);
    return;
  }
  writeFileSync(target, page);
  console.log(`✓ wrote ${PUBLIC_PAGE}`);
}

if (import.meta.main) {
  await main();
}
