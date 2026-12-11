import { ONE_INK_STAGES, inkPixel } from "paperstage";
import { PNG } from "pngjs";

const ONE_INK: readonly string[] = ONE_INK_STAGES;

/** Whether a stage prints every picture in one ink. */
export function isOneInk(stage: string | null | undefined): boolean {
  return typeof stage === "string" && ONE_INK.includes(stage);
}

/** The longest side an inked picture is kept at: a stage never shows it larger. */
const MAX_SIDE = 1024;

/**
 * A picture (PNG, WebP, JPEG) as a one-ink stage prints it, as a WebP: made
 * once here instead of filtered live in every browser that shows it. A stage
 * that keeps its pictures' own colors is refused.
 */
export async function inkedImage(
  bytes: Uint8Array,
  stage: string,
): Promise<Uint8Array> {
  if (!isOneInk(stage)) throw new Error(`${stage} is not a one-ink stage`);
  const png = await new Bun.Image(bytes)
    .resize(MAX_SIDE, MAX_SIDE, { fit: "inside", withoutEnlargement: true })
    .png()
    .bytes();
  const picture = PNG.sync.read(Buffer.from(png));
  const { data } = picture;
  Array.from({ length: data.length / 4 }, (_, pixel) => pixel * 4).forEach(
    (i) => {
      const inked = inkPixel(
        stage,
        data[i] ?? 0,
        data[i + 1] ?? 0,
        data[i + 2] ?? 0,
        data[i + 3] ?? 0,
      );
      if (inked) data.set(inked, i);
    },
  );
  return new Bun.Image(PNG.sync.write(picture)).webp({ quality: 82 }).bytes();
}

/** Where the brain serves a picture in a one-ink stage's ink, as `<stage>/<id>.webp`. */
export const INKED_PATH: string = "/paperstage/inked";

/** The file a picture is served as in `stage`'s ink. */
export function inkedImageUrl(stage: string, id: string): string {
  return `${INKED_PATH}/${stage}/${id}.webp`;
}
