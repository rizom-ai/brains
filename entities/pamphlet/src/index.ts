import {
  defineEntityPackage,
  type EntityPackageDefinition,
} from "@brains/sdk/entities";
import { checkPamphletFit } from "./check-fit";
import type { CheckFit } from "./fit";
import { createPamphlet } from "./pamphlet";

export interface PamphletPackageDeps {
  /** How a pamphlet's fit is checked; defaults to laying it out in the browser. */
  readonly checkFit?: CheckFit | undefined;
}

/** Pamphlets: one entity, printed as a folded booklet fitted to its pages. */
export function createPamphletPackage(
  deps: PamphletPackageDeps = {},
): EntityPackageDefinition<
  readonly [ReturnType<typeof createPamphlet>],
  readonly []
> {
  return defineEntityPackage({
    id: "pamphlet",
    entities: [createPamphlet(deps.checkFit ?? checkPamphletFit)],
  });
}

export const pamphletPackage: ReturnType<typeof createPamphletPackage> =
  createPamphletPackage();

export default pamphletPackage;

export { createPamphlet, type Pamphlet } from "./pamphlet";
export { MAX_FIT_EDITS, type CheckFit, type FitCheck } from "./fit";
export {
  pamphletSchema,
  type PamphletEntity,
  pamphletFrontmatterSchema,
  pamphletMetadataSchema,
  type PamphletFrontmatter,
  type PamphletMetadata,
  type PamphletStatus,
} from "./schemas";
