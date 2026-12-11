import { assetRefSchema } from "@brains/assets";
import {
  DRAWN_PIECE_ID,
  INKED_PATH,
  inkedImage,
  isOneInk,
} from "@brains/paperstage-format";
import type { ServiceRuntime } from "@brains/sdk/internal/service-runtime";

/** What inking pictures takes: a public picture's bytes. */
export interface InkedRuntime {
  /** A drawn piece's or a public image's bytes, if there is one. */
  pictureBytes(id: string): Promise<Uint8Array | null>;
}

/** Inking, from a service's runtime: drawn pieces and public images. */
export function inkedRuntime(runtime: ServiceRuntime): InkedRuntime {
  return {
    pictureBytes: async (id): Promise<Uint8Array | null> => {
      const record = await runtime.entityReads.getEntityRaw({
        entityType: DRAWN_PIECE_ID.test(id) ? "paperstage-piece" : "image",
        id,
        visibilityScope: "public",
      });
      const ref = assetRefSchema.safeParse(record?.content.trim());
      return ref.success ? runtime.entityReads.readAsset(ref.data) : null;
    },
  };
}

/** How many inked pictures are kept in memory, the latest used first. */
const KEPT = 64;

const FILE = /^([a-z]+)\/([A-Za-z0-9][A-Za-z0-9_-]*)\.webp$/;

/**
 * Pictures in a one-ink stage's ink: `GET /paperstage/inked/<stage>/<id>.webp`.
 * Each is recolored once on the brain and kept, so a phone shows a plain
 * picture instead of filtering every frame live.
 */
export class InkedPictures {
  private readonly runtime: InkedRuntime;
  private readonly kept = new Map<string, Promise<Uint8Array | null>>();

  constructor(runtime: InkedRuntime) {
    this.runtime = runtime;
  }

  async serve(request: Request): Promise<Response> {
    const file = new URL(request.url).pathname.slice(INKED_PATH.length + 1);
    const [, stage, id] = FILE.exec(file) ?? [];
    const bytes =
      stage && id && isOneInk(stage) ? await this.inked(stage, id) : null;
    if (!bytes) return new Response("Not found", { status: 404 });
    return new Response(Buffer.from(bytes), {
      headers: {
        "Content-Type": "image/webp",
        "Cache-Control": "public, max-age=86400",
        "X-Content-Type-Options": "nosniff",
      },
    });
  }

  private inked(stage: string, id: string): Promise<Uint8Array | null> {
    const key = `${stage}/${id}`;
    const kept = this.kept.get(key);
    if (kept) {
      // Used again: it goes to the back of the line to be let go.
      this.kept.delete(key);
      this.kept.set(key, kept);
      return kept;
    }
    const making = this.runtime
      .pictureBytes(id)
      .then((bytes) => (bytes ? inkedImage(bytes, stage) : null))
      .catch(() => null);
    this.kept.set(key, making);
    // A picture that is not there is not kept, so it can come later.
    void making.then((bytes) => {
      if (!bytes) this.kept.delete(key);
    });
    const oldest = this.kept.keys().next().value;
    if (this.kept.size > KEPT && oldest !== undefined) this.kept.delete(oldest);
    return making;
  }
}
