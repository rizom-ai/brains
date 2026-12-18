import {
  formatVocabularyForPrompt,
  type TagVocabularyEntry,
} from "./tag-vocabulary";

export interface SkillDeriverInput {
  topicTitles: string[];
  toolDescriptions: string[];
  tagVocabulary: TagVocabularyEntry[];
  /** Names of the skills derived last time, offered for keeping. */
  currentSkills?: string[] | undefined;
  /**
   * Names of the skills the brain already advertises publicly. Given, the
   * prompt asks only for what they do not cover: the brain's shared skills.
   */
  coveredSkills?: string[] | undefined;
}

export function buildSkillPrompt(input: SkillDeriverInput): string {
  const sections: string[] = [];

  if (input.topicTitles.length > 0) {
    sections.push(
      `The brain's knowledge domains (from content analysis):\n${input.topicTitles.map((t) => `- ${t}`).join("\n")}`,
    );
  }

  if (input.toolDescriptions.length > 0) {
    sections.push(
      `The brain has these capabilities:\n${input.toolDescriptions.map((t) => `- ${t}`).join("\n")}`,
    );
  }

  const primer = formatVocabularyForPrompt(input.tagVocabulary);
  if (primer) sections.push(primer);

  if (input.currentSkills?.length) {
    sections.push(
      `The brain currently advertises these skills. When one still fits, keep its name exactly; rename or drop it only when the domains no longer support it:\n${input.currentSkills.map((name) => `- ${name}`).join("\n")}`,
    );
  }

  const covered = input.coveredSkills ?? [];
  if (covered.length > 0) {
    sections.push(
      `These skills are already advertised publicly. Do not repeat or rephrase them:\n${covered.map((name) => `- ${name}`).join("\n")}`,
    );
  }
  const count =
    covered.length > 0
      ? "Return at most 8 consolidated skills that the public skills above do not cover, and none when they cover everything."
      : "Return 4-8 consolidated skills. Never return as many skills as there are knowledge domains.";

  return `You are analyzing a brain's content to identify its high-level capabilities.

${sections.join("\n\n")}

CONSOLIDATION RULES (critical):
- Combine related knowledge domains into broader skills
- There should be FEWER skills than knowledge domains
- "Event Sourcing" + "Software Architecture" → one skill about software design
- "Urban Sensing" + "Distributed Systems" → one skill about technical infrastructure
- Never map topics 1:1 to skills — that defeats the purpose

TAGGING RULES (critical):
- Reuse an existing tag when one fits
- Propose a new tag only when nothing in the existing vocabulary fits
- Keep tags short, reusable, and lower-friction across multiple skills

For each skill, write an action-oriented description of what the brain
can DO (not just what it knows). Use verbs: "Create...", "Analyze...",
"Design...", "Write about...".

${count} Each skill needs:
- name: broad capability (max 50 chars, NOT a topic title copy)
- description: one action-oriented sentence
- tags: 3-5 keywords spanning multiple topics
- examples: 2-3 concrete user prompts`;
}
