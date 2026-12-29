import type { JSX } from "react";
import type {
  SeminarListPage,
  SeminarPage,
} from "../datasources/seminar-datasource";
import {
  firstSentence,
  formatDay,
  nameList,
  openingLine,
  ownWords,
  peerHref,
  roman,
  seminarClasses,
  seminarHref,
} from "./seminar-design";

export type SeminarListProps = SeminarListPage;

/** Who answered the one who stood, and who gave no opening. */
function parts(seminar: SeminarPage): {
  challengers: string[];
  silent: string[];
} {
  const peerTurns = seminar.turns.filter((turn) => !turn.chair);
  return {
    challengers: peerTurns
      .filter(({ round }) => round === "challenge")
      .map(({ name }) => name),
    silent: peerTurns
      .filter(({ round, text }) => round === "opening" && text === null)
      .map(({ name }) => name),
  };
}

const Entry = ({
  seminar,
  numeral,
}: {
  seminar: SeminarPage;
  numeral: string;
}): JSX.Element => {
  const { challengers, silent } = parts(seminar);
  return (
    <a
      className="group grid gap-x-8 gap-y-3 border-b border-[var(--color-rule-strong)] py-9 no-underline last:border-b-0 md:grid-cols-[6rem_minmax(0,1fr)_16rem] md:py-11"
      href={seminarHref(seminar)}
    >
      <span
        className={`font-heading text-[2.75rem] italic leading-[0.9] md:text-[4rem] ${seminarClasses.accent}`}
      >
        {numeral}
      </span>
      <span className="block min-w-0">
        <span className="block font-heading text-[clamp(1.9rem,3.9vw,3.4rem)] font-normal leading-[1.04] tracking-[-0.02em] text-heading transition-colors group-hover:text-[var(--color-accent)]">
          {seminar.question}
        </span>
        {seminar.closing !== null && (
          <span className="mt-4 block max-w-[40rem] text-[1.06rem] leading-relaxed text-theme-muted">
            <span className="font-mono text-[0.72rem] uppercase tracking-[0.06em] text-theme-light">
              Where they meet —{" "}
            </span>
            {firstSentence(seminar.closing.text)}
          </span>
        )}
      </span>
      <span className="block font-mono text-[0.78rem] leading-[1.75] text-theme-muted md:pt-2">
        <span className="block uppercase tracking-[0.04em] text-theme-light">
          {formatDay(seminar.asked)}
        </span>
        {seminar.stands !== null && (
          <span className={`block ${seminarClasses.accent}`}>
            {seminar.stands} stands
          </span>
        )}
        {seminar.stands !== null && challengers.length > 0 && (
          <span className="block">
            {nameList(challengers)}{" "}
            {challengers.length === 1 ? "answers" : "answer"} him
          </span>
        )}
        {silent.length > 0 && (
          <span className="block italic text-theme-light">
            {nameList(silent)} {silent.length === 1 ? "was" : "were"} silent
          </span>
        )}
      </span>
    </a>
  );
};

/** The brain's claim: a word between asterisks is the one it stresses. */
const Claim = ({ text }: { text: string }): JSX.Element => (
  <>
    {text.split(/\*([^*]+)\*/u).map((part, index) =>
      index % 2 === 1 ? (
        <em key={index} className={`italic ${seminarClasses.accent}`}>
          {part}
        </em>
      ) : (
        part
      ),
    )}
  </>
);

type Opening = SeminarPage["turns"][number];

/**
 * The speakers as they sit at the table: the one who stood between the
 * others, who keep the order the brain gives them.
 */
function seated(
  openings: readonly Opening[],
  stands: string | null,
): Opening[] {
  const stood = openings.find(({ name }) => name === stands);
  if (stood === undefined) return [...openings];
  const others = openings.filter((opening) => opening !== stood);
  const middle = Math.floor(others.length / 2);
  return [...others.slice(0, middle), stood, ...others.slice(middle)];
}

/**
 * The newest seminar as the page's opening: its question, and the speakers
 * as they answered it, the one who stood set above those who answer him.
 */
const Table = ({
  seminar,
  numeral,
  claim,
}: {
  seminar: SeminarPage;
  numeral: string;
  claim: string | null;
}): JSX.Element => {
  const openings = seminar.turns.filter(
    ({ round, chair, text }) => round === "opening" && !chair && text !== null,
  );
  const stood = openings.some(({ name }) => name === seminar.stands)
    ? seminar.stands
    : null;
  return (
    <section
      className={`${seminarClasses.frame} border-b border-[var(--color-rule-strong)] pt-10 md:pt-14`}
    >
      <a className="group block no-underline" href={seminarHref(seminar)}>
        <p className={`m-0 flex items-baseline gap-4 ${seminarClasses.label}`}>
          <span
            className={`font-heading text-[2.1rem] normal-case italic leading-none tracking-normal ${seminarClasses.accent}`}
          >
            {numeral}
          </span>
          <span>The latest seminar · {formatDay(seminar.asked)}</span>
        </p>
        <h1 className="m-0 mt-5 max-w-[68rem] font-heading text-[clamp(2.9rem,8.6vw,8.25rem)] font-normal leading-[0.9] tracking-[-0.035em] text-heading transition-colors group-hover:text-[var(--color-accent)]">
          {seminar.question}
        </h1>
      </a>
      <div className="mt-10 grid items-start md:mt-[4.5rem] md:grid-flow-col md:auto-cols-fr">
        {seated(openings, stood).map((opening, index) => {
          const stands = stood !== null && opening.name === stood;
          const own = ownWords(opening.text ?? "");
          return (
            <article
              key={opening.speaker}
              className={`relative border-t py-6 md:border-t-0 md:pb-11 md:pr-8 ${
                stands
                  ? "order-first border-t-[3px] border-[var(--color-accent)] md:order-none md:border-t-[3px] md:pt-6"
                  : `border-[var(--color-rule-strong)] ${stood === null ? "" : "md:mt-[5.25rem]"}`
              } ${index === 0 ? "" : "md:border-l md:border-l-[var(--color-rule-strong)] md:pl-8"}`}
            >
              {stood !== null && (
                <p
                  className={`m-0 ${stands ? `font-mono text-[0.75rem] uppercase tracking-[0.08em] ${seminarClasses.accent}` : seminarClasses.label}`}
                >
                  {stands ? "stands" : `answers ${stood}`}
                </p>
              )}
              <h2 className="m-0 mt-2 font-heading text-[clamp(2.1rem,4.4vw,3.9rem)] font-normal leading-none tracking-[-0.02em]">
                <a
                  className="text-heading no-underline hover:text-[var(--color-accent)]"
                  href={peerHref(opening.speaker)}
                >
                  {opening.name}
                </a>
              </h2>
              <p
                className={`m-0 mt-5 max-w-[21rem] text-heading ${stands ? "text-[1.375rem] leading-[1.42]" : "text-[1.19rem] leading-normal"}`}
              >
                {openingLine(opening.text ?? "")}
              </p>
              {own !== null && (
                <p className="m-0 mt-3 max-w-[21rem] text-[0.97rem] italic leading-normal text-theme-muted">
                  „{own}“
                </p>
              )}
            </article>
          );
        })}
      </div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-4 border-t border-[var(--color-rule-strong)] py-7">
        {claim !== null && (
          <p className="m-0 font-heading text-[clamp(1.4rem,2.4vw,2rem)] tracking-[-0.01em] text-heading">
            <Claim text={claim} />
          </p>
        )}
        <a
          className="ml-auto border-b-[1.5px] border-[var(--color-accent)] pb-[3px] font-mono text-[0.8rem] text-heading no-underline"
          href={seminarHref(seminar)}
        >
          Read the exchange →
        </a>
      </div>
    </section>
  );
};

/**
 * The home page of a brain that holds seminars: the newest seminar as its
 * opening, the earlier ones below, newest first, each numbered in the order
 * it was held. While none has been held, the brain's claim alone.
 */
export const SeminarListTemplate = ({
  seminars,
  claim,
}: SeminarListProps): JSX.Element => {
  const [latest, ...earlier] = seminars;
  return (
    <div className="seminar-list" lang="en">
      {latest === undefined ? (
        <section className={`${seminarClasses.frame} py-12 md:py-20`}>
          {claim !== null && (
            <h1 className="m-0 font-heading text-[clamp(2.75rem,7.4vw,6.75rem)] font-normal leading-[0.94] tracking-[-0.03em] text-heading">
              <Claim text={claim} />
            </h1>
          )}
          <p className="m-0 pt-12 font-mono text-sm text-theme-light">
            No seminar has been held yet.
          </p>
        </section>
      ) : (
        <Table
          seminar={latest}
          numeral={roman(seminars.length)}
          claim={claim}
        />
      )}
      {earlier.length > 0 && (
        <section className={seminarClasses.frame}>
          <h2 className={`m-0 pt-7 font-normal ${seminarClasses.label}`}>
            Earlier seminars
          </h2>
          {earlier.map((seminar, index) => (
            <Entry
              key={seminar.id}
              seminar={seminar}
              numeral={roman(earlier.length - index)}
            />
          ))}
        </section>
      )}
    </div>
  );
};
