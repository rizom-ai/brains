import { defineEntity, z, type EntityDefinition } from "@brains/sdk/entities";

/**
 * The image type as a paperstage reads it: by id, for its bytes. The type is the
 * image package's; a paperstage reads it by this shape and never installs it.
 */
export const imageShape: EntityDefinition<
  "image",
  z.ZodObject<Record<string, never>, z.core.$loose>
> = defineEntity({
  type: "image",
  purpose: "An image a paperstage shows as a cut-out.",
  metadata: z.looseObject({}),
  config: { binaryStorage: "asset" },
});
