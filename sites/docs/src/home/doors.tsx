/** @jsxImportSource react */
import type { JSX, ReactNode } from "react";
import { defineSection, z, type SiteSectionDefinition } from "@rizom/site";

const path = z.string().regex(/^\/[a-z][a-z0-9/-]*(?:#[a-z0-9-]+)?$/);

const docsHomeDoorsSchema: z.ZodObject<{
  heading: z.ZodString;
  lede: z.ZodString;
  firstStepLabel: z.ZodString;
  doors: z.ZodArray<
    z.ZodObject<{
      title: z.ZodString;
      who: z.ZodString;
      href: z.ZodDefault<z.ZodNullable<z.ZodString>>;
      links: z.ZodDefault<
        z.ZodArray<z.ZodObject<{ label: z.ZodString; href: z.ZodString }>>
      >;
      firstStep: z.ZodObject<{
        text: z.ZodDefault<z.ZodNullable<z.ZodString>>;
        commands: z.ZodDefault<z.ZodArray<z.ZodString>>;
        steps: z.ZodDefault<z.ZodArray<z.ZodString>>;
        note: z.ZodDefault<z.ZodNullable<z.ZodString>>;
      }>;
    }>
  >;
}> = z.object({
  heading: z.string(),
  lede: z.string(),
  firstStepLabel: z.string(),
  /** A doorway links to one destination, a task group to individual steps. */
  doors: z.array(
    z.object({
      title: z.string(),
      who: z.string(),
      href: path.nullable().default(null),
      links: z.array(z.object({ label: z.string(), href: path })).default([]),
      firstStep: z.object({
        /** A sentence saying what to do first. */
        text: z.string().nullable().default(null),
        /** Shell commands, one per line, shown as a terminal. */
        commands: z.array(z.string()).default([]),
        /** Steps in order, smallest first. */
        steps: z.array(z.string()).default([]),
        /** A closing line under the step. */
        note: z.string().nullable().default(null),
      }),
    }),
  ),
});

export type DocsHomeDoorsContent = z.output<typeof docsHomeDoorsSchema>;
type FirstStep = DocsHomeDoorsContent["doors"][number]["firstStep"];

/** Copy marks code with backticks: `brain.yaml`. */
function withCode(text: string): ReactNode[] {
  return text
    .split("`")
    .map((part, index) =>
      index % 2 === 1 ? <code key={index}>{part}</code> : part,
    );
}

const FirstStepBody = ({ step }: { step: FirstStep }): JSX.Element => (
  <>
    {step.text && <p>{withCode(step.text)}</p>}
    {step.commands.length > 0 && (
      <pre>
        {step.commands.map((command, index) => (
          <span key={command}>
            {index > 0 && "\n"}
            <span className="dh-prompt">$ </span>
            {command}
          </span>
        ))}
      </pre>
    )}
    {step.steps.length > 0 && (
      <ol>
        {step.steps.map((item) => (
          <li key={item}>{withCode(item)}</li>
        ))}
      </ol>
    )}
    {step.note && <p className="dh-door__note">{withCode(step.note)}</p>}
  </>
);

/** Put the reader's choice before the interactive example. The two task
 * indexes use the same type, with a list of destinations for each group. */
export const DocsHomeDoors = (content: DocsHomeDoorsContent): JSX.Element => (
  <section className="dh dh-doors" aria-labelledby="docs-home-doors">
    <div className="dh-wrap">
      <header className="dh-intro">
        <p className="dh-kicker">{content.firstStepLabel}</p>
        <h1 id="docs-home-doors">{content.heading}</h1>
        <p className="dh-lede">{content.lede}</p>
      </header>
      {content.doors.map((door, index) => {
        const heading = (
          <>
            <span className="dh-number" aria-hidden="true">
              {String(index + 1).padStart(2, "0")}
            </span>
            <h2>{door.title}</h2>
            <p>{door.who}</p>
          </>
        );
        return door.href ? (
          <a className="dh-path" href={door.href} key={door.title}>
            {heading}
            <span className="dh-arrow" aria-hidden="true">
              →
            </span>
          </a>
        ) : (
          <section className="dh-group" key={door.title}>
            <header>{heading}</header>
            <div className="dh-door">
              <FirstStepBody step={door.firstStep} />
              {door.links.map(({ label, href }) => (
                <a key={href} href={href}>
                  {label}
                  <span className="dh-arrow" aria-hidden="true">
                    →
                  </span>
                </a>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  </section>
);

export const docsHomeDoorsSection: SiteSectionDefinition = defineSection(
  docsHomeDoorsSchema,
  DocsHomeDoors,
  {
    title: "Handbook paths",
    description: "Reader choices or groups of tasks and their destinations",
  },
);
