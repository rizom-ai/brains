import { Fragment, type JSX } from "react";
import type { z } from "@rizom/site";
import { linkSchema } from "../home/links";
import { lightSchema } from "./common";

export const lightLinkSchema: z.ZodObject<{
  label: z.ZodString;
  href: z.ZodString;
  light: typeof lightSchema;
}> = linkSchema.extend({ light: lightSchema });

/**
 * The How page as Sam drew it in Chinese. The pattern is a track of four
 * steps under brackets that lead to the methods; Seamless Communication
 * compares the usual four windows with one team; ContentDNA, on ink, shows
 * one creator as a usual platform sees them and as ContentDNA does, then
 * what goes in and what comes out; and what it means for the visitor is
 * three circles round a promise.
 */

export const pad = (index: number): string =>
  String(index + 1).padStart(2, "0");

/** Text whose line breaks are kept and whose *words* are marked. */
export function Lines({
  text,
  markClass,
}: {
  text: string;
  markClass?: string;
}): JSX.Element {
  return (
    <>
      {text.split("\n").map((line, index) => (
        <Fragment key={index}>
          {index > 0 && <br />}
          {line.split(/\*([^*]+)\*/).map((part, at) =>
            at % 2 === 1 ? (
              <span key={at} className={markClass}>
                {part}
              </span>
            ) : (
              part
            ),
          )}
        </Fragment>
      ))}
    </>
  );
}
