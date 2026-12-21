/** @jsxImportSource react */
import type { JSX } from "react";
import {
  defineSection,
  sectionGroup,
  z,
  type SiteSectionGroup,
} from "@rizom/site";
import { defineCheck } from "../method/check";
import { AnswerMap } from "../method/network";
import {
  defineAside,
  defineAudit,
  plateSchema,
  Study,
  studySchema,
} from "../method/sections";
import { challengeSection } from "./challenge";
import { HubPlate } from "./figure";

const research = studySchema.extend({
  diagram: plateSchema.extend({
    question: z.string(),
    answer: z.string(),
    staff: z.string(),
    away: z.string(),
  }),
});

function Research(words: z.infer<typeof research>): JSX.Element {
  return (
    <Study words={words}>
      <HubPlate words={words.diagram} />
    </Study>
  );
}

/**
 * The hubs page tells the Method page's chapters for a hub (../method): its
 * own drawing and words, on the same sections, check, script and stylesheet.
 */
export const hubsSections: SiteSectionGroup = sectionGroup("hubs", {
  research: defineSection(research, Research, {
    title: "How hubs remember",
    description:
      "What a hub holds between its members, beside the illustrated hub",
  }),
  check: defineCheck(<AnswerMap bare />, {
    title: "Hub memory check",
    description:
      "Six private questions, three readings, a separate introduction request and a hub exercise",
  }),
  audit: defineAudit({
    title: "A Knowledge Audit for a hub",
    description: "What an audit shows a hub, and how to ask for one",
  }),
  lab: defineAside(
    "lab",
    {
      title: "A lab at a hub",
      description: "One organization's challenge and the hub's community",
    },
    true,
  ),
  memory: defineAside("living-memory", {
    title: "Living memory",
    description: "Keeping the hub's map current",
  }),
  challenge: challengeSection,
});
