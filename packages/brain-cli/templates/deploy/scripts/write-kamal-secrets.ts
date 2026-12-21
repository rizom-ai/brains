import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { parseEnvSchema } from "./helpers";

/**
 * The one `.kamal/secrets` line Kamal reads back as exactly `value`.
 *
 * Kamal parses the file with dotenv plus its own command substitution, which
 * neither shell nor dotenv quoting rules describe on their own: a
 * single-quoted value keeps `\'` and `'\''` literally, and an unquoted or
 * double-quoted `$(...)` runs as a command on the runner. A double-quoted
 * value with `\`, `"` and `$` escaped round-trips everything else, line
 * breaks included, so PEM values stay multi-line. Dotenv turns every carriage
 * return into a line break, so CRLF is written as LF and a lone carriage
 * return, which no line can carry, is refused.
 */
export function kamalSecretLine(name: string, value: string): string {
  const text = value.replace(/\r\n/g, "\n");
  if (text.includes("\r")) {
    throw new Error(
      `${name} contains a carriage return, which .kamal/secrets cannot carry`,
    );
  }
  const escaped = text
    .replace(/\\/g, "\\\\")
    .replace(/"/g, '\\"')
    .replace(/\$/g, "\\$");
  return `${name}="${escaped}"`;
}

export function renderKamalSecrets(
  entries: ReadonlyArray<readonly [name: string, value: string]>,
): string {
  return (
    entries.map(([name, value]) => kamalSecretLine(name, value)).join("\n") +
    "\n"
  );
}

/**
 * The secrets a Kamal deploy file reads: the registry password and the proxy
 * certificate Kamal itself needs, then the container's `env.secret` list.
 */
export function deployConfigSecretNames(deployYaml: string): string[] {
  const config: unknown = Bun.YAML.parse(deployYaml);
  const env =
    config && typeof config === "object" && "env" in config
      ? config.env
      : undefined;
  const listed =
    env && typeof env === "object" && "secret" in env ? env.secret : [];
  if (
    !Array.isArray(listed) ||
    !listed.every((name): name is string => typeof name === "string")
  ) {
    throw new Error("env.secret in the deploy config must be a list of names");
  }
  return [
    ...new Set([
      "KAMAL_REGISTRY_PASSWORD",
      "CERTIFICATE_PEM",
      "PRIVATE_KEY_PEM",
      ...listed,
    ]),
  ];
}

function main(args: string[]): void {
  const [flag, deployConfigPath, ...extra] = args;
  if (
    extra.length > 0 ||
    (flag !== undefined && (flag !== "--deploy-config" || !deployConfigPath))
  ) {
    throw new Error("Usage: write-kamal-secrets.ts [--deploy-config <path>]");
  }

  // A standalone brain writes what its deploy config reads, from the values
  // the Deploy job exported; a value that was never set gets no line, so
  // Kamal names it. A fleet deploy writes every sensitive schema entry.
  const entries: Array<[string, string]> = deployConfigPath
    ? deployConfigSecretNames(readFileSync(deployConfigPath, "utf8")).flatMap(
        (name): Array<[string, string]> => {
          const value = process.env[name];
          return value === undefined ? [] : [[name, value]];
        },
      )
    : parseEnvSchema(readFileSync(".env.schema", "utf8"))
        .filter((entry) => entry.sensitive)
        .map((entry) => [entry.key, process.env[entry.key] ?? ""]);

  const secrets = renderKamalSecrets(entries);
  mkdirSync(".kamal", { recursive: true });
  writeFileSync(".kamal/secrets", secrets);
}

if (import.meta.main) {
  main(process.argv.slice(2));
}
