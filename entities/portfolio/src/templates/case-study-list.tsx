import type { JSX } from "react";
import type { CaseStudyView } from "./case-study-view";
import type { PaginationInfo } from "@brains/sdk/internal/presentation";
import { Card, CardTitle } from "@rizom/brain-ui";
import { Head, Pagination } from "@rizom/brain-ui/internal";

export interface CaseStudyListProps {
  caseStudies: CaseStudyView[];
  pageTitle: string | null;
  pagination: PaginationInfo | null;
  baseUrl: string | null;
}

/**
 * Project card component for grid display
 */
const CaseStudyCard = ({
  caseStudy,
}: {
  caseStudy: CaseStudyView;
}): JSX.Element => {
  const { frontmatter, url, coverImageUrl } = caseStudy;

  return (
    <Card href={url}>
      {coverImageUrl && (
        <img
          src={coverImageUrl}
          alt={caseStudy.coverImageAlt ?? frontmatter.title}
          className="w-full h-56 object-cover rounded-md mb-4"
        />
      )}
      <CardTitle>{frontmatter.title}</CardTitle>
      <p className="text-theme leading-relaxed">{frontmatter.description}</p>
    </Card>
  );
};

/**
 * Project list template - displays portfolio case studies in a grid
 */
export const CaseStudyListTemplate = ({
  caseStudies,
  pageTitle,
  pagination,
  baseUrl,
}: CaseStudyListProps): JSX.Element => {
  const title = pageTitle ?? "Case Studies";
  const totalCount = pagination?.totalItems ?? caseStudies.length;
  const description = `Browse all ${totalCount} ${totalCount === 1 ? "case study" : "case studies"}`;

  return (
    <>
      <Head title={title} description={description} />
      <div className="project-list bg-theme">
        <div className="container mx-auto px-6 md:px-12 max-w-5xl py-16 md:py-24">
          <h1 className="text-4xl font-bold text-heading mb-12">{title}</h1>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            {caseStudies.map((caseStudy) => (
              <CaseStudyCard key={caseStudy.id} caseStudy={caseStudy} />
            ))}
          </div>

          {pagination && pagination.totalPages > 1 && (
            <div className="mt-12">
              <Pagination
                currentPage={pagination.currentPage}
                totalPages={pagination.totalPages}
                baseUrl={baseUrl ?? "/case-studies"}
              />
            </div>
          )}
        </div>
      </div>
    </>
  );
};
