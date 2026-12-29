import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import faces from "./faces.json" with { type: "json" };

/**
 * The webfonts a brain serves from its own site: each face as Google Fonts
 * builds it for Latin, Latin-1 and the typographic marks a site uses (curly
 * quotes, dashes, the ellipsis, ō), so a visitor's browser asks no font host.
 * The files live in `fonts/` beside their licenses; every site build writes
 * them under /fonts.
 */
export const WEBFONTS_PATH: string = "/fonts";

/** One face: a family's style and weight, in the file that holds it. */
export interface Webface {
  readonly family: string;
  readonly style: string;
  readonly weight: string;
  readonly file: string;
  readonly unicodeRange: string;
}

export const WEBFACES: readonly Webface[] = faces;

function facesOf(family: string): readonly Webface[] {
  const found = WEBFACES.filter((face) => face.family === family);
  if (found.length === 0)
    throw new Error(`No webfont is served for the family ${family}`);
  return found;
}

/** The `@font-face` rules for these families, each face from its own file. */
export function fontFaceCSS(families: readonly string[]): string {
  return families
    .flatMap(facesOf)
    .map(
      (face) =>
        `@font-face {\n  font-family: "${face.family}";\n  font-style: ${face.style};\n  font-weight: ${face.weight};\n  font-display: swap;\n  src: url("${WEBFONTS_PATH}/${face.file}") format("woff2");\n  unicode-range: ${face.unicodeRange};\n}`,
    )
    .join("\n");
}

/** What a first screen setting these families preloads: each one's upright regular file. */
export function fontPreloadHrefs(families: readonly string[]): string[] {
  return families.flatMap((family) => {
    const upright = facesOf(family).filter((face) => face.style === "normal");
    const face =
      upright.find((candidate) => candidate.weight === "400") ?? upright[0];
    return face ? [`${WEBFONTS_PATH}/${face.file}`] : [];
  });
}

/**
 * Where the files are: beside the source, or beside the bundle that carries
 * this module, which copies them to `webfonts/`.
 */
const PLACES = [
  join(import.meta.dir, "..", "fonts"),
  join(import.meta.dir, "webfonts"),
  join(import.meta.dir, "..", "webfonts"),
];

async function filesIn(dir: string, prefix = ""): Promise<[string, string][]> {
  const entries = await readdir(dir, { withFileTypes: true });
  const nested = await Promise.all(
    entries.map(async (entry): Promise<[string, string][]> =>
      entry.isDirectory()
        ? filesIn(join(dir, entry.name), `${prefix}${entry.name}/`)
        : [
            [
              `${WEBFONTS_PATH}/${prefix}${entry.name}`,
              (await readFile(join(dir, entry.name))).toString("base64"),
            ],
          ],
    ),
  );
  return nested.flat();
}

/**
 * Every webfont file and license, base64 by the path a site serves it at;
 * none when the files cannot be found.
 */
export async function readWebfontFiles(): Promise<Record<string, string>> {
  const found = await Promise.all(
    PLACES.map((place) =>
      // A place that is not there is the next one's turn.
      filesIn(place).catch((): [string, string][] => []),
    ),
  );
  return Object.fromEntries(found.find((files) => files.length > 0) ?? []);
}
