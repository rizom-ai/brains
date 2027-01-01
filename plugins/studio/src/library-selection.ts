import { z } from "@brains/utils/zod";
import { studioCollectionQuerySchema } from "./collection-query";
import { libraryViewMode } from "./library-view-contract";

export interface LibraryContext {
  provider: string;
  entityType: string;
  mode: z.output<typeof libraryViewMode> | "list";
  query: z.output<typeof studioCollectionQuerySchema>;
}
export const librarySelectionSchema: z.ZodType<LibraryContext> = z.strictObject(
  {
    provider: z.string().min(1).max(160),
    entityType: z.string().min(1).max(100),
    mode: libraryViewMode.or(z.literal("list")),
    query: studioCollectionQuerySchema.strict(),
  },
);
