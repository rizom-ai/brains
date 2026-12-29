import type { JSX } from "react";
import { MarkdownContent, Card } from "@rizom/brain-ui";
import { Head, CoverImage } from "@rizom/brain-ui/internal";
import type { CaseStudyView } from "./case-study-view";

export interface CaseStudyDetailProps {
  caseStudy: CaseStudyView;
  prevCaseStudy: CaseStudyView | null;
  nextCaseStudy: CaseStudyView | null;
}

/**
 * Project navigation component for prev/next projects
 */
const CaseStudyNavigation = ({
  prevCaseStudy,
  nextCaseStudy,
}: {
  prevCaseStudy: CaseStudyView | null;
  nextCaseStudy: CaseStudyView | null;
}): JSX.Element | null => {
  if (!prevCaseStudy && !nextCaseStudy) return null;

  return (
    <nav className="pt-12 mt-12 border-t border-theme-muted">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {prevCaseStudy ? (
          <Card href={prevCaseStudy.url} variant="compact">
            <span className="text-xs text-theme-muted uppercase tracking-wide">
              Previous
            </span>
            <span className="block mt-1 font-medium text-heading group-hover:text-brand transition-colors truncate">
              {prevCaseStudy.metadata.title}
            </span>
          </Card>
        ) : (
          <div />
        )}
        {nextCaseStudy && (
          <Card
            href={nextCaseStudy.url}
            variant="compact"
            className="md:text-right"
          >
            <span className="text-xs text-theme-muted uppercase tracking-wide">
              Next
            </span>
            <span className="block mt-1 font-medium text-heading group-hover:text-brand transition-colors truncate">
              {nextCaseStudy.metadata.title}
            </span>
          </Card>
        )}
      </div>
    </nav>
  );
};

/**
 * Case study section with heading
 */
const CaseStudySection = ({
  title,
  content,
}: {
  title: string;
  content: string;
}): JSX.Element | null => {
  if (!content) return null;

  return (
    <section className="mb-12">
      <h2 className="text-2xl font-bold text-heading mb-4">{title}</h2>
      <MarkdownContent markdown={content} />
    </section>
  );
};

/**
 * Project detail template - displays a portfolio case study
 * Shows structured content: Context, Problem, Solution, Outcome
 */
export const CaseStudyDetailTemplate = ({
  caseStudy,
  prevCaseStudy,
  nextCaseStudy,
}: CaseStudyDetailProps): JSX.Element => {
  const { frontmatter, structuredContent, metadata, coverImageUrl } = caseStudy;
  const ogImage = caseStudy.ogImageUrl ?? coverImageUrl;

  return (
    <>
      <Head
        title={frontmatter.title}
        description={frontmatter.description}
        {...(ogImage ? { ogImage } : {})}
        ogType="article"
      />
      <article className="project-detail">
        <div className="container mx-auto px-6 md:px-8 py-12 md:py-20">
          <div className="max-w-3xl mx-auto">
            {coverImageUrl &&
              caseStudy.coverImageWidth &&
              caseStudy.coverImageHeight && (
                <CoverImage
                  src={coverImageUrl}
                  alt={caseStudy.coverImageAlt ?? frontmatter.title}
                  width={caseStudy.coverImageWidth}
                  height={caseStudy.coverImageHeight}
                  className="mb-8 shadow-lg"
                />
              )}

            {/* Title */}
            <h1 className="text-4xl md:text-5xl font-bold text-heading leading-tight tracking-tight mb-4">
              {frontmatter.title}
            </h1>

            {/* Metadata: Year + Link */}
            <div className="flex flex-wrap items-center gap-4 text-theme-muted mb-8">
              <span className="text-sm">{metadata.year}</span>
              {frontmatter.url && (
                <>
                  <span className="text-theme-muted">|</span>
                  <a
                    href={frontmatter.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-brand hover:text-brand-dark transition-colors"
                  >
                    View Project
                  </a>
                </>
              )}
            </div>

            {/* Description */}
            <p className="text-lg text-theme mb-12 leading-relaxed">
              {frontmatter.description}
            </p>

            {/* A project in the writer's own words, not case-study sections */}
            {!structuredContent && caseStudy.body.trim() && (
              <MarkdownContent markdown={caseStudy.body} />
            )}

            {/* Case Study Sections */}
            {structuredContent && (
              <div className="case-study">
                <CaseStudySection
                  title="Context"
                  content={structuredContent.context}
                />
                <CaseStudySection
                  title="Problem"
                  content={structuredContent.problem}
                />
                <CaseStudySection
                  title="Solution"
                  content={structuredContent.solution}
                />
                <CaseStudySection
                  title="Outcome"
                  content={structuredContent.outcome}
                />
              </div>
            )}

            {/* Prev/Next Navigation */}
            <CaseStudyNavigation
              prevCaseStudy={prevCaseStudy}
              nextCaseStudy={nextCaseStudy}
            />
          </div>
        </div>
      </article>
    </>
  );
};
