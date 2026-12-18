import { sha256Hex } from "@brains/utils/hash";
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
    const scores: number[] = [];
    // Bound the number of large files the provider must chunk at once.
    for (let i = 0; i < documents.length; i += 8) {
      signal?.throwIfAborted();
      const batch = documents.slice(i, i + 8);
      const keys = batch.map(({ title, content }) =>
        sha256Hex(JSON.stringify([title, content])),
      );
      const known = keys.map((key) => this.vectors.get(key));
      const missing = batch.filter((_, index) => !known[index]);
      // A query or earlier batch can outlive a grant. Never send the next
      // batch or return a partial ranking if its authorization has changed.
      if (missing.length && authorizeBatch && !(await authorizeBatch()))
        return [];
      signal?.throwIfAborted();
      const fresh = missing.length
        ? (await this.provider.embedDocuments(missing, signal)).embeddings
        : [];
      signal?.throwIfAborted();
      let next = 0;
      for (const [index, key] of keys.entries()) {
        const vector = known[index] ?? fresh[next++];
        if (vector?.length !== embedding.length)
          throw new Error("Invalid document embedding");
        if (!known[index]) {
          this.vectors.set(key, vector);
          const oldest = this.vectors.keys().next();
          if (this.vectors.size > 512 && !oldest.done)
            this.vectors.delete(oldest.value);
        }
        const distance = cosineDistance(embedding, vector);
        scores.push(distance < MAX_VECTOR_DISTANCE ? 1 - distance : 0);
      }
    }
    return scores;
  }
}
