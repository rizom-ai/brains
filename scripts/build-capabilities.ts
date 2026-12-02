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
 * Renders the capability catalog (docs/capabilities/) into docs/capabilities.md,
 * the one page that carries it: capabilities, solutions, planned items and
 * notes. The release syncs it to rizom.ai/docs/capabilities; other brains,
 * the team brain among them, hold a reference to that page, not a copy.
 *
 * `--check` fails when the committed page differs from the catalog.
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
// The page: capabilities, solutions, planned items and notes

const DEFAULT_MATURITY_TAGS = [
  "| Status | Meaning |",
  "| --- | --- |",
  "| **Production** | Proven in real, continuous production use, and on the default path. |",
  "| **Shipped** | In the released product and working, but landed recently, off by default, needs an outside account, or has known rough edges. |",
  "| **Pilot** | Runs, but is still being validated with real users. |",
  "| **Planned** | Not in the product yet. On the roadmap. |",
].join("\n");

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
    "What a Brain lets you do today, how far along each part is, how capabilities combine into solutions, and what is planned. Every capability is backed by the packages that provide it, and the catalog is checked against the code on every change, so a status here is never older than the release you are reading.",
    "",
    `**Last checked:** against \`@rizom/brain\` ${newestCheck(catalog.capabilities)}.`,
    "",
    section(catalog.readmeBody, "Maturity tags") || DEFAULT_MATURITY_TAGS,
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
      "| # | Capability | What you can do | Built on | Status | Docs |",
      "| --- | --- | --- | --- | --- | --- |",
      ...inTheme.map((capability) =>
        row([
          capability.id,
          capability.title,
          capability.canDo,
          capability.feature,
          maturityText(capability),
          docsCell(capability),
        ]),
      ),
    );
  }

  if (catalog.solutions.length > 0) {
    lines.push("", "## Solutions");
    const whoFor = section(catalog.solutionsBody, "Who it is for");
    lines.push("", "### Who it is for", "");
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
      "| Solution | Knowledge-loss pain it solves | Capabilities it combines | Can we deliver it today? |",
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
      "## Planned",
      "",
      section(catalog.readmeBody, "Plan status") ||
        "None of this is in the product yet. Parked means a plan exists but waits for a need; Partly there means part of it already ships.",
      "",
      "| # | Capability | What it would unlock | Plan | Status |",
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
  if (notes) lines.push("", "## Notes", "", notes);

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
}

function parseArgs(argv: string[]): Args {
  const unknown = argv.find((arg) => arg !== "--check");
  if (unknown) throw new Error(`Unknown argument: ${unknown}`);
  return { check: argv.includes("--check") };
}

async function main(): Promise<void> {
  const root = process.cwd();
  const args = parseArgs(process.argv.slice(2));
  const files = readCatalogFiles(root);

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
