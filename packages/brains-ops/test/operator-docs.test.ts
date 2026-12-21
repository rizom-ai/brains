import { describe, expect, it } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

import { parseArgs } from "../src/parse-args";
import { commands, globalFlags } from "../src/run-command";
import { offboardConfirmation } from "../src/user-offboard";

/**
 * The operator docs are copied into every pilot repo, and operators paste
 * their examples. An example the CLI has since stopped accepting fails at
 * the worst moment (an offboarding confirmation, say), so each one is
 * checked against the CLI's own command table and confirmation format.
 */

const packageDir = join(import.meta.dir, "..");
const templateDir = join(packageDir, "templates", "rover-pilot");

const docs = [
  join(packageDir, "README.md"),
  join(templateDir, "README.md"),
  ...readdirSync(join(templateDir, "docs"))
    .filter((name) => name.endsWith(".md"))
    .map((name) => join(templateDir, "docs", name)),
].map((path) => ({
  path: path.slice(packageDir.length + 1),
  text: readFileSync(path, "utf8"),
}));

const invocation = /^(?:bunx |bun x )?brains-ops (.*)$/;

/** Command lines in code blocks (continuations joined) and inline code. */
function documentedCommandLines(markdown: string): string[] {
  const blocks = [...markdown.matchAll(/```[a-z]*\n([\s\S]*?)```/g)].flatMap(
    (match) =>
      (match[1] ?? "")
        .replace(/\\\n\s*/g, " ")
        .split("\n")
        .map((line) => line.trim()),
  );
  const inline = [
    ...markdown.matchAll(/`((?:bunx |bun x )?brains-ops [^`]+)`/g),
  ].map((match) => match[1] ?? "");
  return (
    [...blocks, ...inline]
      .map((line) => invocation.exec(line)?.[1])
      .filter((rest): rest is string => rest !== undefined)
      // A shell example may chain or pipe further commands.
      .map((rest) => rest.split(/;|&&| \| /)[0]?.trim() ?? "")
  );
}

function shellWords(line: string): string[] {
  return [...line.matchAll(/'([^']*)'|"([^"]*)"|(\S+)/g)].map(
    (match) => match[1] ?? match[2] ?? match[3] ?? "",
  );
}

const byName = new Map(commands.map((command) => [command.name, command]));

describe("operator docs", () => {
  const lines = docs.flatMap(({ path, text }) =>
    documentedCommandLines(text).map((line) => ({ path, line })),
  );

  it("finds the command examples it checks", () => {
    expect(lines.length).toBeGreaterThan(40);
  });

  it("documents only commands and flags the CLI has", () => {
    const problems = lines.flatMap(({ path, line }) => {
      // Optional groups are documented as `[--flag <value>]`: check what is
      // inside them as if it were given.
      const words = shellWords(line).map((word) =>
        word.replace(/^\[+/, "").replace(/\]+$/, ""),
      );
      const name = words[0] ?? "";
      // `brains-ops <command>` is prose about the CLI, not an example.
      if (name.startsWith("<")) return [];
      const command = byName.get(name);
      if (!command) return [`${path}: unknown command in "${line}"`];

      const flags = words
        .filter((word) => word.startsWith("--"))
        .map((word) => word.slice(2).split("=")[0] ?? "");
      const known = { ...globalFlags, ...command.flags };
      const unknownFlags = flags
        .filter((flag) => !(flag in known))
        .map((flag) => `${path}: \`${name}\` has no --${flag} ("${line}")`);

      const parses = ((): string[] => {
        try {
          parseArgs(words);
          return [];
        } catch (error) {
          return [`${path}: "${line}" does not parse: ${String(error)}`];
        }
      })();
      return [...unknownFlags, ...parses];
    });
    expect(problems).toEqual([]);
  });

  it("shows offboarding confirmations in the form apply requires", () => {
    const placeholder = "sunset:<project>:<handle>=<server-id>,...";
    const shown = docs.flatMap(({ path, text }) =>
      [...text.matchAll(/sunset:[^\s`'")]+/g)].map((match) => ({
        path,
        // Prose may end the token with a sentence's full stop; the
        // placeholder's own `...` stays.
        token: match[0].endsWith("...")
          ? match[0]
          : match[0].replace(/[.,]$/, ""),
      })),
    );
    expect(shown.length).toBeGreaterThan(0);

    const problems = shown.flatMap(({ path, token }) => {
      if (token.includes("<")) {
        return token === placeholder ? [] : [`${path}: ${token}`];
      }
      // Rebuild the example from its parts with the CLI's own renderer: a
      // token without a project, without server IDs, or out of handle order
      // does not survive the round trip.
      const [, project = "", pairs = ""] = token.split(":");
      const targets = pairs
        .split(",")
        .map((pair) => pair.split("="))
        .map(([handle = "", id = ""]) => ({ handle, serverId: Number(id) }))
        .sort((left, right) => left.handle.localeCompare(right.handle));
      const valid =
        project !== "" &&
        targets.every(
          ({ handle, serverId }) => handle !== "" && Number.isInteger(serverId),
        ) &&
        offboardConfirmation(project, targets) === token;
      return valid ? [] : [`${path}: ${token}`];
    });
    expect(problems).toEqual([]);
  });

  it("describes bump as opening a PR, never merging or deploying", () => {
    const playbook = docs.find(({ path }) =>
      path.endsWith("docs/operator-playbook.md"),
    );
    const bump = playbook?.text
      .split("\n")
      .find((line) => line.startsWith("`bump` "));
    expect(bump).toBeDefined();
    // `bump` prints this on success (fleet-bump.ts).
    expect(bump).toContain("Not merged or deployed.");
    expect(bump).not.toMatch(
      /merges the PR|reports (?:Build|Reconcile|Deploy)/,
    );
  });
});
