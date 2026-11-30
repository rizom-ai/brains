// Legacy: former names of renamed variables, read until 0.3.0 (docs/legacy-code-inventory.json, env-former-names).

/**
 * Environment variables renamed, each with the name it had. A brain reads
 * a renamed variable under either name, so a `brain.yaml` or an `.env`
 * written before the rename keeps working until the former names are
 * dropped (docs/legacy-code-inventory.json, `env-former-names`).
 */
export const RENAMED_ENV_VARS: ReadonlyArray<{
  readonly current: string;
  readonly former: string;
}> = [
  // The brain's mail settings carry all of its mail, not only setup links.
  { current: "MAIL_TO", former: "SETUP_EMAIL_TO" },
  { current: "MAIL_API_KEY", former: "SETUP_EMAIL_API_KEY" },
  { current: "MAIL_FROM", former: "SETUP_EMAIL_FROM" },
];

type Environment = Readonly<Record<string, string | undefined>>;

/** A variable's value under its own name, or else under its other name. An
 * empty value counts as unset, as deploy tooling passes an unset secret. */
export function envValueOf(env: Environment, name: string): string | undefined {
  const own = env[name];
  if (own !== undefined && own !== "") return own;
  const renamed = RENAMED_ENV_VARS.find(
    ({ current, former }) => current === name || former === name,
  );
  if (!renamed) return undefined;
  const other =
    env[renamed.current === name ? renamed.former : renamed.current];
  return other === undefined || other === "" ? undefined : other;
}

/** The former names an environment still relies on: set, while the name
 * that replaced them is not. */
export function formerEnvNames(
  env: Environment,
): Array<{ former: string; current: string }> {
  return RENAMED_ENV_VARS.filter(
    ({ current, former }) => !!env[former] && !env[current],
  ).map(({ current, former }) => ({ former, current }));
}
