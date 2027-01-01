import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MarkdownContent } from "@rizom/brain-ui";
import { parsePaperstage } from "@brains/paperstage-format";
import { requireSameOriginRequest } from "@brains/sdk/internal/interface-runtime";
import type { IRuntimeStateNamespace } from "@brains/sdk/internal/service-runtime";
import { z } from "@brains/utils/zod";
import type { PaidCalls } from "./paid-calls";
import { VisitorLedger } from "./visitors";

/** Where a presenter asks; GET answers whether they may: 204 yes, 200 no. */
export const ANSWER_PATH = "/paperstage/answer";
/** How many answers one showing may ask for in an hour: the cost bound. */
export const ANSWERS_PER_SHOWING = 5;
const QUESTION_MAX = 500;

export const answerRequestSchema: z.ZodObject<{
  paperstage: z.ZodString;
  screen: z.ZodString;
  question: z.ZodString;
}> = z.object({
  paperstage: z.string().min(1).max(200),
  screen: z.string().max(300),
  question: z.string().trim().min(3).max(QUESTION_MAX),
});

/** What the model writes: one detail screen. */
export const answerScreenSchema: z.ZodObject<{
  heading: z.ZodString;
  body: z.ZodString;
  answered: z.ZodBoolean;
}> = z.object({
  heading: z
    .string()
    .max(80)
    .describe("A short heading for the answer, 2 to 8 words"),
  body: z
    .string()
    .max(1200)
    .describe(
      "The answer in plain markdown: at most a few short paragraphs or a short list",
    ),
  answered: z.boolean().describe("False when the notes do not hold an answer"),
});

export type AnswerScreen = z.output<typeof answerScreenSchema>;

/** Who is asking, when someone is signed in. */
export interface Presenter {
  readonly userId: string;
  readonly permissionLevel: "admin" | "trusted" | "public";
}

/** A note the answer may draw on. */
export interface AnswerSource {
  readonly entityType: string;
  readonly id: string;
  readonly title: string;
  readonly excerpt: string;
}

/** What answering takes from the brain, narrowed to what it uses. */
export interface AnswerDeps {
  presenter(request: Request): Promise<Presenter | undefined>;
  /** The paperstage its page names by its slug, as the presenter may see it. */
  paperstage(
    slug: string,
    presenter: Presenter,
  ): Promise<
    { content: string; visibility: string; status: string } | undefined
  >;
  /** Notes for the question, at a visibility: public for a public paperstage. */
  search(
    query: string,
    scope: "public" | "presenter",
    presenter: Presenter,
  ): Promise<AnswerSource[]>;
  write(prompt: string): Promise<AnswerScreen>;
  /** Where the counts are kept, shared by every process. */
  readonly state: Pick<IRuntimeStateNamespace, "scoped">;
  /** The brain's budget for calls made for other people. */
  readonly paid: PaidCalls;
  now?(): number;
}

/** The public-ask rules, as the model is given them. */
export const ANSWER_RULES = `You answer one question from the audience during a presentation, as one detail screen behind the screen being shown.
- Answer only from the notes given below. If they do not hold the answer, say so plainly in one sentence and set answered to false.
- Never state anything about a person beyond what the notes say, and never include contact details, prices or figures the notes do not state.
- Write in the owner's voice, briefly: a heading and a few short lines. Plain markdown only: no HTML, no comments, no headings inside the body, no images.`;

const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });

/** Markdown the model wrote, kept to text: no HTML, comments or headings. */
export function plainBody(body: string): string {
  return body
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<[^>]*>/g, "")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .trim();
}

/**
 * Answering on stage: a signed-in presenter (trusted or admin) asks a
 * question during a showing; the brain searches its notes and writes one
 * detail screen behind the current screen. Nothing is stored: the screen
 * lives in that browser for that showing. On a public paperstage the answer
 * draws on public notes only; each showing may ask a few times an hour, and
 * every answer is charged to the brain's budget for calls made for others.
 */
export class PaperstageAnswers {
  private readonly deps: AnswerDeps;
  private readonly ledger: VisitorLedger;

  constructor(deps: AnswerDeps) {
    this.deps = deps;
    const now = (): number => this.now();
    this.ledger = new VisitorLedger(
      deps.state,
      "paperstage-answer-asks",
      { perAskerPerHour: ANSWERS_PER_SHOWING },
      now,
      deps.paid,
    );
  }

  private now(): number {
    return this.deps.now?.() ?? Date.now();
  }

  private async presenter(request: Request): Promise<Presenter | undefined> {
    const presenter = await this.deps.presenter(request);
    return presenter && presenter.permissionLevel !== "public"
      ? presenter
      : undefined;
  }

  async handle(request: Request): Promise<Response> {
    const presenter = await this.presenter(request);
    // Every showing probes; a visitor is told no without an error, and the
    // player asks only on 204.
    if (request.method === "GET") {
      return presenter
        ? new Response(null, { status: 204 })
        : json({ ask: false });
    }
    if (!presenter) return json({ error: "Sign in to ask" }, 401);
    // Compared with the brain's own origin as the browser sees it: behind the
    // TLS-terminating proxy the request itself arrives as http.
    if (requireSameOriginRequest(request))
      return json({ error: "Asked from elsewhere" }, 403);

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return json({ error: "Send the question as JSON" }, 400);
    }
    const parsed = answerRequestSchema.safeParse(body);
    if (!parsed.success)
      return json({ error: "Ask a question of 3 to 500 characters" }, 400);
    const { paperstage: slug, screen, question } = parsed.data;

    const paperstage = await this.deps.paperstage(slug, presenter);
    if (!paperstage) return json({ error: "No such paperstage" }, 404);
    const admitted = await this.ledger.admit(
      `${presenter.userId}:${slug}`,
      "answer",
    );
    if (admitted.status === "spent")
      return json({ error: "No answers left in the brain's budget" }, 429);
    if (admitted.status !== "allowed")
      return json(
        { error: "Enough questions for this showing; try again later" },
        429,
      );
    try {
      return await this.written(paperstage, screen, question, presenter);
    } finally {
      // Charged its quote: the answer's measured cost is not known here.
      await this.ledger.settle(admitted.leaseId, "unknown");
    }
  }

  private async written(
    paperstage: NonNullable<Awaited<ReturnType<AnswerDeps["paperstage"]>>>,
    screen: string,
    question: string,
    presenter: Presenter,
  ): Promise<Response> {
    const isPublic =
      paperstage.visibility === "public" && paperstage.status === "published";
    const shown = parsePaperstage(paperstage.content).screens.find(
      (s) => s.id === screen,
    );
    const shownText = shown
      ? shown.faces
          .flatMap((face) => face.parts)
          .map((part) =>
            part.kind === "block"
              ? part.markdown
              : part.kind === "actor"
                ? part.alt
                : "",
          )
          .filter(Boolean)
          .join("\n")
      : "";
    const sources = (
      await this.deps.search(
        question,
        isPublic ? "public" : "presenter",
        presenter,
      )
    ).slice(0, 6);
    const prompt = [
      ANSWER_RULES,
      shownText ? `The screen being shown:\n${shownText}` : "",
      `The question: ${question}`,
      sources.length
        ? `Notes:\n${sources.map((s) => `[${s.title}]\n${s.excerpt}`).join("\n\n")}`
        : "Notes: (none found)",
    ]
      .filter(Boolean)
      .join("\n\n");
    const written = await this.deps.write(prompt);
    const markdown = plainBody(written.body);
    return json({
      heading: written.heading.replace(/[<>#]/g, "").trim() || "An answer",
      html: renderToStaticMarkup(
        createElement(MarkdownContent, { markdown, className: "ps-prose" }),
      ),
      answered: written.answered,
      sources: written.answered
        ? sources.map((s) => ({
            entityType: s.entityType,
            id: s.id,
            title: s.title,
          }))
        : [],
    });
  }
}
