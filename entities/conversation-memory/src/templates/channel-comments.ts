import { createTemplate } from "@brains/sdk/internal/presentation";
import { CHANNEL_COMMENTS_TEMPLATE_NAME } from "../lib/constants";
import {
  channelCommentExtractionSchema,
  type ChannelCommentExtraction,
} from "../lib/channel-pickup/comment-schema";

export const channelCommentsTemplate: ReturnType<
  typeof createTemplate<ChannelCommentExtraction>
> = createTemplate<ChannelCommentExtraction>({
  name: CHANNEL_COMMENTS_TEMPLATE_NAME,
  description:
    "Find what a conversation's new messages say about a passage of the entry it is about",
  schema: channelCommentExtractionSchema,
  dataSourceId: "shell:ai-content",
  useKnowledgeContext: false,
  requiredPermission: "public",
  basePrompt: `Find what people say about particular passages of an entry.

Cite only the new messages. Quote only words the entry has. Return only the
required structured JSON.`,
});
