import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { runProcess } from "@brains/utils/run-process";
import { buildGitCredentialEnv } from "./git-credentials";

/** The checkout may belong to another account; the rest is as the computer has it. */
const COMPUTER_GIT_ENV: Readonly<Record<string, string>> = {
  GIT_CONFIG_COUNT: "1",
  GIT_CONFIG_KEY_0: "safe.directory",
  GIT_CONFIG_VALUE_0: "*",
};

/** What Git answers, or nothing where it has no answer. */
async function ask(
  dataDir: string,
  env: Readonly<Record<string, string>>,
  args: readonly string[],
): Promise<string> {
  const { exitCode, stdout } = await runProcess(["git", ...args], {
    cwd: dataDir,
    env: { ...process.env, ...env },
  });
  return exitCode === 0 ? stdout : "";
}

/** The filters some files of the content are kept with, as Git LFS's. */
async function filtersInUse(dataDir: string): Promise<string[]> {
  const found = await ask(dataDir, buildGitCredentialEnv("", undefined), [
    "ls-files",
    "-z",
    "--",
    ".gitattributes",
    "**/.gitattributes",
  ]);
  const files = await Promise.all(
    found
      .split("\0")
      .filter(Boolean)
      .map((file) => readFile(join(dataDir, file), "utf8").catch(() => "")),
  );
  return files.flatMap((text) =>
    [...text.matchAll(/^(?!\s*#).*\sfilter=(\S+)/gmu)].flatMap(
      ([, name]) => name ?? [],
    ),
  );
}

/**
 * The settings of this computer that would reach this repository or keep its
 * files, and that sync does not use. Without them it may fail or keep other
 * bytes, with nothing else to say why. One that the checkout has in its own
 * configuration is used, and is not named. Names only: what they hold may be
 * a password.
 */
export async function settingsNotUsed(
  dataDir: string,
  remoteUrl: string,
): Promise<string[]> {
  const isolated = buildGitCredentialEnv("", undefined);
  const settings = async (
    env: Readonly<Record<string, string>>,
    args: readonly string[],
  ): Promise<[string, string][]> =>
    (await ask(dataDir, env, ["config", "-z", ...args]))
      .split("\0")
      .filter(Boolean)
      .map((entry) => {
        const [name = "", ...value] = entry.split("\n");
        return [name, value.join("\n")];
      });
  /** What only the computer sets. */
  const notUsed = async (
    args: readonly string[],
  ): Promise<[string, string][]> => {
    const [computer, checkout] = await Promise.all([
      settings(COMPUTER_GIT_ENV, args),
      settings(isolated, args),
    ]);
    const own = new Set(checkout.map(([name]) => name));
    return computer.filter(([name]) => !own.has(name));
  };

  // A rule of the checkout's own for the address counts.
  const address = remoteUrl
    ? (
        await ask(dataDir, isolated, ["ls-remote", "--get-url", remoteUrl])
      ).trim()
    : "";
  const overHttp = /^https?:\/\//iu.test(address);
  const overSsh =
    /^(?:git\+)?ssh:\/\//iu.test(address) ||
    (!address.includes("://") && /^[^/]+:/u.test(address));

  const [filters, connection, others] = await Promise.all([
    filtersInUse(dataDir),
    overHttp ? notUsed(["--get-urlmatch", "http", address]) : [],
    notUsed([
      "--get-regexp",
      String.raw`^(core\.sshcommand|url\..*\.(push)?insteadof|filter\..*)$`,
    ]),
  ]);
  const named = others.flatMap(([name, value]) => {
    if (name === "core.sshcommand") return overSsh ? [name] : [];
    if (name.startsWith("url."))
      return address.startsWith(value)
        ? [name.replace(/\/\/[^/@]*@/u, "//")]
        : [];
    return filters
      .filter((filter) => name.startsWith(`filter.${filter}.`))
      .map((filter) => `filter.${filter}`);
  });
  return [...new Set([...connection.map(([name]) => name), ...named])].sort();
}
