const examplePattern =
  /<!-- public-authoring-example: ([a-z0-9-]+)(?: source=([^ ]+))?(?: file=([^ ]+))? -->\s*```(ts|tsx|typescript)\n([\s\S]*?)\n```/gu;

export interface AuthoringExample {
  readonly id: string;
  readonly language: string;
  readonly sourcePath?: string | undefined;
  /** Where the example lives in the package it describes, as `src/index.ts`. */
  readonly file?: string | undefined;
  readonly code: string;
}

/** Exercise the same documented source in workspace and packed SDK tests. */
export function authoringExamples(
  markdown: string,
  documentPath: string,
): AuthoringExample[] {
  return Array.from(markdown.matchAll(examplePattern), (match) => {
    const [, id, sourcePath, file, language, code] = match;
    if (!id || !language || !code) {
      throw new Error(
        `Invalid public authoring example marker in ${documentPath}`,
      );
    }
    return { id, language, code, sourcePath, file };
  });
}
