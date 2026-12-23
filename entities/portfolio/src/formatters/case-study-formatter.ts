import { StructuredContentFormatter } from "@brains/content-formatters";
import {
  caseStudyContentSchema,
  type CaseStudyContent,
} from "../schemas/case-study";

/**
 * Formatter for the project body content.
 * Converts between structured ProjectContent data and markdown sections.
 *
 * Project bodies use structured content (## headings) for case study sections
 * (context, problem, solution, outcome). Only identity + metadata stays in frontmatter.
 */
export class CaseStudyBodyFormatter extends StructuredContentFormatter<CaseStudyContent> {
  constructor() {
    super(caseStudyContentSchema, {
      title: "Project",
      mappings: [
        { key: "context", label: "Context", type: "string" },
        { key: "problem", label: "Problem", type: "string" },
        { key: "solution", label: "Solution", type: "string" },
        { key: "outcome", label: "Outcome", type: "string" },
      ],
    });
  }
}
