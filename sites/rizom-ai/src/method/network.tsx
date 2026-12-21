/** @jsxImportSource react */
import { Fragment, type JSX, type ReactNode } from "react";
import {
  answer,
  arms,
  curve,
  links,
  people,
  point,
  type Route,
} from "./geometry";

export function Arrow({ direction = "" }: { direction?: string }): JSX.Element {
  return (
    <svg className={`icon ${direction}`} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M3 12h17m-7-7 7 7-7 7" />
    </svg>
  );
}

/** The words every plate carries around its drawing. */
export interface PlateWords {
  title: string;
  captions: string[];
  previous: string;
  next: string;
}

interface MapWords extends PlateWords {
  question: string;
  referral: string;
  answer: string;
  expertise: string;
  adviser: string;
}

/** The same drawing for every view, including the initial, script-free plate. */
function Network(): JSX.Element {
  return (
    <>
      <g id="method-threads" className="threads">
        {links.map((link, index) => (
          <g key={index}>
            {index % 3 === 0 &&
              [-14, -7, 7, 14].map((offset) => (
                <path key={offset} className="faint" d={curve(link, offset)} />
              ))}
            <path
              className={index % 4 === 0 ? "dotted" : undefined}
              d={curve(link)}
            />
          </g>
        ))}
      </g>
      <g id="method-members">
        {people.map(([cx, cy], i) => (
          <g key={i}>
            {i < 6 && <circle cx={cx} cy={cy} r={14} className="person-ring" />}
            <circle cx={cx} cy={cy} r={i < 6 ? 10 : 7.5} className="member" />
          </g>
        ))}
      </g>
    </>
  );
}

export function Plate({ words }: { words: MapWords }): JSX.Element {
  const question = { id: 0, label: words.question, dy: 48 };
  const reply = { id: 2, label: words.answer, dy: -33 };
  const views: { paths: Route[]; labels: (typeof question)[] }[] = [
    {
      paths: [[0, 1, 162, 218, 237, 389], answer],
      labels: [question, { id: 1, label: words.referral, dy: 46 }, reply],
    },
    {
      paths: [],
      labels: [
        { ...reply, label: words.expertise },
        { id: 3, label: words.expertise, dy: 46 },
      ],
    },
    {
      paths: [answer, [11, 2, 663, 217, 608, 138], [4, 2, 290, -17, 486, 6]],
      labels: [{ id: 2, label: words.adviser, dy: 50 }],
    },
    { paths: [[0, 2, 154, 153, 468, 310]], labels: [question, reply] },
  ];
  return (
    <Frame words={words}>
      <Network />
      {views.map(({ paths, labels }, index) => (
        <g
          key={index}
          data-view={words.captions[index]}
          className={index === 0 ? "active" : undefined}
        >
          {paths.map((route, i) => {
            const d = curve(route);
            const [cx, cy] = point(route[0]);
            return (
              <Fragment key={d}>
                <path className="route" d={d} />
                <rect
                  className="signal"
                  x={-6.5}
                  y={-6.5}
                  width={13}
                  height={13}
                  style={{
                    offsetPath: `path("${d}")`,
                    animationDelay: index === 0 ? `${i * 850}ms` : undefined,
                  }}
                />
                {index === 2 && (
                  <circle className="marker" cx={cx} cy={cy} r={9} />
                )}
              </Fragment>
            );
          })}
          {labels.map(({ id, label, dy }) => {
            const [cx, cy] = point(id);
            return (
              <g key={id} transform={`translate(${cx} ${cy})`}>
                <circle className="ring" r={19} />
                <circle className="selected" r={13} />
                <text className="annotation" y={dy}>
                  {label}
                </text>
              </g>
            );
          })}
        </g>
      ))}
    </Frame>
  );
}

/**
 * The plate around a drawing: its registration marks, its caption and the
 * controls the page's script turns on. The drawing holds `[data-view]`
 * groups, and the script shows one at a time.
 */
export function Frame({
  words,
  children,
}: {
  words: PlateWords;
  children: ReactNode;
}): JSX.Element {
  return (
    <div className="track">
      <figure className="plate" id="figure" aria-label={words.title}>
        <svg className="map" viewBox="0 0 680 520" aria-hidden="true">
          <path
            className="registration"
            d="M0 7h14M7 0v14 M666 7h14M673 0v14 M0 513h14M7 506v14 M666 513h14M673 506v14"
          />
          {children}
        </svg>
        <figcaption>
          <span id="number">FIG. 01</span>
          <span id="description" aria-live="polite">
            {words.captions[0]}
          </span>
          <div className="controls" hidden>
            <button
              type="button"
              className="icon-button"
              id="prev"
              aria-label={words.previous}
            >
              <Arrow />
            </button>
            <button
              type="button"
              className="icon-button"
              id="next"
              aria-label={words.next}
            >
              <Arrow />
            </button>
          </div>
        </figcaption>
      </figure>
    </div>
  );
}

/**
 * One route per response. A gap or a question mark distinguishes states
 * without color. A bare map draws six plain arms, without the page's network
 * behind them.
 */
export function AnswerMap({ bare = false }: { bare?: boolean }): JSX.Element {
  return (
    <svg className="map" viewBox="0 0 680 520" aria-hidden="true">
      {!bare && (
        <>
          <use href="#method-threads" />
          <use href="#method-members" />
        </>
      )}
      {arms.map((route, i) => {
        const [cx, cy] = point(route[1]);
        return (
          <g className="arm" key={i} data-choice="">
            <path
              d={bare ? `M${point(route[0])} L${cx},${cy}` : curve(route)}
              pathLength={100}
            />
            <circle cx={cx} cy={cy} r={25} />
            <text x={cx} y={cy + 10}>
              {i + 1}
            </text>
            <text className="symbol annotation" />
          </g>
        );
      })}
      <circle cx={330} cy={255} r={15} className="member" />
    </svg>
  );
}
