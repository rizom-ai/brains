/**
 * The SSH options every connection to a brain's server uses, whether it is
 * the first proof of a fresh machine's key or a deploy through the generated
 * ssh config. Each caller adds its own options after these.
 */
export type SshOption = readonly [name: string, value: string];

/**
 * Only the given identity, never an agent or a prompt, and only the host key
 * pinned in `knownHosts`, which ssh may not update.
 */
export function hardenedSshOptions(knownHosts: string): SshOption[] {
  return [
    ["IdentitiesOnly", "yes"],
    ["BatchMode", "yes"],
    ["StrictHostKeyChecking", "yes"],
    ["UserKnownHostsFile", knownHosts],
    ["GlobalKnownHostsFile", knownHosts],
    ["UpdateHostKeys", "no"],
    ["ForwardAgent", "no"],
  ];
}

function checked([name, value]: SshOption): SshOption {
  // A line break would let a value add options of its own.
  if (!value || [...value].some((char) => char.charCodeAt(0) < 0x20))
    throw new Error(`SSH option ${name} needs a single-line value`);
  return [name, value];
}

/** `-o Name=value` arguments for an ssh command line. */
export function sshOptionArgs(options: readonly SshOption[]): string[] {
  return options
    .map(checked)
    .flatMap(([name, value]) => ["-o", `${name}=${value}`]);
}

/** Indented lines for a `Host` block in an ssh config file. */
export function sshConfigLines(options: readonly SshOption[]): string {
  return options
    .map(checked)
    .map(([name, value]) => `  ${name} ${value}\n`)
    .join("");
}
