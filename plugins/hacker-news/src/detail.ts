import type {
  DiscussionComment,
  DiscussionDetailRequest,
  DiscussionDetailResponse,
} from "@brains/contracts";
import { truncateText } from "@brains/utils/string-utils";
import type { HnClient, HnItem } from "./hn-client";
import { htmlToText } from "./html-text";

function commentsUnder(item: HnItem): HnItem[] {
  return item.children.flatMap((child) => [
    ...(child.author && child.text ? [child] : []),
    ...commentsUnder(child),
  ]);
}

/**
 * A Hacker News thread's newest comments as plain text, for the
 * discussions owner; nothing for a thread from another source.
 */
export async function answerDetail(
  client: HnClient,
  request: DiscussionDetailRequest,
): Promise<DiscussionDetailResponse> {
  if (request.source !== "hacker-news") return {};
  const item = await client.item(request.externalId);
  const comments = commentsUnder(item)
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .slice(0, request.limit)
    .map((comment): DiscussionComment => ({
      author: truncateText(comment.author ?? "unknown", 97),
      createdAt: comment.created_at,
      text: truncateText(htmlToText(comment.text ?? ""), 3_997),
    }));
  return { comments };
}
