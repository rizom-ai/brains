import { appendFileSync, readFileSync } from "node:fs";
import {
  isUnconditionallyRequired,
  parseRequiredWhenSet,
} from "@brains/utils/env-schema";

export interface EnvSchemaEntry {
  key: string;
  /** Required whatever else is set. */
  required: boolean;
  /** Required only once this other variable has a value. */
  requiredWhenSet?: string;
  sensitive: boolean;
}

const SECTION_HEADER_RE = /^# ---- .+ ----$/;

interface PendingAnnotations {
  required: boolean;
  requiredWhenSet?: string | undefined;
  sensitive: boolean;
}

const NO_ANNOTATIONS: PendingAnnotations = {
  required: false,
  sensitive: false,
};

export function parseEnvSchema(
  content: string,
  options?: { skipSections?: Set<string> },
): EnvSchemaEntry[] {
  const entries: EnvSchemaEntry[] = [];
  const seen = new Set<string>();
  const skipSections = options?.skipSections ?? new Set();
  let inSkippedSection = false;
  let pending = NO_ANNOTATIONS;

  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();

    if (SECTION_HEADER_RE.test(line)) {
      inSkippedSection = skipSections.has(line);
      pending = NO_ANNOTATIONS;
      continue;
    }

    if (inSkippedSection) continue;

    if (line.startsWith("#")) {
      pending = {
        required: pending.required || isUnconditionallyRequired(line),
        requiredWhenSet: pending.requiredWhenSet ?? parseRequiredWhenSet(line),
        sensitive: pending.sensitive || line.includes("@sensitive"),
      };
      continue;
    }

    const match = line.match(/^([A-Z][A-Z0-9_]*)=/);
    if (!match?.[1]) {
      pending = NO_ANNOTATIONS;
      continue;
    }

    const key = match[1];
    if (!seen.has(key)) {
      seen.add(key);
      entries.push({
        key,
        required: pending.required,
        ...(pending.requiredWhenSet
          ? { requiredWhenSet: pending.requiredWhenSet }
          : {}),
        sensitive: pending.sensitive,
      });
    }
    pending = NO_ANNOTATIONS;
  }

  return entries;
}

export function parseEnvSchemaFile(
  filePath: string,
  options?: { skipSections?: Set<string> },
): EnvSchemaEntry[] {
  return parseEnvSchema(readFileSync(filePath, "utf8"), options);
}

export async function readJsonResponse(
  response: Response,
  label: string,
): Promise<unknown> {
  const text = await response.text();
  if (!text) {
    throw new Error(`${label} returned an empty response (${response.status})`);
  }
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(
      `${label} returned invalid JSON (${response.status}): ${text}`,
    );
  }
}

export function parseEnvFile(filePath: string): Record<string, string> {
  const text = readFileSync(filePath, "utf8");
  return Object.fromEntries(
    text
      .split(/\r?\n/)
      .filter(Boolean)
      .map((line) => {
        const index = line.indexOf("=");
        return [line.slice(0, index), line.slice(index + 1)];
      }),
  );
}

export function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing ${name}`);
  }
  return value;
}

export function writeGitHubOutput(key: string, value: string): void {
  const outputPath = process.env["GITHUB_OUTPUT"];
  if (outputPath) {
    appendFileSync(outputPath, `${key}=${value}\n`);
  }
}

export function writeGitHubEnv(key: string, value: string): void {
  const envPath = process.env["GITHUB_ENV"];
  if (!envPath) {
    return;
  }

  if (value.includes("\n")) {
    const delimiter = `EOF_${key}_${Date.now().toString(36)}`;
    appendFileSync(envPath, `${key}<<${delimiter}\n${value}\n${delimiter}\n`);
    return;
  }

  appendFileSync(envPath, `${key}=${value}\n`);
}
