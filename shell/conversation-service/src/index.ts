// With moduleResolution: "bundler", we can export implementations safely
export { ConversationService } from "./conversation-service";
export { coerceConversationMetadata } from "./metadata";
export {
  ANSWER_LEVEL_METADATA_KEY,
  FROM_SHARED_COPY_METADATA_KEY,
  READ_SHARED_COPY_METADATA_KEY,
  GROUP_RECORDS_METADATA_KEY,
  brainsReadFor,
  groupHeldMessageIds,
  groupRecordsOf,
  heldMessageIds,
  isFromSharedCopy,
  sharedContentBrains,
  sharedContentMetadata,
  isTeamReadableAnswer,
} from "./held-messages";

export type {
  IConversationService,
  ConversationMetadata,
  GetMessagesOptions,
  StartConversationRequest,
  AddConversationMessageRequest,
  UpdateConversationMetadataRequest,
  ForgetMessagesRequest,
  ListConversationsOptions,
  ConversationReader,
  ConversationMessageActor,
  ConversationMessageSource,
  ConversationMessageMetadata,
  ConversationDbConfig,
  ConversationGuestMessageAddedPayload,
  ConversationMessageAddedPayload,
} from "./types";
export {
  CONVERSATION_GUEST_MESSAGE_ADDED_CHANNEL,
  CONVERSATION_MESSAGE_ADDED_CHANNEL,
  CONVERSATION_SOURCE_KIND,
  conversationGuestMessageAddedChannel,
  conversationGuestMessageAddedPayloadSchema,
  conversationMessageAddedChannel,
  conversationMessageAddedPayloadSchema,
  conversationMessageActorSchema,
  conversationMessageSourceSchema,
  conversationMessageMetadataSchema,
  isSavableAssistantMessage,
  parseConversationMessageMetadata,
} from "./types";

// Schema types for compatibility - consider importing from /service if you need these
export type {
  Conversation,
  Message,
  NewConversation,
  NewMessage,
  SummaryTracking,
  NewSummaryTracking,
} from "./schema";
