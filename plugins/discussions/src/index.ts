import { createDiscussionsPackage } from "./plugin";

export {
  createDiscussionsPackage,
  discussionsConfigSchema,
  type DiscussionsState,
} from "./plugin";
export { discussionEntity } from "./entity/discussion-entity";
export {
  DISCUSSION_ENTITY_TYPE,
  discussionMetadataSchema,
  discussionSchema,
  type DiscussionEntity,
  type DiscussionMetadata,
} from "./entity/schema";

/** Discussions, as a brain composes it. */
const discussionsPackage: ReturnType<typeof createDiscussionsPackage> =
  createDiscussionsPackage();
export default discussionsPackage;
