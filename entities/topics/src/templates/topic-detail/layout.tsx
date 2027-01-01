import type { JSX } from "react";
import type { TopicDetailData } from "./schema";
import { MarkdownContent } from "@rizom/brain-ui";
import { BackLink, DetailPageHeader } from "@rizom/brain-ui/internal";

export const TopicDetailLayout = ({
  title,
  content,
  created,
  updated,
}: TopicDetailData): JSX.Element => {
  return (
    <article className="topic-detail-container max-w-4xl mx-auto p-6 bg-theme">
      <DetailPageHeader title={title} created={created} updated={updated} />

      <MarkdownContent markdown={content} className="mb-8 text-theme-muted" />

      <BackLink href="/topics">Back to Topics</BackLink>
    </article>
  );
};
