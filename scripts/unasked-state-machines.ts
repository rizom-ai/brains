/**
 * Find state machines that no code asks.
 *
 * A declared machine orders the moves of a state only where the code that
 * writes the state asks it. One that is declared and not asked says what the
 * moves are supposed to be, while the writes go on without it. Reading its
 * list of states, exporting it or taking its type is not asking it: taking a
 * step is, reading a step's condition is, and so is handing the machine to
 * something that takes its steps.
 */

import { Glob } from "bun";

const ROOTS =
  "{entities,interfaces,packages,plugins,scripts,shared,shell,sites}";

export interface SourceFile {
  file: string;
  source: string;
}

const ANY_ORDER =
  "Each state may follow any other, so its list of states is all there is to check";

/** Machines no code has to ask, and why. */
export const NEED_NOT_BE_ASKED: Readonly<Record<string, string>> = {
  assignmentStatus: ANY_ORDER,
  hostPinMachine:
    "People take its steps, each in a reviewed change to a server's pin file",
  milestoneStatus: ANY_ORDER,
  projectPhase: ANY_ORDER,
  reviewStatus: ANY_ORDER,
};

const DECLARATION = /\b(\w+)\s*(?::[^=;]*)?=\s*defineStateMachine\s*(?:<|\()/g;
const NAMES_LISTED = /\b(?:import|export)\s+(?:type\s+)?\{[^}]*\}/g;

function withoutComments(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|\s)\/\/.*$/gm, "$1");
}

/** The machines a file declares. */
function declaredIn(source: string): string[] {
  return [...withoutComments(source).matchAll(DECLARATION)].flatMap(
    ([, name]) => (name === undefined ? [] : [name]),
  );
}

/** The words a file uses, those that only name a machine left out. */
function usedIn(source: string): string[] {
  return (
    withoutComments(source)
      .replace(NAMES_LISTED, "")
      .replace(DECLARATION, "")
      .replace(/\btypeof\s+\w+/g, "")
      .replace(/\b\w+\s*\.\s*(?:states|initial|name)\b/g, "")
      .match(/\w+/g) ?? []
  );
}

/** The names of the machines the files declare. */
export function declaredMachines(files: readonly SourceFile[]): string[] {
  return files.flatMap(({ source }) => declaredIn(source));
}

/**
 * The declared machines none of the files asks. A name counts only where the
 * machine is declared or imported: another file may call something else so.
 */
export function unaskedMachines(files: readonly SourceFile[]): string[] {
  const asked = new Set(
    files.flatMap(({ source }) => {
      const listed = (source.match(NAMES_LISTED) ?? []).join(" ");
      const known = new Set([
        ...declaredIn(source),
        ...(listed.match(/\w+/g) ?? []),
      ]);
      return usedIn(source).filter((word) => known.has(word));
    }),
  );
  return declaredMachines(files).filter((name) => !asked.has(name));
}

/** The repository's own code, its tests and what is built from it left out. */
export function productionSources(
  root: string,
  endings = "ts,tsx",
): Promise<SourceFile[]> {
  const files = [
    ...new Glob(`${ROOTS}/**/*.{${endings}}`).scanSync({ cwd: root }),
  ];
  return Promise.all(
    files
      .filter(
        (file) =>
          !/(?:^|\/)(?:node_modules|dist|test|fixtures)\/|\.(?:test|fixtures|d)\.tsx?$/.test(
            file,
          ),
      )
      .map(async (file) => ({
        file,
        source: await Bun.file(`${root}/${file}`).text(),
      })),
  );
}
