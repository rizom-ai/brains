import reference from "../../../../docs/public-release/AUTHORING_API_0.2.md" with { type: "text" };
import type { CommandResult } from "../lib/command-result";

// Bundle the versioned reference, not a network lookup or a second list of
// symbols. A parity test checks every section against the public export ledger.
export function authoringReference(): Map<
  string,
  { names: string[]; text: string }
> {
  const entries = new Map<string, { names: string[]; text: string }>();
  for (const section of reference.split(/^## /m)) {
    const name = /^`(@rizom\/[^`]+)`/.exec(section)?.[1];
    if (!name) continue;
    const names = Array.from(
      section.matchAll(/^- `(\w+)`$/gm),
      ([, symbol]) => symbol ?? "",
    );
    entries.set(name, {
      names,
      text: section.slice(section.indexOf("\n")).trim(),
    });
  }
  return entries;
}

/** Find an import by name, browse an entry, or look up a phrase in the contract. */
export function packageApi(args: readonly string[]): CommandResult {
  const query = args.join(" ").trim().toLowerCase();
  const entries = authoringReference();
  if (!query) {
    return {
      success: true,
      message: [
        "Usage: brain package api <symbol, entry point or phrase>",
        "Examples: brain package api defineTool | brain package api @rizom/site | brain package api durable jobs",
        "",
        ...Array.from(
          entries,
          ([name, entry]) => `${name} (${entry.names.length} exports)`,
        ),
      ].join("\n"),
    };
  }
  const entry = entries.get(query);
  if (entry) return { success: true, message: `${query}\n\n${entry.text}` };
  const imports: string[] = [];
  const excerpts: string[] = [];
  for (const [name, { names, text }] of entries) {
    const symbols = names.filter((symbol) =>
      symbol.toLowerCase().includes(query),
    );
    if (symbols.length) imports.push(`${name}: ${symbols.join(", ")}`);
    const exact = symbols.some((symbol) => symbol.toLowerCase() === query);
    const excerpt = text
      .split(/\n\n|\n(?=- )/)
      .find(
        (paragraph) =>
          !/^- `\w+`$/.test(paragraph) &&
          paragraph.toLowerCase().includes(query),
      );
    if (excerpt) {
      if (exact) imports.push(excerpt);
      else excerpts.push(`${name} — ${excerpt}`);
    }
  }
  const matches = imports.length ? imports : excerpts;
  return matches.length
    ? { success: true, message: matches.join("\n\n") }
    : {
        success: false,
        message: `No authoring API match for "${query}". Run brain package api to list entry points.`,
      };
}
