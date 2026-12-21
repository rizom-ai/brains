/**
 * Env Schema Declarations
 *
 * The declaration shape each shell service uses to describe the env vars
 * it consumes, plus the renderer that turns declarations into the
 * varlock-flavored `.env.schema` sections operators receive. Services
 * declare vars next to the code that reads them; `@brains/core`
 * aggregates the declarations; the sync script writes the rendered
 * section into each brain's `env.schema.template`.
 */

export interface EnvVarDecl {
  name: string;
  required?: boolean;
  /**
   * Required only once the named variable has a value: the variable that
   * turns a feature on. Rendered as varlock's conditional `@required`.
   */
  requiredWhenSet?: string;
  sensitive?: boolean;
  /** Rendered as a comment line above the variable. */
  description?: string;
}

/** The varlock header at the top of every generated `.env.schema`. */
export const ENV_SCHEMA_HEADER: string = [
  "# This env file uses @env-spec - see https://varlock.dev/env-spec for more info",
  "#",
  "# @defaultRequired=false @defaultSensitive=false",
  "# ----------",
].join("\n");

/**
 * varlock cannot require a group of variables all-or-none: each one's
 * condition would reference the others, which it refuses as a dependency
 * cycle. One variable turns the feature on and the rest follow it.
 */
function requiredWhenSetDecorator(name: string): string {
  return `@required=not(isEmpty($${name}))`;
}

const REQUIRED_WHEN_SET_RE = /@required=not\(isEmpty\(\$([A-Z][A-Z0-9_]*)\)\)/;

/** The variable a schema comment line's conditional `@required` follows. */
export function parseRequiredWhenSet(line: string): string | undefined {
  return REQUIRED_WHEN_SET_RE.exec(line)?.[1];
}

/** Whether a schema comment line requires its variable unconditionally. */
export function isUnconditionallyRequired(line: string): boolean {
  return /@required(?:\s|$)/.test(line);
}

export function renderEnvSchemaSection(decls: EnvVarDecl[]): string {
  return decls.map(renderDecl).join("\n\n");
}

function renderDecl(decl: EnvVarDecl): string {
  const annotations = [
    ...(decl.required ? ["@required"] : []),
    ...(!decl.required && decl.requiredWhenSet
      ? [requiredWhenSetDecorator(decl.requiredWhenSet)]
      : []),
    ...(decl.sensitive ? ["@sensitive"] : []),
  ];
  return [
    ...(decl.description ? [`# ${decl.description}`] : []),
    ...(annotations.length > 0 ? [`# ${annotations.join(" ")}`] : []),
    `${decl.name}=`,
  ].join("\n");
}
