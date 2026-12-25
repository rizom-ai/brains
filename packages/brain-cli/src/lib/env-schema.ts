import { existsSync, readFileSync } from "fs";
import { dirname, join } from "path";
import {
  BOOTSTRAP_SECTION_HEADER,
  backendBootstrapEnvSchema,
  deployProvisionEnvSchema,
  nightlyBackupEnvSchema,
  tlsCertEnvSchema,
} from "@brains/deploy-support";
import { canonicalEnvSchema } from "./generated/canonical-env-schema";

const DEFAULT_SECRET_BACKEND = "none";

export { BOOTSTRAP_SECTION_HEADER };

const BITWARDEN_PLUGIN_DECORATOR = "@plugin(@varlock/bitwarden-plugin";

export const BITWARDEN_BOOTSTRAP_TOKEN_NAMES: ReadonlySet<string> = new Set([
  "BWS_ACCESS_TOKEN",
  "BITWARDEN_ACCESS_TOKEN",
]);

export function hasBitwardenPlugin(envSchema: string): boolean {
  return envSchema.includes(BITWARDEN_PLUGIN_DECORATOR);
}

function normalizeSecretBackend(backend?: string): string {
  const value = backend?.trim();
  if (!value) return DEFAULT_SECRET_BACKEND;
  return value.startsWith("@") ? value : value.toLowerCase();
}

function resolvePluginName(backend: string): string {
  if (backend.startsWith("@")) return backend;
  if (backend.includes("/")) return `@${backend}`;
  if (backend.endsWith("-plugin")) return `@varlock/${backend}`;
  return `@varlock/${backend}-plugin`;
}

function secretBackendPrelude(_instanceName: string, backend: string): string {
  if (backend === "none") return "";
  return `# @plugin(${resolvePluginName(backend)})\n`;
}

function resolveDefinitionPackageDir(definition: string): string {
  const packageName = definition === "brain" ? "@rizom/brain" : definition;
  return dirname(
    new URL(import.meta.resolve(`${packageName}/package.json`)).pathname,
  );
}

function resolveDefinitionEnvSchemaPath(
  packageDirectory: string,
): string | undefined {
  for (const filename of ["env.schema.template", ".env.schema"]) {
    const path = join(packageDirectory, filename);
    if (existsSync(path)) return path;
  }
  return undefined;
}

export function resolveDefinitionEnvSchema(
  definition: string,
  resolvePackageDir: (
    definition: string,
  ) => string = resolveDefinitionPackageDir,
): string {
  try {
    const schemaPath = resolveDefinitionEnvSchemaPath(
      resolvePackageDir(definition),
    );
    if (schemaPath) return readFileSync(schemaPath, "utf-8").trimEnd();
  } catch {
    // Published bundles use the generated canonical fallback.
  }
  return definition === "brain" ? canonicalEnvSchema : "";
}

const ANNOTATION_RE = /^# @/;
const ASSIGNMENT_RE = /^([A-Z][A-Z0-9_]*)=/;

/**
 * Marks each named variable `@required`: a definition declares what any
 * brain may use, and an instance's own configuration can need more of it.
 */
export function requireEnvVars(
  schema: string,
  names: readonly string[],
): string {
  if (names.length === 0) return schema;
  const required = new Set(names);
  const isRequiredKey = (line: string | undefined): boolean =>
    required.has(ASSIGNMENT_RE.exec(line ?? "")?.[1] ?? "");
  const lines = schema.split("\n");
  return lines
    .flatMap((line, index) => {
      const previous = lines[index - 1] ?? "";
      if (ANNOTATION_RE.test(line) && isRequiredKey(lines[index + 1])) {
        return line.includes("@required")
          ? [line]
          : [`# @required ${line.slice(2)}`];
      }
      if (isRequiredKey(line) && !ANNOTATION_RE.test(previous)) {
        return ["# @required", line];
      }
      return [line];
    })
    .join("\n");
}

export function buildInstanceEnvSchema(
  definition: string,
  instanceName: string = definition,
  backend?: string,
  required: readonly string[] = [],
): string {
  const selectedBackend = normalizeSecretBackend(backend);
  const sections = [
    secretBackendPrelude(instanceName, selectedBackend).trimEnd(),
    requireEnvVars(resolveDefinitionEnvSchema(definition), required),
    deployProvisionEnvSchema.trimEnd(),
    tlsCertEnvSchema.trimEnd(),
    nightlyBackupEnvSchema.trimEnd(),
    backendBootstrapEnvSchema(selectedBackend).trimEnd(),
  ].filter((section) => section.length > 0);

  return `${sections.join("\n\n")}\n`;
}
