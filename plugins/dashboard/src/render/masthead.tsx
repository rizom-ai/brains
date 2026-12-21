/** @jsxImportSource react */
import type { JSX } from "react";
import { AskPanel } from "./ask-panel";
import { portraitPicks, type Collection, type Reading } from "./explorer-data";
import { Glyph } from "./public-header";
import { ReadingIndex } from "./reading-index";
import type { DashboardRenderInput } from "./types";

const headings = {
  topics: "What I know",
  skills: "What we can do",
  peers: "Who I know",
  questions: "What I’ve answered",
  works: "Published work",
};
type Picks = ReturnType<typeof portraitPicks>;

function PortraitVoice({
  input,
  askHref,
  questions,
}: {
  input: DashboardRenderInput;
  askHref: string | undefined;
  questions: Collection | undefined;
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
  // Prefer the published opening sentence, or a short lead-in before a colon.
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
    <div className="brain-voice" tabIndex={-1}>
      <div className="brain-byline">
        {logo ? <img src={logo} alt="" /> : <Glyph name="brain" />}
        {lead || identity !== input.title ? identity : "Public Brain"}
      </div>
      <h1>{lead ?? input.title}</h1>
      {body && <p>{body}</p>}
      <div className="brain-actions">
        {input.askEnabled ? (
          <AskPanel />
        ) : (
          askHref && (
            <a className="brain-invite" href={askHref}>
              <Glyph name="answer" /> Ask a question{" "}
              <span aria-hidden="true">↗</span>
            </a>
          )
        )}
        {questions && (
          <a href="#questions">
            Published answers <small>{questions.items.length}</small>
          </a>
        )}
      </div>
    </div>
  );
}

function Start({
  picks,
  featuredQuestion,
}: {
  picks: Picks;
  featuredQuestion: string | undefined;
}): JSX.Element {
  const item =
    picks.works ??
    picks.questions ??
    picks.topics ??
    picks.skills ??
    picks.peers;
  return (
    <div className="brain-lead">
      <h3>
        {item?.work
          ? [item.work.type, item.work.year].filter(Boolean).join(" · ")
          : item?.sources
            ? "From the published answers"
            : "Start here"}
      </h3>
      <a href={item?.href ?? "#connect"}>
        {item?.title ?? "About this Brain"} <span>→</span>
      </a>
      {item?.work &&
        picks.questions &&
        featuredQuestion === picks.questions.id && (
          <a className="brain-answer-link" href={picks.questions.href}>
            {picks.questions.title} →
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
  const selected = items.findIndex((item) => item.id === pick?.id);
  // Keep a short, varied sample without inventing categories or abbreviating titles.
  const samples = [selected];
  const firstWord = (i: number): string =>
    items[i]?.title.split(/\s+/)[0]?.toLowerCase() ?? "";
  let length = pick?.title.length ?? 0;
  for (const [i, item] of items.entries()) {
    if (samples.length === 3) break;
    if (
      length + item.title.length > 85 ||
      samples.some((index) => firstWord(index) === firstWord(i))
    )
      continue;
    samples.push(i);
    length += item.title.length;
  }
  return (
    <div className="brain-branch" data-branch={id} data-feature={selected}>
      <a className="branch-heading" href={`#${id}`}>
        {headings[id]} <sup>{items.length}</sup>{" "}
        <span aria-hidden="true">↗</span>
      </a>
      <div className="branch-samples">
        {samples.map((i) => {
          const item = items[i];
          return (
            item && (
              <a key={i} href={`#${id}-${i}`}>
                {item.title}
              </a>
            )
          );
        })}
      </div>
    </div>
  );
}

function Canopy({
  collections,
  picks,
}: {
  collections: Collection[];
  picks: Picks;
}): JSX.Element {
  const branches = collections.slice(0, 3);
  return (
    <div className="brain-branches">
      <div className="canopy-graphic" hidden>
        <svg
          viewBox="0 0 349 516"
          preserveAspectRatio="none"
          role="group"
          aria-label="Public records by branch"
        />
        <span className="brain-root" aria-hidden="true">
          <Glyph name="brain" />
        </span>
        <output hidden />
      </div>
      <div className="brain-boughs">
        {branches.map((group) => (
          <Branch key={group.id} group={group} pick={picks[group.id]} />
        ))}
      </div>
      <div className="canopy-caption">
        <details>
          <summary>Reading the branches</summary>
          <p>
            Each mark opens one record. Rings show the featured records. The
            lines group records by kind, not by similarity. Only approved
            connections count as peers. A citation alone isn’t a connection.
          </p>
        </details>
        <a data-threads-link="" hidden href="#threads">
          Follow a word ↗
        </a>
      </div>
    </div>
  );
}

function Features({ picks }: { picks: Picks }): JSX.Element | null {
  const skill = picks.skills;
  const example = skill?.examples?.[0];
  const peer = picks.peers;
  const question = picks.questions;
  const sources = new Set(
    question?.sources?.map((source) => source.brain?.name ?? source.title),
  );
  if (!skill && !peer && !sources.size) return null;
  return (
    <div className="brain-features">
      {skill && (
        <div>
          <h3>
            <Glyph name="answer" /> {example ? "Try asking" : "Featured skill"}
          </h3>
          <a className="brain-quote" href={skill.href}>
            {example ? `“${example}”` : skill.title}
          </a>
          <div className="brain-links">
            <a href={skill.href}>
              {example ? "Use this question" : "About this skill"} →
            </a>
            <a href="#skills">All skills</a>
          </div>
        </div>
      )}
      {peer ? (
        <div>
          <h3>
            <Glyph name="team" /> Connected Brain
          </h3>
          <a className="brain-quote" href={peer.href}>
            {peer.title} <span>→</span>
          </a>
          <p>{peer.description ?? peer.tags?.slice(0, 4).join(" · ")}</p>
          <div className="brain-links">
            <a href="#peers">Meet the connected Brains →</a>
          </div>
        </div>
      ) : (
        question &&
        sources.size > 0 && (
          <div>
            <h3>
              <Glyph name="network" /> Cited in a published answer
            </h3>
            <a className="brain-quote" href={question.href}>
              {[...sources].slice(0, 3).join(" · ")}
            </a>
            <div className="brain-links">
              <a href={question.href}>Trace the sources →</a>
            </div>
          </div>
        )
      )}
    </div>
  );
}

export function Masthead({
  input,
  askHref,
  collections,
  networkCount,
}: {
  input: DashboardRenderInput;
  askHref: string | undefined;
  collections: Collection[];
  networkCount: number;
}): JSX.Element {
  const picks = portraitPicks(input, collections);
  return (
    <div id="overview" className="brain-visit">
      <div className="brain-intro">
        <PortraitVoice
          input={input}
          askHref={askHref}
          questions={collections.find((c) => c.id === "questions")}
        />
        <Start
          picks={picks}
          featuredQuestion={input.artwork?.featured?.questions}
        />
        {!!collections.length && (
          <Canopy collections={collections} picks={picks} />
        )}
        {input.artwork?.cover && (
          <img src={input.artwork.cover} className="brain-cover" alt="" />
        )}
      </div>
      {!!collections.length && (
        <section id="threads" tabIndex={-1} hidden>
          <h2>
            Follow a word<span>.</span>
          </h2>
          <details>
            <summary>How matches work</summary>
            <p>
              Words come from the public records below. Each excerpt contains
              the selected word or its regular plural. Matching a word does not
              imply a relationship or endorsement.
            </p>
          </details>
          <div
            className="thread-words"
            aria-label="Words in public records"
            role="group"
          />
          <svg className="thread-fan" aria-hidden="true" />
          <div className="thread-results" aria-live="polite" />
        </section>
      )}
      <Features picks={picks} />
      {collections.map((group) => (
        <ReadingIndex key={group.id} collection={group} askHref={askHref} />
      ))}
      <nav className="brain-index" aria-label="Explore this brain">
        {collections.map(({ id, label, items }) => (
          <a key={id} href={`#${id}`}>
            {label} <span>{items.length}</span>
          </a>
        ))}
        <a href="#knowledge">
          Knowledge <span>{input.appInfo.entities}</span>
        </a>
        <a href="#network">
          Network <span>{networkCount}</span>
        </a>
        <a href="#connect">
          Connect <span aria-hidden="true">↓</span>
        </a>
      </nav>
    </div>
  );
}
