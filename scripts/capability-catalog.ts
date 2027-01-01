import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { getErrorMessage } from "@brains/utils/error";
import { readMarkdownFrontmatter } from "@brains/utils/markdown-frontmatter";
import { z } from "@brains/utils/zod";
import { formatZodIssues } from "@brains/utils/zod-issues";

/**
 * The capability catalog in docs/capabilities/: what a Brain lets people do,
 * how mature each part is, the solutions those capabilities combine into and
 * what is planned. One markdown file per entry; the frontmatter is the data.
 * See docs/capabilities/README.md.
 */

export const CATALOG_DIR = "docs/capabilities";

export const maturityTags = [
  "Production",
  "Shipped",
  "Pilot",
  "Planned",
] as const;
export type MaturityTag = (typeof maturityTags)[number];

export const planStatuses = [
  "Planned",
  "Parked",
  "Partly there",
  "Shelved",
] as const;

export const deliverables = [
  "Yes",
  "Yes, with a pilot caveat",
  "Partly",
] as const;

/** The eight themes, in the order the menu lists them. */
export const catalogThemes = [
  "Capture and retain what people know",
  "Find answers and ask questions",
  "Onboarding and process continuity",
  "Publishing and external presence",
  "Multiple people on one brain",
  "Shared team memory",
  "Connecting brains to each other",
  "Ownership and control",
] as const;

/**
 * Bundle values that are not canonical bundles: `add-on` for a package no
 * bundle contains (the brain adds it by name), `built-in` for a capability
 * the shell provides to every brain, whose packages no bundle switches on.
 */
export const ADD_ON = "add-on";
export const BUILT_IN = "built-in";

const capabilityId = z.string().regex(/^A[1-9]\d*$/, "expected A<number>");
const solutionId = z.string().regex(/^S[1-9]\d*$/, "expected S<number>");
const plannedId = z.string().regex(/^C[1-9]\d*$/, "expected C<number>");
const triggerId = z.string().regex(/^T[1-9]\d*$/, "expected T<number>");
const text = z.string().trim().min(1);
const packageName = z
  .string()
  .regex(/^@[a-z0-9-]+\/[a-z0-9-]+$/, "expected a scoped package name");
const docSlug = z
  .string()
  .regex(
    /^(docs|guides)\/[a-z0-9]+(?:-[a-z0-9]+)*$/,
    "expected docs/<id> or guides/<id> from docs/docs-manifest.yaml",
  );
const version = z
  .string()
  .regex(/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/, "expected a version");

const maturityTag = z.enum(maturityTags);

const maturityPartSchema = z.strictObject({
  part: text,
  tag: maturityTag,
  note: text.optional(),
});

function addDuplicateIssues(
  values: readonly string[],
  path: string,
  ctx: z.RefinementCtx,
): void {
  const seen = new Set<string>();
  for (const [index, value] of values.entries()) {
    if (seen.has(value)) {
      ctx.addIssue({
        code: "custom",
        message: `duplicate ${value}`,
        path: [path, index],
      });
    }
    seen.add(value);
  }
}

export const capabilitySchema = z
  .strictObject({
    id: capabilityId,
    theme: z.enum(catalogThemes),
    title: text,
    /** The "so you can…" sentence. */
    canDo: text,
    /** The technical feature behind it, in words. */
    feature: text,
    /** Workspace packages behind it; empty only for a service row. */
    packages: z.array(packageName),
    /**
     * Where a capability is offered when no package provides it: Rizom does
     * it, as a service. A service row names no packages and no bundles.
     */
    service: z.url().optional(),
    /** Canonical bundles that switch it on, or `add-on` / `built-in`. */
    bundles: z.array(text),
    docs: z.array(docSlug),
    /** One tag, or one tag per part (such as Discord / Slack / Matrix). */
    maturity: z.union([maturityTag, z.array(maturityPartSchema).min(2)]),
    /** The short caveat. */
    note: text.optional(),
    /** The `@rizom/brain` version it was last confirmed against. */
    checkedAt: version,
  })
  .superRefine((capability, ctx) => {
    addDuplicateIssues(capability.packages, "packages", ctx);
    addDuplicateIssues(capability.bundles, "bundles", ctx);
    addDuplicateIssues(capability.docs, "docs", ctx);
    if (capability.service !== undefined) {
      if (capability.packages.length > 0) {
        ctx.addIssue({
          code: "custom",
          message: "a service row names no packages",
          path: ["packages"],
        });
      }
      if (capability.bundles.length > 0) {
        ctx.addIssue({
          code: "custom",
          message: "a service row names no bundles",
          path: ["bundles"],
        });
      }
      return;
    }
    if (capability.packages.length === 0) {
      ctx.addIssue({
        code: "custom",
        message: "name the packages behind it, or mark it a service",
        path: ["packages"],
      });
    }
    if (capability.bundles.length === 0) {
      ctx.addIssue({
        code: "custom",
        message: `name the bundles that switch it on, ${ADD_ON} or ${BUILT_IN}`,
        path: ["bundles"],
      });
    }
  });
export type Capability = z.output<typeof capabilitySchema>;

export const solutionSchema = z
  .strictObject({
    id: solutionId,
    title: text,
    /** The knowledge-loss pain it solves. */
    pain: text,
    triggers: z.array(triggerId).min(1),
    /** Capability ids, in setup-to-use order. */
    capabilities: z.array(capabilityId).min(1),
    /** Capabilities added only in some situations. */
    optional: z
      .array(
        z.strictObject({
          capabilities: z.array(capabilityId).min(1),
          when: text,
        }),
      )
      .optional(),
    deliverable: z.enum(deliverables),
  })
  .superRefine((solution, ctx) => {
    addDuplicateIssues(solution.triggers, "triggers", ctx);
    addDuplicateIssues(
      [
        ...solution.capabilities,
        ...(solution.optional ?? []).flatMap((entry) => entry.capabilities),
      ],
      "capabilities",
      ctx,
    );
  });
export type Solution = z.output<typeof solutionSchema>;

export const plannedSchema = z
  .strictObject({
    id: plannedId,
    title: text,
    /** What it would unlock. */
    unlocks: text,
    /** The plan behind it, a file in docs/plans/. */
    plan: z
      .string()
      .regex(
        /^docs\/plans\/[a-z0-9]+(?:-[a-z0-9]+)*\.md$/,
        "expected docs/plans/<name>.md",
      ),
    status: z.enum(planStatuses),
    /** A qualifier on the status, such as "after C5". */
    statusNote: text.optional(),
    /** For Partly there: the capabilities that already cover part of it. */
    covers: z.array(capabilityId).optional(),
  })
  .superRefine((planned, ctx) => {
    const covers = planned.covers ?? [];
    addDuplicateIssues(covers, "covers", ctx);
    if (planned.status === "Partly there" && covers.length === 0) {
      ctx.addIssue({
        code: "custom",
        message: "a Partly there item covers at least one capability",
        path: ["covers"],
      });
    }
    if (planned.status !== "Partly there" && planned.covers !== undefined) {
      ctx.addIssue({
        code: "custom",
        message: "only a Partly there item covers capabilities",
        path: ["covers"],
      });
    }
  });
export type Planned = z.output<typeof plannedSchema>;

export const solutionsIndexSchema = z.strictObject({
  triggers: z
    .array(
      z.strictObject({ id: triggerId, title: text, detail: text.optional() }),
    )
    .min(1),
});

export const retiredSchema = z.strictObject({
  retired: z.array(
    z.strictObject({
      id: z.union([capabilityId, solutionId, plannedId]),
      reason: text,
    }),
  ),
});
export type RetiredId = z.output<typeof retiredSchema>["retired"][number];

export interface CatalogFile {
  /** The file name inside docs/capabilities/. */
  name: string;
  content: string;
}

export function readCatalogFiles(root: string): CatalogFile[] {
  const directory = path.join(root, CATALOG_DIR);
  return readdirSync(directory)
    .filter((name) => statSync(path.join(directory, name)).isFile())
    .map((name) => ({
      name,
      content: readFileSync(path.join(directory, name), "utf8"),
    }));
}

export type EntryKind = "capability" | "solution" | "planned";

interface EntryBase {
  file: string;
  /** `A8 (a08-edit-in-a-browser.md)`: how issues name the entry. */
  label: string;
  body: string;
}
export type CatalogEntry =
  | (EntryBase & { kind: "capability"; data: Capability })
  | (EntryBase & { kind: "solution"; data: Solution })
  | (EntryBase & { kind: "planned"; data: Planned });

export interface ProseSource {
  label: string;
  text: string;
}

export interface ParsedCatalog {
  entries: CatalogEntry[];
  triggers: string[];
  retired: RetiredId[];
  /**
   * Ids of entry files that failed to parse, read from their file names, so
   * one broken file does not also fail every reference to it.
   */
  unparsedIds: Set<string>;
  /** Free text where ids may be mentioned in passing. */
  prose: ProseSource[];
  issues: string[];
}

const SOLUTIONS_FILE = "solutions.md";
const RETIRED_FILE = "retired.md";
const README_FILE = "README.md";

const ENTRY_FILE = /^([asc])(\d+)-[a-z0-9]+(?:-[a-z0-9]+)*\.md$/;
const kindByLetter: Record<string, EntryKind> = {
  a: "capability",
  s: "solution",
  c: "planned",
};

/**
 * The file name an entry with this id starts with: capabilities and planned
 * items zero-pad to two digits (`a01-`, `c01-`), solutions do not (`s1-`).
 */
export function fileNamePrefix(id: string): string {
  const letter = id.slice(0, 1).toLowerCase();
  const number = id.slice(1);
  return `${letter}${letter === "s" ? number : number.padStart(2, "0")}-`;
}

function idFromFileName(name: string): string | undefined {
  const match = ENTRY_FILE.exec(name);
  if (!match?.[1] || !match[2]) return undefined;
  return `${match[1].toUpperCase()}${Number(match[2])}`;
}

function readFile(
  file: CatalogFile,
): { data: unknown; body: string } | { error: string } {
  try {
    const { data, content } = readMarkdownFrontmatter(file.content);
    return { data, body: content.trim() };
  } catch (error) {
    return { error: getErrorMessage(error, "unreadable frontmatter") };
  }
}

function parseEntry(
  kind: EntryKind,
  file: CatalogFile,
  data: unknown,
  body: string,
): CatalogEntry | string {
  const invalid = (error: z.ZodError): string =>
    `${file.name}: invalid frontmatter: ${formatZodIssues(error)}`;
  const label = (id: string): string => `${id} (${file.name})`;

  if (kind === "capability") {
    const result = capabilitySchema.safeParse(data);
    if (!result.success) return invalid(result.error);
    return {
      kind,
      file: file.name,
      label: label(result.data.id),
      body,
      data: result.data,
    };
  }
  if (kind === "solution") {
    const result = solutionSchema.safeParse(data);
    if (!result.success) return invalid(result.error);
    if (!body) {
      return `${label(result.data.id)}: explain the deliverable in the body`;
    }
    return {
      kind,
      file: file.name,
      label: label(result.data.id),
      body,
      data: result.data,
    };
  }
  const result = plannedSchema.safeParse(data);
  if (!result.success) return invalid(result.error);
  return {
    kind,
    file: file.name,
    label: label(result.data.id),
    body,
    data: result.data,
  };
}

/** The prose fields of an entry, where ids may be mentioned. */
function entryProse(entry: CatalogEntry): string[] {
  switch (entry.kind) {
    case "capability":
      return [
        entry.data.canDo,
        entry.data.feature,
        entry.data.note ?? "",
        ...(Array.isArray(entry.data.maturity)
          ? entry.data.maturity.map((part) => `${part.part} ${part.note ?? ""}`)
          : []),
        entry.body,
      ];
    case "solution":
      return [
        entry.data.pain,
        ...(entry.data.optional ?? []).map((optional) => optional.when),
        entry.body,
      ];
    case "planned":
      return [entry.data.unlocks, entry.data.statusNote ?? "", entry.body];
  }
}

/**
 * Read every file of the catalog: each entry against its schema, plus
 * solutions.md (the triggers), retired.md (ids never to reuse) and the
 * README. File-level problems come back as issues naming the file.
 */
export function parseCatalog(files: readonly CatalogFile[]): ParsedCatalog {
  const catalog: ParsedCatalog = {
    entries: [],
    triggers: [],
    retired: [],
    unparsedIds: new Set(),
    prose: [],
    issues: [],
  };

  for (const file of [...files].sort((a, b) => a.name.localeCompare(b.name))) {
    const read = readFile(file);
    if ("error" in read) {
      catalog.issues.push(`${file.name}: ${read.error}`);
      const id = idFromFileName(file.name);
      if (id) catalog.unparsedIds.add(id);
      continue;
    }

    if (file.name === README_FILE) {
      catalog.prose.push({ label: file.name, text: file.content });
      continue;
    }

    if (file.name === SOLUTIONS_FILE) {
      const result = solutionsIndexSchema.safeParse(read.data);
      if (!result.success) {
        catalog.issues.push(
          `${file.name}: invalid frontmatter: ${formatZodIssues(result.error)}`,
        );
        continue;
      }
      catalog.triggers = result.data.triggers.map((trigger) => trigger.id);
      catalog.prose.push({ label: file.name, text: read.body });
      continue;
    }

    if (file.name === RETIRED_FILE) {
      const result = retiredSchema.safeParse(read.data);
      if (!result.success) {
        catalog.issues.push(
          `${file.name}: invalid frontmatter: ${formatZodIssues(result.error)}`,
        );
        continue;
      }
      catalog.retired = result.data.retired;
      catalog.prose.push({
        label: file.name,
        text: result.data.retired.map((entry) => entry.reason).join("\n"),
      });
      continue;
    }

    const match = ENTRY_FILE.exec(file.name);
    const kind = match?.[1] ? kindByLetter[match[1]] : undefined;
    if (!kind) {
      catalog.issues.push(
        `${file.name}: not a catalog file; name entries a01-<slug>.md, s1-<slug>.md or c01-<slug>.md`,
      );
      continue;
    }

    const entry = parseEntry(kind, file, read.data, read.body);
    if (typeof entry === "string") {
      catalog.issues.push(entry);
      const id = idFromFileName(file.name);
      if (id) catalog.unparsedIds.add(id);
      continue;
    }
    if (!file.name.startsWith(fileNamePrefix(entry.data.id))) {
      catalog.issues.push(
        `${entry.label}: file name must start with ${fileNamePrefix(entry.data.id)}`,
      );
    }
    catalog.entries.push(entry);
    catalog.prose.push({
      label: entry.label,
      text: entryProse(entry).join("\n"),
    });
  }

  return catalog;
}
