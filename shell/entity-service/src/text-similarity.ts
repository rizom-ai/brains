import { digestJson } from "@brains/utils/hash";
import type { EmbeddingDocument, IEmbeddingService } from "./embedding-types";
import { MAX_VECTOR_DISTANCE } from "./entity-search";
import { cosineDistance } from "./semantic-space";

/** Compare only the caller's projections. The ordinary index embeds source
 * frontmatter too, so even the order of its hits could disclose hidden fields.
 * Keep a bounded, model-local memo of vectors, never text, grants or results. */
export class TextSimilarity {
  private readonly vectors = new Map<string, Float32Array>();

  private readonly provider: IEmbeddingService;

  constructor(provider: IEmbeddingService) {
    this.provider = provider;
  }

  /** One score per input, zero outside the ordinary semantic search radius. */
  async scores(
    query: string,
    documents: readonly EmbeddingDocument[],
    signal?: AbortSignal,
    authorizeBatch?: () => Promise<boolean>,
  ): Promise<number[]> {
    if (!documents.length) return [];
    signal?.throwIfAborted();
    const { embedding } = await this.provider.embedQuery(query, signal);
    // Bound the number of large files the provider must chunk at once.
    const batches = Array.from(
      { length: Math.ceil(documents.length / 8) },
      (_, index) => documents.slice(index * 8, index * 8 + 8),
    );
    const scores = await batches.reduce<Promise<number[] | undefined>>(
      async (previous, batch) => {
        const earlier = await previous;
        if (!earlier) return undefined;
        const more = await this.scoreBatch(
          embedding,
          batch,
          signal,
          authorizeBatch,
        );
        return more && [...earlier, ...more];
      },
      Promise.resolve([]),
    );
    return scores ?? [];
  }

  /** A batch's scores, or nothing once its authorization has changed. */
  private async scoreBatch(
    embedding: Float32Array,
    batch: readonly EmbeddingDocument[],
    signal?: AbortSignal,
    authorizeBatch?: () => Promise<boolean>,
  ): Promise<number[] | undefined> {
    signal?.throwIfAborted();
    const keys = batch.map(({ title, content }) =>
      digestJson([title, content]),
    );
    const known = keys.map((key) => this.vectors.get(key));
    const missing = batch.filter((_, index) => !known[index]);
    // A query or earlier batch can outlive a grant. Never send the next
    // batch or return a partial ranking if its authorization has changed.
    if (missing.length && authorizeBatch && !(await authorizeBatch()))
      return undefined;
    signal?.throwIfAborted();
    const fresh = missing.length
      ? (await this.provider.embedDocuments(missing, signal)).embeddings
      : [];
    signal?.throwIfAborted();
    // The fresh vectors arrive in the order of the missing documents.
    const missingAt = known.flatMap((vector, index) => (vector ? [] : [index]));
    return keys.map((key, index) => {
      const vector = known[index] ?? fresh[missingAt.indexOf(index)];
      if (vector?.length !== embedding.length)
        throw new Error("Invalid document embedding");
      if (!known[index]) {
        this.vectors.set(key, vector);
        const oldest = this.vectors.keys().next();
        if (this.vectors.size > 512 && !oldest.done)
          this.vectors.delete(oldest.value);
      }
      const distance = cosineDistance(embedding, vector);
      return distance < MAX_VECTOR_DISTANCE ? 1 - distance : 0;
    });
  }
}
