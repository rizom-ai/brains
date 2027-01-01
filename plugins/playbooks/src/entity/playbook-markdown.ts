import { generateMarkdown, parseMarkdown } from "@brains/utils/markdown";
import { definedFields } from "@brains/utils/strip-undefined";
import { slugify, escapeRegExp } from "@brains/utils/string-utils";
import { playbookBodyFormatter } from "./formatters/playbook-formatter";
import {
  playbookFrontmatterSchema,
  playbookProofSourceSchema,
  type PlaybookBody,
  type PlaybookFrontmatter,
  type PlaybookProofSource,
} from "./schemas/playbook";
import { assertValidPlaybookBody } from "./validation";

/**
 * Compile a short guide ending in `## Finish`, authored `## Steps`, or
 * the structured sections the body formatter writes into the same machine.
 */
export function parsePlaybookBody(bodyMarkdown: string): PlaybookBody {
  const markdown = bodyMarkdown.trim();
  const body = /^##[ \t]+Finish[ \t]*$/im.test(markdown)
    ? compileGuide(markdown)
    : hasAuthoredSteps(markdown)
      ? parseAuthoredStepsBody(markdown)
      : parseWrittenBody(markdown);
  assertValidPlaybookBody(body);
  return body;
}

const INCOMPLETE_GUIDE =
  "A guide needs a purpose, a step and a final ## Finish section.";

/** The sections the formatter writes; text with none of them is a guide begun. */
function parseWrittenBody(markdown: string): PlaybookBody {
  if (!/^##[ \t]+States[ \t]*$/im.test(markdown))
    throw new Error(INCOMPLETE_GUIDE);
  return playbookBodyFormatter.parse(markdown);
}

/** A playbook file: its frontmatter, with its defaults, and its body. */
export function parsePlaybookContent(content: string): {
  frontmatter: PlaybookFrontmatter;
  body: PlaybookBody;
  bodyMarkdown: string;
} {
  const parsed = parseMarkdown(content);
  return {
    frontmatter: playbookFrontmatterSchema.parse(parsed.frontmatter),
    body: parsePlaybookBody(parsed.content),
    bodyMarkdown: parsed.content,
  };
}

/** A playbook file written from its frontmatter and its structured body. */
export function createPlaybookContent(
  frontmatter: PlaybookFrontmatter,
  body: PlaybookBody,
): string {
  return generateMarkdown(
    definedFields(frontmatter),
    playbookBodyFormatter.format(body),
  );
}

interface AuthoredStep {
  title: string;
  id: string;
  prompt?: string | undefined;
  requiredDetails: string[];
  instructions: string[];
  doneWhen: string[];
  provenBy?: PlaybookProofSource[] | undefined;
  verifyWrite?: boolean;
  choices: Array<{ label: string; target: string }>;
  skip?: { label: string; target: string } | undefined;
}

function hasAuthoredSteps(markdown: string): boolean {
  return /^##\s+Steps\s*$/im.test(markdown);
}

function parseAuthoredStepsBody(markdown: string): PlaybookBody {
  const steps = parseAuthoredSteps(extractHeadingSection(markdown, "Steps"));
  return compileSteps(
    steps,
    textSection(markdown, "Purpose"),
    listSection(markdown, "Operating Rules"),
    listSection(markdown, "Next Prompts"),
  );
}

// A leading write is mandatory. Further bullets describe the content of
// that same write, not separate tasks or evidence from the conversation.
function guideProof(
  title: string,
  goals: string[],
  explicit?: PlaybookProofSource[],
): Pick<AuthoredStep, "provenBy" | "verifyWrite"> {
  const writes = goals.filter((goal) =>
    /^(created|updated|saved):/i.test(goal),
  );
  const [write] = writes;
  if (!write) return { provenBy: explicit ?? ["reply"] };
  if (explicit || writes.length !== 1 || goals[0] !== write)
    throw new Error(
      `Step '${title}' needs one write condition first, followed only by outcomes for that write.`,
    );
  const colon = write.indexOf(":");
  const operation = write.slice(0, colon).toLowerCase();
  const provenBy = write
    .slice(colon + 1)
    .trim()
    .split(/\s+or\s+/i)
    .map((target) => {
      const match = /^([a-z][a-z0-9-]*)(?:\/([^\s/:,]+))?$/.exec(target);
      if (!match)
        throw new Error(
          `Invalid write target '${target}' in '${title}'. Use type or type/id.`,
        );
      return playbookProofSourceSchema.parse(
        `${operation}:${match[1]}:${match[2] ?? "*"}`,
      );
    });
  return { provenBy, ...(goals.length > 1 ? { verifyWrite: true } : {}) };
}

function compileGuide(markdown: string): PlaybookBody {
  const [intro, ...sections] = markdown.split(/^##[ \t]+/m);
  const purpose = intro?.replace(/^#[ \t]+.*$/m, "").trim();
  if (!purpose || sections.length < 2) throw new Error(INCOMPLETE_GUIDE);
  const steps = sections.map((section, index): AuthoredStep => {
    const [heading, ...lines] = section.split(/\r?\n/);
    const title = heading?.trim() ?? "";
    const terminal = index === sections.length - 1;
    if (!slugify(title) || terminal !== (title.toLowerCase() === "finish"))
      throw new Error("The last guide heading must be ## Finish.");
    const content = lines.join("\n").trim();
    const [paragraphs = "", conditions, duplicate] =
      content.split(/^Done when:[ \t]*$/im);
    const optional = /^This step is optional\.[ \t]*$/im.test(paragraphs);
    const explicit = parseProvenBy(
      title,
      prefixedLine(paragraphs, "Proven by"),
    );
    if (terminal && (optional || explicit || /^Done when:/im.test(content)))
      throw new Error(
        "Finish cannot have a completion condition or be optional.",
      );
    const doneWhen = extractListItems(conditions ?? "");
    if (
      !terminal &&
      (!doneWhen.length ||
        duplicate !== undefined ||
        conditions
          ?.split("\n")
          .some((line) => line.trim() && !/^-\s+\S/.test(line)))
    )
      throw new Error(
        `Step '${title}' must end with one Done when: bullet list.`,
      );
    const instructions = paragraphs
      .replace(
        /^(?:(?:Say|Proven by):.*|This step is optional\.[ \t]*)$/gim,
        "",
      )
      .trim()
      .split(/\n\s*\n/)
      .map((text) => text.replace(/\s+/g, " ").trim())
      .filter(Boolean);
    const prompt =
      prefixedLine(content, "Say") ??
      (terminal ? instructions.join(" ") : undefined);
    if (!prompt && !instructions.length)
      throw new Error(`Step '${title}' needs a prompt or instructions.`);
    return {
      id: slugify(title),
      title,
      prompt,
      instructions,
      requiredDetails: [],
      choices: [],
      doneWhen,
      ...(terminal ? {} : guideProof(title, doneWhen, explicit)),
      skip: optional
        ? {
            label: "Skip",
            target: sections[index + 1]?.split(/\r?\n/)[0]?.trim() ?? "",
          }
        : undefined,
    };
  });
  return compileSteps(steps, purpose, [], []);
}

function compileSteps(
  steps: AuthoredStep[],
  purpose: string,
  operatingRules: string[],
  nextPrompts: string[],
): PlaybookBody {
  if (steps.length === 0) {
    throw new Error("Playbook must declare at least one step.");
  }

  const states = steps.map((step, index) => {
    const isTerminal = index === steps.length - 1;
    if (
      !isTerminal &&
      step.doneWhen.length === 0 &&
      step.choices.length === 0 &&
      !step.skip
    ) {
      throw new Error(
        `Playbook step '${step.title}' must declare Done when, Choices, or Skip.`,
      );
    }

    return {
      id: step.id,
      title: step.title,
      ...(step.prompt ? { prompt: step.prompt } : {}),
      requiredDetails: step.requiredDetails,
      instructions: step.instructions,
      doneWhen: step.doneWhen,
      ...(step.provenBy ? { provenBy: step.provenBy } : {}),
      ...(step.verifyWrite ? { verifyWrite: true } : {}),
      transitions: [
        ...(step.doneWhen.length > 0 && !isTerminal
          ? [{ event: "NEXT", target: steps[index + 1]?.id ?? step.id }]
          : []),
        ...step.choices.map((choice, choiceIndex) => ({
          event: `CHOICE_${choiceIndex + 1}`,
          target: slugify(choice.target),
          operatorAction: true,
          label: choice.label,
        })),
        ...(step.skip
          ? [
              {
                event: "SKIP",
                target: slugify(step.skip.target),
                operatorAction: true,
                label: step.skip.label,
              },
            ]
          : []),
      ],
    };
  });

  return {
    purpose,
    operatingRules,
    initialState: steps[0]?.id ?? "",
    states,
    finalStates: [steps.at(-1)?.id ?? ""],
    nextPrompts,
  };
}

function parseAuthoredSteps(stepsMarkdown: string): AuthoredStep[] {
  const blocks: Array<{ title: string; content: string[] }> = [];
  let current: { title: string; content: string[] } | undefined;

  for (const line of stepsMarkdown.split(/\r?\n/)) {
    const heading = /^###\s+(.+?)\s*$/.exec(line);
    if (heading) {
      current = { title: heading[1] ?? "", content: [] };
      blocks.push(current);
      continue;
    }
    current?.content.push(line);
  }

  return blocks.map((block) => {
    const content = block.content.join("\n");
    const provenBy = parseProvenBy(
      block.title,
      prefixedLine(content, "Proven by"),
    );
    return {
      title: block.title,
      id: slugify(block.title),
      ...(prefixedLine(content, "Say")
        ? { prompt: prefixedLine(content, "Say") }
        : {}),
      requiredDetails: labelledList(content, "Required details"),
      instructions: labelledList(content, "To do"),
      doneWhen: labelledList(content, "Done when"),
      ...(provenBy ? { provenBy } : {}),
      choices: labelledChoices(content, "Choices"),
      ...(parseSkip(content) ? { skip: parseSkip(content) } : {}),
    };
  });
}

function parseProvenBy(
  stepTitle: string,
  line: string | undefined,
): PlaybookProofSource[] | undefined {
  if (line === undefined) return undefined;
  const parsed = playbookProofSourceSchema.safeParse(line.trim());
  if (!parsed.success)
    throw new Error(
      `Playbook step '${stepTitle}' has an unknown Proven by source: ${line}.`,
    );
  return [parsed.data];
}

function extractHeadingSection(markdown: string, label: string): string {
  const lines = markdown.split(/\r?\n/);
  const startIndex = lines.findIndex(
    (line) => line.trim().toLowerCase() === `## ${label.toLowerCase()}`,
  );
  if (startIndex === -1) return "";
  const body: string[] = [];
  for (const line of lines.slice(startIndex + 1)) {
    if (/^##\s+/.test(line)) break;
    body.push(line);
  }
  return body.join("\n").trim();
}

function textSection(markdown: string, label: string): string {
  return extractHeadingSection(markdown, label)
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith("#"))
    .join("\n")
    .trim();
}

function listSection(markdown: string, label: string): string[] {
  return extractListItems(extractHeadingSection(markdown, label));
}

function prefixedLine(markdown: string, label: string): string | undefined {
  const regex = new RegExp(`^${escapeRegExp(label)}:\\s*(.+?)\\s*$`, "im");
  const match = regex.exec(markdown);
  return match?.[1]?.trim();
}

function labelledList(markdown: string, label: string): string[] {
  const lines = markdown.split(/\r?\n/);
  const startIndex = lines.findIndex(
    (line) => line.trim().toLowerCase() === `${label.toLowerCase()}:`,
  );
  if (startIndex === -1) return [];
  const listLines: string[] = [];
  for (const line of lines.slice(startIndex + 1)) {
    const trimmed = line.trim();
    if (trimmed.length === 0) continue;
    if (/^[A-Za-z][A-Za-z ]+:/.test(trimmed) || /^#{1,6}\s+/.test(trimmed)) {
      break;
    }
    listLines.push(line);
  }
  return extractListItems(listLines.join("\n"));
}

function labelledChoices(
  markdown: string,
  label: string,
): Array<{ label: string; target: string }> {
  return labelledList(markdown, label).map(parseChoiceLine);
}

function parseChoiceLine(line: string): { label: string; target: string } {
  const match = /^(.+?)\s*(?:→|->)\s*(.+)$/.exec(line);
  if (!match) {
    throw new Error(
      `Invalid playbook choice '${line}'. Expected "Label → Step".`,
    );
  }
  return { label: match[1]?.trim() ?? "", target: match[2]?.trim() ?? "" };
}

function parseSkip(
  markdown: string,
): { label: string; target: string } | undefined {
  const match = /^Skip:\s*(.+?)\s*(?:→|->)\s*(.+?)\s*$/im.exec(markdown);
  if (!match) return undefined;
  return { label: match[1]?.trim() ?? "", target: match[2]?.trim() ?? "" };
}

function extractListItems(markdown: string): string[] {
  return markdown
    .split(/\r?\n/)
    .map((line) => /^-\s+(.+?)\s*$/.exec(line)?.[1]?.trim())
    .filter((item): item is string => Boolean(item));
}
