/** @jsxImportSource react */
import { stripMarkdown } from "@brains/utils/markdown";
import type { JSX } from "react";
import type { Collection, portraitPicks, Reading } from "./explorer-data";
import { Glyph } from "./public-header";
import type { DashboardRenderInput } from "./types";

const branches = {
  topics: ["What I know", "knowledge", "topic"],
  peers: ["Who I know", "network", "Brain"],
  skills: ["What we can do", "skills", "skill"],
  questions: ["Answers", "questions", "answer"],
  works: ["My work", "works", "work"],
} as const;
type Picks = ReturnType<typeof portraitPicks>;

function PortraitVoice({
  input,
}: {
  input: DashboardRenderInput;
}): JSX.Element {
  const { logo, introduction } = input.artwork ?? {};
  const text =
    [
      introduction,
      input.profile.description,
      input.character.purpose,
      input.character.role,
    ]
      .find((value) => value?.trim())
      ?.trim() ?? "";
  const opening =
    text &&
    new Intl.Segmenter(undefined, { granularity: "sentence" })
      .segment(text)
      .containing(0)
      ?.segment.trim();
  const lead =
    opening && opening.length <= 128
      ? opening
      : text.match(/^.{8,72}:(?=\s)/u)?.[0];
  const body = lead ? text.slice(lead.length).trim() : text;
  const identity = [
    ...new Set(
      [input.profile.name, input.character.name, input.title].filter(Boolean),
    ),
  ].join(" / ");
  return (
    <div className="brain-voice">
      <a className="brain-byline" href="#connect">
        {logo && <img src={logo} alt="" />}
        {lead || identity !== input.title ? identity : "About this Brain"} →
      </a>
      <h1>{lead ?? input.title}</h1>
      {body && <p>{body}</p>}
      {body && (
        <a className="brain-more" href="#connect" hidden>
          Read more →
        </a>
      )}
    </div>
  );
}

function Branch({
  group,
  pick,
}: {
  group: Collection;
  pick: Reading | undefined;
}): JSX.Element {
  const { id, items } = group;
  const [title, destination, unit] = branches[id];
  return (
    <a
      className="brain-branch"
      data-branch={id}
      data-feature={items.findIndex((item) => item.id === pick?.id)}
      href={`#${destination}`}
    >
      <strong>{title}</strong>
      <span>
        {items.length} {unit}
        {items.length === 1 ? "" : "s"} →
      </span>
      <small>{pick?.title}</small>
    </a>
  );
}

function Portrait({
  collections,
  picks,
}: {
  collections: Collection[];
  picks: Picks;
}): JSX.Element {
  const groups = Object.keys(branches)
    .flatMap((key) => collections.filter((group) => group.id === key))
    .slice(0, 3);
  return (
    <nav className="brain-branches" aria-label="Explore this Brain">
      <div className="canopy-graphic" hidden>
        <svg
          viewBox="0 0 600 284"
          role="group"
          aria-label="Public records by branch"
        />
        <span className="brain-root" aria-hidden="true">
          <Glyph name="brain" />
        </span>
        <output hidden />
      </div>
      <div className="brain-boughs">
        {groups.map((group) => (
          <Branch key={group.id} group={group} pick={picks[group.id]} />
        ))}
      </div>
    </nav>
  );
}

export function AnswerExcerpt({ item }: { item: Reading }): JSX.Element | null {
  const opening = item.description?.trim().split(/\n\s*\n/, 2) ?? [];
  const text = opening[0]?.endsWith(":")
    ? opening.map(stripMarkdown).join(" ")
    : stripMarkdown(opening[0] ?? "");
  return text ? <p className="brain-excerpt">{text}</p> : null;
}

function Features({ picks }: { picks: Picks }): JSX.Element | null {
  const { questions: question, works: work, skills: skill } = picks;
  const example = skill?.examples?.[0];
  if (!question && !work && !skill) return null;
  return (
    <div className="brain-features">
      {question && (
        <section>
          <h2>Published answer</h2>
          <a className="brain-quote" href={question.href}>
            {question.title}
          </a>
          <AnswerExcerpt item={question} />
          <a href="#questions">All answers →</a>
        </section>
      )}
      {work && (
        <section>
          <h2>{work.description ?? "Published work"}</h2>
          <a className="brain-quote" href={work.href}>
            {work.title}
          </a>
          <a href="#works">All published work →</a>
        </section>
      )}
      {skill && (
        <section>
          <h2>{example ? "Try asking" : "Featured skill"}</h2>
          <a
            className="brain-quote"
            data-try-example={example ? `${skill.href.slice(1)}:0` : undefined}
            href={skill.href}
          >
            {example ? `“${example}”` : skill.title}
          </a>
          {!example && skill.description && <p>{skill.description}</p>}
          {example ? (
            <a href={skill.href}>About this skill →</a>
          ) : (
            <a href="#skills">Explore skills →</a>
          )}
        </section>
      )}
    </div>
  );
}

export function Masthead({
  input,
  collections,
  picks,
}: {
  input: DashboardRenderInput;
  collections: Collection[];
  picks: Picks;
}): JSX.Element {
  return (
    <div id="overview" tabIndex={-1}>
      <div className="brain-intro">
        <PortraitVoice input={input} />
        {!!collections.length && (
          <Portrait collections={collections} picks={picks} />
        )}
        {input.artwork?.cover && (
          <img src={input.artwork.cover} className="brain-cover" alt="" />
        )}
      </div>
      <Features picks={picks} />
    </div>
  );
}
