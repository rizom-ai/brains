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
 * Renders the capability catalog (docs/capabilities/) into two pages:
 * docs/capabilities.md (capabilities and planned items) and docs/solutions.md
 * (solutions and the notes). The release syncs both to rizom.ai/docs; other
 * brains, the team brain among them, hold references to them, not copies.
 *
 * `--check` fails when a committed page differs from the catalog.
 * See docs/capabilities/README.md.
 */

export const PUBLIC_PAGE = "docs/capabilities.md";
export const SOLUTIONS_PAGE = "docs/solutions.md";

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
// The capabilities page: capabilities and planned items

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
    "What a Brain lets you do today, how far along each part is, and what is planned. Every capability is backed by the packages that provide it, and the catalog is checked against the code on every change, so a status here is never older than the release you are reading. How capabilities combine for a customer situation is on [Solutions](./solutions.md).",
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

  return `${lines.join("\n")}\n`;
}

// ---------------------------------------------------------------------------
// The solutions page: capabilities combined for a customer situation, and the notes

export function renderSolutionsPage(files: readonly CatalogFile[]): string {
  const catalog = readCatalog(files);
  const lines = [
    "# Solutions",
    "",
    "Capabilities combined for a customer situation, and whether each can be delivered today. The ids (A1, C1, …) are rows on [Capabilities](./capabilities.md).",
    "",
    "## Who it is for",
    "",
  ];
  const whoFor = section(catalog.solutionsBody, "Who it is for");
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
    "## Trigger coverage at a glance",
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
    "## Detail",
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

  const pages: [string, string][] = [
    [
      PUBLIC_PAGE,
      await formatMarkdown(
        root,
        renderCapabilitiesPage(files, readDocLinks(root)),
      ),
    ],
    [SOLUTIONS_PAGE, await formatMarkdown(root, renderSolutionsPage(files))],
  ];

  if (args.check) {
    const stale = pages.filter(([file, page]) => {
      const target = path.join(root, file);
      return (existsSync(target) ? readFileSync(target, "utf8") : "") !== page;
    });
    stale.forEach(([file]) =>
      console.error(
        `✖ ${file} is out of date with ${CATALOG_DIR}/. Run \`bun run capabilities:build\` and commit the result.`,
      ),
    );
    if (stale.length > 0) process.exit(1);
    pages.forEach(([file]) => console.log(`✓ ${file} is up to date`));
    return;
  }
  pages.forEach(([file, page]) => {
    writeFileSync(path.join(root, file), page);
    console.log(`✓ wrote ${file}`);
  });
}

if (import.meta.main) {
  await main();
}
