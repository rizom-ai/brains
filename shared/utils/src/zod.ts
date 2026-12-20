/**
 * Stable Zod exports for the monorepo.
 *
 * This is the canonical Zod 4 boundary. The temporary migration subpath has
 * been folded back into this stable path.
 *
 * IMPORTANT: Do not use wildcard exports here as they cause TypeScript to load
 * all of Zod's complex types, creating millions of type instantiations.
 */

import { z } from "zod/v4";
import en from "zod/v4/locales/en.js";

// Zod installs these messages itself only as a side effect of loading, in a
// package that declares none, and a bundler may drop it (Bun 1.5 does). The
// published Brain is a bundle, so install them here, where every refused value
// is reported from.
z.config(en());

export { z as default } from "zod/v4";
export { z, ZodError } from "zod/v4";
export type {
  ZodCatch,
  ZodDefault,
  ZodErrorMap,
  ZodLiteral,
  ZodNullable,
  ZodOptional,
  ZodRawShape,
  ZodSchema,
  ZodType,
  ZodTypeAny,
} from "zod/v4";
export type {
  infer as ZodInfer,
  input as ZodInput,
  output as ZodOutput,
} from "zod/v4";
